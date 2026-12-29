// Saving a project, in the service: revisions, conflicts, another customer, and the entry of each save.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, PEOPLE, refusal, siaOf } from './place.mjs';

const { meera, rajesh, elena } = PEOPLE;
const FULL = { description: 'Teams order.', customer: 'AISMITH' };

/** SDC of AISMITH with a description, saved by Meera at 10:00. Rajesh is project admin. It is 10:01. */
async function saved(t, given = FULL) {
  const place = await siaOf(t);
  const { create, giveRole, projectId, later, database, entries } = place;
  create(given);
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  later(1);
  const revisions = () => database.all('SELECT * FROM project_revision ORDER BY number').map((row) => ({ ...row }));
  const changes = () => JSON.parse(entries().at(-1).changed);
  return { ...place, by: place.person(rajesh), revisions, changes };
}

/** A refused request changes nothing. */
function refused(place, work) {
  const before = place.all();
  const answer = refusal(work);
  assert.deepEqual(place.all(), before);
  return answer;
}

test('RULE-PRJ-18: "update" changes the current revision', async (t) => {
  const { save, by, revisions, projects, database } = await saved(t);
  const answer = save({ ...FULL, title: ' New  title ', compliance_owner: 'Priya Das' }, { by });
  assert.ok(fits(answer), JSON.stringify(fits.errors));
  const { data } = answer;
  assert.deepEqual([data.revision, data.next_revision, data.version, data.status], ['r0.1', 'r0.2', 2, 'draft']);
  assert.deepEqual([data.saved_at, data.saved_by], ['2026-12-27T10:01:00Z', 'Rajesh V']);
  assert.deepEqual([data.profile.title, data.profile.compliance_owner], ['New title', 'Priya Das']);
  assert.deepEqual(projects.getProject(by, 'SDC'), answer);
  const [row, ...more] = revisions();
  assert.deepEqual(more, []);
  assert.deepEqual([row.created_by, row.created_at], [meera, '2026-12-27T10:00:00Z']);
  const project = database.get('SELECT * FROM project');
  assert.deepEqual(
    [project.title_key, project.created_by, project.changed_by, project.changed_at],
    ['new title', meera, rajesh, '2026-12-27T10:01:00Z'],
  );
});

test('BR-PRJ-13: "revision" keeps the current one and starts the next, also without a difference', async (t) => {
  const { save, by, revisions, database } = await saved(t);
  const [first] = revisions();
  const { data } = save({ ...FULL, description: 'New' }, { by, as: 'revision' });
  assert.deepEqual([data.revision, data.version, data.locked], ['r0.2', 2, false]);
  assert.deepEqual(revisions()[0], first);
  const { id, number, description, created_at, created_by, ...rest } = revisions()[1];
  assert.deepEqual([number, description, created_at, created_by], [2, 'New', '2026-12-27T10:01:00Z', rajesh]);
  assert.deepEqual([rest.title, rest.customer_id, rest.org_id], [first.title, 2, 2]);
  assert.equal(save({ ...FULL, description: 'New' }, { by, as: 'revision' }).data.revision, 'r0.3');
  assert.equal(revisions().length, 3);
  assert.equal(database.get('SELECT revision FROM project').revision, 3);
});

test('RULE-PRJ-17: a new revision keeps the result of the folder check, because the folders are the same', async (t) => {
  for (const as of ['update', 'revision'])
    for (const kept of [
      { folders_passed_at: '2026-12-27T09:00:00Z', repository_problem: null, output_problem: null },
      { folders_passed_at: null, repository_problem: 'unreachable', output_problem: 'unreachable' },
    ]) {
      const { save, by, approve, change, revisions } = await saved(t);
      const folders = { repository_folder: 'D:\\a', output_folder: 'D:\\a\\sia' };
      const all = { ...folders, ...kept };
      const set = Object.keys(all).map((name) => `${name} = ?`);
      change((transaction) => transaction.run(`UPDATE project_revision SET ${set}`, Object.values(all)));
      approve('SDC');
      save({ ...FULL, ...folders, description: 'New' }, { by, as });
      const next = revisions()[1];
      for (const [name, value] of Object.entries(all)) assert.equal(next[name], value, `${as} ${name}`);
    }
});

