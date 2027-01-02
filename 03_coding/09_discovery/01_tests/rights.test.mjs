// Who may do what (BR-DIS-16, RULE-DIS-46), on every route, also when the page is bypassed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import contract from '../02_code/sia/server/contract.json' with { type: 'json' };
import { discoveryApi } from '../02_code/sia/server/service.mjs';
import { answerOf, business, discoveryOf, elena, item, meera, paul, rajesh, tom, wish } from './place.mjs';

const WRITERS = [
  ...['sponsor', 'product_owner', 'business_analyst', 'stakeholder', 'module_sme', 'team_member', 'project_admin'],
];
const SAVE = { as: 'update', seen: null, added: [wish('New')], changed: [], removed: [] };
const [LIST, FIRST] = ['/expectations', '/expectations/EXP-001'];
/** One good request for each route that is built. EXP-001 has NT-0001 to confirm, and NT-0002, a new feature. EXP-002 is a draft. */
const ROUTES = {
  readExpectations: { method: 'GET', path: LIST, feature: 'run.read', status: 200 },
  readRequirements: { method: 'GET', path: '/requirements?kind=business', feature: 'run.read', status: 200 },
  saveExpectations: { method: 'POST', path: LIST, body: () => SAVE, status: 201 },
  takeOverExpectations: { method: 'POST', path: `${LIST}/take-over`, body: () => ({ from: 'RUN-001' }), status: 409 },
  readTranslationPrompt: { method: 'GET', path: `${LIST}/prompt`, status: 200 },
  checkTranslation: {
    method: 'POST',
    path: `${LIST}/prompt/check`,
    body: ({ translation }) => translation,
    status: 200,
  },
  saveTranslation: { method: 'POST', path: `${LIST}/translation`, body: ({ translation }) => translation, status: 201 },
  answerExpectation: {
    ...{ method: 'POST', path: `${FIRST}/answers`, status: 201 },
    body: () => ({ version: 2, explanation: 'Otherwise', answers: [] }),
  },
  confirmExpectation: {
    ...{ method: 'POST', path: `${FIRST}/confirm`, status: 200, feature: 'requirement.confirm' },
    body: () => ({ version: 2, requirements: [{ id: 'NT-0001', version: 1 }], on_behalf_of: '' }),
  },
  changeRequirement: {
    method: 'PUT',
    path: '/requirements/NT-0001',
    body: () => ({ version: 1, text: 'x' }),
    status: 200,
  },
  decideFeature: {
    ...{ method: 'POST', path: '/requirements/NT-0002/decide', status: 200, feature: 'requirement.confirm_feature' },
    body: () => ({ version: 1, decision: 'confirm', reason: '' }),
  },
};

async function rightsOf(t) {
  const place = await discoveryOf(t);
  const { say, translate, madeFrom } = place;
  await say(['One']);
  await translate([item('EXP-001', [business('Leave.'), business('Swap.', { belongs_to: 'new' })])]);
  await say(['Two']);
  const translation = { content: answerOf([item('EXP-002', [business('Two.')])]), made_from: await madeFrom() };
  const go = ({ method, path, body }, given) =>
    place.ask(method, path, { ...(body ? { body: body({ translation }) } : {}), ...given });
  return { ...place, go };
}

test('S05-3, BR-DIS-16: every route that is built is tested here, and names its feature', () => {
  assert.deepEqual(Object.keys(discoveryApi({}).handlers).sort(), Object.keys(ROUTES).sort());
  for (const [name, { feature = 'expectation.save' }] of Object.entries(ROUTES))
    assert.equal(contract.operations[name].feature, feature, name);
});

test('S05-3, S03-8: nobody gets in without a session, and a person of another project or for another run finds nothing', async (t) => {
  const { go, refused, create, approve, person, withOwner } = await rightsOf(t);
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  for (const [name, route] of Object.entries(ROUTES)) {
    assert.equal((await refused(() => go(route, { cookie: undefined })))[0], 401, name);
    assert.equal((await refused(() => go(route, { by: elena })))[0], 404, name);
    assert.equal((await refused(() => go(route, { by: tom, code: 'OTHER' })))[0], 404, name);
  }
  withOwner();
  for (const [name, route] of Object.entries(ROUTES))
    for (const run of ['RUN-009', 'RUN-0002'])
      assert.equal((await refused(() => go(route, { by: elena, run })))[0], 404, `${name} ${run}`);
  for (const path of ['/expectations/EXP-077/confirm', '/requirements/NT-0077'])
    assert.equal(
      (
        await refused(() =>
          go(
            { ...(path.includes('confirm') ? ROUTES.confirmExpectation : ROUTES.changeRequirement), path },
            { by: tom },
          ),
        )
      )[0],
      404,
    );
});

