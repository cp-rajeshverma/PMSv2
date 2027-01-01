// Starting a run, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import contract from '../02_code/sia/server/contract.json' with { type: 'json' };
import { runsOf } from './place.mjs';
import { publishesOf } from './publishing.mjs';
import { DOCUMENT, stageOf } from './stage.mjs';

const { meera, rajesh, elena, tom } = PEOPLE;
const KEY = 'key-of-this-form-1';

test('BR-RUN-01, RULE-RUN-03, RULE-RUN-04: each run has its own number and row, and starts empty', async (t) => {
  const { started, rows, create, approve, person } = await runsOf(t);
  const first = await started('First attempt');
  const { data } = first;
  assert.deepEqual(
    [data.run, data.purpose, data.status, data.version, data.changes, data.active, data.started_by, data.started_at],
    ['RUN-001', 'First attempt', 'active', 1, 0, 'RUN-001', 'Rajesh V', '2026-12-27T10:00:00Z'],
  );
  assert.deepEqual([data.documents, data.progress], [[], { documents: 0, chunks: 0, validated: 0 }]);
  const [before] = rows('run');
  const second = await started('Second attempt', 'RUN-001');
  assert.deepEqual([second.data.run, second.data.documents], ['RUN-002', []]);
  const [kept] = rows('run');
  assert.deepEqual(
    [kept.id, kept.number, kept.purpose, kept.created_at],
    [before.id, 1, 'First attempt', before.created_at],
  );
  for (const table of ['document', 'document_chunk', 'chunk_text', 'document_file', 'run_publish'])
    assert.deepEqual(rows(table), [], table);
  // Counted for each project.
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  assert.equal((await started('Elsewhere', null, { by: meera, code: 'OTHER' })).data.run, 'RUN-001');
});

test('RULE-RUN-04: a new run takes over no document of the run that it replaces, or of an earlier one', async (t) => {
  const place = await runsOf(t);
  const { started, rows, runs } = place;
  const { save, set } = stageOf(place);
  const TABLES = ['document', 'document_chunk', 'chunk_text', 'document_file', 'run_publish'];
  await started('One');
  save('A', 'Of the first');
  set('A', 'validated');
  await started('Two', 'RUN-001');
  save('B', 'Of the second', { run: 'RUN-002' });
  const before = TABLES.map(rows);
  const { data } = await started('Three', 'RUN-002');
  assert.deepEqual([data.documents, data.progress.documents, data.changes], [[], 0, 0]);
  assert.deepEqual(TABLES.map(rows), before);
  for (const chunk of ['A', 'B']) assert.equal(runs.readChunk('SDC', 'RUN-003', DOCUMENT, chunk), null);
});

test('RULE-RUN-03: the number of a deleted run is never used again', async (t) => {
  const { started, change, get } = await runsOf(t);
  await started('One');
  await started('Two', 'RUN-001');
  // As deleting will leave the row.
  change((transaction) =>
    transaction.run("UPDATE run SET deleted_at = '2026-12-27T11:00:00Z', purpose = '', is_active = 0 WHERE number = 2"),
  );
  assert.equal((await started('Three')).data.run, 'RUN-003');
  assert.deepEqual(
    (await get('')).body.data.map(({ run }) => run),
    ['RUN-003', 'RUN-001'],
  );
  assert.equal((await get('/RUN-002')).status, 404);
});

test('BR-RUN-02, RULE-RUN-02: a run without a purpose, or with one that nobody can read, is refused', async (t) => {
  const { start, refused, started } = await runsOf(t);
  const need = 'Say what the run is for.';
  for (const purpose of ['', ' ', '   \u00a0 ', undefined])
    assert.deepEqual(
      [await refused(() => start(purpose))].map(([status, , , fields]) => [status, fields]),
      [[400, { purpose: need }]],
      JSON.stringify(purpose),
    );
  for (const [purpose, text] of [
    ['x'.repeat(201), /./],
    ['One\nTwo', /more than one line/],
    ['Shorter\u202echunks', /nobody can see/],
    ['...', /no letter and no number/],
  ]) {
    const [status, code, , fields] = await refused(() => start(purpose));
    assert.deepEqual([status, code, Object.keys(fields)], [400, 'wrong_input', ['purpose']], purpose);
    assert.match(fields.purpose, text);
  }
  assert.equal((await started('x'.repeat(200))).data.purpose.length, 200);
  assert.equal((await started('  Shorter   BRD chunks ', 'RUN-001')).data.purpose, 'Shorter BRD chunks');
});

