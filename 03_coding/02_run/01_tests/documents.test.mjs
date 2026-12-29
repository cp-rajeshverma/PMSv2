// Documents and progress in the answers about runs, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from './place.mjs';
import { definitionOf, stageOf } from './stage.mjs';

const { tom } = PEOPLE;
const BRD = {
  document: 'SDC-BRD-PROJECT',
  definition: definitionOf({
    ...{ type: 'brd', title: 'BRD', stage: 2 },
    chunks: ['A', 'B', 'C', 'D'].map((code) => ({ code, title: `Part ${code}` })),
  }),
};

/** RUN-001 with two documents in every status, and RUN-002, active, with one document. RUN-003 would be empty. */
async function withDocuments(t) {
  const place = await runsOf(t);
  const stage = stageOf(place);
  const { save, set } = stage;
  await place.started('One');
  // The later stage first: the answer has the order of the stages.
  for (const chunk of ['A', 'B', 'C']) save(chunk, `Text ${chunk}`, BRD);
  set('A', 'in_review', BRD);
  set('C', 'validated', BRD);
  set('C', 'needs_regeneration', { ...BRD, by: null, reason: 'Journey UJ-02 changed.' });
  for (const chunk of ['A', 'B']) {
    save(chunk, `Text ${chunk}`);
    set(chunk, 'validated');
  }
  save('C', 'Text C', { as: 'revision' });
  set('C', 'in_review');
  set('C', 'rework', { reason: 'Too short.' });
  await place.started('Two', 'RUN-001');
  save('A', 'Other', { run: 'RUN-002' });
  set('A', 'validated', { run: 'RUN-002' });
  return { ...place, ...stage };
}

test('BR-RUN-06: the page of a run has its documents in order, with the status of every chunk', async (t) => {
  const { get } = await withDocuments(t);
  const { data } = (await get('/RUN-001', { by: tom })).body;
  const chunk = (code, title, status, reason = '') => ({ code, title, status, reason });
  assert.deepEqual(data.documents, [
    {
      ...{ code: 'SDC-VISION-001', type: 'vision', title: 'Vision', stage: 0, revision: 'r0.2', file: 'waiting' },
      chunks: [
        chunk('A', '§1–§4', 'validated'),
        chunk('B', '§5–§7', 'validated'),
        chunk('C', '§8–§9', 'rework', 'Too short.'),
      ],
    },
    {
      ...{ code: 'SDC-BRD-PROJECT', type: 'brd', title: 'BRD', stage: 2, revision: 'r0.1', file: 'waiting' },
      chunks: [
        chunk('A', 'Part A', 'in_review'),
        chunk('B', 'Part B', 'draft'),
        chunk('C', 'Part C', 'needs_regeneration', 'Journey UJ-02 changed.'),
        chunk('D', 'Part D', 'not_started'),
      ],
    },
  ]);
  assert.deepEqual([data.progress, data.not_validated], [{ documents: 2, chunks: 7, validated: 2 }, 4]);
  assert.equal(data.status, 'inactive'); // and still to be read (RULE-RUN-07)
  const second = (await get('/RUN-002')).body.data;
  assert.deepEqual([second.progress, second.not_validated], [{ documents: 1, chunks: 3, validated: 1 }, 0]);
  assert.deepEqual([second.changes, second.version], [2, 1]);
});

test('documents of the same stage have the order that their stage gave them', async (t) => {
  const place = await runsOf(t);
  await place.started('One');
  const { save } = stageOf(place);
  for (const [document, position] of [
    ['SDC-LAST', 3],
    ['SDC-FIRST', 1],
    ['SDC-MIDDLE', 2],
  ])
    save('A', 'Text', { document, definition: definitionOf({ position }) });
  const { documents } = (await place.get('/RUN-001')).body.data;
  assert.deepEqual(
    documents.map(({ code }) => code),
    ['SDC-FIRST', 'SDC-MIDDLE', 'SDC-LAST'],
  );
});

test('BR-RUN-06: documents and validated chunks of every run equal a count by hand', async (t) => {
  const { started, get, rows } = await withDocuments(t);
  await started('Three', 'RUN-002');
  /** One row after the other, without the query of the service. */
  const byHand = (number) => {
    const run = rows('run').find((row) => row.number === number);
    const documents = rows('document').filter((row) => row.run_id === run.id);
    const chunks = rows('document_chunk').filter((row) => documents.some(({ id }) => id === row.document_id));
    const validated = chunks.filter(({ status }) => status === 'validated');
    return { documents: documents.length, chunks: chunks.length, validated: validated.length };
  };
  const { data } = (await get('')).body;
  assert.deepEqual(
    data.map(({ run, progress }) => [run, progress]),
    [
      ['RUN-003', { documents: 0, chunks: 0, validated: 0 }],
      ['RUN-002', { documents: 1, chunks: 3, validated: 1 }],
      ['RUN-001', { documents: 2, chunks: 7, validated: 2 }],
    ],
  );
  for (const { run, progress } of data) {
    assert.deepEqual(progress, byHand(Number(run.slice(4))), run);
    assert.deepEqual((await get(`/${run}`)).body.data.progress, progress, run);
  }
});

test('the progress of a whole list is one query', async (t) => {
  const { runs, person, database, started } = await withDocuments(t);
  await started('Three', 'RUN-002');
  const { all, get } = database;
  let queries = 0;
  const counting = (read) => (sql, values) => {
    if (/\bdocument(_chunk)?\b/.test(sql)) queries += 1;
    return read(sql, values);
  };
  Object.assign(database, { all: counting(all), get: counting(get) });
  t.after(() => Object.assign(database, { all, get }));
  assert.equal(runs.listRuns(person(tom), 'SDC', { limit: 100 }).data.length, 3);
  assert.equal(queries, 1);
});

test('no file is written yet: no row, no job, and the page says that it is waiting', async (t) => {
  const { rows, database, get } = await withDocuments(t);
  assert.deepEqual(rows('document_file'), []);
  assert.deepEqual(database.all("SELECT kind FROM job WHERE kind LIKE '%file%' OR kind LIKE '%run%'"), []);
  const files = (await get('/RUN-001')).body.data.documents.map(({ file }) => file);
  assert.deepEqual(files, ['waiting', 'waiting']);
});
