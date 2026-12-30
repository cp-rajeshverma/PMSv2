// Who may do what (BR-VIS-12), on every route, also when the page is bypassed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import contract from '../02_code/sia/server/contract.json' with { type: 'json' };
import { visionApi } from '../02_code/sia/server/service.mjs';
import { TEXTS } from './drafting.mjs';
import { answersOf, formOf, NOTHING, STAFFDESK, visionOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const WRITERS = ['sponsor', 'product_owner', 'business_analyst', 'team_member', 'project_admin'];
const MADE_FROM = { answers: 1, inputs: {}, template: 'r0.1', configuration: { profile: '0'.repeat(64) } };
const LATER = { section: '5', question: 'Who?', answer: 'We' };

/**
 * One good request for each route that is built. RUN-002 is active, has no answers, and could take over those of RUN-001.
 * needsAnswers: they have to be there before.
 */
const ROUTES = {
  readVision: { method: 'GET', path: '', status: 200 },
  calculateFiveYears: { method: 'POST', path: '/five-years', body: { growth: 15, figures: [1] }, status: 200 },
  saveAnswers: { method: 'PUT', path: '/answers', body: { ...STAFFDESK }, status: 200 },
  takeOverAnswers: { method: 'POST', path: '/answers/take-over', body: { from: 'RUN-001' }, status: 201 },
  addLaterAnswers: {
    ...{ method: 'POST', path: '/later-answers', body: { version: 1, answers: [LATER] }, status: 201 },
    needsAnswers: true,
  },
  readPrompt: { method: 'GET', path: '/prompts/missing', status: 200, needsAnswers: true },
  checkAnswer: {
    ...{ method: 'POST', path: '/prompts/missing/check', status: 200 },
    body: { kind: 'answer', content: 'x', made_from: MADE_FROM },
  },
  readVisionChunk: { method: 'GET', path: '/chunks/A', status: 200 },
  saveVisionChunk: {
    ...{ method: 'PUT', path: '/chunks/A', status: 200, needsAnswers: true },
    body: { as: 'update', seen: null, text: TEXTS.A, made_from: MADE_FROM, open_questions: [] },
  },
  readVisionContext: { method: 'GET', path: '/context', status: 200 },
};
const READING = ['readVision', 'calculateFiveYears', 'readVisionChunk', 'readVisionContext'];

async function rightsOf(t) {
  const place = await visionOf(t);
  await place.put(STAFFDESK);
  await place.started('Attempt 2', 'RUN-001');
  const go = ({ method, path, body }, given) => place.ask(method, path, { run: 'RUN-002', body, ...given });
  return { ...place, go };
}

test('S05-3: every route that is built is tested here', () => {
  assert.deepEqual(Object.keys(visionApi({}).handlers).sort(), Object.keys(ROUTES).sort());
  for (const name of Object.keys(ROUTES))
    assert.equal(contract.operations[name].feature, READING.includes(name) ? 'run.read' : 'vision.save', name);
});

test('S05-3: nobody gets in without a session, and a person of another project finds nothing', async (t) => {
  const { go, put, refused, create, approve, person } = await rightsOf(t);
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await put(STAFFDESK, { run: 'RUN-002' });
  for (const [name, route] of Object.entries(ROUTES)) {
    assert.equal((await refused(() => go(route, { cookie: undefined })))[0], 401, name);
    assert.equal((await refused(() => go(route, { by: elena })))[0], 404, name);
    assert.equal((await refused(() => go(route, { by: tom, code: 'OTHER' })))[0], 404, name);
    // Somebody who sees every project gets the same for a run that is not there.
    for (const [code, run] of [
      ['OTHER', 'RUN-001'],
      ['SDC', 'RUN-009'],
      ['SDC', 'RUN-0002'],
    ])
      assert.equal((await refused(() => go(route, { by: meera, code, run })))[0], 404, `${name} ${code} ${run}`);
  }
});

test('BR-VIS-12: a role that only reads is refused every change, and reads everything', async (t) => {
  for (const [name, route] of Object.entries(ROUTES)) {
    const { go, put, refused } = await rightsOf(t);
    if (route.needsAnswers) await put(STAFFDESK, { run: 'RUN-002' });
    if (READING.includes(name)) assert.equal((await go(route, { by: paul })).status, 200, name);
    else assert.equal((await refused(() => go(route, { by: paul })))[0], 403, name);
    assert.equal((await go(route)).status, route.status, name);
  }
});

test('BR-VIS-12: exactly six roles write, and that can be changed later', async (t) => {
  const { access, database, giveRole, change, projectId, put, open, refused } = await visionOf(t);
  const rows = database.all(
    `SELECT f.is_locked, r.code FROM feature f JOIN role_feature_map m ON m.feature_id = f.id
     JOIN role r ON r.id = m.role_id WHERE f.code = 'vision.save' ORDER BY r.code`,
  );
  assert.deepEqual(
    rows.map(({ code }) => code),
    [...WRITERS, 'platform_admin'].sort(),
  );
  assert.ok(rows.every(({ is_locked }) => is_locked === 0));
  // Elena has one role after the other in the project.
  for (const role of access.rolesInProject) {
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [elena]));
    giveRole(elena, role, projectId('SDC'));
    const page = await open({ by: elena });
    const save = () => put(formOf(page, { answers: answersOf({ Q01: `By ${role}` }) }), { by: elena });
    assert.equal(page.can.save.ok, WRITERS.includes(role), role);
    if (WRITERS.includes(role)) assert.equal((await save()).status, 200, role);
    else assert.equal((await refused(save))[0], 403, role);
  }
});

test('BR-VIS-12: a role that was taken away while the request was on its way counts at once', async (t) => {
  const { vision, change, person, database, everything, put } = await rightsOf(t);
  await put(
    { ...NOTHING, seen: null, as: 'update', volumes: [], answers: answersOf({ Q01: 'x' }) },
    { run: 'RUN-002' },
  );
  const by = person(tom, 'Team member'); // what the check gave before the content arrived
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [tom]));
  const seen = { revision: 'r0.1', version: 1 };
  for (const work of [
    () => vision.saveAnswers(by, 'SDC', 'RUN-002', { ...STAFFDESK, seen }),
    () => vision.takeOverAnswers(by, 'SDC', 'RUN-002', { from: 'RUN-001' }, database.change),
    () => vision.addLaterAnswers(by, 'SDC', 'RUN-002', { version: 1, answers: [LATER] }, database.change),
    () => vision.saveVisionChunk(by, 'SDC', 'RUN-002', 'A', ROUTES.saveVisionChunk.body),
  ]) {
    const before = everything();
    assert.throws(work, { status: 403, code: 'not_allowed' });
    assert.deepEqual(everything(), before);
  }
});

test('BR-VIS-13: the entry names the role that allowed the change', async (t) => {
  const { put, visionEntries, open } = await rightsOf(t);
  await put(STAFFDESK, { run: 'RUN-002' });
  await put(formOf(await open({ run: 'RUN-002' })), { run: 'RUN-002', by: rajesh });
  await put(formOf(await open({ run: 'RUN-002' })), { run: 'RUN-002', by: meera });
  assert.deepEqual(
    visionEntries()
      .slice(1)
      .map(({ user_name, role, run_number }) => [user_name, role, run_number]),
    [
      ['Tom Berg', 'Team member', 2],
      ['Rajesh V', 'Project admin', 2],
      ['Meera Shah', 'Platform admin', 2],
    ],
  );
});
