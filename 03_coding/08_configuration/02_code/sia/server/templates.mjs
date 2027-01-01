// Templates on pages (BR-CFG-20): the texts of a stage are changed as one draft, tried with the answers of a run, and put into use.
// The questions of a stage and its template are two items with the same id. For people they are one thing with one revision, so
// the template gets the next revision also when only a question changed.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import {
  allowed,
  DRAFT_DISCARD,
  DRAFT_SAVE,
  NOTHING_TO_SAVE,
  notThere,
  numberOf,
  refuse,
  whyMistakes,
} from './drafts.mjs';
import { hashOf, revisionText } from './items.mjs';
import { PARTS, USE_ACTION } from './packs.mjs';
import { changedParts, hasSameParts, questionsIn, shownTemplate, templateFrom } from './page-content.mjs';
import * as pages from './pages-store.mjs';

const [TEMPLATE, QUESTIONS] = ['template', 'question_set'];
const RUN_READ = 'run.read'; // of 02_run
const EARLIER = 'This is an earlier revision. Only the current one can change.';
const NO_CHANGE = 'Only a platform admin changes the template of the platform.';
const NOTHING_NEW = 'Nothing has changed.';
const ONLY_OWN = 'Choose a project of our own company. The answers of a customer are not for trying something.';

/**
 * parts: of drafting. projects: { findProject } of 01_project. stages(): what the stages give for their prompts, see 05_vision.
 * A stage has the name of its template. Both are asked only after the start.
 */
