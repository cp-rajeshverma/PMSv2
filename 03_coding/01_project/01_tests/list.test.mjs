// The list of projects: who sees which, in which order, and how many wait for approval.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitsList, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;

/** Four projects: SDC of AISMITH, OCP of RV Tech, OWN and LAST without a customer. */
async function listOf(t) {
  const place = await siaOf(t);
  const { create, projects, person } = place;
  create({ customer: 'AISMITH' });
  create({ code: 'OCP', title: 'Open Capability Platform', customer: 'RV Tech' });
  create({ code: 'OWN', title: 'Own' });
  create({ code: 'LAST', title: 'A first letter does not count' });
  const list = (id, query = {}) => {
    const answer = projects.listProjects(person(id), { limit: 100, ...query });
    assert.ok(fitsList(answer), JSON.stringify(fitsList.errors));
    return answer;
  };
  const codes = (id, query) => list(id, query).data.map(({ code }) => code);
  return { ...place, list, codes };
}

test('PRJ-10: a platform admin sees every project, as it was created, archived ones last', async (t) => {
  const { list, codes, setProject } = await listOf(t);
  assert.deepEqual(codes(meera), ['SDC', 'OCP', 'OWN', 'LAST']);
  setProject('is_active = 0');
  assert.deepEqual(codes(meera), ['OCP', 'OWN', 'LAST', 'SDC']);
  const { data, more, waiting, can } = list(meera);
  assert.deepEqual([more, waiting, can], [false, 0, { create: { ok: true } }]);
  assert.deepEqual(data[3], {
    code: 'SDC',
    title: 'Software Development Center',
    customer: 'AISMITH',
    domain: null,
    status: 'archived',
    revision: 'r0.1',
    saved_at: '2026-12-27T10:00:00Z',
    saved_by: 'Meera Shah',
    can: { open: { ok: true } },
  });
  assert.equal(data[1].customer, '');
});

test('a row shows the current revision, and who saved it', async (t) => {
  const { list, save, giveRole, projectId, person, later } = await listOf(t);
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  later(1);
  save({ title: 'New title', customer: 'AISMITH' }, { as: 'revision', by: person(rajesh) });
  const { data } = list(rajesh);
  assert.equal(data.length, 1);
  const [{ title, revision, saved_at, saved_by }] = data;
  assert.deepEqual([title, revision, saved_at, saved_by], ['New title', 'r0.2', '2026-12-27T10:01:00Z', 'Rajesh V']);
});

test('BR-PRJ-01, S03-8: others see only projects in which they have a role, and no number of the rest', async (t) => {
  const { list, codes, giveRole, projectId, setProject } = await listOf(t);
  giveRole(elena, 'project_admin', projectId('SDC'));
  giveRole(tom, 'team_member', projectId('OCP'));
  giveRole(tom, 'project_admin', projectId('LAST'));
  setProject("status = 'in_review'");
  assert.deepEqual(codes(elena), ['SDC']);
  assert.equal(list(elena, { limit: 1 }).more, false);
  assert.equal(list(elena).waiting, 0); // may not approve
  assert.deepEqual(codes(tom), ['OCP', 'LAST']);
  assert.deepEqual(codes(paul), []);
  const why = 'Your role in this project does not include this.';
  assert.deepEqual(
    list(tom).data.map(({ can }) => can.open),
    [{ ok: false, why }, { ok: true }],
  );
  assert.equal(list(tom).can.create.ok, true);
  assert.equal(list(paul).can.create.ok, false);
});

test('an initiator with this feature sees the projects of the own company, as the check allows', async (t) => {
  const { codes, giveRole, change, access, projects } = await listOf(t);
  giveRole(paul, 'initiator');
  assert.deepEqual(codes(paul), []);
  change((transaction) =>
    transaction.run(
      `INSERT INTO role_feature_map (org_id, role_id, feature_id, created_at, changed_at)
       SELECT 1, r.id, f.id, 'x', 'x' FROM role r, feature f WHERE r.code = 'initiator' AND f.code = 'project.list'`,
    ),
  );
  assert.deepEqual(codes(paul), ['SDC']);
  const allowed = ['SDC', 'OCP', 'OWN', 'LAST'].filter((code) =>
    access.mayUse(paul, 'project.list', projects.findProject(code)),
  );
  assert.deepEqual(allowed, ['SDC']);
});

test('the filter by status knows archived ones only as archived', async (t) => {
  const { codes, setProject } = await listOf(t);
  setProject("status = 'in_review'", 'OCP');
  setProject("status = 'approved'", 'OWN');
  setProject("status = 'approved', is_active = 0", 'LAST');
  const found = ['draft', 'in_review', 'approved', 'archived'].map((status) => codes(meera, { status }));
  assert.deepEqual(found, [['SDC'], ['OCP'], ['OWN'], ['LAST']]);
});

test('S03-7: the limit cuts the list and says that there is more', async (t) => {
  const { list, codes } = await listOf(t);
  assert.deepEqual(codes(meera, { limit: 3 }), ['SDC', 'OCP', 'OWN']);
  assert.equal(list(meera, { limit: 3 }).more, true);
  assert.equal(list(meera, { limit: 4 }).more, false);
});

test('waiting counts all projects in review, whatever the filter and the limit', async (t) => {
  const { list, setProject } = await listOf(t);
  for (const code of ['SDC', 'OCP']) setProject("status = 'in_review'", code);
  assert.equal(list(meera, { status: 'draft', limit: 1 }).waiting, 2);
  setProject('is_active = 0');
  assert.equal(list(meera).waiting, 1);
});
