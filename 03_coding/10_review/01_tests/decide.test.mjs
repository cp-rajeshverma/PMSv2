// Deciding about a chunk for one role (BR-REV-02 to BR-REV-06, BR-REV-09, BR-REV-11).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elena, meera, PO, paul, rajesh, reviewsOf, tom, XD } from './place.mjs';

const ofEntry = ({ action, text, created_by, role, reason, ram_type, ram_text }) => ({
  ...{ action, text, by: created_by, role, reason, ram_type, ram_text },
});

test('BR-REV-02, RULE-REV-05, BR-REV-11: a chunk with two roles is validated after the second one, and not before', async (t) => {
  const { sent, decided, stateOf, give, last, runs, versionOf, get, entries } = await reviewsOf(t);
  give(paul, XD);
  await sent('SCR-02');
  const changes = async () => (await get('/RUN-001')).body.data.changes;
  const [version, count, before] = [versionOf('SCR-02'), await changes(), entries().length];
  const first = await decided('SCR-02');
  assert.deepEqual(stateOf('SCR-02'), ['in_review', '']);
  assert.equal(versionOf('SCR-02'), version); // so whoever decides at the same moment is not disturbed
  assert.equal(await changes(), count + 1); // RULE-RUN-15
  assert.deepEqual(
    first.data.roles.map(({ role, review }) => [role, review?.decision ?? null]),
    [
      [PO, 'validated'],
      [XD, null],
    ],
  );
  assert.deepEqual(ofEntry(last()), {
    ...{ action: 'review_validate', text: 'validated Mockups chunk SCR-02 as product owner', by: elena },
    ...{ role: 'Product owner', reason: '', ram_type: 'review' },
    ram_text: 'Mockups chunk SCR-02 was validated by the product owner',
  });
  const second = await decided('SCR-02', { role: XD, comment: 'Good on a phone too.' }, { by: paul });
  assert.deepEqual([second.data.status, second.can.validate.why], ['validated', 'This chunk is validated already.']);
  assert.ok(runs.readChunk('SDC', 'RUN-001', 'SDC-MOCKUP-001', 'SCR-02').locked); // RULE-REV-16
  assert.deepEqual(ofEntry(last()), {
    ...{ action: 'chunk_validate', text: 'validated Mockups chunk SCR-02 as experience designer', by: paul },
    ...{ role: 'Experience designer', reason: '', ram_type: 'review' },
    ram_text: 'Mockups chunk SCR-02 was validated by the experience designer',
  });
  assert.equal(entries().length, before + 2); // RULE-ACT-01: one action, one entry
});

test('RULE-REV-05, RULE-REV-12, BR-REV-05: one role sends it back, with a comment, and nobody else has to decide', async (t) => {
  const { sent, decided, postReview, decisionFor, stateOf, refused, give, last, one, good200, readWaiting } =
    await reviewsOf(t);
  give(paul, XD);
  await sent('SCR-02');
  await decided('SCR-02');
  for (const comment of ['', '  \n ', '. -']) {
    const body = await decisionFor('SCR-02', { role: XD, decision: 'sent_back', comment });
    assert.deepEqual(await refused(() => postReview('SCR-02', body, { by: paul })), [
      ...[400, 'wrong_input', 'Some fields are not filled in correctly.', { comment: 'Say what has to change.' }],
    ]);
  }
  const comment = 'The button is missing.\nAdd it.';
  const { data } = await decided('SCR-02', { role: XD, decision: 'sent_back', comment }, { by: paul });
  assert.deepEqual(stateOf('SCR-02'), ['rework', comment]);
  // The page of the chunk shows it.
  assert.equal((await good200(readWaiting({ by: paul }))).data.all, 0);
  assert.deepEqual(
    data.earlier.map(({ role, decision }) => [role, decision]),
    [
      ['Experience designer', 'sent_back'],
      ['Product owner', 'validated'],
    ],
  );
  assert.deepEqual(
    data.roles.map(({ review }) => review),
    [null, null],
  );
  assert.deepEqual(ofEntry(last()), {
    ...{ action: 'chunk_send_back', text: 'sent Mockups chunk SCR-02 back as experience designer', by: paul },
    ...{ role: 'Experience designer', reason: comment, ram_type: 'review' },
    ram_text: 'Mockups chunk SCR-02 was sent back by the experience designer',
  });
  assert.equal((await one('SCR-02')).can.validate.why, 'This chunk is not in review.');
});

