// The runs of a project as the pages get them, and what this person may do now (AD-3).
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode, runNumber } from './codes.mjs';
import { comparedParts, partsOf } from './configuration.mjs';
import { START_FEATURE } from './start.mjs';
import * as store from './store.mjs';

const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });

/** What no story has built yet. Each of these leaves this list with the story that brings it. */
const NOT_YET = allowed('SIA cannot do this yet.');
const CAN = { activate: NOT_YET, deactivate: NOT_YET, publish: NOT_YET, delete: NOT_YET };
const PROGRESS = { documents: 0, chunks: 0, validated: 0 };
const PUBLISHED = { in_ram: false, shown: null, changes_since: null, state: 'idle' };

const statusOf = (row) => (row.is_active === 1 ? 'active' : 'inactive');

export function reading({ database, access, projects }) {
  const activeOf = (project) => {
    const active = store.activeRun(database, project.id);
    return active ? runCode(active.number) : null;
  };

  /** Why this person cannot start a run now, or undefined. project: { id, org_id }. */
  const whyNoStart = (person, project, code) => {
    if (!access.mayUse(person.id, START_FEATURE, project)) return 'Ask a project admin to start a run.';
    try {
      projects.requireApproved(code);
      return undefined;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return error.message;
    }
  };

  return {
    /** Every run that is not deleted, the newest first. The check has found the project already. */
    listRuns(person, code, { limit }) {
      const project = projects.findProject(code);
      const rows = store.listRuns(database, project.id, limit + 1);
      return {
        data: rows.slice(0, limit).map((row) => ({
          run: runCode(row.number),
          purpose: row.purpose,
          status: statusOf(row),
          in_ram: PUBLISHED.in_ram,
          started_at: row.created_at,
          progress: PROGRESS,
          version: row.version,
          can: CAN,
        })),
        more: rows.length > limit,
        active: activeOf(project),
        notices: [],
        can: { start: allowed(whyNoStart(person, project, code)) },
      };
    },

    /** One run, also inside the change that made it. run: its code, RUN-003. */
    getRun(code, run) {
      const project = projects.findProject(code);
      const row = store.findRun(database, project.id, runNumber(run));
      if (!row) throw new Refusal(404, 'not_found', 'This run does not exist, or you cannot open it.');
      return {
        data: {
          run,
          purpose: row.purpose,
          status: statusOf(row),
          version: row.version,
          changes: row.changes,
          started_at: row.created_at,
          started_by: access.nameOfUser(row.created_by),
          progress: PROGRESS,
          not_validated: 0,
          active: activeOf(project),
          documents: [],
          configuration: comparedParts(store.configurationOf(database, row.id), partsOf(projects.snapshot(code))),
          published: PUBLISHED,
          ...{ facts: [], notices: [], activity: [] },
        },
        can: CAN,
      };
    },
  };
}
