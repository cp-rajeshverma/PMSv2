// Writing down expectations (BR-DIS-01, BR-DIS-02), and taking over those of an earlier run (BR-DIS-15).
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, cleanText, problemOf, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { revisionText, runCode, someOf } from '../../../../00_foundation/02_code/packages/words.mjs';
import { refuse, wrongInput } from './begin.mjs';
import { expectationCode, numberOf } from './codes.mjs';
import { SAVE_FEATURE } from './features.mjs';
import { NO_EARLIER } from './read.mjs';
import { hasLed, IN_FORCE, stateOf } from './state.mjs';
import * as store from './store.mjs';
import { countOf } from './words.mjs';

const [REVISION, EXPECTATIONS, REQUIREMENTS] = ['Revision', 'Expectations', 'Requirements'];
/** What each button of the save pair does. */
const SAVES = { update: 'expectation_save', revision: 'expectation_save_revision' };
const TAKE_OVER = 'expectation_take_over';
export const SAVE_ACTIONS = [...Object.values(SAVES), TAKE_OVER].map((action) => ({
  ...{ action, area: 'stage', fields: [REVISION, EXPECTATIONS, REQUIREMENTS] },
}));
const FIRST = 1;
const MOST_EXPECTATIONS = 300;
const LONGEST_TEXT = 2000; // as in the contract. Cleaning can make a text longer than what it has counted
const LONGEST_NAME = 80;
const OLD_PAGE = 'Load the page again.';

/** RULE-DIS-01: the words as they are saved. Gives { text, raisedBy } for each entry. part: added or changed. */
function readEntries(part, list) {
  const wrong = {};
  const read = list.map(({ text, raised_by }, index) => {
    const one = { text: cleanText(text), raisedBy: cleanLine(raised_by) };
    if (!saysSomething(one.text) || [...one.text].length > LONGEST_TEXT)
      wrong[`${part}.${index}.text`] = 'Write what is wanted, in up to 2,000 characters.';
    if (!one.raisedBy || problemOf(one.raisedBy, LONGEST_NAME))
      wrong[`${part}.${index}.raised_by`] = 'Write a name of up to 80 characters.';
    return one;
  });
  if (Object.keys(wrong).length > 0) wrongInput(wrong);
  return read;
}

