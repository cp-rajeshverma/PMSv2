// Reading the text of a document, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from './place.mjs';
import { DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const NOT_THERE = 'This document does not exist, or you cannot open it.';

/** RUN-001 with a vision. */
async function withVision(t) {
  const place = await runsOf(t);
  await place.started('One');
  const stage = stageOf(place);
  stage.save('A', '  First line\n\n\tSecond  line <b>&</b>\n');
  return { ...place, ...stage };
}

test('RUN-04, RULE-RUN-07: a document is read chunk by chunk in its order, with status and exactly the saved text, also when its run is not active', async (t) => {
  const { readDocument, save, set, started } = await withVision(t);
  save('C', 'Text C');
  set('A', 'validated');
  set('C', 'in_review');
  const read = async () => (await readDocument('RUN-001', DOCUMENT, { by: tom })).body.data;
  const wanted = {
    ...{ run: 'RUN-001', code: DOCUMENT, title: 'Vision', revision: 'r0.1' },
    chunks: [
      { code: 'A', title: '§1–§4', status: 'validated', text: '  First line\n\n\tSecond  line <b>&</b>\n' },
      { code: 'B', title: '§5–§7', status: 'not_started', text: null },
      { code: 'C', title: '§8–§9', status: 'in_review', text: 'Text C' },
    ],
  };
  assert.deepEqual(await read(), wanted);
  await started('Two', 'RUN-001');
  assert.deepEqual(await read(), wanted);
});

test('RUN-04: the newest text of every chunk counts, also one that was written in an earlier revision', async (t) => {
  const { readDocument, save } = await withVision(t);
  save('B', 'Early');
  save('A', 'Second', { as: 'revision' });
  save('A', 'Third', { as: 'revision' });
  const { data } = (await readDocument('RUN-001', DOCUMENT)).body;
  assert.equal(data.revision, 'r0.3');
  assert.deepEqual(
    data.chunks.map(({ text }) => text),
    ['Third', 'Early', null],
  );
});

test('BR-RUN-01: only the document of this run is read, with its own status', async (t) => {
  const { readDocument, save, set, started } = await withVision(t);
  save('A', 'A brief', { document: 'SDC-BRD-PROJECT', definition: definitionOf({ title: 'BRD', stage: 2 }) });
  set('A', 'validated', { document: 'SDC-BRD-PROJECT' });
  await started('Two', 'RUN-001');
  save('A', 'Elsewhere', { run: 'RUN-002' });
  set('A', 'in_review', { run: 'RUN-002' });
  const first = async (run, document) => {
    const { title, chunks } = (await readDocument(run, document)).body.data;
    return [title, chunks.length, chunks[0].status, chunks[0].text];
  };
  assert.deepEqual(await first('RUN-002', DOCUMENT), ['Vision', 3, 'in_review', 'Elsewhere']);
  assert.deepEqual(await first('RUN-001', 'SDC-BRD-PROJECT'), ['BRD', 3, 'validated', 'A brief']);
  assert.deepEqual((await first('RUN-001', DOCUMENT)).slice(2, 3), ['draft']);
});

test('S03-8: a document or run that does not exist, was deleted, or is of another project, answers 404', async (t) => {
  const { readDocument, create, approve, person, started, change } = await withVision(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  await started('Two', 'RUN-001');
  const messageOf = async (run, document = DOCUMENT, code = 'SDC') => {
    const { status, body } = await readDocument(run, document, { by: meera, code });
    assert.deepEqual([status, body.code], [404, 'not_found'], `${code} ${run} ${document}`);
    return body.message;
  };
  assert.equal(await messageOf('RUN-001', 'SDC-VISION-002'), NOT_THERE);
  assert.equal(await messageOf('RUN-002'), NOT_THERE); // it is only in the first run
  assert.equal(await messageOf('RUN-001', DOCUMENT, 'OTHER'), NOT_THERE);
  const NO_RUN = 'This run does not exist, or you cannot open it.';
  assert.equal(await messageOf('RUN-009'), NO_RUN);
  assert.equal(await messageOf('RUN-0001'), NO_RUN);
  for (const wrong of ['vision', 'SDC', 'SDC-VISION-001.md', '..%2F..%2Fsecret']) await messageOf('RUN-001', wrong);
  change((transaction) => transaction.run("UPDATE run SET deleted_at = 'x' WHERE number = 1"));
  assert.equal(await messageOf('RUN-001'), NO_RUN);
});

test('S05-2, S03-8: everybody with a role in the project reads its documents, and nobody else', async (t) => {
  const { readDocument, send, giveRole, projectId } = await withVision(t);
  giveRole(paul, 'sponsor', projectId('SDC'));
  for (const by of [meera, rajesh, tom, paul])
    assert.equal((await readDocument('RUN-001', DOCUMENT, { by })).status, 200);
  const hidden = await readDocument('RUN-001', DOCUMENT, { by: elena });
  const missing = await readDocument('RUN-001', DOCUMENT, { by: elena, code: 'NOPE' });
  assert.equal(hidden.status, 404);
  assert.deepEqual([hidden.body.code, hidden.body.message], [missing.body.code, missing.body.message]);
  assert.equal((await send('GET', `/projects/SDC/runs/RUN-001/documents/${DOCUMENT}`)).status, 401);
});

test('BR-RUN-05, RULE-RUN-10: without an active run, and in an archived project, documents are read, and reading changes nothing', async (t) => {
  const { readDocument, runs, person, setProject, everything } = await withVision(t);
  const read = async () => (await readDocument('RUN-001', DOCUMENT, { by: tom })).body.data.chunks[0].status;
  runs.deactivateRun(person(rajesh), 'SDC', 'RUN-001', { version: 1 });
  assert.equal(await read(), 'draft');
  setProject('is_active = 0');
  const before = everything();
  assert.equal(await read(), 'draft');
  assert.deepEqual(everything(), before);
});
