// Comparing two runs, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from './place.mjs';
import { DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const BOTH = 'RUN-001/RUN-002';
const NO_RUN = 'This run does not exist, or you cannot open it.';
const VISION = [
  { code: 'A', title: '§1–§4' },
  { code: 'B', title: '§5–§7' },
  { code: 'C', title: '§8–§9' },
];
const BRD = 'SDC-BRD-PROJECT';
const brdWith = (...codes) => ({
  document: BRD,
  definition: definitionOf({
    ...{ type: 'brd', title: 'BRD', stage: 2 },
    chunks: codes.map((code) => ({ code, title: `Part ${code}` })),
  }),
});

/** RUN-001, and RUN-002 which is active. first(stage): what is saved into the first one. */
async function twoRuns(t, first = () => {}) {
  const place = await runsOf(t);
  await place.started('One');
  const stage = stageOf(place);
  first(stage);
  place.later(1);
  await place.started('Two', 'RUN-001');
  const saveSecond = (chunk, text, more) => stage.save(chunk, text, { run: 'RUN-002', ...more });
  return { ...place, ...stage, saveProject: place.save, saveSecond };
}
/** Each document as [code, left, right, 'A result left right', ...]. */
const listOf = ({ documents }) =>
  documents.map(({ code, left, right, chunks }) => [
    ...[code, left, right],
    ...chunks.map((chunk) => `${chunk.code} ${chunk.result} ${chunk.left} ${chunk.right}`),
  ]);

test('RUN-07, BR-RUN-08: two runs are compared at a glance, by document and by chunk, and every difference is found', async (t) => {
  const { saveSecond, set, compare } = await twoRuns(t, ({ save, set: setFirst }) => {
    save('A', 'The same');
    save('B', 'Earlier');
    setFirst('A', 'validated');
    save('A', 'Only once', brdWith('A', 'B'));
  });
  saveSecond('A', 'The same');
  saveSecond('B', 'Later');
  saveSecond('C', 'New');
  set('B', 'in_review', { run: 'RUN-002' });
  const { status, body } = await compare(BOTH);
  assert.equal(status, 200);
  const { left, right, count, documents } = body.data;
  const configuration = [
    { name: 'Project profile', at_start: 'r0.1, saved 27 Dec 2026' },
    { name: 'Compliance packs', at_start: 'None' },
    { name: 'Models and routing', at_start: 'r0.1' },
  ];
  // RULE-RUN-20, RULE-RUN-21: no scores. What each run used is tested in 06_usage.
  const facts = [{ name: 'Usage', value: 'Not measured yet' }];
  assert.deepEqual(left, {
    ...{ run: 'RUN-001', purpose: 'One', status: 'inactive', in_ram: false, started_at: '2026-12-27T10:00:00Z' },
    ...{ progress: { documents: 2, chunks: 5, validated: 1 }, configuration, facts },
  });
  assert.deepEqual(right, {
    ...{ run: 'RUN-002', purpose: 'Two', status: 'active', in_ram: false, started_at: '2026-12-27T10:01:00Z' },
    ...{ progress: { documents: 1, chunks: 3, validated: 0 }, configuration, facts },
  });
  assert.deepEqual(count, { different: 1, same: 1, only_one: 2 });
  assert.deepEqual(listOf(body.data), [
    [
      ...[DOCUMENT, 'r0.1', 'r0.1'],
      ...['A same validated draft', 'B different draft in_review', 'C only_right not_started draft'],
    ],
    [BRD, 'r0.1', null, 'A only_left draft null', 'B no_text not_started null'],
  ]);
  const { title, chunks } = documents[0];
  assert.deepEqual([title, chunks.map((chunk) => ({ code: chunk.code, title: chunk.title }))], ['Vision', VISION]);
});

test('RULE-RUN-21, BR-RUN-08: texts are the same when only spaces and line breaks differ, and nothing else', async (t) => {
  const { saveSecond, compare } = await twoRuns(t, ({ save }) => {
    save('A', 'One two\nthree');
    save('B', 'One two');
    save('C', 'One two');
  });
  saveSecond('A', '  One\n\n\ttwo   three\n');
  saveSecond('B', 'One Two');
  saveSecond('C', 'Onetwo');
  const { data } = (await compare(BOTH)).body;
  assert.deepEqual(
    data.documents[0].chunks.map(({ result }) => result),
    ['same', 'different', 'different'],
  );
  assert.deepEqual(data.count, { different: 2, same: 1, only_one: 0 });
  // The two texts are given as they were saved.
  assert.deepEqual((await compare(BOTH, { chunk: `${DOCUMENT}/A` })).body.data, {
    left: 'One two\nthree',
    right: '  One\n\n\ttwo   three\n',
  });
});

test('RULE-RUN-21: a chunk without a text on both sides is not the same text', async (t) => {
  const { saveSecond, compare } = await twoRuns(t, ({ save }) => save('A', 'Text'));
  saveSecond('A', 'Text');
  const { data } = (await compare(BOTH)).body;
  assert.deepEqual(listOf(data)[0].slice(3), [
    ...['A same draft draft', 'B no_text not_started not_started', 'C no_text not_started not_started'],
  ]);
  assert.deepEqual(data.count, { different: 0, same: 1, only_one: 0 });
  assert.deepEqual((await compare(BOTH, { chunk: `${DOCUMENT}/B` })).body.data, { left: null, right: null });
});

test('BR-RUN-08: the newest text of each chunk counts, also one that was written in an earlier revision', async (t) => {
  const { saveSecond, compare } = await twoRuns(t, ({ save }) => {
    save('A', 'Old');
    save('B', 'Early');
    save('A', 'Newest', { as: 'revision' });
  });
  saveSecond('A', 'Newest');
  saveSecond('B', 'Early');
  const { data } = (await compare(BOTH)).body;
  assert.deepEqual(listOf(data)[0].slice(0, 5), [
    ...[DOCUMENT, 'r0.2', 'r0.1', 'A same draft draft', 'B same draft draft'],
  ]);
  const { left, right } = (await compare(BOTH, { chunk: `${DOCUMENT}/A` })).body.data;
  assert.deepEqual([left, right], ['Newest', 'Newest']);
});

test('RUN-07: documents and chunks that only one run has stand at their place, and are matched by id and code', async (t) => {
  const { saveSecond, compare } = await twoRuns(t, ({ save }) => {
    save('A', 'x', brdWith('A', 'C'));
    save('A', 'x', {
      document: 'SDC-UXJ-OLD',
      definition: definitionOf({ title: 'Journeys', type: 'uxj', stage: 1 }),
    });
  });
  // The same document with another title and list of chunks, and first in its own run.
  const { document, definition } = brdWith('B', 'A');
  saveSecond('A', 'x', { document, definition: { ...definition, title: 'Requirements' } });
  saveSecond('A', 'x');
  const { data } = (await compare(BOTH)).body;
  assert.deepEqual(
    data.documents.map(({ code, title, chunks }) => [code, title, ...chunks.map((chunk) => chunk.code)]),
    [
      [DOCUMENT, 'Vision', 'A', 'B', 'C'],
      ['SDC-UXJ-OLD', 'Journeys', 'A', 'B', 'C'],
      [BRD, 'Requirements', 'B', 'A', 'C'],
    ],
  );
  assert.deepEqual(listOf(data)[2].slice(3), [
    ...['B no_text null not_started', 'A same draft draft', 'C no_text not_started null'],
  ]);
});

test('RUN-07: the lower number is on the left, as a number, also for the texts of a chunk', async (t) => {
  const { saveSecond, compare, change } = await twoRuns(t, ({ save }) => save('A', 'First'));
  saveSecond('A', 'Second');
  const seen = async (runs) => {
    const { left, right } = (await compare(runs)).body.data;
    const texts = (await compare(runs, { chunk: `${DOCUMENT}/A` })).body.data;
    return [left.run, texts.left, right.run, texts.right];
  };
  const wanted = ['RUN-001', 'First', 'RUN-002', 'Second'];
  assert.deepEqual([await seen(BOTH), await seen('RUN-002/RUN-001')], [wanted, wanted]);
  // As a text RUN-1000 would come before RUN-999.
  change((transaction) => transaction.run('UPDATE run SET number = number + 998'));
  const large = ['RUN-999', 'First', 'RUN-1000', 'Second'];
  assert.deepEqual([await seen('RUN-999/RUN-1000'), await seen('RUN-1000/RUN-999')], [large, large]);
});

test('RULE-RUN-20: the same run twice is refused, also with its number written in another way', async (t) => {
  const { compare, refused } = await twoRuns(t, ({ save }) => save('A', 'Text'));
  const wanted = [422, 'RULE-RUN-20', 'Choose two different runs to compare.', undefined];
  for (const runs of ['RUN-001/RUN-001', 'RUN-001/RUN-0001', 'RUN-009/RUN-009']) {
    assert.deepEqual(await refused(() => compare(runs)), wanted, runs);
    assert.deepEqual(await refused(() => compare(runs, { chunk: `${DOCUMENT}/A` })), wanted, runs);
  }
});

test('RULE-RUN-20, S03-8: a run that does not exist, was deleted, or is only in another project, answers 404', async (t) => {
  const place = await twoRuns(t, ({ save }) => save('A', 'Text'));
  const { compare, create, approve, person, started, change, projectId, saveSecond } = place;
  saveSecond('A', 'Text');
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  const notThere = async (runs, code = 'SDC') => {
    for (const chunk of [undefined, `${DOCUMENT}/A`]) {
      const { status, body } = await compare(runs, { chunk, by: meera, code });
      assert.deepEqual([status, body.code, body.message], [404, 'not_found', NO_RUN], `${code} ${runs} ${chunk}`);
    }
  };
  await notThere(BOTH, 'OTHER'); // it has a RUN-001 of its own, and no RUN-002
  await notThere('RUN-001/RUN-009');
  await notThere('RUN-009/RUN-001');
  await notThere('RUN-0001/RUN-002');
  assert.equal((await compare('RUN-1/RUN-002', { by: meera })).status, 404);
  change((transaction) =>
    transaction.run("UPDATE run SET deleted_at = 'x', is_active = 0 WHERE number = 2 AND project_id = ?", [
      projectId('SDC'),
    ]),
  );
  await notThere(BOTH);
});

test('S03-8: a chunk that neither run has answers 404, and one that only one run has gives null for the other', async (t) => {
  const { compare } = await twoRuns(t, ({ save }) => save('A', 'Text'));
  assert.deepEqual((await compare(BOTH, { chunk: `${DOCUMENT}/A` })).body.data, { left: 'Text', right: null });
  for (const chunk of [`${DOCUMENT}/X`, `${BRD}/A`]) {
    const { status, body } = await compare(BOTH, { chunk });
    assert.deepEqual(
      [status, body.code, body.message],
      [404, 'not_found', 'This chunk does not exist, or you cannot open it.'],
      chunk,
    );
  }
});

test('S05-2, S03-8: everybody with a role in the project compares its runs, and nobody else', async (t) => {
  const { compare, send, giveRole, projectId } = await twoRuns(t, ({ save }) => save('A', 'Text'));
  giveRole(paul, 'sponsor', projectId('SDC'));
  for (const chunk of [undefined, `${DOCUMENT}/A`]) {
    for (const by of [meera, rajesh, tom, paul]) assert.equal((await compare(BOTH, { chunk, by })).status, 200);
    const hidden = await compare(BOTH, { chunk, by: elena });
    const missing = await compare(BOTH, { chunk, by: elena, code: 'NOPE' });
    assert.equal(hidden.status, 404);
    assert.deepEqual([hidden.body.code, hidden.body.message], [missing.body.code, missing.body.message]);
  }
  const address = `/projects/SDC/run-comparisons/${BOTH}`;
  for (const path of [address, `${address}/documents/${DOCUMENT}/chunks/A`])
    assert.equal((await send('GET', path)).status, 401);
});

test('RULE-RUN-20, RULE-RUN-10: comparing changes nothing, also in an archived project and without an active run', async (t) => {
  const { compare, runs, person, setProject, everything } = await twoRuns(t, ({ save }) => save('A', 'Text'));
  const look = async () => {
    const before = everything();
    const { status, body } = await compare(BOTH, { by: tom });
    assert.equal(status, 200);
    assert.equal((await compare(BOTH, { by: tom, chunk: `${DOCUMENT}/A` })).body.data.left, 'Text');
    assert.deepEqual(everything(), before);
    return [body.data.left.status, body.data.right.status];
  };
  assert.deepEqual(await look(), ['inactive', 'active']);
  runs.deactivateRun(person(rajesh), 'SDC', 'RUN-002', { version: 1 });
  assert.deepEqual(await look(), ['inactive', 'inactive']);
  setProject('is_active = 0');
  assert.deepEqual(await look(), ['inactive', 'inactive']);
});

test('RUN-07, BR-RUN-08: the comparison says what each run started with, and which one RAM shows', async (t) => {
  const place = await twoRuns(t, ({ save }) => save('A', 'Text'));
  const { compare, started, saveProject, later, runs, person, runJobs } = place;
  later(1);
  saveProject({ customer: 'AISMITH', description: 'Teams order.' });
  await started('Three', 'RUN-002');
  const first = async (runsOfNow) => {
    const { left, right } = (await compare(runsOfNow)).body.data;
    return [left, right].map(({ configuration, in_ram: inRam }) => [configuration[0].at_start, inRam]);
  };
  const [before, after] = await first('RUN-001/RUN-003');
  assert.deepEqual([before[0], after[0]], ['r0.1, saved 27 Dec 2026', 'r0.2, saved 27 Dec 2026']);
  runs.activateRun(person(rajesh), 'SDC', 'RUN-001', { version: 2, replaces: 'RUN-003' });
  await runs.publishRun(person(rajesh), 'SDC', 'RUN-001', { version: 3, changes: 1, replaces: null });
  await runJobs();
  assert.deepEqual(
    (await first('RUN-001/RUN-003')).map(([, inRam]) => inRam),
    [true, false],
  );
});
