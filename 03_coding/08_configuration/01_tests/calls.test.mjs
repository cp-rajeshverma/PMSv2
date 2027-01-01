// SIA asks a model itself: from the prompt to the entry in the usage, with stored answers in the place of a model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { until } from '../../00_foundation/01_tests/installation.mjs';
import { answerOf, TEXTS } from '../../05_vision/01_tests/drafting.mjs';
import {
  BROKEN,
  DOLLAR,
  elena,
  example,
  failed,
  held,
  meera,
  modelsOf,
  OPUS,
  paul,
  rajesh,
  SONNET,
  said,
  tom,
  USED,
} from './models-place.mjs';

const [CALL, NEXT] = ['CALL-0001', 'CALL-0002'];
const A = answerOf(TEXTS.A);

test('BR-CFG-12, RULE-CFG-30, S03-10: SIA sends the prompt that could be copied, and the answer is checked like a pasted one', async (t) => {
  const place = await modelsOf(t);
  const { prompt, start, read, settled, open, sender, usageRows, rows, choice } = place;
  const copied = (await prompt({ by: rajesh }, 'A')).body.data;
  const before = (await choice()).body;
  assert.deepEqual(
    { ...before, data: { ...before.data, highest_cost: null } },
    { ...example('readCallChoice'), data: { ...example('readCallChoice').data, highest_cost: null } },
  );
  sender.plan(said(A));
  const { status, body } = await start();
  assert.equal(status, 201);
  const waiting = example('startCall').data;
  assert.deepEqual(
    [body.data.call, body.data.status, body.data.models, body.data.text, body.data.answer],
    [CALL, waiting.status, waiting.models, waiting.text, null],
  );
  open();
  await settled();
  const [message] = sender.sent;
  assert.deepEqual([sender.sent.length, message.prompt], [1, copied.text]);
  assert.deepEqual([message.model, message.effort, message.longest_answer], [OPUS, 'medium', 32_000]);
  const { data } = (await read(CALL)).body;
  const wanted = example('readCall').data;
  assert.deepEqual([data.status, data.models, data.text, data.answer], ['done', wanted.models, wanted.text, A]);
  assert.deepEqual(data.made_from, copied.made_from);
  assert.deepEqual((await choice()).body.data.call, data); // after a reload

  const body_ = { kind: 'answer', content: A, made_from: data.made_from };
  const asPasted = (await place.go('POST', '/projects/SDC/runs/RUN-001/vision/prompts/A/check', { body: body_ })).body;
  const entries = usageRows().length;
  const asCall = (
    await place.go('POST', '/projects/SDC/runs/RUN-001/vision/prompts/A/check', { body: { ...body_, call: CALL } })
  ).body;
  assert.deepEqual(asCall, asPasted);
  assert.equal(usageRows().length, entries); // RULE-CFG-35: counted once
  assert.equal(rows()[0].prompt, null); // RULE-CFG-34
});

test('BR-CFG-14, RULE-CFG-35, RULE-CFG-40: the entry has the tokens of the provider, and what was set aside is free again', async (t) => {
  const { open, asked, usageRows, readProject, amounts, later, start, settled, list } = await modelsOf(t);
  await start();
  later(3); // it waited: its time counts from the moment it was sent
  open();
  await settled();
  const [entry] = usageRows();
  assert.deepEqual(
    [entry.input, entry.cache_write, entry.cache_read, entry.output, entry.cost, entry.source, entry.requests],
    [3480, 0, 0, 6250, 138_920, 'measured', 1],
  );
  assert.deepEqual(
    [entry.is_call, entry.created_by, entry.run_number, entry.stage, entry.activity_type, entry.activity_subtype],
    [1, rajesh, 1, 0, 'Draft', 'Chunk A'],
  );
  assert.deepEqual([entry.model, entry.model_version, entry.provider], ['Claude Opus', '5.6', 'Anthropic']);
  assert.deepEqual([entry.started_at, entry.ended_at], ['2026-12-27T10:03:00Z', '2026-12-27T10:03:00Z']);
  assert.deepEqual([entry.prompt_characters, entry.answer_characters, entry.characters_per_ten], [null, null, null]);
  assert.deepEqual(amounts(), { held_running: 0, held_broken: 0 });
  const { spent, held: aside } = (await readProject()).body.data;
  assert.deepEqual([spent.text, aside.text], ['$0.14', '$0.00']);
  assert.equal((await list()).body.data[0].source, 'measured');
  await asked('vision/missing', { model: SONNET });
  const [, second] = usageRows();
  assert.deepEqual([second.activity_type, second.activity_subtype], ['Questions', 'What is missing']);
  assert.deepEqual([second.model, second.cost], ['Claude Sonnet', 69_460]); // 3,480 × 2 + 6,250 × 10
});

test('RULE-CFG-35: an answer that was changed on the page is a pasted one, and counts', async (t) => {
  const { open, asked, go, usageRows, sender } = await modelsOf(t);
  open();
  sender.plan(said(A));
  const { made_from } = await asked();
  const check = async (content, by = rajesh) => {
    const body = { kind: 'answer', content, made_from, call: CALL, model: 'model-x' };
    const { status } = await go('POST', '/projects/SDC/runs/RUN-001/vision/prompts/A/check', { by, body });
    assert.equal(status, 200);
    return usageRows().length;
  };
  assert.equal(await check(A.replaceAll('\n', '\r\n')), 1);
  assert.equal(await check(A.replace('Why StaffDesk is built.', 'Something else.')), 2);
  assert.deepEqual([usageRows()[1].source, usageRows()[1].model, usageRows()[1].is_call], ['estimated', '', 0]);
  assert.equal(await check(A, tom), 3); // the call of somebody else says nothing
});

