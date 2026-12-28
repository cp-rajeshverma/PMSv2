// Creating and reading a project, in the service.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, form, PEOPLE, refusal, siaOf } from './place.mjs';

const { meera, rajesh, elena } = PEOPLE;

test('BR-PRJ-02: with only a title and a code a project is a draft in r0.1, and is found again', async (t) => {
  const { create, projects, person } = await siaOf(t);
  const answer = create();
  assert.ok(fits(answer), JSON.stringify(fits.errors));
  const { data, can } = answer;
  assert.deepEqual(data.profile, form().profile);
  assert.deepEqual(
    [data.code, data.status, data.revision, data.next_revision, data.version, data.locked],
    ['SDC', 'draft', 'r0.1', 'r0.2', 1, false],
  );
  assert.deepEqual([data.saved_at, data.saved_by], ['2026-12-27T10:00:00Z', 'Meera Shah']);
  assert.deepEqual([data.last_step, data.archived, data.folders], [null, null, []]);
  assert.deepEqual(data.missing, [
    'a short description',
    'the customer',
    'the primary domain',
    'at least one region',
    'the sensitive data types, or "None of these"',
    'a passed folder check',
  ]);
  assert.deepEqual(can.save, { ok: true });
  assert.deepEqual(can.send, { ok: false, why: 'Some information is still missing.' });
  assert.deepEqual(projects.getProject(person(meera), 'SDC'), answer);
});

test('what was entered is kept, and is no longer missing', async (t) => {
  const { create, database } = await siaOf(t);
  const { data } = create({
    title: '  Shop   Orders ',
    description: ' Teams order.\r\nOthers\tdeliver.  ',
    customer: ' aismith ',
    compliance_owner: ' Priya Das,  data protection officer',
  });
  assert.equal(data.profile.title, 'Shop Orders');
  assert.equal(data.profile.description, 'Teams order.\nOthers deliver.');
  assert.equal(data.profile.customer, 'AISMITH'); // as the organization is called
  assert.equal(data.profile.compliance_owner, 'Priya Das, data protection officer');
  assert.ok(!data.missing.includes('a short description') && !data.missing.includes('the customer'));
  const rows = ['project', 'project_revision'].map((table) => database.get(`SELECT * FROM ${table}`));
  for (const row of rows) {
    assert.deepEqual([row.org_id, row.is_active, row.created_by, row.changed_by], [2, 1, meera, meera]);
    assert.deepEqual([row.created_at, row.changed_at], ['2026-12-27T10:00:00Z', '2026-12-27T10:00:00Z']);
  }
  assert.equal(rows[1].customer_id, 2);
});

test('S04-4: without a customer a project belongs to the owner of the platform', async (t) => {
  const { create, database } = await siaOf(t);
  create();
  assert.equal(database.get('SELECT org_id FROM project').org_id, 1);
  const { org_id, customer_id } = database.get('SELECT org_id, customer_id FROM project_revision');
  assert.deepEqual([org_id, customer_id], [1, null]);
});

test('RULE-PRJ-01, BR-PRJ-03: a title is there once, whatever its capital letters, spaces and form of letters', async (t) => {
  const { create, all, change } = await siaOf(t);
  create({ title: 'Größe Café' });
  change((transaction) => transaction.run('UPDATE project SET is_active = 0')); // archived ones count
  const before = all();
  const taken = [422, 'RULE-PRJ-01', { title: 'Another project already has this title.' }];
  for (const title of ['Größe Café', 'GRÖSSE CAFÉ', 'GRÖẞE CAFÉ', ' größe  café ', 'Größe Cafe\u0301'])
    assert.deepEqual(
      refusal(() => create({ code: 'OTHER', title })),
      taken,
      title,
    );
  assert.deepEqual(all(), before);
  create({ code: 'OTHER', title: 'Größe Café 2' });
});

test('RULE-PRJ-02, BR-PRJ-03: a code is there once, also of an archived project', async (t) => {
  const { create, all, change } = await siaOf(t);
  create();
  change((transaction) => transaction.run('UPDATE project SET is_active = 0'));
  const before = all();
  const text = 'Another project already uses this code.';
  assert.deepEqual(
    refusal(() => create({ title: 'Other' })),
    [422, 'RULE-PRJ-02', { code: text }],
  );
  // Both at once, so nobody has to save twice to learn it.
  const [, , fields] = refusal(() => create());
  assert.deepEqual(Object.keys(fields).sort(), ['code', 'title']);
  assert.deepEqual(all(), before);
});

test('a text that says nothing, or holds what nobody can see, is refused at its field', async (t) => {
  const { create, all } = await siaOf(t);
  const before = all();
  const fieldsOf = (given) => {
    const [status, code, fields] = refusal(() => create(given));
    assert.deepEqual([status, code], [400, 'wrong_input']);
    return fields;
  };
  assert.deepEqual(fieldsOf({ title: '   ' }), { title: 'Give your idea a title.' });
  assert.deepEqual(Object.keys(fieldsOf({ title: 'Shop\u200bOrders', customer: '---', compliance_owner: 'A\nB' })), [
    'title',
    'customer',
    'compliance_owner',
  ]);
  assert.deepEqual(Object.keys(fieldsOf({ customer: 'B\ud800' })), ['customer']); // half a character
  assert.deepEqual(all(), before);
  assert.equal(create({ description: '   ' }).data.profile.description, '');
});

