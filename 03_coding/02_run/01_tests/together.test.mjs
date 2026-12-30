// What needs more than one part: switching a run, saving into it, reading its documents and publishing it.
import assert from 'node:assert/strict';

import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { LATER, NOT_ACTIVE, publishesOf } from './publishing.mjs';
import { asAnswer, DOCUMENT, stageOf } from './stage.mjs';
import { switchesOf } from './switching.mjs';

const { meera, rajesh, tom } = PEOPLE;
const DOCUMENT_TABLES = ['document', 'document_chunk', 'chunk_text'];

/** RUN-001 with A validated in r0.2 and B as a draft, and RUN-002, which took its place. */
async function workedOn(t) {
  const place = await switchesOf(t, 1);
  const stage = stageOf(place);
  stage.save('A', 'One');
  stage.save('A', 'Two', { as: 'revision' });
  stage.set('A', 'validated');
  stage.save('B', 'Three', { by: tom });
  return { ...place, stage };
}
/** What people see of the work in a run. Without the addresses of its chunks, which only the active run has. */
const workOf = async (get, run = 'RUN-001', by = rajesh) => {
  const { data } = (await get(`/${run}`, { by })).body;
  const { progress, not_validated, changes, configuration } = data;
  const documents = data.documents.map(({ chunks, ...document }) => ({
    ...document,
    chunks: chunks.map(({ page: _page, ...chunk }) => chunk),
  }));
  return { documents, progress, not_validated, changes, configuration };
};

test('BR-RUN-04: after deactivating and activating, documents and progress are as before, and the work goes on', async (t) => {
  const { stage, get, rows, activate, deactivate, switched, started } = await workedOn(t);
  const work = await workOf(get);
  assert.deepEqual([work.progress, work.not_validated], [{ documents: 1, chunks: 3, validated: 1 }, 1]);
  const texts = () => DOCUMENT_TABLES.map(rows);
  const before = texts();
  await switched(deactivate, 'RUN-001');
  assert.deepEqual(await workOf(get), work);
  await started('Another approach');
  stage.save('A', 'Elsewhere', { run: 'RUN-002' });
  await switched(activate, 'RUN-001');
  assert.deepEqual(await workOf(get), work);
  assert.equal((await get('/RUN-002')).body.data.progress.documents, 1);
  const ofFirst = texts().map((table, index) => table.slice(0, before[index].length));
  assert.deepEqual(ofFirst, before);
  // Where it stopped: A is locked, so its next text starts the next revision, and B goes on in it.
  assert.equal(stage.save('A', 'Four').revision, 'r0.3');
  assert.equal(stage.save('B', 'Five', { by: tom }).status, 'draft');
  assert.equal((await workOf(get)).changes, work.changes + 2);
});

test('BR-RUN-05, RULE-RUN-07: without an active run documents can be read, and nothing can be saved', async (t) => {
  const { stage, get, refused, deactivate, switched } = await workedOn(t);
  const work = await workOf(get);
  const page = stage.open('B');
  await switched(deactivate, 'RUN-001');
  for (const by of [rajesh, tom, meera]) assert.deepEqual(await workOf(get, 'RUN-001', by), work);
  assert.deepEqual(stage.open('B'), page);
  for (const work of [
    () => stage.saveIn(page, 'Typed meanwhile'),
    () => stage.saveIn(page, 'Typed meanwhile', { as: 'revision' }),
    () => stage.saveIn(stage.open('A', { document: 'SDC-BRD-PROJECT' }), 'A new document'),
    () => stage.setIn(page, 'validated'),
    () => stage.setIn(page, 'needs_regeneration', { by: null, reason: 'Vision changed.' }),
  ]) {
    const [status, code] = await refused(asAnswer(work));
    assert.deepEqual([status, code], [422, 'RULE-RUN-07']);
  }
});

test('RULE-RUN-08: what was typed while the run was switched can be saved once it is active again', async (t) => {
  const { stage, refused, activate, started, switched } = await workedOn(t);
  const page = stage.open('B');
  await started('Another approach', 'RUN-001');
  const [status, code] = await refused(asAnswer(() => stage.saveIn(page, 'Typed meanwhile')));
  assert.deepEqual([status, code], [422, 'RULE-RUN-07']);
  await switched(activate, 'RUN-001');
  const { text, revision } = stage.saveIn(page, 'Typed meanwhile');
  assert.deepEqual([text, revision], ['Typed meanwhile', page.seen.revision]);
});

test('RULE-RUN-10, BR-PRJ-11: a project is archived while somebody saves: the save counts whole or not at all', async (t) => {
  const { stage, step, get, refused, activeRuns, activate, switched, rows } = await workedOn(t);
  const page = stage.open('B');
  // The save is first, while the request to archive is on its way. It stays, and does not stop the archiving.
  const archiving = step('archive');
  const saved = stage.saveIn(page, 'Just in time');
  const work = await workOf(get);
  assert.equal((await archiving).status, 200);
  assert.deepEqual([activeRuns(), await workOf(get)], [[], work]);
  // Archiving was first: a page that is still open saves nothing.
  const late = { ...page, seen: { revision: saved.revision, version: saved.version } };
  const [status, code] = await refused(asAnswer(() => stage.saveIn(late, 'Too late')));
  assert.deepEqual([status, code], [422, 'RULE-PRJ-20']);
  assert.equal((await step('restore')).status, 200);
  assert.equal((await refused(asAnswer(() => stage.saveIn(late, 'Too late'))))[1], 'RULE-RUN-07');
  await switched(activate, 'RUN-001');
  assert.equal(stage.saveIn(late, 'Too late').text, 'Too late');
  assert.equal(rows('document').filter(({ code }) => code === DOCUMENT).length, 1);
});