test('BR-CFG-16, RULE-CFG-32: when a model does not answer the next one is asked, and the page names it', async (t) => {
  const { open, asked, sender, usageRows, lines, amounts } = await modelsOf(t);
  open();
  sender.plan(failed('no_answer', { status: 529 }), said(A));
  const call = await asked();
  const wanted = example('readCall-second').data;
  assert.deepEqual([call.models, call.text, call.answer], [wanted.models, wanted.text, A]);
  assert.deepEqual(
    sender.sent.map(({ model }) => model),
    [OPUS, SONNET],
  );
  assert.deepEqual([usageRows().length, usageRows()[0].model], [1, 'Claude Sonnet']);
  assert.deepEqual(amounts(), { held_running: 0, held_broken: 0 });
  const line = JSON.parse(lines.find((one) => one.includes('model_call_failed')));
  assert.deepEqual(
    [line.level, line.word, line.status, line.request, line.model],
    ['warn', 'no_answer', 529, 'req_1', OPUS],
  );
});

test('BR-CFG-16, RULE-CFG-22, RULE-CFG-32: every kind of failure has its text, ends as in the table, and costs what the table says', async (t) => {
  const { open, asked, sender, usageRows } = await modelsOf(t, { limit: 1000 });
  open();
  const OTHER = said();
  for (const [first, state, text, asks, entries] of [
    [failed('no_answer'), 'no_answer', 'There was no connection to it, also at two more attempts.', 2, 0],
    [failed('no_answer', { status: 429 }), 'no_answer', 'It had too many requests, also at two more attempts.', 2, 0],
    [
      failed('account', { status: 402 }),
      'not_possible',
      'The amount of this month at the provider is used up, or its bill is not paid.',
      2,
      0,
    ],
    [failed('key', { status: 401 }), 'not_possible', 'The provider does not accept the key.', 2, 0],
    [failed('wrong', { status: 400 }), 'not_possible', 'The provider refused the request as wrong.', 2, 0],
    [failed('wrong', { status: 404 }), 'not_possible', 'The provider does not have it for our account.', 2, 0],
    [said('', { end: 'declined' }), 'declined', 'It declined to answer.', 2, 1],
    [said(' \n'), 'no_answer', 'Its answer had no text.', 2, 1],
    [failed('broken', { why: 'time' }), 'broken', 'It did not finish in 10 minutes.', 2, 1],
    [failed('broken', { why: 'connection' }), 'broken', 'The connection broke while it was writing.', 2, 1],
    [said('Half', { end: 'too_long' }), 'too_long', 'The answer reached the longest length that is set.', 1, 1],
  ]) {
    const [sent, counted] = [sender.sent.length, usageRows().length];
    sender.plan(first, OTHER);
    const call = await asked();
    assert.deepEqual([call.models[0].state, call.models[0].text], [state, text]);
    assert.equal(sender.sent.length - sent, asks, text);
    assert.equal(usageRows().length - counted, entries + asks - 1, text);
    if (asks === 2) assert.equal(call.text, 'Claude Sonnet 5.6 answered, because Claude Opus 5.6 did not.');
    else assert.deepEqual([call.models, call.text, call.answer], [...readLong(), null]);
  }
});
const readLong = () => [example('readCall-too-long').data.models, example('readCall-too-long').data.text];

test('BR-CFG-16, RULE-CFG-22: when no model answers, the call says so, and the answers are untouched', async (t) => {
  const { open, asked, sender, choice, visionRows } = await modelsOf(t);
  open();
  const answers = visionRows('vision_input');
  sender.plan(failed('no_answer', { status: 529 }), failed('broken', { why: 'time' }));
  const call = await asked();
  const wanted = example('readCall-failed').data;
  assert.deepEqual([call.status, call.models, call.text, call.answer], ['failed', wanted.models, wanted.text, null]);
  assert.deepEqual([(await choice()).body.can.call.ok, visionRows('vision_input')], [true, answers]);
});

test('RULE-CFG-26: a key that the provider refuses is named in the log by its variable, and the page of the models knows it', async (t) => {
  const { open, asked, sender, lines, readConfiguration } = await modelsOf(t);
  open();
  sender.plan(failed('key', { status: 401 }), failed('key', { status: 401 }));
  await asked();
  const line = JSON.parse(lines.find((one) => one.includes('key_not_accepted')));
  assert.deepEqual([line.level, line.variable], ['error', 'SIA_KEY_ANTHROPIC']);
  const keys = async () => (await readConfiguration()).body.data.states.map(({ key }) => key);
  assert.deepEqual(await keys(), Array(3).fill('not_accepted'));
  sender.plan(said());
  await asked();
  assert.deepEqual(await keys(), Array(3).fill('set'));
});

