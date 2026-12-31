// Usage in RAM: what SIA published, by stage and outcome, and by session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishesOf } from '../../02_run/01_tests/publishing.mjs';
import { entry, example as exampleOf, ramOf, SDC, SIARAM, USAGE } from '../../07_dashboard/01_tests/place.mjs';
import { CHUNK, MISSING, meera, OPUS, rajesh } from './place.mjs';

const example = (name) => exampleOf('06_usage', name);
const PATH = '/projects/SIARAM/usage';

/** RAM shows SIARAM. show(usage, more): publishes it with this usage. */
async function placeOf(t) {
  const place = await ramOf(t);
  let sequence = 0;
  await place.publishList(SIARAM, SDC);
  await place.look();
  const show = async (usage, more) => {
    sequence += 1;
    await place.publishRun('SIARAM', sequence, { usage, ...more });
    await place.look();
  };
  const usage = async () => (await place.good(PATH)).data;
  const sessions = (page) => place.good(`${PATH}/sessions${page ? `?page=${page}` : ''}`);
  return { ...place, show, usage, sessions };
}
const only = (...entries) => ({ entries, other_runs: null });

test('BR-USE-03, BR-USE-11, BR-USE-12, RULE-USE-21, S03-10: the published example gives exactly the answers of the contract', async (t) => {
  const { show, good, sessions } = await placeOf(t);
  await show(USAGE);
  assert.deepEqual(await good(PATH), example('readPublishedUsage'));
  assert.deepEqual(await sessions(), example('listUsageSessions'));
});

test('BR-DSH-04, BR-USE-11: nothing published, no usage in the publish, and usage that goes again', async (t) => {
  const { show, good, sessions, rows } = await placeOf(t);
  assert.deepEqual(await good(PATH), example('readPublishedUsage-nothing'));
  await show(undefined);
  assert.deepEqual(await good(PATH), example('readPublishedUsage-no-usage'));
  await show(USAGE);
  assert.equal(rows('published_usage').length, 7);
  await show(only());
  assert.deepEqual(await good(PATH), example('readPublishedUsage-no-usage'));
  await show(USAGE);
  await show(undefined);
  assert.deepEqual(await good(PATH), example('readPublishedUsage-no-usage'));
  assert.deepEqual(await sessions(), { data: [], page: 1, pages: 1, total: 0 });
});

test('BR-USE-11: stages in their order, outcomes by size and then by name, and one that is not stated', async (t) => {
  const { show, usage } = await placeOf(t);
  const of = (stage, use_case, tokens) => entry({ stage, use_case, tokens });
  await show(only(of(5, 'Runs', 10), of(2, 'B', 7), of(2, 'A', 7), of(2, '', 9), of(2, 'A', 1), of(2, 'C', 1)));
  const { stages, sum, other_runs } = await usage();
  assert.deepEqual(
    stages.map(({ stage, name, outcomes }) => [stage, name, outcomes.map((one) => [one.name, one.sum.tokens])]),
    [
      [
        2,
        'Business Requirements',
        [
          [null, 9],
          ['A', 8],
          ['B', 7],
          ['C', 1],
        ],
      ],
      [5, 'Build', [['Runs', 10]]],
    ],
  );
  assert.deepEqual([sum.tokens, stages.map((one) => one.sum.tokens), other_runs], [35, [25, 10], null]);
});

test('RULE-USE-16, BR-USE-03: without a price it is never 0, and a sum says how many entries it misses and what is estimated', async (t) => {
  const { show, usage, sessions } = await placeOf(t);
  const none = { cost: null, model: '' };
  const nothing = { entries: 0, tokens: 0, cost: 0, without_price: 0 };
  await show({
    entries: [
      entry({ ...none, use_case: 'Without', session: 1 }),
      entry({ ...none, use_case: 'Both', session: 2 }),
      entry({ use_case: 'Both', session: 2, source: 'measured', tokens: 5, cost: 0 }),
    ],
    other_runs: {
      runs: 3,
      measured: { ...nothing, entries: 1, tokens: 4, cost: 20_000 },
      estimated: { ...nothing, entries: 2, tokens: 6, without_price: 2 },
    },
  });
  const { stages, other_runs, sum } = await usage();
  const [both, without] = stages[0].outcomes;
  assert.deepEqual([without.sum.cost, without.sum.without_price], [null, 1]);
  assert.deepEqual([both.sum.cost, both.sum.cost_estimated], [{ amount: 0, text: '$0.00' }, null]);
  assert.deepEqual([both.sum.tokens, both.sum.tokens_estimated, both.sum.without_price], [1997, 1992, 1]);
  assert.equal(other_runs.runs, 3);
  assert.deepEqual(other_runs.sum, {
    ...{ entries: 3, tokens: 10, tokens_estimated: 6, without_price: 2 },
    ...{ cost: { amount: 20_000, text: '$0.02' }, cost_estimated: null },
  });
  assert.deepEqual([sum.entries, sum.tokens, sum.without_price], [6, 3999, 4]);
  const { data, total } = await sessions();
  assert.equal(total, 2, 'the other runs are no session');
  assert.deepEqual(data.at(-1).sum.cost, null);
  assert.deepEqual(data.at(-1).models, []);
});

