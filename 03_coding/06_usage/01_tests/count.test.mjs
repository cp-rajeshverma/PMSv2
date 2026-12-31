// Counting an answer that somebody pasted: what counts, once, for whom, when and with which model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerOf, TEXTS } from '../../05_vision/01_tests/drafting.mjs';
import { answersOf } from '../../05_vision/01_tests/place.mjs';
import { asRows, HAIKU, OPUS, rajesh, tom, usageOf } from './place.mjs';

const MISSING_ANSWER = '=== SIA QUESTIONS ===\n[]\n=== SIA END ===';
/** Asks for the prompt and pastes an answer, as the page does. */
const pasting = async (place, name, content, { by = rajesh, minutes = 7, ...more } = {}) => {
  const { data } = (await place.prompt({ by }, name)).body;
  place.wait(minutes);
  const body = { kind: 'answer', content, made_from: data.made_from, model: OPUS, ...more };
  return { prompt: data, ...(await place.ask('POST', `/prompts/${name}/check`, { by, body })) };
};

test('BR-USE-01, RULE-USE-01, RULE-USE-04: reading an answer gives one entry with every part, also when nothing is saved', async (t) => {
  const place = await usageOf(t);
  const content = answerOf(TEXTS.A);
  const { status, prompt } = await pasting(place, 'A', content);
  assert.equal(status, 200);
  const [entry, ...others] = place.rows();
  assert.equal(others.length, 0);
  const { mark, session, input, output, cost, price_id, ...rest } = entry;
  assert.deepEqual(rest, {
    ...{ id: 1, org_id: 2, project_id: place.projectId('SDC'), run_number: 1, stage: 0 },
    ...{
      activity_type: 'Draft',
      activity_subtype: 'Chunk A',
      activity_text: 'Vision chunk A drafted',
      use_case: 'Vision',
    },
    ...{ started_at: '2026-12-27T10:00:00Z', ended_at: '2026-12-27T10:07:00Z' },
    ...{ provider: 'Anthropic', model: 'Claude Opus', model_version: '5.6', source: 'estimated', requests: 1 },
    ...{ cache_write: 0, cache_read: 0, characters_per_ten: 27, note: '', is_call: 0, is_active: 1 },
    ...{ prompt_characters: prompt.characters, answer_characters: [...content].length },
    ...{
      created_at: '2026-12-27T10:07:00Z',
      created_by: rajesh,
      changed_at: '2026-12-27T10:07:00Z',
      changed_by: rajesh,
    },
  });
  assert.deepEqual(
    [input, output],
    [prompt.characters, [...content].length].map((one) => Math.ceil(one / 2.7)),
  );
  assert.equal(cost, input * 4 + output * 20);
  assert.match(mark, /^[0-9a-f]{64}$/);
  assert.ok(session && price_id);
  // Neither the prompt nor the answer is anywhere (RULE-USE-04), and there is no entry in the activity log.
  const stored = JSON.stringify([place.rows(), place.entries(), place.lines]);
  for (const text of ['Why StaffDesk is built', 'You write one part', 'SIA TEXT'])
    assert.ok(!stored.includes(text), text);
  assert.deepEqual(place.visionRows('vision_draft'), []);
});

test('RULE-USE-01: the answer about what is missing counts too, with its own words', async (t) => {
  const place = await usageOf(t);
  const { prompt } = await pasting(place, 'missing', MISSING_ANSWER);
  const [entry] = place.rows();
  assert.deepEqual(
    [entry.activity_type, entry.activity_subtype, entry.activity_text, entry.use_case, entry.prompt_characters],
    ['Questions', 'What is missing', 'Asked what is missing in the vision', 'Vision', prompt.characters],
  );
});

test('RULE-USE-08: characters are counted as people see them, whatever line breaks the browser sends', async (t) => {
  const place = await usageOf(t);
  const content = answerOf(TEXTS.A.replace('Why StaffDesk is built.', 'Why StaffDesk is built 😀.'));
  await pasting(place, 'A', content.replaceAll('\n', '\r\n'));
  assert.equal(place.rows()[0].answer_characters, [...content].length);
});

test('RULE-USE-02: the same answer to the same prompt counts once in a run, whoever pastes it', async (t) => {
  const place = await usageOf(t);
  const content = answerOf(TEXTS.A);
  await pasting(place, 'A', content);
  await pasting(place, 'A', content, { by: tom, model: null });
  // Empty lines around it, the line breaks of Windows and signs that nobody sees are no other answer.
  await pasting(place, 'A', `\n\n${content.replaceAll('\n', '\r\n')}\u200b\n`);
  assert.deepEqual(
    asRows(place.rows()).map(({ created_by: by }) => by),
    [rajesh],
  );
  await pasting(place, 'A', answerOf(TEXTS.A.replace('Not stated', 'Nobody knows')));
  assert.equal(place.rows().length, 2);
  // In another run it is another answer.
  await place.started('Attempt 2', 'RUN-001');
  place.count({ content: 'x' });
  place.count({ content: 'x' });
  place.count({ content: 'x', run: 'RUN-002' });
  place.count({ content: 'x', run: 'RUN-002', name: 'B' });
  assert.deepEqual(
    place.rows().map((row) => row.run_number),
    [1, 1, 1, 2, 2],
  );
});

