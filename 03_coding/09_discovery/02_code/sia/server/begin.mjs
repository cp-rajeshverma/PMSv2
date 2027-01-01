// What every change of this module has in common: who may do it now, in which run, and what is there.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { expectationCode, HIGHEST } from './codes.mjs';
import { CONFIRM_FEATURE, DECIDE_FEATURE, JOURNEY_FEATURE, SAVE_FEATURE } from './features.mjs';
import { stateOf } from './state.mjs';
import * as store from './store.mjs';

export const STAGE = 1;
const LOST_ROLE = {
  [SAVE_FEATURE]: 'You cannot write expectations here any more. Ask a project admin.',
  [CONFIRM_FEATURE]: 'You cannot confirm requirements here any more. Ask a project admin.',
  [DECIDE_FEATURE]: 'Only a product owner can decide about a new feature.',
  [JOURNEY_FEATURE]: 'You cannot draft journeys here any more. Ask a project admin.',
};

export const refuse = (code, message, field) => {
  throw new Refusal(422, code, message, field ? { fields: { [field]: message } } : undefined);
};
export const wrongInput = (fields) => {
  throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', { fields });
};
const notThere = (what) => new Refusal(404, 'not_found', `This ${what} does not exist, or you cannot open it.`);

/** now, access, projects, runs, activity: see service.mjs. */
export function beginning({ now, access, projects, runs, activity }) {
  /** AD-9: who was faster, and when. row: the newest of what differs. */
  const changedBy = (row, person, what, fields) => {
    const by = access.nameOfUser(row.changed_by);
    const who = row.changed_by === person.id ? 'You' : by;
    return new Refusal(409, 'changed', `${who} ${what} in the meantime, so nothing was saved.`, {
      changed: { at: row.changed_at, by },
      ...(fields ? { fields } : {}),
    });
  };

  return {
    changedBy,

    /**
     * Inside the change and in this order: the role, the run. Gives { run: the active one, person: with the role, stamp, state,
     * write(entry), count() }. feature: what it needs.
     */
    begin(transaction, person, code, run, feature) {
      // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
      const role = access.roleWith(person.id, feature, projects.findProject(code));
      if (!role) throw new Refusal(403, 'not_allowed', LOST_ROLE[feature]);
      runs.placeOf(code, run); // a run that is not there is said before one that is not active
      const active = runs.requireActive(code, run); // RULE-DIS-02
      const { id, org_id: org } = active.project;
      const by = { id: person.id, name: person.name, role };
      return {
        ...{ run: active, person: by, state: stateOf(transaction, active.id) },
        stamp: { org, at: timeText(now()), by: person.id },
        /** One entry for the whole change, which names ids and never a text. */
        write: (entry) =>
          activity.write(transaction, {
            ...{ person: by, stage: STAGE, run: active.number, project: { id, code }, ...entry },
          }),
        /** For everything that a publish has (RULE-DIS-24). */
        count: () => runs.countChange(transaction, active.id),
      };
    },

    /** Any change of the list: its version goes up. revision: another one, or left out. */
    touch(transaction, { state: { list }, stamp }, revision = list.revision) {
      store.updateList(transaction, { ...stamp, id: list.id, revision });
    },

    /** One expectation that is there, by its code, or 404. */
    expectationIn({ state }, code) {
      const found = state.expectations.find((one) => one.code === code);
      if (!found) throw notThere('expectation');
      return found;
    },
    requirementIn: ({ state }, isMine) => {
      const found = state.expectations
        .flatMap((one) => one.links.map((link) => ({ ...link, expectation: one })))
        .find((link) => link.map.relation === 'brings' && isMine(link.requirement));
      if (!found) throw notThere('requirement');
      return found;
    },

    /**
     * RULE-DIS-04: gives the next numbers of a project, and saves the highest ones with "save".
     * Gives { expectation(), requirement(kind), save() }.
     */
    numbersOf(transaction, { run: { project }, stamp }) {
      if (!store.findNumbers(transaction, project.id)) store.addNumbers(transaction, { ...stamp, project: project.id });
      const row = store.findNumbers(transaction, project.id);
      const last = { expectation: row.last_expectation, business: row.last_business, technical: row.last_technical };
      const next = (name) => {
        if (last[name] >= HIGHEST)
          refuse('RULE-DIS-04', `This project has used all ids up to ${expectationCode(HIGHEST)}. Nothing was saved.`);
        last[name] += 1;
        return last[name];
      };
      return {
        expectation: () => next('expectation'),
        requirement: next,
        save: () => store.setNumbers(transaction, { ...stamp, project: project.id, ...last }),
      };
    },
  };
}
