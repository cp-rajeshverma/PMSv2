// Usage as the pages get it: entries, sums, filters, pages, all projects, and the line about a run.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf, example, meera, rajesh, usageOf } from './place.mjs';

const ESTIMATED = { source: 'estimated' };

test('BR-USE-06, S03-10: the day of the BRD gives exactly the example of the contract', async (t) => {
  const { list, work, deleteSecond } = await dayOf(t);
  await deleteSecond();
  work();
  const wanted = example('listUsage-run');
  const { status, body } = await list({ run: 'RUN-003', ...ESTIMATED }, { code: 'SIARAM', by: meera });
  assert.equal(status, 200);
  // The entries of the token log are missing here. They are in token-log.test.mjs.
  assert.deepEqual(body, { ...wanted, runs: wanted.runs.slice(0, 3), all: 5 });
});

test('RULE-USE-18, BR-USE-12: the two sessions of the day, with their entries', async (t) => {
  const { work, rows } = await dayOf(t);
  work();
  const day = rows().filter(({ run_number: run }) => run === 3);
  const [first, chunkA, chunkB] = day.map(({ session }) => session);
  assert.equal(first, chunkA);
  assert.notEqual(first, chunkB);
  const tokens = (list) => list.reduce((sum, { input, output }) => sum + input + output, 0);
  assert.equal(tokens(day.slice(0, 2)), 4034);
});

