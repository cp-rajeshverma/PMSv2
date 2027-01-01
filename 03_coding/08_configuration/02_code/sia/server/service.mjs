// The library: what every project can choose from. Every rule about it is here (ADR-010). Others use only this file.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { mistakesIn } from './check.mjs';
import { changesBetween, changesOfRules, mistakeOfVersion, mistakesAgainst } from './compare.mjs';
import { drafting, notThere } from './drafts.mjs';
import { planOf } from './import-plan.mjs';
import { KINDS, keyOf, libraryFrom, markOf, revisionText, stateOf, titleOf } from './items.mjs';
import deliveredLibrary from './library.json' with { type: 'json' };
import { libraryFeatures } from './library-features.mjs';
import { PAGE_ACTIONS, packs as packsOnPages } from './packs.mjs';
import { anyItem, changeOrganization, codesOfProjects } from './pages-store.mjs';
import * as store from './store.mjs';
import { templates as templatesOnPages } from './templates.mjs';

const LOAD = 'library_load';
const IMPORT = 'library_import';
const VERSION = 'Version';
const ADDED = 'New';
const CHANGED = 'Changed';
const WITHDRAWN = 'No longer offered';
const OFFERED_AGAIN = 'Offered again';
const ORDER = 'Other order';
const KEPT = 'Kept from a page';
const TAKEN = 'Taken from the file';
const NEW_RULES = 'New rules';
const CHANGED_RULES = 'Changed rules';
const REMOVED_RULES = 'Removed rules';
const ACTIONS = [
  { action: LOAD, area: 'platform', fields: [VERSION, ...KINDS.map(({ many }) => many)] },
  {
    action: IMPORT,
    area: 'platform',
    needsReason: true,
    fields: [
      ...[VERSION, CHANGED, ADDED, WITHDRAWN, OFFERED_AGAIN, ORDER],
      ...[NEW_RULES, CHANGED_RULES, REMOVED_RULES, KEPT, TAKEN],
    ],
  },
];
const ALL_KINDS = KINDS.map(({ kind }) => kind);
/** What a project chooses from. The others belong to the stages, which ask for one item. */
const FOR_PROJECTS = ALL_KINDS.filter((kind) => !['question_set', 'template'].includes(kind));
const FIRST_REASON = 'The library of a new installation';
const LONGEST_REASON = 1000;

/**
 * access: the service of 04_user-access. log: only loadFirst writes to it, so a command needs none.
 * library: the content of library.json. A test gives its own. projects: { findProject, projectWithId, projectsWithPacks,
 * overviewOf, describe } of 01_project. stages(): what the stages give for their prompts, see 05_vision. Both are asked only after the start.
 */
