// What the page of a chunk does with a text that is not saved and with questions that came back, without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  afterAdding,
  afterSave,
  bodyOf,
  emptyState,
  hasTyped,
  ontoSaved,
  problemOfOpen,
  problemOfText,
  stateFrom,
  whyNotYet,
  withAnswer,
  withCheck,
  withMine,
  withSent,
  withText,
} from '../../02_run/02_code/sia/browser/drafted.mjs';

const marks = (answers) => ({ answers, inputs: {}, template: 'r0.1', configuration: { profile: '0'.repeat(64) } });
const SEEN = { revision: 'r0.1', version: 3 };
const chunkOf = (more) => ({ status: 'draft', text: 'Saved', seen: SEEN, made_from: marks(1), ...more });
const EMPTY = chunkOf({ status: 'not_started', text: null, made_from: null });
const ask = (question, recommended = 'Yes') => ({ section: '5', question, why: 'No date', recommended });
const read = (text, questions = [], ok = true) => ({
  data: { text, questions, checks: [{ result: ok ? 'passed' : 'blocking', text: 'Checked' }] },
  can: { save: { ok } },
});
/** A person has pasted an answer, and SIA has read it. */
const readInto = (chunk, answer, state = emptyState(marks(2))) =>
  withAnswer({ ...state, pasted: 'pasted', made_from: marks(2) }, answer, chunk);
const ends = (state, ...wanted) => ({
  ...state,
  questions: state.questions.map((one, index) => ({ ...one, what: wanted[index] ?? one.what })),
});

test('RULE-VIS-20: a corrected text keeps what it was built with, and the one of the answer that it came from', () => {
  const chunk = chunkOf();
  const typed = withText(emptyState(), 'Better', chunk, marks(9)); // 9: of the prompt that the page shows
  assert.deepEqual(bodyOf(typed, chunk, 'update'), {
    ...{ as: 'update', seen: SEEN, text: 'Better', made_from: marks(1), open_questions: [] },
  });
  assert.equal(withText(typed, 'Saved', chunk).draft, undefined); // as saved again
  // Kept before a project could have its own template, when the marks did not say whose it was.
  const ofNow = (of) => ({ ...chunk, made_from: { ...chunk.made_from, template_of: of } });
  assert.equal(withText(typed, 'Saved', ofNow('platform')).draft, undefined);
  assert.notEqual(withText(typed, 'Saved', ofNow('project')).draft, undefined);
  // Also after a reload, when the marks are other objects with the same content.
  assert.equal(withText(stateFrom(JSON.parse(JSON.stringify(typed)), 1), 'Saved', chunk).draft, undefined);
  const answered = readInto(chunk, read('Drafted'));
  assert.deepEqual(withText(answered, 'Drafted by hand', chunk).draft.made_from, marks(2));
  // A new answer brings the marks of its own prompt, and not those of the text that it replaces.
  assert.deepEqual(bodyOf(answered, chunk, 'update').made_from, marks(2));
  // The same words with the marks of another prompt are something to save.
  assert.equal(whyNotYet(withText(answered, 'Saved', chunk), chunk), undefined);
});

test('BR-USE-01: when SIA made the prompt is no change, so a text that is as saved again is not kept as unsaved', () => {
  const at = '2026-12-19T11:20:00Z';
  // A text that SIA knows no marks of gets those of the prompt that the page shows, and these have a time.
  const chunk = chunkOf({ made_from: null });
  const typed = withText(emptyState(), 'Better', chunk, { ...marks(1), at });
  assert.equal(withText(typed, 'Saved', chunk, { ...marks(1), at: '2026-12-19T12:00:00Z' }).draft, undefined);
  // An answer with the same words as the saved text.
  const pasted = { ...emptyState(), pasted: 'pasted', made_from: { ...marks(1), at } };
  const answered = withAnswer(pasted, read('Saved'), chunkOf());
  assert.equal(withText(answered, 'Saved', chunkOf()).draft, undefined);
  assert.notEqual(
    withText({ ...answered, draft: { ...answered.draft, made_from: { ...marks(2), at } } }, 'Saved', chunkOf()).draft,
    undefined,
  );
  // It goes with the answer, because the server counts with it.
  assert.equal(answered.draft.made_from.at, at);
});

