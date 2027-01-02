// What the module declares at its start, its tables, and what it does with all its rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runService } from '../02_code/sia/server/service.mjs';
import { runsOf, TABLES } from './place.mjs';
import { stageOf } from './stage.mjs';

/** An active run with a document that has a text in chunk A. */
async function withText(place) {
  await place.started('One');
  const stage = stageOf(place);
  stage.save('A', 'One');
  return stage;
}

async function publishIt(place) {
  await withText(place);
  const body = { version: 1, changes: 1, replaces: null };
  await place.send('POST', '/projects/SDC/runs/RUN-001/publish', { cookie: place.cookies[PEOPLE.rajesh], body });
}

/** One for each action. A new action without one here fails the test. */
const TRIES = {
  run_start: ({ started }) => started('One'),
  run_deactivate: async ({ started }) => {
    await started('One');
    await started('Two', 'RUN-001');
  },
  run_activate: async ({ started, send, cookies }) => {
    await started('One');
    await started('Two', 'RUN-001');
    const body = { version: 2, replaces: 'RUN-002' };
    await send('POST', '/projects/SDC/runs/RUN-001/activate', { cookie: cookies[PEOPLE.rajesh], body });
  },
  run_publish: (place) => publishIt(place),
  run_publish_fail: async (place) => {
    await publishIt(place);
    place.change((transaction) => transaction.run("DELETE FROM job WHERE kind = 'run_publish'"));
    await place.runJobs();
  },
  run_delete: async (place) => {
    await place.started('One');
    await place.started('Two', 'RUN-001');
    await place.send('DELETE', '/projects/SDC/runs/RUN-001?version=2', { cookie: place.cookies[PEOPLE.rajesh] });
  },
  chunk_save: (place) => withText(place),
  chunk_save_revision: async (place) => (await withText(place)).save('A', 'Two', { as: 'revision' }),
  chunk_send_for_review: async (place) => (await withText(place)).set('A', 'in_review'),
  chunk_validate: async (place) => (await withText(place)).set('A', 'validated'),
  chunk_send_back: async (place) => {
    const { set } = await withText(place);
    set('A', 'in_review');
    set('A', 'rework', { reason: 'Too short.' });
  },
  chunk_needs_regeneration: async (place) =>
    (await withText(place)).set('A', 'needs_regeneration', { by: null, reason: 'Vision changed.' }),
  question_raise: async (place) => {
    (await withText(place)).raise([{ section: '4', text: 'Who?', answer: '' }]);
  },
  question_update: async (place) => {
    (await withText(place)).raise([{ section: '4', text: 'Who?', answer: '' }]);
    await place.changeQuestion('OQ-001', { owner: 'Anil Rao' });
  },
  question_answer: async (place) => {
    (await withText(place)).raise([{ section: '4', text: 'Who?', answer: '' }]);
    await place.changeQuestion('OQ-001', { answer: 'Anil', state: 'answered' });
  },
};

test('BR-ACT-01, BR-RUN-14: each declared action has a try, and gives an entry', async (t) => {
  const { access, projects } = await runsOf(t);
  const declared = [];
  const activity = { declare: (list) => declared.push(...list.map(({ action }) => action)) };
  runService({ activity, access: { ...access, declareFeatures() {} }, projects });
  assert.deepEqual(declared.sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    const place = await runsOf(t);
    await act(place);
    assert.ok(
      place.entries().some((entry) => entry.action === action),
      action,
    );
  }
});

test('BR-RUN-13, BR-VIS-12: everybody in a project reads, only admins act on runs, and that cannot be changed', async (t) => {
  const { database, access } = await runsOf(t);
  const rows = database.all(
    `SELECT f.code, f.is_locked, r.code AS role FROM feature f JOIN role_feature_map m ON m.feature_id = f.id
     JOIN role r ON r.id = m.role_id WHERE f.module = '02_run' ORDER BY f.code, r.code`,
  );
  const features = Object.groupBy(rows, ({ code }) => code);
  const rolesOf = (code) => features[code].map(({ role }) => role);
  assert.deepEqual(Object.keys(features), [
    ...['question.update', 'run.activate', 'run.delete', 'run.publish', 'run.read', 'run.start'],
  ]);
  assert.deepEqual(rolesOf('run.read'), [...access.rolesInProject, 'platform_admin'].sort());
  for (const code of ['run.start', 'run.activate', 'run.publish', 'run.delete']) {
    assert.deepEqual(rolesOf(code), ['platform_admin', 'project_admin'], code);
    assert.ok(
      features[code].every(({ is_locked }) => is_locked === 1),
      code,
    );
  }
  assert.deepEqual(rolesOf('question.update'), [
    ...['business_analyst', 'platform_admin', 'product_owner', 'project_admin', 'sponsor', 'team_member'],
  ]);
  for (const code of ['run.read', 'question.update'])
    assert.ok(
      features[code].every(({ is_locked }) => is_locked === 0),
      code,
    );
});