test('RULE-RUN-02: the purpose is not changed later: only starting takes one, and nothing that happens to a run touches it', async (t) => {
  const takesPurpose = Object.entries(contract.operations).filter(([, { body = {} }]) => body.properties?.purpose);
  assert.deepEqual(
    takesPurpose.map(([name]) => name),
    ['startRun'],
  );
  const place = await publishesOf(t);
  const { started, activate, deactivate, switched, published, save, step, rows } = place;
  const purposes = () => rows('run').map(({ purpose }) => purpose);
  await published();
  await started('Second', 'RUN-001');
  await switched(activate, 'RUN-001');
  save('B', 'More');
  await switched(deactivate, 'RUN-001');
  assert.equal((await step('archive')).status, 200);
  assert.equal((await step('restore')).status, 200);
  assert.deepEqual(purposes(), ['Attempt 1', 'Second']);
});

test('RULE-RUN-01, BR-PRJ-11: a run starts only in an approved project, whoever asks', async (t) => {
  const { create, start, refused, setProject, get, person, started } = await runsOf(t);
  create({ code: 'NEW', title: 'New' }, person(meera, 'Platform admin'));
  const NOT_APPROVED = 'The project is not approved yet.';
  const ARCHIVED = 'The project is archived. Restore it first.';
  for (const [set, code, why] of [
    ['is_active = 1', 'not_approved', NOT_APPROVED],
    ["status = 'in_review'", 'not_approved', NOT_APPROVED],
    ["status = 'approved', is_active = 0", 'RULE-PRJ-20', ARCHIVED],
    ["status = 'draft', is_active = 0", 'RULE-PRJ-20', ARCHIVED],
  ]) {
    setProject(set, 'NEW');
    const answer = await refused(() => start('Too early', null, { by: meera, code: 'NEW' }));
    assert.deepEqual(answer.slice(0, 3), [422, code, why], set);
    const { status, body } = await get('', { by: meera, code: 'NEW' });
    assert.deepEqual([status, body.can.start], [200, { ok: false, why }], set);
  }
  setProject("status = 'approved', is_active = 1", 'NEW');
  assert.deepEqual((await get('', { by: meera, code: 'NEW' })).body.can.start, { ok: true });
  await started('Now', null, { by: meera, code: 'NEW' });
});

test('RULE-RUN-05: profile, packs and models in force at the start are kept, and no later change touches them', async (t) => {
  const { save, started, rows, get, later, database } = await runsOf(t);
  const given = { description: 'x', customer: 'AISMITH', packs: ['iso-27001', 'dpdp'] };
  save(given);
  const { data } = await started('With packs');
  const names = data.configuration.map(({ part, name, changed }) => [part, name, changed]);
  assert.deepEqual(names, [
    ['profile', 'Project profile', false],
    ['packs', 'Compliance packs', false],
    ['models', 'Models and routing', false],
  ]);
  const [profile, packs] = data.configuration;
  assert.deepEqual([profile.at_start, profile.now], ['r0.2, saved 27 Dec 2026', 'r0.2, saved 27 Dec 2026']);
  assert.match(packs.at_start, /^\S.* r0\.1, \S.* r0\.1$/); // in the order of the library
  const before = rows('run_configuration');
  assert.deepEqual(
    before.map(({ run_id, org_id, part, created_by }) => [run_id, org_id, part, created_by]),
    [
      [1, 2, 'profile', rajesh],
      [1, 2, 'packs', rajesh],
      [1, 2, 'models', rajesh],
    ],
  );
  later(1);
  save({ ...given, packs: ['dpdp'] }, { as: 'revision' });
  assert.deepEqual(rows('run_configuration'), before);
  const now = (await get('/RUN-001')).body.data.configuration;
  assert.deepEqual(
    now.map(({ at_start, changed }) => [at_start, changed]),
    [
      [profile.at_start, true],
      [packs.at_start, true],
      ['r0.1', false],
    ],
  );
  assert.equal(now[0].now, 'r0.3, saved 27 Dec 2026');
  assert.match(now[1].now, /^DPDP r0\.1$/);
  // The next run starts with what is true then.
  const next = (await started('Again', 'RUN-001')).data.configuration;
  assert.deepEqual(
    next.map(({ at_start, changed }) => [at_start, changed]),
    [
      ['r0.3, saved 27 Dec 2026', false],
      ['DPDP r0.1', false],
      ['r0.1', false],
    ],
  );
  // And the earlier one still says what it started with, not what this one did.
  const ofFirst = (await get('/RUN-001')).body.data.configuration;
  assert.deepEqual(
    ofFirst.map(({ at_start }) => at_start),
    [profile.at_start, packs.at_start, 'r0.1'],
  );
  assert.equal(database.get('SELECT count(*) AS n FROM run_configuration').n, 6);
});