test('BR-VIS-07: the save pair is off until there is a text to save without a known blocking problem', () => {
  assert.equal(whyNotYet(emptyState(), EMPTY), 'Read the answer before saving.');
  assert.equal(whyNotYet(emptyState(), chunkOf()), 'Nothing has changed.');
  const blocked = readInto(EMPTY, read('Half', [], false));
  assert.match(whyNotYet(blocked, EMPTY), /^Correct the blocking problem in the text/);
  // Typing alone does not end it, because nobody knows yet whether it is right.
  assert.match(whyNotYet(withText(blocked, 'Whole', EMPTY), EMPTY), /^Correct the blocking problem/);
  assert.equal(whyNotYet(withCheck(withText(blocked, 'Whole', EMPTY), read('Whole')), EMPTY), undefined);
  // An answer that is not complete has no text, and changes none.
  const cut = readInto(EMPTY, read('', [], false));
  assert.equal(whyNotYet(cut, EMPTY), 'Read a complete answer before saving.');
  const kept = readInto(chunkOf(), read('', [], false), withText(emptyState(), 'By hand', chunkOf()));
  assert.equal(kept.draft.text, 'By hand');
  assert.match(whyNotYet(kept, chunkOf()), /^Correct the blocking problem/);
});

test('RULE-VIS-23, RULE-REV-18: a text that needs regeneration or was sent back can be saved as it is, with the marks that it has', () => {
  for (const status of ['needs_regeneration', 'rework']) {
    const chunk = chunkOf({ status });
    assert.equal(whyNotYet(emptyState(), chunk), undefined, status);
    assert.deepEqual(bodyOf(emptyState(), chunk, 'revision'), {
      ...{ as: 'revision', seen: SEEN, text: 'Saved', made_from: marks(1), open_questions: [] },
    });
  }
  for (const status of ['draft', 'in_review', 'validated'])
    assert.equal(whyNotYet(emptyState(), chunkOf({ status })), 'Nothing has changed.', status);
});

test('RULE-VIS-12: while an answer is to be used and was not added, nothing is saved, and only what stays open goes with the text', () => {
  const state = readInto(EMPTY, read('Text', [ask('One?'), ask('Two?', 'Two'), ask('Three?')]));
  assert.deepEqual(
    state.questions.map(({ what, answer }) => [what, answer]),
    [
      ['use', 'Yes'],
      ['use', 'Two'],
      ['use', 'Yes'],
    ],
  );
  const USE = 'Add your answers and ask again, or keep the question open.';
  assert.equal(whyNotYet(state, EMPTY), USE);
  assert.equal(whyNotYet(ends(state, 'out', 'open'), EMPTY), USE); // the third one
  const decided = ends(state, 'out', 'open', 'out');
  assert.equal(whyNotYet(decided, EMPTY), undefined);
  assert.deepEqual(bodyOf(decided, EMPTY, 'update').open_questions, [
    { section: '5', question: 'Two?', answer: 'Two' },
  ]);
});

test('RULE-VIS-12: what stays open is not lost when more answers are added, and the same question is not there twice', () => {
  const state = ends(
    readInto(EMPTY, read('Text', [ask('One?'), ask('Two?', 'Two'), ask('Three?')])),
    'use',
    'open',
    'out',
  );
  const added = afterAdding(state);
  assert.deepEqual(
    added.questions.map(({ question, what }) => [question, what]),
    [['Two?', 'open']],
  );
  assert.deepEqual([added.pasted, added.made_from, added.draft.text], ['', undefined, 'Text']);
  const again = readInto(EMPTY, read('Text 2', [ask('Two? ', 'Other'), ask('Four?')]), added);
  assert.deepEqual(
    again.questions.map(({ question, what, answer }) => [question, what, answer]),
    [
      ['Two?', 'open', 'Two'],
      ['Four?', 'use', 'Yes'],
    ],
  );
  // One save takes four, and each answer up to 1,000 characters.
  const many = {
    ...again,
    questions: ['1', '2', '3', '4', '5'].map((one) => ({ ...again.questions[0], question: one })),
  };
  assert.match(whyNotYet(many, EMPTY), /^One save can keep 4 questions open\./);
  const long = { ...again, questions: [{ ...again.questions[0], answer: 'x'.repeat(1001) }] };
  assert.match(whyNotYet(long, EMPTY), /too long/);
  assert.equal(problemOfOpen('x'.repeat(1000)), undefined);
});

