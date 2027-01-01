// Templates on pages (BR-CFG-20): the texts of a stage are changed as one draft, tried with the answers of a run, and put into use.
// The questions of a stage and its template are two items with the same id. For people they are one thing with one revision, so
// the template gets the next revision also when only a question changed.
// A project can have its own (RULE-CFG-52): two items with the same id that belong to it. They begin with the text of the
// platform, and count only once they are in use: is_offered says so, because an own template is offered to nobody else anyway.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { allowed, NOTHING_TO_SAVE, notThere, numberOf, refuse, whyMistakes } from './drafts.mjs';
import { hashOf, revisionText } from './items.mjs';
import { PARTS } from './packs.mjs';
import { changedParts, hasSameParts, questionsIn, shownTemplate, templateFrom } from './page-content.mjs';
import * as pages from './pages-store.mjs';

const [TEMPLATE, QUESTIONS] = ['template', 'question_set'];
const RUN_READ = 'run.read'; // of 02_run
const EARLIER = 'This is an earlier revision. Only the current one can change.';
const NO_CHANGE = 'Only a platform admin changes the template of the platform.';
const NO_CHANGE_OF_OWN = 'Only a project admin changes the template of this project.';
const NOT_BEGUN = 'This is the template of the platform. Make an own one first.';
const HAS_ONE = 'This project has its own template already.';
const ONLY_HERE = 'An own template is tried only with the answers of its project.';
const NOTHING_NEW = 'Nothing has changed.';
const ONLY_OWN = 'Choose a project of our own company. The answers of a customer are not for trying something.';

/**
 * parts: of drafting, which knows whether everything here belongs to the platform or to one project. projects: { findProject } of
 * 01_project. stages(): what the stages give for their prompts, see 05_vision. A stage has the name of its template. Both are
 * asked only after the start.
 */
