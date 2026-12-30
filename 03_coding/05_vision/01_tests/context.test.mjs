// What stage 1 gets from the vision (BR-VIS-11): the tables of the saved texts and the volumes, always as they are now.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { draftsOf, FEATURE_ROWS, GOAL_ROWS, goalsText, TEXTS } from './drafting.mjs';
import { example, STAFFDESK, visionOf } from './place.mjs';

const { paul } = PEOPLE;
const info = (text) => ({ kind: 'info', text });
const warn = (text) => ({ kind: 'warn', text });
const NONE_VALIDATED = info('No chunk of the vision is validated yet.');
const MISSING = [
  warn('Chunk B has no text yet, so there are no goals.'),
  warn('Chunk C has no text yet, so there are no users and features.'),
  warn('Chunk E has no text yet, so there are no technical givens.'),
];

test('BR-VIS-11, RULE-VIS-26: the context is exactly the one of the contract', async (t) => {
  const { started, put, save, draft, context, everything } = await draftsOf(t);
  await started('Attempt 2', 'RUN-001');
  await started('Attempt 3', 'RUN-002');
  const run = 'RUN-003';
  await put(STAFFDESK, { run });
  await save({ as: 'revision' }, { run });
  await draft('B', {}, { run });
  await draft('C', {}, { run });
  const before = everything();
  assert.deepEqual((await context({ run })).body, example('readVisionContext'));
  assert.deepEqual((await context({ run, by: paul })).body, example('readVisionContext')); // everybody reads it
  assert.deepEqual(everything(), before);
});

test('RULE-VIS-26: it is read each time, so a changed chunk or answer counts at once', async (t) => {
  const { context, draft, save, vision } = await draftsOf(t, { drafted: ['B', 'C', 'E'] });
  const rowsOf = async (name) => (await context()).body.data.parts.find(({ part }) => part === name).rows;
  assert.deepEqual(await rowsOf('goals'), GOAL_ROWS);
  assert.deepEqual(await rowsOf('technical_givens'), [
    ['TG-01', 'It must use the sign-in of our company.', 'security'],
  ]);
  const other = ['OBJ-02', 'Less \\| paper', 'C:\\\\', 'Open', 'Must'];
  await draft('B', { text: goalsText(GOAL_ROWS[0], other) });
  assert.deepEqual((await rowsOf('goals'))[1], ['OBJ-02', 'Less | paper', 'C:\\', 'Open', 'Must']);
  // Volumes come from the answers, also when D still has the earlier figures.
  await save({ growth: 0, as: 'revision' });
  const { volumes } = (await context()).body.data;
  assert.deepEqual([volumes.revision, volumes.growth, volumes.rows[0].five_years], ['r0.2', 0, Array(5).fill(330)]);
  // A later stage calls the function, and gets the same.
  assert.deepEqual(vision.visionContext('SDC', 'RUN-001'), (await context()).body);
});

test('RULE-VIS-26: it says which chunks are not validated, need regeneration or are missing', async (t) => {
  const { context, draft, setStatus } = await draftsOf(t);
  const said = async () => (await context()).body.data;
  const empty = await said();
  assert.deepEqual([empty.revision, empty.notices], [null, [NONE_VALIDATED, ...MISSING]]);
  assert.deepEqual(
    empty.parts.map(({ status, rows }) => [status, rows]),
    Array(4).fill(['not_started', []]),
  );
  await draft('A');
  await draft('B');
  await draft('C');
  setStatus('A', 'validated');
  assert.deepEqual((await said()).notices, [info('Chunks B and C are not validated yet.'), MISSING[2]]);
  setStatus('B', 'validated');
  setStatus('C', 'needs_regeneration', { reason: 'x' });
  await draft('E');
  assert.deepEqual((await said()).notices, [
    info('Chunk E is not validated yet.'),
    warn('Chunk C needs regeneration.'),
  ]);
  const { parts } = await said();
  assert.deepEqual(
    parts.map(({ part, chunk, status }) => [part, chunk, status]),
    [
      ['goals', 'B', 'validated'],
      ['users', 'C', 'needs_regeneration'],
      ['features', 'C', 'needs_regeneration'],
      ['technical_givens', 'E', 'draft'],
    ],
  );
  assert.deepEqual(parts[2].rows, FEATURE_ROWS); // the text is still there
  setStatus('B', 'needs_regeneration', { reason: 'x' });
  assert.deepEqual((await said()).notices.slice(1), [warn('Chunks B and C need regeneration.')]);
});

