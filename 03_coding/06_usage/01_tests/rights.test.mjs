// Tokens and cost are only for the own company (RULE-USE-19, RULE-ACC-11), whatever is asked and however.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import contract from '../02_code/sia/server/contract.json' with { type: 'json' };
import { usageApi } from '../02_code/sia/server/service.mjs';
import { elena, example, formOf, meera, NEW_MODEL, ONLY_OWN, OPUS, paul, rajesh, tom, usageOf } from './place.mjs';

/** One good request for each route. A route without one here fails the tests. */
const REQUESTS = {
  listUsage: () => ({}),
  listProjectUsage: () => ({}),
  listModels: () => ({}),
  addModel: () => ({ body: NEW_MODEL }),
  updateModel: () => ({ body: formOf(example('listModels').data[2], { offered: false }) }),
};
const ONLY_ADMINS = ['usage.read_platform', 'price.update'];
const routes = Object.entries(contract.operations).map(([name, { method, address, feature }]) => ({
  ...{ name, method, feature, isOfPlatform: ONLY_ADMINS.includes(feature) },
  path: address.replace('/api/v1', '').replace(':code', 'SDC').replace(':model', OPUS),
}));
const asking = (place, { name, method, path }, by) =>
  place.go(method, path, { by, ...REQUESTS[name](), key: `key-of-${name}-and-${by}` });

test('S05-3: every route of the contract is built, and is tested here', () => {
  const names = routes.map(({ name }) => name).sort();
  assert.deepEqual(Object.keys(usageApi({}).handlers).sort(), names);
  assert.deepEqual(Object.keys(REQUESTS).sort(), names);
});

test('S05-3, S03-8: nobody gets in without a session, and who has no role finds nothing', async (t) => {
  const place = await usageOf(t);
  place.count();
  for (const route of routes) {
    const without = { origin: 'https://sia.example.com', 'request-key': 'key-without-anybody' };
    const url = `/api/v1${route.path}`;
    const { statusCode } = await place.server.inject({
      method: route.method,
      url,
      headers: without,
      payload: REQUESTS[route.name]().body,
    });
    assert.equal(statusCode, 401, route.name);
    const [status] = await place.refused(() => asking(place, route, elena));
    assert.equal(status, route.path.startsWith('/projects/') ? 404 : 403, route.name);
  }
  assert.equal((await place.list({}, { code: 'NONE', by: meera })).status, 404);
});

test('BR-USE-09, RULE-USE-19, RULE-ACC-11, BR-ACC-14: a person of a customer gets no tokens and no cost from any route, also as project admin', async (t) => {
  const place = await usageOf(t);
  const { giveRole, projectId, count, started, go, refused, prompt } = place;
  giveRole(elena, 'project_admin', projectId('SDC'));
  // Who writes can name the model, and learns no price with it.
  const { data } = (await prompt({ by: elena })).body;
  assert.equal(data.models.length, 4);
  assert.deepEqual([...new Set(data.models.flatMap(Object.keys))], ['model', 'name']);
  await started('Attempt 2', 'RUN-001');
  count({ prompt: 34_567, answer: 45_678 });
  count({ prompt: 34_567, answer: 45_678, run: 'RUN-002' });
  for (const by of [paul, elena]) {
    for (const route of routes) {
      const [status, code, message] = await refused(() => asking(place, route, by));
      assert.deepEqual([status, code], [403, 'not_allowed'], route.name);
      if (!route.isOfPlatform) assert.equal(message, ONLY_OWN, route.name); // otherwise the feature refuses before
    }
    const all = '/projects/SDC';
    for (const path of [
      ...[`${all}/runs`, `${all}/runs/RUN-001`, `${all}/runs/RUN-002`, `${all}/run-comparisons/RUN-001/RUN-002`],
      ...[`${all}/runs/RUN-002/vision`, `${all}/runs/RUN-002/vision/chunks/A`, `${all}/runs/RUN-002/questions`],
      ...['/account', '/projects'],
    ]) {
      const { status, body } = await go('GET', path, { by });
      assert.equal(status, 200, path);
      const { can, ...rest } = body;
      if (path === '/account') assert.deepEqual(can.cost, { ok: false, why: ONLY_OWN });
      assert.ok(
        !/token|cost|usage|price|\$\d|29,721|estimated/i.test(JSON.stringify(rest)),
        `${path} ${JSON.stringify(rest)}`,
      );
    }
    const run = (await go('GET', `${all}/runs/RUN-001`, { by })).body.data;
    const { left, right } = (await go('GET', `${all}/run-comparisons/RUN-001/RUN-002`, { by })).body.data;
    assert.deepEqual([run.facts, left.facts, right.facts], [[], [], []]); // and it is not said that something is missing
  }
});

