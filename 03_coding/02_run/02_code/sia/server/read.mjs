// The runs of a project as the pages get them, and what this person may do now (AD-3).
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode } from './codes.mjs';
import { comparedParts, noticesOf, partsOf } from './configuration.mjs';
import { documentsOf, notValidated, progressOf } from './documents.mjs';
import { START_FEATURE } from './start.mjs';
import * as store from './store.mjs';
import { runOf, SWITCH_FEATURE, whyNoSwitch } from './switch.mjs';

const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });

/** What no story has built yet. Each of these leaves this list with the story that brings it. */
const NOT_YET = allowed('SIA cannot do this yet.');
const LATEST = 8; // entries of the activity log, as in the contract
const PUBLISHED = { in_ram: false, shown: null, changes_since: null, state: 'idle' };

const statusOf = (row) => (row.is_active === 1 ? 'active' : 'inactive');

export function reading({ database, activity, access, projects }) {
  const activeOf = (project) => {
    const active = store.activeRun(database, project.id);
    return active ? runCode(active.number) : null;
  };

  /** Why this person cannot use a feature in this project now, or undefined. ask: the text without the feature. */
  const whyNot = (person, project, code, feature, ask) => {
    if (!access.mayUse(person.id, feature, project)) return ask;
    try {
      projects.requireApproved(code);
      return undefined;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return error.message;
    }
  };

  /** What this person can do with the runs of a project: a function that gives "can" for the row of one of them. */
  const canIn = (person, project, code) => {
    const why = whyNot(person, project, code, SWITCH_FEATURE, 'Ask a project admin to activate or deactivate a run.');
    const switchTo = (row, isActive) => allowed(why ?? whyNoSwitch(row, isActive)?.[1]);
    return (row) => ({
      ...{ activate: switchTo(row, 1), deactivate: switchTo(row, 0) },
      ...{ publish: NOT_YET, delete: NOT_YET },
    });
  };

  return {
    /** Every run that is not deleted, the newest first. The check has found the project already. */
    listRuns(person, code, { limit }) {
      const project = projects.findProject(code);
      const rows = store.listRuns(database, project.id, limit + 1);
      const canOf = canIn(person, project, code);
      const progress = progressOf(database, rows);
      return {
        data: rows.slice(0, limit).map((row) => ({
          run: runCode(row.number),
          purpose: row.purpose,
          status: statusOf(row),
          in_ram: PUBLISHED.in_ram,
          started_at: row.created_at,
          progress: progress.get(row.id),
          version: row.version,
          can: canOf(row),
        })),
        more: rows.length > limit,
        active: activeOf(project),
        notices: [],
        can: { start: allowed(whyNot(person, project, code, START_FEATURE, 'Ask a project admin to start a run.')) },
      };
    },

    /** One run for this person, also inside the change that made it. run: its code, RUN-003. */
    getRun(person, code, run) {
      const project = projects.findProject(code);
      const row = runOf(database, project, run);
      const documents = documentsOf(database, row.id);
      const configuration = comparedParts(store.configurationOf(database, row.id), partsOf(projects.snapshot(code)));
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
          active: activeOf(project),
          documents,
          configuration,
          published: PUBLISHED,
          facts: [],
          notices: noticesOf(configuration),
          activity: activity.ofRun(project.id, row.number, LATEST),
        },
        can: canIn(person, project, code)(row),
      };
    },
  };
}