test('with several mistakes the message is about the title first, and each field says its own', async (t) => {
  const place = await saved(t);
  place.create({ code: 'OTHER', title: 'Other' });
  const [status, code, fields] = refused(place, () =>
    place.save({ ...FULL, title: 'Other', regions: ['moon'] }, { by: place.by }),
  );
  assert.deepEqual([status, code, Object.keys(fields)], [422, 'RULE-PRJ-01', ['title', 'regions']]);
});

test('RULE-PRJ-17: an approved revision is never changed, whatever the way to save', async (t) => {
  for (const as of ['update', 'revision']) {
    const { save, by, approve, revisions, projects } = await saved(t);
    approve();
    const [first] = revisions();
    assert.ok(projects.getProject(by, 'SDC').data.locked);
    const { data } = save({ ...FULL, title: 'Other' }, { by, as });
    assert.deepEqual([data.revision, data.status, data.locked], ['r0.2', 'approved', false]);
    save({ ...FULL, title: 'Third' }, { by });
    assert.deepEqual(revisions()[0], first);
    assert.deepEqual([revisions().length, revisions()[1].title, revisions()[1].approved_at], [2, 'Third', null]);
  }
});

test('RULE-PRJ-14: an approved project keeps its description and its customer', async (t) => {
  const place = await saved(t);
  const { save, by, approve } = place;
  approve();
  const fields = {
    description: 'An approved project needs a short description.',
    customer: 'An approved project needs its customer.',
  };
  assert.deepEqual(
    refused(place, () => save({}, { by })),
    [422, 'RULE-PRJ-14', fields],
  );
  save({ ...FULL, title: 'Other' }, { by });
  // Also when the revision itself is not the approved one.
  assert.equal(refused(place, () => save({ ...FULL, description: ' ' }, { by }))[1], 'RULE-PRJ-14');
});

test('a draft may lose its description and its customer again', async (t) => {
  const { save, by, database } = await saved(t);
  const { data } = save({}, { by });
  assert.deepEqual([data.profile.description, data.profile.customer], ['', '']);
  assert.equal(database.get('SELECT org_id FROM project').org_id, 1);
});

test('AD-9, S03-6: who saw another version is told who changed it and when', async (t) => {
  const place = await saved(t);
  const { save, by, later, projects } = place;
  save({ ...FULL, title: 'Of Rajesh' }, { by });
  later(1);
  const before = place.all();
  for (const version of [1, 3]) {
    assert.throws(
      () => save({ ...FULL, title: 'Of Meera' }, { version }),
      (error) => {
        assert.deepEqual([error.status, error.code], [409, 'changed']);
        assert.deepEqual(error.more, { changed: { at: '2026-12-27T10:01:00Z', by: 'Rajesh V' } });
        assert.match(error.message, /^Rajesh V changed this project while you were working on it\./);
        return true;
      },
    );
  }
  assert.throws(
    () => save({ ...FULL, title: 'Again' }, { by, version: 1 }),
    /^Refusal|^Error: You changed this project/,
  );
  assert.deepEqual(place.all(), before);
  assert.equal(projects.getProject(by, 'SDC').data.profile.title, 'Of Rajesh');
});

test('S03-4: a repeat of the last save gets the saved project and changes nothing', async (t) => {
  for (const as of ['update', 'revision']) {
    const place = await saved(t);
    const { save, by } = place;
    const given = { ...FULL, title: 'Other' };
    const first = save(given, { by, as, version: 1 });
    const before = place.all();
    assert.deepEqual(save(given, { by, as, version: 1 }), first);
    assert.deepEqual(place.all(), before);
  }
});

