// Which run of a project is the active one (RULE-RUN-06, RULE-RUN-09).
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode, runNumber } from './codes.mjs';
import * as store from './store.mjs';

const DEACTIVATE = 'run_deactivate';
export const STATUS = 'Status';
export const STATUS_CHANGE = { area: 'runs', ramType: 'status_change', fields: [STATUS] };
export const SWITCH_ACTIONS = [{ action: DEACTIVATE, ...STATUS_CHANGE }];

export function switching({ activity, access }) {
  /** AD-9: who changed which run is active, and when. seen: the run that the page named, or null. */
  const changed = (transaction, project, active, seen, person) => {
    const run = active ?? store.findRun(transaction, project.id, runNumber(seen));
    if (!run) return new Refusal(409, 'changed', `${seen} is not active any more, so nothing was done.`);
    const by = access.nameOfUser(run.changed_by);
    const who = run.changed_by === person.id ? 'You' : by;
    const did = !active ? 'deactivated' : run.version === 1 ? 'started' : 'activated';
    return new Refusal(409, 'changed', `${who} ${did} ${runCode(run.number)} in the meantime, so nothing was done.`, {
      changed: { at: run.changed_at, by },
    });
  };

  return {
    /**
     * Inside a change: the run that an action takes the place of, or undefined when none is active. replaces: the one
     * that the person read in the dialog, or null. If it is another one by now, nothing is done (RULE-RUN-09).
     */
    runToReplace(transaction, project, replaces, person) {
      const active = store.activeRun(transaction, project.id);
      if ((active ? runCode(active.number) : null) !== replaces)
        throw changed(transaction, project, active, replaces, person);
      return active;
    },

    /**
     * Inside a change: switches a run off, with an entry of its own (RULE-ACT-01). because: for the team only, since RAM
     * must not name a run that nobody published (RULE-ACT-18).
     */
    deactivate(transaction, { project, run, because, person, at }) {
      const code = runCode(run.number);
      store.switchOff(transaction, { run: run.id, at, by: person.id });
      activity.write(transaction, {
        ...{ action: DEACTIVATE, person },
        text: `deactivated the run, because ${because}`,
        ...{ project: { id: project.id, code: project.code }, run: run.number },
        changed: [{ field: STATUS, before: 'Active', after: 'Inactive' }],
        ...{ ramText: `${code} was deactivated`, ramItem: { kind: 'run', code } },
      });
    },
  };
}