test('BR-REV-03, RULE-REV-07: a reviewer enters the decision of another role, and both names are everywhere', async (t) => {
  const { sent, decided, one, readList, good200, last, reviewRows, publishNow } = await reviewsOf(t);
  await sent('SCR-02');
  await decided('SCR-02', { decided_by: ' Ravi  Menon ' }, { by: paul });
  assert.deepEqual(ofEntry(last()), {
    ...{
      action: 'review_validate',
      text: 'validated Mockups chunk SCR-02 for the product owner, Ravi Menon',
      by: paul,
    },
    ...{ role: 'Architect', reason: '', ram_type: 'review' },
    ram_text: 'Mockups chunk SCR-02 was validated for the product owner', // no name, and not as the own role
  });
  await decided('SCR-02', { role: XD, decided_by: 'Nina Park' }); // Elena has another role, and the last one validates
  assert.deepEqual(ofEntry(last()), {
    ...{
      action: 'chunk_validate',
      text: 'validated Mockups chunk SCR-02 for the experience designer, Nina Park',
      by: elena,
    },
    ...{ role: 'Product owner', reason: '', ram_type: 'review' },
    ram_text: 'Mockups chunk SCR-02 was validated for the experience designer',
  });
  const both = [
    ['Ravi Menon', 'Paul Weber', 'Product owner'],
    ['Nina Park', 'Elena Rossi', 'Experience designer'],
  ];
  const names = ({ decided_by, entered_by, role }) => [decided_by, entered_by, role];
  const { data } = await one('SCR-02');
  assert.deepEqual(
    data.roles.map(({ review }) => names(review)),
    both,
  );
  assert.deepEqual((await good200(readList())).data.map(names), both.toReversed());
  assert.deepEqual((await publishNow()).parts.reviews.reviews.map(names), both);
  await decided('SCR-02', { role: XD, decision: 'sent_back', comment: 'After all not.', decided_by: 'Nina Park' });
  assert.equal(last().text, 'sent Mockups chunk SCR-02 back for the experience designer, Nina Park');
  assert.deepEqual(
    reviewRows('review').map((row) => [row.decided_by, row.created_by]),
    [
      ['Ravi Menon', paul],
      ['Nina Park', elena],
      ['Nina Park', elena],
    ],
  );
});

test('RULE-REV-06, RULE-REV-07: without the role somebody has to be named, and never themselves', async (t) => {
  const { sent, decisionFor, postReview, refused, decided, reviewRows, give } = await reviewsOf(t, {
    hasMockup: false,
  });
  await sent('C');
  const tryIt = async (decided_by, by = paul) =>
    (await refused(async () => postReview('C', await decisionFor('C', { decided_by }), { by })))[3].decided_by;
  assert.equal(await tryIt(''), 'Name the person who decided.');
  for (const name of ['Paul Weber', ' paul  WEBER ', 'Pa\u200cul Weber'])
    assert.equal(await tryIt(name), 'You do not have this role. Name the person who decided.');
  // Who has the role is the same person with the own name, and may name somebody else too.
  await decided('C', { decided_by: 'elena rossi' });
  give(paul, PO);
  await decided('C', { decision: 'sent_back', comment: 'No', decided_by: 'Ravi Menon' }, { by: paul });
  assert.deepEqual(
    reviewRows('review').map(({ decided_by }) => decided_by),
    ['', 'Ravi Menon'],
  );
});

