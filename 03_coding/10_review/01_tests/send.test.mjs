// Sending a chunk for review (BR-REV-01).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewService } from '../02_code/sia/server/service.mjs';
import { elena, PO, paul, rajesh, reviewsOf, tom, XD } from './place.mjs';

test('BR-REV-01, RULE-REV-04: after sending, the chunk is in the list of each role that has to decide, and in no other state', async (t) => {
  const { sent, one, readSection, reviewRows, stateOf, good200, last } = await reviewsOf(t);
  const before = await one('SCR-02');
  assert.deepEqual([before.data.status, before.data.sent, before.can.send], ['draft', null, { ok: true }]);
  for (const chunk of ['C', 'PLAN', 'UJ-01', 'SCR-02']) {
    const { data } = await sent(chunk);
    assert.equal(data.status, 'in_review');
    assert.deepEqual(data.sent.by, 'Tom Berg');
    assert.deepEqual(stateOf(chunk), ['in_review', '']);
    assert.equal(last().action, 'chunk_send_for_review');
  }
  assert.deepEqual(
    reviewRows('review_request').map((row) => [
      row.document_code,
      row.chunk_code,
      row.revision,
      JSON.parse(row.roles),
      row.created_by,
    ]),
    [
      ['SDC-VISION-001', 'C', 1, [PO], tom],
      ['SDC-UXJ-001', 'PLAN', 1, [PO], tom],
      ['SDC-UXJ-001', 'UJ-01', 1, [PO], tom],
      ['SDC-MOCKUP-001', 'SCR-02', 1, [PO, XD], tom],
    ],
  );
  const { data } = await good200(readSection({ by: elena }));
  assert.deepEqual(
    data.chunks.map(({ chunk, waits_for }) => [chunk, waits_for.map(({ role }) => role)]),
    [
      ['C', [PO]],
      ['PLAN', [PO]],
      ['UJ-01', [PO]],
      ['SCR-02', [PO, XD]],
    ],
  );
  assert.ok(!data.not_ready.some(({ chunk }) => ['C', 'PLAN', 'UJ-01', 'SCR-02'].includes(chunk)));
});

test('RULE-REV-01: only a draft can be sent, and only in the active run', async (t) => {
  const { sent, postSend, refused, versionOf, decided, back, setStatus, one, started } = await reviewsOf(t, {
    hasMockup: false,
  });
  const tryIt = (chunk, given) => refused(() => postSend(chunk, { version: versionOf(chunk) }, given));
  assert.deepEqual((await tryIt('A')).slice(0, 3), [422, 'wrong_status', 'This chunk has no text yet.']);
  assert.deepEqual((await one('A')).can.send, { ok: false, why: 'This chunk has no text yet.' });
  const isOnlyDraft = async (chunk, name) => {
    assert.deepEqual((await one(chunk)).can.send, { ok: false, why: 'Only a draft can be sent for review.' });
    const [status, code, message] = await tryIt(chunk, { by: rajesh });
    assert.deepEqual(
      [status, code, message],
      [422, 'wrong_status', `This is not possible for a chunk with the status "${name}".`],
    );
  };
  await sent('C');
  await isOnlyDraft('C', 'In review');
  await decided('C');
  await isOnlyDraft('C', 'Validated');
  await back('C');
  await isOnlyDraft('C', 'Rework');
  setStatus('B', 'needs_regeneration', { reason: 'Something changed.' });
  await isOnlyDraft('B', 'Needs regeneration');
  await started('Attempt 2', 'RUN-001');
  const [status, code, message] = await tryIt('UJ-01');
  assert.deepEqual(
    [status, code, message],
    [422, 'RULE-RUN-07', 'RUN-001 is not the active run, so nothing was saved.'],
  );
  const { can, data } = await one('UJ-01', { by: elena });
  const why = 'RUN-001 is not the active run, so nothing can be decided.';
  assert.deepEqual(
    new Set(Object.values(can).map((each) => JSON.stringify(each))),
    new Set([JSON.stringify({ ok: false, why })]),
  );
  assert.deepEqual([data.page, data.notices.length], [undefined, 1]);
});