test('RULE-PRJ-04: characters that nobody can see are taken out of the description, and emoji stay whole', async (t) => {
  const { create, save } = await siaOf(t);
  const description =
    'Teams or\u00adder.\u200b \u202eOthers\ufeff deliver 👩🏽\u200d💻 ❤\ufe0f.\r\n\r\n\u2060علی\u200cرضا\u{e0041}\ud800';
  const { data } = create({ description });
  const seen = 'Teams order. Others deliver 👩🏽\u200d💻 ❤\ufe0f.\n\nعلی\u200cرضا';
  assert.equal(data.profile.description, seen);
  assert.equal(save({ description }).data.version, 1); // no difference
  const broken = 'a\u000bb\u0085c\u2028d\u2029e\ff'; // other line breaks, for example of Word, do not join words
  assert.equal(save({ description: broken }).data.profile.description, 'a\nb\nc\nd\ne\nf');
  assert.equal(save({ description: '\u200b\u2060' }).data.profile.description, '');
});

test('what has no check yet is refused, so nothing unchecked is saved', async (t) => {
  const { create, all } = await siaOf(t);
  const before = all();
  const later = {
    primary_domain: 'it',
    other_domain: 'x',
    secondary_domain: 'it',
    sub_domains: ['a'],
    other_sub_domains: 'x',
    regions: ['in'],
    data_types: ['none'],
    packs: ['dpdp'],
    packs_removed: ['dpdp'],
    repository_folder: 'D:\\x',
    output_folder: 'D:\\x\\sia',
  };
  for (const [name, value] of Object.entries(later))
    assert.deepEqual(
      refusal(() => create({ [name]: value })),
      [422, 'not_built', { [name]: 'This cannot be saved yet.' }],
    );
  assert.deepEqual(all(), before);
});

test('a new customer becomes an organization, and the same name in another form does not', async (t) => {
  const { create, database } = await siaOf(t);
  create({ customer: 'Münch & Söhne' });
  create({ code: 'TWO', title: 'Two', customer: ' MÜNCH  & söhne' });
  create({ code: 'OWN', title: 'Own', customer: 'softsmith' });
  const organizations = database.all('SELECT * FROM organization ORDER BY id');
  assert.deepEqual(
    organizations.map(({ name }) => name),
    ['SOFTSMITH', 'AISMITH', 'Münch & Söhne'],
  );
  const added = organizations[2];
  assert.deepEqual(
    [added.org_id, added.code, added.is_platform_owner, added.onboarded_at, added.created_by],
    [added.id, 'munch-sohne', 0, null, meera],
  );
  assert.deepEqual(
    database.all('SELECT org_id FROM project ORDER BY id').map(({ org_id }) => org_id),
    [added.id, added.id, 1],
  );
});

test('RULE-ACC-04: a person of a customer creates projects only for their own company', async (t) => {
  const { create, all, person, giveRole, projectId } = await siaOf(t);
  create({ customer: 'AISMITH' });
  giveRole(elena, 'project_admin', projectId('SDC'));
  const before = all();
  const text = 'You can create projects only for your own company, AISMITH.';
  for (const customer of ['', 'SOFTSMITH', 'Quite New'])
    assert.deepEqual(
      refusal(() => create({ code: 'NEW', title: 'New', customer }, person(elena))),
      [422, 'RULE-ACC-04', { customer: text }],
      customer,
    );
  assert.deepEqual(all(), before); // also no new organization
  create({ code: 'NEW', title: 'New', customer: 'aismith' }, person(elena));
});

test('the creator becomes project admin, also a platform admin', async (t) => {
  const { create, person, database, projectId, access, giveRole } = await siaOf(t);
  create({ code: 'OLD', title: 'Old' });
  giveRole(rajesh, 'project_admin', projectId('OLD'));
  create({}, person(rajesh));
  create({ code: 'TWO', title: 'Two' });
  const roles = database.all(
    `SELECT m.user_id, r.code, m.project_id, m.org_id, m.created_by FROM user_role_map m JOIN role r ON r.id = m.role_id
     WHERE m.project_id > ? ORDER BY m.id`,
    [projectId('OLD')],
  );
  assert.deepEqual(
    roles.map((row) => Object.values(row)),
    [
      [rajesh, 'project_admin', projectId('SDC'), 1, rajesh],
      [meera, 'project_admin', projectId('TWO'), 1, meera],
    ],
  );
  assert.equal(database.get('SELECT version FROM user WHERE id = ?', [rajesh]).version, 2);
  assert.ok(access.mayUse(rajesh, 'project.update', { id: projectId('SDC'), org_id: 1 }));
  assert.ok(!access.mayUse(rajesh, 'project.update', { id: projectId('TWO'), org_id: 1 }));
});

