// Starting a run (BR-RUN-01 to BR-RUN-03).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { runCode } from './codes.mjs';
import { partsOf } from './configuration.mjs';
import * as store from './store.mjs';
import { STATUS, STATUS_CHANGE } from './switch.mjs';

const START = 'run_start';
export const START_FEATURE = 'run.start';
export const START_ACTIONS = [{ action: START, ...STATUS_CHANGE }];
const LONGEST_PURPOSE = 200; // as in the contract

/** RULE-RUN-02 */
function readPurpose(given) {
  const purpose = cleanLine(given);
  const problem = purpose && problemOf(purpose, LONGEST_PURPOSE);
  const wrong = purpose ? problem && `This ${problem}.` : 'Say what the run is for.';
  if (wrong) throw new Refusal(400, 'wrong_input', wrong, { fields: { purpose: wrong } });
  return purpose;
}

/** switching, reading: the parts of the run service with these names. */
export const starting = ({ now, activity, access, projects, switching, reading }) => ({
  /**
   * Starts the next run of a project, which takes the place of the active one. person: what the check gave.
   * given: { purpose, replaces: the active run that the dialog named, or null }. change: the one of the request key.
   */
  startRun(person, code, { purpose: text, replaces }, change) {
    const purpose = readPurpose(text);
    return change((transaction) => {
      // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
      const role = access.roleWith(person.id, START_FEATURE, projects.findProject(code));
      if (!role) throw new Refusal(403, 'not_allowed', 'You cannot start a run any more. Ask a project admin.');
      const project = projects.requireApproved(code); // RULE-RUN-01
      const who = { id: person.id, name: person.name, role };
      const at = timeText(now());
      const stamp = { org: project.org_id, at, by: person.id };
      const active = switching.runToReplace(transaction, project, replaces, person);
      const number = store.highestNumber(transaction, project.id) + 1; // RULE-RUN-03
      if (active) {
        const because = `${runCode(number)} was started`;
        switching.deactivate(transaction, { project, run: active, because, person: who, at }); // RULE-RUN-06
      }
      const run = store.addRun(transaction, { ...stamp, project: project.id, number, purpose });
      for (const part of partsOf(projects.snapshot(code)))
        store.addConfiguration(transaction, { ...stamp, run, ...part }); // RULE-RUN-05
      activity.write(transaction, {
        ...{ action: START, person: who },
        // Without the purpose: an entry stays when the run is deleted, and the purpose does not.
        text: 'started the run',
        ...{ project: { id: project.id, code }, run: number },
        changed: [{ field: STATUS, before: '', after: 'Active' }],
        ...{ ramText: `${runCode(number)} was started`, ramItem: { kind: 'run', code: runCode(number) } },
      });
      return reading.getRun(person, code, runCode(number));
    });
  },
});
