// What a project is over its whole life: its code, its customer, its compliance owner, and the files of the application.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { completeOf } from './complete.mjs';
import { form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, tom } = PEOPLE;

test('BR-PRJ-01: whatever happens to one project, everything of another one stays as it is', async (t) => {
  const { step, put, projects, person, database, inside, projectId, FULL } = await completeOf(t);
  const pair = (name) => ({ repository_folder: inside(name), output_folder: inside(name, 'sia') });
  // As complete as the first, by the same people and for the same customer, and with the same number of its revision.
  await projects.createWithFolders(
    person(rajesh),
    form({ ...FULL, code: 'BIL', title: 'Billing', compliance_owner: 'Priya Das', ...pair('bil') }),
    database.change,
  );
  assert.equal((await step('send', { code: 'BIL' })).status, 200);
  const id = projectId('BIL');
  const ofRevisions = 'revision_id IN (SELECT id FROM project_revision WHERE project_id = ?)';
  const other = () => [
    ...[
      'SELECT * FROM project WHERE id = ?',
      'SELECT * FROM project_revision WHERE project_id = ?',
      `SELECT * FROM project_choice WHERE ${ofRevisions}`,
      'SELECT * FROM project_approval WHERE project_id = ?',
      'SELECT * FROM activity WHERE project_id = ?',
    ].map((sql) => database.all(sql, [id]).map((row) => ({ ...row }))),
    everythingIn(inside('bil'), ''),
  ];
  const before = other();
  assert.ok(before.every((rows) => rows.length > 0));
  const change = { title: 'Orders', description: 'Another one.', customer: 'RV Tech', compliance_owner: '' };
  const choices = { primary_domain: 'banking', regions: ['eu'], data_types: ['financial'], packs: [] };
  const all = { ...change, ...choices, ...pair('orders') };
  const saved = async (answer) => assert.equal((await answer).status, 200, JSON.stringify((await answer).body));
  await saved(put(all));
  await saved(put({ ...all, title: 'Orders two' }, { as: 'revision' }));
  await saved(step('send'));
  await saved(step('withdraw'));
  await saved(step('send'));
  await saved(step('send-back', { comment: 'Name it.' }));
  await saved(step('send'));
  await saved(step('approve'));
  await saved(put({ ...all, title: 'Orders three', ...pair('third') }));
  await saved(step('archive'));
  await saved(step('restore'));
  assert.deepEqual(other(), before);
});

test('BR-PRJ-15: each action has one entry with person, role and time', async (t) => {
  const { step, put, entries, later } = await completeOf(t);
  const count = entries().length;
  assert.equal((await step('send', { by: rajesh })).status, 200);
  assert.equal((await step('send-back', { comment: 'Name it.' })).status, 200);
  later(1);
  assert.equal((await put({ title: 'Orders' })).status, 200);
  for (const name of ['send', 'withdraw', 'send']) assert.equal((await step(name, { by: rajesh })).status, 200, name);
  assert.equal((await step('approve')).status, 200);
  for (const name of ['archive', 'restore']) assert.equal((await step(name, { by: rajesh })).status, 200, name);
  const [admin, platform] = [
    ['Rajesh V', 'Project admin'],
    ['Meera Shah', 'Platform admin'],
  ];
  const about = ({ action, user_name, role, at, created_at }) => [action, user_name, role, at ?? created_at];
  const at = (minute) => `2026-12-27T10:0${minute}:00Z`;
  const created = entries().find(({ action, project_code }) => action === 'project_create' && project_code === 'SDC');
  assert.deepEqual(about(created), ['project_create', ...admin, at(0)]);
  assert.deepEqual(entries().slice(count).map(about), [
    ['project_send', ...admin, at(1)],
    ['project_send_back', ...platform, at(2)],
    ['project_save', ...admin, at(3)],
    ['project_send', ...admin, at(4)],
    ['project_withdraw', ...admin, at(5)],
    ['project_send', ...admin, at(6)],
    ['project_approve', ...platform, at(7)],
    ['project_archive', ...admin, at(8)],
    ['project_restore', ...admin, at(9)],
  ]);
});

test('RULE-PRJ-03: the code stays through every step, and a save that names another one is refused', async (t) => {
  const { send, cookies, step, put, get, refused, database, versionOf } = await completeOf(t);
  const other = { version: versionOf('SDC'), save: 'update', code: 'NEW', profile: form().profile };
  const [status] = await refused(() => send('PUT', '/projects/SDC', { cookie: cookies[rajesh], body: other }));
  assert.equal(status, 400);
  const inProfile = { version: versionOf('SDC'), save: 'update', profile: { ...form().profile, code: 'NEW' } };
  const [again] = await refused(() => send('PUT', '/projects/SDC', { cookie: cookies[rajesh], body: inProfile }));
  assert.equal(again, 400);
  // With another title SIA would suggest another code.
  assert.equal((await put({ title: 'Shop Orders' }, { as: 'revision' })).status, 200);
  for (const name of ['send', 'approve']) assert.equal((await step(name)).status, 200, name);
  assert.equal((await put({ title: 'Billing' })).status, 200);
  for (const name of ['archive', 'restore']) assert.equal((await step(name)).status, 200, name);
  assert.deepEqual([(await get()).data.code, (await get()).data.profile.title], ['SDC', 'Billing']);
  assert.deepEqual(
    database.all('SELECT code FROM project ORDER BY id').map(({ code }) => code),
    ['OWN', 'SDC'],
  );
});

