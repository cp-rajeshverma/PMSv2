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

test('RULE-ACT-04: roleWith names the first role that allows it now', async (t) => {
  const { newAccess, change, giveRole } = await peopleOf(t);
  const { roleWith } = newAccess();
  giveRole(meera, 'project_admin', SDC.id);
  assert.equal(roleWith(meera, 'user.invite', SDC), 'Project admin');
  assert.equal(roleWith(meera, 'user.invite', { id: 3, org_id: 3 }), 'Platform admin');
  assert.equal(roleWith(tom, 'user.invite'), undefined);
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE project_id = 2'));
  assert.equal(roleWith(meera, 'user.invite', SDC), 'Platform admin');
  assert.throws(() => roleWith(meera, 'user.invite', { id: 2 }), /org_id/);
});

test('projectsOf: all, or the ids of the projects in which one of the roles has the feature', async (t) => {
  const { newAccess, change, giveRole } = await peopleOf(t);
  const { projectsOf, mayUse } = newAccess({
    projectsOfCustomer: (organization) => (organization === 2 ? [2, 5] : []),
  });
  const ask = (person, feature) => {
    const found = projectsOf(person, feature);
    return found === 'all' ? found : found.toSorted();
  };
  assert.equal(ask(meera, 'user.invite'), 'all');
  assert.deepEqual(ask(rajesh, 'user.invite'), [1, 2]);
  assert.deepEqual(ask(tom, 'code.review'), [1]); // two roles have it, the project is there once
  assert.deepEqual(ask(tom, 'user.invite'), []);
  // An initiator has no role in a project, but in all of the own company (RULE-ACC-25).
  assert.deepEqual(ask(lena, 'user.invite'), [2, 5]);
  assert.deepEqual(ask(lena, 'chunk.save'), []);
  giveRole(lena, 'project_admin', SDC.id);
  assert.deepEqual(ask(lena, 'user.invite'), [2, 5]);
  giveRole(tom, 'platform_admin', SDC.id); // counts only without a project
  assert.deepEqual([ask(tom, 'user.deactivate'), mayUse(tom, 'user.deactivate', SDC)], [[], false]);
  assert.throws(() => projectsOf(rajesh, 'user.invte'), /No module declared/);
  assert.deepEqual(ask(omar, 'chunk.save'), []); // RULE-ACC-21
  assert.deepEqual(ask(99, 'chunk.save'), []);
  const switchOff = (table, where) =>
    change((transaction) => transaction.run(`UPDATE ${table} SET is_active = 0 WHERE ${where}`));
  switchOff('user_role_map', `user_id = ${rajesh} AND project_id = 1`);
  assert.deepEqual(ask(rajesh, 'user.invite'), [2]);
  switchOff('role_feature_map', "role_id = (SELECT id FROM role WHERE code = 'platform_admin')");
  assert.deepEqual(ask(meera, 'user.invite'), []);
  switchOff('role', "code = 'project_admin'");
  assert.deepEqual(ask(rajesh, 'user.invite'), []);
  switchOff('feature', "code = 'code.review'");
  assert.deepEqual(ask(tom, 'code.review'), []);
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

test('RULE-ACC-11, BR-ACC-14: tokens and cost are for platform admins, and for the own company in its projects', async (t) => {
  const { newAccess, change, giveRole } = await peopleOf(t);
  const { seesCost } = newAccess();
  const SIARAM = { id: 1, org_id: 1 };
  const asked = (person) => [seesCost(person, SIARAM), seesCost(person, SDC), seesCost(person)];
  assert.deepEqual(asked(meera), [true, true, true]);
  assert.deepEqual(asked(rajesh), [true, true, true]);
  assert.deepEqual(asked(tom), [true, false, true]);
  assert.deepEqual(asked(PEOPLE.ravi), [false, false, false]); // of the own company, without a role
  assert.deepEqual(asked(elena), [false, false, false]);
  assert.deepEqual(asked(lena), [false, false, false]);
  assert.deepEqual(asked(omar), [false, false, false]); // not active
  assert.deepEqual(asked(99), [false, false, false]);
  giveRole(elena, 'project_admin', SDC.id);
  assert.deepEqual(asked(elena), [false, false, false]);
  giveRole(PEOPLE.ravi, 'initiator', null); // no role in a project
  giveRole(PEOPLE.ravi, 'platform_admin', SDC.id); // counts only without a project
  assert.deepEqual(asked(PEOPLE.ravi), [false, false, false]);
  assert.throws(() => seesCost(tom, { id: 1 }), /org_id/);
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id IN (1, 6)'));
  assert.deepEqual([asked(meera), asked(tom)], Array(2).fill([false, false, false]));
});

test('BR-ACC-04, RULE-REV-06, RULE-REV-08: the reviewer roles of a person in one project, in their order, and being an admin is none', async (t) => {
  const { newAccess, change, giveRole } = await peopleOf(t);
  const { reviewRoles, reviewerRoles } = newAccess();
  const codes = (person, project = SDC) => reviewRoles(person, project).map(({ role }) => role);
  assert.equal(reviewerRoles.length, 10);
  giveRole(meera, 'project_admin', SDC.id);
  assert.deepEqual([codes(meera), codes(rajesh)], [[], []]); // platform admin and project admin
  for (const role of ['experience_designer', 'team_member', 'product_owner']) giveRole(lena, role, SDC.id);
  assert.deepEqual(
    reviewRoles(lena, SDC).map((one) => ({ ...one })),
    [
      { role: 'product_owner', name: 'Product owner' },
      { role: 'experience_designer', name: 'Experience designer' },
    ],
  );
  assert.deepEqual(codes(lena, NEW), []);
  change((transaction) => transaction.run('UPDATE user SET is_active = 0 WHERE id = ?', [lena]));
  assert.deepEqual(codes(lena), []); // RULE-ACC-21
  assert.throws(() => reviewRoles(lena, { id: 2 }), /org_id/);
});

test('BR-REV-08: who has one role in a project, by name, without people who are inactive', async (t) => {
  const { newAccess, change, giveRole } = await peopleOf(t);
  const { namesWithRole } = newAccess();
  assert.deepEqual(namesWithRole('dba', NEW), []);
  for (const person of [tom, lena, elena]) giveRole(person, 'dba', NEW.id);
  const names = namesWithRole('dba', NEW);
  assert.equal(names.length, 3);
  assert.deepEqual(names, names.toSorted());
  change((transaction) => transaction.run('UPDATE user SET is_active = 0 WHERE id = ?', [tom]));
  assert.equal(namesWithRole('dba', NEW).length, 2);
  assert.deepEqual(namesWithRole('dba', SDC), []);
  assert.throws(() => namesWithRole('boss', NEW), /no role "boss"/);
});