test('S03-4: what only looks like a repeat is a conflict', async (t) => {
  const place = await saved(t);
  const { save, by, later, setProject } = place;
  const given = { ...FULL, title: 'Other' };
  const status = (more) => refused(place, () => save(given, { version: 1, ...more }))[0];
  save(given, { by });
  assert.equal(status({}), 409); // another person with the same text
  assert.equal(status({ by, as: 'revision' }), 409); // would say "saved" without a new revision
  assert.equal(refused(place, () => save({ ...given, description: 'x' }, { by, version: 1 }))[0], 409);
  save(given, { by, as: 'revision' });
  assert.equal(status({ by }), 409); // two versions later
  later(1);
  setProject(
    `version = version + 1, status = 'in_review', changed_at = '2026-12-27T10:02:00Z', changed_by = ${rajesh}`,
  );
  assert.equal(status({ by, version: 3 }), 409); // the last change was no save
});

test('S03-4: a new revision is only confirmed when this save made it', async (t) => {
  const given = { ...FULL, title: 'Other' };
  // Everything in one second, so the times alone do not tell it.
  const place = await siaOf(t);
  place.create(FULL);
  place.save(given);
  const again = (version) => refused(place, () => place.save(given, { version, as: 'revision' }))[0];
  assert.equal(again(1), 409);
  place.save(FULL, { as: 'revision' });
  place.later(1);
  place.save(given);
  assert.equal(again(3), 409); // the last save only changed r0.2
  // Somebody else saved this text, and this person did the next step in the same second.
  place.setProject(`version = version + 1, changed_by = ${rajesh}`);
  place.giveRole(rajesh, 'project_admin', place.projectId('SDC'));
  assert.equal(refused(place, () => place.save(given, { by: place.person(rajesh), version: 4 }))[0], 409);
});

test('each field alone is a difference', async (t) => {
  const { save, by, changes } = await saved(t);
  const alone = [
    [{ title: 'Other' }, 'Title'],
    [{ description: 'Other' }, 'Description'],
    [{ customer: 'SOFTSMITH' }, 'Customer'],
    [{ compliance_owner: 'Priya Das' }, 'Compliance owner'],
  ];
  let given = FULL;
  for (const [index, [one, name]] of alone.entries()) {
    given = { ...given, ...one };
    assert.equal(save(given, { by }).data.version, index + 2);
    assert.deepEqual(
      changes().map(([field]) => field),
      [name],
    );
  }
});

test('"update" without a difference writes nothing, also when the revision is approved', async (t) => {
  const { save, by, approve, all, projects } = await saved(t);
  const same = { ...FULL, title: ' Software  Development Center ', customer: 'aismith' };
  for (const prepare of [() => {}, approve]) {
    prepare();
    const before = all();
    assert.deepEqual(save(same, { by }), projects.getProject(by, 'SDC'));
    assert.deepEqual(all(), before);
  }
});

test('RULE-PRJ-15, RULE-PRJ-20: nobody saves a project in review or an archived one', async (t) => {
  for (const [set, rule, status, why] of [
    ["status = 'in_review'", 'RULE-PRJ-15', 'in_review', /in review/],
    ["status = 'approved', is_active = 0", 'RULE-PRJ-20', 'archived', /archived/],
    ["status = 'in_review', is_active = 0", 'RULE-PRJ-20', 'archived', /archived/],
  ]) {
    const place = await saved(t);
    const { save, setProject, projects, by } = place;
    setProject(set);
    for (const as of ['update', 'revision'])
      for (const title of ['Other', 'Software Development Center'])
        assert.equal(refused(place, () => save({ ...FULL, title }, { as }))[1], rule);
    const answer = projects.getProject(by, 'SDC');
    assert.ok(fits(answer), JSON.stringify(fits.errors));
    assert.equal(answer.data.status, status);
    assert.equal(answer.can.save.ok, false);
    assert.match(answer.can.save.why, why);
    assert.equal(answer.data.archived !== null, status === 'archived');
  }
});

test('RULE-PRJ-01: a title of another project is refused, the own one in another form is not', async (t) => {
  const place = await saved(t);
  const { create, save, by, setProject } = place;
  create({ code: 'OTHER', title: 'Größe' });
  setProject('is_active = 0', 'OTHER');
  assert.deepEqual(
    refused(place, () => save({ ...FULL, title: 'GRÖSSE' }, { by })),
    [422, 'RULE-PRJ-01', { title: 'Another project already has this title.' }],
  );
  const title = 'SOFTWARE development center';
  assert.equal(save({ ...FULL, title }, { by }).data.profile.title, title);
});

