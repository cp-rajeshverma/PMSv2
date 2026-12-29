// What needs both, switching a run and saving into it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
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
/** What people see of the work in a run. */
const workOf = async (get, run = 'RUN-001', by = rajesh) => {
  const { documents, progress, not_validated, changes, configuration } = (await get(`/${run}`, { by })).body.data;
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
