// Saving chunks and setting their status, as a stage does it. The rules are tested in the service (S09-3).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from './place.mjs';
import { asAnswer, DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const { meera, rajesh, tom } = PEOPLE;

/** SDC with the active run RUN-001 and a stage. said: what a refused save says, after it was seen to change nothing. */
async function withStage(t) {
  const place = await runsOf(t);
  await place.started('One');
  const stage = stageOf(place);
  const said = async (work) => (await place.refused(asAnswer(work))).slice(0, 3);
  const textsOf = () => place.rows('chunk_text').map((row) => [row.chunk_id, row.revision, row.text, row.is_locked]);
  return { ...place, ...stage, said, textsOf };
}
const HERE = 'RUN-001';
const changedMessage = (who, did = 'changed this chunk') => `${who} ${did} in the meantime, so nothing was done.`;

test('BR-RUN-01: the first save makes the document with all its chunks, and only one of them has a text', async (t) => {
  const { save, rows, open, runs } = await withStage(t);
  assert.equal(open('A').seen, null);
  const state = save('B', 'Goals');
  assert.deepEqual(state, {
    ...{ revision: 'r0.1', version: 2, status: 'draft', reason: '', text: 'Goals' },
    ...{ locked: false, built_with: runs.configurationMarks('SDC') },
    ...{ saved_at: '2026-12-27T10:00:00Z', saved_by: rajesh, text_revision: 'r0.1' },
  });
  const at = '2026-12-27T10:00:00Z';
  const stamp = { org_id: 2, is_active: 1, created_at: at, created_by: rajesh, changed_at: at, changed_by: rajesh };
  const run = { run_id: rows('run')[0].id };
  const vision = { code: DOCUMENT, stage: 0, type: 'vision', title: 'Vision', position: 1, revision: 1, version: 1 };
  assert.deepEqual(rows('document'), [{ id: 1, ...run, ...vision, ...stamp }]);
  const chunk = (id, code, title, status, version) => ({
    ...{ id, document_id: 1, code, title, position: id, status, status_reason: '', version, ...stamp },
  });
  assert.deepEqual(rows('document_chunk'), [
    chunk(1, 'A', '§1–§4', 'not_started', 1),
    chunk(2, 'B', '§5–§7', 'draft', 2),
    chunk(3, 'C', '§8–§9', 'not_started', 1),
  ]);
  const [{ same_mark, built_with, ...text }] = rows('chunk_text');
  assert.deepEqual(text, { id: 1, chunk_id: 2, revision: 1, text: 'Goals', is_locked: 0, version: 1, ...stamp });
  assert.match(same_mark, /^[0-9a-f]{64}$/);
  assert.deepEqual(Object.keys(JSON.parse(built_with)).sort(), ['packs', 'profile']);
  // Files come later: no row and no job says that there is one.
  assert.deepEqual(rows('document_file'), []);
});

test('BR-RUN-01: saving in one run changes nothing in another, also in the document with the same code', async (t) => {
  const { save, started, rows, set, runs } = await withStage(t);
  save('A', 'First attempt');
  save('B', 'Goals');
  await started('Two', HERE);
  const TABLES = ['run', 'document', 'document_chunk', 'chunk_text'];
  const before = TABLES.map(rows);
  assert.equal(runs.readChunk('SDC', 'RUN-002', DOCUMENT, 'A'), null);
  save('A', 'Second attempt', { run: 'RUN-002' });
  save('A', 'Better', { run: 'RUN-002', as: 'revision' });
  set('A', 'validated', { run: 'RUN-002' });
  const kept = TABLES.map((table, at) => rows(table).slice(0, before[at].length));
  const withoutSecond = (list) =>
    list.map((rowsOf, at) => (at === 0 ? rowsOf.filter((row) => row.number === 1) : rowsOf));
  assert.deepEqual(withoutSecond(kept), withoutSecond(before));
  assert.equal(runs.readChunk('SDC', HERE, DOCUMENT, 'A').text, 'First attempt');
  assert.equal(runs.readChunk('SDC', 'RUN-002', DOCUMENT, 'A').text, 'Better');
  save('A', 'Only here', { run: 'RUN-002', document: 'SDC-OTHER' });
  assert.equal(runs.readChunk('SDC', HERE, 'SDC-OTHER', 'A'), null);
});

test('BR-RUN-05, RULE-RUN-07: only the active run takes drafts and reviews', async (t) => {
  const { save, open, saveIn, setIn, said, started, change, runs } = await withStage(t);
  save('A', 'Text');
  const page = open('A');
  await started('Two', HERE);
  const inactive = [422, 'RULE-RUN-07', 'RUN-001 is not the active run, so nothing was saved.'];
  assert.deepEqual(await said(() => saveIn(page, 'More')), inactive);
  assert.deepEqual(await said(() => setIn(page, 'in_review')), inactive);
  assert.deepEqual(await said(() => setIn(page, 'needs_regeneration', { by: null, reason: 'x' })), inactive);
  assert.equal(runs.requireActive('SDC').run, 'RUN-002');
  // A page of a run without the document must not write into the run that is active by now.
  assert.deepEqual(await said(() => saveIn({ ...page, seen: null }, 'More')), inactive);
  // Without any active run, as deactivating will leave it.
  change((transaction) => transaction.run('UPDATE run SET is_active = 0'));
  assert.deepEqual(await said(() => saveIn(page, 'More')), inactive);
  const none = 'No run is active, so nothing can be saved. A project admin can activate one.';
  assert.deepEqual(await said(() => runs.requireActive('SDC')), [422, 'RULE-RUN-07', none]);
  assert.equal(open('A').seen.version, 2); // it can still be read
});

test('BR-RUN-04, RULE-RUN-08: a refused save loses nothing, and works with the same text when the run is active again', async (t) => {
  const { save, open, saveIn, set, said, started, change, rows } = await withStage(t);
  save('A', 'Text');
  set('A', 'validated');
  save('B', 'Other');
  const page = open('B');
  const before = [rows('document'), rows('document_chunk'), rows('chunk_text')];
  await started('Two', HERE);
  assert.equal((await said(() => saveIn(page, 'Typed meanwhile')))[1], 'RULE-RUN-07');
  // As activating will do it.
  change((transaction) => transaction.run('UPDATE run SET is_active = 2 - number, version = version + 1'));
  assert.deepEqual([rows('document'), rows('document_chunk'), rows('chunk_text')], before);
  assert.equal(saveIn(page, 'Typed meanwhile').text, 'Typed meanwhile');
});

test('BR-RUN-05, RULE-RUN-10: an archived project takes no save and no status, also while its run is still active', async (t) => {
  const { save, open, saveIn, setIn, said, setProject, runs } = await withStage(t);
  save('A', 'Text');
  const page = open('A');
  setProject('is_active = 0');
  const archived = [422, 'RULE-PRJ-20', 'The project is archived. Restore it first.'];
  assert.deepEqual(await said(() => saveIn(page, 'More')), archived);
  assert.deepEqual(await said(() => setIn(page, 'validated')), archived);
  assert.deepEqual(await said(() => runs.requireActive('SDC')), archived);
  assert.equal(open('A').seen.version, 2);
  setProject("is_active = 1, status = 'draft'");
  assert.equal((await said(() => saveIn(page, 'More')))[1], 'not_approved');
});

test('requireActive names the run for a stage', async (t) => {
  const { runs, rows, projectId } = await withStage(t);
  const project = { id: projectId('SDC'), org_id: 2, code: 'SDC' };
  assert.deepEqual(runs.requireActive('SDC', HERE), { id: rows('run')[0].id, number: 1, run: HERE, project });
});

test('GEN-06: "Save" writes into the current revision, "Save as revision" starts the next one', async (t) => {
  const { save, rows, textsOf, later } = await withStage(t);
  save('A', 'One');
  later(1);
  assert.equal(save('A', 'Two').revision, 'r0.1');
  assert.deepEqual(textsOf(), [[1, 1, 'Two', 0]]);
  const [text] = rows('chunk_text');
  assert.deepEqual([text.version, text.changed_at], [2, '2026-12-27T10:01:00Z']);
  assert.equal(rows('document')[0].version, 1);
  assert.equal(save('A', 'Three', { as: 'revision', by: meera }).revision, 'r0.2');
  assert.deepEqual(textsOf(), [
    [1, 1, 'Two', 0],
    [1, 2, 'Three', 0],
  ]);
  const [document] = rows('document');
  assert.deepEqual([document.revision, document.version, document.changed_by], [2, 2, meera]);
  // A chunk that did not change is not copied. Its first text in this revision gets a row of its own.
  save('B', 'Goals');
  assert.deepEqual(textsOf().at(-1), [2, 2, 'Goals', 0]);
});

test('GEN-06: a new document starts with r0.1, whichever button was used', async (t) => {
  const { save, textsOf } = await withStage(t);
  assert.equal(save('A', 'One', { as: 'revision' }).revision, 'r0.1');
  assert.deepEqual(textsOf(), [[1, 1, 'One', 0]]);
});

test('GEN-06: a validated text is locked and never changes, so the next save starts the next revision', async (t) => {
  const { save, set, rows, textsOf, runs } = await withStage(t);
  const locked = (chunk) => runs.readChunk('SDC', HERE, DOCUMENT, chunk).locked;
  save('A', 'One');
  save('B', 'Goals');
  assert.deepEqual([locked('A'), locked('B'), locked('C')], [false, false, false]);
  assert.equal(set('A', 'validated').status, 'validated');
  assert.deepEqual([locked('A'), locked('B')], [true, false]);
  // It stays locked when it needs regeneration, so this does not follow from the status.
  assert.equal(set('A', 'needs_regeneration', { by: null, reason: 'Goals changed.' }).locked, true);
  assert.deepEqual(textsOf(), [
    [1, 1, 'One', 1],
    [2, 1, 'Goals', 0],
  ]);
  const [first] = rows('chunk_text');
  // Another chunk of the same revision is not locked.
  assert.equal(save('B', 'More goals').revision, 'r0.1');
  assert.deepEqual(save('A', 'Two'), {
    ...{ revision: 'r0.2', version: 5, status: 'draft', reason: '', text: 'Two' },
    ...{ locked: false, built_with: runs.configurationMarks('SDC') },
    ...{ saved_at: '2026-12-27T10:00:00Z', saved_by: rajesh, text_revision: 'r0.2' },
  });
  assert.deepEqual(rows('chunk_text')[0], first);
  assert.equal(save('A', 'Three').revision, 'r0.2');
  // Locked in r0.2, and since then the text of A in r0.3 too, which is the same one.
  set('A', 'validated');
  save('B', 'Best goals', { as: 'revision' });
  assert.equal(save('A', 'Four').revision, 'r0.4');
  assert.deepEqual(textsOf(), [
    [1, 1, 'One', 1],
    [2, 1, 'More goals', 0],
    [1, 2, 'Three', 1],
    [2, 3, 'Best goals', 0],
    [1, 4, 'Four', 0],
  ]);
});

test('GEN-06: a text of an earlier revision that was validated in this one is locked in it too', async (t) => {
  const { save, set, textsOf } = await withStage(t);
  save('A', 'One');
  save('B', 'Goals', { as: 'revision' });
  assert.equal(set('A', 'validated').revision, 'r0.2');
  assert.equal(save('A', 'Two').revision, 'r0.3');
  assert.deepEqual(textsOf(), [
    [1, 1, 'One', 1],
    [2, 2, 'Goals', 0],
    [1, 3, 'Two', 0],
  ]);
});

test('GEN-06: sending for review locks nothing, so a correction stays in the same revision', async (t) => {
  const { save, set, textsOf } = await withStage(t);
  save('A', 'One');
  set('A', 'in_review');
  assert.equal(save('A', 'Two').revision, 'r0.1');
  set('A', 'in_review');
  set('A', 'rework', { reason: 'Too short.' });
  assert.equal(save('A', 'Three').revision, 'r0.1');
  assert.deepEqual(textsOf(), [[1, 1, 'Three', 0]]);
});

test('GEN-06: sent back or outdated after it was validated, a text stays locked', async (t) => {
  for (const [status, more] of [
    ['rework', { reason: 'Too short.' }],
    ['needs_regeneration', { by: null, reason: 'Vision changed.' }],
  ]) {
    const { save, set, textsOf } = await withStage(t);
    save('A', 'One');
    set('A', 'validated');
    assert.equal(set('A', status, more).reason, more.reason);
    assert.equal(save('A', 'Two').revision, 'r0.2');
    assert.deepEqual(textsOf()[0], [1, 1, 'One', 1], status);
  }
});

test('AD-9: a save on something outdated is refused with who changed it and when', async (t) => {
  const { save, open, saveIn, setIn, said, refused, later, set } = await withStage(t);
  save('A', 'One');
  save('B', 'Goals');
  const page = open('A');
  const other = open('B');
  later(5);
  save('A', 'By Meera', { by: meera });
  assert.deepEqual(await said(() => saveIn(page, 'Mine')), [409, 'changed', changedMessage('Meera Shah')]);
  assert.deepEqual(await said(() => saveIn(page, 'Mine', { by: meera })), [409, 'changed', changedMessage('You')]);
  assert.deepEqual(await said(() => setIn(page, 'validated')), [409, 'changed', changedMessage('Meera Shah')]);
  const { body } = await asAnswer(() => saveIn(page, 'Mine'))();
  assert.deepEqual(body.changed, { at: '2026-12-27T10:05:00Z', by: 'Meera Shah' });
  assert.equal((await refused(asAnswer(() => saveIn(page, 'Mine'))))[0], 409);
  // Somebody else started another revision with another chunk: the page named the wrong one beside its buttons.
  later(1);
  save('A', 'By Tom', { by: tom, as: 'revision' });
  assert.deepEqual(await said(() => saveIn(other, 'Mine')), [
    ...[409, 'changed', changedMessage('Tom Berg', 'started r0.2 of this document')],
  ]);
  assert.deepEqual((await asAnswer(() => saveIn(other, 'Mine'))()).body.changed, {
    ...{ at: '2026-12-27T10:06:00Z', by: 'Tom Berg' },
  });
  // A status is about the text of the chunk only.
  assert.equal(setIn(other, 'in_review').status, 'in_review');
  // SIA itself.
  const last = open('B');
  set('B', 'needs_regeneration', { by: null, reason: 'Vision changed.' });
  assert.deepEqual(await said(() => saveIn(last, 'Mine')), [409, 'changed', changedMessage('SIA')]);
  assert.equal((await asAnswer(() => saveIn(last, 'Mine'))()).body.changed.by, 'SIA');
});

test('AD-9: two people save a document for the first time at once, and only one succeeds', async (t) => {
  const { open, saveIn, said, rows, later } = await withStage(t);
  const [mine, same, other] = [open('A'), open('A'), open('B')];
  saveIn(mine, 'By Rajesh');
  later(1);
  const first = 'saved this document for the first time';
  const text = [409, 'changed', changedMessage('Rajesh V', first)];
  assert.deepEqual(await said(() => saveIn(same, 'By Meera', { by: meera })), text);
  assert.deepEqual(await said(() => saveIn(same, 'By Rajesh', { by: meera })), text);
  assert.deepEqual(await said(() => saveIn(other, 'By Meera', { by: meera })), text);
  assert.deepEqual(await said(() => saveIn(other, 'Goals')), [409, 'changed', changedMessage('You', first)]);
  const { body } = await asAnswer(() => saveIn(other, 'Goals', { by: meera }))();
  assert.deepEqual(body.changed, { at: '2026-12-27T10:00:00Z', by: 'Rajesh V' });
  assert.equal(rows('document').length, 1);
});

test('S03-4: a repeat of the last save gets the saved state, and writes nothing, also nothing of the stage', async (t) => {
  const { open, saveIn, everything, save, set } = await withStage(t);
  /** The answer is lost, and the same request comes again. */
  const twice = (page, text, more) => {
    const own = (transaction) => transaction.run("UPDATE run SET purpose = purpose || '.'");
    const first = saveIn(page, text, { ...more, own });
    const before = everything();
    assert.deepEqual(saveIn(page, text, { ...more, own }), first);
    assert.deepEqual(everything(), before);
    return first;
  };
  twice(open('A'), 'First'); // which made the document
  twice(open('A'), 'Second');
  assert.equal(twice(open('A'), 'Third', { as: 'revision' }).revision, 'r0.2');
  assert.equal(twice(open('C'), 'The first text of this chunk').revision, 'r0.2');
  set('A', 'validated');
  assert.equal(twice(open('A'), 'After the lock').revision, 'r0.3');
  // Meanwhile a colleague started a revision with another chunk.
  const page = open('A');
  const saved = saveIn(page, 'Mine');
  save('B', 'Goals', { by: meera, as: 'revision' });
  assert.deepEqual(saveIn(page, 'Mine'), { ...saved, revision: 'r0.4' });
});

test('S03-4: a repeat with "Save as revision" of a new document gets the saved state too', async (t) => {
  const { open, saveIn, everything } = await withStage(t);
  const page = open('A');
  const first = saveIn(page, 'First', { as: 'revision' });
  const before = everything();
  assert.deepEqual(saveIn(page, 'First', { as: 'revision' }), first);
  assert.deepEqual(everything(), before);
});

test('AD-9: what only looks like a repeat is a conflict', async (t) => {
  const { open, saveIn, said, save, setIn } = await withStage(t);
  save('A', 'One');
  const page = open('A');
  saveIn(page, 'Two');
  const mine = [409, 'changed', changedMessage('You')];
  assert.deepEqual(await said(() => saveIn(page, 'Other')), mine);
  assert.deepEqual(await said(() => saveIn(page, 'Two', { as: 'revision' })), mine);
  assert.deepEqual(await said(() => saveIn(page, 'Two', { by: meera })), [409, 'changed', changedMessage('Rajesh V')]);
  const marks = { ...page.built_with, packs: 'f'.repeat(64) };
  assert.deepEqual(await said(() => saveIn({ ...page, built_with: marks }, 'Two')), mine);
  // The last change was a status, and the page of before saves the text that is there.
  const before = open('A');
  setIn(before, 'in_review');
  assert.deepEqual(await said(() => saveIn(before, 'Two')), mine);
  // Two saves later.
  save('A', 'Three');
  save('A', 'Two');
  assert.deepEqual(await said(() => saveIn(page, 'Two')), mine);
});

test('S03-4: a repeat of a status by the same person gets the saved state, and writes nothing', async (t) => {
  const { save, open, setIn, everything, said } = await withStage(t);
  save('A', 'One');
  const page = open('A');
  const sent = setIn(page, 'in_review');
  const review = open('A');
  let before = everything();
  assert.deepEqual(setIn(page, 'in_review'), sent);
  assert.deepEqual(everything(), before);
  assert.equal((await said(() => setIn(page, 'in_review', { by: meera })))[0], 409);
  assert.equal((await said(() => setIn(page, 'validated')))[0], 409);
  const back = setIn(review, 'rework', { reason: 'Too short.' });
  before = everything();
  assert.deepEqual(setIn(review, 'rework', { reason: 'Too short.' }), back);
  assert.deepEqual(everything(), before);
  assert.equal((await said(() => setIn(review, 'rework', { reason: 'Too long.' })))[0], 409);
});

test('a stage that saves two chunks in one change is told, and nothing is saved', async (t) => {
  const { save, open, runs, person, everything } = await withStage(t);
  save('A', 'One');
  save('B', 'Goals');
  const inOneChange = (...works) =>
    runs.change((transaction) => {
      for (const work of works) work(transaction, person(rajesh), 'SDC');
    });
  const saving = (chunk) => {
    const { code: _code, ...page } = open(chunk);
    return (...given) => runs.saveChunk(...given, { ...page, text: 'Typed', as: 'update' });
  };
  const sending = (chunk) => {
    const { run, document, seen } = open(chunk);
    const given = { run, document, chunk, status: 'in_review', version: seen.version };
    return (...first) => runs.setStatus(...first, given);
  };
  const before = everything();
  // A repeat of the first would otherwise end the change, and the second text would be lost in silence.
  for (const works of [
    [saving('A'), saving('B')],
    [saving('A'), sending('B')],
    [sending('A'), saving('B')],
  ])
    assert.throws(() => inOneChange(...works), /one chunk in each change/);
  assert.deepEqual(everything(), before);
});

test('RULE-ACT-01: SIA marks other chunks in the change in which a person saves one, and a repeat does nothing twice', async (t) => {
  const { save, open, runs, person, rows, everything } = await withStage(t);
  for (const chunk of ['A', 'B', 'C']) save(chunk, 'One');
  const { code, ...page } = open('A');
  const saveAndMark = () =>
    runs.change((transaction) => {
      const saved = runs.saveChunk(transaction, person(rajesh), code, { ...page, text: 'Two', as: 'update' });
      for (const chunk of ['B', 'C']) {
        const given = { run: HERE, document: DOCUMENT, chunk, status: 'needs_regeneration', reason: 'A changed.' };
        runs.setStatus(transaction, null, code, {
          ...given,
          version: runs.readChunk(code, HERE, DOCUMENT, chunk).version,
        });
      }
      return saved;
    });
  const saved = saveAndMark();
  assert.deepEqual(
    rows('document_chunk').map(({ status }) => status),
    ['draft', 'needs_regeneration', 'needs_regeneration'],
  );
  const before = everything();
  assert.deepEqual(saveAndMark(), saved);
  assert.deepEqual(everything(), before);
});

test('BR-RUN-01: a stage that forgets to name the run of its page is told, and no other run gets the text', async (t) => {
  const { save, open, saveIn, setIn, started, everything } = await withStage(t);
  save('A', 'One');
  const page = { ...open('A'), run: undefined };
  await started('Two', HERE);
  save('A', 'Other', { run: 'RUN-002' });
  const before = everything();
  assert.throws(() => saveIn(page, 'Typed for RUN-001'), /names the run/);
  assert.throws(() => setIn(page, 'validated'), /names the run/);
  assert.deepEqual(everything(), before);
});

test('a status that makes no sense is refused', async (t) => {
  const { save, set, said, open, setIn } = await withStage(t);
  save('A', 'One');
  const status = async (chunk, wanted, more) => {
    const [code, id, text] = await said(() => set(chunk, wanted, more));
    assert.deepEqual([code, id], [422, 'wrong_status'], wanted);
    return text;
  };
  const back = { reason: 'Too short.' };
  const bySia = { by: null, reason: 'Vision changed.' };
  for (const [wanted, more] of [['in_review'], ['validated'], ['rework', back], ['needs_regeneration', bySia]])
    assert.equal(await status('B', wanted, more), 'This chunk has no text yet.');
  const not = (name) => `This is not possible for a chunk with the status "${name}".`;
  assert.equal(await status('A', 'rework', back), not('Draft'));
  set('A', 'in_review');
  assert.equal(await status('A', 'in_review'), not('In review'));
  set('A', 'validated');
  assert.equal(await status('A', 'validated', { by: meera }), not('Validated'));
  assert.equal(await status('A', 'in_review'), not('Validated'));
  set('A', 'rework', back);
  for (const [wanted, more] of [['in_review'], ['validated'], ['rework', back]])
    assert.equal(await status('A', wanted, more), not('Rework'));
  set('A', 'needs_regeneration', bySia);
  for (const [wanted, more] of [['in_review'], ['validated'], ['rework', back], ['needs_regeneration', bySia]])
    assert.equal(await status('A', wanted, more), not('Needs regeneration'));
  // What is wrong in the code of a stage is no answer for a person.
  const page = open('A');
  assert.throws(() => setIn(page, 'draft'), /cannot be set/);
  assert.throws(() => setIn(page, 'toString'), /cannot be set/);
  assert.throws(() => setIn(page, 'validated', { by: null }), /wrong side/);
  assert.throws(() => setIn(page, 'needs_regeneration', { reason: 'x' }), /wrong side/);
});

test('RULE-ACT-07: sending back and "Needs regeneration" need a reason, and the next save removes it', async (t) => {
  const { save, set, said, refused, rows } = await withStage(t);
  save('A', 'One');
  set('A', 'in_review');
  for (const reason of [undefined, '', ' \n\u200b '])
    assert.deepEqual(await said(() => set('A', 'rework', { reason })), [400, 'wrong_input', 'Say what has to change.']);
  assert.equal((await said(() => set('A', 'needs_regeneration', { by: null })))[0], 400);
  const [, , , fields] = await refused(asAnswer(() => set('A', 'rework', { reason: 'x'.repeat(1001) })));
  assert.deepEqual(fields, { reason: 'This has more than 1000 characters.' });
  assert.equal(set('A', 'rework', { reason: `  ${'x'.repeat(1000)} ` }).reason.length, 1000);
  save('A', 'Two');
  assert.deepEqual([rows('document_chunk')[0].status, rows('document_chunk')[0].status_reason], ['draft', '']);
});

test('BR-ACT-01, RULE-ACT-19, RULE-ACT-22: each change has one entry, with its stage and its type for RAM', async (t) => {
  const { save, set, entries, projectId } = await withStage(t);
  const count = entries().length;
  const definition = definitionOf({ stage: 2, type: 'brd', title: 'BRD' });
  const brd = { document: 'SDC-BRD-PROJECT', definition };
  save('B', 'One', { ...brd, by: tom });
  save('B', 'Two', brd);
  set('B', 'in_review', brd);
  set('B', 'rework', { ...brd, by: meera, reason: 'Too short.' });
  save('B', 'Three', { ...brd, as: 'revision' });
  set('B', 'validated', brd);
  save('B', 'Four', brd);
  set('B', 'needs_regeneration', { ...brd, by: null, reason: 'Journey UJ-02 changed.' });
  const added = entries().slice(count);
  const status = (before, after) => `["Status","${before}","${after}"]`;
  const about = (entry) => [entry.action, entry.user_name, entry.role, entry.text, entry.reason, entry.changed];
  const RAJESH = ['Rajesh V', 'Project admin'];
  assert.deepEqual(added.map(about), [
    [
      ...['chunk_save', 'Tom Berg', 'Team member', 'saved BRD chunk B in r0.1', ''],
      `[${status('Not started', 'Draft')}]`,
    ],
    ['chunk_save', ...RAJESH, 'saved BRD chunk B in r0.1', '', '[]'],
    ['chunk_send_for_review', ...RAJESH, 'sent BRD chunk B for review', '', `[${status('Draft', 'In review')}]`],
    [
      ...['chunk_send_back', 'Meera Shah', 'Platform admin', 'sent BRD chunk B back', 'Too short.'],
      `[${status('In review', 'Rework')}]`,
    ],
    [
      ...['chunk_save_revision', ...RAJESH, 'saved BRD chunk B as the new revision r0.2', ''],
      `[${status('Rework', 'Draft')},["Revision","r0.1","r0.2"]]`,
    ],
    ['chunk_validate', ...RAJESH, 'validated BRD chunk B', '', `[${status('Draft', 'Validated')}]`],
    [
      ...['chunk_save', ...RAJESH, 'saved BRD chunk B as the new revision r0.3', ''],
      `[${status('Validated', 'Draft')},["Revision","r0.2","r0.3"]]`,
    ],
    [
      ...['chunk_needs_regeneration', 'SIA', null, 'set BRD chunk B to Needs regeneration', 'Journey UJ-02 changed.'],
      `[${status('Draft', 'Needs regeneration')}]`,
    ],
  ]);
  const code = brd.document;
  assert.deepEqual(
    added.filter((entry) => entry.ram_type).map((entry) => [entry.ram_type, entry.ram_text, entry.ram_item_code]),
    [
      ['status_change', 'BRD chunk B went from Draft to In review', code],
      ['review', 'BRD chunk B was sent back', code],
      ['review', 'BRD chunk B was validated', code],
      ['status_change', 'BRD chunk B went from Draft to Needs regeneration', code],
    ],
  );
  for (const entry of added) {
    const place = [
      entry.area,
      entry.run_number,
      entry.project_id,
      entry.project_code,
      entry.item_kind,
      entry.item_code,
    ];
    assert.deepEqual(place, ['stage_2', 1, projectId('SDC'), 'SDC', 'document', code]);
    if (!entry.ram_type) assert.deepEqual([entry.ram_text, entry.ram_item_kind], [null, null]);
  }
});

test('every save and status counts as a change of the run, and nothing else of the run changes', async (t) => {
  const { save, set, rows, later, start } = await withStage(t);
  const [run] = rows('run');
  later(1);
  save('A', 'One', { by: meera });
  save('A', 'Two', { as: 'revision', by: meera });
  set('A', 'in_review');
  set('A', 'validated');
  set('A', 'needs_regeneration', { by: null, reason: 'x' });
  assert.deepEqual(rows('run'), [{ ...run, changes: 5 }]);
  // So whoever opened the dialog before the saves can still act on the run.
  assert.equal((await start('Next', HERE)).status, 201);
});

test('RULE-RUN-12: a text keeps the marks that its prompt was made with, whatever is saved in the project', async (t) => {
  const { save, open, saveIn, rows, runs, projects, later, database, person } = await withStage(t);
  const saveProject = (packs) => {
    later(1);
    const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
    const { profile } = projects.getProject(person(meera), 'SDC').data;
    projects.saveProject(person(meera), 'SDC', {
      version,
      save: 'update',
      profile: { ...profile, description: 'x', packs },
    });
  };
  const page = open('A'); // the prompt is made here
  assert.deepEqual(Object.keys(page.built_with), ['profile', 'packs']);
  saveProject(['dpdp']);
  const now = runs.configurationMarks('SDC');
  assert.notEqual(now.profile, page.built_with.profile);
  assert.notEqual(now.packs, page.built_with.packs);
  saveIn(page, 'From the earlier prompt');
  save('B', 'From a new prompt');
  const marks = () => rows('chunk_text').map(({ built_with }) => JSON.parse(built_with));
  assert.deepEqual(marks(), [page.built_with, now]);
  const before = rows('chunk_text');
  saveProject([]);
  assert.deepEqual(rows('chunk_text'), before);
  // Saved again with a new prompt.
  save('A', 'New');
  assert.deepEqual(marks(), [runs.configurationMarks('SDC'), now]);
});

test('RULE-RUN-12: a save that does not say what it was built with is refused', async (t) => {
  const { open, saveIn, said } = await withStage(t);
  const page = open('A');
  const mark = 'a'.repeat(64);
  const wrong = [undefined, null, {}, { profile: 'x' }, { profile: mark, other: mark }, { profile: null }, 'x'];
  for (const built_with of wrong) {
    const [status, code] = await said(() => saveIn({ ...page, built_with }, 'Text'));
    assert.deepEqual([status, code], [400, 'wrong_input'], JSON.stringify(built_with));
  }
  // A prompt from before an update that brought another part.
  assert.equal(saveIn({ ...page, built_with: { profile: mark } }, 'Text').status, 'draft');
});

test('RULE-RUN-21: texts that differ only in spaces and line breaks have the same mark, and others have not', async (t) => {
  const { save, rows } = await withStage(t);
  const markOf = (text) => {
    save('A', text);
    return rows('chunk_text')[0].same_mark;
  };
  const mark = markOf('# Goals\n\nSave  time.');
  for (const text of ['# Goals\r\nSave time.', ' # Goals Save\ttime. \n', '# Goals\n\n\n\nSave\u00a0time.'])
    assert.equal(markOf(text), mark, JSON.stringify(text));
  for (const text of ['# Goals\n\nSavetime.', '# Goals\n\nSave time', '# goals\n\nSave time.'])
    assert.notEqual(markOf(text), mark, JSON.stringify(text));
  assert.equal(markOf('Caf\u00e9'), markOf('Cafe\u0301'));
});

test('a text is kept as it was written, without what nobody can see', async (t) => {
  const { save, said } = await withStage(t);
  const markdown = '  - one  \n\tcode\n\n| a | b |\n';
  assert.equal(save('A', markdown).text, markdown);
  assert.equal(save('A', 'One\r\nTwo\rThree\u200b\u202e\u0000').text, 'One\nTwo\nThree');
  assert.equal(save('A', '<script>alert(1)</script>').text, '<script>alert(1)</script>');
  for (const text of ['', ' \n\t ', '\u200b'])
    assert.deepEqual(await said(() => save('A', text)), [400, 'wrong_input', 'There is no text to save.']);
});

test('S03-8: a chunk, document or run that is not there answers 404', async (t) => {
  const { save, saveIn, setIn, open, said, runs, create, approve, person, started } = await withStage(t);
  // In a new document too, which is then not made.
  assert.deepEqual((await said(() => save('Z', 'Text'))).slice(0, 2), [404, 'not_found']);
  save('A', 'One');
  const page = open('A');
  const missing = async (work) => assert.deepEqual((await said(work)).slice(0, 2), [404, 'not_found']);
  await missing(() => saveIn({ ...page, chunk: 'Z' }, 'Text'));
  await missing(() => saveIn({ ...page, document: 'SDC-OTHER' }, 'Text'));
  await missing(() => setIn({ ...page, chunk: 'Z' }, 'validated'));
  await missing(() => setIn({ ...page, document: 'SDC-OTHER' }, 'validated'));
  await missing(() => runs.readChunk('SDC', HERE, DOCUMENT, 'Z'));
  await missing(() => runs.readChunk('SDC', 'RUN-002', DOCUMENT, 'A'));
  // A run with the same number in another project has nothing of this one.
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  assert.equal(runs.readChunk('OTHER', HERE, DOCUMENT, 'A'), null);
  await missing(() => saveIn({ ...page, code: 'OTHER' }, 'Text'));
});

test('a document with a wrong definition is a mistake in the code of the stage, and nothing is saved', async (t) => {
  const { save, everything } = await withStage(t);
  const before = everything();
  const chunk = { code: 'A', title: 'Part' };
  for (const [part, more, document] of [
    ['code', {}, '../../x'],
    ['code', {}, 'SDC'],
    ['type', { type: '' }],
    ['title', { title: 'x'.repeat(201) }],
    ['title', { title: 'One\nTwo' }],
    ['title', { title: undefined }],
    ['stage', { stage: 9 }],
    ['stage', { stage: -1 }],
    ['stage', { stage: '2' }],
    ['position', { position: 0 }],
    ['chunks', { chunks: [] }],
    ['chunks', { chunks: undefined }],
    ['code of a chunk', { chunks: [chunk, { ...chunk, code: 'a' }] }],
    ['code of a chunk', { chunks: [chunk, { ...chunk, code: 'X'.repeat(21) }] }],
    ['title of a chunk', { chunks: [{ ...chunk, title: '' }] }],
    ['two chunks with the same code', { chunks: [chunk, chunk] }],
  ]) {
    const wrong = { message: new RegExp(`wrong part: ${part}$`) };
    assert.throws(() => save('A', 'Text', { document, definition: definitionOf(more) }), wrong, part);
  }
  assert.throws(() => save('A', 'Text', { definition: null }));
  assert.throws(() => save('A', 'Text', { as: 'other' }), /cannot be saved as/);
  assert.deepEqual(everything(), before);
  // The longest title still fits into every sentence of the activity log.
  const longest = { document: 'SDC-LONG', definition: definitionOf({ title: 'x'.repeat(200) }) };
  save('A', 'Text', longest);
});

test('every sentence has room for the longest title and code', async (t) => {
  const { save, set } = await withStage(t);
  const code = 'X'.repeat(20);
  const definition = definitionOf({ title: 'x'.repeat(200), chunks: [{ code, title: 'Part' }] });
  const at = { document: 'SDC-LONG', definition };
  save(code, 'One', at);
  save(code, 'Two', { ...at, as: 'revision' });
  set(code, 'in_review', at);
  set(code, 'validated', at);
  assert.equal(set(code, 'needs_regeneration', { ...at, by: null, reason: 'x' }).status, 'needs_regeneration');
});

test('AD-8: when the stage fails after a save or a status, nothing of it is left', async (t) => {
  const { save, runs, everything, open, person } = await withStage(t);
  save('A', 'One');
  const { code, ...page } = open('A');
  const before = everything();
  const failing = (work) => () =>
    runs.change((transaction) => {
      work(transaction);
      throw new Error('disk full');
    });
  const by = person(rajesh);
  const save2 = (transaction) => runs.saveChunk(transaction, by, code, { ...page, text: 'Two', as: 'revision' });
  assert.throws(failing(save2), /disk full/);
  const { seen, ...rest } = page;
  const given = { ...rest, version: seen.version, status: 'validated' };
  assert.throws(
    failing((transaction) => runs.setStatus(transaction, by, code, given)),
    /disk full/,
  );
  const unknown = { ...page, text: 'Two', as: 'update', seen: undefined };
  assert.throws(
    () => runs.change((transaction) => runs.saveChunk(transaction, by, code, unknown)),
    /what the page saw/,
  );
  assert.deepEqual(everything(), before);
});

test('S04-2: the rows of a saved document point to what is there, and belong to the customer of the project', async (t) => {
  const { save: saveText, runs, database } = await withStage(t);
  saveText('A', 'One');
  assert.deepEqual(runs.lostRows(), []);
  const orgs = database.all(
    'SELECT org_id FROM document UNION SELECT org_id FROM document_chunk UNION SELECT org_id FROM chunk_text',
  );
  assert.deepEqual(
    orgs.map(({ org_id }) => org_id),
    [2],
  );
});
