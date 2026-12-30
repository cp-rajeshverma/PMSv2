// What the module declares at its start, its tables, and what it does with all its rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { visionService } from '../02_code/sia/server/service.mjs';
import { answerOf, draftsOf, TEXTS } from './drafting.mjs';
import { answersOf, STAFFDESK, TABLES, visionOf } from './place.mjs';

const { meera } = PEOPLE;
const LATER = { section: '5', question: 'Secret question?', answer: 'Secret later answer' };

/** One for each action. A new action without one here fails the test. */
const TRIES = {
  vision_save: ({ put }) => put(STAFFDESK),
  vision_save_revision: ({ put }) => put({ ...STAFFDESK, as: 'revision' }),
  vision_take_over: async ({ put, started, takeOver }) => {
    await put(STAFFDESK);
    await started('Attempt 2', 'RUN-001');
    await takeOver('RUN-001', { run: 'RUN-002' });
  },
  vision_answer_later: async ({ put, addLater }) => {
    await put(STAFFDESK);
    await addLater(1, [LATER]);
  },
};

test('BR-ACT-01, BR-VIS-13: each declared action has a try, and gives an entry in the stage', async (t) => {
  const declared = [];
  const nothing = { declareFeatures() {}, onCustomerChange() {}, register() {} };
  const activity = { declare: (list) => declared.push(...list.map(({ action }) => action)) };
  visionService({ activity, access: nothing, projects: nothing, runs: nothing });
  assert.deepEqual(declared.sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    const place = await visionOf(t);
    await act(place);
    const entry = place.visionEntries().at(-1);
    assert.deepEqual(
      [entry.action, entry.area, entry.created_at, entry.created_by, entry.ram_type],
      [action, 'stage_0', '2026-12-27T10:00:00Z', PEOPLE.tom, null],
    );
  }
});

test('S06-4: answers, prompts and pasted texts are in no line of the server log and in no entry', async (t) => {
  const { put, save, addLater, prompt, check, takeOver, started, lines, database, years, refused, saveProject } =
    await visionOf(t);
  saveProject({ customer: 'AISMITH', description: 'Secret description' });
  const secret = answersOf({ Q01: 'Secret answer', Q02: 'Secret two' });
  await put({
    ...STAFFDESK,
    answers: secret,
    volumes: [{ ...STAFFDESK.volumes[0], what: 'Secret row', normal: 987_654 }],
  });
  await refused(() => put({ ...STAFFDESK, answers: secret }, { by: meera })); // a conflict
  await refused(() => put({ ...STAFFDESK, answers: answersOf({ Q01: `Secret${'x'.repeat(4000)}` }) }));
  await refused(() => put({ ...STAFFDESK, answers: answersOf({ Q02: null }) }));
  await save({ as: 'revision', answers: answersOf({ Q01: 'Secret third' }) });
  await addLater(2, [LATER]);
  await prompt();
  await check('Secret pasted text');
  await check('=== SIA QUESTIONS ===\n[{"section":"5","question":"Secret asked?"}]\n=== SIA END ===');
  await years(15, [987_654]);
  await started('Attempt 2', 'RUN-001');
  await takeOver('RUN-001', { run: 'RUN-002' });
  const entries = JSON.stringify(database.all("SELECT * FROM activity WHERE action LIKE 'vision_%'"));
  assert.ok(entries.length > 500 && lines.length > 8);
  for (const text of [entries, lines.join('')])
    assert.doesNotMatch(text, /secret|987654|987_654|SIA QUESTIONS|You help/i);
});

test('S06-4: texts of chunks, pasted answers and questions are in no line of the server log and in no entry', async (t) => {
  const { draft, checks, check, chunkForm, putChunk, refused, prompt, save, changeQuestion, lines, database, context } =
    await draftsOf(t);
  const text = TEXTS.B.replace('Salaries are ready faster', 'Secret goal');
  const question = { section: '5', question: 'Secret question?', answer: 'Secret answer' };
  await draft('B', { text, open_questions: [question] });
  await checks('B', answerOf(text, [{ section: '5', question: 'Secret asked?' }]), { kind: 'answer' });
  await check('Secret pasted text', { name: 'B' });
  await prompt({}, 'C');
  await refused(() => check(text, { kind: 'text', name: 'E' }));
  const form = await chunkForm('B', { text: text.replace('OBJ-02', 'Secret id') });
  await refused(() => putChunk('B', form));
  await refused(() => putChunk('B', { ...form, text: 'Secret'.repeat(20_000) }));
  await changeQuestion('OQ-001', { answer: 'Secret final answer', state: 'answered' });
  await save({ growth: 16, answers: STAFFDESK.answers.map((one) => ({ ...one, text: one.text && 'Secret' })) });
  await context();
  const entries = JSON.stringify(database.all('SELECT * FROM activity'));
  assert.ok(entries.includes('raised OQ-001') && entries.includes('Needs regeneration') && lines.length > 8);
  for (const list of [entries, lines.join('')]) assert.doesNotMatch(list, /secret|SIA TEXT|You write one part/i);
});