test('RULE-CFG-35, RULE-CFG-39, RULE-CFG-40: a broken connection before the next model: what the first can still cost stays set aside', async (t) => {
  const { open, start, settled, sender, usageRows, amounts, spend, readProject, read, rows } = await modelsOf(t);
  // The prompt of the example has 9,400 bytes. This one has others, so the figures follow from its own.
  await start();
  const bytes = Buffer.byteLength(rows()[0].prompt);
  const highest = (bytes + 1000) * 4 + 32_000 * 20;
  const second = (bytes + 1000) * 2 + 32_000 * 10;
  const estimate = 3480 * 4 + 1000 * 20;
  assert.equal(estimate, 33_920);
  // So much is used that both would fit alone, and the second one not beside what the first one can still cost.
  spend(20_000_000 - highest - second + 1);
  sender.plan(BROKEN, said(A));
  open();
  await settled();
  const broken = usageRows().at(-1);
  assert.deepEqual(
    [broken.source, broken.input, broken.output, broken.cost, broken.answer_characters, broken.characters_per_ten],
    ['estimated', 3480, 1000, estimate, 2700, 27],
  );
  assert.deepEqual(amounts(), { held_running: 0, held_broken: highest - estimate });
  assert.equal(sender.sent.length, 1);
  const { data } = (await read(CALL)).body;
  assert.equal(data.models[1].text, 'It would not fit into the limit of this month.');
  assert.equal(
    data.text,
    'No model answered, and no more calls fit into the limit of this month. Copy and paste works.',
  );
  assert.equal((await readProject()).body.data.held.amount, highest - estimate);
});

test('RULE-CFG-40: with room for both the good answer of the second model does not release what the first can still cost', async (t) => {
  const { open, asked, sender, usageRows, amounts } = await modelsOf(t);
  open();
  sender.plan(BROKEN, said(A));
  const call = await asked();
  assert.deepEqual([call.status, call.text], ['done', 'Claude Sonnet 5.6 answered, because Claude Opus 5.6 did not.']);
  assert.deepEqual(
    usageRows().map(({ source, cost }) => [source, cost]),
    [
      ['estimated', 33_920],
      ['measured', 69_460],
    ],
  );
  assert.equal(amounts().held_running, 0);
  assert.ok(amounts().held_broken > 600_000);
});

test('RULE-CFG-39: an estimate is never more than what was set aside', async (t) => {
  const { open, asked, sender, usageRows, amounts } = await modelsOf(t);
  open();
  sender.plan(failed('broken', { why: 'connection', text: 'x'.repeat(500_000) }), said());
  await asked();
  assert.equal(usageRows()[0].output, 32_000);
  assert.ok(amounts().held_broken >= 0);
});

test('BR-PRJ-11, RULE-CFG-29, RULE-CFG-35: a project is archived while a model writes: the money counts, and no other model is asked', async (t) => {
  const place = await modelsOf(t);
  const { open, start, settled, sender, usageRows, archive, amounts, rows, setProject, read } = place;
  open();
  const writing = held();
  sender.plan(writing, said(A));
  await start();
  await writing.asked;
  archive();
  writing.give(BROKEN);
  await settled();
  assert.equal(sender.sent.length, 1);
  assert.deepEqual([usageRows().length, usageRows()[0].cost], [1, 33_920]);
  assert.ok(amounts().held_broken > 0);
  setProject('is_active = 1');
  const { data } = (await read(CALL)).body;
  assert.equal(data.text, 'The project is archived. Restore it first. So nothing more was sent. Copy and paste works.');
  // And an answer that arrives then is counted, and still there.
  const again = held();
  sender.plan(again);
  await start();
  await again.asked;
  archive();
  again.give(said(A));
  await settled();
  assert.deepEqual([usageRows().length, usageRows()[1].cost], [2, 138_920]);
  assert.deepEqual([rows().at(-1).status, rows().at(-1).answer], ['done', A]);
});