export function templates({ database, now, access, parts, projects, stages }) {
  const { own, mayChange, whyClosed, created, lastSaved, withRole, change, write } = parts;
  const notAllowed = own === null ? NO_CHANGE : NO_CHANGE_OF_OWN;

  /** Both items of a stage, or undefined. set: undefined when it asks no questions. project: an id, or null. */
  const rowsOf = (source, id, project) => {
    const template = pages.findItem(source, TEMPLATE, id, project);
    return template && { template, set: pages.findItem(source, QUESTIONS, id, project) };
  };
  const ofPlatform = (source, id) => {
    const rows = rowsOf(source, id, null);
    if (!rows) throw notThere();
    return rows;
  };
  /** What can be changed here: the template of the platform, or the own one that was begun. */
  const needed = (source, id) => {
    const platform = ofPlatform(source, id);
    if (own === null) return platform;
    const rows = rowsOf(source, id, own);
    if (!rows) refuse('RULE-CFG-52', NOT_BEGUN);
    return rows;
  };
  /** Whether prompts are made with it. An own one waits for its first use. */
  const counts = ({ template }) => template.project_id === null || template.is_offered === 1;
  /** The revision with which a draft began: { revision: its row, rows: the items that it belongs to, the own ones or the others }. */
  const beginOf = (source, id, rows, draft) => {
    const revision = pages.findRevisionById(source, draft.begun_from);
    return { revision, rows: revision.item_id === rows.template.id ? rows : ofPlatform(source, id) };
  };
  const read = (row) => row && JSON.parse(row.content);
  /**
   * What a stage said when its template had this revision: { revision: the row of the template, content: { set, template }, ids }.
   * Questions never change without their template, and are written before it.
   */
  const textOf = (source, rows, number) => {
    const revision = pages.findRevision(source, rows.template.id, number);
    if (!revision) return undefined;
    const ofSet =
      rows.set &&
      (number === rows.template.revision
        ? pages.findRevision(source, rows.set.id, rows.set.revision)
        : pages.revisionBefore(source, rows.set.id, revision.id));
    return {
      ...{ revision, content: { set: read(ofSet), template: read(revision) } },
      ids: { set: ofSet?.id ?? null, template: revision.id },
    };
  };
  const draftsIn = (source, { set, template }) => {
    const draft = pages.findDraft(source, template.id);
    return draft && { draft, content: { set: read(set && pages.findDraft(source, set.id)), template: read(draft) } };
  };
  const changedItems = (id, { set, template }) => [
    ...(set ? [{ kind: QUESTIONS, code: id, content: set }] : []),
    { kind: TEMPLATE, code: id, content: template },
  ];
  const isSame = (one, other) =>
    hashOf(one.template) === hashOf(other.template) && hashOf(one.set ?? null) === hashOf(other.set ?? null);

  /** The draft as the page needs it, and why it cannot be used: { shown, why, begun, content }. */
  const draftOf = (source, id, rows) => {
    const found = draftsIn(source, rows);
    if (!found) return { shown: null, why: NOTHING_NEW };
    const { draft, content } = found;
    const first = beginOf(source, id, rows, draft);
    const { number } = first.revision;
    const begun = textOf(source, first.rows, number);
    const mistakes = parts.mistakes(source, changedItems(id, content), begun.content);
    const isInUse = counts(rows);
    const now = isInUse ? textOf(source, rows, rows.template.revision).content : begun.content;
    return {
      ...{ content, mistakes, begun: number, isOwn: first.rows.template.project_id !== null, version: draft.version },
      shown: {
        ...{ version: draft.version, begun_from: revisionText(number), saved: lastSaved(draft) },
        ...{ content: shownTemplate(content), mistakes, tried: draft.tried_at },
      },
      why:
        (isInUse ? parts.whyNewer(rows.template, number, 'template') : undefined) ??
        whyMistakes(mistakes) ??
        (isSame(content, now) ? NOTHING_NEW : undefined),
    };
  };

  /** What the page of a template shows: that of the platform, or in a project the own one once it was begun. */
  const answer = (person, id, revision, source = database) => {
    const platform = ofPlatform(source, id);
    const ofProject = own === null ? undefined : rowsOf(source, id, own);
    const rows = ofProject ?? platform;
    const { template: row } = rows;
    const isInUse = counts(rows);
    const isEarlier = revision !== undefined && !(isInUse && numberOf(revision) === row.revision);
    // Until the own one is in use, the project uses that of the platform.
    const inUse = isInUse ? rows : platform;
    const shown = isEarlier ? textOf(source, rows, numberOf(revision)) : textOf(source, inUse, inUse.template.revision);
    if (!shown) throw notThere('This revision does not exist.');
    const may = mayChange(person);
    const closed = whyClosed(person, notAllowed) ?? (isEarlier ? EARLIER : undefined);
    const hasDraft = may && !isEarlier && (own === null || ofProject);
    const draft = hasDraft ? draftOf(source, id, rows) : { shown: null, why: closed ?? NOT_BEGUN };
    const begunFrom = ofProject && pages.findRevisionById(source, row.begun_from).number;
    const { set, template } = shown.content;
    const questions = questionsIn(set);
    const usedIn = (code) => questions.filter(({ used_by: by }) => by.includes(code)).map((one) => one.id);
    return {
      data: {
        ...{ id, name: template.name, stage: template.stage, version: row.version },
        revision: isInUse || isEarlier ? revisionText(shown.revision.number) : null,
        ...{ is_own: ofProject !== undefined, platform_revision: revisionText(platform.template.revision) },
        begun_from: ofProject ? revisionText(begunFrom) : null,
        saved: created(isInUse || isEarlier ? shown.revision : row),
        sections: template.chunks.map(({ code, title, for_each = null }) => ({
          ...{ chunk: code, title, for_each, used_by_questions: usedIn(code) },
        })),
        content: shownTemplate(shown.content),
        revisions: pages
          .revisionsOf(source, row.id)
          .map((one) => ({ revision: revisionText(one.number), saved: created(one) })),
        draft: draft.shown,
      },
      can: { change: allowed(closed), use: allowed(closed ?? draft.why) },
    };
  };

  /** The stage that makes prompts with this template. */
  const stageOf = (id) => {
    const stage = stages().find(({ name }) => name === id);
    if (!stage) throw notThere('This template has no stage that makes prompts with it.');
    return stage;
  };
  /** Why this person cannot try a template with the answers of this project, or undefined (RULE-CFG-50). */
  const whyNoTrial = (person, code) => {
    const project = projects.findProject(code);
    if (!project || !access.mayUse(person.id, RUN_READ, project))
      return new Refusal(404, 'not_found', 'This project does not exist, or you cannot open it.');
    if (!mayChange(person)) return new Refusal(403, 'not_allowed', notAllowed);
    const closed = whyClosed(person);
    if (closed) return new Refusal(422, 'RULE-PRJ-20', closed);
    // The answers of a customer try only the template of this customer's own project (S04-10).
    const isPossible = own === null ? project.org_id === access.ownOrganization() : project.id === own;
    if (isPossible) return undefined;
    const why = own === null ? ONLY_OWN : ONLY_HERE;
    return new Refusal(422, 'RULE-CFG-50', why, { fields: { project: why } });
  };

  const refuseTrial = (person, code) => {
    const problem = whyNoTrial(person, code);
    if (problem) throw problem;
  };

  /** Writes { set, template } as the draft of both items. */
  const saveBoth = (transaction, rows, { content, begunFrom, version, stamp }) => {
    for (const [name, row] of Object.entries(rows).filter(([, one]) => one))
      pages.saveDraft(transaction, {
        ...{ ...stamp, org: row.org_id, item: row.id, version },
        ...{ begunFrom: begunFrom[name], content: JSON.stringify(content[name]) },
      });
  };
  const removeBoth = (transaction, rows, { stamp, endsToo }) => {
    for (const row of Object.values(rows).filter(Boolean)) {
      pages.removeDraft(transaction, row.id);
      if (endsToo) pages.removeItem(transaction, { ...stamp, id: row.id });
    }
  };

  return {
    listTemplates(person) {
      const may = mayChange(person);
      const listed = (kind, project) =>
        new Map(pages.itemsWithDrafts(database, kind, project).map((row) => [row.code, row]));
      const ofProject = own === null ? new Map() : listed(TEMPLATE, own);
      const ownSets = own === null ? new Map() : listed(QUESTIONS, own);
      const sets = listed(QUESTIONS, null);
      return {
        data: [...listed(TEMPLATE, null).values()]
          .map((platform) => {
            const mine = ofProject.get(platform.code);
            const isOwn = mine !== undefined && counts({ template: mine });
            const row = isOwn ? mine : platform;
            const { name, stage, chunks } = read(row);
            const hasDraft = (own === null ? platform : mine)?.draft ?? null;
            return {
              ...{
                id: row.code,
                name,
                stage,
                chunks: chunks.length,
                questions: questionsIn(read((isOwn ? ownSets : sets).get(row.code))).length,
              },
              ...{ revision: revisionText(row.revision), is_own: isOwn, has_draft: may && hasDraft !== null },
            };
          })
          .sort((a, b) => a.stage - b.stage),
      };
    },

    readTemplate: (person, id, revision) => answer(person, id, revision),

    /** RULE-CFG-52: both items of the project, with a draft that has the text of the platform. Nothing counts yet. */
    beginOwnTemplate(person, id, change_) {
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const platform = ofPlatform(transaction, id);
        if (rowsOf(transaction, id, own)) refuse('RULE-CFG-52', HAS_ONE);
        const { content, ids } = textOf(transaction, platform, platform.template.revision);
        const kinds = { set: QUESTIONS, template: TEMPLATE };
        const rows = Object.fromEntries(
          Object.entries(kinds)
            .filter(([name]) => content[name])
            .map(([name, kind]) => {
              const earlier = pages.anyItem(transaction, kind, id, own);
              const place = { ...stamp, org: parts.org(), project: own, kind, code: id };
              const item = earlier?.id ?? pages.addNewItem(transaction, place);
              pages.beginItem(transaction, { ...stamp, id: item, begunFrom: ids[name] });
              return [name, pages.anyItem(transaction, kind, id, own)];
            }),
        );
        const version = rows.template.draft_version + 1;
        saveBoth(transaction, rows, { content, begunFrom: ids, version, stamp });
        const from = revisionText(platform.template.revision);
        const text = `began an own template ${content.template.name} with ${from} of the platform`;
        write(transaction, by, 'template_begin', { text });
        return answer(person, id, undefined, transaction);
      });
    },

    /**
     * version: of the own template. draft: version of its draft that the page saw, or undefined. Its revisions stay, and the draft
     * goes, so nobody may end it without having seen that one (AD-9). The next prompt is made with that of the platform.
     */
    endOwnTemplate(person, id, { version, draft: seen = null }) {
      change((transaction) => {
        const { by, stamp } = withRole(person);
        ofPlatform(transaction, id);
        const rows = rowsOf(transaction, id, own);
        if (!rows) throw notThere('This project has no template of its own.');
        parts.refuseOtherItem(rows.template, version, person);
        const waiting = draftsIn(transaction, rows);
        parts.refuseOtherDraft(waiting?.draft, seen, person);
        const { name } =
          waiting?.content.template ?? read(pages.findRevision(transaction, rows.template.id, rows.template.revision));
        removeBoth(transaction, rows, { stamp, endsToo: true });
        write(transaction, by, 'template_end', {
          text: `ended the own template ${name}${waiting ? ', with its draft' : ''}`,
        });
      });
      return answer(person, id);
    },

    /** given: { seen, begun_from, content }, as in the contract. Also with mistakes. Both items get a draft. */
    saveTemplateDraft(person, id, { seen, begun_from: begun, content: given }) {
      change((transaction) => {
        const { by, stamp } = withRole(person);
        const rows = needed(transaction, id);
        const earlier = draftsIn(transaction, rows);
        const draft = earlier?.draft;
        // Only the answer to the first request was lost (S03-4). Everybody else has to see what is there first.
        const isMine = draft?.changed_by === person.id && (seen === null || draft.version === seen + 1);
        if (!isMine) parts.refuseOtherDraft(draft, seen, person);
        // The first draft of an own template stays with the one of the platform (RULE-CFG-53).
        const first = counts(rows)
          ? { revision: parts.beginning(transaction, rows.template, draft, begun), rows }
          : beginOf(transaction, id, rows, draft);
        const { revision } = first;
        if (!counts(rows) && begun !== revisionText(revision.number)) parts.refuseBeginning();
        const base = textOf(transaction, first.rows, revision.number);
        if (!hasSameParts(given, base.content))
          refuse('RULE-CFG-47', 'Questions and chunks of a template stay as they are. Only their texts can change.');
        const content = templateFrom(given, base.content);
        if (isMine && isSame(content, earlier.content) && draft.begun_from === revision.id) throw NOTHING_TO_SAVE;
        parts.refuseOtherDraft(draft, seen, person);
        const version = rows.template.draft_version + 1;
        saveBoth(transaction, rows, { content, begunFrom: base.ids, version, stamp });
        write(transaction, by, 'draft_save', { text: `saved a draft of the template ${content.template.name}` });
      });
      return answer(person, id);
    },

    /** version: of the draft. An own template that was never in use, or not since it ended, goes with it. */
    discardTemplateDraft(person, id, version) {
      let isGone;
      change((transaction) => {
        const { by, stamp } = withRole(person);
        const rows = needed(transaction, id);
        const found = draftsIn(transaction, rows);
        if (!found) throw notThere('There is no draft of this template.');
        parts.refuseOtherDraft(found.draft, version, person);
        isGone = !counts(rows);
        removeBoth(transaction, rows, { stamp, endsToo: isGone });
        const { name } = found.content.template;
        const what = isGone ? 'the own template' : 'the draft of the template';
        write(transaction, by, 'draft_discard', { text: `discarded ${what} ${name}` });
      });
      return { data: { id, item_is_gone: isGone } };
    },

    /** given: { version: of the draft, reason } (RULE-CFG-45). */
    useTemplate(person, id, { version, reason: given }, change_) {
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const rows = needed(transaction, id);
        parts.refuseOtherDraft(draftsIn(transaction, rows)?.draft, version, person);
        const reason = parts.reasonOf(given);
        const { content, begun, why } = draftOf(transaction, id, rows);
        const isInUse = counts(rows);
        if (isInUse && begun !== rows.template.revision) throw new Refusal(409, 'newer_revision', why);
        if (why) refuse('RULE-CFG-45', why);
        const inUse = isInUse ? rows : ofPlatform(transaction, id);
        const before = textOf(transaction, inUse, isInUse ? rows.template.revision : begun).content;
        // The questions first, see textOf.
        for (const name of ['set', 'template']) {
          const row = rows[name];
          if (!row) continue;
          pages.removeDraft(transaction, row.id);
          const text = { content: JSON.stringify(content[name]), hash: hashOf(content[name]) };
          const last = pages.findRevision(transaction, row.id, row.revision);
          const isOther = name === 'template' || last?.content_hash !== text.hash;
          const number = row.revision + (isOther ? 1 : 0);
          if (isOther) pages.addRevision(transaction, { ...stamp, ...text, org: row.org_id, item: row.id, number });
          if (isOther || !isInUse)
            pages.changeItem(transaction, { ...stamp, id: row.id, revision: number, offered: 1 });
        }
        const [from, to] = [
          isInUse ? revisionText(rows.template.revision) : '',
          revisionText(rows.template.revision + 1),
        ];
        write(transaction, by, 'use', {
          ...{ reason, text: `put the template ${content.template.name} ${to} into use` },
          changed: [
            { field: 'Revision', before: from, after: to },
            { field: PARTS, before: '', after: changedParts(before, content).join(', ') },
          ],
        });
        return answer(person, id, undefined, transaction);
      });
    },

    /* ---- Trying a draft (RULE-CFG-50) ---- */
    /** Whether a person may let SIA ask a model with a draft, and for the answers of this project. */
    mayTry: (person, code) => whyNoTrial(person, code) === undefined,
    /**
     * For a stage: the draft in the place of the template, { set, template } with the revision with which it began. version:
     * of the draft that the page saw, or undefined for the one of now.
     */
    draftOf(person, id, { code, version }) {
      refuseTrial(person, code);
      const rows = needed(database, id);
      const { content, mistakes, begun, isOwn, version: now_ } = draftOf(database, id, rows);
      if (!content) refuse('RULE-CFG-50', 'There is no draft that can be tried. Change something first.');
      if (version !== undefined) parts.refuseOtherDraft(draftsIn(database, rows).draft, version, person);
      const why = whyMistakes(mistakes);
      if (why) refuse('RULE-CFG-50', why);
      const more = { id, revision: revisionText(begun), own: isOwn };
      return { version: now_, set: { ...more, ...content.set }, template: { ...more, ...content.template } };
    },

    /** given: { version: of the draft, project, run, prompt: B or missing }. Sends and saves nothing. */
    tryTemplate(person, id, { version, project: code, run, prompt }) {
      needed(database, id);
      refuseTrial(person, code);
      return { data: stageOf(id).tryPrompt(person, { code, run, prompt, version, own: own !== null }) };
    },

    /** Reads and checks the answer to such a prompt. What is kept is only that this draft was tried. */
    checkTrial(person, id, { version, project: code, run, prompt, content, made_from: madeFrom }) {
      const { template } = needed(database, id);
      refuseTrial(person, code);
      const inputs = madeFrom?.inputs;
      const isReadable =
        inputs !== null &&
        typeof inputs === 'object' &&
        Object.values(inputs).every((value) => value === null || typeof value === 'string');
      if (!isReadable) {
        const message = 'Make the prompt again first.';
        throw new Refusal(400, 'wrong_input', message, { fields: { made_from: message } });
      }
      // A call can have begun with an earlier draft. Its answer says nothing about this one.
      if (madeFrom.draft !== version)
        refuse('RULE-CFG-50', 'This answer belongs to an earlier draft. Send or copy the prompt of this one.');
      const { isRead, checks } = stageOf(id).checkTrial(person, {
        ...{ code, run, prompt, version, own: own !== null, content, made_from: madeFrom },
      });
      if (isRead)
        database.housekeeping((transaction) =>
          pages.markTried(transaction, { item: template.id, version, at: timeText(now()) }),
        );
      return { data: { checks, tried: isRead } };
    },
  };
}