export function libraryService({
  database,
  now,
  activity,
  access,
  log,
  library = deliveredLibrary,
  projects = {
    ...{ findProject: () => undefined, projectWithId: () => undefined },
    ...{ projectsWithPacks: () => [], overviewOf: () => [] },
  },
  stages = () => [],
}) {
  activity.declare([...ACTIONS, ...PAGE_ACTIONS]);
  access.declareFeatures(libraryFeatures(access.rolesInProject));

  /** What is loaded, as stateOf gives it for a file, with id and revision of each item. Undefined: nothing yet. */
  const loadedState = () => {
    const last = store.lastImport(database);
    if (!last) return undefined;
    const items = store.currentItems(database, ALL_KINDS).map(readItem);
    return { version: last.version, hash: last.content_hash, items: new Map(items.map((item) => [keyOf(item), item])) };
  };

  /** One item for a stage, in its current revision, or null. Without it the stage says that it is not loaded yet. */
  const itemFor = (kind, id, project = null) => {
    const row = store.currentItem(database, kind, id, project);
    if (!row) return null;
    return { id, revision: revisionText(row.revision), own: row.project_id !== null, ...JSON.parse(row.content) };
  };

  /**
   * What an import would do, or an error with everything that speaks against it (RULE-CFG-09). keep, take: names like
   * pack/dpdp, the decisions about what a page and the file changed (RULE-CFG-49).
   */
  const compared = ({ keep, take } = {}) => {
    refuse(mistakesIn(library, now()));
    const owner = access.ownOrganization();
    if (owner === undefined) throw new Error('First make the first person. Before that nothing can be loaded');
    const earlier = loadedState();
    const delivered = stateOf(library);
    const versions = { loaded: earlier?.version ?? null, delivered: delivered.version };
    const ofProjects = codesOfProjects(database, 'pack');
    const wanted = library.packs.map(({ id }) => id).filter((id) => ofProjects.includes(id));
    refuse(wanted.map((id) => `Pack ${id}: a project has a pack of its own with this id. Take another one`));
    const unused = new Map(store.unusedItems(database).map((item) => [keyOf(item), item]));
    const plan = planOf({ earlier, delivered, unused, keep, take });
    const { result, shown, toDecide, needless, stays, moved } = plan;
    if (earlier) {
      const wrongVersion = mistakeOfVersion(earlier, delivered, 'loaded');
      // Compared with a later version, everything that came with it would look like a mistake.
      if (wrongVersion && delivered.version < earlier.version) refuse([wrongVersion]);
      const packs = store.allRevisions(database, 'pack').map(readContent);
      // What stays from a page and what comes from the file have to fit together.
      const wrongTogether = [
        ...mistakesIn(libraryFrom(result.values()), now()),
        ...mistakesAgainst(earlier, { items: result }, packs),
      ];
      refuse([...(wrongVersion ? [wrongVersion] : []), ...wrongTogether]);
    }
    refuse(needless.map((name) => `${name}: there is nothing to decide about it. Leave it out, or write it only once`));
    const isSame = earlier?.version === delivered.version;
    const changes = changesBetween(earlier, { items: shown }, moved);
    return { owner, earlier, delivered, plan, answer: { ...versions, isSame, changes, toDecide, stays } };
  };

  /** All in one transaction, with its entry (RULE-CFG-09). */
  const save = ({ owner, earlier, delivered, plan, answer }, reason, decisions) =>
    database.change((transaction) => {
      const stamp = { org: owner, at: timeText(now()) };
      const brought = store.addImport(transaction, { ...stamp, version: delivered.version, hash: delivered.hash });
      for (const step of plan.steps) saveItem(transaction, step, { ...stamp, brought });
      const entry = earlier ? importEntry(answer, decisions) : loadEntry(delivered);
      activity.write(transaction, { person: null, reason, ...entry });
    });

  // The checks of a page compare with everything that is loaded, as those of an import do.
  const isArchived = (id) => projects.overviewOf([id])[0]?.archived ?? false;
  /** Everything that people do on pages, for the platform, or for what belongs to one project: { id, org_id, code }. */
  const onPages = (project) => {
    const parts = drafting({ database, now, activity, access, itemOf: readItem, project, isArchived });
    const ofPages = { database, now, access, parts };
    return {
      // listPacks, addPack, readPack, savePackDraft, discardPackDraft, usePack, confirmPack, setPackOffered, attachPdf, readPdf
      ...packsOnPages({
        ...ofPages,
        current: service.current,
        projectsWithPacks: () => projects.projectsWithPacks(),
        ownProject: () => projects.describe(project.code),
      }),
      // listTemplates, readTemplate, beginOwnTemplate, endOwnTemplate, saveTemplateDraft, discardTemplateDraft, useTemplate,
      // tryTemplate, checkTrial, draftOf, mayTry
      ...templatesOnPages({ ...ofPages, projects, stages }),
    };
  };

  const service = {
    /**
     * At each start, before the server accepts requests (RULE-CFG-08). Loads only when nothing is loaded yet.
     * Another library in this build changes nothing: the log says so, and a person decides (AD-14).
     */
    loadFirst() {
      if (access.ownOrganization() === undefined) return; // a start follows the command for the first person
      const last = store.lastImport(database);
      const problems = mistakesIn(library, now());
      if (problems.length > 0) {
        log.error('library', 'library_wrong', { problems });
        if (!last) throw new Error('The library of this build is wrong, so there would be nothing to choose from');
        return;
      }
      if (!last) {
        save(compared(), FIRST_REASON);
        return;
      }
      const { version, hash } = stateOf(library);
      const versions = { loaded: last.version, delivered: version };
      if (version > last.version) log.warn('library', 'library_waiting', versions);
      else if (version < last.version) log.warn('library', 'library_older', versions);
      else if (hash !== last.content_hash) log.warn('library', 'library_differs', { version });
    },

    /**
     * What an import would change, without changing anything (RULE-CFG-13):
     * { loaded: version or null, delivered: version, isSame, changes: see changesBetween, toDecide: names of the items that a
     * page and the file changed, stays: items that only a page changed }. decisions: { keep, take }, see importLibrary.
     */
    previewLibrary: (decisions) => compared(decisions).answer,

    /**
     * Imports the delivered version, and gives the same as the preview. A person decided it before (RULE-CFG-14). keep, take:
     * names of items that a page and the file changed, for example pack/dpdp (RULE-CFG-49).
     */
    importLibrary({ reason, keep = [], take = [] }) {
      const given = readReason(reason);
      const comparison = compared({ keep, take });
      const { isSame, toDecide } = comparison.answer;
      if (isSame) return comparison.answer;
      refuse(
        toDecide.map((name) => `${name}: a page and the file changed it. Decide with --keep ${name} or --take ${name}`),
      );
      save(comparison, given, { keep, take });
      return comparison.answer;
    },

    /**
     * For other modules: { domains, regions, data_types, packs, not_covered }, each item in its current revision
     * (RULE-CFG-15), in the order of the files. Also those that are no longer offered. A condition that is not there is
     * an empty list. The rules of a pack are not in it, and neither are questions and templates. project: an id, for the packs
     * that belong only to it, with own: true. They come last (RULE-CFG-51). Without it only what the platform has.
     */
    current(project = null) {
      const kinds = Map.groupBy(store.currentItems(database, FOR_PROJECTS, project).map(readItem), ({ kind }) => kind);
      const list = (kind, partsOf = ({ name }) => ({ name })) =>
        (kinds.get(kind) ?? []).map((item) => ({
          id: item.code,
          offered: item.offered,
          revision: revisionText(item.revision),
          mark: markOf(item),
          ...(kind === 'pack' ? { own: item.project !== null } : {}),
          ...partsOf(item.content, item.code),
        }));
      const inDomain = Map.groupBy(kinds.get('sub_domain') ?? [], ({ content }) => content.domain);
      const subDomains = new Map(list('sub_domain').map((one) => [one.id, one]));
      return {
        domains: list('domain', ({ name, words }, id) => ({
          ...{ name, words },
          sub_domains: (inDomain.get(id) ?? []).map(({ code }) => subDomains.get(code)),
        })),
        regions: list('region'),
        data_types: list('data_type'),
        packs: list('pack', ({ short_name, name, reason, confirmed, for_any_project = false, ...content }) => ({
          ...{ short_name, name, reason, confirmed, for_any_project },
          ...conditionsOf(content),
        })),
        not_covered: list('not_covered', ({ text, ...content }) => ({ text, ...conditionsOf(content) })),
      };
    },

    /**
     * For a stage: its questions, and its template, as in library.schema.json with "revision". Null when nothing with this
     * id is loaded: an installation that runs already gets them with an import (AD-14). project: an id. When it has its own
     * template in use, that one, with own: true (RULE-CFG-52).
     */
    questionSet: (id, project) => itemFor('question_set', id, project),
    template: (id, project) => itemFor('template', id, project),
    /** Whether a template ever had this revision: the one of the platform, or the own one of a project, also when it ended. */
    hadTemplate(id, project, { own, revision }) {
      const row = anyItem(database, 'template', id, own ? project : null);
      return row !== undefined && revision <= row.revision;
    },

    /**
     * What the packs of a project say about one artifact, for a prompt (GEN-09): [{ short_name, revision, rules: [{ id,
     * title, text }] }], in the order of the library, only packs with such a rule. packs: their ids. project: its id, because
     * another project can have another pack with the same id.
     */
    rulesFor: (project, packs, { stage, artifact }) =>
      store
        .currentItems(database, ['pack'], project)
        .filter(({ code }) => packs.includes(code))
        .map(readItem)
        .map(({ revision, content }) => ({
          ...{ short_name: content.short_name, revision: revisionText(revision) },
          rules: content.rules
            .filter(({ stages, artifacts }) => stages.includes(stage) && artifacts.includes(artifact))
            .map(({ id, title, text }) => ({ id, title, text })),
        }))
        .filter(({ rules }) => rules.length > 0),

    /** For 01_project, inside the change that gives a project another customer: everything that belongs to it (RULE-CFG-54). */
    changeCustomer(transaction, { project: { id, org_id: org } }) {
      changeOrganization(transaction, { project: id, org });
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const lost = store.organizations(database).filter(({ id }) => access.nameOfOrganization(id) === undefined);
      const isThere = ({ column, id }) =>
        column === 'project_id' ? projects.projectWithId(id) !== undefined : access.nameOfUser(id) !== undefined;
      const others = store.idsOfOthers(database).filter((one) => !isThere(one));
      const places = [...Map.groupBy(others, ({ table, column }) => `${table} ${column}`).values()];
      return [
        ...lost.map(({ table, rows }) => ({ table, column: 'org_id', rows })),
        ...places.map((list) => ({
          ...{ table: list[0].table, column: list[0].column },
          rows: list.reduce((sum, { rows }) => sum + rows, 0),
        })),
        ...store.lostRows(database).map((row) => ({ ...row })),
      ];
    },
  };
  const { draftOf, mayTry, beginOwnTemplate: _begin, endOwnTemplate: _end, ...ofPlatform } = onPages();
  /** code: of a project that is there, because the check of the request has found it. */
  const ofProject = (code) => {
    const project = projects.findProject(code);
    if (!project) throw notThere();
    return onPages({ id: project.id, org_id: project.org_id, code });
  };
  return {
    ...service,
    ...ofPlatform,
    ofProject,
    /** For a stage. given: { code, version, own: whether it is a draft of the own template of this project }. */
    draftOf: (person, id, { own, ...given }) => (own ? ofProject(given.code).draftOf : draftOf)(person, id, given),
    mayTry: (person, code, { own }) => (own ? ofProject(code).mayTry : mayTry)(person, code),
  };
}