test('RULE-CFG-29: everything is looked at again when a waiting call begins', async (t) => {
  for (const [change, text] of [
    [({ archive }) => archive(), /^The project is archived/],
    [({ change: run }) => run((one) => one.run('UPDATE run SET is_active = 0')), /^No run is active/],
    [
      ({ change: run }) => run((one) => one.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = 2')),
      /^You cannot let SIA ask a model here any more/,
    ],
  ]) {
    const place = await modelsOf(t);
    await place.start();
    change(place);
    place.open();
    await place.settled();
    const [row] = place.rows();
    assert.deepEqual([row.status, place.sender.sent, place.usageRows().length], ['failed', [], 0]);
    assert.match(JSON.parse(row.models)[0].text, text);
    await place.jobs.close({ seconds: 0 });
  }
});

test('RULE-CFG-19, RULE-CFG-21: key, offer, price and exclusion of now decide, and the revision that chose the models', async (t) => {
  for (const [change, text] of [
    [({ sender }) => sender.keys.clear(), 'Its key is not set on the server.'],
    [({ exclude }) => exclude(OPUS, SONNET), 'It is not allowed in this project.'],
    [({ changeModel }) => changeModel(OPUS, { offered: false }), 'It is not offered in the price list.'],
    [
      ({ configure }) =>
        configure(({ models }) => {
          models[0].offered = false;
        }),
      'It is not offered here.',
    ],
  ]) {
    const place = await modelsOf(t);
    await place.start();
    await change(place);
    place.open();
    await place.settled();
    const [first] = JSON.parse(place.rows()[0].models);
    assert.deepEqual([first.state, first.text], ['not_possible', text]);
    assert.ok(place.sender.sent.every(({ model }) => model !== OPUS));
    await place.jobs.close({ seconds: 0 });
  }
});

test('RULE-CFG-24: a revision that was used for a call never changes: the next save starts a new one', async (t) => {
  const { start, readConfiguration, configure, rows } = await modelsOf(t);
  await start();
  assert.equal((await readConfiguration()).body.data.locked, true);
  const first = rows('model_configuration_revision')[0].content;
  const { data } = await configure(({ models }) => {
    models[0].longest_answer = 1000;
  });
  assert.deepEqual([data.revision, data.locked], ['r0.2', false]);
  assert.equal(rows('model_configuration_revision')[0].content, first);
});

test('BR-CFG-17: when another model would get the prompt than the page named, nothing is sent', async (t) => {
  const { start, exclude, refused, sender, choice } = await modelsOf(t);
  await exclude(OPUS);
  const [status, code, text] = await refused(() => start());
  const wanted = example('error-409-other-receiver');
  assert.deepEqual([status, code, text], [409, wanted.code, wanted.message]);
  assert.deepEqual(sender.sent, []);
  assert.equal((await choice()).body.data.receiver.model, SONNET);
});

test('RULE-CFG-39, RULE-CFG-42: exactly the limit still fits, a millionth more does not, and the next model gets its chance', async (t) => {
  const place = await modelsOf(t);
  const { choice, spend, start, refused, setLimit, asked, open, sender, change } = place;
  const { highest_cost: highest } = (await choice()).body.data;
  await place.exclude(OPUS);
  const { data: sonnet } = (await choice()).body;
  await place.exclude();
  spend(20_000_000 - highest.amount);
  assert.equal((await choice()).body.data.receiver.model, OPUS);
  spend(1);
  const { data, can } = (await choice()).body;
  assert.deepEqual([data.receiver.model, data.then, can.call.ok], [SONNET, [], true]);
  assert.equal(data.highest_cost.amount, sonnet.highest_cost.amount);
  open();
  sender.plan(said(A));
  const call = await asked('vision/A', { model: SONNET });
  assert.deepEqual([call.status, sender.sent[0].model], ['done', SONNET]);
  assert.equal(call.models[0].text, 'It would not fit into the limit of this month.');
  change((transaction) => transaction.run('UPDATE model_call SET is_active = 0'));
  await setLimit(1); // below what was used
  assert.deepEqual((await choice()).body, example('readCallChoice-reached'));
  const [status, code, text] = await refused(() => start());
  assert.deepEqual([status, code, text], [422, 'RULE-CFG-39', example('error-422').message]);
});

test('BR-CFG-15, RULE-CFG-39: five calls at once never lead above the limit', async (t) => {
  const { choice, spend, start, open, sender, settled, giveRole, projectId, rows, readProject } = await modelsOf(t);
  const { highest_cost: highest } = (await choice()).body.data;
  giveRole(elena, 'team_member', projectId('SDC'));
  spend(20_000_000 - 2 * highest.amount - 1000); // room for two of Opus, and for none of Sonnet beside them
  const people = [rajesh, tom, elena];
  for (const by of people) assert.equal((await start('vision/A', { by })).status, 201);
  const writing = people.map(() => held());
  sender.plan(...writing);
  open();
  await until(() => sender.sent.length === 2 && rows()[2].status === 'failed');
  const { spent, held: aside } = (await readProject()).body.data;
  assert.equal(aside.amount, 2 * highest.amount);
  assert.ok(spent.amount + aside.amount <= 20_000_000);
  for (const one of writing) one.give(said(A));
  await settled();
  assert.equal(sender.sent.length, 2);
  assert.equal((await readProject()).body.data.held.amount, 0);
});

test('RULE-CFG-31: at most five models write at once, and the others wait for their turn', async (t) => {
  const { start, open, sender, settled, rows, database } = await modelsOf(t, { limit: 1000 });
  // One person has one call, so the rows of others are made by hand.
  await start();
  const { id: _id, number: _number, ...row } = rows()[0];
  database.housekeeping((transaction) => {
    for (let number = 2; number <= 7; number += 1) {
      const names = Object.keys(row);
      const { lastInsertRowid: id } = transaction.run(
        `INSERT INTO model_call (number, ${names.join()}) VALUES (?, ${names.map(() => '?')})`,
        [number, ...Object.values(row)],
      );
      transaction.run(
        "INSERT INTO job (kind, input, most_attempts, repeatable, next_attempt_at, created_at) VALUES ('model_call', ?, 1, 0, '2026-12-27T10:00:00Z', '2026-12-27T10:00:00Z')",
        [JSON.stringify({ call: Number(id) })],
      );
    }
  });
  const writing = Array.from({ length: 7 }, () => held());
  sender.plan(...writing);
  open();
  await until(() => sender.sent.length === 5);
  assert.equal(rows().filter(({ status }) => status === 'waiting').length, 2);
  for (const one of writing) one.give(said(A));
  await settled();
  assert.equal(sender.sent.length, 7);
});

test('RULE-CFG-31: a person has one call at a time, and reads which one is running', async (t) => {
  const { start, refused, choice, open, sender, settled } = await modelsOf(t, { drafted: ['A'] });
  const writing = held();
  sender.plan(writing);
  await start('vision/A');
  open();
  await writing.asked;
  const running = 'One of your calls is still running, for chunk A of the vision.';
  const [status, code, text] = await refused(() => start('vision/B'));
  assert.deepEqual([status, code, text], [422, 'RULE-CFG-31', running]);
  const { data, can } = (await choice('vision/B')).body;
  assert.deepEqual([data.call, data.other_call], [null, { call: CALL, prompt: 'vision/A', run: 'RUN-001' }]);
  assert.deepEqual([can.call.ok, can.call.why, data.receiver.model], [false, running, OPUS]);
  const own = (await choice('vision/A')).body;
  const wanted = example('readCall-running').data;
  assert.deepEqual(
    [own.data.call.status, own.data.call.models, own.data.call.text],
    ['running', wanted.models, wanted.text],
  );
  assert.equal(own.data.other_call, null);
  assert.equal((await start('vision/A', { by: tom })).status, 201); // a colleague
  writing.give(said(A));
  await settled();
});

test('RULE-CFG-31, RULE-CFG-40, S08-1: a person stops a call: the next can begin at once, and what it can cost stays set aside', async (t) => {
  const { start, discard, read, open, sender, choice, usageRows, amounts, rows, settled } = await modelsOf(t);
  const writing = held();
  sender.plan(writing);
  await start();
  open();
  await writing.asked;
  const { body } = await discard(CALL);
  assert.deepEqual(body, { data: { call: CALL, stopped: true } });
  await settled();
  assert.deepEqual([sender.sent.length, rows()[0].status, rows()[0].answer], [1, 'failed', null]);
  assert.deepEqual([usageRows().length, usageRows()[0].source], [1, 'estimated']);
  assert.ok(amounts().held_broken > 0);
  assert.equal((await read(CALL)).status, 404);
  const { data, can } = (await choice()).body;
  assert.deepEqual([data.call, can.call.ok], [null, true]);
  sender.plan(said(A));
  assert.equal((await start()).body.data.call, NEXT);
  await settled();
});

test('RULE-CFG-31: a call that only waits is stopped for nothing', async (t) => {
  const { start, discard, open, sender, usageRows, jobs, rows } = await modelsOf(t);
  await start();
  assert.deepEqual((await discard(CALL)).body, { data: { call: CALL, stopped: false } });
  open();
  await until(() => !rows().some(({ status }) => status === 'waiting'));
  await jobs.close({ seconds: 5 });
  assert.deepEqual([sender.sent, usageRows()], [[], []]);
});

test('RULE-CFG-34: only the person who asked reads an answer, for 7 days, until it is discarded or another call replaces it', async (t) => {
  const { open, asked, read, discard, later, night, rows, sender, start, settled, wait } = await modelsOf(t);
  open();
  sender.plan(said(A));
  const call = await asked();
  assert.equal(call.kept_until, '2027-01-03T10:00:00Z');
  for (const by of [tom, paul]) assert.notEqual((await read(CALL, { by })).status, 200);
  assert.equal((await read(CALL, { by: tom })).status, 404);
  assert.equal((await discard(CALL, { by: tom })).status, 404);
  assert.equal((await read('CALL-0009')).status, 404);
  await start(); // a new one
  await settled();
  assert.deepEqual([rows()[0].answer, (await read(CALL)).status, (await read(NEXT)).status], [null, 404, 200]);
  night();
  assert.deepEqual(
    rows().map(({ number }) => number),
    [2],
  );
  wait(7 * 24 * 60 - 1);
  assert.equal((await read(NEXT)).status, 200);
  wait(1);
  assert.equal((await read(NEXT)).status, 404); // also before the night
  night();
  assert.deepEqual(rows(), []);
  later(0);
  await start();
  assert.equal(rows()[0].number, 3); // no number comes back
  assert.deepEqual((await discard('CALL-0003')).body.data, { call: 'CALL-0003', stopped: false });
});

test('RULE-CFG-40: what is set aside after a broken connection stays until the end of the month, without any text', async (t) => {
  const { open, asked, sender, discard, night, rows, wait, readProject } = await modelsOf(t);
  open();
  sender.plan(BROKEN, said(A));
  await asked();
  await discard(CALL);
  night();
  const [row] = rows();
  assert.deepEqual([row.answer, row.prompt, row.is_active], [null, null, 0]);
  assert.ok((await readProject()).body.data.held.amount > 600_000);
  wait(6 * 24 * 60); // 2 January
  assert.equal((await readProject()).body.data.held.amount, 0);
  night();
  assert.deepEqual(rows(), []);
});

test('RULE-CFG-37: a call that ends in the next month counts there', async (t) => {
  const { open, start, settled, sender, at, readProject } = await modelsOf(t);
  const local = (...parts) => new Date(...parts).toISOString().slice(0, 19).concat('Z');
  at(local(2027, 0, 31, 23, 58));
  const writing = held();
  sender.plan(writing);
  await start();
  open();
  await writing.asked;
  at(local(2027, 1, 1, 0, 3));
  writing.give(said(A));
  await settled();
  const { month, spent } = (await readProject()).body.data;
  assert.deepEqual([month, spent.text], ['2027-02', '$0.14']);
});

test('RULE-CFG-33: a call that ran while the server ended has failed, is not repeated, and stays set aside. One that waited goes on', async (t) => {
  const { start, database, models, open, settled, sender, rows, read, choice } = await modelsOf(t);
  await start();
  await start('vision/A', { by: tom });
  database.housekeeping((transaction) => {
    const { models: list } = transaction.get('SELECT models FROM model_call WHERE id = 1');
    const writing = JSON.parse(list).map((one, index) => (index === 0 ? { ...one, state: 'writing' } : one));
    transaction.run(
      `UPDATE model_call SET status = 'running', held_running = 681600, sending = '{"index":0}', models = ? WHERE id = 1`,
      [JSON.stringify(writing)],
    );
    // Both jobs had begun when it ended: one without having sent anything.
    transaction.run("UPDATE job SET status = 'running', attempts = 1 WHERE kind = 'model_call'");
  });
  assert.equal((await choice()).body.data.call.status, 'failed'); // also before the next start
  models.endInterrupted();
  sender.plan(said(A));
  open();
  await settled();
  assert.deepEqual([rows()[0].held_running, rows()[0].held_broken, rows()[0].prompt], [0, 681_600, null]);
  const { data } = (await read(CALL)).body;
  assert.equal(
    data.text,
    'SIA was stopped while the model was writing. It was not sent again, because it can have cost something.',
  );
  assert.deepEqual([rows()[1].status, sender.sent.length], ['done', 1]);
});

test('BR-CFG-15: when the result cannot be saved, everything stays set aside, and the log has the tokens', async (t) => {
  const { start, open, sender, database, rows, lines, jobs, readProject, usageRows, discard } = await modelsOf(t);
  await start();
  const writing = held();
  sender.plan(writing);
  open();
  await writing.asked;
  // A disk that is full.
  const real = database.housekeeping;
  database.housekeeping = (work) => {
    if (rows()[0].status === 'running') throw new Error('database or disk is full');
    return real(work);
  };
  t.after(() => {
    database.housekeeping = real;
  });
  writing.give(said(A));
  await until(() => lines.some((line) => line.includes('model_call_not_saved')));
  database.housekeeping = real;
  const line = JSON.parse(lines.find((one) => one.includes('model_call_not_saved')));
  assert.deepEqual([line.level, line.tokens.output], ['error', 6250]);
  assert.doesNotMatch(JSON.stringify(lines), /StaffDesk/); // S06-4
  assert.ok((await readProject()).body.data.held.amount > 600_000);
  assert.equal(usageRows().length, 0);
  assert.equal((await discard(CALL)).status, 200); // so the person can go on
  assert.ok((await readProject()).body.data.held.amount > 600_000);
  await jobs.close({ seconds: 1 });
});

test('RULE-CFG-29, S05-3: who only reads, and who is not in the project, asks no model', async (t) => {
  const { start, choice, refused, read, create, approve, person, go } = await modelsOf(t);
  assert.equal((await refused(() => start('vision/A', { by: paul })))[0], 403);
  assert.equal((await refused(() => start('vision/A', { by: elena })))[0], 404);
  const { data, can } = (await choice('vision/A', { by: paul })).body;
  assert.deepEqual([data.receiver, data.highest_cost, can.call.ok], [null, null, false]);
  assert.equal((await choice('vision/A', { by: elena })).status, 404);
  assert.equal((await choice('other/A')).status, 404);
  assert.equal((await choice('vision/Z')).status, 404);
  assert.equal((await refused(() => start('vision/A', { run: 'RUN-009' })))[0], 404);
  assert.equal((await refused(() => start('vision/A', { trial: 1 })))[0], 422);
  // A call of one project cannot be read with the address of another one.
  create({ code: 'OTHER', title: 'Other' }, person(1, 'Platform admin'));
  approve('OTHER');
  await start();
  assert.equal((await read(CALL, { code: 'OTHER', by: 1 })).status, 404);
  assert.equal((await go('GET', '/projects/SDC/calls/CALL-0001', { by: rajesh })).status, 200);
});

test('RULE-CFG-29: the prompt has to be possible, and the refusal says what comes first', async (t) => {
  const { start, refused, choice } = await modelsOf(t);
  const [status, code, text] = await refused(() => start('vision/C'));
  assert.deepEqual([status, code, text], [422, 'RULE-VIS-13', 'Chunk B has no text yet. Draft it first.']);
  assert.equal((await choice('vision/C')).body.can.call.why, text);
});

test('RULE-CFG-22, RULE-CFG-23: without a key, a rule or an allowed model the page says why, and suggests one all the same', async (t) => {
  const { choice, sender, exclude, configure, refused, start } = await modelsOf(t);
  const found = async () => {
    const { data, can } = (await choice()).body;
    return [data.suggested, data.receiver, can.call.why];
  };
  sender.keys.clear();
  assert.deepEqual(await found(), ['Claude Opus 5.6', null, 'No key is set on the server. Tell a platform admin.']);
  assert.equal((await refused(() => start()))[1], 'RULE-CFG-22');
  sender.keys.add('SIA_KEY_ANTHROPIC');
  await exclude(OPUS, SONNET);
  assert.deepEqual(await found(), [null, null, 'No model that this project allows can take this prompt.']);
  await exclude();
  await configure(({ rules }) => rules.pop());
  assert.deepEqual(await found(), [null, null, 'No rule says which model gets this prompt.']);
});

test('RULE-CFG-43: a person of a customer who may write calls a model, and reads no amount', async (t) => {
  const { giveRole, projectId, choice, open, asked, sender } = await modelsOf(t);
  giveRole(elena, 'sponsor', projectId('SDC'));
  assert.deepEqual((await choice('vision/A', { by: elena })).body, example('readCallChoice-customer'));
  open();
  sender.plan(said(A));
  const call = await asked('vision/A', { by: elena });
  assert.equal(call.answer, A);
  assert.doesNotMatch(JSON.stringify(call.models) + call.text, /\$|cost|token/);
});

test('S03-5, BR-ACT-01: the same form sends once, with one entry that names person, run and chunk', async (t) => {
  const { start, rows, callEntries } = await modelsOf(t);
  const first = await start('vision/A', { key: 'the-same-form-of-a-call' });
  const again = await start('vision/A', { key: 'the-same-form-of-a-call' });
  assert.deepEqual([again.body, rows().length], [first.body, 1]);
  const entries = callEntries().filter(({ action }) => action === 'model_ask');
  assert.equal(entries.length, 1);
  const [{ text, area, run_number: run, user_name: name, ram_type: ram }] = entries;
  assert.deepEqual(
    [text, area, run, name, ram],
    ['asked a model for chunk A of the vision', 'stage_0', 1, 'Rajesh V', null],
  );
});

test('RULE-CFG-40, RULE-RUN-19: a run is not deleted while a model writes for it. Afterwards only what is set aside stays', async (t) => {
  const { database, models, runs, open, start, settled, sender, rows, readProject, started } = await modelsOf(t);
  const writing = held();
  sender.plan(BROKEN, writing);
  open();
  await start();
  await writing.asked;
  await started('Attempt 2', 'RUN-001');
  const deleted = async () =>
    runs.deleteRun({ id: rajesh, name: 'Rajesh V' }, 'SDC', 'RUN-001', {
      version: database.get('SELECT version FROM run WHERE number = 1').version,
    });
  await assert.rejects(deleted, /A model is still writing for this run\./);
  writing.give(said(A));
  await settled();
  const before = (await readProject()).body.data.held.amount;
  assert.ok(before > 0);
  await deleted();
  const [row] = rows();
  assert.deepEqual([row.run_id, row.answer, row.prompt, row.made_from, row.models], [null, null, null, '{}', '[]']);
  assert.equal((await readProject()).body.data.held.amount, before);
  assert.deepEqual(models.lostRows(), []);
});

test('BR-CFG-15, RULE-CFG-37 to 40: whatever happens to many calls at once, neither SIA nor the worst possible bill is ever above the limit', async (t) => {
  const LIMIT = 10;
  const place = await modelsOf(t, { limit: LIMIT });
  const { open, sender, start, discard, settled, giveRole, projectId, readProject, rows, choice } = place;
  giveRole(elena, 'team_member', projectId('SDC'));
  // The same each time (S09-7).
  let seed = 7;
  const random = (many) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % many;
  };
  const PRICES = { [OPUS]: [4, 20], [SONNET]: [2, 10] };
  let bill = 0; // what the provider charges
  const waiting = [];
  sender.plan(({ model, prompt, longest_answer: longest, signal }) => {
    const [input, output] = PRICES[model];
    const most = (Buffer.byteLength(prompt) + 1000) * input + longest * output;
    const { promise, resolve } = Promise.withResolvers();
    let isOver = false;
    const end = (result, cost) => {
      if (isOver) return; // it was stopped before its turn, and is charged once
      isOver = true;
      bill += cost;
      resolve(result);
    };
    const broken = (why) => end(failed('broken', { why, text: 'x'.repeat(random(5000)) }), most);
    signal.addEventListener('abort', () => broken('stopped'));
    waiting.push(() => {
      const kind = random(6);
      if (kind === 0) return end(failed('no_answer', { status: 529 }), 0);
      if (kind <= 2) return broken('connection');
      const tokens = { ...USED, output: 1 + random(longest) };
      return end(said(A, { tokens }), tokens.input * input + tokens.output * output);
    });
    return promise;
  });
  open();
  const people = [rajesh, tom, elena, meera];
  const look = async () => {
    const { spent, held: aside } = (await readProject({ by: meera })).body.data;
    assert.ok(spent.amount + aside.amount <= LIMIT * DOLLAR, `${spent.amount} and ${aside.amount}`);
    assert.ok(bill <= LIMIT * DOLLAR, `the bill is ${bill}`);
  };
  for (let step = 0; step < 130; step += 1) {
    const by = people[random(people.length)];
    const what = random(10);
    if (what < 5) {
      const { data } = (await choice('vision/A', { by })).body;
      if (data.receiver) await start('vision/A', { by, model: data.receiver.model });
    } else if (what < 9) waiting.shift()?.();
    else {
      const own = rows().findLast((one) => one.created_by === by && one.is_active === 1);
      if (own) await discard(`CALL-${String(own.number).padStart(4, '0')}`, { by });
    }
    await look();
  }
  while (rows().some(({ status }) => ['waiting', 'running'].includes(status))) {
    waiting.shift()?.();
    await new Promise((done) => setImmediate(done));
  }
  await settled();
  await look();
  assert.ok(rows().length > 10 && bill > (LIMIT * DOLLAR) / 2, `${rows().length} calls, ${bill}`); // so it was close
});