test('BR-USE-06: each filter keeps what fits and removes the rest, and the sums follow', async (t) => {
  const { count, list, started, add, projectId } = await usageOf(t);
  await started('Attempt 2', 'RUN-001');
  count({ run: 'RUN-001', stage: 0 });
  count({ run: 'RUN-002', stage: 1, answer: 5400 });
  count({ run: 'RUN-002', stage: 0, model: null });
  const measured = {
    ...{
      org_id: 2,
      project_id: projectId('SDC'),
      stage: 5,
      activity_type: 'Coding',
      activity_subtype: 'x',
      activity_text: 'x',
    },
    ...{ started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T10:00:00Z', source: 'measured', requests: 2 },
    ...{ input: 1, cache_write: 2, cache_read: 3, output: 4, cost: 10_000, session: 's', mark: 'm' },
  };
  add('usage', measured);
  const ask = async (query) => {
    const { data, sum, filters, runs, stages, all } = (await list(query)).body;
    assert.equal(sum.entries, data.length);
    assert.equal(
      sum.tokens,
      data.reduce((total, one) => total + one.total, 0),
    );
    assert.deepEqual([runs.length, stages.map(({ stage }) => stage), all], [3, [0, 1, 5], 4]); // never filtered
    return [data.map(({ run, stage }) => `${run?.run ?? '-'} ${stage}`), Object.values(filters)];
  };
  const everything = ['RUN-002 0', 'RUN-002 1', 'RUN-001 0', '- 5'];
  assert.deepEqual(await ask(), [everything, [null, null, null]]);
  assert.deepEqual(await ask({ run: 'RUN-002' }), [
    ['RUN-002 0', 'RUN-002 1'],
    ['RUN-002', null, null],
  ]);
  assert.deepEqual(await ask({ run: 'none' }), [['- 5'], ['none', null, null]]);
  assert.deepEqual(await ask({ stage: 0 }), [
    ['RUN-002 0', 'RUN-001 0'],
    [null, 0, null],
  ]);
  assert.deepEqual(await ask({ source: 'measured' }), [['- 5'], [null, null, 'measured']]);
  assert.deepEqual(await ask({ run: 'RUN-002', stage: 1, source: 'estimated' }), [
    ['RUN-002 1'],
    ['RUN-002', 1, 'estimated'],
  ]);
  assert.deepEqual(await ask({ run: 'RUN-001', stage: 5 }), [[], ['RUN-001', 5, null]]); // nothing matches
  // A run or a stage without entries is ignored, for example from an old address.
  assert.deepEqual(await ask({ run: 'RUN-009', stage: 7 }), [everything, [null, null, null]]);
  for (const wrong of [{ run: 'x' }, { stage: 9 }, { source: 'x' }, { page: 0 }, { by: 'rajesh-v' }])
    assert.equal((await list(wrong)).status, 400, JSON.stringify(wrong));
});

test('BR-USE-06: 50 entries on a page, the newest first, and a number after the last page gives the last one', async (t) => {
  const { count, list } = await usageOf(t);
  for (let number = 1; number <= 101; number += 1) count({ answer: number });
  const page = async (query) => {
    const { data, ...body } = (await list(query)).body;
    return [data.length, data[0].estimate.answer_characters, body.page, body.pages, body.sum.entries, body.all];
  };
  assert.deepEqual(await page(), [50, 101, 1, 3, 101, 101]);
  assert.deepEqual(await page({ page: 2 }), [50, 51, 2, 3, 101, 101]);
  assert.deepEqual(await page({ page: 3 }), [1, 1, 3, 3, 101, 101]);
  assert.deepEqual(await page({ page: 999_999 }), [1, 1, 3, 3, 101, 101]);
});

test('S03-10: a project without usage gives exactly the example', async (t) => {
  const { list } = await usageOf(t);
  assert.deepEqual((await list({ run: 'none', stage: 3, page: 4 }, { by: meera })).body, example('listUsage-empty'));
});

test('RULE-USE-20: each entry says who caused it, and nothing adds up what one person used', async (t) => {
  const { count, list } = await usageOf(t);
  count({ by: 5 });
  const { data, ...rest } = (await list()).body;
  assert.equal(data[0].by, 'Tom Berg');
  assert.ok(!JSON.stringify(rest).includes('Tom'));
});

test('BR-USE-10, S03-10: a platform admin sees every project with its customer, and they add up to the whole', async (t) => {
  const { listAll, count, create, approve, person, send, cookies, step: _step } = await usageOf(t);
  assert.deepEqual((await listAll()).body, {
    data: [],
    sum: { entries: 0, tokens: 0, tokens_estimated: 0, cost: null, cost_estimated: null, without_price: 0 },
  });
  const admin = person(meera, 'Platform admin');
  for (const [code, title, customer] of [
    ['AAA', 'Zebra', ''],
    ['SIARAM', 'AI SDLC Pipe Platform', 'SOFTSMITH'],
    ['ABC', 'Another one', 'AISMITH'],
    ['NONE', 'Without usage', 'AISMITH'],
  ]) {
    create({ code, title, customer }, admin);
    approve(code);
    const path = `/projects/${code}/runs`;
    const body = { purpose: 'One', replaces: null };
    await send('POST', path, { cookie: cookies[meera], key: `key-of-the-run-of-${code}`, body });
  }
  count({ model: null });
  for (const code of ['AAA', 'SIARAM', 'ABC']) count({ code });
  const { data, sum } = (await listAll()).body;
  assert.deepEqual(
    data.map(({ customer, title, project, sum: { entries } }) => [customer, title, project, entries]),
    [
      ['AISMITH', 'Another one', 'ABC', 1],
      ['AISMITH', 'Software Development Center', 'SDC', 1],
      ['SOFTSMITH', 'AI SDLC Pipe Platform', 'SIARAM', 1],
      [null, 'Zebra', 'AAA', 1],
    ],
  );
  assert.deepEqual(data[1].sum, example('listProjectUsage').data[0].sum);
  const total = (part) => data.reduce((all, one) => all + (part(one.sum) ?? 0), 0);
  assert.deepEqual(
    [sum.entries, sum.tokens, sum.cost.amount, sum.without_price],
    [total((one) => one.entries), total((one) => one.tokens), total((one) => one.cost?.amount), 1],
  );
});

test('BR-USE-08, RULE-RUN-19, RULE-USE-05: the usage of a deleted run stays, marked as deleted, and counts', async (t) => {
  const { list, deleteSecond, rows } = await dayOf(t);
  const at = { code: 'SIARAM' };
  const before = (await list({}, at)).body;
  const kept = rows();
  await deleteSecond();
  const after = (await list({}, at)).body;
  assert.deepEqual([after.sum, after.all, rows()], [before.sum, before.all, kept]);
  assert.deepEqual(
    after.runs.map(({ run }) => run),
    [
      { run: 'RUN-002', status: 'deleted' },
      { run: 'RUN-001', status: 'inactive' },
    ],
  );
  assert.deepEqual(
    (await list({ run: 'RUN-002' }, at)).body.data.map(({ run }) => run.status),
    ['deleted'],
  );
});

test('BR-USE-07, RULE-RUN-21, RULE-USE-16: the page of a run and the comparison have the sum of its entries', async (t) => {
  const { work, get, compare, list } = await dayOf(t);
  work();
  const at = { by: rajesh, code: 'SIARAM' };
  const line = '7,303 tokens, $0.06, estimated. 1 entry has no price';
  assert.deepEqual((await get('/RUN-003', at)).body.data.facts, [{ name: 'Usage', value: line }]);
  const { left, right } = (await compare('RUN-003/RUN-001', at)).body.data;
  assert.deepEqual(
    [left.facts, right.facts],
    [[{ name: 'Usage', value: '2,269 tokens, $0.03, estimated' }], [{ name: 'Usage', value: line }]],
  );
  const { sum } = (await list({ run: 'RUN-003' }, at)).body;
  assert.deepEqual([sum.tokens, sum.cost.text], [7303, '$0.06']);
});

test('RULE-USE-22, RULE-RUN-15: new usage alone does not make a run publishable', async (t) => {
  const { count, runRows } = await usageOf(t, { drafted: ['A'] });
  const before = runRows('run');
  count();
  assert.deepEqual(runRows('run'), before);
});

test('BR-PRJ-11: the usage of an archived project can still be read', async (t) => {
  const { count, list, listAll, archive } = await usageOf(t);
  count();
  archive();
  assert.equal((await list()).body.all, 1);
  assert.deepEqual(
    (await listAll()).body.data.map(({ archived }) => archived),
    [true],
  );
});
