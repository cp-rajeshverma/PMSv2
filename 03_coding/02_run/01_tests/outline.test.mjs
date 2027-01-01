// A document whose list of chunks can change (RULE-DIS-26): the plan of the journeys hands its list over with each save. What a
// chunk was in an earlier revision stays there.
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { test } from 'node:test';
import { lastTime } from '../../00_foundation/02_code/packages/jobs.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { filesOf } from './filing.mjs';
import { publishesOf } from './publishing.mjs';
import { definitionOf } from './stage.mjs';

const { rajesh, tom } = PEOPLE;
const [JOURNEYS, MOCKUPS] = ['SDC-UXJ-001', 'SDC-MOCKUP-001'];
const NO_TEXT = '*This part has no text yet.*';
const PLAN = { code: 'PLAN', title: 'Plan' };
const [FIRST, SECOND, THIRD] = [
  { code: 'UJ-01', title: 'Apply for leave' },
  { code: 'UJ-02', title: 'Decide about a request' },
  { code: 'UJ-03', title: 'Get a payslip' },
];
const definition = definitionOf({ type: 'journeys', title: 'Journeys and screens', stage: 1, chunks: [PLAN] });

/** The run of filesOf with a stage that saves a plan. Every list has the plan first. */
async function plansOf(t) {
  const place = await filesOf(t);
  const { runs, person, save, database, rows, get, set } = place;
  const where = { document: JOURNEYS, definition };
  /** Saves the plan with these journeys behind it. */
  const plan = (text, journeys, { by = rajesh, as = 'update', page, more = () => {} } = {}) => {
    const { code, ...shown } = page ?? place.open('PLAN', { document: JOURNEYS });
    return runs.change((transaction) => {
      const given = { ...shown, text, as, definition, chunks: [PLAN, ...journeys] };
      const saved = runs.saveChunk(transaction, person(by, 'Project admin'), code, given);
      more(transaction);
      return saved;
    });
  };
  const journey = (code, text, given) => save(code, text, { ...where, ...given });
  const status = (code, name, given) => set(code, name, { document: JOURNEYS, ...given });
  const states = (document = JOURNEYS) =>
    runs.chunkStates('SDC', 'RUN-001', document).map(({ chunk, status: now }) => `${chunk} ${now}`);
  const revision = (document = JOURNEYS) =>
    database.get('SELECT revision FROM document WHERE code = ?', [document]).revision;
  const outline = () =>
    rows('document_outline').map((row) => [row.revision, JSON.parse(row.chunks).map(({ code }) => code)]);
  const fileOf = (name) => place.read({ document: JOURNEYS, revision: name });
  const documentOf = async (code) => (await get('/RUN-001')).body.data.documents.find((one) => one.code === code);
  return { ...place, plan, journey, status, states, revision, outline, fileOf, documentOf };
}
/** The chunks that a file has: "UJ-01: Apply for leave". */
const headings = (file) => [...file.matchAll(/^## (.*)$/gm)].map((match) => match[1]);

test('RULE-DIS-26: the first save makes the document with the whole list, and keeps the list of its revision', async (t) => {
  const { plan, states, outline, rows } = await plansOf(t);
  plan('The plan', [FIRST, SECOND]);
  assert.deepEqual(states(), ['PLAN draft', 'UJ-01 not_started', 'UJ-02 not_started']);
  assert.deepEqual(outline(), [[1, ['PLAN', 'UJ-01', 'UJ-02']]]);
  const [{ id: _id, chunks, ...row }] = rows('document_outline');
  assert.deepEqual(JSON.parse(chunks), [PLAN, FIRST, SECOND]);
  const at = rows('document')[0].created_at;
  const common = { created_at: at, created_by: rajesh, changed_at: at, changed_by: rajesh };
  assert.deepEqual(row, { org_id: 2, document_id: rows('document')[0].id, revision: 1, is_active: 1, ...common });
});

test('RULE-DIS-26: a chunk comes, gets another title or place, or leaves, and the others keep text, status and version', async (t) => {
  const { plan, journey, status, states, outline, rows, documentOf, readDocument, compare, started } = await plansOf(t);
  plan('One', [FIRST, SECOND]);
  journey('UJ-01', 'First text');
  journey('UJ-02', 'Second text');
  status('UJ-01', 'in_review');
  const before = rows('document_chunk').find(({ code }) => code === 'UJ-01');
  plan('Two', [THIRD, { ...FIRST, title: 'Ask for leave' }]);
  assert.deepEqual(states(), ['PLAN draft', 'UJ-03 not_started', 'UJ-01 in_review']);
  const after = rows('document_chunk').find(({ code }) => code === 'UJ-01');
  assert.deepEqual([after.title, after.position, after.version], ['Ask for leave', 3, before.version]);
  assert.deepEqual(outline(), [[1, ['PLAN', 'UJ-03', 'UJ-01']]]); // nothing is validated, so the revision stays
  // No page, count or document has the one that left. Its text stays.
  const shown = await documentOf(JOURNEYS);
  assert.deepEqual(
    shown.chunks.map(({ code, title }) => `${code} ${title}`),
    ['PLAN Plan', 'UJ-03 Get a payslip', 'UJ-01 Ask for leave'],
  );
  const { chunks } = (await readDocument('RUN-001', JOURNEYS)).body.data;
  assert.deepEqual(
    chunks.map(({ code, text }) => [code, text]),
    [
      ['PLAN', 'Two'],
      ['UJ-03', null],
      ['UJ-01', 'First text'],
    ],
  );
  assert.ok(rows('chunk_text').some(({ text }) => text === 'Second text'));
  await started('Another one', 'RUN-001');
  const { documents } = (await compare('RUN-001/RUN-002')).body.data;
  assert.deepEqual(
    documents.flatMap((one) => one.chunks.map(({ code }) => code)),
    ['PLAN', 'UJ-03', 'UJ-01'],
  );
  assert.equal((await compare('RUN-001/RUN-002', { chunk: `${JOURNEYS}/UJ-02` })).status, 404);
});

test('RULE-DIS-26: a chunk that left counts nowhere, and can neither be read nor saved', async (t) => {
  const { plan, journey, open, saveIn, get, runs, refused, database } = await plansOf(t);
  plan('One', [FIRST, SECOND]);
  journey('UJ-02', 'Second text');
  const page = open('UJ-02', { document: JOURNEYS });
  plan('Two', [FIRST]);
  const progress = (await get('')).body.data[0].progress;
  assert.deepEqual([progress.chunks, progress.documents], [2, 1]);
  assert.throws(() => open('UJ-02', { document: JOURNEYS }), { status: 404 });
  const late = await refused(async () => {
    try {
      saveIn(page, 'Late text', { definition });
    } catch ({ status, code, message }) {
      return { status, body: { code, message, request: 'req-1' } };
    }
  });
  assert.equal(late[0], 404);
  assert.equal(database.get("SELECT is_active FROM document_chunk WHERE code = 'UJ-02'").is_active, 0);
  assert.deepEqual(runs.lostRows(), []);
});

test('RULE-DIS-26, RULE-DIS-45: a chunk that comes back has its text, and needs regeneration with a reason', async (t) => {
  const { plan, journey, status, states, runs, database } = await plansOf(t);
  plan('One', [FIRST, SECOND, THIRD]);
  journey('UJ-02', 'Second text');
  status('UJ-02', 'validated');
  plan('Two', [FIRST]);
  plan('Three', [SECOND, FIRST, THIRD]);
  assert.deepEqual(states(), ['PLAN draft', 'UJ-02 needs_regeneration', 'UJ-01 not_started', 'UJ-03 not_started']);
  const back = runs.readChunk('SDC', 'RUN-001', JOURNEYS, 'UJ-02');
  assert.deepEqual([back.text, back.locked], ['Second text', true]);
  assert.match(back.reason, /^This part was not in the document for a while/);
  const entries = () =>
    database.all("SELECT created_by, reason FROM activity WHERE action = 'chunk_needs_regeneration'");
  assert.deepEqual(
    entries().map((row) => [row.created_by, row.reason]), // SIA did it by itself
    [[null, back.reason]],
  );
  // One that needed it already keeps its first reason.
  plan('Four', [FIRST]);
  plan('Five', [FIRST, SECOND]);
  assert.equal(runs.readChunk('SDC', 'RUN-001', JOURNEYS, 'UJ-02').reason, back.reason);
  assert.equal(entries().length, 1);
});

test('RULE-DIS-26, GEN-06: with a validated text another list starts the next revision, and the same list does not', async (t) => {
  const { plan, journey, status, revision, outline, runs } = await plansOf(t);
  plan('One', [FIRST, SECOND]);
  journey('UJ-01', 'First text');
  plan('Two', [FIRST, SECOND, THIRD]);
  assert.equal(revision(), 1); // nothing is validated yet
  status('UJ-01', 'validated');
  plan('Three', [FIRST, SECOND, THIRD]);
  assert.equal(revision(), 1);
  const look = (...journeys) => runs.chunksAfter('SDC', 'RUN-001', JOURNEYS, [PLAN, ...journeys]);
  assert.deepEqual(look(FIRST, SECOND, THIRD), { changes: [], startsRevision: false });
  assert.deepEqual(look(SECOND, FIRST, THIRD), { changes: [], startsRevision: true }); // another place
  assert.deepEqual(look(FIRST, { ...SECOND, title: 'Say yes or no' }, THIRD).startsRevision, true);
  assert.deepEqual(look(SECOND), {
    changes: [
      { chunk: 'UJ-01', change: 'leaves', hasText: true },
      { chunk: 'UJ-03', change: 'leaves', hasText: false },
    ],
    startsRevision: true,
  });
  plan('Four', [SECOND]);
  assert.equal(revision(), 2);
  assert.deepEqual(outline(), [
    [1, ['PLAN', 'UJ-01', 'UJ-02', 'UJ-03']],
    [2, ['PLAN', 'UJ-02']],
  ]);
  // Without a validated text in the current revision the next list stays in it.
  plan('Five', [SECOND, THIRD]);
  assert.equal(revision(), 2);
  assert.deepEqual(look(FIRST, SECOND, THIRD), {
    changes: [{ chunk: 'UJ-01', change: 'comes_back', hasText: true }],
    startsRevision: false,
  });
  assert.deepEqual(look(SECOND, { code: 'UJ-04', title: 'New' }).changes[0], {
    ...{ chunk: 'UJ-04', change: 'new', hasText: false },
  });
});

test('RULE-DIS-26, AD-5: the file of an earlier revision keeps its parts, also when the nightly job has to write it again', async (t) => {
  const { plan, journey, status, fileOf, runJobs, pathOf, later, now } = await plansOf(t);
  plan('Plan one', [FIRST, SECOND]);
  journey('UJ-01', 'First text');
  journey('UJ-02', 'Second text');
  status('UJ-02', 'validated');
  await runJobs();
  const first = fileOf('r0.1');
  plan('Plan two', [{ ...SECOND, title: 'Say yes or no' }, THIRD]);
  await runJobs();
  assert.deepEqual(headings(fileOf('r0.2')), ['PLAN: Plan', 'UJ-02: Say yes or no', 'UJ-03: Get a payslip']);
  assert.ok(fileOf('r0.2').includes('Second text') && fileOf('r0.2').includes(NO_TEXT));
  assert.equal(fileOf('r0.1'), first);
  rmSync(pathOf({ document: JOURNEYS }));
  const next = new Date(lastTime(4, now()));
  next.setDate(next.getDate() + 1);
  later((next - now()) / 60_000);
  await runJobs();
  assert.equal(fileOf('r0.1'), first);
  assert.deepEqual(headings(first), ['PLAN: Plan', 'UJ-01: Apply for leave', 'UJ-02: Decide about a request']);
});

test('RULE-DIS-26: with another list in the same revision its file is written again', async (t) => {
  const { plan, runs, fileOf, runJobs } = await plansOf(t);
  plan('One', [FIRST]);
  await runJobs();
  plan('One', [FIRST, THIRD]); // the same text
  await runJobs();
  assert.deepEqual(headings(fileOf('r0.1')), ['PLAN: Plan', 'UJ-01: Apply for leave', 'UJ-03: Get a payslip']);
  // AD-8: a list that changes without an entry of the one who caused it is taken back.
  const alone = (transaction) =>
    runs.setChunks(transaction, 'SDC', { run: 'RUN-001', document: JOURNEYS, chunks: [PLAN] });
  assert.throws(() => runs.change(alone), /AD-8/);
});

test('S03-4: a repeated save of the plan gets the saved state, and the list changes only once', async (t) => {
  const { plan, journey, open, everything, rows } = await plansOf(t);
  plan('One', [FIRST, SECOND]);
  journey('UJ-02', 'Second text');
  const page = open('PLAN', { document: JOURNEYS });
  let reached = 0;
  const more = () => {
    reached += 1;
  };
  const saved = plan('Two', [FIRST, THIRD], { page, more });
  const before = everything();
  assert.deepEqual(plan('Two', [FIRST, THIRD], { page, more }), saved);
  assert.deepEqual([everything(), reached], [before, 1]);
  // The same when the list started the next revision.
  const locked = await plansOf(t);
  locked.plan('One', [FIRST]);
  locked.status('PLAN', 'validated');
  const shown = locked.open('PLAN', { document: JOURNEYS });
  const again = locked.plan('Two', [FIRST, SECOND], { page: shown });
  assert.deepEqual([again.revision, locked.plan('Two', [FIRST, SECOND], { page: shown })], ['r0.2', again]);
  assert.ok(rows('document_outline').length === 1);
});

test('AD-9: who works on a journey while the plan starts another revision is told, and a new order alone disturbs nobody', async (t) => {
  const { plan, journey, status, open, saveIn } = await plansOf(t);
  plan('One', [FIRST, SECOND]);
  journey('UJ-01', 'First text');
  const page = open('UJ-01', { document: JOURNEYS });
  plan('Two', [SECOND, FIRST]);
  saveIn(page, 'Better text', { definition, by: tom });
  status('UJ-01', 'validated');
  const next = open('UJ-02', { document: JOURNEYS });
  plan('Three', [FIRST, SECOND]);
  assert.throws(() => saveIn(next, 'Second text', { definition, by: tom }), {
    status: 409,
    message: /^Rajesh V started r0\.2 of this document in the meantime/,
  });
});

test('RULE-DIS-26: the list of a document that another one decides follows in the same change, and only when it is there', async (t) => {
  const { plan, runs, states, revision, set, rows, open, person } = await plansOf(t);
  const screens = [
    { code: 'SCR-01', title: 'My requests' },
    { code: 'SCR-02', title: 'New request' },
  ];
  const follow = (chunks) => (transaction) =>
    runs.setChunks(transaction, 'SDC', { run: 'RUN-001', document: MOCKUPS, chunks });
  plan('One', [FIRST], { more: follow(screens) });
  assert.deepEqual(states(MOCKUPS), []);
  const mockups = definitionOf({ type: 'mockups', title: 'Mockups', stage: 1, position: 2, chunks: screens });
  runs.change((transaction) => {
    const { code, ...shown } = open('SCR-01', { document: MOCKUPS });
    const given = { ...shown, text: 'A mockup', as: 'update', definition: mockups, chunks: screens };
    runs.saveChunk(transaction, person(rajesh), code, given);
  });
  plan('Two', [FIRST], { more: follow([screens[1]]) });
  assert.deepEqual(states(MOCKUPS), ['SCR-02 not_started']);
  plan('Three', [FIRST], { more: follow(screens) });
  assert.deepEqual(states(MOCKUPS), ['SCR-01 needs_regeneration', 'SCR-02 not_started']);
  assert.equal(revision(MOCKUPS), 1);
  runs.change((transaction) => {
    const { code, ...shown } = open('SCR-01', { document: MOCKUPS });
    const given = { ...shown, text: 'Another mockup', as: 'update', definition: mockups, chunks: screens };
    runs.saveChunk(transaction, person(rajesh), code, given);
  });
  set('SCR-01', 'validated', { document: MOCKUPS });
  plan('Four', [FIRST], { more: follow([...screens].reverse()) });
  assert.equal(revision(MOCKUPS), 2);
  const row = rows('document').find(({ code }) => code === MOCKUPS);
  assert.equal(row.changed_by, null); // SIA started it, because of the plan
  // The same list writes nothing.
  const mockup = () => [rows('document').find(({ code }) => code === MOCKUPS), rows('document_outline').slice(1)];
  const before = mockup();
  plan('Five', [FIRST], { more: follow([...screens].reverse()) });
  assert.deepEqual(mockup(), before);
});

test('RULE-RUN-07: the list changes only while the run is active', async (t) => {
  const { plan, runs, started, refused } = await plansOf(t);
  plan('One', [FIRST]);
  await started('Another one', 'RUN-001');
  const late = () =>
    runs.change((transaction) =>
      runs.setChunks(transaction, 'SDC', { run: 'RUN-001', document: JOURNEYS, chunks: [PLAN] }),
    );
  const [status, code] = await refused(async () => {
    try {
      late();
    } catch (error) {
      return { status: error.status, body: { code: error.code, message: error.message, request: 'req-1' } };
    }
  });
  assert.deepEqual([status, code], [422, 'RULE-RUN-07']);
});

test('a wrong list is a mistake in the code of the stage, and nothing is saved', async (t) => {
  const { plan, save, runs, everything, open, person } = await plansOf(t);
  save('A', 'Text of the vision');
  plan('One', [FIRST]);
  const before = everything();
  const change = (document, chunks) => () =>
    runs.change((transaction) => runs.setChunks(transaction, 'SDC', { run: 'RUN-001', document, chunks }));
  for (const [chunks, part] of [
    [[], /a wrong part: chunks/],
    [[PLAN, FIRST, FIRST], /two chunks with the same code/],
    [[PLAN, { code: 'uj 1', title: 'x' }], /code of a chunk/],
    [[PLAN, { code: 'UJ-01', title: 'x'.repeat(201) }], /title of a chunk/],
  ])
    assert.throws(change(JOURNEYS, chunks), part);
  // The chunks of the vision never change, so its document has no list of its own.
  assert.throws(change('SDC-VISION-001', [{ code: 'A', title: 'x' }]), /has a fixed list of chunks/);
  // What is saved has to be in the list.
  assert.throws(() => {
    const { code, ...shown } = open('UJ-01', { document: JOURNEYS });
    const given = { ...shown, text: 'x', as: 'update', definition, chunks: [PLAN] };
    runs.change((transaction) => runs.saveChunk(transaction, person(rajesh), code, given));
  }, /the saved chunk is not in it/);
  assert.deepEqual(everything(), before);
});

test('RULE-DIS-26, RULE-RUN-13: a publish has only the chunks of now, in their order', async (t) => {
  const { runs, person, open, save, published, ofRam } = await publishesOf(t);
  const plan = (text, journeys) =>
    runs.change((transaction) => {
      const { code, ...shown } = open('PLAN', { document: JOURNEYS });
      const given = { ...shown, text, as: 'update', definition, chunks: [PLAN, ...journeys] };
      runs.saveChunk(transaction, person(rajesh), code, given);
    });
  plan('One', [FIRST, SECOND]);
  save('UJ-01', 'First text', { document: JOURNEYS, definition });
  save('UJ-02', 'Second text', { document: JOURNEYS, definition });
  plan('Two', [THIRD, SECOND]);
  await published();
  const { chunks } = (await ofRam()).documents.find(({ code }) => code === JOURNEYS);
  assert.deepEqual(
    chunks.map(({ code, text }) => [code, text]),
    [
      ['PLAN', 'Two'],
      ['UJ-03', null],
      ['UJ-02', 'Second text'],
    ],
  );
});