/** The database refuses what "is" says about the first call, as when the disk is full. Gives a function that ends it. */
const fullDisk = (t, { database, rows }, is) => {
  const real = database.housekeeping;
  const end = () => {
    database.housekeeping = real;
  };
  t.after(end);
  // Only what changes a call fails: the jobs themselves go on.
  database.housekeeping = (work) =>
    real((transaction) =>
      work({
        ...transaction,
        run(sql, ...given) {
          if (/UPDATE model_call/.test(sql) && is(rows()[0])) throw new Error('database or disk is full');
          return transaction.run(sql, ...given);
        },
      }),
    );
  return end;
};

test('RULE-CFG-29: the role for calls and the one for writing are both needed when a waiting call begins, and the same run', async (t) => {
  const off = (feature) => (transaction) =>
    transaction.run(
      'UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = ?)',
      [feature],
    );
  for (const [change, text] of [
    [(place) => place.change(off('model.call')), /^You cannot let SIA ask a model here any more/],
    [(place) => place.change(off('vision.save')), /^You cannot let SIA ask a model here any more/],
    [(place) => place.started('Attempt 2', 'RUN-001'), /^The run is not active any more/],
  ]) {
    const place = await modelsOf(t);
    await place.start();
    await change(place);
    place.open();
    await place.settled();
    assert.deepEqual([place.rows()[0].status, place.sender.sent], ['failed', []]);
    assert.match(JSON.parse(place.rows()[0].models)[0].text, text);
    await place.jobs.close({ seconds: 0 });
  }
});

