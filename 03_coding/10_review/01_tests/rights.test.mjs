// Who may do what (BR-REV-10), on every route, also when the page is bypassed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import contract from '../02_code/sia/server/contract.json' with { type: 'json' };
import { reviewApi } from '../02_code/sia/server/service.mjs';
import { elena, meera, PO, paul, rajesh, reviewsOf, tom, XD } from './place.mjs';

const C = '/runs/RUN-001/documents/SDC-VISION-001/chunks/C';
const DECISION = { version: 3, role: PO, seen: null, decision: 'validated', comment: '', decided_by: '' };
const ROUTES = {
  readWaiting: { method: 'GET', path: '/waiting-reviews' },
  readSectionReview: { method: 'GET', path: '/runs/RUN-001/review' },
  listReviews: { method: 'GET', path: '/runs/RUN-001/reviews' },
  readChunkReview: { method: 'GET', path: `${C}/review` },
  sendForReview: {
    method: 'POST',
    path: `${C}/send-for-review`,
    body: { version: 2 },
    feature: 'chunk.send_for_review',
  },
  reviewChunk: { method: 'POST', path: `${C}/review`, body: DECISION, feature: 'chunk.review' },
};
const REVIEWERS = [
  ...['sponsor', PO, 'business_analyst', 'stakeholder', 'module_sme', 'architect', 'dev_lead', 'dba', XD, 'qa'],
];
const WRITERS = ['sponsor', PO, 'business_analyst', XD, 'team_member', 'project_admin', 'platform_admin'];

test('S05-3, BR-REV-10: every route that is built is tested here, and names its feature', () => {
  assert.deepEqual(Object.keys(reviewApi({}).handlers).sort(), Object.keys(ROUTES).sort());
  for (const [name, { feature = 'run.read' }] of Object.entries(ROUTES))
    assert.equal(contract.operations[name].feature, feature, name);
});

test('S05-3, S03-8: nobody gets in without a session, and a person of another project or for another run finds nothing', async (t) => {
  const { askReview, refused, create, approve, person } = await reviewsOf(t, { hasMockup: false });
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  for (const [name, { method, path, body }] of Object.entries(ROUTES)) {
    const go = (given) => askReview(method, given?.path ?? path, { body, ...given });
    assert.equal((await refused(() => go({ cookie: undefined })))[0], 401, name);
    assert.equal((await refused(() => go({ by: elena, code: 'OTHER' })))[0], 404, name);
    if (name === 'readWaiting') continue;
    for (const run of ['RUN-009', 'RUN-0001'])
      assert.equal(
        (await refused(() => go({ by: elena, path: path.replace('RUN-001', run) })))[0],
        404,
        `${name} ${run}`,
      );
  }
  // By Elena, who may do all of it. A chunk or a document that is not there.
  for (const [name, { method, path, body }] of Object.entries(ROUTES).slice(3))
    for (const other of [
      path.replace('/C/', '/F/'),
      path.replace('VISION-001', 'UXJ-001'),
      path.replace('VISION', 'BRD'),
    ])
      assert.equal((await refused(() => askReview(method, other, { by: elena, body })))[0], 404, `${name} ${other}`);
});

test('BR-REV-10, RULE-REV-03, RULE-REV-08: exactly these roles send, and exactly the reviewers decide', async (t) => {
  const { database, change, saveFeatures, access } = await reviewsOf(t, { hasMockup: false });
  const rolesOf = (feature) =>
    database
      .all(
        `SELECT r.code FROM role_feature_map a JOIN feature f ON f.id = a.feature_id JOIN role r ON r.id = a.role_id
         WHERE f.code = ? AND a.is_active = 1 ORDER BY r.sort_order`,
        [feature],
      )
      .map(({ code }) => code);
  assert.deepEqual(rolesOf('chunk.send_for_review').sort(), [...WRITERS].sort());
  assert.deepEqual(rolesOf('chunk.review'), REVIEWERS);
  // RULE-ACC-07: whatever the database says, the next start gives it only to reviewers again.
  change((transaction) =>
    transaction.run(
      "UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = 'chunk.review')",
    ),
  );
  assert.deepEqual(rolesOf('chunk.review'), []);
  (saveFeatures ?? access.saveFeatures)();
  assert.deepEqual(rolesOf('chunk.review'), REVIEWERS);
});

test('BR-REV-10, RULE-REV-08: an admin without a reviewer role decides nothing and enters nothing, also past the page', async (t) => {
  const { sent, postReview, decisionFor, refused, one, give } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  for (const by of [meera, rajesh, tom]) {
    const { can } = await one('C', { by });
    for (const part of ['validate', 'send_back', 'enter_for_others'])
      assert.deepEqual(
        can[part],
        { ok: false, why: 'You need a reviewer role in this project. A project admin can give it to you.' },
        part,
      );
    for (const more of [{}, { decided_by: 'Nina Park' }, { decision: 'sent_back', comment: 'No' }]) {
      const body = await decisionFor('C', more);
      const [status, code] = await refused(() => postReview('C', body, { by }));
      assert.deepEqual([status, code], [403, 'not_allowed']);
    }
  }
  give(rajesh, 'business_analyst'); // now a reviewer who is an admin too
  assert.equal(
    (await postReview('C', await decisionFor('C', { decided_by: 'Nina Park' }), { by: rajesh })).status,
    200,
  );
});

test('RULE-REV-03, RULE-ACC-10: a role that only reads sends nothing, and a role that was taken away counts at once', async (t) => {
  const { postSend, refused, one, takeAway, review, person, decisionFor, sent, versionOf } = await reviewsOf(t, {
    hasMockup: false,
  });
  const { can } = await one('C', { by: paul });
  assert.deepEqual(can.send, { ok: false, why: 'Your role cannot send a chunk for review. Ask a project admin.' });
  assert.equal((await refused(() => postSend('C', { version: versionOf('C') }, { by: paul })))[0], 403);
  // Between the check of the route and the change.
  const [asTom, asElena] = [person(tom, 'Team member'), person(elena, 'Product owner')];
  takeAway(tom, 'team_member');
  const where = ['SDC', 'RUN-001', 'SDC-VISION-001', 'C'];
  assert.throws(() => review.sendForReview(asTom, ...where, { version: versionOf('C') }), { status: 403 });
  await sent('C', { by: rajesh });
  const body = await decisionFor('C');
  takeAway(elena, PO);
  assert.throws(() => review.reviewChunk(asElena, ...where, body), { status: 403 });
});

test('S03-2, S03-6: a request without a version, with something unknown, or with too much text is refused', async (t) => {
  const { sent, postSend, postReview, refused, decisionFor } = await reviewsOf(t, { hasMockup: false });
  for (const body of [{}, { version: 0 }, { version: 2, force: true }])
    assert.equal((await refused(() => postSend('C', body)))[0], 400);
  await sent('C');
  const body = await decisionFor('C');
  const { seen: _seen, ...withoutSeen } = body;
  for (const wrong of [
    withoutSeen,
    { ...body, role: 'project_admin' },
    { ...body, decision: 'approved' },
    { ...body, comment: 'x'.repeat(1001) },
    { ...body, decided_by: 'x'.repeat(61) },
    { ...body, decided_by: '...' },
  ])
    assert.equal((await refused(() => postReview('C', wrong)))[0], 400, JSON.stringify(wrong).slice(0, 90));
});
