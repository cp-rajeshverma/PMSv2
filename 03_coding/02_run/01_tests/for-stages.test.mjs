// What a stage gets from this module to show and to keep something of a run, besides its texts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { laterModules } from '../02_code/sia/server/later-modules.mjs';
import { deletesOf } from './deleting.mjs';
import { DOCUMENT, definitionOf, stageOf } from './stage.mjs';
import { switchesOf } from './switching.mjs';

test('RULE-RUN-07, BR-PRJ-11: a stage says the same about a run as its page, with the reason why nothing can be saved', async (t) => {
  const { runs, rows, projectId, get, switched, deactivate, step, setProject } = await switchesOf(t);
  const [first, second] = rows('run');
  const isAsPage = async (run, why) => {
    const place = runs.placeOf('SDC', run);
    assert.equal(place.why, why);
    assert.deepEqual(place.notices, (await get(`/${run}`)).body.data.notices);
    return place;
  };
  const project = { org_id: 2, project_id: projectId('SDC') };
  const active = await isAsPage('RUN-002', undefined);
  assert.deepEqual(active, { id: second.id, number: 2, ...project, why: undefined, notices: [] });
  const inactive = await isAsPage('RUN-001', 'RUN-001 is not the active run, so nothing can be saved.');
  assert.deepEqual([inactive.id, inactive.number, inactive.notices.length], [first.id, 1, 1]);
  await switched(deactivate, 'RUN-002');
  await isAsPage('RUN-002', 'No run is active, so nothing can be saved. A project admin can activate one.');
  assert.equal((await step('archive')).status, 200);
  const { notices } = await isAsPage('RUN-002', 'The project is archived. Restore it first.');
  assert.match(notices[0].text, /^This project is archived\./);
  setProject("is_active = 1, status = 'draft'");
  await isAsPage('RUN-002', 'The project is not approved yet.');
  assert.throws(() => runs.placeOf('SDC', 'RUN-009'), { status: 404 });
});

test('BR-RUN-12: what a later module keeps for a run goes in the change that deletes it, or the run stays', async (t) => {
  const { runs, deleted, remove, rows, everything } = await deletesOf(t);
  const got = [];
  let work = () => {
    throw new Error('disk full');
  };
  runs.register({ remove: (transaction, given) => work(transaction, given) });
  const { id } = rows('run')[0];
  assert.ok(runs.hasRun(id));
  for (const broken of [work, async () => {}]) {
    work = broken;
    const before = everything();
    assert.equal((await remove('RUN-001')).status, 500);
    assert.deepEqual(everything(), before);
  }
  work = (transaction, given) => {
    const { count } = transaction.get('SELECT count(*) AS count FROM document WHERE run_id = ?', [given.run]);
    got.push([given, count]);
  };
  await remove('RUN-002'); // active, so it is refused
  assert.deepEqual(got, []);
  await deleted('RUN-001');
  assert.deepEqual(got, [[{ run: id }, 1]]); // its own rows are still there then
  assert.deepEqual([runs.hasRun(id), runs.hasRun(99)], [false, false]);
});

test('S01-4: each part of a later module can be registered alone, and nothing else', () => {
  const parts = [];
  const later = laterModules({ parts: { add: (part) => parts.push(part) } });
  const publish = { name: 'notes' };
  later.register({ publish });
  later.register({ remove() {} });
  later.register({ publish, remove() {} });
  assert.deepEqual(parts, [publish, publish]);
  const page = { type: 'brd', address: ({ code, run, chunk }) => `#/${code}/${run}/${chunk}` };
  later.register({ page });
  later.register({ facts: ({ run }) => [{ name: 'Notes', value: String(run) }] });
  later.register({ facts: () => [] });
  assert.deepEqual(later.factsOf({ run: 3 }), [{ name: 'Notes', value: '3' }]);
  for (const wrong of [
    ...[{}, { remove: 'x' }, { page: {} }, { publish, tokens() {} }, { facts: 'x' }],
    ...[{ page }, { page: { type: 'brd' } }, { page: { address: page.address } }],
  ])
    assert.throws(() => later.register(wrong), /registered|has to be a function/);
  assert.equal(parts.length, 2);
  assert.equal(later.pageOf('brd', { code: 'SDC', run: 'RUN-001', chunk: 'A' }), '#/SDC/RUN-001/A');
  assert.equal(later.pageOf('other', {}), undefined);
});

