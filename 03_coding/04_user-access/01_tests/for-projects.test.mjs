// What user access offers to the module of the projects.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE, peopleOf } from './place.mjs';

const { meera, rajesh, elena, omar, tom, lena } = PEOPLE;
const SDC = { id: 2, org_id: 2, code: 'SDC' };
const NEW = { id: 9, org_id: 2, code: 'NEW' };

test('mayUse: the role counts in its project, and without a project one in any', async (t) => {
  const { newAccess, change } = await peopleOf(t);
  const { mayUse } = newAccess();
  assert.ok(mayUse(rajesh, 'user.invite', SDC));
  assert.ok(mayUse(rajesh, 'user.invite'));
  assert.ok(!mayUse(rajesh, 'user.invite', { id: 3, org_id: 3 }));
  assert.ok(!mayUse(tom, 'user.invite'));
  assert.ok(mayUse(meera, 'user.invite', { id: 3, org_id: 3 }));
  assert.ok(mayUse(lena, 'user.invite', SDC) && !mayUse(lena, 'user.invite', { id: 1, org_id: 1 }));
  assert.throws(() => mayUse(rajesh, 'user.invite', { id: 2 }), /org_id/);
  assert.throws(() => mayUse(rajesh, 'user.invte', SDC), /No module declared/);
  change((transaction) => transaction.run('UPDATE user SET is_active = 0 WHERE id = ?', [rajesh]));
  assert.ok(!mayUse(rajesh, 'user.invite', SDC)); // RULE-ACC-21
  assert.ok(!mayUse(99, 'user.invite'));
});

test('RULE-ACC-04: a new project of a customer is only for that customer', async (t) => {
  const { mayHaveCustomer } = (await peopleOf(t)).newAccess();
  const ask = (person, organization) => mayHaveCustomer({ person, organization });
  assert.deepEqual(ask(elena, 2), { ok: true });
  for (const organization of [null, 1, 3]) assert.deepEqual(ask(elena, organization), { ok: false, only: 'AISMITH' });
  for (const organization of [null, 1, 2, 3]) assert.deepEqual(ask(rajesh, organization), { ok: true });
});

test('RULE-ACC-04: while people of a customer have a role in it, a project keeps this customer', async (t) => {
  const { newAccess, change, giveRole } = await peopleOf(t);
  const { mayHaveCustomer } = newAccess();
  const ask = (organization, project = SDC) => mayHaveCustomer({ person: rajesh, organization, project });
  assert.deepEqual(ask(2), { ok: true });
  // Elena has two roles and counts once. Rajesh is of the own company.
  for (const organization of [1, 3, null]) assert.deepEqual(ask(organization), { ok: false, people: 1 });
  // Somebody who was invited or is inactive keeps the role, and would have it in a project of another customer.
  change((transaction) => transaction.run('UPDATE user SET is_active = 0, password_hash = NULL WHERE id = ?', [elena]));
  assert.deepEqual(ask(3), { ok: false, people: 1 });
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [elena]));
  assert.deepEqual(ask(3), { ok: true });
  giveRole(lena, 'team_member', SDC.id);
  assert.deepEqual(ask(3), { ok: false, people: 1 });
});

test('RULE-ACC-08: addProjectAdmin is only for the creator of a new project', async (t) => {
  const { newAccess, database, entries } = await peopleOf(t);
  const { addProjectAdmin } = newAccess();
  const add = (project, id) =>
    database.change((transaction) => addProjectAdmin(transaction, project, { id, name: 'X', role: 'Project admin' }));
  const before = entries().length;
  assert.throws(() => add(SDC, meera), /already has people/);
  assert.throws(() => add({ ...NEW, org_id: 3 }, elena), /RULE-ACC-04/);
  assert.throws(() => add(NEW, omar), /not active/);
  assert.throws(() => add({ id: 9 }, meera), /org_id/);
  assert.equal(entries().length, before);
  add(NEW, elena);
  const [entry] = entries().slice(before);
  assert.deepEqual([entry.about_user_id, entry.text], [elena, 'became project admin of NEW by creating it']);
});

test('organizationNamed finds a name in every form, and gives each new one a code of its own', async (t) => {
  const { newAccess, change, database } = await peopleOf(t);
  const { organizationNamed, nameOfOrganization, ownerId } = newAccess();
  const find = (name) => change((transaction) => organizationNamed(transaction, name, rajesh));
  assert.deepEqual(find('  rv   TECH '), { id: 3, isNew: false });
  assert.equal(database.get('SELECT count(*) AS n FROM organization').n, 3);
  const made = ['RV-Tech', '李雷', '王芳'].map((name) => find(name));
  assert.ok(made.every(({ isNew }) => isNew));
  const codes = made.map(({ id }) => database.get('SELECT code FROM organization WHERE id = ?', [id]).code);
  assert.deepEqual(codes, ['rv-tech-2', 'organization', 'organization-2']);
  assert.equal(nameOfOrganization(made[1].id), '李雷');
  assert.equal(nameOfOrganization(99), undefined);
  assert.equal(ownerId(), 1);
});

test('nameOfUser gives the name, also of an inactive person', async (t) => {
  const { nameOfUser } = (await peopleOf(t)).newAccess();
  assert.equal(nameOfUser(omar), 'Omar Haddad');
  assert.equal(nameOfUser(99), undefined);
});