/** base: of beginning. reading: of read.mjs. */
export function saving({ base, reading }) {
  const { begin, changedBy, numbersOf, touch } = base;

  /** RULE-DIS-05: every entry that is another one by now, each at its place. */
  const refuseOutdated = (transaction, { run, state, person }, parts) => {
    const known = new Map(state.expectations.map((one) => [one.code, one.row]));
    const other = Object.entries(parts).flatMap(([part, list]) =>
      list.flatMap(({ id, version }, index) => {
        const number = numberOf(id);
        const isCode = expectationCode(number) === id; // the contract also lets EXP-0001 through
        const row = known.get(id) ?? (isCode ? store.findExpectation(transaction, run.id, number) : undefined);
        if (!row) refuse('unknown_expectation', `${id} does not exist in this run. ${OLD_PAGE}`, part);
        if (row.is_active === 1 && row.version === version) return [];
        return [{ field: `${part}.${index}`, id, row, did: row.is_active === 1 ? 'changed' : 'removed' }];
      }),
    );
    if (other.length === 0) return;
    const newest = other.toSorted((a, b) => (a.row.changed_at < b.row.changed_at ? 1 : -1))[0];
    const fields = other.map(({ field, id, did }) => [field, `${id} was ${did} in the meantime.`]);
    const ids = someOf(other.map(({ id }) => id));
    throw changedBy(newest.row, person, `changed ${ids}`, Object.fromEntries(fields));
  };

  return {
    /**
     * Saves what was added, changed and removed: all of it or nothing. given: as in the contract. change: the one of the
     * request key, so a repeat gets the first answer.
     */
    saveExpectations: (person, code, run, { as, seen, added, changed, removed }, change) =>
      change((transaction) => {
        const work = begin(transaction, person, code, run, SAVE_FEATURE);
        const { state, stamp } = work;
        const { list } = state;
        const [fresh, edited] = [readEntries('added', added), readEntries('changed', changed)];
        const ids = [...changed, ...removed].map(({ id }) => id);
        const twice = ids.find((id, index) => ids.indexOf(id) !== index);
        if (twice) refuse('sent_twice', `${twice} was sent twice. ${OLD_PAGE}`);
        if (as === 'revision' && (list?.version ?? null) !== seen) {
          if (!list) refuse('unknown_version', `Nothing is saved in this run. ${OLD_PAGE}`, 'seen');
          throw changedBy(list, work.person, 'changed the expectations');
        }
        refuseOutdated(transaction, work, { changed, removed });
        if (fresh.length + ids.length === 0 && (as === 'update' || !list))
          refuse('nothing_to_save', 'There is nothing to save yet. Write down what is wanted first.');
        const find = (id) => state.expectations.find((one) => one.code === id);
        const fixed = ids.filter((id) => hasLed(find(id)));
        if (fixed.length > 0) {
          const text = `A requirement came from ${someOf(fixed)}, so the words stay. Explain it again, or write another expectation.`;
          refuse('RULE-DIS-03', text);
        }
        if (state.expectations.length + fresh.length - removed.length > MOST_EXPECTATIONS)
          refuse('too_many', `A run can have ${MOST_EXPECTATIONS} expectations. Nothing was saved.`);

        const { id: runId, number, project } = work.run;
        if (!list) store.addList(transaction, { ...stamp, project: project.id, run: runId, number });
        // The first save makes r0.1, whichever button was used.
        const revision = list ? list.revision + (as === 'revision' ? 1 : 0) : FIRST;
        const numbers = numbersOf(transaction, work);
        const codes = fresh.map((one) => {
          const next = numbers.expectation();
          store.addExpectation(transaction, { ...stamp, ...one, run: runId, number: next, revision });
          return expectationCode(next);
        });
        numbers.save();
        changed.forEach(({ id }, index) => {
          const { row } = find(id);
          store.setText(transaction, { ...stamp, ...edited[index], expectation: row.id, revision });
          store.updateExpectation(transaction, { ...stamp, id: row.id, understood: '', isToTranslate: 1 });
        });
        for (const { id } of removed) store.removeExpectation(transaction, { ...stamp, id: find(id).row.id });
        if (list) touch(transaction, work, revision);
        const [before, after] = [list ? revisionText(list.revision) : '', revisionText(revision)];
        work.write({
          ...{ action: SAVES[as], text: `saved the expectations in ${after}` },
          changed: [
            ...(before === after ? [] : [{ field: REVISION, before, after }]),
            { field: EXPECTATIONS, before: '', after: [...codes, ...ids].join(', ') },
          ],
        });
        return reading.readExpectations(person, code, run);
      }),

    /** RULE-DIS-06. from: the run that the question named. */
    takeOverExpectations: (person, code, run, { from }, change) =>
      change((transaction) => {
        const work = begin(transaction, person, code, run, SAVE_FEATURE);
        const { state, stamp } = work;
        if (state.list) throw changedBy(state.list, work.person, 'saved expectations in this run');
        const { id: runId, number, project } = work.run;
        const earlier = store.earlierList(transaction, { project: project.id, number });
        if (!earlier) refuse('RULE-DIS-06', NO_EARLIER);
        const newest = runCode(earlier.run_number);
        if (newest !== from) {
          const message = `The newest expectations are now those of ${newest}, so nothing was taken over.`;
          throw new Refusal(409, 'changed', message);
        }
        const taken = stateOf(transaction, earlier.run_id);
        store.addList(transaction, { ...stamp, project: project.id, run: runId, number });
        const numbers = numbersOf(transaction, work);
        const requirements = new Map(); // id in the earlier run: id in this one
        // What replaces another one was always made later, so the other one is there already.
        for (const one of taken.requirements.toSorted((a, b) => a.id - b.id)) {
          const isOpen = one.state === 'to_confirm';
          const row = {
            ...{ ...one, run_id: runId, replaces_id: requirements.get(one.replaces_id) ?? null },
            number: isOpen ? numbers.requirement(one.kind) : one.number, // RULE-DIS-04
          };
          requirements.set(one.id, store.addRequirement(transaction, row, stamp));
        }
        const isDecided = ({ map, requirement }) =>
          map.relation === 'brings' ? requirement.state !== 'to_confirm' : map.is_confirmed === 1;
        for (const { row, answers, links } of taken.expectations) {
          const expectation = store.addExpectation(transaction, {
            ...{ ...stamp, run: runId, revision: FIRST, text: row.text, raisedBy: row.raised_by },
            ...{ understood: row.understood, isToTranslate: row.is_to_translate },
            number: links.some(isDecided) ? row.number : numbers.expectation(),
          });
          for (const { question, answer } of answers)
            store.addAnswer(transaction, { ...stamp, expectation, question, answer });
          for (const { map } of links)
            store.addMap(transaction, {
              ...{ ...stamp, expectation, requirement: requirements.get(map.requirement_id) },
              ...{ relation: map.relation, confirmed: map },
            });
        }
        numbers.save();
        const inForce = taken.requirements.filter((one) => one.state === IN_FORCE);
        work.write({
          ...{ action: TAKE_OVER, text: `took over the expectations of ${newest}` },
          changed: [
            { field: REVISION, before: '', after: revisionText(FIRST) },
            { field: EXPECTATIONS, before: '', after: countOf(taken.expectations.length, 'expectation') },
            {
              ...{ field: REQUIREMENTS, before: '' },
              after: `${countOf(taken.requirements.length, 'requirement')}, ${inForce.length} confirmed`,
            },
          ],
        });
        work.count();
        return reading.readExpectations(person, code, run);
      }),
  };
}