test('RULE-VIS-26: a text that cannot be read gives an empty list with a notice, and never an error', async (t) => {
  const { context, breakText, readChunk, open } = await draftsOf(t, { drafted: ['B', 'C', 'E'] });
  breakText('C', TEXTS.C.replace('| Phase |', '| When |'));
  const { parts, notices } = (await context()).body.data;
  assert.deepEqual(
    parts.map(({ rows }) => rows.length),
    [2, 1, 0, 1],
  );
  assert.deepEqual(notices, [
    NONE_VALIDATED,
    warn('Chunk C has a table that cannot be read, so there are no features.'),
  ]);
  for (const answer of [await readChunk('C'), await readChunk('E')]) assert.equal(answer.status, 200);
  assert.equal((await open()).data.document.chunks[2].status, 'draft');
});

test('RULE-VIS-26: technical givens that nobody named are an empty list without a notice', async (t) => {
  const { context, draft } = await draftsOf(t, { drafted: ['B', 'C'] });
  const none = TEXTS.E.replace(/\| Id \| Statement.*security \|/s, 'Not applicable: no technology was named.');
  await draft('E', { text: none });
  const { parts, notices } = (await context()).body.data;
  assert.deepEqual([parts[3].rows, parts[3].status, notices], [[], 'draft', [NONE_VALIDATED]]);
});

test('RULE-VIS-26: it works for an inactive run and before the first answer, and a run without the library says so', async (t) => {
  const { context, started } = await draftsOf(t, { drafted: ['B'] });
  await started('Attempt 2', 'RUN-001');
  const { data } = (await context()).body;
  assert.deepEqual([data.parts[0].rows, data.notices.length], [GOAL_ROWS, 4]);
  const { volumes, document } = (await context({ run: 'RUN-002' })).body.data;
  assert.deepEqual([document, volumes.revision, volumes.growth, volumes.rows.length], ['SDC-VISION-001', null, 15, 7]);
});

test('AD-14: while the library is not imported, chunks and context are read with a notice, and nothing can be drafted', async (t) => {
  const earlierLibrary = { ...deliveredLibrary, version: 1, question_sets: [], templates: [] };
  const place = await visionOf(t, { earlierLibrary });
  const { context, readChunk, refused, prompt, check, putChunk } = place;
  const NOTICE = warn('The questions of the vision are not loaded yet. A platform admin imports the library first.');
  const page = (await readChunk('B')).body;
  assert.deepEqual([page.data.text, page.data.notices], [null, [NOTICE]]);
  const none = { ok: false, why: 'The questions of the vision are not loaded yet.' };
  assert.deepEqual(page.can, { prompt: none, save: none });
  const { data } = (await context()).body;
  assert.deepEqual([data.parts, data.volumes, data.notices], [[], { revision: null, growth: 15, rows: [] }, [NOTICE]]);
  const made_from = { answers: 1, inputs: {}, template: 'r0.1', configuration: { profile: '0'.repeat(64) } };
  const form = { as: 'update', seen: null, text: TEXTS.B, made_from, open_questions: [] };
  for (const work of [() => prompt({}, 'B'), () => check('x', { name: 'B' }), () => putChunk('B', form)])
    assert.deepEqual((await refused(work)).slice(0, 2), [422, 'not_loaded']);
});