test('RULE-DIS-46: a role that only reads is refused every change, and reads everything', async (t) => {
  for (const [name, route] of Object.entries(ROUTES)) {
    const { go, refused, withOwner } = await rightsOf(t);
    withOwner();
    if (route.feature === 'run.read') assert.equal((await go(route, { by: paul })).status, 200, name);
    else assert.equal((await refused(() => go(route, { by: paul })))[0], 403, name);
    const by = name === 'decideFeature' ? elena : tom;
    assert.equal((await go(route, { by })).status, route.status, name);
  }
});

test('RULE-DIS-46, RULE-DIS-16: which roles have each feature, and only that of the product owner can never change', async (t) => {
  const { database, access, change, giveRole, projectId, open, post } = await discoveryOf(t);
  const rolesOf = (feature) =>
    database
      .all(
        `SELECT r.code, f.is_locked FROM feature f JOIN role_feature_map m ON m.feature_id = f.id
         JOIN role r ON r.id = m.role_id WHERE f.code = ? ORDER BY r.code`,
        [feature],
      )
      .map(({ code, is_locked }) => `${code} ${is_locked}`);
  const all = [...WRITERS, 'platform_admin'].sort().map((role) => `${role} 0`);
  assert.deepEqual(rolesOf('expectation.save'), all);
  assert.deepEqual(rolesOf('requirement.confirm'), all);
  assert.deepEqual(rolesOf('requirement.confirm_feature'), ['product_owner 1']);
  for (const role of access.rolesInProject) {
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [elena]));
    giveRole(elena, role, projectId('SDC'));
    const isWriter = WRITERS.includes(role);
    assert.equal((await open({ by: elena })).can.save.ok, isWriter, role);
    assert.equal((await post({ added: [wish(role)] }, { by: elena })).status, isWriter ? 201 : 403, role);
  }
});

test('RULE-ACC-10: a role that was taken away while the request was on its way counts at once', async (t) => {
  const { discovery, change, person, database, everything, withOwner, madeFrom } = await rightsOf(t);
  withOwner();
  const made_from = await madeFrom();
  const [by, owner] = [person(tom, 'Team member'), person(elena, 'Product owner')]; // what the check gave before the content arrived
  change((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id IN (?, ?)', [tom, elena]),
  );
  const at = ['SDC', 'RUN-001'];
  for (const work of [
    () => discovery.saveExpectations(by, ...at, SAVE, database.change),
    () => discovery.takeOverExpectations(by, ...at, { from: 'RUN-001' }, database.change),
    () => discovery.saveTranslation(by, ...at, { content: 'x', made_from }, database.change),
    () => discovery.answerExpectation(by, ...at, 'EXP-001', ROUTES.answerExpectation.body(), database.change),
    () => discovery.confirmExpectation(by, ...at, 'EXP-001', ROUTES.confirmExpectation.body()),
    () => discovery.changeRequirement(by, ...at, 'NT-0001', { version: 1, text: 'x' }),
    () => discovery.decideFeature(owner, ...at, 'NT-0002', ROUTES.decideFeature.body()),
  ]) {
    const before = everything();
    assert.throws(work, { status: 403, code: 'not_allowed' });
    assert.deepEqual(everything(), before);
  }
});

test('BR-DIS-17: each entry names the person, the role that allowed it, the run and the time', async (t) => {
  const { go, ownEntries } = await rightsOf(t);
  await go(ROUTES.saveExpectations, { by: rajesh });
  await go(ROUTES.confirmExpectation, { by: meera });
  assert.deepEqual(
    ownEntries()
      .slice(-2)
      .map((row) => [row.user_name, row.role, row.run_number, row.area, row.created_at]),
    [
      ['Rajesh V', 'Project admin', 1, 'stage_1', '2026-12-27T10:00:00Z'],
      ['Meera Shah', 'Platform admin', 1, 'stage_1', '2026-12-27T10:00:00Z'],
    ],
  );
});
