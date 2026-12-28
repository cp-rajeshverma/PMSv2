// Roles and features: what a start writes, and what it leaves as an admin has set it.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { emptyOf, insert, OTHER_FEATURES } from './place.mjs';

const EXAMPLE = '../../../02_design/04_user-access/02_contracts/examples/listRoles.json';
const { default: example } = await import(EXAMPLE, { with: { type: 'json' } });

/** { role: [features that it may use] }, in the order of the roles. */
const mapOf = (database) => {
  const rows = database.all(
    `SELECT r.code AS role, f.code AS feature FROM role r
     LEFT JOIN role_feature_map m ON m.role_id = r.id AND m.is_active = 1
     LEFT JOIN feature f ON f.id = m.feature_id AND f.is_active = 1
     ORDER BY r.sort_order, f.id`,
  );
  const map = {};
  for (const { role, feature } of rows) {
    map[role] ??= [];
    if (feature) map[role].push(feature);
  }
  return map;
};
const switchOff = (place, role, feature) =>
  place.change((transaction) =>
    transaction.run(
      `UPDATE role_feature_map SET is_active = 0
       WHERE role_id = (SELECT id FROM role WHERE code = ?) AND feature_id = (SELECT id FROM feature WHERE code = ?)`,
      [role, feature],
    ),
  );
const tablesOf = ({ database }) =>
  ['role', 'feature', 'role_feature_map'].map((name) => database.all(`SELECT * FROM ${name} ORDER BY id`));

test('the first start writes the 14 roles and the features as the approved design has them', async (t) => {
  const place = await emptyOf(t, { features: [] });
  place.addOwner();
  const { names } = place.start();
  const map = mapOf(place.database);
  assert.deepEqual(
    Object.keys(map),
    example.data.roles.map((one) => one.role),
  );
  for (const { role, features } of example.data.roles) {
    assert.deepEqual(map[role].toSorted(), features.toSorted(), role);
  }
  const roles = place.database.all('SELECT code, name, scope, is_reviewer FROM role ORDER BY sort_order');
  assert.deepEqual(
    roles.map((row) => ({ ...row })),
    example.data.roles.map(({ role, name, scope, reviewer }) => ({ code: role, name, scope, is_reviewer: +reviewer })),
  );
  const locked = place.database
    .all('SELECT code FROM feature WHERE is_locked = 1 ORDER BY code')
    .map((row) => row.code);
  assert.deepEqual(locked, [
    ...['organization.finish_onboarding', 'organization.name_initiator', 'role.change_features', 'user.activate'],
    ...['user.assign_platform_admin', 'user.assign_role', 'user.deactivate', 'user.invite', 'user.send_link'],
  ]);
  assert.deepEqual([...names].sort(), [...new Set(Object.values(map).flat())].sort());
  const saved = place.database.all('SELECT code AS feature, name, module, is_locked FROM feature ORDER BY id');
  assert.deepEqual(
    saved.map(({ is_locked, ...row }) => ({ ...row, locked: is_locked === 1 })),
    example.data.features,
  );
});

test('S05-1: every feature of the contract is declared', async (t) => {
  const { names } = (await emptyOf(t, { features: [] })).start();
  const documents = readContracts(resolve(import.meta.dirname, '../../..'));
  const { paths } = documents.get('02_design/04_user-access/02_contracts/api.yaml');
  const used = Object.values(paths).flatMap((path) => Object.values(path).map((one) => one['x-feature']));
  const wanted = used.filter((name) => name?.includes('.'));
  assert.ok(wanted.length > 10);
  assert.deepEqual(
    wanted.filter((name) => !names.includes(name)),
    [],
  );
});

test('every row has its organization and its times, and SIA itself made it', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  for (const row of tablesOf(place).flat()) {
    const { org_id, is_active, created_at, created_by, changed_at, changed_by } = row;
    const at = '2026-12-27T10:00:00Z';
    assert.deepEqual([org_id, is_active, created_at, created_by, changed_at, changed_by], [1, 1, at, null, at, null]);
  }
});