test('BR-PRJ-04: everything of a project belongs to its customer, and is found under the name of today', async (t) => {
  const { step, put, get, database, change, projects, projectId } = await completeOf(t);
  for (const name of ['send', 'approve']) assert.equal((await step(name)).status, 200, name);
  await put({ description: 'Teams order more.' });
  const customer = database.get("SELECT id FROM organization WHERE name = 'AISMITH'").id;
  const id = projectId('SDC');
  const orgsIn = (sql) => database.all(sql, [id]).map(({ org_id }) => org_id);
  const ofRevisions = 'revision_id IN (SELECT id FROM project_revision WHERE project_id = ?)';
  for (const sql of [
    'SELECT DISTINCT org_id FROM project WHERE id = ?',
    'SELECT DISTINCT org_id FROM project_revision WHERE project_id = ?',
    `SELECT DISTINCT org_id FROM project_choice WHERE ${ofRevisions}`,
    'SELECT DISTINCT org_id FROM project_approval WHERE project_id = ?',
  ])
    assert.deepEqual(orgsIn(sql), [customer], sql);
  // What later modules ask, to write it with usage and cost.
  assert.deepEqual([projects.findProject('SDC').org_id, projects.projectsOfCustomer(customer)], [customer, [id]]);
  change((transaction) => transaction.run("UPDATE organization SET name = 'AISMITH Group' WHERE id = ?", [customer]));
  assert.equal((await get()).data.profile.customer, 'AISMITH Group');
});

test('RULE-PRJ-21: a project names its compliance owner or not, and this adds no step and no role', async (t) => {
  const { step, put, get, steps, database } = await completeOf(t);
  const roles = () => database.all('SELECT * FROM user_role_map ORDER BY id').map((row) => ({ ...row }));
  const before = roles();
  const { data } = await get();
  assert.deepEqual([data.profile.compliance_owner, data.missing], ['', []]);
  for (const name of ['send', 'approve']) assert.equal((await step(name)).status, 200, name);
  // Tom Berg has an account, and still gets nothing from being named.
  const named = await put({ compliance_owner: 'Tom Berg' });
  assert.equal(named.status, 200, JSON.stringify(named.body));
  assert.deepEqual([named.body.data.status, named.body.data.profile.compliance_owner], ['approved', 'Tom Berg']);
  assert.equal((await step('archive', { by: tom })).status, 404);
  const emptied = await put({ compliance_owner: '' });
  assert.deepEqual(
    [emptied.status, emptied.body.data.status, emptied.body.data.profile.compliance_owner],
    [200, 'approved', ''],
  );
  assert.equal((await put({ compliance_owner: 'n'.repeat(80) })).status, 200);
  assert.equal((await put({ compliance_owner: 'n'.repeat(81) })).status, 400);
  assert.deepEqual(
    steps().map(({ name }) => name),
    ['sent', 'approved'],
  );
  assert.deepEqual(roles(), before);
});

/** Every file and folder in it, with content and the time of the last change. except: one folder that is left out. */
function everythingIn(root, except) {
  return readdirSync(root, { recursive: true })
    .map((name) => join(root, name))
    .filter((path) => path !== except && !path.startsWith(join(except, '/')))
    .sort()
    .map((path) => {
      const about = statSync(path);
      return about.isFile() ? [path, about.mtimeMs, readFileSync(path, 'base64')] : [path];
    });
}

test('BR-PRJ-10: from the first save to archiving, nothing outside the output folder of a filled repository changes', async (t) => {
  const files = {
    ...{ 'workspace/sdc/package.json': '{}', 'workspace/sdc/src/app.js': 'start();', 'workspace/sdc/docs/a.md': '# A' },
    ...{ 'workspace/sdc/01_mockup/page.html': '<p>', 'workspace/beside/notes.txt': 'of somebody else' },
  };
  const probe = await siaOf(t, { files }); // the same files, which SIA never sees
  const relative = (root, rows) => rows.map(([path, , content]) => [path.slice(root.length), content]);
  const { step, put, send, cookies, get, inside, FULL } = await completeOf(t, {}, { files });
  const output = inside('sdc', 'sia');
  const now = () => everythingIn(inside(), output);
  const first = now();
  const untouched = everythingIn(probe.inside(), probe.inside('sdc', 'sia'));
  assert.deepEqual(relative(inside(), first), relative(probe.inside(), untouched)); // also after creating the project
  const { repository_folder, output_folder } = FULL;
  const body = { code: 'SDC', repository_folder, output_folder };
  const checked = await send('POST', '/folder-checks', { cookie: cookies[rajesh], body });
  assert.equal(checked.body.data.passed, true);
  const near = encodeURIComponent(inside('sdc'));
  assert.equal((await send('GET', `/folders?near=${near}`, { cookie: cookies[rajesh] })).status, 200);
  await put({ title: 'Shop Orders' }, { as: 'revision' });
  await step('send', { by: rajesh });
  await step('send-back', { comment: 'Name the regions.' });
  await put({ title: 'Shop Orders', description: 'Customers order.' });
  for (const name of ['send', 'approve']) assert.equal((await step(name)).status, 200, name);
  assert.equal((await put({ title: 'Shop Orders two' })).status, 200);
  for (const name of ['archive', 'restore']) assert.equal((await step(name, { by: meera })).status, 200, name);
  assert.deepEqual(now(), first);
  assert.equal((await get()).data.status, 'approved');
  assert.deepEqual(readdirSync(output), []); // SIA has only tried whether it can write there
});
