// Answers to questions that came back (BR-VIS-05). A person has kept or changed each of them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answersOf, STAFFDESK, visionOf } from './place.mjs';

const { rajesh } = PEOPLE;
const one = (more = {}) => ({ section: '9', question: 'Can a manager approve leave?', answer: 'Yes', ...more });

test('BR-VIS-05, RULE-VIS-12: what the person kept is added in the current revision, with an entry, and nothing else changes', async (t) => {
  const { put, save, addLater, open, visionEntries, visionRows } = await visionOf(t);
  await put(STAFFDESK);
  await save({ as: 'revision' });
  const before = await open();
  const { status, body } = await addLater(2, [
    one({ question: ' Can a\n manager\u00ad approve leave? ', answer: ' Yes.\r\nOn a phone. ' }),
    one({ section: '5', question: 'By when?', answer: 'March' }),
  ]);
  assert.equal(status, 201);
  assert.deepEqual(body, await open());
  assert.deepEqual([body.data.revision, body.data.version], ['r0.2', 3]);
  assert.deepEqual(body.data.later, [
    { ...one({ id: 'LA-01', answer: 'Yes.\nOn a phone.' }), marks: [] },
    { ...one({ id: 'LA-02', section: '5', question: 'By when?', answer: 'March' }), marks: [] },
  ]);
  for (const part of ['steps', 'volumes', 'growth', 'progress'])
    assert.deepEqual(body.data[part], before.data[part], part);
  assert.equal(visionRows('vision_input_revision').length, 2);
  const entry = visionEntries().at(-1);
  assert.deepEqual(
    [entry.action, entry.text, entry.changed, entry.run_number],
    ['vision_answer_later', 'answered 2 questions about what was missing', '[["Questions","","LA-01, LA-02"]]', 1],
  );
  await addLater(3, [one()]);
  assert.equal(visionEntries().at(-1).text, 'answered 1 question about what was missing');
});

test('RULE-VIS-04: on an outdated state nothing is added, and the answer says who saved', async (t) => {
  const { put, save, addLater, refused } = await visionOf(t);
  await put(STAFFDESK);
  await save({}, { by: rajesh });
  for (const version of [1, 3])
    assert.deepEqual((await refused(() => addLater(version, [one()]))).slice(0, 3), [
      ...[409, 'changed', 'Rajesh V saved the answers in the meantime, so nothing was saved.'],
    ]);
});

test('RULE-VIS-11: more than four at once are refused, and an empty list too', async (t) => {
  const { put, addLater, refused } = await visionOf(t);
  await put(STAFFDESK);
  assert.equal((await addLater(1, [one(), one(), one(), one()])).status, 201);
  for (const list of [[], [one(), one(), one(), one(), one()]])
    assert.deepEqual((await refused(() => addLater(2, list))).slice(0, 2), [400, 'wrong_input']);
});

test('BR-VIS-05: 40 later answers are kept, and one more is refused with what to do', async (t) => {
  const { put, addLater, save, refused } = await visionOf(t);
  await put(STAFFDESK);
  const four = [one(), one(), one(), one()];
  for (let version = 1; version <= 9; version += 1) assert.equal((await addLater(version, four)).status, 201);
  assert.equal((await addLater(10, four.slice(1))).body.data.later.length, 39);
  const [status, code, message] = await refused(() => addLater(11, four.slice(2)));
  assert.deepEqual([status, code], [422, 'too_many_answers']);
  assert.match(message, /40 later answers\. Put some into the answers of the questions, and remove them there\./);
  assert.equal((await addLater(11, [one()])).body.data.later.length, 40);
  assert.equal((await refused(() => addLater(12, [one()])))[0], 422);
  // After one was removed there is room again, with a number that was never used.
  await save({ later: [{ id: 'LA-40', answer: 'Yes' }] });
  assert.deepEqual(
    (await addLater(13, [one()])).body.data.later.map(({ id }) => id),
    ['LA-40', 'LA-41'],
  );
});

test('BR-VIS-05: a number after 999 is never given, because its id would not fit', async (t) => {
  const { put, addLater, refused, change } = await visionOf(t);
  await put(STAFFDESK);
  change((transaction) => transaction.run('UPDATE vision_input SET last_later = 998'));
  assert.equal((await addLater(1, [one()])).body.data.later[0].id, 'LA-999');
  assert.deepEqual((await refused(() => addLater(2, [one()]))).slice(0, 2), [422, 'too_many_answers']);
});

test('S03-2: a section that the vision does not have, and an empty or too long text, are refused', async (t) => {
  const { put, addLater, refused } = await visionOf(t);
  await put(STAFFDESK);
  const NO_ANSWER = 'Write an answer of up to 2,000 characters.';
  for (const [given, status, fields] of [
    [{ section: '17' }, 422, undefined],
    [{ section: '05' }, 422, undefined],
    [{ section: '12.2' }, 400, undefined],
    [{ answer: ' \u00ad ' }, 400, { 'answers.0.answer': NO_ANSWER }],
    [{ answer: '\u0958'.repeat(2000) }, 400, { 'answers.0.answer': NO_ANSWER }],
    [{ answer: 'x'.repeat(2001) }, 400, { 'answers.0.answer': 'Enter at most 2000 characters.' }],
    [{ question: ' \n ' }, 400, { 'answers.0.question': 'This question cannot be read.' }],
    [{ question: 'x'.repeat(501) }, 400, { 'answers.0.question': 'Enter at most 500 characters.' }],
  ]) {
    const [found, , , wrong] = await refused(() => addLater(1, [one(given)]));
    assert.equal(found, status, JSON.stringify(given).slice(0, 80));
    if (fields) assert.deepEqual(wrong, fields);
  }
  const longest = { section: '16', question: 'x'.repeat(500), answer: '😀'.repeat(2000) };
  assert.equal((await addLater(1, [one(longest)])).body.data.later[0].answer, longest.answer);
});

test('RULE-VIS-01: before anything is saved there is nothing to ask about, so nothing is added', async (t) => {
  const { addLater, refused } = await visionOf(t);
  const wanted = [422, 'RULE-VIS-01', 'Answer Q01 first.'];
  assert.deepEqual((await refused(() => addLater(1, [one()]))).slice(0, 3), wanted);
});

test('RULE-VIS-03: nothing is added to a run that is not active', async (t) => {
  const { put, addLater, refused, started, archive } = await visionOf(t);
  await put(STAFFDESK);
  await started('Attempt 2', 'RUN-001');
  assert.deepEqual((await refused(() => addLater(1, [one()]))).slice(0, 2), [422, 'RULE-RUN-07']);
  archive();
  assert.deepEqual((await refused(() => addLater(1, [one()]))).slice(0, 2), [422, 'RULE-PRJ-20']);
});

test('S03-5: the same request again adds nothing, and gets the first answer', async (t) => {
  const { put, addLater, everything, save } = await visionOf(t);
  await put(STAFFDESK);
  const given = { key: 'the-key-of-one-form' };
  const first = await addLater(1, [one()], given);
  await save({ answers: answersOf({ Q01: 'Meanwhile' }) });
  const before = everything();
  assert.deepEqual(await addLater(1, [one()], given), first);
  assert.deepEqual(everything(), before);
});
