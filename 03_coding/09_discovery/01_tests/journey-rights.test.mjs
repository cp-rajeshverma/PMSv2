// Who may do what with journeys (BR-DIS-16, RULE-DIS-46) on every route, and that nothing of them gets into the server log (S06-4).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import contract from '../02_code/sia/server/journeys-contract.json' with { type: 'json' };
import { journeyApi } from '../02_code/sia/server/service.mjs';
import { elena, meera, paul, rajesh, tom } from './place.mjs';
import { asked, journeyText, planningOf, planText, textAnswer } from './planning.mjs';

const WRITERS = [
  ...['product_owner', 'business_analyst', 'experience_designer', 'team_member', 'project_admin'], // RULE-DIS-46
];
/** One good request for each route that is built. UJ-01 is saved. */
const ROUTES = {
  readJourneys: { method: 'GET', path: '/journeys', feature: 'run.read' },
  readJourneyChunk: { method: 'GET', path: '/journeys/UJ-01', feature: 'run.read' },
  readJourneyPrompt: { method: 'GET', path: '/journeys/UJ-01/prompt' },
  checkJourneyAnswer: {
    ...{ method: 'POST', path: '/journeys/UJ-01/check' },
    body: ({ made_from, text }) => ({ kind: 'answer', content: textAnswer(text), made_from }),
  },
  saveJourneyChunk: { method: 'PUT', path: '/journeys/UJ-01', body: (body) => body },
  saveChunkAnswers: {
    ...{ method: 'PUT', path: '/journeys/UJ-01/answers' },
    body: () => ({ version: 0, answers: [{ question: 'Who?', answer: 'We' }] }),
  },
};

async function rightsOf(t) {
  const place = await planningOf(t);
  await place.plan();
  await place.keep('UJ-01', journeyText());
  const body = await place.bodyFor('UJ-01', journeyText());
  const go = ({ method, path, body: make }, given) =>
    place.ask(method, path, { ...(make ? { body: make(body) } : {}), ...given });
  return { ...place, go };
}

test('S05-3, BR-DIS-16: every route of journeys that is built is tested here, and names its feature', () => {
  assert.deepEqual(Object.keys(journeyApi({}).handlers).sort(), Object.keys(ROUTES).sort());
  for (const [name, { feature = 'journey.save' }] of Object.entries(ROUTES))
    assert.equal(contract.operations[name].feature, feature, name);
});

test('S05-3, S03-8, RULE-DIS-46: nobody gets in without a session or a role, and a role that only reads changes nothing', async (t) => {
  const { go, refused } = await rightsOf(t);
  for (const [name, route] of Object.entries(ROUTES)) {
    assert.equal((await refused(() => go(route, { cookie: undefined })))[0], 401, name);
    assert.equal((await refused(() => go(route, { by: elena })))[0], 404, name);
    assert.equal((await refused(() => go(route, { by: tom, run: 'RUN-009' })))[0], 404, name);
    assert.equal((await refused(() => go(route, { by: tom, code: 'OTHER' })))[0], 404, name);
    if (route.feature === 'run.read') assert.equal((await go(route, { by: paul })).status, 200, name);
    else assert.equal((await refused(() => go(route, { by: paul })))[0], 403, name);
  }
  for (const [name, route] of Object.entries(ROUTES)) assert.equal((await go(route)).status, 200, name);
});

test('RULE-DIS-46: which roles draft journeys', async (t) => {
  const { database, access, change, giveRole, projectId, all } = await planningOf(t);
  const roles = database.all(
    `SELECT r.code, f.is_locked FROM feature f JOIN role_feature_map m ON m.feature_id = f.id
     JOIN role r ON r.id = m.role_id WHERE f.code = 'journey.save' ORDER BY r.code`,
  );
  assert.deepEqual(
    roles.map(({ code, is_locked }) => `${code} ${is_locked}`),
    [...WRITERS, 'platform_admin'].sort().map((role) => `${role} 0`),
  );
  for (const role of access.rolesInProject) {
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [elena]));
    giveRole(elena, role, projectId('SDC'));
    assert.equal((await all({ by: elena })).can.draft.ok, WRITERS.includes(role), role);
  }
});

test('RULE-ACC-10: a role that was taken away while the request was on its way counts at once', async (t) => {
  const { discovery, change, person, everything, bodyFor } = await rightsOf(t);
  const body = await bodyFor('UJ-01', journeyText());
  const by = person(tom, 'Team member');
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [tom]));
  for (const work of [
    () => discovery.saveJourneyChunk(by, 'SDC', 'RUN-001', 'UJ-01', body),
    () => discovery.saveChunkAnswers(by, 'SDC', 'RUN-001', 'UJ-01', ROUTES.saveChunkAnswers.body()),
  ]) {
    const before = everything();
    assert.throws(work, { status: 403, code: 'not_allowed' });
    assert.deepEqual(everything(), before);
  }
});

test('BR-DIS-17: who drafted, what was marked and who answered has an entry with person, role, run and time', async (t) => {
  const { plan, keep, answers, agreed, entries } = await planningOf(t);
  await plan({}, { by: rajesh });
  await keep('UJ-01', journeyText(), { by: meera });
  await answers('UJ-01', [{ question: 'Who?', answer: 'We' }]);
  await answers('UJ-01', [
    { question: 'Who?', answer: 'We' },
    { question: 'When?', answer: 'Soon' },
    { question: 'Why?', answer: 'So' },
  ]);
  await answers('UJ-01', []);
  await agreed([{ action: 'new', kind: 'business', text: 'More.', belongs_to: 'application' }]);
  const chunk = (name) => `Journeys and screens chunk ${name}`;
  assert.deepEqual(
    entries()
      .filter(({ action, text }) => /^chunk_/.test(action) && !text.includes('Vision'))
      .map((row) => [row.user_name, row.role, row.run_number, row.area, row.text]),
    [
      ['Rajesh V', 'Project admin', 1, 'stage_1', `saved ${chunk('PLAN')} in r0.1`],
      ['Meera Shah', 'Platform admin', 1, 'stage_1', `saved ${chunk('UJ-01')} in r0.1`],
      ...['answered a question about UJ-01', 'answered 2 questions about UJ-01', 'changed the answers about UJ-01'].map(
        (text) => [entries().find(({ created_by }) => created_by === tom).user_name, 'Team member', 1, 'stage_1', text],
      ),
      ['SIA', null, 1, 'stage_1', `set ${chunk('PLAN')} to Needs regeneration`],
    ],
  );
});

test('S06-4: texts of journeys, answers, prompts and questions are in no line of the server log, and in no entry', async (t) => {
  const place = await planningOf(t);
  const { good, check, madeBy, keep, put, refused, lines, database, plan, answers, bodyFor } = place;
  const secret = planText().replace('See what was asked for', 'Secret purpose');
  const made_from = await madeBy('PLAN');
  await good(
    check('PLAN', { content: textAnswer(secret, [asked('1', 'Secret question?', 'Secret answer')]), made_from }),
  );
  await good(check('PLAN', { content: 'Secret paste', made_from }));
  await keep('PLAN', secret, { questions: [{ section: '1', question: 'Secret question?', answer: 'Secret' }] });
  await answers('UJ-01', [{ question: 'Secret question?', answer: 'Secret answer' }]);
  await plan();
  const body = await bodyFor('UJ-01', `${journeyText()}Secret\n=== SIA END ===\n`);
  await refused(() => put('UJ-01', body));
  assert.ok(!lines.join('\n').includes('Secret'));
  assert.ok(!JSON.stringify(database.all('SELECT * FROM activity')).includes('Secret'));
});
