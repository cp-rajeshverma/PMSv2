// What a project may spend, and which models it allows. Every figure is one of the BRD, "Examples".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import firstModels from '../../06_usage/02_code/sia/server/first-models.json' with { type: 'json' };
import { highestCost, monthOf } from '../02_code/sia/server/limits.mjs';
import { DOLLAR, elena, example, HAIKU, meera, modelsOf, OPUS, paul, rajesh, SONNET, tom } from './models-place.mjs';

const millionths = (text) => Math.round(Number(text) * DOLLAR);
/** The rows of a price as the price list gives them, from the first prices of SIA. */
const priceOf = (code) => {
  const { price } = firstModels.find(({ model }) => model === code);
  const row = (over, { input, output }) => ({
    prompt_over: over,
    input: millionths(input),
    output: millionths(output),
  });
  return {
    prices: [row(0, price.rates), ...(price.long_prompt ? [row(price.long_prompt.over, price.long_prompt.rates)] : [])],
  };
};

test('RULE-CFG-38: the highest cost of every example, to a millionth of a dollar', () => {
  for (const [model, bytes, longest_answer, wanted] of [
    [OPUS, 9400, 32_000, 681_600],
    [OPUS, 9500, 32_000, 682_000], // 100 letters that need two bytes
    [SONNET, 9400, 32_000, 340_800],
    [SONNET, 6900, 16_000, 175_800],
    [HAIKU, 99_000, 16_000, 18_000],
    [HAIKU, 99_001, 16_000, 90_001], // more than 100,000 tokens, and rounded up from a half
  ])
    assert.equal(highestCost(priceOf(model), { bytes, longest_answer }), wanted, `${model} ${bytes}`);
});

test('RULE-CFG-38: when long prompts are cheaper, the price of a normal one counts too, because nobody knows the tokens before', () => {
  const row = (prompt_over, input, output) => ({ prompt_over, input, output });
  const prices = [row(0, 4_000_000, 20_000_000), row(100_000, 1_000_000, 5_000_000)];
  assert.equal(highestCost({ prices }, { bytes: 100_000, longest_answer: 1000 }), 101_000 * 4 + 1000 * 20);
});

test('RULE-CFG-37: a month begins at midnight of its first day on the clock of the server', () => {
  const { name, from, to } = monthOf(new Date(2026, 11, 31, 23, 59));
  const text = (...parts) => new Date(...parts).toISOString().slice(0, 19).concat('Z');
  assert.deepEqual([name, from, to], ['2026-12', text(2026, 11, 1), text(2027, 0, 1)]);
  assert.equal(monthOf(new Date(2027, 0, 1)).name, '2027-01');
});

test('BR-CFG-15, RULE-CFG-36: only a platform admin sets a limit. Without one there are no calls', async (t) => {
  const { readProject, saveLimit, refused, callEntries, choice } = await modelsOf(t, { limit: null });
  const { data, can } = (await readProject()).body;
  assert.deepEqual([data.state, data.limit, data.version, data.limit_set], ['off', null, 0, null]);
  assert.deepEqual(can, example('readProjectCalls-off').can);
  assert.deepEqual((await choice()).body, example('readCallChoice-off'));
  for (const by of [rajesh, tom, paul]) {
    const [status] = await refused(() => saveLimit({ version: 0, limit: 5 }, { by }));
    assert.equal(status, 403);
  }
  assert.equal((await refused(() => saveLimit({ version: 0, limit: 5 }, { by: elena })))[0], 404);
  for (const limit of [0, 100_001, 1.5, '5'])
    assert.equal((await refused(() => saveLimit({ version: 0, limit })))[0], 400);
  const saved = (await saveLimit({ version: 0, limit: 20 })).body;
  assert.deepEqual([saved.data.state, saved.data.limit, saved.data.version], ['on', 20, 1]);
  assert.equal(saved.data.limit_set.by, 'Meera Shah');
  assert.deepEqual([(await choice()).body.can.call.ok, saved.can.limit.ok], [true, true]);
  for (const [version, limit] of [
    [1, 30],
    [2, 10],
    [3, null],
  ])
    assert.equal((await saveLimit({ version, limit })).status, 200);
  assert.deepEqual(
    callEntries()
      .slice(1)
      .map(({ text }) => text),
    [
      'set the monthly limit for calls by SIA',
      'raised the monthly limit for calls by SIA',
      'lowered the monthly limit for calls by SIA',
      'switched off calls by SIA',
    ],
  );
  const { area, project_code: code, changed } = callEntries().at(-1);
  assert.deepEqual([area, code, changed], ['setup', 'SDC', '[]']); // RULE-ACT-10: no amount
  assert.equal((await readProject()).body.data.state, 'off');
});

test('AD-9, S03-4: two people who change a limit do not overwrite each other, and a repeat is no conflict', async (t) => {
  const { saveLimit, refused, callEntries } = await modelsOf(t, { limit: null });
  assert.equal((await saveLimit({ version: 0, limit: 20 })).status, 200);
  const entries = callEntries().length;
  assert.equal((await saveLimit({ version: 0, limit: 20 })).body.data.version, 1);
  assert.equal(callEntries().length, entries);
  const [status, code] = await refused(() => saveLimit({ version: 0, limit: 30 }));
  assert.deepEqual([status, code], [409, 'changed']);
  assert.equal((await refused(() => saveLimit({ version: 7, limit: 30 }, { code: 'SDC' })))[0], 409);
});