const AT = { created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' };
const draftOf = ({ id, org_id, project_id, run_id }) => ({
  ...{ id, org_id, project_id, run_id, chunk: 'A', input_version: 1, input_marks: '{}', template_revision: 1 },
  ...AT,
});

/** Two projects of AISMITH, each with a run that has a row in every table. */
async function filled(t) {
  const place = await visionOf(t);
  const { put, save, create, approve, person, started, visionRows, add } = place;
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  await put(STAFFDESK);
  await save({ as: 'revision' });
  await put(STAFFDESK, { code: 'OTHER', by: meera });
  for (const row of visionRows('vision_input')) add('vision_draft', draftOf(row));
  return place;
}

test('BR-PRJ-04, S04-4: with another customer org_id changes in every row of the project, and in nothing else', async (t) => {
  const { saveProject, visionRows, vision, change } = await filled(t);
  // Paul is of the earlier customer, and nobody of them can stay.
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [PEOPLE.paul]));
  const before = Object.fromEntries(TABLES.map((table) => [table, visionRows(table)]));
  const isMine = (row) => (row.input_id ?? row.id) === 1;
  saveProject({ description: 'x', customer: 'SOFTSMITH' });
  for (const table of TABLES) {
    assert.ok(before[table].some(isMine) && !before[table].every(isMine), table);
    assert.deepEqual(
      visionRows(table),
      before[table].map((row) => (isMine(row) ? { ...row, org_id: 1 } : row)),
      table,
    );
  }
  assert.deepEqual(vision.lostRows(), []);
});

test('BR-RUN-12: when a run is deleted its answers go in the same change, and those of others stay', async (t) => {
  const { runs, send, cookies, visionRows, started, everything } = await filled(t);
  await started('Attempt 2', 'RUN-001');
  const remove = () => send('DELETE', '/projects/SDC/runs/RUN-001?version=2', { cookie: cookies[PEOPLE.rajesh] });
  const before = everything();
  let isBroken = true;
  runs.register({
    remove() {
      if (isBroken) throw new Error('disk full');
    },
  });
  assert.equal((await remove()).status, 500);
  assert.deepEqual(everything(), before);
  isBroken = false;
  const others = TABLES.map((table) => visionRows(table).filter((row) => (row.input_id ?? row.id) !== 1));
  assert.equal((await remove()).status, 200);
  assert.deepEqual(TABLES.map(visionRows), others);
  assert.ok(others.every((rows) => rows.length === 1));
});

test('S04-2: every night the rows that point to nothing are named', async (t) => {
  const { vision, change } = await filled(t);
  assert.deepEqual(vision.lostRows(), []);
  const found = (...changes) => {
    let lost;
    const undo = new Error('undo');
    try {
      change((transaction) => {
        for (const sql of changes) transaction.run(sql);
        lost = vision.lostRows();
        throw undo;
      });
    } catch (error) {
      if (error !== undo) throw error;
    }
    return lost.map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  };
  for (const [table, column] of [
    ['vision_input', 'project_id'],
    ['vision_input', 'run_id'],
    ['vision_input', 'revision'],
    ['vision_draft', 'project_id'],
    ['vision_draft', 'run_id'],
    ['vision_input_revision', 'input_id'],
    ...TABLES.flatMap((name) => ['org_id', 'created_by', 'changed_by'].map((part) => [name, part])),
  ]) {
    const update = `UPDATE ${table} SET ${column} = 99 WHERE id = 1`;
    assert.deepEqual(found(update), [`${table}.${column} 1`]);
    assert.deepEqual(found(update, `UPDATE ${table} SET is_active = 0 WHERE id = 1`), [], table);
  }
  assert.deepEqual(found('UPDATE vision_input_revision SET changed_by = 99'), ['vision_input_revision.changed_by 3']);
  // The row of a deleted run stays, so its answers would never be found by the number alone.
  assert.deepEqual(found("UPDATE run SET deleted_at = 'x' WHERE id = 1"), [
    'vision_draft.run_id 1',
    'vision_input.run_id 1',
  ]);
});

test('S04-3: a run has its answers once, a revision its number, and a chunk what it was made from', async (t) => {
  const { add, visionRows } = await filled(t);
  for (const table of TABLES) {
    const { id: _, ...row } = visionRows(table)[0];
    assert.throws(() => add(table, row), /UNIQUE/, table);
  }
});

test('S07-2: what is read with each page and each save uses an index', async (t) => {
  const { database, visionRows } = await filled(t);
  const { findInput, earlierInput } = await import('../02_code/sia/server/store.mjs');
  const asked = [];
  const listening = { get: (sql, values) => asked.push([sql, values]) };
  findInput(listening, visionRows('vision_input')[0].run_id);
  earlierInput(listening, { project: 1, number: 2 });
  assert.equal(asked.length, 2);
  for (const [sql, values] of asked) {
    const steps = database.all(`EXPLAIN QUERY PLAN ${sql}`, values).map(({ detail }) => detail);
    assert.ok(steps.length >= 2);
    for (const step of steps) assert.match(step, /^SEARCH .* USING .*INDEX/, steps.join('\n'));
  }
});
