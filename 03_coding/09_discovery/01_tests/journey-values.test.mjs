// What the pages of plan, journeys and requirement packs say and send, as plain values, without a browser. The examples of the
// contract are the input.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  answersToSend,
  changesText,
  fieldsOf,
  isNews,
  knownChanges,
  leavingText,
  nextStep,
  problemOfCount,
  readOf,
  textsThatLeave,
  whyNotRead,
  withAnswers,
  withNewPrompt,
} from '../02_code/sia/browser/journeys/values.mjs';
import {
  firstPage,
  isEverythingEmpty,
  isNothingMore,
  laterPage,
  packQuery,
  rangeText,
} from '../02_code/sia/browser/pack-values.mjs';
import { affectedPieces, affectedText, earlierOf, isInPack } from '../02_code/sia/browser/words.mjs';

const EXAMPLES = resolve(import.meta.dirname, '../../../02_design/09_discovery/02_contracts/examples');
const example = (name) => JSON.parse(readFileSync(resolve(EXAMPLES, `${name}.json`), 'utf8'));
const change = (kind, ...chunks) => chunks.map((chunk) => ({ chunk, change: kind }));

test('RULE-DIS-26, RULE-DIS-42, RULE-DIS-44: what a save does to other chunks is said in words, new ones first', () => {
  assert.equal(changesText([]), '');
  assert.equal(changesText(example('checkJourneyAnswer').data.changes), 'UJ-01 and UJ-02 are new.');
  assert.equal(
    changesText([...change('needs_regeneration', 'UJ-02'), ...change('new', 'UJ-03')]),
    'UJ-03 is new. UJ-02 will need regeneration.',
  );
  assert.equal(changesText(change('leaves', 'UJ-02')), 'UJ-02 leaves the plan.');
  assert.equal(changesText(change('leaves', 'UJ-02', 'UJ-03', 'SCR-04')), 'UJ-02, UJ-03 and SCR-04 leave the plan.');
  assert.equal(changesText(change('comes_back', 'UJ-02')), 'UJ-02 comes back, with its text if it had one.');
  assert.equal(
    changesText(change('comes_back', 'UJ-02', 'UJ-04')),
    'UJ-02 and UJ-04 come back, with their texts if they had some.',
  );
  assert.equal(
    changesText(change('needs_regeneration', 'UJ-02', 'SCR-02')),
    'UJ-02 and the mockup of SCR-02 will need regeneration.',
  );
  assert.equal(changesText(change('needs_regeneration', 'SCR-02')), 'The mockup of SCR-02 will need regeneration.');
});

test('RULE-DIS-26: the page knows what a save changes only for the text that was checked, and says what is new in it', () => {
  const answer = example('checkJourneyAnswer');
  const state = JSON.parse(JSON.stringify(readOf(answer, 'The text'))); // as after a reload
  assert.deepEqual(knownChanges(state, 'The text'), answer.data.changes);
  assert.equal(knownChanges(state, 'The text, corrected'), undefined);
  assert.equal(knownChanges({}, 'The text'), undefined);
  assert.equal(knownChanges({ changes: { of: 'The text', list: 'of another version' } }, 'The text'), undefined);
  const [one, other] = [change('new', 'UJ-03'), change('leaves', 'UJ-02')];
  assert.equal(isNews([], undefined), false);
  assert.equal(isNews([...one, ...other], [...other, ...one]), false);
  assert.equal(isNews(one, undefined), true);
  assert.equal(isNews([...one, ...other], one), true);
  assert.equal(isNews(change('leaves', 'UJ-03'), one), true);
});

test('RULE-DIS-26: only a journey or mockup that leaves and has a text needs a question', () => {
  const { data } = example('readJourneys'); // UJ-01 and the mockup of SCR-02 have a text
  assert.deepEqual(textsThatLeave(change('leaves', 'UJ-01', 'UJ-02', 'SCR-01', 'SCR-02', 'UJ-09'), data), [
    'UJ-01 Apply for leave',
    'the mockup of SCR-02 New request',
  ]);
  assert.deepEqual(textsThatLeave(change('needs_regeneration', 'UJ-01'), data), []);
  assert.match(leavingText(['UJ-01 Apply for leave']), /^UJ-01 Apply for leave has a text and leaves the plan\. It is/);
  assert.match(
    leavingText(['the mockup of SCR-02 New request', 'UJ-01 Apply for leave']),
    /^The mockup of SCR-02 New request and UJ-01 Apply for leave have a text and leave the plan\. They are/,
  );
});