test('RULE-RUN-05: a project without a pack says so', async (t) => {
  const { started } = await runsOf(t);
  const [, packs] = (await started('Without packs')).data.configuration;
  assert.deepEqual([packs.at_start, packs.now, packs.changed], ['None', 'None', false]);
});

test('BR-RUN-03, RULE-RUN-06, BR-RUN-14: starting deactivates the active run, and each of the two has its entry', async (t) => {
  const { started, rows, entries, later, activeRuns, projectId } = await runsOf(t);
  await started('One');
  const [first] = rows('run');
  const count = entries().length;
  later(5);
  const { data } = await started('Two', 'RUN-001', { by: meera });
  assert.deepEqual([data.run, data.status, data.active], ['RUN-002', 'active', 'RUN-002']);
  assert.deepEqual(activeRuns(), [2]);
  const at = '2026-12-27T10:05:00Z';
  assert.deepEqual(rows('run')[0], { ...first, is_active: 0, version: 2, changed_at: at, changed_by: meera });
  const added = entries().slice(count);
  const about = (entry) => [
    entry.action,
    entry.run_number,
    entry.text,
    entry.changed,
    entry.ram_text,
    entry.ram_item_code,
  ];
  assert.deepEqual(added.map(about), [
    [
      ...['run_deactivate', 1, 'deactivated the run, because RUN-002 was started'],
      ...['[["Status","Active","Inactive"]]', 'RUN-001 was deactivated', 'RUN-001'],
    ],
    ['run_start', 2, 'started the run', '[["Status","","Active"]]', 'RUN-002 was started', 'RUN-002'],
  ]);
  for (const entry of added)
    assert.deepEqual(
      [entry.user_name, entry.role, entry.created_at, entry.project_id, entry.project_code, entry.area, entry.ram_type],
      ['Meera Shah', 'Platform admin', at, projectId('SDC'), 'SDC', 'runs', 'status_change'],
    );
});

test('BR-RUN-03, RULE-RUN-06: a run of another project stays active', async (t) => {
  const { started, create, approve, person, activeRuns } = await runsOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('One');
  await started('There', null, { by: meera, code: 'OTHER' });
  assert.deepEqual([activeRuns('SDC'), activeRuns('OTHER')], [[1], [1]]);
});

test('BR-RUN-03, RULE-RUN-09: two starts at the same moment leave exactly one active run, and one person is told', async (t) => {
  const { start, activeRuns, rows, started } = await runsOf(t);
  await started('One');
  const answers = await Promise.all([start('By Rajesh', 'RUN-001'), start('By Meera', 'RUN-001', { by: meera })]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 409]);
  const [winner, loser] = answers[0].status === 201 ? ['Rajesh V', answers[1]] : ['Meera Shah', answers[0]];
  assert.equal(loser.body.code, 'changed');
  assert.equal(loser.body.message, `${winner} started RUN-002 in the meantime, so nothing was done.`);
  assert.deepEqual(loser.body.changed, { at: '2026-12-27T10:00:00Z', by: winner });
  assert.deepEqual(activeRuns(), [2]);
  assert.equal(rows('run').length, 2);
});