export function templates({ database, now, activity, access, parts, projects, stages }) {
  const { mayChange, created, lastSaved, withRole, change } = parts;

  /** Both items of a stage. set: undefined when it asks no questions. */
  const needed = (source, id) => {
    const template = pages.findItem(source, TEMPLATE, id);
    if (!template) throw notThere();
    return { template, set: pages.findItem(source, QUESTIONS, id) };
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
    const { number } = pages.findRevisionById(source, draft.begun_from);
    const begun = textOf(source, rows, number);
    const mistakes = parts.mistakes(source, changedItems(id, content), begun.content);
    const now = textOf(source, rows, rows.template.revision).content;
    return {
      ...{ content, mistakes, begun: number, version: draft.version },
      shown: {
        ...{ version: draft.version, begun_from: revisionText(number), saved: lastSaved(draft) },
        ...{ content: shownTemplate(content), mistakes, tried: draft.tried_at },
      },
      why:
        parts.whyNewer(rows.template, number, 'template') ??
        whyMistakes(mistakes) ??
        (isSame(content, now) ? NOTHING_NEW : undefined),
    };
  };

  const answer = (person, id, revision, source = database) => {
    const rows = needed(source, id);
    const { template: row } = rows;
    const number = revision === undefined ? row.revision : numberOf(revision);
    const shown = textOf(source, rows, number);
    if (!shown) throw notThere('This revision does not exist.');
    const isEarlier = number !== row.revision;
    const may = mayChange(person);
    const draft = may && !isEarlier ? draftOf(source, id, rows) : { shown: null, why: isEarlier ? EARLIER : NO_CHANGE };
    const { set, template } = shown.content;
    const questions = questionsIn(set);
    const usedIn = (code) => questions.filter(({ used_by: by }) => by.includes(code)).map((one) => one.id);
    return {
      data: {
        ...{ id, name: template.name, stage: template.stage, version: row.version, revision: revisionText(number) },
        ...{ is_own: false, platform_revision: revisionText(row.revision), begun_from: null },
        saved: created(shown.revision),
        sections: template.chunks.map(({ code, title }) => ({ chunk: code, title, used_by_questions: usedIn(code) })),
        content: shownTemplate(shown.content),
        revisions: pages
          .revisionsOf(source, row.id)
          .map((one) => ({ revision: revisionText(one.number), saved: created(one) })),
        draft: draft.shown,
      },
      can: { change: allowed(may ? (isEarlier ? EARLIER : undefined) : NO_CHANGE), use: allowed(draft.why) },
    };
  };
  const write = (transaction, by, entry) => activity.write(transaction, { person: by, ...entry });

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
    if (!mayChange(person)) return new Refusal(403, 'not_allowed', NO_CHANGE);
    if (project.org_id !== access.ownOrganization())
      return new Refusal(422, 'RULE-CFG-50', ONLY_OWN, { fields: { project: ONLY_OWN } });
    return undefined;
  };

  return {
    listTemplates(person) {
      const sets = new Map(pages.itemsWithDrafts(database, QUESTIONS).map((row) => [row.code, read(row)]));
      const may = mayChange(person);
      return {
        data: pages
          .itemsWithDrafts(database, TEMPLATE)
          .map((row) => {
            const { name, stage, chunks } = read(row);
            return {
              ...{
                id: row.code,
                name,
                stage,
                chunks: chunks.length,
                questions: questionsIn(sets.get(row.code)).length,
              },
              ...{ revision: revisionText(row.revision), is_own: false, has_draft: may && row.draft !== null },
            };
          })
          .sort((a, b) => a.stage - b.stage),
      };
    },

    readTemplate: (person, id, revision) => answer(person, id, revision),

    /** given: { seen, begun_from, content }, as in the contract. Also with mistakes. Both items get a draft. */
    saveTemplateDraft(person, id, { seen, begun_from: begun, content: given }) {
      change((transaction) => {
        const { by, stamp } = withRole(person);
        const rows = needed(transaction, id);
        const earlier = draftsIn(transaction, rows);
        const draft = earlier?.draft;
        const revision = parts.beginning(transaction, rows.template, draft, begun);
        const base = textOf(transaction, rows, revision.number);
        if (!hasSameParts(given, base.content))
          refuse('RULE-CFG-47', 'Questions and chunks of a template stay as they are. Only their texts can change.');
        const content = templateFrom(given, base.content);
        // Only the answer to the first request was lost (S03-4).
        const isMine = draft?.changed_by === person.id && (seen === null || draft.version === seen + 1);
        if (isMine && isSame(content, earlier.content) && draft.begun_from === revision.id) throw NOTHING_TO_SAVE;
        parts.refuseOtherDraft(draft, seen, person);
        const version = rows.template.draft_version + 1;
        for (const [name, row] of Object.entries(rows).filter(([, one]) => one))
          pages.saveDraft(transaction, {
            ...{ ...stamp, org: row.org_id, item: row.id, version },
            ...{ begunFrom: base.ids[name], content: JSON.stringify(content[name]) },
          });
        write(transaction, by, {
          action: DRAFT_SAVE,
          text: `saved a draft of the template ${content.template.name}`,
        });
      });
      return answer(person, id);
    },

    /** version: of the draft. */
    discardTemplateDraft(person, id, version) {
      change((transaction) => {
        const { by } = withRole(person);
        const rows = needed(transaction, id);
        const found = draftsIn(transaction, rows);
        if (!found) throw notThere('There is no draft of this template.');
        parts.refuseOtherDraft(found.draft, version, person);
        for (const row of Object.values(rows).filter(Boolean)) pages.removeDraft(transaction, row.id);
        const { name } = found.content.template;
        write(transaction, by, { action: DRAFT_DISCARD, text: `discarded the draft of the template ${name}` });
      });
      return { data: { id, item_is_gone: false } };
    },

    /** given: { version: of the draft, reason } (RULE-CFG-45). */
    useTemplate(person, id, { version, reason: given }, change_) {
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const rows = needed(transaction, id);
        parts.refuseOtherDraft(draftsIn(transaction, rows)?.draft, version, person);
        const reason = parts.reasonOf(given);
        const { content, begun, why } = draftOf(transaction, id, rows);
        if (begun !== rows.template.revision) throw new Refusal(409, 'newer_revision', why);
        if (why) refuse('RULE-CFG-45', why);
        const before = textOf(transaction, rows, rows.template.revision).content;
        const isOther = { set: hashOf(content.set ?? null) !== hashOf(before.set ?? null), template: true };
        // The questions first, see textOf.
        for (const name of ['set', 'template']) {
          const row = rows[name];
          if (!row) continue;
          pages.removeDraft(transaction, row.id);
          if (!isOther[name]) continue;
          const text = { content: JSON.stringify(content[name]), hash: hashOf(content[name]) };
          const number = row.revision + 1;
          pages.addRevision(transaction, { ...stamp, ...text, org: row.org_id, item: row.id, number });
          pages.changeItem(transaction, { ...stamp, id: row.id, revision: number, offered: row.is_offered });
        }
        const [from, to] = [rows.template.revision, rows.template.revision + 1].map(revisionText);
        write(transaction, by, {
          ...{ action: USE_ACTION, reason, text: `put the template ${content.template.name} ${to} into use` },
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
      const problem = whyNoTrial(person, code);
      if (problem) throw problem;
      const rows = needed(database, id);
      const { content, mistakes, begun, version: now_ } = draftOf(database, id, rows);
      if (!content) refuse('RULE-CFG-50', 'There is no draft that can be tried. Change something first.');
      if (version !== undefined) parts.refuseOtherDraft(draftsIn(database, rows).draft, version, person);
      const why = whyMistakes(mistakes);
      if (why) refuse('RULE-CFG-50', why);
      const more = { id, revision: revisionText(begun) };
      return { version: now_, set: { ...more, ...content.set }, template: { ...more, ...content.template } };
    },

    /** given: { version: of the draft, project, run, prompt: B or missing }. Sends and saves nothing. */
    tryTemplate(person, id, { version, project: code, run, prompt }) {
      needed(database, id);
      return { data: stageOf(id).tryPrompt(person, { code, run, prompt, version }) };
    },

    /** Reads and checks the answer to such a prompt. What is kept is only that this draft was tried. */
    checkTrial(person, id, { version, project: code, run, prompt, content, made_from: madeFrom }) {
      const { template } = needed(database, id);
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
        ...{ code, run, prompt, version, content, made_from: madeFrom },
      });
      if (isRead)
        database.housekeeping((transaction) =>
          pages.markTried(transaction, { item: template.id, version, at: timeText(now()) }),
        );
      return { data: { checks, tried: isRead } };
    },
  };
}