test('S06-1, RULE-ACT-05: a start that changes something writes one entry, the next one nothing', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  const [entry, ...more] = place.entries();
  assert.deepEqual(more, []);
  const { user_name, created_by, action, area, reason } = entry;
  assert.deepEqual([user_name, created_by, action, area], ['SIA', null, 'feature_update', 'platform']);
  assert.ok(reason);
  assert.match(entry.changed, /user\.invite/);
  const before = tablesOf(place);
  place.later(60);
  place.start();
  assert.equal(place.entries().length, 1);
  assert.deepEqual(tablesOf(place), before);
});

test('before the own organization exists nothing is written, because nobody can sign in either', async (t) => {
  const place = await emptyOf(t);
  const { names } = place.start();
  assert.ok(names.includes('user.invite'));
  assert.deepEqual(tablesOf(place), [[], [], []]);
  assert.deepEqual(place.entries(), []);
  // A customer is not the owner.
  const at = '2026-12-27T10:00:00Z';
  const customer = { id: 5, org_id: 5, code: 'rv-tech', name: 'RV Tech', created_at: at, changed_at: at };
  place.change((transaction) => insert(transaction, 'organization', customer));
  place.start();
  assert.deepEqual(tablesOf(place), [[], [], []]);
});

test('what an admin changed is never set back, and a new feature gets its first roles once', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  switchOff(place, 'dev_lead', 'code.review');
  place.start();
  assert.deepEqual(mapOf(place.database).dev_lead, ['chunk.save']);
  const added = { code: 'plan.save', name: 'Save the plan', module: '99_test', roles: ['dev_lead'] };
  place.start([...OTHER_FEATURES, added]);
  assert.deepEqual(mapOf(place.database).dev_lead, ['chunk.save', 'plan.save']);
  assert.match(place.entries().at(-1).changed, /plan\.save/);
  assert.equal(place.entries().length, 2);
  // Another role in a later build is no first role any more.
  place.start([...OTHER_FEATURES, { ...added, roles: ['dev_lead', 'qa'] }]);
  assert.deepEqual(mapOf(place.database).qa, ['chunk.save', 'test.review']);
});

test('RULE-ACC-07: the roles of a locked feature are always those of the business rule', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  switchOff(place, 'sponsor', 'chunk.decide');
  const wrong = `INSERT INTO role_feature_map (org_id, role_id, feature_id, created_at, changed_at)
    SELECT 1, r.id, f.id, '', '' FROM role r, feature f WHERE r.code = 'project_admin' AND f.code = 'chunk.decide'`;
  place.change((transaction) => transaction.run(wrong));
  assert.ok(mapOf(place.database).project_admin.includes('chunk.decide'));
  place.start();
  const map = mapOf(place.database);
  assert.ok(map.sponsor.includes('chunk.decide'));
  assert.ok(!map.project_admin.includes('chunk.decide'));
  assert.match(place.entries().at(-1).changed, /chunk\.decide/);
});

test('a feature that a build no longer has is switched off, and comes back as the admin left it', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  switchOff(place, 'architect', 'code.review');
  place.start(OTHER_FEATURES.filter(({ code }) => code !== 'code.review'));
  const isOn = () => place.database.get("SELECT is_active FROM feature WHERE code = 'code.review'").is_active;
  assert.equal(isOn(), 0);
  assert.match(place.entries().at(-1).changed, /code\.review/);
  place.start();
  assert.equal(isOn(), 1);
  const map = mapOf(place.database);
  assert.ok(map.dev_lead.includes('code.review'));
  assert.ok(!map.architect.includes('code.review'));
});

test('a new name or a new lock of a feature comes with the update', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  const changed = OTHER_FEATURES.map((one) =>
    one.code === 'test.review' ? { ...one, name: 'Look at tests', locked: true } : one,
  );
  place.later(5);
  place.start(changed);
  const row = place.database.get(
    "SELECT name, is_locked, created_at, changed_at FROM feature WHERE code = 'test.review'",
  );
  assert.deepEqual(
    { ...row },
    {
      ...{ name: 'Look at tests', is_locked: 1 },
      ...{ created_at: '2026-12-27T10:00:00Z', changed_at: '2026-12-27T10:05:00Z' },
    },
  );
  assert.equal(place.entries().length, 2);
});

