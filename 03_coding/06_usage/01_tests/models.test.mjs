// The price list: the first one, new models, changed prices, conflicts and repeats.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example, formOf, HAIKU, meera, NEW_MODEL, OPUS, rajesh, usageOf } from './place.mjs';

const SONNET = 'claude-sonnet-5-6';
const CHEAPER = { input: '1.5', output: '7.5', cache_read: '0.075', cache_write_5m: '1.875', cache_write_1h: '3' };
const withTimes = (value, times) =>
  JSON.parse(JSON.stringify(value, (name, one) => (name === 'since' ? (times[one] ?? one) : one)));
/** The examples were made on other days. */
const TIMES = { '2026-11-30T09:00:00Z': '2026-12-27T10:00:00Z', '2026-12-29T10:00:00Z': '2026-12-27T10:30:00Z' };

test('BR-USE-04, S03-10: the price list, a new model and a new price are exactly the examples of the contract', async (t) => {
  const { listModels, putModel, addModel, modelOf, wait } = await usageOf(t);
  assert.deepEqual((await listModels({ by: rajesh })).body, withTimes(example('listModels'), TIMES));
  wait(30);
  const body = formOf(await modelOf(SONNET), { price: { rates: CHEAPER, long_prompt: null } });
  assert.deepEqual(await putModel(SONNET, body), { status: 200, body: withTimes(example('updateModel'), TIMES) });
  assert.deepEqual(await addModel(NEW_MODEL), { status: 201, body: withTimes(example('addModel'), TIMES) });
});

test('BR-USE-04, RULE-ACT-05: a new installation gets the first price list once, with one entry of SIA itself', async (t) => {
  const { usage, rows, modelEntries, changeModel } = await usageOf(t);
  assert.deepEqual(
    modelEntries().map((one) => [one.action, one.area, one.user_name, one.text, one.reason]),
    [
      [
        'model_load',
        'platform',
        'SIA',
        'loaded 4 models with their prices',
        'The first price list, which came with SIA',
      ],
    ],
  );
  assert.deepEqual(
    rows('model_price').map(({ org_id: org, created_by: by, number }) => [org, by, number]),
    Array(5).fill([1, null, 1]),
  );
  await changeModel(OPUS, { offered: false, price: { rates: CHEAPER, long_prompt: null } });
  const before = rows('model_price');
  usage.loadFirst(); // the next start changes no price
  assert.deepEqual([rows('model_price'), modelEntries().length], [before, 2]);
});

test('RULE-USE-15, BR-USE-05: a new price counts from the moment it is saved, and what was counted keeps its cost', async (t) => {
  const { count, list, changeModel, wait, rows } = await usageOf(t);
  count();
  const before = (await list()).body;
  wait(5);
  const { price, earlier, version } = await changeModel(OPUS, { price: { rates: CHEAPER, long_prompt: null } });
  assert.deepEqual(
    [price.number, price.since, price.by, price.rates],
    [2, '2026-12-27T10:05:00Z', 'Meera Shah', CHEAPER],
  );
  assert.deepEqual([version, earlier.length, earlier[0].rates.input, earlier[0].by], [2, 1, '4', null]);
  assert.deepEqual((await list()).body, before);
  count();
  assert.deepEqual(
    rows().map(({ cost }) => cost),
    [25_076, Math.round(1269 * 1.5 + 1000 * 7.5)],
  );
  const { data } = (await list()).body;
  assert.deepEqual(
    data.map(({ rates }) => rates),
    [
      { input: '1.5', output: '7.5' },
      { input: '4', output: '20' },
    ],
  );
});

test('RULE-USE-14: a price for long prompts is a second row of the same price, and can come and go', async (t) => {
  const { changeModel, modelOf, rows, count } = await usageOf(t);
  const long = { over: 1268, rates: { ...CHEAPER, input: '9' } };
  const { price } = await changeModel(OPUS, { price: { rates: CHEAPER, long_prompt: long } });
  assert.deepEqual(price.long_prompt, long);
  count();
  assert.equal(rows()[0].cost, Math.round(1269 * 9 + 1000 * 7.5));
  const { model_price: ofPrice } = { model_price: rows('model_price').find(({ id }) => id === rows()[0].price_id) };
  assert.deepEqual([ofPrice.number, ofPrice.prompt_over], [2, 1268]);
  await changeModel(OPUS, { price: { rates: CHEAPER, long_prompt: { ...long, over: 1269 } } });
  count();
  assert.equal(rows()[1].cost, Math.round(1269 * 1.5 + 1000 * 7.5));
  await changeModel(OPUS, { price: { rates: CHEAPER, long_prompt: null } });
  const now = await modelOf(OPUS);
  assert.deepEqual(
    [now.price.number, now.price.long_prompt, now.earlier.map(({ number }) => number)],
    [4, null, [3, 2, 1]],
  );
});