test('the texts are checked like those of a new project', async (t) => {
  const place = await saved(t);
  const { save, by } = place;
  assert.equal(refused(place, () => save({ ...FULL, title: ' ' }, { by }))[0], 400);
});

test('RULE-ACC-10: who lost the role after the check of the request saves nothing', async (t) => {
  const place = await saved(t);
  const { save, by, change, giveRole, projectId } = place;
  const lose = (sql) => change((transaction) => transaction.run(sql, [rajesh]));
  lose('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?');
  const attempt = () => refused(place, () => save({ ...FULL, title: 'Other' }, { by })).slice(0, 2);
  assert.deepEqual(attempt(), [403, 'not_allowed']);
  // A role without this feature, or in another project, does not help.
  giveRole(rajesh, 'team_member', projectId('SDC'));
  place.create({ code: 'OTHER', title: 'Second' });
  giveRole(rajesh, 'project_admin', projectId('OTHER'));
  assert.deepEqual(attempt(), [403, 'not_allowed']);
  // Nor does a repeat or a save without a difference tell anything.
  assert.equal(refused(place, () => save(FULL, { by }))[0], 403);
  lose('UPDATE user SET is_active = 0 WHERE id = ?');
  assert.deepEqual(attempt(), [403, 'not_allowed']);
});

test('RULE-ACT-04: the entry names the role that allows the save now, not the one of the check', async (t) => {
  const { save, by, giveRole, change, entries } = await saved(t);
  giveRole(rajesh, 'platform_admin');
  change((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id IS NOT NULL', [rajesh]),
  );
  assert.equal(by.role, 'Project admin');
  save({ ...FULL, title: 'Other' }, { by });
  assert.equal(entries().at(-1).role, 'Platform admin');
});

test('BR-PRJ-04, S04-4: with another customer every row of the project changes, and only org_id in earlier ones', async (t) => {
  const { save, by, approve, add, projectId, revisions, database, create, access, projects } = await saved(t);
  create({ code: 'OTHER', title: 'Second', customer: 'AISMITH' });
  approve();
  const id = projectId('SDC');
  const [first] = revisions();
  add('project_choice', { org_id: 2, revision_id: first.id, kind: 'pack', value: 'dpdp' });
  add('project_approval', { org_id: 2, project_id: id, revision_id: first.id, step: 'approved' });
  const other = projectId('OTHER');
  const { id: otherRevision } = database.get('SELECT id FROM project_revision WHERE project_id = ?', [other]);
  add('project_choice', { org_id: 2, revision_id: otherRevision, kind: 'pack', value: 'dpdp' });
  add('project_approval', { org_id: 2, project_id: other, revision_id: otherRevision, step: 'sent' });
  const rowsOf = (table) => database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row }));
  const [choices, approvals] = [rowsOf('project_choice'), rowsOf('project_approval')];
  const { data } = save({ ...FULL, customer: 'SOFTSMITH' }, { by });
  assert.equal(data.profile.customer, 'SOFTSMITH');
  const all = database.all('SELECT * FROM project_revision WHERE project_id = ? ORDER BY number', [id]);
  assert.deepEqual({ ...all[0] }, { ...first, org_id: 1 }); // still names AISMITH, saved by the same person
  assert.deepEqual([all[1].org_id, all[1].customer_id], [1, 1]);
  const [kept, foreign, added] = rowsOf('project_choice');
  assert.deepEqual([kept, foreign], [{ ...choices[0], org_id: 1 }, choices[1]]);
  assert.deepEqual([added.org_id, added.kind, added.revision_id], [1, 'pack_removed', all[1].id]);
  assert.deepEqual(rowsOf('project_approval'), [{ ...approvals[0], org_id: 1 }, approvals[1]]);
  assert.equal(projects.findProject('SDC').org_id, 1);
  assert.equal(projects.findProject('OTHER').org_id, 2);
  assert.equal(
    database.get('SELECT org_id FROM project_revision WHERE project_id = ?', [projectId('OTHER')]).org_id,
    2,
  );
  assert.deepEqual([...projects.lostRows(), ...access.lostRows()], []);
});