const conditionsOf = ({ domains = [], data_types = [], regions = [] }) => ({ domains, data_types, regions });
const readContent = ({ code, content }) => ({ code, content: JSON.parse(content) });
/** fileHash, fileOffered: what the last file said about it. Null for an item that was made on a page. */
const readItem = ({
  id,
  kind,
  project_id,
  revision,
  sort_order,
  is_offered,
  content_hash,
  file_hash,
  file_is_offered,
  ...row
}) => ({
  ...{ id, kind, project: project_id, revision, order: sort_order, offered: is_offered === 1, hash: content_hash },
  ...{ fileHash: file_hash, fileOffered: file_is_offered === null ? null : file_is_offered === 1 },
  ...readContent(row),
});

function refuse(problems) {
  if (problems.length > 0) throw new Error(`This library cannot be imported:\n${problems.join('\n')}`);
}

/** RULE-CFG-12: a changed item gets its next revision. What did not change keeps its own. step: of planOf. */
function saveItem(transaction, step, { org, at, brought }) {
  const { item, before, content, hash, offered } = step;
  const { order } = item;
  const isNext = step.isChanged || step.isMoved;
  const number = (before?.revision ?? 0) + (isNext ? 1 : 0);
  const id = step.id ?? store.addItem(transaction, { ...item, org, at });
  const isOther =
    !before ||
    before.order !== order ||
    before.offered !== offered ||
    before.fileHash !== item.hash ||
    before.fileOffered !== item.offered;
  if (step.id !== undefined && (isNext || isOther)) {
    const ofFile = { fileHash: item.hash, fileOffered: item.offered };
    store.updateItem(transaction, { id, revision: number, order, offered, ...ofFile, at });
  }
  if (isNext) {
    store.addRevision(transaction, { org, item: id, brought, number, content: JSON.stringify(content), hash, at });
  }
}