test('BR-USE-04: only what differs is changed, with an entry that has no amounts', async (t) => {
  const { changeModel, modelEntries, rows, putModel, modelOf, everything } = await usageOf(t);
  const { price, version } = await changeModel(HAIKU, { characters_per_token: '3.1', offered: false });
  assert.deepEqual([price.number, version, rows('model_price').length], [1, 2, 5]);
  await changeModel(HAIKU, { price: { rates: CHEAPER, long_prompt: null }, offered: true });
  const changes = modelEntries().slice(1);
  assert.deepEqual(
    changes.map((one) => [
      one.action,
      one.area,
      one.user_name,
      one.role,
      one.text,
      JSON.parse(one.changed),
      one.ram_type,
    ]),
    [
      [
        ['Offered', 'Yes', 'No'],
        ['Characters for one token', '2.7', '3.1'],
      ],
      [
        ['Price', '1', '2'],
        ['Offered', 'No', 'Yes'],
      ],
    ].map((changed) => [
      ...[
        'model_update',
        'platform',
        'Meera Shah',
        'Platform admin',
        'changed the model Claude Haiku 5.5',
        changed,
        null,
      ],
    ]),
  );
  // The same once more changes nothing. "1.50" is the same price as "1.5".
  const before = everything();
  const same = { rates: { ...CHEAPER, input: '1.50', output: '7.500000' }, long_prompt: null };
  assert.equal((await putModel(HAIKU, formOf(await modelOf(HAIKU), { price: same }))).status, 200);
  assert.deepEqual(everything(), before);
});

test('S03-6, AD-9: who saves over the change of somebody else is told who it was, and nothing is saved', async (t) => {
  const { modelOf, changeModel, putModel, refused, giveRole, wait, listModels } = await usageOf(t);
  giveRole(rajesh, 'platform_admin');
  const seen = await modelOf(OPUS);
  wait(5);
  await changeModel(OPUS, { offered: false });
  const body = formOf(seen, { characters_per_token: '3' });
  const text = 'Meera Shah changed this model in the meantime, so nothing was saved.';
  assert.deepEqual(await refused(() => putModel(OPUS, body, { by: rajesh })), [409, 'changed', text, undefined]);
  const { body: error } = await putModel(OPUS, body, { by: rajesh });
  assert.deepEqual(error.changed, { at: '2026-12-27T10:05:00Z', by: 'Meera Shah' });
  assert.match((await putModel(OPUS, body)).body.message, /^You changed this model/);
  // Somebody else with the same values is no repeat.
  assert.equal((await refused(() => putModel(OPUS, formOf(seen, { offered: false }), { by: rajesh })))[0], 409);
  assert.equal((await listModels()).status, 200);
});

test('S03-4: a repeat after a lost answer gets the saved state, and nothing is saved twice', async (t) => {
  const { modelOf, putModel, everything } = await usageOf(t);
  const body = formOf(await modelOf(OPUS), { price: { rates: CHEAPER, long_prompt: null } });
  const first = await putModel(OPUS, body);
  const before = everything();
  assert.deepEqual(await putModel(OPUS, body), first);
  assert.deepEqual(everything(), before);
});

test('S03-5: a new model with the same request key is added once, and another one with it is refused', async (t) => {
  const { addModel, refused, rows, everything } = await usageOf(t);
  const key = 'key-of-one-new-model';
  const first = await addModel(NEW_MODEL, { key });
  assert.equal(first.status, 201);
  const before = everything();
  assert.deepEqual(await addModel(NEW_MODEL, { key }), first);
  assert.deepEqual(everything(), before);
  const other = await refused(() => addModel({ ...NEW_MODEL, model: 'model-b' }, { key }));
  assert.deepEqual(other.slice(0, 2), [422, 'request_key_used']);
  assert.equal(rows('language_model').length, 5);
});