test('RULE-RUN-09: a saved chunk does not stop anybody from switching the run, and no conflict names who saved', async (t) => {
  const { stage, get, deactivate, switched, refused } = await workedOn(t);
  const { version } = (await get('/RUN-001')).body.data;
  stage.save('C', 'Late', { by: tom });
  await switched(deactivate, 'RUN-001', { version });
  const [status, , message] = await refused(() => deactivate('RUN-001', { version, by: meera }));
  assert.deepEqual([status, message], [409, 'Rajesh V deactivated RUN-001 in the meantime, so nothing was done.']);
});

test('BR-RUN-14: the page of a run shows saving and switching together, the newest first', async (t) => {
  const { get, deactivate, switched } = await workedOn(t);
  await switched(deactivate, 'RUN-001');
  const { activity } = (await get('/RUN-001')).body.data;
  assert.deepEqual(
    activity.map(({ by, text }) => `${by} ${text}`),
    [
      'Rajesh V deactivated the run',
      'Tom Berg saved Vision chunk B in r0.2',
      'Rajesh V validated Vision chunk A',
      'Rajesh V saved Vision chunk A as the new revision r0.2',
      'Rajesh V saved Vision chunk A in r0.1',
      'Rajesh V started the run',
    ],
  );
});

test('RULE-RUN-13, RULE-RUN-07: RAM gets the text that people read at that moment, and reading goes on with the new one', async (t) => {
  const { save, set, accepted, runJobs, readDocument, ofRam } = await publishesOf(t, { text: 'One\n\n\ttwo' });
  set('A', 'validated');
  const read = async () => (await readDocument('RUN-001', DOCUMENT)).body.data;
  const published = await read();
  await accepted();
  save('A', 'Later');
  save('B', 'New');
  await runJobs();
  const [document] = (await ofRam()).documents;
  const asRead = document.chunks.map(({ code, title, status, text }) => ({ code, title, status, text }));
  assert.deepEqual([document.revision, asRead], [published.revision, published.chunks]);
  const now = await read();
  assert.deepEqual([now.revision, now.chunks.map(({ text }) => text)], ['r0.2', ['Later', 'New', null]]);
});

test('RULE-RUN-18, RULE-RUN-11: the notices of a run come in one order: its status, publishing, the configuration', async (t) => {
  const place = await publishesOf(t, { count: 2 });
  const { published, putLater, runJobs, said, change, deactivate, step, listNotices } = place;
  const isUnknown = async () => [(await said('RUN-001')).may_be_later, (await said('RUN-002')).may_be_later];
  await published();
  assert.deepEqual(await isUnknown(), [false, false]);
  await putLater(6);
  await runJobs(); // the next start
  assert.deepEqual(await isUnknown(), [true, true]);
  change((transaction) => transaction.run("UPDATE run_configuration SET mark = 'earlier' WHERE part = 'profile'"));
  const first = async (run) => (await said(run)).notices.map((text) => text.slice(0, 22));
  const [LATE, CHANGED] = [LATER.slice(0, 22), 'The configuration chan'];
  assert.deepEqual(await first('RUN-001'), [NOT_ACTIVE.slice(0, 22), LATE, CHANGED]);
  assert.deepEqual(await first('RUN-002'), [LATE, CHANGED]);
  await deactivate('RUN-002');
  assert.deepEqual(await first('RUN-002'), ['No run is active. Docu', LATE, CHANGED]);
  assert.equal((await step('archive')).status, 200);
  // Nobody can publish there, so nothing asks for it before the project is restored.
  assert.deepEqual(await first('RUN-002'), ['This project is archiv', CHANGED]);
  assert.equal((await listNotices()).length, 1);
  assert.equal((await step('restore')).status, 200);
  assert.deepEqual(await first('RUN-002'), ['No run is active. Docu', LATE, CHANGED]);
  assert.equal((await listNotices()).length, 2);
});

test('BR-RUN-13: somebody without a role in the project reads no document, also not of a published run', async (t) => {
  const { published, readDocument } = await publishesOf(t);
  await published();
  assert.equal((await readDocument('RUN-001', DOCUMENT, { by: PEOPLE.elena })).status, 404);
  assert.equal((await readDocument('RUN-001', DOCUMENT, { by: tom })).status, 200);
});

test('RUN-07, RULE-RUN-14, RULE-RUN-20: a comparison says which run RAM shows, also after a failed publish, and gives the texts of now', async (t) => {
  const place = await publishesOf(t, { count: 2, text: 'Published' });
  const { save, activate, switched, published, accepted, runJobs, allAttempts, compare, outside, ofRam } = place;
  const BOTH = 'RUN-001/RUN-002';
  const inRam = async () => {
    const { left, right } = (await compare(BOTH)).body.data;
    return [left.in_ram, right.in_ram];
  };
  assert.deepEqual(await inRam(), [false, false]);
  await accepted();
  assert.deepEqual(await inRam(), [false, false]); // it is on its way
  await runJobs();
  assert.deepEqual(await inRam(), [false, true]);

  save('A', 'Saved after that', { run: 'RUN-002' });
  assert.equal((await ofRam()).documents[0].chunks[0].text, 'Published');
  assert.equal((await compare(BOTH, { chunk: `${DOCUMENT}/A`, by: tom })).body.data.right, 'Saved after that');

  await switched(activate, 'RUN-001');
  save('A', 'The first');
  await move(outside('exchange'), outside('gone'));
  await accepted('RUN-001');
  await allAttempts();
  await move(outside('gone'), outside('exchange'));
  assert.deepEqual(await inRam(), [false, true]); // the failed one replaced nothing
  await published('RUN-001');
  assert.deepEqual(await inRam(), [true, false]);
});