const AT = { created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' };
/** One row in every table, all of the same run. n: makes it another one. */
const rowsOf = ({ org, project, run, n }) => ({
  document: { id: n, org_id: org, run_id: run, code: 'SDC-BRD', stage: 2, type: 'brd', title: 'BRD', position: 1 },
  document_chunk: { id: n, org_id: org, document_id: n, code: 'A', title: 'Part', position: 1 },
  document_outline: { id: n, org_id: org, document_id: n, revision: 1, chunks: '[]' },
  chunk_text: { id: n, org_id: org, chunk_id: n, revision: 1, text: 'x', same_mark: 'x', built_with: '{}' },
  document_file: { id: n, org_id: org, run_id: run, document_id: n, revision: 1, output_folder: 'd:\\x', path: 'a.md' },
  open_question: { id: n, org_id: org, run_id: run, document_id: n, number: 1, chunk: 'A', section: '4', text: 'Who?' },
  run_publish: { id: n, org_id: org, project_id: project, run_id: run, sequence: n, changes: 0, state: 'written' },
});

/** Two projects of AISMITH, each with a run and a row in every table. */
async function filled(t) {
  const place = await runsOf(t);
  const { started, create, approve, person, add, projectId, database } = place;
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(PEOPLE.meera, 'Platform admin'));
  approve('OTHER');
  await started('Here');
  await started('Again', 'RUN-001');
  await started('There', null, { by: PEOPLE.meera, code: 'OTHER' });
  for (const [n, code] of [
    [1, 'SDC'],
    [2, 'OTHER'],
  ]) {
    const project = projectId(code);
    const run = database.get('SELECT min(id) AS id FROM run WHERE project_id = ?', [project]).id;
    for (const [table, row] of Object.entries(rowsOf({ org: 2, project, run, n }))) add(table, { ...AT, ...row });
  }
  return place;
}

test('BR-PRJ-04, S04-4: with another customer org_id changes in every row of its runs, and in nothing else', async (t) => {
  const { save, rows, change, database, projectId, runs } = await filled(t);
  // The row of a deleted run belongs to the project too, and so does a file that waits for its removal.
  change((transaction) => {
    transaction.run("UPDATE run SET deleted_at = 'x' WHERE number = 1 AND project_id = ?", [projectId('SDC')]);
    transaction.run('UPDATE document_file SET is_active = 0, document_id = NULL WHERE id = 1');
  });
  const idsOf = (table) => {
    const ofRun = new Set(
      rows('run')
        .filter((row) => row.project_id === projectId('SDC'))
        .map(({ id }) => id),
    );
    if (table === 'run') return ofRun;
    const isHere = (row) => ('run_id' in row ? ofRun.has(row.run_id) : row.id === 1);
    return new Set(
      rows(table)
        .filter(isHere)
        .map(({ id }) => id),
    );
  };
  const before = Object.fromEntries(TABLES.map((table) => [table, rows(table)]));
  const mine = Object.fromEntries(TABLES.map((table) => [table, idsOf(table)]));
  save({ description: 'x', customer: 'SOFTSMITH' });
  for (const table of TABLES) {
    assert.ok(mine[table].size > 0 && mine[table].size < before[table].length, table);
    const wanted = before[table].map((row) => (mine[table].has(row.id) ? { ...row, org_id: 1 } : row));
    assert.deepEqual(rows(table), wanted, table);
  }
  assert.deepEqual(runs.lostRows(), []);
  assert.equal(database.get("SELECT org_id FROM project WHERE code = 'SDC'").org_id, 1);
});

test('BR-PRJ-04: when the rows of runs cannot change, the project keeps its customer', async (t) => {
  const { save, projects, everything } = await filled(t);
  projects.onCustomerChange(() => {
    throw new Error('disk full');
  });
  const before = everything();
  assert.throws(() => save({ description: 'x', customer: 'SOFTSMITH' }), /disk full/);
  assert.deepEqual(everything(), before);
});

test('S04-2: every night the rows of runs that point to nothing are named', async (t) => {
  const { runs, change } = await filled(t);
  assert.deepEqual(runs.lostRows(), []);
  const found = (...changes) => {
    let lost;
    const undo = new Error('undo');
    try {
      change((transaction) => {
        for (const sql of changes) transaction.run(sql);
        lost = runs.lostRows();
        throw undo;
      });
    } catch (error) {
      if (error !== undo) throw error;
    }
    return lost.map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  };
  assert.deepEqual(found('UPDATE run SET project_id = 99 WHERE id < 3'), ['run.project_id 2']);
  assert.deepEqual(found('UPDATE run SET created_by = 98, org_id = 97 WHERE id = 1'), [
    'run.created_by 1',
    'run.org_id 1',
  ]);
  for (const [table, column] of [
    ['run_publish', 'project_id'],
    ['run_configuration', 'run_id'],
    ['document', 'run_id'],
    ['document_chunk', 'document_id'],
    ['document_outline', 'document_id'],
    ['chunk_text', 'chunk_id'],
    ['open_question', 'run_id'],
    ['open_question', 'document_id'],
    ['document_file', 'run_id'],
    ['document_file', 'document_id'],
    ['run_publish', 'run_id'],
    ...TABLES.flatMap((name) => ['org_id', 'changed_by'].map((part) => [name, part])),
  ]) {
    const update = `UPDATE ${table} SET ${column} = 99 WHERE id = 1`;
    assert.deepEqual(found(update), [`${table}.${column} 1`]);
    if (table !== 'run') assert.deepEqual(found(update, `UPDATE ${table} SET is_active = 0 WHERE id = 1`), [], table);
  }
  // Its document is gone with the run, and the file waits for its removal. A job is removed after 30 days.
  assert.deepEqual(found('UPDATE document_file SET document_id = NULL', 'UPDATE run_publish SET job_id = 99'), []);
});

test('S04-3: what identifies a run and its parts is there once', async (t) => {
  const { add, database } = await filled(t);
  const run = { org_id: 2, project_id: 1, number: 1, purpose: 'x' };
  assert.throws(() => add('run', run), /UNIQUE/);
  const part = { org_id: 2, run_id: 1, part: 'packs', shown: 'x', mark: 'x' };
  assert.throws(() => add('run_configuration', part), /UNIQUE/);
  const { project_id, run_id } = database.get('SELECT project_id, run_id FROM run_publish WHERE id = 1');
  for (const [table, row] of Object.entries(rowsOf({ org: 2, project: project_id, run: run_id, n: 1 })))
    assert.throws(() => add(table, { ...row, id: 50 }), /UNIQUE/, table);
});