test('RULE-DIS-25: the plan comes first, also when it does not have every requirement, then the first journey that waits', () => {
  const { data } = example('readJourneys');
  const draft = { status: 'draft', reason: '' };
  assert.deepEqual(nextStep(data), { chunk: 'PLAN', isAgain: true });
  const planned = { ...data, plan: draft };
  assert.deepEqual(nextStep(planned), { chunk: 'PLAN', isAgain: true }); // NT-0004 is not planned
  const whole = { ...planned, not_planned: [] };
  assert.deepEqual(nextStep(whole), { chunk: 'UJ-02', isAgain: false });
  const marked = whole.journeys.map((one) => ({ ...one, status: 'needs_regeneration' }));
  assert.deepEqual(nextStep({ ...whole, journeys: marked }), { chunk: 'UJ-01', isAgain: true });
  // Then the mockups, one after the other, as soon as the journey that describes the screen has a text (RULE-DIS-25).
  const done = { ...whole, journeys: whole.journeys.map((one) => ({ ...one, status: 'validated' })) };
  const withMockups = (...list) => ({
    ...done,
    screens: list.map(([id, status, summary = {}]) => ({ id, summary, mockup: { status } })),
  });
  const all = withMockups(['SCR-01', 'draft'], ['SCR-02', 'not_started'], ['SCR-03', 'not_started']);
  assert.deepEqual(nextStep(all), { chunk: 'SCR-02', isAgain: false });
  assert.deepEqual(nextStep(withMockups(['SCR-01', 'needs_regeneration'])), { chunk: 'SCR-01', isAgain: true });
  assert.equal(nextStep(withMockups(['SCR-01', 'validated'], ['SCR-02', 'not_started', null])), undefined);
  assert.deepEqual(nextStep({ plan: { status: 'not_started' }, journeys: [], not_planned: ['NT-0001'] }), {
    ...{ chunk: 'PLAN', isAgain: false },
  });
});

test('RULE-DIS-13: after a change of the pasted answer nothing can be saved until it was read again', () => {
  const state = { pasted: 'x', isRead: true, isBlocked: false };
  assert.equal(whyNotRead(state), undefined);
  assert.match(whyNotRead({ ...state, isRead: false }), /^The pasted answer was not read yet\./);
  assert.equal(whyNotRead({ ...state, pasted: ' ', isRead: false }), undefined);
  assert.equal(whyNotRead({ ...state, isRead: false, isBlocked: true }), undefined); // that is said first
});

test('RULE-DIS-05: a new prompt keeps the text, and the next answer belongs to it', () => {
  const draft = { text: 'Mine', base: '', seen: null, made_from: {} };
  // Typed answers were not sent yet, whatever was decided about them.
  const open = [
    { question: 'Who?', what: 'open' },
    { question: 'When?', what: 'use', answer: 'A long answer' },
  ];
  const state = {
    copied: { inputs: {} },
    pasted: 'x',
    isRead: true,
    draft,
    questions: open,
    checks: [],
    isBlocked: true,
    version: 2,
  };
  const next = withNewPrompt({ ...state, changes: { of: 'Mine', list: [] } });
  assert.deepEqual([next.draft, next.questions, next.version], [draft, open, 2]);
  assert.deepEqual([next.pasted, next.isRead, next.made_from], ['', false, undefined]);
  assert.deepEqual([next.copied, next.checks, next.isBlocked, next.changes], [undefined, undefined, false, undefined]);
});

test('RULE-DIS-12, S03-4: all answers about a chunk are saved together, each question once, and the same again is the same', () => {
  const one = (question, answer) => ({ question, answer });
  const saved = [one('A?', '1'), one('B?', '2')];
  assert.deepEqual(withAnswers(saved, [one('C?', '3'), one(' A? ', '4')]), [
    one(' A? ', '4'),
    saved[1],
    one('C?', '3'),
  ]);
  const added = [one('C?', '3')];
  const first = answersToSend({ version: 4 }, saved, added);
  assert.deepEqual(first, { version: 4, answers: [...saved, ...added] });
  // Its answer was lost. By now the server has it, and the same has to be sent with the earlier version.
  const lost = { version: 5, sending: JSON.parse(JSON.stringify(first)) };
  assert.deepEqual(answersToSend(lost, first.answers, added), first);
  assert.deepEqual(answersToSend(lost, first.answers, [one('C?', 'Another')]), {
    ...{ version: 5, answers: [...saved, one('C?', 'Another')] },
  });
  assert.equal(problemOfCount(Array.from({ length: 10 }, () => added[0])), undefined);
  assert.match(problemOfCount(Array.from({ length: 11 }, () => added[0])), /^SIA keeps up to 10 answers/);
  // What the server says about the third answer stands at its field.
  const fields = { 'answers.2.answer': 'Too long.', 'answers.0.answer': 'Of an earlier one.', version: 'x' };
  assert.deepEqual(fieldsOf(fields, first, [{ ...added[0], name: 'answer-0' }]), { 'answer-0': 'Too long.' });
  assert.deepEqual(fieldsOf(undefined, first, added), {});
});