test('BR-CFG-15, RULE-CFG-40: a second job for a call whose result was not saved asks nobody, and what is set aside stays', async (t) => {
  const place = await modelsOf(t);
  const { start, open, sender, database, rows, lines, jobs, amounts, choice, usageRows } = place;
  await start();
  const writing = held();
  sender.plan(writing, said(A));
  open();
  await writing.asked;
  const { held_running: aside } = amounts();
  const end = fullDisk(t, place, ({ status }) => status === 'running');
  writing.give(said(A));
  await until(() => lines.some((line) => line.includes('model_call_not_saved')));
  end();
  // Its person can ask again, although the row still says "running".
  assert.equal((await choice()).body.can.call.ok, true);
  assert.equal((await choice()).body.data.call.status, 'failed');
  database.housekeeping((transaction) => jobs.start(transaction, 'model_call', { call: 1 }));
  await until(() => rows()[0].status === 'failed');
  assert.deepEqual(amounts(), { held_running: 0, held_broken: aside });
  assert.deepEqual([sender.sent.length, usageRows().length], [1, 0]);
});

test('RULE-CFG-31: a call that could not begin has failed, costs nothing, and does not stop its person for ever', async (t) => {
  const place = await modelsOf(t);
  const { start, open, sender, rows, lines, amounts, settled, choice } = place;
  await start();
  const end = fullDisk(t, place, ({ status }) => status === 'waiting');
  open();
  await until(() => lines.some((line) => line.includes('model_call_not_begun')));
  end();
  await settled();
  assert.deepEqual([rows()[0].status, sender.sent, amounts()], ['failed', [], { held_running: 0, held_broken: 0 }]);
  assert.equal((await choice()).body.can.call.ok, true);
});

