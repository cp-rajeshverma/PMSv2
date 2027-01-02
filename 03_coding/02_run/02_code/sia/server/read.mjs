// The runs of a project as the pages get them, and what this person may do now (AD-3).
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode } from './codes.mjs';
import { comparedParts, noticesOf } from './configuration.mjs';
import { chunksOfRun, documentsOf, notValidated, progressOf } from './documents.mjs';
import { DELETE_FEATURE, PUBLISH_FEATURE } from './published.mjs';
import { START_FEATURE } from './start.mjs';
import * as store from './store.mjs';
import { runOf, SWITCH_FEATURE, whyNoSwitch } from './switch.mjs';

const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });

const LATEST = 8; // entries of the activity log, as in the contract
const ARCHIVED = 'This project is archived. Its runs can be read, and nothing about them changes.';
const NOT_APPROVED = 'This project is not approved yet. Its first run can start after a platform admin approved it.';
const NONE_ACTIVE = 'No run is active. Documents can be read, but drafts can only be saved into an active run.';
const NOT_ACTIVE = 'This run is not active. Its documents can be read, not changed.';
const NO_SAVING = 'so nothing can be saved.';

const statusOf = (row) => (row.is_active === 1 ? 'active' : 'inactive');

/** published: of published.mjs. later: of later-modules.mjs. partsNow(code): the configuration of now, see configuration.mjs. */
export function reading({ database, activity, access, projects, published, later, partsNow }) {
  const activeOf = (project) => {
    const active = store.activeRun(database, project.id);
    return active ? runCode(active.number) : null;
  };

  /** Why nobody can work in this project now, as a refusal, or undefined. */
  const closed = (code) => {
    try {
      projects.requireApproved(code);
      return undefined;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return error;
    }
  };
  /**
   * Why this person cannot use a feature in this project now, or undefined. ask: the text without the feature. The project
   * comes first: while it is archived a project admin could not help either.
   */
  const whyNot = (person, project, code, feature, ask) =>
    closed(code)?.message ?? (access.mayUse(person.id, feature, project) ? undefined : ask);

  /** While nobody can work in the project, only this counts: { kind, text }, or undefined. */
  const noticeOfProject = (code) => {
    const { code: reason } = closed(code) ?? {};
    if (!reason) return undefined;
    return { kind: 'info', text: reason === 'RULE-PRJ-20' ? ARCHIVED : NOT_APPROVED };
  };
  /** What everybody has to know who sees the runs of this project. */
  const noticesOfList = (code, { hasRuns, active }) => {
    const ofProject = noticeOfProject(code);
    if (ofProject) return [ofProject];
    return hasRuns && active === null ? [{ kind: 'warn', text: NONE_ACTIVE }] : [];
  };
  /** Why nothing can be saved into this run (RULE-RUN-07). active: the code of the active run, or null. */
  const noticesOfRun = (code, run, active) => {
    const ofProject = noticeOfProject(code);
    if (ofProject) return [ofProject];
    if (active === null) return [{ kind: 'warn', text: NONE_ACTIVE }];
    return active === run ? [] : [{ kind: 'info', text: NOT_ACTIVE }];
  };

  /** The same for a button that saves, or undefined. */
  const whyNoSave = (code, run, active) => {
    const why = closed(code)?.message;
    if (why || active === run) return why;
    if (active === null) return `No run is active, ${NO_SAVING} A project admin can activate one.`;
    return `${run} is not the active run, ${NO_SAVING}`;
  };

  /** What this person can do with the runs of a project: a function that gives "can" for the row of one of them. */
  const canIn = (person, project, code) => {
    const why = whyNot(person, project, code, SWITCH_FEATURE, 'Ask a project admin to activate or deactivate a run.');
    const switchTo = (row, isActive) => allowed(why ?? whyNoSwitch(row, isActive)?.[1]);
    const whyNoPublish = whyNot(person, project, code, PUBLISH_FEATURE, 'Ask a project admin to publish a run.');
    const whyNoDelete = whyNot(person, project, code, DELETE_FEATURE, 'Ask a project admin to delete a run.');
    const whyNotDeleted = published.deletionIn(project, code);
    return (row) => ({
      ...{ activate: switchTo(row, 1), deactivate: switchTo(row, 0) },
      publish: allowed(whyNoPublish ?? published.whyNot(project, code, row)?.[1]),
      delete: allowed(whyNoDelete ?? whyNotDeleted(row)?.[1]),
    });
  };

  return {
    /** For a module that looks at the active run: its code, or null. */
    activeRun: (code) => activeOf(projects.findProject(code)),

    /** For modules that keep something about a run after it is gone: [{ number, status: active, inactive or deleted }]. */
    statusesOf: (code) =>
      store.allNumbers(database, projects.findProject(code).id).map((row) => ({
        ...{ number: row.number, status: row.deleted_at === null ? statusOf(row) : 'deleted' },
      })),

    /** Every run that is not deleted, the newest first. The check has found the project already. */
    listRuns(person, code, { limit }) {
      const project = projects.findProject(code);
      const rows = store.listRuns(database, project.id, limit + 1);
      const canOf = canIn(person, project, code);
      const progress = progressOf(database, rows);
      const active = activeOf(project);
      const isShown = published.shownIn(project);
      return {
        data: rows.slice(0, limit).map((row) => ({
          run: runCode(row.number),
          purpose: row.purpose,
          status: statusOf(row),
          in_ram: isShown(row),
          started_at: row.created_at,
          progress: progress.get(row.id),
          version: row.version,
          can: canOf(row),
        })),
        more: rows.length > limit,
        active,
        notices: [
          ...noticesOfList(code, { hasRuns: rows.length > 0, active }),
          ...published.noticesOfList(project, code, !closed(code)),
        ],
        can: { start: allowed(whyNot(person, project, code, START_FEATURE, 'Ask a project admin to start a run.')) },
      };
    },

    /**
     * For the page of a stage, which says the same as the page of the run: { id, number, org_id, project_id, why: why nothing
     * can be saved into this run now, or undefined, notices: [{ kind, text }] }. Also of an inactive run.
     */
    placeOf(code, run) {
      const project = projects.findProject(code);
      const { id, number } = runOf(database, project, run);
      const active = activeOf(project);
      const place = { id, number, org_id: project.org_id, project_id: project.id };
      return { ...place, why: whyNoSave(code, run, active), notices: noticesOfRun(code, run, active) };
    },

    /**
     * For a module that looks at a whole run: every document with its chunks, in the order of the page of the run and without
     * their texts (S07-3): [{ code, type, title, stage, revision, chunks: [{ code, title, status, reason, version, page: left out
     * when the run is not active, or the stage has none }] }]. Also of an inactive run.
     */
    documentsIn(code, run) {
      const project = projects.findProject(code);
      const row = runOf(database, project, run);
      const isActive = activeOf(project) === run;
      return chunksOfRun(database, row.id).map(({ id: _id, type, chunks, ...document }) => ({
        ...{ ...document, type },
        chunks: chunks.map((chunk) => {
          const page = isActive ? later.pageOf(type, { code, run, chunk: chunk.code }) : undefined;
          return page === undefined ? chunk : { ...chunk, page };
        }),
      }));
    },

    /** One run for this person, also inside the change that made it. run: its code, RUN-003. */
    getRun(person, code, run) {
      const project = projects.findProject(code);
      const row = runOf(database, project, run);
      const active = activeOf(project);
      // Only the active run can be worked on, so only its chunks lead to a page.
      const pageOf = (type, chunk) => (active === run ? later.pageOf(type, { code, run, chunk }) : undefined);
      const documents = documentsOf(database, row.id, projects.outputFolder(code), pageOf);
      const configuration = comparedParts(store.configurationOf(database, row.id), partsNow(code));
      return {
        data: {
          run,
          purpose: row.purpose,
          status: statusOf(row),
          version: row.version,
          changes: row.changes,
          started_at: row.created_at,
          started_by: access.nameOfUser(row.created_by),
          progress: progressOf(database, [row]).get(row.id),
          not_validated: notValidated(documents),
          active,
          documents,
          configuration,
          published: published.ofRun(project, code, row),
          facts: later.factsOf({ person, project, run: row.number }),
          notices: [
            ...noticesOfRun(code, run, active),
            ...published.noticesOfRun(project, code, row, !closed(code)),
            ...noticesOf(configuration),
          ],
          activity: activity.ofRun(project.id, row.number, LATEST),
        },
        can: canIn(person, project, code)(row),
      };
    },
  };
}