test('RULE-RUN-09: whoever saw another active run is told who changed it and when', async (t) => {
  const { start, started, refused, change, later } = await runsOf(t);
  const set = (sql) => change((transaction) => transaction.run(sql));
  await started('One');
  const message = async (replaces, by = tom) => {
    const [status, code, text] = await refused(() => start('Next', replaces, { by }));
    assert.deepEqual([status, code], [409, 'changed']);
    return text;
  };
  // The page thought that no run is active, or another one.
  assert.equal(await message(null, meera), 'Rajesh V started RUN-001 in the meantime, so nothing was done.');
  assert.equal(await message(null, rajesh), 'You started RUN-001 in the meantime, so nothing was done.');
  assert.equal(await message('RUN-002', meera), 'Rajesh V started RUN-001 in the meantime, so nothing was done.');
  // As activating and deactivating will leave the row.
  later(1);
  set("UPDATE run SET version = 3, changed_at = '2026-12-27T10:01:00Z', changed_by = 1");
  assert.equal(await message(null, rajesh), 'Meera Shah activated RUN-001 in the meantime, so nothing was done.');
  set('UPDATE run SET version = 4, is_active = 0');
  const { body } = await start('Next', 'RUN-001');
  assert.equal(body.message, 'Meera Shah deactivated RUN-001 in the meantime, so nothing was done.');
  assert.deepEqual(body.changed, { at: '2026-12-27T10:01:00Z', by: 'Meera Shah' });
  // A run that is not there, and another way to write a number.
  for (const code of ['RUN-009', 'RUN-0001'])
    assert.equal(await message(code, rajesh), `${code} is not active any more, so nothing was done.`);
  await started('Next');
});

test('S03-5: a repeat with the same request key makes no second run, and gets the first answer', async (t) => {
  const { start, rows, everything, refused, started } = await runsOf(t);
  const answers = await Promise.all([start('One', null, { key: KEY }), start('One', null, { key: KEY })]);
  assert.equal(answers[0].status, 201);
  assert.deepEqual(answers[1], answers[0]);
  assert.equal(rows('run').length, 1);
  await started('Two', 'RUN-001');
  const before = everything();
  // The answer was lost, and meanwhile another run was started.
  assert.deepEqual(await start('One', null, { key: KEY }), answers[0]);
  assert.deepEqual(everything(), before);
  const [status, code] = await refused(() => start('Other', null, { key: KEY }));
  assert.deepEqual([status, code], [422, 'request_key_used']);
});

test('BR-RUN-13: a team member and everybody without a role in the project are refused', async (t) => {
  const { start, refused, get, send, cookies } = await runsOf(t);
  const statusOf = async (by) => (await refused(() => start('Mine', null, { by })))[0];
  assert.deepEqual([await statusOf(tom), await statusOf(elena)], [403, 404]);
  const body = { purpose: 'Mine', replaces: null };
  const without = (more) => refused(() => send('POST', '/projects/SDC/runs', { body, ...more }));
  assert.equal((await without({ key: KEY }))[0], 401);
  assert.equal((await without({ cookie: cookies[rajesh] }))[0], 400); // no request key
  assert.deepEqual((await get('', { by: tom })).body.can.start, {
    ok: false,
    why: 'Ask a project admin to start a run.',
  });
  assert.deepEqual((await get('', { by: rajesh })).body.can.start, { ok: true });
});

test('BR-RUN-13, RULE-ACC-10: a role that is taken away between the check and the change counts', async (t) => {
  const { runs, person, change, database, everything, create, giveRole, projectId } = await runsOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [rajesh]));
  giveRole(rajesh, 'project_admin', projectId('OTHER')); // which says nothing about SDC
  const before = everything();
  const given = { purpose: 'Mine', replaces: null };
  assert.throws(() => runs.startRun(person(rajesh), 'SDC', given, database.change), { status: 403 });
  assert.deepEqual(everything(), before);
});

test('S03-2: a request with other fields, or with something that is no run, is refused', async (t) => {
  const { start, refused } = await runsOf(t);
  for (const [replaces, more, field] of [
    [null, { version: 1 }, 'version'],
    ['RUN-1', {}, 'replaces'],
    [3, {}, 'replaces'],
  ]) {
    const [status, , , fields] = await refused(() => start('One', replaces, more));
    assert.deepEqual([status, Object.keys(fields)], [400, [field]]);
  }
});

test('BR-RUN-14, AD-8: when something fails at the end, nothing of the start is left', async (t) => {
  const { runs, person, database, started, everything } = await runsOf(t);
  await started('One');
  const before = everything();
  const failing = (work) =>
    database.change((transaction) => {
      work(transaction);
      throw new Error('disk full');
    });
  const given = { purpose: 'Two', replaces: 'RUN-001' };
  assert.throws(() => runs.startRun(person(rajesh), 'SDC', given, failing), /disk full/);
  assert.deepEqual(everything(), before);
});