test('RULE-USE-02, RULE-USE-01: the same words are another answer when the prompt was made from something else', async (t) => {
  const place = await usageOf(t);
  const ask = async () => (await place.prompt({ by: rajesh })).body.data.made_from;
  const first = await ask();
  const paste = (made_from) => pasting(place, 'missing', MISSING_ANSWER, { made_from });
  await paste(first);
  await place.save({ answers: answersOf({ Q01: 'Another problem than before' }) }, { by: rajesh });
  const second = await ask();
  assert.notDeepEqual(second.inputs, first.inputs);
  await paste(second);
  assert.equal(place.rows().length, 2);
  // Sent again after a lost answer, or asked again without a change: neither is another one, whatever time it was.
  await paste(first);
  await paste({ ...second, inputs: Object.fromEntries(Object.entries(second.inputs).reverse()) });
  place.wait(5);
  await paste(await ask());
  assert.equal(place.rows().length, 2);
});

test('RULE-USE-03: what could not be read, belongs elsewhere or was corrected by hand does not count', async (t) => {
  const place = await usageOf(t);
  const whole = answerOf(TEXTS.A);
  for (const [name, content, more] of [
    ['A', whole.replace('=== SIA END ===', '')],
    ['A', MISSING_ANSWER],
    ['A', 'x'],
    ['missing', whole], // the answer to another prompt
    ['missing', '=== SIA QUESTIONS ===\nnothing\n=== SIA END ==='],
    ['A', TEXTS.A, { kind: 'text' }],
  ]) {
    const { status } = await pasting(place, name, content, more);
    assert.equal(status, 200);
    assert.deepEqual(place.rows(), [], content.slice(0, 40));
  }
  assert.equal((await pasting(place, 'missing', whole, { kind: 'text' })).status, 422);
  assert.deepEqual(place.rows(), []);
  // A text with a blocking problem was written by the model all the same, and so was one with questions that nobody can read.
  const { body } = await pasting(place, 'A', whole.replace('## 3. Vision statement', '## 3. Vision'));
  assert.equal(body.can.save.ok, false);
  await pasting(place, 'A', answerOf(TEXTS.A, 'nothing'));
  assert.equal(place.rows().length, 2);
});

test('RULE-USE-03: an answer whose prompt cannot be made any more does not count, and is read all the same', async (t) => {
  const place = await usageOf(t);
  const { made_from } = (await place.prompt()).body.data;
  const all = place.stored().answers;
  assert.ok(all.Q01);
  await place.save({ answers: [] });
  const { status, body } = await place.check(MISSING_ANSWER, { made_from });
  assert.deepEqual([status, body.can.save.ok, place.rows()], [200, true, []]);
});

test('RULE-USE-03: nothing counts in an archived project', async (t) => {
  const place = await usageOf(t);
  const { made_from } = (await place.prompt({}, 'A')).body.data;
  place.archive();
  const { status } = await place.check(answerOf(TEXTS.A), { made_from, name: 'A' });
  assert.deepEqual([status, place.rows()], [200, []]);
  place.count();
  assert.deepEqual(place.rows(), []);
  place.setProject('is_active = 1');
  place.count();
  assert.equal(place.rows().length, 1);
});

test('RULE-USE-05: an entry belongs to the run of the page, also when another one is active by now', async (t) => {
  const place = await usageOf(t);
  const { made_from } = (await place.prompt({}, 'A')).body.data;
  await place.started('Attempt 2', 'RUN-001');
  await place.check(answerOf(TEXTS.A), { made_from, name: 'A' });
  assert.deepEqual(
    place.rows().map((row) => row.run_number),
    [1],
  );
});

test('RULE-USE-06: the entry begins when SIA made the prompt that was copied, and never more than 60 minutes ago', async (t) => {
  const place = await usageOf(t);
  await pasting(place, 'A', answerOf(TEXTS.A), { minutes: 72 });
  const { at: _at, ...earlier } = (await place.prompt({}, 'A')).body.data.made_from;
  // A text that an earlier version kept in the browser has no time.
  await place.check(answerOf(`${TEXTS.A}\nMore.\n`), { made_from: earlier, name: 'A' });
  for (const { started_at: from, ended_at: to } of place.rows())
    assert.deepEqual([from, to], Array(2).fill('2026-12-27T11:12:00Z'));
  assert.equal(place.rows().length, 2);
});