test('RULE-CFG-40, RULE-RUN-19: a call whose result was not saved does not keep its run for ever, and stays set aside', async (t) => {
  const place = await modelsOf(t);
  const { start, open, sender, database, rows, lines, runs, started, amounts } = place;
  await start();
  const writing = held();
  sender.plan(writing);
  open();
  await writing.asked;
  const { held_running: aside } = amounts();
  const end = fullDisk(t, place, ({ status }) => status === 'running');
  writing.give(said(A));
  await until(() => lines.some((line) => line.includes('model_call_not_saved')));
  end();
  await started('Attempt 2', 'RUN-001');
  const { version } = database.get('SELECT version FROM run WHERE number = 1');
  await runs.deleteRun({ id: rajesh, name: 'Rajesh V' }, 'SDC', 'RUN-001', { version });
  assert.deepEqual(
    [rows()[0].run_id, rows()[0].prompt, amounts()],
    [null, null, { held_running: 0, held_broken: aside }],
  );
});

test('RULE-CFG-34: an answer goes after 7 days, also when something is still set aside for its call', async (t) => {
  const { open, asked, sender, wait, night, rows, at } = await modelsOf(t);
  at('2027-01-05T10:00:00Z');
  open();
  sender.plan(BROKEN, said(A));
  await asked();
  wait(7 * 24 * 60);
  night();
  const [row] = rows();
  assert.deepEqual([row.answer, row.is_active], [null, 0]);
  assert.ok(row.held_broken > 0);
});

test('S08-4: when the server stops, the job writes nothing more, and the next start says what happened', async (t) => {
  const { start, open, sender, jobs, rows, models, amounts } = await modelsOf(t);
  await start();
  const writing = held();
  sender.plan(writing);
  open();
  await writing.asked;
  const { held_running: aside } = amounts();
  await jobs.close({ seconds: 0 });
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual([rows()[0].status, amounts().held_running], ['running', aside]);
  models.endInterrupted();
  assert.deepEqual([rows()[0].status, amounts()], ['failed', { held_running: 0, held_broken: aside }]);
});