test('RULE-REV-02, BR-REV-04: the checks of the stage are made again, and while one fails nothing is sent', async (t) => {
  const { breakText, one, postSend, refused, versionOf, sent } = await reviewsOf(t);
  for (const chunk of ['SCR-02', 'UJ-01', 'C']) {
    breakText(chunk);
    const { data, can } = await one(chunk);
    const [first] = data.checks;
    assert.equal(first.result, 'blocking', chunk);
    assert.deepEqual(can.send, { ok: false, why: `Nobody can send it while a check fails. ${first.text}` });
    assert.deepEqual((await refused(() => postSend(chunk, { version: versionOf(chunk) }))).slice(0, 3), [
      ...[422, 'RULE-REV-02', `Nothing was sent, because a check fails. ${first.text}`],
    ]);
  }
  await sent('B'); // a warning stops nothing
  // The journey names a user of chunk C, and nobody can read them any more. So its stage does not check it at all.
  const { data, can } = await one('UJ-02');
  const why = data.notices.at(-1).text;
  assert.match(why, /^The checks cannot be made\. ./);
  assert.deepEqual([data.checks, can.send.why], [[], why]);
  assert.deepEqual((await refused(() => postSend('UJ-02', { version: versionOf('UJ-02') }))).slice(0, 3), [
    ...[422, 'RULE-REV-02', `Nothing was sent. ${why}`],
  ]);
});

test('S03-4, RULE-REV-11: a repeat by the same person gets the saved state, and somebody else reads who was faster', async (t) => {
  const { postSend, versionOf, everything, refused, breakText, reviewRows, entries } = await reviewsOf(t, {
    hasMockup: false,
  });
  const version = versionOf('C');
  const first = await postSend('C', { version });
  const count = entries().length;
  const before = everything();
  assert.deepEqual(await postSend('C', { version }), first);
  assert.deepEqual(everything(), before);
  breakText('C'); // also when a check fails by now
  const again = await postSend('C', { version });
  assert.deepEqual([again.status, again.body.data.status], [200, 'in_review']);
  assert.equal(reviewRows('review_request').length, 1);
  assert.equal(entries().length, count);
  const [status, code, message, changed] = await refused(() => postSend('C', { version }, { by: rajesh }));
  assert.deepEqual([status, code, changed.by], [409, 'changed', 'Tom Berg']);
  assert.equal(message, 'Tom Berg changed this chunk in the meantime, so nothing was done.');
  assert.match((await refused(() => postSend('C', { version: 1 })))[2], /^You changed this chunk/);
});

test('RULE-REV-04: the roles of the moment in which the chunk was sent count until it was decided', async (t) => {
  const { sent, change, one, decided, stateOf, good200, readWaiting } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  change((transaction) => transaction.run('UPDATE review_request SET roles = ?', [JSON.stringify(['architect', PO])]));
  const { data } = await one('C', { by: paul });
  assert.deepEqual(
    data.roles.map(({ role, name, is_mine, people }) => [role, name, is_mine, people]),
    [
      ['architect', 'Architect', true, ['Paul Weber']],
      [PO, 'Product owner', false, ['Elena Rossi']],
    ],
  );
  assert.equal((await good200(readWaiting({ by: paul }))).data.mine, 1);
  await decided('C');
  assert.deepEqual(stateOf('C')[0], 'in_review');
  await decided('C', { role: 'architect' }, { by: paul });
  assert.deepEqual(stateOf('C')[0], 'validated');
});

test('RULE-REV-04: a stage that names nobody, or no reviewer, stops the start of SIA', () => {
  const nothing = { declare() {}, declareFeatures() {}, onCustomerChange() {}, register() {} };
  const access = { ...nothing, reviewerRoles: [{ role: PO, name: 'Product owner' }] };
  const start = (...stages) =>
    reviewService({
      activity: nothing,
      access,
      projects: nothing,
      runs: nothing,
      stages: stages.map((rolesOf) => ({ type: 'brd', rolesOf })),
    });
  for (const wrong of [() => [], () => undefined, () => ['project_admin'], () => [PO, PO]])
    assert.throws(() => start(wrong), /RULE-REV-04/);
  assert.throws(
    () =>
      start(
        () => [PO],
        () => [PO],
      ),
    /same type/,
  );
  start(() => [PO]);
});
