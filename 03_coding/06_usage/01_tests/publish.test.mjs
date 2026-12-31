// What RAM gets about usage: everything of the project up to the publish, and nothing about a run that nobody published.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { publishesOf } from '../../02_run/01_tests/publishing.mjs';
import { readTokenLog } from '../02_code/sia/server/service.mjs';
import { CHUNK, example, formOf, MISSING, meera, OPUS, ROOT, rajesh } from './place.mjs';

const SCHEMA = join(ROOT, '02_design/06_usage/02_contracts/published-usage.schema.json');
const fits = new Ajv({ strict: false }).compile(JSON.parse(readFileSync(SCHEMA, 'utf8')));
const LOG = readFileSync(join(import.meta.dirname, 'token-log-95.csv'), 'utf8').split('\n');

/** RUN-001 is never published. RUN-002 was, and RAM shows RUN-003 now, which is the active one. */
async function placeOf(t) {
  const place = await publishesOf(t, { count: 2 });
  const { usage, person, later, now, wait, published, started, save, send, cookies, versionOf, ofRam } = place;
  const at = (time) => wait((Date.parse(time) - now().getTime()) / 60_000);
  let answers = 0;
  const count = (run, from, to, { prompt = 3424, answer = 2700, by = rajesh, ...more } = {}) => {
    at(`2026-12-${to}:00Z`);
    answers += 1;
    usage.countAnswer(person(by), {
      ...{ code: 'SDC', run, stage: 0, use_case: 'Vision', ...CHUNK('A'), model: OPUS, made_at: `2026-12-${from}:00Z` },
      ...{ prompt: { name: 'A', characters: prompt }, answer: { content: `Answer ${answers}`, characters: answer } },
      ...more,
    });
  };
  await published('RUN-002');
  await started('Attempt 3', 'RUN-002');
  save('A', 'Text of RUN-003', { run: 'RUN-003' });
  await published('RUN-003');
  const deleteSecond = async () => {
    const path = `/projects/SDC/runs/RUN-002?version=${versionOf('RUN-002')}`;
    const { status } = await send('DELETE', path, { cookie: cookies[rajesh] });
    assert.equal(status, 200);
  };
  let texts = 0;
  /** Publishes RUN-003 again, after a new text, and gives the part as RAM reads it. */
  const publishAgain = async () => {
    texts += 1;
    later(1);
    save('A', `Text ${texts}`, { run: 'RUN-003' });
    await published('RUN-003');
    const { usage: part } = (await ofRam()).parts;
    assert.ok(fits(part), JSON.stringify(fits.errors));
    return part;
  };
  return { ...place, at, count, deleteSecond, publishAgain };
}

test('BR-USE-14, RULE-USE-21, S03-10: the published runs one by one and the others as one sum, exactly as in the contract', async (t) => {
  const { usage, at, count, deleteSecond, publishAgain } = await placeOf(t);
  count('RUN-001', '02T08:40', '02T08:46', { ...CHUNK('Z'), use_case: 'Secret outcome' });
  count('RUN-002', '10T05:01', '10T05:09');
  count('RUN-003', '19T09:05', '19T09:12', { ...MISSING, prompt: 4774, answer: 600 });
  count('RUN-003', '19T10:10', '19T10:15', { model: null });
  count('RUN-003', '19T11:20', '19T11:25', { ...CHUNK('B'), answer: 5400 });
  const { entries } = readTokenLog([LOG[0], LOG[2], LOG[3], ''].join('\n'));
  usage.loadTokenLog('SDC', entries, { reason: 'Decided' });
  at('2026-12-27T10:00:00Z');
  await deleteSecond();
  const part = await publishAgain();
  assert.deepEqual(part, example('published-usage'));
  // Neither number nor text of the run that nobody published, and no person (RULE-USE-20).
  const text = JSON.stringify(part);
  for (const secret of ['RUN-001', 'chunk Z', 'Secret', 'Rajesh', 'rajesh', 'mmmm', '6bf74f73'])
    assert.ok(!text.includes(secret), secret);
});

test('BR-USE-11, RULE-USE-21: entries and the sum of other runs add up to the project in SIA', async (t) => {
  const { usage, person, count, publishAgain } = await placeOf(t);
  count('RUN-001', '27T10:00', '27T10:05', { model: null });
  count('RUN-001', '27T10:06', '27T10:09');
  count('RUN-003', '27T10:10', '27T10:15');
  const { entries, other_runs: other } = await publishAgain();
  const { sum } = usage.listUsage(person(meera), 'SDC', { page: 1 });
  const ofOthers = [other.measured, other.estimated];
  const total = (name) => [...entries, ...ofOthers].reduce((all, one) => all + (one[name] ?? 0), 0);
  assert.deepEqual([total('tokens'), total('cost'), other.runs], [sum.tokens, sum.cost.amount, 1]);
  assert.deepEqual(ofOthers, [
    { entries: 0, tokens: 0, cost: 0, without_price: 0 },
    { entries: 2, tokens: 2042 + 2269, cost: 25_076, without_price: 1 },
  ]);
});

test('RULE-USE-21, RULE-USE-15: a new price changes nothing in the next publish, and later usage of a published run is in it', async (t) => {
  const { usage, person, count, publishAgain } = await placeOf(t);
  count('RUN-003', '27T10:10', '27T10:15');
  const first = await publishAgain();
  assert.deepEqual([first.entries.length, first.other_runs], [1, null]);
  const { data } = usage.listModels(person(meera));
  const opus = data.find(({ model }) => model === OPUS);
  const price = { rates: { ...opus.price.rates, input: '100' }, long_prompt: null };
  usage.updateModel(person(meera, 'Platform admin'), OPUS, formOf(opus, { price }));
  assert.deepEqual(await publishAgain(), first);
  count('RUN-002', '27T10:20', '27T10:25'); // published before
  count('RUN-001', '27T10:26', '27T10:30');
  const last = await publishAgain();
  assert.deepEqual(
    last.entries.map(({ run, cost }) => [run, cost]),
    [
      ['RUN-003', 25_076],
      ['RUN-002', 1269 * 100 + 20_000],
    ],
  );
  assert.equal(last.other_runs.runs, 1);
});

test('BR-USE-12, RULE-USE-18: sessions are counted in the file, in the order of their first end', async (t) => {
  const { count, publishAgain } = await placeOf(t);
  count('RUN-003', '27T10:00', '27T10:05');
  count('RUN-003', '27T10:01', '27T10:06', { by: 5 });
  count('RUN-003', '27T10:10', '27T10:15');
  count('RUN-003', '27T12:00', '27T12:05');
  const { entries } = await publishAgain();
  assert.deepEqual(
    entries.map(({ session }) => session),
    [1, 2, 1, 3],
  );
});