test('BR-DIS-05, RULE-DIS-19, RULE-DIS-41: the card of a change names the journeys with the earlier requirement, and the plan', () => {
  const said = (...given) => affectedText(...given);
  assert.equal(said(['UJ-01'], 'NT-0011'), 'Journey UJ-01 names NT-0011. It will need regeneration.');
  assert.equal(
    said(['PLAN', 'UJ-01'], 'NT-0011'),
    'Journey UJ-01 names NT-0011. The plan and UJ-01 will need regeneration.',
  );
  assert.equal(
    said(['PLAN', 'UJ-01', 'UJ-02', 'UJ-03'], 'NT-0011'),
    'Journeys UJ-01, UJ-02 and UJ-03 name NT-0011. The plan, UJ-01, UJ-02 and UJ-03 will need regeneration.',
  );
  assert.equal(
    said(['UJ-01', 'UJ-02'], 'NT-0011'),
    'Journeys UJ-01 and UJ-02 name NT-0011. They will need regeneration.',
  );
  assert.equal(said(['PLAN'], 'NT-0011'), 'The plan will need regeneration.');
  assert.equal(said(['PLAN']), 'The plan will need regeneration.'); // a new one, which no journey names
  assert.deepEqual(affectedPieces([], 'NT-0011'), []);
  // Each can be opened, and only once.
  assert.deepEqual(
    affectedPieces(['PLAN', 'UJ-01'], 'NT-0011').filter(({ chunk }) => chunk),
    [
      { chunk: 'UJ-01', text: 'UJ-01' },
      { chunk: 'PLAN', text: 'The plan' },
    ],
  );
  const { expectations } = example('readExpectations').data;
  const [link] = expectations.find(({ id }) => id === 'EXP-003').requirements;
  assert.equal(earlierOf(link), 'NT-0002');
  assert.equal(
    said(link.affects, earlierOf(link)),
    'Journey UJ-02 names NT-0002. The plan and UJ-02 will need regeneration.',
  );
  assert.equal(earlierOf({ ...link, relation: 'ends', today: null }), 'NT-0004');
});

test('RULE-DIS-22: a requirement leads to the packs once it counts, and not while it waits or after it was replaced', () => {
  const link = (waits, state) => ({ waits, requirement: { state } });
  assert.deepEqual(
    [link(false, 'confirmed'), link(true, 'confirmed'), link(true, 'to_confirm'), link(false, 'replaced')].map(
      isInPack,
    ),
    [true, false, false, false],
  );
});

test('S03-7, RULE-DIS-23: a pack is read in pages, forwards and back, with and without those that do not count any more', () => {
  const answer = example('readRequirements');
  const first = { kind: 'business', ...firstPage(false) };
  assert.equal(packQuery(first), 'kind=business&which=in_force&limit=50');
  const full = (count, from) => ({
    data: {
      ...{ in_force: 120 },
      requirements: Array.from({ length: count }, (_, index) => ({
        requirement: { id: `NT-${String(from + index).padStart(4, '0')}`, state: 'confirmed' },
      })),
    },
    more: from + count <= 120,
  });
  const second = laterPage({ ...first, answer: full(50, 1) }, 'later');
  assert.equal(packQuery({ kind: 'business', ...second }), 'kind=business&which=in_force&limit=50&after=NT-0050');
  assert.equal(rangeText({ ...first, answer: full(50, 1) }), '1 to 50 of 120');
  assert.equal(rangeText({ ...second, answer: full(50, 51) }), '51 to 100 of 120');
  const third = laterPage({ ...second, answer: full(50, 51) }, 'later');
  assert.deepEqual(third.after, ['', 'NT-0050', 'NT-0100']);
  assert.deepEqual(laterPage({ ...third, answer: full(20, 101) }, 'earlier'), second);
  assert.deepEqual(laterPage({ ...first, answer }, 'earlier'), firstPage(false));
  assert.equal(rangeText({ ...third, answer: full(0, 101) }), 'None on this page');
  // With the others nobody says how many there are, until the last page.
  const all = { kind: 'technical', ...firstPage(true) };
  assert.equal(packQuery(all), 'kind=technical&which=all&limit=50');
  assert.deepEqual(
    [rangeText({ ...all, answer: full(50, 1) }), rangeText({ ...all, answer: full(50, 71) })],
    ['1 to 50', '1 to 50 of 50'],
  );
  assert.deepEqual([isNothingMore({ ...all, answer }), isNothingMore({ ...all, answer: full(50, 1) })], [true, false]);
  const other = structuredClone(answer);
  other.data.requirements[1].requirement.state = 'replaced';
  assert.equal(isNothingMore({ ...all, answer: other }), false);
  const none = { data: { requirements: [] } };
  assert.deepEqual([isEverythingEmpty([none, none]), isEverythingEmpty([none, answer])], [true, false]);
});