test('RULE-ACC-10: who lost the role after the check of the request creates nothing', async (t) => {
  const { create, person, giveRole, projectId, change, all } = await siaOf(t);
  create({ customer: 'AISMITH' });
  giveRole(elena, 'project_admin', projectId('SDC'));
  const checked = person(elena); // the check was before this, while the rest of the request was still on its way
  for (const sql of ['UPDATE user_role_map SET is_active = 0', 'UPDATE user SET is_active = 0']) {
    change((transaction) => transaction.run(sql));
    const before = all();
    const [status, code] = refusal(() => create({ code: 'NEW', title: 'New', customer: 'AISMITH' }, checked));
    assert.deepEqual([status, code], [403, 'not_allowed']);
    assert.deepEqual(all(), before);
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 1'));
  }
});

test('RULE-ACT-04: both entries name the role that allows it now, not the one of the check', async (t) => {
  const { create, person, giveRole, projectId, change, entries } = await siaOf(t);
  create({ code: 'OLD', title: 'Old' });
  giveRole(rajesh, 'project_admin', projectId('OLD'));
  const checked = person(rajesh);
  giveRole(rajesh, 'platform_admin');
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE project_id IS NOT NULL'));
  create({}, checked);
  assert.deepEqual(
    entries()
      .slice(-2)
      .map(({ role }) => role),
    ['Platform admin', 'Platform admin'],
  );
});

test('the entry names the customer as it is called, not as it was typed', async (t) => {
  const { create, entries } = await siaOf(t);
  create({ customer: 'aismith' });
  assert.deepEqual(JSON.parse(entries()[0].changed), [['Customer', '', 'AISMITH']]);
});

test('BR-PRJ-15, RULE-ACT-01: one entry about the project, and one about the new role', async (t) => {
  const { create, entries, person, projectId, giveRole } = await siaOf(t);
  create({ code: 'OLD', title: 'Old' });
  giveRole(rajesh, 'project_admin', projectId('OLD'));
  const before = entries().length;
  create({ customer: 'Quite New' }, person(rajesh));
  const [project, role, ...more] = entries().slice(before);
  assert.deepEqual(more, []);
  assert.deepEqual(
    [project.action, project.area, project.user_name, project.role, project.project_code, project.item_code],
    ['project_create', 'setup', 'Rajesh V', 'Project admin', 'SDC', 'SDC'],
  );
  assert.equal(project.text, 'created the project Software Development Center');
  assert.deepEqual(JSON.parse(project.changed), [['New customer', '', 'Quite New']]);
  assert.deepEqual(
    [role.action, role.area, role.about_user_id, role.project_id, role.created_by],
    ['user_become_project_admin', 'people', rajesh, projectId('SDC'), rajesh],
  );
  assert.deepEqual(JSON.parse(role.changed), [['Roles', '', 'Project admin']]);
});

test('the longest texts are saved too, with every kind of letter', async (t) => {
  const { create } = await siaOf(t);
  const long = '𝒜'.repeat(80); // each takes two places in JavaScript
  assert.equal(create({ title: long, customer: long, compliance_owner: long }).data.profile.title, long);
});

test('AD-8: when the role cannot be given, there is no project either', async (t) => {
  const { create, all, change } = await siaOf(t);
  change((transaction) => transaction.run("UPDATE role SET is_active = 0 WHERE code = 'project_admin'"));
  const before = all();
  assert.throws(() => create(), /project_admin/);
  assert.deepEqual(all(), before);
});

test('findProject and projectWithId give what user access needs, and nothing for others', async (t) => {
  const { create, projects, projectId } = await siaOf(t);
  create({ customer: 'AISMITH' });
  const id = projectId('SDC');
  assert.deepEqual({ ...projects.findProject('SDC') }, { id, org_id: 2 });
  assert.deepEqual({ ...projects.projectWithId(id) }, { code: 'SDC', title: 'Software Development Center' });
  assert.equal(projects.findProject('sdc'), undefined);
  assert.equal(projects.projectWithId(id + 1), undefined);
});

test('S04-2: rows of a project that point to nothing are named', async (t) => {
  const { create, access, projects, change } = await siaOf(t);
  create({ customer: 'AISMITH' });
  assert.deepEqual([...projects.lostRows(), ...access.lostRows()], []);
  change((transaction) => {
    transaction.run('UPDATE project SET created_by = 98');
    transaction.run('UPDATE project_revision SET customer_id = 99, project_id = 97');
  });
  assert.deepEqual(projects.lostRows(), [
    { table: 'project', column: 'created_by', rows: 1 },
    { table: 'project_revision', column: 'customer_id', rows: 1 },
    { table: 'project', column: 'revision', rows: 1 },
    { table: 'project_revision', column: 'project_id', rows: 1 },
  ]);
});