test('a declaration that is wrong stops the start', async (t) => {
  const place = await emptyOf(t);
  const [good] = OTHER_FEATURES;
  for (const [wrong, expected] of [
    [{ ...good, code: 'Chunk save' }, /Chunk save/],
    [{ ...good, code: 'signed_in' }, /signed_in/],
    [{ ...good, name: '' }, /chunk\.save.*name/],
    [{ ...good, module: undefined }, /chunk\.save.*module/],
    [{ ...good, roles: ['projekt_admin'] }, /chunk\.save.*projekt_admin/],
    [{ ...good, roles: [] }, /chunk\.save.*role/],
    [{ ...good, role: ['qa'] }, /chunk\.save.*"role"/],
    [{ ...good, locked: undefined }, /chunk\.save.*locked/],
    [{ ...good, locked: 1 }, /chunk\.save.*locked/],
    [{ ...good, code: 'user.invite' }, /user\.invite.*twice/],
  ]) {
    assert.throws(() => place.start([wrong]), expected, expected.source);
  }
  const access = place.start([good]);
  assert.throws(() => access.declareFeatures([{ ...good, code: 'late.one' }]), /late\.one.*after/);
});

test('RULE-ACC-07: a locked feature that comes back has only the roles of the business rule', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  const others = OTHER_FEATURES.filter(({ code }) => code !== 'chunk.decide');
  place.start(others);
  const decide = OTHER_FEATURES.find(({ code }) => code === 'chunk.decide');
  place.start([...others, { ...decide, roles: ['sponsor'] }]);
  const map = mapOf(place.database);
  assert.ok(map.sponsor.includes('chunk.decide'));
  assert.ok(!map.product_owner.includes('chunk.decide'));
});

test('a role that is switched off does not make every start write', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  place.change((transaction) => transaction.run("UPDATE role SET is_active = 0 WHERE code = 'sponsor'"));
  place.start();
  assert.equal(place.entries().length, 1);
  assert.equal(place.database.get("SELECT is_active FROM role WHERE code = 'sponsor'").is_active, 0);
});

test('a role as this build has it reaches a database that has an earlier one', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  const read = () => ({ ...place.database.get("SELECT * FROM role WHERE code = 'qa'") });
  const before = read();
  const earlier = ["name = 'Tester'", "scope = 'platform'", 'is_reviewer = 0', 'sort_order = 99'];
  place.later(5);
  for (const [index, part] of earlier.entries()) {
    place.change((transaction) => transaction.run(`UPDATE role SET ${part} WHERE code = 'qa'`));
    place.start();
    assert.deepEqual(
      read(),
      { ...before, version: before.version + index + 1, changed_at: '2026-12-27T10:05:00Z' },
      part,
    );
  }
  assert.match(place.entries().at(-1).changed, /Changed roles.*qa/);
});

test('a pair that is switched on again keeps who made it and when, and a new module name is saved', async (t) => {
  const place = await emptyOf(t);
  place.addOwner();
  place.start();
  switchOff(place, 'sponsor', 'chunk.decide');
  place.later(5);
  place.start(OTHER_FEATURES.map((one) => (one.code === 'code.review' ? { ...one, module: '98_other' } : one)));
  const pair = place.database.get(
    `SELECT m.is_active, m.created_at, m.changed_at FROM role_feature_map m
     JOIN role r ON r.id = m.role_id JOIN feature f ON f.id = m.feature_id
     WHERE r.code = 'sponsor' AND f.code = 'chunk.decide'`,
  );
  assert.deepEqual(Object.values(pair), [1, '2026-12-27T10:00:00Z', '2026-12-27T10:05:00Z']);
  assert.equal(place.database.get("SELECT module FROM feature WHERE code = 'code.review'").module, '98_other');
});

test('a feature that is declared after the command saved all of them is refused', async (t) => {
  const { newAccess } = await emptyOf(t);
  const access = newAccess();
  access.firstPerson({ email: 'ana@x.example', name: 'Ana Ruiz' });
  const late = { code: 'late.read', name: 'Read late', module: '99_test', roles: ['qa'] };
  assert.throws(() => access.declareFeatures([late]), /after the features were saved/);
});