test('RULE-VIS-04: another saved text is a conflict, and the person chooses. A mark or another revision is none', () => {
  const chunk = chunkOf();
  const typed = withText(emptyState(), 'Mine', chunk);
  assert.deepEqual(ontoSaved(typed, chunk), { state: typed });
  const later = { revision: 'r0.2', version: 5 };
  // The added answer marked this chunk, or a colleague started a revision with another one.
  const marked = ontoSaved(typed, { ...chunk, seen: later, status: 'needs_regeneration' });
  assert.deepEqual([marked.how, marked.state.draft.seen, marked.state.draft.text], [undefined, later, 'Mine']);
  const theirs = { ...chunk, seen: later, text: 'Hers' };
  const { how, state } = ontoSaved(typed, theirs);
  assert.deepEqual([how, state.draft.seen], ['conflict', SEEN]);
  const mine = withMine(state, theirs);
  assert.deepEqual([mine.draft.seen, mine.draft.base, mine.draft.text], [later, 'Hers', 'Mine']);
  assert.equal(ontoSaved(mine, theirs).how, undefined);
  // The same text of a colleague is no conflict, and the open questions still have to be saved.
  assert.equal(ontoSaved(typed, { ...theirs, text: 'Mine ' }).how, undefined);
  assert.ok(ontoSaved(typed, { ...theirs, text: 'Mine ' }).state.draft);
});

test('S03-4, RULE-VIS-04: a save whose answer was lost is found again, and its open questions are not saved twice', () => {
  const state = ends(readInto(EMPTY, read('Text', [ask('One?')])), 'open');
  const sent = withSent(state, bodyOf(state, EMPTY, 'update'));
  const arrived = { ...EMPTY, status: 'draft', text: 'Text', seen: { revision: 'r0.1', version: 4 } };
  // It never arrived: the same can be sent again.
  assert.deepEqual(ontoSaved(sent, EMPTY), { state: sent });
  const same = ontoSaved(sent, arrived);
  assert.deepEqual([same.how, hasTyped(same.state)], ['saved', false]);
  const more = ontoSaved(withText(sent, 'Text and more', EMPTY), arrived);
  assert.equal(more.how, 'saved_before');
  assert.deepEqual(bodyOf(more.state, arrived, 'update'), {
    ...{ as: 'update', seen: arrived.seen, text: 'Text and more', made_from: marks(2), open_questions: [] },
  });
  // Marked since, so it is not certain that this is the save of this person.
  assert.equal(ontoSaved(sent, { ...arrived, status: 'needs_regeneration' }).how, undefined);
});

test('BR-VIS-03: a save leaves a pasted answer that was not read yet, and nothing else', () => {
  const state = readInto(EMPTY, read('Text', [ask('One?')]));
  assert.equal(hasTyped(afterSave(state)), false);
  const unread = afterSave({ ...state, pasted: 'another', isRead: false });
  assert.deepEqual(
    [unread.pasted, unread.made_from, unread.draft, unread.questions],
    ['another', marks(2), undefined, []],
  );
});

test('AD-12, S03-5: what the browser kept is used only when it is whole, and a sending without an answer stays the same', () => {
  const state = { ...readInto(EMPTY, read('Text', [ask('One?')])), key: 'key', isSent: true, version: 2 };
  const kept = JSON.parse(JSON.stringify(state));
  assert.deepEqual([stateFrom(kept, 7).version, stateFrom({ ...kept, isSent: false }, 7).version], [2, 7]);
  assert.equal(stateFrom(kept, 7).draft.text, 'Text');
  for (const wrong of [
    { draft: { text: 1 } },
    { draft: { ...kept.draft, seen: 'r0.1' } },
    { questions: [{ question: 'One?' }] },
    { questions: [{ ...kept.questions[0], what: 'maybe' }] },
    { checks: 'none' },
    { made_from: undefined },
    { sent: { text: 'x' } },
  ])
    assert.equal(hasTyped(stateFrom({ ...kept, ...wrong }, 7)), false, JSON.stringify(wrong));
  // The marks of the copied prompt are kept alone too.
  const copied = stateFrom({ copied: marks(2), pasted: '', questions: [] }, 7);
  assert.deepEqual([copied.copied, hasTyped(copied)], [marks(2), false]);
  assert.equal(hasTyped(stateFrom(undefined, null)), false);
});

test('RULE-VIS-15: an empty text and one with more than 60,000 characters are not sent', () => {
  assert.match(problemOfText(' \n '), /^Write the text first/);
  assert.equal(problemOfText('😀'.repeat(60_000)), undefined);
  assert.match(problemOfText('x'.repeat(60_001)), /60,000/);
});
