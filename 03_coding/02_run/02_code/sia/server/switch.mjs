// Which run of a project is the active one: activating, deactivating, archiving (RULE-RUN-06, 09, 10).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode, runNumber } from './codes.mjs';
import * as store from './store.mjs';

const ACTIVATE = 'run_activate';
const DEACTIVATE = 'run_deactivate';
export const SWITCH_FEATURE = 'run.activate';
export const STATUS = 'Status';
export const STATUS_CHANGE = { area: 'runs', ramType: 'status_change', fields: [STATUS] };
export const SWITCH_ACTIONS = [ACTIVATE, DEACTIVATE].map((action) => ({ action, ...STATUS_CHANGE }));

/** Ends a change that was made already, so nothing is written a second time. */
const NOTHING_TO_DO = new Error('This run has the wanted status already');

/** One run of a project, or a refusal. project: { id }. run: its code, RUN-003. */
export function runOf(database, project, run) {
  const row = store.findRun(database, project.id, runNumber(run));
  if (!row) throw new Refusal(404, 'not_found', 'This run does not exist, or you cannot open it.');
  return row;
}

/** Why a run cannot get this status, as [code, text], or undefined. row: of the store. isActive: 1 or 0, as there. */
export function whyNoSwitch(row, isActive) {
  if (row.is_active !== isActive) return undefined;
  return isActive === 1 ? ['already_active', 'The run is already active.'] : ['not_active', 'The run is not active.'];
}

/**
 * Whether this person made this change before, as the last one, and only the answer was lost. Every switch raises the
 * version by one. version: the one that the page saw.
 */
const isRepeat = (row, { version, isActive }, person) =>
  row.version === version + 1 && row.is_active === isActive && row.changed_by === person.id;

/** reading: the part of the run service with this name. */
export function switching({ database, now, activity, access, projects, reading }) {
  /** AD-9: who changed this run last, and when. */
  const changed = (run, person) => {
    const by = access.nameOfUser(run.changed_by);
    const who = run.changed_by === person.id ? 'You' : by;
    const switched = run.is_active === 0 ? 'deactivated' : run.version === 1 ? 'started' : 'activated';
    const did = run.deleted_at === null ? switched : 'deleted';
    return new Refusal(409, 'changed', `${who} ${did} ${runCode(run.number)} in the meantime, so nothing was done.`, {
      changed: { at: run.changed_at, by },
    });
  };

  /**
   * Inside a change: the run that an action takes the place of, or undefined when none is active. replaces: the one
   * that the person read in the dialog, or null. If it is another one by now, nothing is done (RULE-RUN-09).
   */
  const runToReplace = (transaction, project, replaces, person) => {
    const active = store.activeRun(transaction, project.id);
    if ((active ? runCode(active.number) : null) === replaces) return active;
    const run = active ?? store.findRun(transaction, project.id, runNumber(replaces));
    if (run) throw changed(run, person);
    throw new Refusal(409, 'changed', `${replaces} is not active any more, so nothing was done.`);
  };

  /** Inside a change: switches one run on or off, with its entry (RULE-ACT-01). project: { id, code }. */
  const write = (transaction, { project, run, isActive, text, person, at }) => {
    const code = runCode(run.number);
    const [before, after] = isActive === 1 ? ['Inactive', 'Active'] : ['Active', 'Inactive'];
    store.setActive(transaction, { run: run.id, isActive, at, by: person.id });
    activity.write(transaction, {
      ...{ action: isActive === 1 ? ACTIVATE : DEACTIVATE, person, text },
      ...{ project: { id: project.id, code: project.code }, run: run.number },
      changed: [{ field: STATUS, before, after }],
      ...{ ramText: `${code} was ${isActive === 1 ? 'activated' : 'deactivated'}`, ramItem: { kind: 'run', code } },
    });
  };

  /**
   * Inside a change: switches a run off because of something else. because: for the team only, since RAM must not name a
   * run that nobody published (RULE-ACT-18).
   */
  const deactivate = (transaction, { because, ...given }) =>
    write(transaction, { ...given, isActive: 0, text: `deactivated the run, because ${because}` });

  /**
   * One change by a person. wanted: { version: the one that the page saw, isActive: 1 or 0, replaces: only for
   * activating }. act(transaction, given): what is done once everything is right. Gives the run as it is afterwards.
   */
  const change = (person, code, run, wanted, act) => {
    try {
      database.change((transaction) => {
        const found = projects.findProject(code);
        // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
        const role = access.roleWith(person.id, SWITCH_FEATURE, found);
        if (!role)
          throw new Refusal(
            403,
            'not_allowed',
            'You cannot activate or deactivate a run any more. Ask a project admin.',
          );
        const row = runOf(transaction, found, run);
        if (isRepeat(row, wanted, person)) throw NOTHING_TO_DO;
        if (row.version !== wanted.version) throw changed(row, person); // RULE-RUN-09
        const active = wanted.isActive === 1 ? runToReplace(transaction, found, wanted.replaces, person) : undefined;
        const project = projects.requireApproved(code); // RULE-RUN-01, RULE-RUN-10
        const why = whyNoSwitch(row, wanted.isActive);
        if (why) throw new Refusal(422, ...why);
        const who = { id: person.id, name: person.name, role };
        act(transaction, { project, run: row, person: who, at: timeText(now()) }, active);
      });
    } catch (error) {
      if (error !== NOTHING_TO_DO) throw error;
    }
    return reading.getRun(person, code, run);
  };

  return {
    ...{ changed, runToReplace, deactivate },

    /** Activates a run, which takes the place of the active one. given: { version, replaces: as in startRun }. */
    activateRun: (person, code, run, { version, replaces }) =>
      change(person, code, run, { version, replaces, isActive: 1 }, (transaction, given, active) => {
        const because = `${run} was activated`;
        if (active) deactivate(transaction, { ...given, run: active, because }); // RULE-RUN-06
        write(transaction, { ...given, isActive: 1, text: 'activated the run' });
      }),

    /** Deactivates a run. The project then has no active one (BR-RUN-05). given: { version }. */
    deactivateRun: (person, code, run, { version }) =>
      change(person, code, run, { version, isActive: 0 }, (transaction, given) =>
        write(transaction, { ...given, isActive: 0, text: 'deactivated the run' }),
      ),

    /** Inside the change that archives a project (RULE-RUN-10). person: who archives it, with the role. */
    archive(transaction, { project, person }) {
      const run = store.activeRun(transaction, project.id);
      if (!run) return;
      deactivate(transaction, { project, run, because: 'the project was archived', person, at: timeText(now()) });
    },
  };
}