test('RULE-CFG-41, RULE-CFG-42: warning from 80% on, and "reached" when not even the cheapest model fits', async (t) => {
  const { readProject, spend, setLimit } = await modelsOf(t);
  const state = async (by = rajesh) => (await readProject({ by })).body.data.state;
  spend(15_990_000);
  assert.equal(await state(), 'on');
  spend(10_000);
  assert.deepEqual([await state(), await state(paul)], ['warning', 'on']); // a customer reads nothing about cost
  // The cheapest is "Questions" with an empty prompt: 1,000 × 2 + 16,000 × 10 = 162,000.
  spend(3_838_000);
  assert.equal(await state(), 'warning');
  spend(1);
  assert.deepEqual([await state(), await state(paul)], ['reached', 'reached']);
  await setLimit(21);
  assert.equal(await state(), 'warning');
  await setLimit(10);
  assert.equal(await state(), 'reached');
});

test('RULE-CFG-37: only calls of this project that ended in this month count', async (t) => {
  const { readProject, spend, count, later, create, approve, person } = await modelsOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  const spent = async () => (await readProject()).body.data.spent.amount;
  const { from, to } = monthOf(new Date('2026-12-27T10:00:00Z'));
  spend(100, { at: from });
  spend(1000, { at: new Date(Date.parse(from) - 1000).toISOString().slice(0, 19).concat('Z') });
  spend(10_000, { at: to });
  spend(100_000, { code: 'OTHER' });
  count(); // a pasted answer
  assert.equal(await spent(), 100);
  later((Date.parse(to) - Date.parse('2026-12-27T10:00:00Z')) / 60_000);
  assert.equal((await readProject()).status, 401); // the session has ended meanwhile
});

test('RULE-CFG-43, BR-CFG-17: people of a customer see which models are allowed, and no amount', async (t) => {
  const { readProject, spend } = await modelsOf(t);
  spend(138_920);
  const { data, can } = (await readProject()).body;
  const wanted = example('readProjectCalls');
  assert.deepEqual(
    [data.spent, data.held, data.models, can],
    [wanted.data.spent, wanted.data.held, wanted.data.models, wanted.can],
  );
  assert.deepEqual((await readProject({ by: paul })).body, example('readProjectCalls-customer'));
  assert.equal((await readProject({ by: elena })).status, 404);
});

test('BR-CFG-17, RULE-CFG-21, RULE-CFG-54: a project excludes a model, and only a project or platform admin decides it', async (t) => {
  const { saveAllowed, readProject, refused, callEntries, configure, choice } = await modelsOf(t);
  for (const by of [tom, paul])
    assert.equal((await refused(() => saveAllowed({ version: 1, excluded: [OPUS] }, { by })))[0], 403);
  assert.equal((await refused(() => saveAllowed({ version: 0, excluded: [OPUS] })))[0], 409);
  assert.equal((await refused(() => saveAllowed({ version: 1, excluded: ['model-x'] })))[0], 422);
  const { data } = (await saveAllowed({ version: 1, excluded: [OPUS] })).body;
  assert.deepEqual([data.version, data.models], [2, example('saveAllowedModels').data.models]);
  const { suggested, receiver, then } = (await choice()).body.data;
  assert.deepEqual([suggested, receiver.model, then], ['Claude Sonnet 5.6', SONNET, []]);
  // It stays when no rule uses the model any more.
  await configure(({ rules }) => {
    rules[0].use = ['questions'];
    rules[1].use = ['drafting-second-choice'];
  });
  const left = (await readProject()).body.data.models.map(({ model, allowed }) => [model, allowed]);
  assert.deepEqual(left, [
    [OPUS, false],
    [SONNET, true],
  ]);
  await saveAllowed({ version: 2, excluded: [] });
  assert.deepEqual(
    callEntries()
      .filter(({ action }) => action === 'call_models')
      .map(({ text, area }) => [text, area]),
    [
      ['excluded Claude Opus 5.6 for the project', 'setup'],
      ['allowed Claude Opus 5.6 for the project', 'setup'],
    ],
  );
});

test('BR-CFG-15: a platform admin sees every approved project with its limit, by customer and title', async (t) => {
  const { listProjects, create, approve, person, spend, setProject } = await modelsOf(t);
  const by = person(meera, 'Platform admin');
  for (const [code, title, customer] of [
    ['SIARAM', 'AI SDLC Pipe Platform', 'SOFTSMITH'],
    ['DRAFT', 'Not approved', 'SOFTSMITH'],
    ['OLD', 'Archived', 'SOFTSMITH'],
  ])
    create({ code, title, customer }, by);
  approve('SIARAM');
  approve('OLD');
  setProject('is_active = 0', 'OLD');
  spend(1_000_000);
  const { data } = (await listProjects()).body;
  assert.deepEqual(
    data.map(({ project, customer, state, limit, spent, version }) => [
      project,
      customer,
      state,
      limit,
      spent.text,
      version,
    ]),
    [
      ['SDC', 'AISMITH', 'on', 20, '$1.00', 1],
      ['SIARAM', 'SOFTSMITH', 'off', null, '$0.00', 0],
    ],
  );
});

test('BR-PRJ-11: in an archived project nobody changes the limit or the models', async (t) => {
  const { saveLimit, saveAllowed, readProject, refused, archive } = await modelsOf(t);
  archive();
  assert.equal((await refused(() => saveLimit({ version: 1, limit: 5 })))[1], 'RULE-PRJ-20');
  assert.equal((await refused(() => saveAllowed({ version: 1, excluded: [OPUS] })))[1], 'RULE-PRJ-20');
  const { can } = (await readProject()).body;
  assert.deepEqual([can.models.ok, can.models.why], [false, 'The project is archived. Restore it first.']);
});