test('BR-USE-12: 20 sessions on a page, the newest first. A page after the last one gives the last one', async (t) => {
  const { show, sessions, get, usage } = await placeOf(t);
  const time = (minute) => `2026-12-19T0${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}:00Z`;
  await show(
    only(
      ...Array.from({ length: 41 }, (_, index) => entry({ session: index + 1, from: time(index), to: time(index) })),
    ),
  );
  const ends = ({ data }) => data.map(({ to }) => to);
  const [first, second, third, late] = [await sessions(), await sessions(2), await sessions(3), await sessions(99)];
  assert.deepEqual([first.page, first.pages, first.total, first.data.length], [1, 3, 41, 20]);
  assert.deepEqual(
    [...ends(first), ...ends(second), ...ends(third)],
    Array.from({ length: 41 }, (_, index) => time(40 - index)),
  );
  assert.deepEqual(late, third);
  assert.equal((await usage()).sessions, 41);
  for (const page of ['0', 'x', '1.5']) assert.equal((await get(`${PATH}/sessions?page=${page}`)).status, 400, page);
});

test('BR-USE-12: what was done stands once, in its order, also with script text', async (t) => {
  const { show, sessions } = await placeOf(t);
  const script = '<script>alert(1)</script>';
  await show(
    only(
      entry({ session: 1, text: 'One', use_case: 'B' }),
      entry({ session: 1, text: script, use_case: '' }),
      entry({ session: 1, text: 'One', use_case: 'A', run: null }),
    ),
  );
  const [one] = (await sessions()).data;
  assert.deepEqual([one.activities, one.outcomes, one.models], [['One', script], ['B', 'A'], ['Claude Opus 5.6']]);
});

test('RULE-DSH-04, RULE-USE-20: a part with a wrong figure changes nothing, and a name that somebody added is not kept', async (t) => {
  const { show, usage, rows } = await placeOf(t);
  await show(only(entry({ tokens: 1 })));
  for (const wrong of [{ tokens: -1 }, { cost: 1.5 }, { stage: 9 }, { source: 'x' }, { session: 0 }])
    await show(only(entry(wrong)));
  assert.equal((await usage()).sum.tokens, 1);
  await show(only(entry({ tokens: 2, by: 'Secret Person' })));
  assert.equal((await usage()).sum.tokens, 2);
  assert.ok(!JSON.stringify(rows('published_usage')).includes('Secret Person'));
});

test('BR-USE-11, BR-USE-14, RULE-USE-20, RULE-USE-21: from SIA to RAM the sums are the same, and nothing about a run that nobody published', async (t) => {
  const sia = await publishesOf(t, { count: 2 });
  const { usage, person, published, now, wait } = sia;
  let answers = 0;
  const count = (run, from, to, { prompt = 3424, answer = 2700, by = rajesh, ...more } = {}) => {
    wait((Date.parse(`2026-12-${to}:00Z`) - now().getTime()) / 60_000);
    answers += 1;
    usage.countAnswer(person(by), {
      ...{ code: 'SDC', run, stage: 0, use_case: 'Vision', ...CHUNK('A'), model: OPUS, made_at: `2026-12-${from}:00Z` },
      ...{ prompt: { name: 'A', characters: prompt }, answer: { content: `Answer ${answers}`, characters: answer } },
      ...more,
    });
  };
  count('RUN-001', '28T08:40', '28T08:46', { text: 'Secret text', use_case: 'Secret outcome' });
  // The sessions of the example in the BRD.
  count('RUN-002', '28T09:05', '28T09:12', { ...MISSING, prompt: 4774, answer: 600 });
  count('RUN-002', '28T10:10', '28T10:15', { model: null });
  count('RUN-002', '28T11:20', '28T11:25', { ...CHUNK('B'), answer: 5400 });
  await published('RUN-002');
  const inSia = usage.listUsage(person(meera), 'SDC', { page: 1 });

  const { put, look, publishList, good } = await ramOf(t);
  await publishList(SDC);
  put('run-SDC-00000001.json', await sia.ofRam());
  await look();
  const inRam = await good('/projects/SDC/usage');
  const { data } = inRam;
  assert.deepEqual(data.sum, inSia.sum);
  assert.equal(data.sum.tokens, 7303 + 2269);
  assert.equal(data.stages.reduce((all, { sum }) => all + sum.tokens, 0) + data.other_runs.sum.tokens, data.sum.tokens);
  assert.deepEqual(
    [data.stages[0].sum.tokens, data.stages[0].sum.cost.amount, data.other_runs.runs],
    [7303, 56_612, 1],
  );
  const sessions = await good('/projects/SDC/usage/sessions');
  assert.deepEqual(
    sessions.data.map(({ from, to, run, sum }) => [from.slice(11, 16), to.slice(11, 16), run, sum.tokens]),
    [
      ['11:20', '11:25', 'RUN-002', 3269],
      ['09:05', '10:15', 'RUN-002', 4034],
    ],
  );
  const everything = JSON.stringify([inRam, sessions]);
  for (const secret of ['RUN-001', 'Secret', 'Rajesh', 'Meera']) assert.ok(!everything.includes(secret), secret);
});