test('RULE-USE-09, RULE-USE-11, BR-USE-02: without a model there are 3 characters for a token and no price', async (t) => {
  const place = await usageOf(t);
  await pasting(place, 'A', answerOf(TEXTS.A), { model: null });
  await pasting(place, 'B', answerOf(TEXTS.B), { model: undefined });
  for (const row of place.rows()) {
    assert.deepEqual([row.model, row.model_version, row.provider, row.cost, row.price_id], ['', '', '', null, null]);
    assert.deepEqual([row.characters_per_ten, row.input], [30, Math.ceil(row.prompt_characters / 3)]);
  }
  assert.equal(place.rows().length, 2);
});

test('BR-USE-02: the examples of one entry, with exactly their tokens and cost', async (t) => {
  const { count, rows, changeModel } = await usageOf(t);
  count();
  count({ model: null });
  count({ prompt: 4774, answer: 600 });
  await changeModel(HAIKU, { characters_per_token: '1' }); // so that the lengths are the tokens
  count({ model: HAIKU, prompt: 100_000, answer: 1000 });
  count({ model: HAIKU, prompt: 100_001, answer: 1000 });
  count({ model: HAIKU, prompt: 4, answer: 1 });
  assert.deepEqual(
    rows().map(({ input, output, cost }) => [input + output, cost]),
    [
      [2269, 25_076],
      [2042, null],
      [1992, 11_536],
      [101_000, 10_500],
      [101_001, 52_501],
      [5, 1],
    ],
  );
});

test('RULE-USE-11: a model that is not offered is refused at its field, before the answer is read', async (t) => {
  const place = await usageOf(t);
  await place.changeModel(OPUS, { offered: false });
  const { made_from } = (await place.prompt({}, 'A')).body.data;
  const send = (model, content = 'nothing that could be read', kind = 'answer') =>
    place.ask('POST', '/prompts/A/check', { body: { kind, content, made_from, model } });
  const text = 'This model is not offered any more. Choose another one, or "Not stated".';
  for (const model of [OPUS, 'model-z'])
    assert.deepEqual(await place.refused(() => send(model)), [422, 'RULE-USE-11', text, { model: text }]);
  assert.equal((await place.refused(() => send('No Model')))[0], 400);
  assert.equal((await send(OPUS, TEXTS.A, 'text')).status, 200); // a corrected text names no model
  assert.throws(() => place.count({ model: OPUS }), { status: 422 });
  assert.deepEqual(place.rows(), []);
});

test('BR-USE-04: the prompt comes with the offered models by name, and without a price', async (t) => {
  const { prompt, changeModel, addModel } = await usageOf(t);
  const names = async () => (await prompt()).body.data.models.map(({ name }) => name);
  const first = ['Claude Fable 5.2', 'Claude Haiku 5.5', 'Claude Opus 5.6', 'Claude Sonnet 5.6'];
  assert.deepEqual(await names(), first);
  assert.deepEqual(Object.keys((await prompt({}, 'A')).body.data.models[0]), ['model', 'name']);
  const { NEW_MODEL } = await import('./place.mjs');
  await addModel(NEW_MODEL);
  await changeModel(HAIKU, { offered: false });
  assert.deepEqual(await names(), ['Claude Fable 5.2', 'Claude Opus 5.6', 'Claude Sonnet 5.6', 'Model A']);
});

test('RULE-USE-18: a session is of one person, one run and one outcome', async (t) => {
  const { count, rows, started, at, everything: _all } = await usageOf(t);
  await started('Attempt 2', 'RUN-001');
  const add = (time, more) => {
    at(`2026-12-27T${time}:00Z`);
    count({ from: undefined, ...more });
  };
  add('10:00');
  add('10:05', { by: tom });
  add('10:10', { run: 'RUN-002' });
  add('10:15', { use_case: 'BRD' });
  add('11:00');
  add('11:05', { by: tom });
  add('12:00'); // exactly 60 minutes after 11:00
  add('13:01');
  const sessions = rows().map(({ session }) => session);
  const [first, second] = [sessions[0], sessions[1]];
  assert.deepEqual([sessions[4], sessions[5], sessions[6]], [first, second, first]);
  assert.equal(new Set(sessions).size, 5);
});

test('AD-4: two people at once give one entry, because the change looks again', async (t) => {
  const place = await usageOf(t);
  const { made_from } = (await place.prompt({}, 'A')).body.data;
  const paste = (by) => place.check(answerOf(TEXTS.A), { made_from, name: 'A', by });
  const answers = await Promise.all([paste(rajesh), paste(tom), paste(rajesh)]);
  assert.deepEqual(
    answers.map(({ status }) => status),
    [200, 200, 200],
  );
  assert.equal(place.rows().length, 1);
});