test('BR-RUN-06: a chunk of the active run leads to the page of its stage, and one without a page does not', async (t) => {
  const place = await switchesOf(t, 1);
  const { get, started, switched, activate, deactivate } = place;
  const { save } = stageOf(place);
  save('A', 'One');
  save('A', 'Brief', {
    document: 'SDC-BRD-PROJECT',
    definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2 }),
  });
  const pages = async (run) =>
    (await get(`/${run}`)).body.data.documents.map(({ chunks }) => chunks.map(({ page }) => page ?? null));
  const none = [null, null, null];
  const all = [['A', 'B', 'C'].map((chunk) => `#/projects/SDC/runs/RUN-001/vision/${chunk}`), none];
  assert.deepEqual(await pages('RUN-001'), all);
  await started('Attempt 2', 'RUN-001');
  assert.deepEqual(await pages('RUN-001'), [none, none]);
  await switched(activate, 'RUN-001');
  assert.deepEqual(await pages('RUN-001'), all);
  await switched(deactivate, 'RUN-001');
  assert.deepEqual(await pages('RUN-001'), [none, none]);
});

test('S07-3: a stage gets how far its chunks are without their texts, also of an inactive run', async (t) => {
  const place = await switchesOf(t, 1);
  const { runs, started } = place;
  const { save, set } = stageOf(place);
  assert.deepEqual(runs.chunkStates('SDC', 'RUN-001', DOCUMENT), []);
  save('B', 'Goals', { as: 'revision' });
  set('B', 'needs_regeneration', { by: null, reason: 'Users changed.' });
  await started('Attempt 2', 'RUN-001');
  const state = (chunk, version, status, reason) => ({ chunk, revision: 'r0.1', version, status, reason });
  assert.deepEqual(runs.chunkStates('SDC', 'RUN-001', DOCUMENT), [
    state('A', 1, 'not_started', ''),
    state('B', 3, 'needs_regeneration', 'Users changed.'),
    state('C', 1, 'not_started', ''),
  ]);
  const { revision, version, status, reason } = runs.readChunk('SDC', 'RUN-001', DOCUMENT, 'B');
  assert.deepEqual(runs.chunkStates('SDC', 'RUN-001', DOCUMENT)[1], state('B', version, status, reason));
  assert.deepEqual([revision, runs.chunkStates('SDC', 'RUN-002', DOCUMENT)], ['r0.1', []]);
  assert.throws(() => runs.chunkStates('SDC', 'RUN-009', DOCUMENT), { status: 404 });
});

test('RULE-RUN-19: a later module learns the status of every run, also of a deleted one', async (t) => {
  const { runs, deleted } = await deletesOf(t);
  assert.deepEqual(runs.statusesOf('SDC'), [
    { number: 1, status: 'inactive' },
    { number: 2, status: 'active' },
  ]);
  await deleted('RUN-001');
  assert.deepEqual(runs.statusesOf('SDC'), [
    { number: 1, status: 'deleted' },
    { number: 2, status: 'active' },
  ]);
});