test('RULE-USE-11: the name of a model is there once, never changes, and a model is never deleted', async (t) => {
  const { addModel, refused, modelEntries, server, cookies, changeModel, rows, putModel, modelOf } = await usageOf(t);
  const wanted = example('error-422');
  await changeModel(OPUS, { offered: false }); // also one that is not offered any more
  assert.deepEqual(await refused(() => addModel({ ...NEW_MODEL, model: OPUS })), [
    ...[422, wanted.code, wanted.message, wanted.fields],
  ]);
  await addModel({ ...NEW_MODEL, name: '  Model   A ', model_version: ' 2 ' });
  const { name, model_version: version, org_id: org, created_by: by } = rows('language_model').at(-1);
  assert.deepEqual([name, version, org, by], ['Model A', '2', 1, meera]);
  const { text, changed, action } = modelEntries().at(-1);
  assert.deepEqual(
    [action, text, JSON.parse(changed)],
    [
      ...['model_add', 'added the model Model A 2'],
      [
        ['Price', '', '1'],
        ['Characters for one token', '', '4'],
      ],
    ],
  );
  const body = { ...formOf(await modelOf(OPUS)), name: 'Another' };
  assert.equal((await refused(() => putModel(OPUS, body)))[0], 400);
  const headers = { origin: 'https://sia.example.com', cookie: cookies[meera] };
  const { statusCode } = await server.inject({ method: 'DELETE', url: `/api/v1/usage/models/${OPUS}`, headers });
  assert.equal(statusCode, 404);
  assert.equal((await refused(() => putModel('model-z', formOf({ ...body, version: 1 }))))[0], 404);
});

test('S03-2, RULE-USE-09, RULE-USE-14: what is wrong is refused at its field, and nothing is saved', async (t) => {
  const { addModel, refused, putModel, modelOf } = await usageOf(t);
  const { price } = NEW_MODEL;
  const rate = (more) => ({ price: { ...price, rates: { ...price.rates, ...more } } });
  const long = (over, more) => ({ price: { ...price, long_prompt: { over, rates: { ...price.rates, ...more } } } });
  for (const [more, field] of [
    [rate({ input: '' }), 'price.rates.input'],
    [rate({ input: 4 }), 'price.rates.input'],
    [rate({ output: null }), 'price.rates.output'],
    [rate({ output: '0.0000001' }), 'price.rates.output'],
    [rate({ input: '-1' }), 'price.rates.input'],
    [rate({ input: '1,5' }), 'price.rates.input'],
    [rate({ cache_read: 'x' }), 'price.rates.cache_read'],
    [long(100, { input: '' }), 'price.long_prompt.rates.input'], // a limit without its two needed prices
    [long(100, { output: null }), 'price.long_prompt.rates.output'],
    [long(0), 'price.long_prompt.over'],
    [long(1.5), 'price.long_prompt.over'],
    [{ characters_per_token: '0.9' }, 'characters_per_token'],
    [{ characters_per_token: '20.1' }, 'characters_per_token'],
    [{ characters_per_token: '2.75' }, 'characters_per_token'],
    [{ model: 'Model A' }, 'model'],
    [{ provider: ' ' }, 'provider'],
    [{ name: 'Two\nlines' }, 'name'],
    [{ name: 'x'.repeat(41) }, 'name'],
    [{ model_version: '\u200b' }, 'model_version'],
    [{ cost: 1 }, 'cost'],
  ]) {
    const [status, code, , fields] = await refused(() => addModel({ ...NEW_MODEL, ...more }));
    assert.deepEqual([status, code], [400, 'wrong_input'], JSON.stringify(more));
    assert.ok(field in fields, `${field}: ${JSON.stringify(fields)}`);
  }
  const { code, fields } = example('error-400');
  const [, ofExample, , found] = await refused(() => addModel({ ...NEW_MODEL, ...rate({ input: 'x' }) }));
  assert.deepEqual([ofExample, found], [code, fields]);
  assert.equal((await addModel({ ...NEW_MODEL, characters_per_token: '20.0' })).status, 201);
  assert.equal((await refused(async () => putModel(OPUS, { ...formOf(await modelOf(OPUS)), offered: 'no' })))[0], 400);
});

test('RULE-ACC-10, RULE-USE-19: a role that was taken away while the request was on its way counts at once', async (t) => {
  const { usage, change, person, database, everything, modelOf } = await usageOf(t);
  const body = formOf(await modelOf(OPUS), { offered: false });
  const by = person(meera, 'Platform admin');
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [meera]));
  const before = everything();
  for (const work of [() => usage.updateModel(by, OPUS, body), () => usage.addModel(by, NEW_MODEL, database.change)])
    assert.throws(work, { status: 403, code: 'not_allowed' });
  assert.deepEqual(everything(), before);
});
