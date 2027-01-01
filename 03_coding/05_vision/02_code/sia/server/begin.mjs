// What every change of the vision has in common.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { SAVE_FEATURE } from './features.mjs';
import { contentIn, NOT_LOADED } from './read.mjs';
import * as store from './store.mjs';

/**
 * begin(transaction, person, code, run), inside the change and in this order: the role, the run, the library. Gives the run,
 * the parts of the library, the answers as they are, and who does it. runs: the service of 02_run. reading: of read.mjs.
 */
export const beginning =
  ({ now, access, projects, runs, reading }) =>
  (transaction, person, code, run) => {
    // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
    const role = access.roleWith(person.id, SAVE_FEATURE, projects.findProject(code));
    if (!role) {
      const message = 'You cannot change this vision any more. Ask a project admin.';
      throw new Refusal(403, 'not_allowed', message);
    }
    runs.placeOf(code, run); // a run that is not there is said before one that is not active
    const active = runs.requireActive(code, run);
    const parts = reading.loaded(active.project.id);
    if (!parts) throw new Refusal(422, 'not_loaded', `${NOT_LOADED} A platform admin imports the library first.`);
    const row = store.findInput(transaction, active.id);
    return {
      ...{ run: active, ...parts, row, saved: contentIn(row, parts.set) },
      person: { id: person.id, name: person.name, role },
      stamp: { org: active.project.org_id, at: timeText(now()), by: person.id },
    };
  };