test('S07-3: a module that looks at a whole run gets every document with its chunks, and a page only in the active run', async (t) => {
  const place = await switchesOf(t, 1);
  const { runs, started, get } = place;
  const { save, set } = stageOf(place);
  assert.deepEqual([runs.documentsIn('SDC', 'RUN-001'), runs.activeRun('SDC')], [[], 'RUN-001']);
  save('A', 'Brief', {
    document: 'SDC-BRD-PROJECT',
    definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2 }),
  });
  save('B', 'Goals');
  set('B', 'needs_regeneration', { by: null, reason: 'Users changed.' });
  const [vision, brd] = runs.documentsIn('SDC', 'RUN-001');
  assert.deepEqual([brd.code, brd.type, brd.stage], ['SDC-BRD-PROJECT', 'brd', 2]);
  const { chunks, ...about } = vision;
  assert.deepEqual(about, { code: DOCUMENT, type: 'vision', title: 'Vision', stage: 0, revision: 'r0.1' });
  const page = '#/projects/SDC/runs/RUN-001/vision/B';
  const wanted = {
    code: 'B',
    title: '§5–§7',
    status: 'needs_regeneration',
    reason: 'Users changed.',
    version: 3,
    page,
  };
  assert.deepEqual(chunks[1], wanted);
  assert.ok(brd.chunks.every((chunk) => !('page' in chunk))); // its stage has none yet
  // The page of the run says the same.
  const shown = (await get('/RUN-001')).body.data.documents[0].chunks[1];
  const { version: _version, ...same } = wanted;
  assert.deepEqual(shown, same);
  await started('Attempt 2', 'RUN-001');
  assert.ok(runs.documentsIn('SDC', 'RUN-001').every((one) => one.chunks.every((chunk) => !('page' in chunk))));
  assert.deepEqual([runs.activeRun('SDC'), runs.documentsIn('SDC', 'RUN-002')], ['RUN-002', []]);
  assert.throws(() => runs.documentsIn('SDC', 'RUN-009'), { status: 404 });
});

test('BR-RUN-05: a decision that leaves the status as it is gets the chunk, or the refusal that a status would give', async (t) => {
  const place = await switchesOf(t, 1);
  const { runs, person, database, started } = place;
  const { save, set } = stageOf(place);
  save('A', 'One');
  const { version } = runs.readChunk('SDC', 'RUN-001', DOCUMENT, 'A');
  const where = { run: 'RUN-001', document: DOCUMENT, chunk: 'A', version, from: ['draft'] };
  const inChange = (given) => {
    let result;
    database.housekeeping((transaction) => {
      result = runs.requireChunk(transaction, person(3), 'SDC', { ...where, ...given });
    });
    return result;
  };
  const { run, ...chunk } = inChange();
  assert.deepEqual(chunk, {
    ...runs.readChunk('SDC', 'RUN-001', DOCUMENT, 'A'),
    type: 'vision',
    title: 'Vision',
    stage: 0,
  });
  assert.deepEqual([run.number, run.run, run.project.code], [1, 'RUN-001', 'SDC']);
  assert.throws(() => inChange({ version: 1 }), {
    status: 409,
    message: /^Rajesh V changed this chunk in the meantime/,
  });
  assert.throws(() => inChange({ chunk: 'B', version: 1 }), { status: 422, message: 'This chunk has no text yet.' });
  assert.throws(() => inChange({ chunk: 'Z' }), { status: 404 });
  assert.throws(() => inChange({ run: undefined }), /names the run/);
  const later = set('A', 'in_review').version;
  assert.throws(() => inChange({ version: later }), { status: 422, message: /with the status "In review"/ });
  await started('Attempt 2', 'RUN-001');
  assert.throws(() => inChange({ version: later }), { code: 'RULE-RUN-07' });
});

test('RULE-ACT-19: who sets a status can end both sentences about it', async (t) => {
  const place = await switchesOf(t, 1);
  const { runs, person, entries } = place;
  const { save } = stageOf(place);
  const { version } = save('A', 'One');
  const given = { run: 'RUN-001', document: DOCUMENT, chunk: 'A', status: 'validated', version };
  const ending = { text: 'as product owner', ramText: 'by the product owner' };
  runs.change((transaction) => runs.setStatus(transaction, person(2), 'SDC', { ...given, ending }));
  const { text, ram_text } = entries().at(-1);
  assert.deepEqual(
    [text, ram_text],
    ['validated Vision chunk A as product owner', 'Vision chunk A was validated by the product owner'],
  );
});