test('RULE-REV-09: who wrote the text may decide about it, and it is shown with the decision', async (t) => {
  const { sent, decided, give, one, readList, good200, saveAgain } = await reviewsOf(t, { hasMockup: false });
  give(tom, PO);
  await sent('C');
  assert.equal((await one('C')).data.saved.is_me, true);
  assert.equal((await one('C', { by: elena })).data.saved.is_me, false);
  await decided('C', {}, { by: tom });
  await sent('B');
  await decided('B');
  await saveAgain('PLAN', { by: rajesh });
  await sent('PLAN');
  await decided('PLAN', { decided_by: 'Ravi Menon' }, { by: tom }); // Rajesh wrote the last text
  assert.deepEqual(
    (await good200(readList())).data.map(({ chunk, is_own_text }) => [chunk, is_own_text]),
    [
      ['PLAN', false],
      ['B', false],
      ['C', true],
    ],
  );
});

test('RULE-REV-10: only what is in review is validated, and what is validated can still be sent back, also for another role', async (t) => {
  const { sent, decided, postReview, decisionFor, refused, back, stateOf, runs, give } = await reviewsOf(t);
  const tryIt = async (chunk, more) =>
    (await refused(async () => postReview(chunk, await decisionFor(chunk, more)))).slice(0, 3);
  for (const more of [{}, { decision: 'sent_back', comment: 'No' }]) {
    assert.deepEqual(await tryIt('C', more), [
      422,
      'wrong_status',
      'This is not possible for a chunk with the status "Draft".',
    ]);
    assert.deepEqual(await tryIt('A', more), [422, 'wrong_status', 'This chunk has no text yet.']);
  }
  give(paul, XD);
  await sent('SCR-02');
  await decided('SCR-02');
  await decided('SCR-02', { role: XD }, { by: paul });
  assert.deepEqual(await tryIt('SCR-02', { comment: 'Once more' }), [
    422,
    'wrong_status',
    'This is not possible for a chunk with the status "Validated".',
  ]);
  const { text } = runs.readChunk('SDC', 'RUN-001', 'SDC-MOCKUP-001', 'SCR-02');
  await back('SCR-02', 'A mistake was found.', { role: XD }, { by: paul });
  assert.deepEqual(stateOf('SCR-02'), ['rework', 'A mistake was found.']);
  const after = runs.readChunk('SDC', 'RUN-001', 'SDC-MOCKUP-001', 'SCR-02');
  assert.deepEqual([after.text, after.locked], [text, true]); // it stays as it was validated
  assert.deepEqual(
    (await tryIt('SCR-02', { decision: 'sent_back', comment: 'Again' }))[2],
    'This is not possible for a chunk with the status "Rework".',
  );
});

test('RULE-REV-11, BR-REV-06: when the text was saved in between, the decision is refused, with who and when', async (t) => {
  const { sent, decisionFor, postReview, refused, saveAgain, stateOf } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  const body = await decisionFor('C', { comment: 'Fine' });
  await saveAgain('C', { by: rajesh });
  const [status, code, message, changed] = await refused(() => postReview('C', body));
  assert.deepEqual([status, code, changed.by], [409, 'changed', 'Rajesh V']);
  assert.equal(message, 'Rajesh V changed this chunk in the meantime, so nothing was done.');
  assert.deepEqual(stateOf('C'), ['draft', '']); // RULE-REV-17
});

