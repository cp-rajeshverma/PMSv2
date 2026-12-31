// Who may read what in RAM. Every route is asked by everybody.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import usageContract from '../../06_usage/02_code/ram/server/contract.json' with { type: 'json' };
import contract from '../02_code/ram/server/contract.json' with { type: 'json' };
import { line, PEOPLE, ramOf, SDC, SIARAM, USAGE } from './place.mjs';

const { meera, rajesh, tom, elena } = PEOPLE;
const PAGES = ['overview', 'usage', 'usage/sessions'];
const ONLY_OWN = 'Tokens and cost are shown only to people of the company that runs this platform.';

/** Rajesh is project admin of SIARAM and SDC, Tom has no role, and Elena of AISMITH is project admin of SDC. */
async function placeOf(t) {
  const place = await ramOf(t);
  await place.publishList(SIARAM, SDC, line('OCP', { title: 'A third one', customer: 'RV Tech' }));
  for (const code of ['SIARAM', 'SDC', 'OCP']) await place.publishRun(code, 1, { usage: USAGE });
  await place.look();
  place.addPeople();
  for (const code of ['SIARAM', 'SDC']) place.giveRole(rajesh, 'project_admin', code);
  place.giveRole(elena, 'project_admin', 'SDC');
  const statusOf = async (code, by) =>
    Promise.all(PAGES.map(async (page) => (await place.get(`/projects/${code}/${page}`, { by })).status));
  return { ...place, statusOf };
}

test('BR-DSH-05, RULE-DSH-01: every route of RAM is asked here, and none changes something', () => {
  const operations = [contract, usageContract].flatMap((one) => Object.values(one.operations));
  assert.deepEqual(operations.map(({ method, address }) => `${method} ${address}`).sort(), [
    'GET /api/v1/projects',
    ...PAGES.map((page) => `GET /api/v1/projects/:code/${page}`),
  ]);
});

test('BR-DSH-05, S03-8: each person sees only the projects with a role, by title, and another one does not exist', async (t) => {
  const { codes, statusOf, get } = await placeOf(t);
  assert.deepEqual(await codes({ by: meera }), ['OCP', 'SIARAM', 'SDC']);
  assert.deepEqual(await codes({ by: rajesh }), ['SIARAM', 'SDC']);
  assert.deepEqual(await codes({ by: elena }), ['SDC']);
  assert.deepEqual(await statusOf('OCP', meera), [200, 200, 200]);
  assert.deepEqual(await statusOf('SDC', rajesh), [200, 200, 200]);
  assert.deepEqual(await statusOf('OCP', rajesh), [404, 404, 404]);
  assert.deepEqual(await statusOf('SIARAM', elena), [404, 404, 404]);
  const withoutNumber = async (code) => {
    const { request: _request, ...body } = (await get(`/projects/${code}/overview`, { by: rajesh })).body;
    return body;
  };
  assert.deepEqual(await withoutNumber('OCP'), await withoutNumber('NEVER'));
});

test('BR-DSH-05: without a role, and without signing in, everything is refused', async (t) => {
  const { get, statusOf } = await placeOf(t);
  const { status, body } = await get('/projects', { by: tom });
  assert.deepEqual(
    [status, body.code, body.message],
    [403, 'not_allowed', 'This needs a role in a project. Ask a project admin.'],
  );
  assert.deepEqual(await statusOf('SIARAM', tom), [404, 404, 404]);
  assert.equal((await get('/projects', { by: null })).status, 401);
  assert.deepEqual(await statusOf('SIARAM', null), [401, 401, 401]);
});

test('BR-USE-09, RULE-USE-19: a person of a customer gets nothing about tokens and cost, also as project admin', async (t) => {
  const { statusOf, get, good, server, cookieOf, modules } = await placeOf(t);
  assert.deepEqual(await statusOf('SDC', elena), [200, 403, 403]);
  for (const page of ['usage', 'usage/sessions']) {
    const { body } = await get(`/projects/SDC/${page}`, { by: elena });
    assert.deepEqual([body.code, body.message], ['not_allowed', ONLY_OWN]);
  }
  const shown = JSON.stringify([
    await good('/projects', { by: elena }),
    await good('/projects/SDC/overview', { by: elena }),
  ]);
  assert.doesNotMatch(shown, /token|cost|usage|\$/i);
  const canSeeCost = async (by) => {
    const answer = await server().inject({ url: '/api/v1/account', headers: { cookie: cookieOf(by) } });
    return answer.json().can.cost;
  };
  assert.deepEqual(await canSeeCost(elena), { ok: false, why: ONLY_OWN });
  assert.deepEqual([await canSeeCost(rajesh), await canSeeCost(meera)], [{ ok: true }, { ok: true }]);
  // The service refuses too, when somebody calls it in another way.
  const { usage } = modules();
  for (const name of ['readPublishedUsage', 'listUsageSessions'])
    assert.throws(() => usage[name]({ id: elena }, 'SDC', { page: 1 }), { status: 403 }, name);
});

test('RULE-DSH-06: a project that is archived is not in the own account either, until it is restored', async (t) => {
  const { publishList, look, modules, server, cookieOf } = await placeOf(t);
  const mine = async () => {
    const headers = { cookie: cookieOf(rajesh) };
    const answer = await server().inject({ method: 'GET', url: '/api/v1/account', headers });
    return answer.json().data.projects.map(({ project }) => project);
  };
  const before = await mine();
  assert.ok(before.includes('SDC'));
  await publishList(SIARAM, { ...SDC, status: 'archived' });
  await look();
  assert.deepEqual(
    await mine(),
    before.filter((code) => code !== 'SDC'),
  );
  assert.deepEqual(modules().access.lostRows(), []);
  await publishList(SIARAM, SDC);
  await look();
  assert.deepEqual(await mine(), before);
});

test('RULE-USE-19, RULE-DSH-07: when a project gets another customer, its usage goes along, and people of the own company keep both', async (t) => {
  const { publishList, look, codes, good, idOf, rows } = await placeOf(t);
  await publishList(SIARAM, { ...SDC, customer: 'RV Tech' });
  await look();
  assert.ok((await codes({ by: rajesh })).includes('SDC'));
  assert.equal((await good('/projects/SDC/usage', { by: rajesh })).data.sum.entries, 7);
  const owners = new Set(
    rows('published_usage')
      .filter((row) => row.project_id === idOf('SDC'))
      .map(({ org_id }) => org_id),
  );
  assert.equal(owners.size, 1);
  assert.equal((await good('/projects/SDC/overview', { by: rajesh })).data.customer, 'RV Tech');
});