test('BR-USE-09, RULE-USE-19: people of the own company see their projects, and only platform admins all of them and the changes', async (t) => {
  for (const [by, ofPlatform] of [
    [meera, true],
    [rajesh, false],
    [tom, false],
  ]) {
    const place = await usageOf(t);
    place.count();
    for (const route of routes) {
      const { status, body } = await asking(place, route, by);
      const isGood = !route.isOfPlatform || ofPlatform;
      assert.equal(
        status,
        isGood ? (route.method === 'POST' ? 201 : 200) : 403,
        `${route.name} ${JSON.stringify(body)}`,
      );
    }
    const { platform } = (await place.list({}, { by })).body.can;
    const { update } = (await place.listModels({ by })).body.can;
    const why = (text) => (ofPlatform ? { ok: true } : { ok: false, why: text });
    assert.deepEqual(
      [platform, update],
      [why(example('listUsage').can.platform.why), why(example('listModels').can.update.why)],
    );
    assert.deepEqual((await place.go('GET', '/account', { by })).body.can.cost, { ok: true });
  }
});

test('RULE-USE-19: each function refuses by itself too, whatever the feature or the check before it said', async (t) => {
  const { usage, person, giveRole, projectId, database, everything } = await usageOf(t);
  giveRole(elena, 'project_admin', projectId('SDC'));
  const model = REQUESTS.updateModel().body;
  const before = everything();
  const refusing = { status: 403, code: 'not_allowed' };
  for (const work of [
    (by) => usage.listUsage(by, 'SDC', { page: 1 }),
    (by) => usage.listProjectUsage(by),
    (by) => usage.listModels(by),
    (by) => usage.addModel(by, NEW_MODEL, database.change),
    (by) => usage.updateModel(by, OPUS, model),
  ])
    assert.throws(() => work(person(elena)), { ...refusing, message: ONLY_OWN });
  for (const work of [
    (by) => usage.addModel(by, NEW_MODEL, database.change),
    (by) => usage.updateModel(by, OPUS, model),
  ])
    assert.throws(() => work(person(rajesh)), refusing); // of the own company, and no platform admin
  assert.deepEqual(everything(), before);
});

test('RULE-USE-19: a role in another project gives the price list and nothing of this project', async (t) => {
  const place = await usageOf(t);
  const { create, approve, person, giveRole, projectId, change, list, listModels, refused } = place;
  create({ code: 'OCP', title: 'Open Capability Platform' }, person(meera, 'Platform admin'));
  approve('OCP');
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [tom]));
  assert.equal((await refused(() => listModels({ by: tom })))[0], 403);
  giveRole(tom, 'qa', projectId('OCP'));
  assert.equal((await listModels({ by: tom })).status, 200);
  assert.equal((await list({}, { by: tom })).status, 404);
  assert.equal((await list({}, { by: tom, code: 'OCP' })).status, 200);
});

test('RULE-USE-19: the features exist, and the two of the platform cannot be given to another role', async (t) => {
  const { database, access } = await usageOf(t);
  const rows = database.all(
    `SELECT f.code, f.is_locked, r.code AS role FROM feature f JOIN role_feature_map m ON m.feature_id = f.id
     JOIN role r ON r.id = m.role_id WHERE f.module = '06_usage' ORDER BY f.code, r.code`,
  );
  const found = Map.groupBy(rows, ({ code }) => code);
  const everybody = [...access.rolesInProject, 'platform_admin'].sort();
  assert.deepEqual(
    [...found].map(([code, list]) => [code, list.map(({ role }) => role), list[0].is_locked]),
    [
      ['price.read', everybody, 0],
      ['price.update', ['platform_admin'], 1],
      ['usage.read', everybody, 0],
      ['usage.read_platform', ['platform_admin'], 1],
    ],
  );
});