test('RULE-ACC-04: the customer stays while its people have a role in the project', async (t) => {
  const place = await saved(t);
  const { save, by, giveRole, projectId, change } = place;
  giveRole(elena, 'team_member', projectId('SDC'));
  const text = '1 person of another company has a role in this project. Take the role away first.';
  for (const customer of ['', 'SOFTSMITH', 'Quite New'])
    assert.deepEqual(
      refused(place, () => save({ ...FULL, customer }, { by })), // also no new organization
      [422, 'RULE-ACC-04', { customer: text }],
    );
  save({ ...FULL, title: 'Other' }, { by }); // everything else can change
  giveRole(PEOPLE.paul, 'project_admin', projectId('SDC'));
  assert.match(refusal(() => save({ customer: '' }, { by }))[2].customer, /^2 people of another company have a role/);
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id IN (3, 4)'));
  save({ ...FULL, customer: 'SOFTSMITH' }, { by });
});

test('RULE-ACC-04: a person of a customer cannot give the project away', async (t) => {
  const place = await saved(t);
  const { save, person, giveRole, projectId } = place;
  giveRole(elena, 'project_admin', projectId('SDC'));
  const by = person(elena);
  for (const customer of ['', 'SOFTSMITH', 'Quite New'])
    assert.deepEqual(
      refused(place, () => save({ ...FULL, customer }, { by })),
      [422, 'RULE-ACC-04', { customer: 'The customer has to stay your own company, AISMITH.' }],
    );
  assert.equal(save({ ...FULL, customer: 'aismith', title: 'Other' }, { by }).data.version, 2);
});

test('BR-ACT-04, RULE-ACT-01: one entry with every value before and after', async (t) => {
  const { save, by, entries, changes, approve } = await saved(t);
  const before = entries().length;
  save({ title: 'New', description: 'A\nB', customer: 'softsmith', compliance_owner: 'Priya Das' }, { by });
  assert.equal(entries().length, before + 1);
  const entry = entries().at(-1);
  assert.deepEqual(
    [entry.action, entry.area, entry.user_name, entry.role, entry.project_code, entry.item_code, entry.text],
    ['project_save', 'setup', 'Rajesh V', 'Project admin', 'SDC', 'SDC', 'saved the project New in r0.1'],
  );
  assert.deepEqual(changes(), [
    ['Title', 'Software Development Center', 'New'],
    ['Description', 'Teams order.', 'A\nB'],
    ['Customer', 'AISMITH', 'SOFTSMITH'],
    ['Compliance owner', '', 'Priya Das'],
  ]);
  const now = { title: 'New', description: 'A\nB', compliance_owner: 'Priya Das' };
  save({ ...now, customer: 'Quite New' }, { by });
  assert.deepEqual(changes(), [['New customer', 'SOFTSMITH', 'Quite New']]);
  save({ ...now, customer: 'Quite New' }, { by, as: 'revision' });
  assert.deepEqual(
    [entries().at(-1).action, entries().at(-1).text],
    ['project_save_revision', 'saved the project New as the new revision r0.2'],
  );
  assert.deepEqual(changes(), [['Revision', 'r0.1', 'r0.2']]);
  approve();
  save({ ...now, title: 'Newer', customer: 'Quite New' }, { by });
  assert.equal(entries().at(-1).action, 'project_save');
  assert.deepEqual(changes(), [
    ['Revision', 'r0.2', 'r0.3'],
    ['Title', 'New', 'Newer'],
  ]);
});

test('AD-8: when the entry cannot be written, nothing is saved', async (t) => {
  const place = await saved(t);
  const nameless = { id: rajesh, name: '', role: 'Project admin' };
  const before = place.all();
  assert.throws(
    () => place.save({ ...FULL, title: 'Other', customer: 'Quite New' }, { by: nameless }),
    /needs a person/,
  );
  assert.deepEqual(place.all(), before);
});