test('RULE-REV-11, RULE-REV-14: two people decide for the same role at the same moment: the first one counts', async (t) => {
  const { sent, decisionFor, postReview, refused, give, decided, reviewRows } = await reviewsOf(t);
  give(paul, PO);
  await sent('SCR-02');
  const body = await decisionFor('SCR-02');
  const answers = await Promise.all([
    postReview('SCR-02', body, { by: elena }),
    postReview('SCR-02', body, { by: paul }),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  const who = answers[0].status === 200 ? 'Elena Rossi' : 'Paul Weber';
  const { body: said } = answers.find(({ status }) => status === 409);
  assert.equal(said.message, `${who} validated this as product owner in the meantime, so nothing was done.`);
  assert.equal(said.changed.by, who);
  assert.equal(reviewRows('review').length, 1);
  // Sending back is a deliberate change of mind only for somebody who saw the validation.
  const other = who === 'Elena Rossi' ? paul : elena;
  assert.equal(
    (await refused(() => postReview('SCR-02', { ...body, decision: 'sent_back', comment: 'No' }, { by: other })))[0],
    409,
  );
  // A role that has validated can only send back.
  const again = await decisionFor('SCR-02');
  assert.deepEqual((await refused(() => postReview('SCR-02', again, { by: other }))).slice(0, 3), [
    ...[422, 'RULE-REV-14', 'The product owner has validated this already. It can only be sent back.'],
  ]);
  assert.deepEqual(
    (await refused(() => postReview('SCR-02', { ...again, role: XD }, { by: other })))[2],
    'The decision that this page showed does not count any more, so nothing was done.',
  );
  await decided('SCR-02', { decision: 'sent_back', comment: 'No' }, { by: other });
});

test('RULE-REV-11: who was faster with a decision for somebody else is named with both names', async (t) => {
  const { sent, decisionFor, postReview, refused, decided } = await reviewsOf(t);
  await sent('SCR-02');
  const body = await decisionFor('SCR-02', { role: XD, decided_by: 'Nina Park' });
  await decided('SCR-02', { role: XD, decided_by: 'Omar Haddad' }, { by: paul });
  const [status, , message] = await refused(() => postReview('SCR-02', body));
  assert.equal(status, 409);
  assert.equal(
    message,
    'Paul Weber validated this for the experience designer, Omar Haddad, in the meantime, so nothing was done.',
  );
});

test('RULE-REV-04: a role that is not asked does not decide', async (t) => {
  const { sent, decisionFor, postReview, refused } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  const body = await decisionFor('C', { role: 'architect' });
  assert.deepEqual((await refused(() => postReview('C', body, { by: paul }))).slice(0, 3), [
    ...[422, 'RULE-REV-04', 'The architect does not decide about this chunk.'],
  ]);
});

test('BR-REV-04, RULE-REV-13: for each stage a blocking problem stops validating, also past the page, and sending back works', async (t) => {
  const { sent, breakText, one, decisionFor, postReview, refused, back, stateOf } = await reviewsOf(t);
  for (const chunk of ['C', 'PLAN', 'UJ-01', 'SCR-02']) await sent(chunk);
  for (const chunk of ['SCR-02', 'UJ-01', 'PLAN', 'C']) {
    breakText(chunk);
    const { data, can } = await one(chunk, { by: elena });
    const [first] = data.checks;
    assert.equal(first.result, 'blocking', chunk);
    assert.deepEqual(can.validate, { ok: false, why: `Nobody can validate it while a check fails. ${first.text}` });
    assert.deepEqual([can.send_back.ok, can.enter_for_others.ok], [true, true]);
    const body = await decisionFor(chunk);
    assert.deepEqual((await refused(() => postReview(chunk, body))).slice(0, 3), [
      ...[422, 'RULE-REV-13', `Nothing was validated, because a check fails. ${first.text}`],
    ]);
    await back(chunk);
    assert.equal(stateOf(chunk)[0], 'rework');
  }
});

test('RULE-REV-13: when the library is not loaded nothing is validated or sent, and sending back is possible', async (t) => {
  const { sent, one, decisionFor, postReview, postSend, refused, back, unload, versionOf } = await reviewsOf(t, {
    hasMockup: false,
  });
  await sent('C');
  await sent('UJ-01');
  unload();
  const why =
    'The checks cannot be made, because the questions and prompts are not loaded. A platform admin imports the library first.';
  for (const chunk of ['C', 'UJ-01']) {
    const { data, can } = await one(chunk, { by: elena });
    assert.deepEqual(
      [data.checks, data.notices, can.validate],
      [[], [{ kind: 'warn', text: why }], { ok: false, why }],
    );
    const body = await decisionFor(chunk);
    assert.equal((await refused(() => postReview(chunk, body)))[2], `Nothing was validated. ${why}`);
    await back(chunk);
  }
  assert.equal((await refused(() => postSend('B', { version: versionOf('B') })))[2], `Nothing was sent. ${why}`);
});

test('RULE-REV-16, RULE-REV-17, RULE-REV-18, BR-REV-09: after a validation the next save is another revision, and everybody decides anew', async (t) => {
  const { sent, decided, back, saveAgain, one, stateOf, readList, good200, database } = await reviewsOf(t);
  await sent('SCR-02');
  await decided('SCR-02', { comment: 'Good' });
  await decided('SCR-02', { role: XD, decided_by: 'Nina Park' });
  const kept = database.get(
    "SELECT text FROM chunk_text t JOIN document_chunk c ON c.id = t.chunk_id WHERE c.code = 'SCR-02' AND is_locked = 1",
  ).text;
  await back('SCR-02', 'Still right?');
  await saveAgain('SCR-02', { isSame: true }); // RULE-REV-18
  assert.deepEqual(stateOf('SCR-02'), ['draft', '']);
  await sent('SCR-02');
  const { data } = await one('SCR-02', { by: elena });
  assert.deepEqual([data.revision, data.roles.map(({ review }) => review)], ['r0.2', [null, null]]);
  assert.deepEqual(
    data.earlier.map(({ revision, role, decision }) => `${revision} ${role} ${decision}`),
    ['r0.1 Product owner sent_back', 'r0.1 Experience designer validated', 'r0.1 Product owner validated'],
  );
  await decided('SCR-02');
  await decided('SCR-02', { role: XD, decided_by: 'Nina Park' });
  const all = (await good200(readList())).data;
  assert.deepEqual(
    all.map(({ revision, decision }) => `${revision} ${decision}`),
    [...['r0.2 validated', 'r0.2 validated', 'r0.1 sent_back', 'r0.1 validated', 'r0.1 validated']],
  );
  assert.ok(all.every(({ at, decided_by }) => at && decided_by));
  // The text of then is still there, exactly.
  const texts = database.all(
    "SELECT t.text FROM chunk_text t JOIN document_chunk c ON c.id = t.chunk_id WHERE c.code = 'SCR-02' ORDER BY t.revision",
  );
  assert.deepEqual([texts.length, texts[0].text], [2, kept]);
});

test('RULE-REV-17: a save while it is in review makes it a draft, and the decision of one role does not count any more', async (t) => {
  const { sent, decided, saveAgain, one, stateOf, good200, readWaiting } = await reviewsOf(t);
  await sent('SCR-02');
  await decided('SCR-02');
  await saveAgain('SCR-02');
  assert.deepEqual(stateOf('SCR-02'), ['draft', '']);
  const { data, can } = await one('SCR-02', { by: elena });
  assert.deepEqual([data.sent, data.roles.map(({ review }) => review), data.earlier.length], [null, [null, null], 1]);
  assert.deepEqual([can.send, can.send_back.why], [{ ok: true }, 'This chunk is not in review.']);
  assert.equal((await good200(readWaiting({ by: elena }))).data.all, 0);
  await sent('SCR-02');
  assert.deepEqual(
    (await one('SCR-02')).data.roles.map(({ review }) => review),
    [null, null],
  );
});

test('RULE-REV-21, BR-REV-06: an input changes, and the chunk leaves the review with the reason', async (t) => {
  const { sent, decided, agreed, stateOf, decisionFor, postReview, refused, readSection, good200 } = await reviewsOf(
    t,
    { hasMockup: false },
  );
  await sent('PLAN');
  await sent('UJ-01');
  await decided('UJ-01');
  const body = await decisionFor('PLAN');
  await agreed([
    {
      action: 'replace',
      of: 'NT-0001',
      kind: 'business',
      text: 'An employee can apply for leave by phone.',
      belongs_to: 'FEAT-01',
      user: 'PER-01',
    },
  ]);
  for (const chunk of ['PLAN', 'UJ-01']) {
    const [status, reason] = stateOf(chunk);
    assert.equal(status, 'needs_regeneration');
    assert.match(reason, /NT-0001/);
  }
  assert.equal((await refused(() => postReview('PLAN', body)))[0], 409);
  const { data } = await good200(readSection({ by: elena }));
  assert.deepEqual(data.chunks, []);
  assert.ok(
    data.not_ready.some(
      ({ chunk, status, reason }) => chunk === 'UJ-01' && status === 'needs_regeneration' && /NT-0001/.test(reason),
    ),
  );
});

test('RULE-REV-20, RULE-REV-19: what a person decided stays valid after the role was taken away', async (t) => {
  const { sent, decided, takeAway, one, stateOf, good200, readList } = await reviewsOf(t);
  await sent('SCR-02');
  await decided('SCR-02');
  takeAway(elena, PO);
  const { data } = await one('SCR-02');
  assert.deepEqual([data.roles[0].people, data.roles[0].review.decided_by], [[], 'Elena Rossi']);
  await decided('SCR-02', { role: XD, decided_by: 'Nina Park' }, { by: paul });
  assert.equal(stateOf('SCR-02')[0], 'validated');
  assert.equal((await good200(readList())).data.length, 2);
});

test('S03-4, BR-REV-11: a repeat by the same person gets the saved state and writes nothing, and another decision is no repeat', async (t) => {
  const { sent, decisionFor, postReview, everything, refused, good200 } = await reviewsOf(t);
  await sent('SCR-02');
  const [first, second] = [
    await decisionFor('SCR-02', { comment: 'Good' }),
    await decisionFor('SCR-02', { role: XD, decided_by: 'Nina Park' }),
  ];
  const repeat = async (body) => {
    const answer = await good200(postReview('SCR-02', body));
    const before = everything();
    assert.deepEqual(await good200(postReview('SCR-02', body)), answer);
    assert.deepEqual(everything(), before);
  };
  await repeat(first); // not the last role
  await repeat(second); // the last one, which changed the version
  assert.equal((await refused(() => postReview('SCR-02', { ...second, comment: 'Other' })))[0], 409);
  assert.equal((await refused(() => postReview('SCR-02', { ...second, decided_by: 'Somebody Else' })))[0], 409);
  assert.equal((await refused(() => postReview('SCR-02', second, { by: paul })))[0], 409);
  const back = await decisionFor('SCR-02', { decision: 'sent_back', comment: 'No' });
  await repeat(back);
  // The validation of before is not what counts any more, so nobody is told that it was done.
  assert.equal((await refused(() => postReview('SCR-02', first)))[0], 409);
});

test('RULE-REV-15: one request decides about one chunk', async (t) => {
  const { sent, decided, stateOf, askReview } = await reviewsOf(t, { hasMockup: false });
  await sent('B');
  await sent('C');
  await decided('B');
  assert.deepEqual([stateOf('B')[0], stateOf('C')[0]], ['validated', 'in_review']);
  const { status } = await askReview('POST', '/runs/RUN-001/documents/SDC-VISION-001/review', { by: elena, body: {} });
  assert.equal(status, 404);
});

test('BR-PRJ-11, RULE-RUN-07: in an archived project and in a run that is not active nobody decides, and everything can be read', async (t) => {
  const { sent, decisionFor, postReview, refused, one, started, archive } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  const body = await decisionFor('C');
  await started('Attempt 2', 'RUN-001');
  assert.equal((await refused(() => postReview('C', body)))[1], 'RULE-RUN-07');
  archive();
  assert.equal((await refused(() => postReview('C', body)))[1], 'RULE-PRJ-20');
  const { data, can } = await one('C', { by: meera });
  assert.deepEqual([data.status, can.validate.why], ['in_review', 'The project is archived. Restore it first.']);
});