/** Says how many there are of each kind. A list of all of them would help nobody. */
function loadEntry({ version, items }) {
  const kinds = Map.groupBy(items.values(), ({ kind }) => kind);
  return {
    action: LOAD,
    text: `loaded version ${version} of the library`,
    changed: [
      { field: VERSION, before: '', after: String(version) },
      ...KINDS.map(({ kind, many }) => ({ field: many, before: '', after: String(kinds.get(kind)?.length ?? 0) })),
    ],
  };
}

/** Every item that changed, with both revisions, and the ids of the rules (BR-CFG-07). */
function importEntry({ loaded, delivered, changes }, { keep, take }) {
  const { added, changed, withdrawn, offeredAgain, reordered } = changes;
  const withRevision = (item, number) => `${titleOf(item)} ${revisionText(number)}`;
  const line = (field) => (pair) => {
    const { item, before } = pair;
    const number = (before?.revision ?? 0) + (changed.includes(pair) || !before ? 1 : 0);
    return {
      field,
      before: before ? withRevision(before, before.revision) : '',
      after: withRevision(item, number) + (!before && !item.offered ? ', not offered' : ''),
    };
  };
  const rules = changed.filter(({ item }) => item.kind === 'pack').map(changesOfRules);
  const idsOf = (part) => rules.flatMap((one) => one[part]).join(', ');
  const orders = KINDS.filter(({ kind }) => reordered.includes(kind)).map(({ many }) => many);
  const lists = [
    { field: ORDER, before: '', after: orders.join(', ') },
    { field: NEW_RULES, before: '', after: idsOf('added') },
    { field: CHANGED_RULES, before: '', after: idsOf('changed') },
    { field: REMOVED_RULES, before: idsOf('removed'), after: '' },
    { field: KEPT, before: '', after: keep.join(', ') },
    { field: TAKEN, before: '', after: take.join(', ') },
  ];
  return {
    action: IMPORT,
    text: `imported version ${delivered} of the library`,
    changed: [
      { field: VERSION, before: String(loaded), after: String(delivered) },
      ...changed.map(line(CHANGED)),
      ...added.map(line(ADDED)),
      ...withdrawn.map(line(WITHDRAWN)),
      ...offeredAgain.map(line(OFFERED_AGAIN)),
      ...lists.filter(({ before, after }) => before || after),
    ],
  };
}

/** Why somebody imports. The command also asks before it opens the database. */
export function readReason(reason = '') {
  const text = reason.trim();
  if (!text) throw new Error('RULE-CFG-14 an import needs a reason. It should say who decided');
  const problem = problemOf(text, LONGEST_REASON);
  if (problem) throw new Error(`The reason ${problem}`);
  return text;
}

/** For the command, before it opens the database: names every mistake in the library of this build. */
export const checkDelivered = (now) => refuse(mistakesIn(deliveredLibrary, now));

export { libraryApi } from './library-routes.mjs';
/** Models, keys, calls and limits. Another service of this capability: the library is needed by projects, long before. */
export { modelApi, modelService } from './models.mjs';
export { previewText } from './preview-text.mjs';
export { modelSender } from './send.mjs';
