// Who may do what with journeys (BR-DIS-16, RULE-DIS-46) on every route, and that nothing of them gets into the server log (S06-4).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import contract from '../02_code/sia/server/journeys-contract.json' with { type: 'json' };
import { journeyApi } from '../02_code/sia/server/service.mjs';
import { mockupAnswer, mockupsOf, mockupText } from './mockups.mjs';
import { elena, meera, paul, rajesh, tom } from './place.mjs';
import { asked, journeyText, planningOf, planText, textAnswer } from './planning.mjs';

const WRITERS = [
  ...['product_owner', 'business_analyst', 'experience_designer', 'team_member', 'project_admin'], // RULE-DIS-46
];
/** One good request for each route. Plan, journeys and the mockup SCR-01 are saved. */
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
  readMockup: { method: 'GET', path: '/mockups/SCR-01', feature: 'run.read' },
  readMockupPrompt: { method: 'GET', path: '/mockups/SCR-01/prompt' },
  checkMockupAnswer: {
    ...{ method: 'POST', path: '/mockups/SCR-01/check' },
    body: (_body, { made_from }) => ({ kind: 'answer', content: mockupAnswer(), made_from }),
  },
  saveMockup: { method: 'PUT', path: '/mockups/SCR-01', body: (_body, ofMockup) => ofMockup },
  readMockupPage: { isPage: true, feature: 'run.read' },
};

async function rightsOf(t) {
  const place = await mockupsOf(t);
  await place.keepMockup('SCR-01');
  const body = await place.bodyFor('UJ-01', journeyText());
  const ofMockup = await place.mockupBody('SCR-01');
  const go = async ({ method, path, body: make, isPage }, given = {}) => {
    if (!isPage) return place.ask(method, path, { ...(make ? { body: make(body, ofMockup) } : {}), ...given });
    const { statusCode } = await place.page('SCR-01', '', 'cookie' in given ? { by: null } : given);
    return { status: statusCode, body: {} };
  };
  return { ...place, go };
}

test('S05-3, BR-DIS-16: every route of journeys and mockups is tested here, and names its feature', () => {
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
    () => discovery.saveJourneyAnswers(by, 'SDC', 'RUN-001', 'UJ-01', ROUTES.saveChunkAnswers.body()),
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

test('S06-4: a mockup, its prompt and its preview are in no line of the server log, and in no entry', async (t) => {
  const place = await mockupsOf(t);
  const { look, keepMockup, page, refused, putMockup, mockupBody, lines, database } = place;
  const secret = '<h1>Secret</h1>';
  const { data } = await look('SCR-02', secret);
  await page('SCR-02', `?preview=${data.preview}`);
  await page('SCR-02', `?preview=${'x'.repeat(32)}`);
  await keepMockup('SCR-02', mockupText(secret), {
    questions: [{ section: '', question: 'Secret?', answer: 'Secret' }],
  });
  await refused(async () => putMockup('SCR-02', await mockupBody('SCR-02', mockupText(`${secret}<script>`))));
  const all = lines.join('\n');
  assert.ok(all.includes('/mockups/:screen/page') && !all.includes('Secret') && !all.includes(data.preview));
  assert.ok(!JSON.stringify(database.all('SELECT * FROM activity')).includes('Secret'));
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
