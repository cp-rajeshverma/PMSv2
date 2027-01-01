// What the pages of the expectations say and keep, as plain values, without a browser. The examples of the contract are the input.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  answersToSend,
  emptyState,
  hasOtherAnswers,
  hasText,
  mayLose,
  problemOfAnswer,
  stateFrom,
  withFound,
  withoutFound,
} from '../02_code/sia/browser/translated.mjs';
import {
  actionText,
  affectedText,
  becameText,
  isNewFeature,
  isWaiting,
  openQuestion,
  placeOf,
  toConfirm,
} from '../02_code/sia/browser/words.mjs';

const EXAMPLES = resolve(import.meta.dirname, '../../../02_design/09_discovery/02_contracts/examples');
const example = (name) => JSON.parse(readFileSync(resolve(EXAMPLES, `${name}.json`), 'utf8'));
const entryOf = (name, id) => example(name).data.expectations.find((one) => one.id === id);

test('RULE-DIS-16: "Yes, confirm" never means a new feature, and one that was confirmed before counts like all others', () => {
  const feature = entryOf('readExpectations', 'EXP-004');
  assert.deepEqual([isWaiting(feature), toConfirm(feature)], [true, []]);
  const [link] = feature.requirements;
  assert.equal(isNewFeature(link), true);
  assert.equal(isNewFeature({ ...link, relation: 'covers' }), false);
  const change = entryOf('readExpectations', 'EXP-003');
  assert.deepEqual(
    toConfirm(change).map(({ requirement }) => requirement.id),
    ['NT-0004'],
  );
  assert.equal(isWaiting(entryOf('readExpectations', 'EXP-001')), false);
});

test('BR-DIS-05, RULE-DIS-19: what follows from a change is a sentence, also for one chunk and for none', () => {
  assert.equal(affectedText([]), '');
  assert.equal(affectedText(['PLAN']), 'The plan will need regeneration.');
  assert.equal(affectedText(['PLAN', 'UJ-01', 'UJ-02']), 'The plan, UJ-01 and UJ-02 will need regeneration.');
  // The pieces of the proposed text are the whole text.
  const [{ today, requirement }] = entryOf('readExpectations', 'EXP-003').requirements;
  assert.equal(today.differs.map(({ text }) => text).join(''), requirement.text);
});

test('RULE-DIS-09, RULE-DIS-11, RULE-DIS-21: where a requirement belongs, and what an answer does', () => {
  const place = (one, feature = '') => placeOf({ place: one, feature });
  assert.deepEqual(
    [place('feature', 'FEAT-01 Leave'), place('application'), place('new_feature'), place('none')],
    ['FEAT-01 Leave', 'Whole application', 'New feature', ''],
  );
  assert.deepEqual(
    ['new', 'replace', 'end', 'same'].map((action) => actionText({ action, of: 'NT-0009' })),
    ['New', 'Replaces NT-0009', 'NT-0009 is no longer wanted', 'Already covered by NT-0009'],
  );
  const link = (relation, waits, state) => becameText({ relation, waits, requirement: { id: 'NT-0009', state } });
  assert.deepEqual(
    [link('covers', true), link('ends', false), link('brings', false, 'declined')],
    ['Covered by NT-0009, to confirm', 'Ends NT-0009', 'NT-0009 Declined'],
  );
});

test('RULE-DIS-12: an open question is the one without an answer, and an explanation is none', () => {
  const { question } = openQuestion(entryOf('readExpectations-open-question', 'EXP-005'));
  assert.match(question, /^Who may see who is away/);
  assert.equal(
    openQuestion({
      answers: [
        { question: '', answer: 'Words' },
        { question: 'Who?', answer: 'All' },
      ],
    }),
    undefined,
  );
});

test('RULE-DIS-12: recommended answers are filled in, and only another one needs another translation', () => {
  const found = example('checkTranslation');
  const state = withFound({ ...emptyState(), pasted: 'All' }, found);
  assert.deepEqual(state.answers, ['Two days']);
  assert.deepEqual([hasOtherAnswers(state), mayLose(state)], [false, false]);
  assert.equal(hasOtherAnswers({ ...state, answers: ['Two  days '] }), false);
  const other = { ...state, answers: ['One day'] };
  assert.deepEqual([hasOtherAnswers(other), mayLose(other)], [true, true]);
  assert.equal(mayLose({ ...state, pasted: 'Another' }), true); // pasted, and not read yet
  assert.deepEqual([withoutFound(other).found, withoutFound(other).pasted], [undefined, 'All']);
});

test('RULE-DIS-12, S03-5: answers go to their expectation in one request each, and an added one is not sent again', () => {
  const ask = (expectation, question) => ({ expectation, question, why: '', recommended: 'x' });
  const questions = [ask('EXP-003', 'A?'), ask('EXP-004', 'B?'), ask('EXP-003', 'C?'), ask('EXP-005', 'D?')];
  const state = { found: { data: { questions } }, answers: [' one ', 'two', 'three', ' '], added: [] };
  assert.deepEqual(answersToSend(state), [
    {
      id: 'EXP-003',
      answers: [
        { question: 'A?', answer: 'one' },
        { question: 'C?', answer: 'three' },
      ],
    },
    { id: 'EXP-004', answers: [{ question: 'B?', answer: 'two' }] },
  ]);
  assert.deepEqual(
    answersToSend({ ...state, added: ['EXP-003'] }).map(({ id }) => id),
    ['EXP-004'],
  );
  assert.deepEqual(
    [problemOfAnswer('x'.repeat(2000)), typeof problemOfAnswer('x'.repeat(2001))],
    [undefined, 'string'],
  );
});

test('S11-6: a pasted answer comes back with what was found in it, and something that cannot be read does not', () => {
  const marks = { inputs: {} };
  const state = withFound({ ...emptyState(marks), pasted: 'All', made_from: marks }, example('checkTranslation'));
  const back = stateFrom(JSON.parse(JSON.stringify(state)));
  assert.deepEqual([back.pasted, back.answers, back.key, hasText(back)], ['All', ['Two days'], state.key, true]);
  for (const wrong of [undefined, { pasted: 'x' }, { ...state, answers: [] }, { ...state, found: { data: {} } }])
    assert.equal(hasText(stateFrom(wrong)), false);
  assert.deepEqual(stateFrom({ copied: marks }).copied, marks);
});
