// "Is this what you meant?" (BR-DIS-04 to BR-DIS-06): confirming, changes side by side, new features, correcting.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { business, discoveryOf, elena, item, meera, question, rajesh, technical, tom, wish } from './place.mjs';

const AT = '2026-12-27T10:00:00Z';
const LEAVE = 'An employee applies for leave.';
const idsIn = ({ requirements }) => requirements.map(({ requirement: { id, state } }) => `${id} ${state}`);
const inPrompt = ({ data: { text } }) => [...new Set(text.match(/^\| (?:NT|T)-\d{4}/gm))].map((one) => one.slice(2));

test('BR-DIS-04, RULE-DIS-14: a requirement that nobody confirmed is in no prompt, and a confirmed one is', async (t) => {
  const { say, translate, yes, readPrompt, good, withOwner, one, decide } = await discoveryOf(t);
  withOwner();
  await say(['One', 'Two']);
  await translate([
    item('EXP-001', [business(LEAVE), technical('Folders are on the server.')]),
    item('EXP-002', [business('Swap.', { belongs_to: 'new' })]),
  ]);
  await say(['Three']);
  assert.deepEqual(inPrompt(await good(readPrompt())), []);
  await yes('EXP-001');
  assert.deepEqual(inPrompt(await good(readPrompt())), ['NT-0001', 'T-0001']);
  const { requirement } = (await one('EXP-002')).requirements[0];
  await good(decide('NT-0002', { version: requirement.version, decision: 'decline', reason: 'Later' }, { by: elena }));
  assert.deepEqual(inPrompt(await good(readPrompt())), ['NT-0001', 'T-0001']);
});

test('RULE-DIS-15, BR-DIS-17: who confirms can do it for somebody else. Both names, the role and the time are kept', async (t) => {
  const { say, translate, yes, one, ownEntries, agreed } = await discoveryOf(t);
  await agreed([business('Earlier.')]);
  await say(['Two', 'Three']);
  await translate([
    item('EXP-002', [business(LEAVE), { action: 'same', of: 'NT-0001' }]),
    item('EXP-003', [technical('Folders are on the server.')]),
  ]);
  await yes('EXP-002', { on_behalf_of: '  Meera  Shah ' });
  await yes('EXP-003', {}, { by: rajesh });
  const [own] = (await one('EXP-002')).requirements;
  assert.deepEqual(own.requirement.confirmed, {
    at: AT,
    by: 'Tom Berg',
    role: 'Team member',
    on_behalf_of: 'Meera Shah',
  });
  assert.deepEqual((await one('EXP-003')).requirements[0].requirement.confirmed, {
    ...{ at: AT, by: 'Rajesh V', role: 'Project admin', on_behalf_of: '' },
  });
  const entries = ownEntries().filter(({ action }) => action === 'requirement_confirm');
  assert.deepEqual(
    entries.map(({ text, ram_text, ram_type, role }) => [text, ram_text, ram_type, role]),
    [
      ['confirmed NT-0001', 'confirmed NT-0001', 'decision', 'Team member'],
      [
        'confirmed NT-0002 and that NT-0001 covers it already on behalf of Meera Shah',
        ...['confirmed NT-0002 and that NT-0001 covers it already', 'decision', 'Team member'],
      ],
      ['confirmed T-0001', 'confirmed T-0001', 'decision', 'Project admin'],
    ],
  );
});

test('RULE-DIS-15: for "already covered" and "no longer wanted" it is kept too, although there is no new requirement', async (t) => {
  const { agreed, say, translate, yes, one, ownRows } = await discoveryOf(t);
  await agreed([business(LEAVE)], [business('On paper.')]);
  await say(['Three', 'Four']);
  await translate([
    item('EXP-003', [{ action: 'same', of: 'NT-0001' }]),
    item('EXP-004', [{ action: 'end', of: 'NT-0002' }]),
  ]);
  const [covers] = (await one('EXP-003')).requirements;
  assert.deepEqual([covers.relation, covers.waits, covers.requirement.state], ['covers', true, 'confirmed']);
  await yes('EXP-003', { on_behalf_of: 'Meera Shah' });
  await yes('EXP-004', { on_behalf_of: 'Ravi Menon' });
  assert.deepEqual((await one('EXP-003')).status, 'confirmed');
  const [ends] = (await one('EXP-004')).requirements;
  const ended = { at: AT, by: 'Tom Berg', role: 'Team member', on_behalf_of: 'Ravi Menon' };
  assert.deepEqual([ends.requirement.state, ends.requirement.ended], ['ended', ended]);
  assert.deepEqual(
    ownRows('expectation_requirement_map')
      .slice(2)
      .map((row) => [row.relation, row.is_confirmed, row.confirmed_for, row.confirmed_role]),
    [
      ['covers', 1, 'Meera Shah', 'Team member'],
      ['ends', 1, 'Ravi Menon', 'Team member'],
    ],
  );
});

test('BR-DIS-05, RULE-DIS-18, RULE-DIS-19: a change stands beside the text of today, and replaces it only when it is confirmed', async (t) => {
  const { agreed, say, translate, one, yes, ownRows, ownEntries } = await discoveryOf(t);
  await agreed([business('A manager approves or refuses a request.')]);
  const before = ownRows('requirement')[0];
  await say(['On my phone']);
  const proposed = 'A manager approves or refuses a request on a phone too.';
  await translate([item('EXP-002', [business(proposed, { action: 'replace', of: 'NT-0001' })])]);
  const [link] = (await one('EXP-002')).requirements;
  assert.deepEqual(link.today, {
    ...{ id: 'NT-0001', text: 'A manager approves or refuses a request.' },
    confirmed: { at: AT, by: 'Tom Berg', role: 'Team member', on_behalf_of: '' },
    differs: [
      { text: 'A manager approves or refuses a request', same: true },
      { text: ' on a phone too', same: false },
      { text: '.', same: true },
    ],
  });
  assert.deepEqual(idsIn(await one('EXP-001')), ['NT-0001 confirmed']); // nothing changes before the confirmation
  await yes('EXP-002');
  const [earlier, later] = ownRows('requirement');
  for (const part of ['text', 'number', 'kind', 'feature_code', 'confirmed_at', 'confirmed_by', 'confirmed_role'])
    assert.equal(earlier[part], before[part], part);
  assert.deepEqual([earlier.state, later.state, later.replaces_id], ['replaced', 'confirmed', earlier.id]);
  const shown = (await one('EXP-001')).requirements[0].requirement;
  assert.deepEqual([shown.text, shown.state, shown.reason], [before.text, 'replaced', 'Replaced by NT-0002']);
  assert.equal((await one('EXP-002')).requirements[0].today, null);
  assert.equal(ownEntries().at(-1).text, 'confirmed NT-0002, which replaces NT-0001');
});

test('RULE-DIS-20: only the first of two changes of the same requirement can be confirmed. The other has to be translated again', async (t) => {
  const { agreed, say, translate, one, yes, confirm, shownIn, refused, good, answer, readPrompt } =
    await discoveryOf(t);
  await agreed([business(LEAVE)]);
  await say(['Two']);
  await translate([item('EXP-002', [business('By phone.', { action: 'replace', of: 'NT-0001' })])]);
  await say(['Three']);
  await translate([item('EXP-003', [business('By mail.', { action: 'replace', of: 'NT-0001' })])]);
  const seen = shownIn(await one('EXP-002'));
  await yes('EXP-003', {}, { by: meera });
  const why =
    'NT-0001 was replaced by NT-0003. Meera Shah confirmed that on 27 Dec 2026. Explain this expectation again, so it is translated anew.';
  assert.deepEqual((await refused(() => confirm('EXP-002', seen))).slice(0, 3), [422, 'RULE-DIS-20', why]);
  const blocked = await one('EXP-002');
  assert.deepEqual([blocked.requirements[0].blocked, blocked.can.confirm], [why, { ok: false, why }]);
  await good(answer('EXP-002', { version: blocked.version, explanation: 'By phone and mail.' }));
  assert.deepEqual((await good(readPrompt())).data.expectations, ['EXP-002']);
});

test('RULE-DIS-20, RULE-DIS-21: what ended meanwhile can be neither replaced, ended nor connected', async (t) => {
  const { agreed, say, translate, one, yes, confirm, shownIn, refused } = await discoveryOf(t);
  await agreed([business(LEAVE)]);
  await say(['Two', 'Three', 'Four']);
  const seen = {};
  const given = { 'EXP-002': { action: 'end', of: 'NT-0001' }, 'EXP-003': { action: 'same', of: 'NT-0001' } };
  await translate([
    ...Object.entries(given).map(([id, requirement]) => item(id, [requirement])),
    item('EXP-004', [business('Other')]),
  ]);
  await say(['Five']);
  await translate([item('EXP-005', [{ action: 'end', of: 'NT-0001' }])]);
  for (const id of ['EXP-003', 'EXP-005']) seen[id] = shownIn(await one(id));
  await yes('EXP-002');
  assert.equal((await one('EXP-001')).requirements[0].requirement.text, LEAVE); // it stays readable
  for (const id of ['EXP-003', 'EXP-005']) {
    const [status, code, message] = await refused(() => confirm(id, seen[id]));
    assert.deepEqual([status, code], [422, 'RULE-DIS-20']);
    assert.match(message, /^NT-0001 is no longer wanted\. Tom Berg confirmed that on 27 Dec 2026\./);
  }
});

test('BR-DIS-06, RULE-DIS-16: only a product owner confirms or declines a new feature. Nobody else can, also no admin', async (t) => {
  const { say, translate, one, decide, refused, withOwner, good, confirm, ownEntries, ownRows } = await discoveryOf(t);
  await say(['Swap days']);
  await translate([item('EXP-001', [business('Swap.', { belongs_to: 'new' }), business(LEAVE)])]);
  const nobody =
    'Only the product owner can decide about a new feature. This project has no product owner. A project admin can name one.';
  assert.deepEqual((await one('EXP-001')).requirements[0].can.decide, { ok: false, why: nobody });
  withOwner();
  const asked = 'Only the product owner can decide about a new feature. Ask Elena Rossi.';
  for (const by of [tom, rajesh, meera]) {
    for (const decision of ['confirm', 'decline']) {
      const body = { version: 1, decision, reason: 'x' };
      assert.deepEqual((await refused(() => decide('NT-0001', body, { by }))).slice(0, 2), [403, 'not_allowed']);
    }
    assert.deepEqual((await one('EXP-001', { by })).requirements[0].can.decide, { ok: false, why: asked });
    // Nor together with the others.
    const all = { version: 2, requirements: ['NT-0001', 'NT-0002'].map((id) => ({ id, version: 1 })) };
    assert.equal((await refused(() => confirm('EXP-001', all, { by })))[1], 'RULE-DIS-16');
  }
  const card = await one('EXP-001', { by: elena });
  assert.deepEqual([card.requirements[0].can.decide.ok, card.requirements[0].can.confirm.ok], [true, false]);
  await good(decide('NT-0001', { version: 1, decision: 'confirm' }, { by: elena }));
  const [row] = ownRows('requirement');
  assert.deepEqual(
    [row.state, row.confirmed_by, row.confirmed_role, row.confirmed_for],
    ['confirmed', elena, 'Product owner', ''],
  );
  const entry = ownEntries().at(-1);
  assert.deepEqual(
    [entry.action, entry.text, entry.role, entry.ram_type, entry.ram_text],
    [
      'feature_confirm',
      'confirmed the new feature NT-0001',
      'Product owner',
      'decision',
      'confirmed the new feature NT-0001',
    ],
  );
});

test('RULE-DIS-16: there is no way to decide on behalf of somebody, and a person who is also admin decides as product owner', async (t) => {
  const { say, translate, decide, refused, giveRole, projectId, good, ownEntries } = await discoveryOf(t);
  giveRole(rajesh, 'product_owner', projectId('SDC'));
  await say(['Swap days']);
  await translate([item('EXP-001', [business('Swap.', { belongs_to: 'new' })])]);
  const body = { version: 1, decision: 'confirm' };
  assert.equal((await refused(() => decide('NT-0001', { ...body, on_behalf_of: 'Ravi' }, { by: rajesh })))[0], 400);
  await good(decide('NT-0001', body, { by: rajesh }));
  assert.equal(ownEntries().at(-1).role, 'Product owner');
});

test('RULE-DIS-16: declining needs a reason, which the expectation shows. Then it can be explained again', async (t) => {
  const { say, translate, decide, refused, withOwner, good, one, answer, yes, post } = await discoveryOf(t);
  withOwner();
  await say(['Swap days']);
  await translate([item('EXP-001', [business('Swap.', { belongs_to: 'new' })])]);
  const body = { version: 1, decision: 'decline' };
  for (const reason of ['', ' \n ', '...'])
    assert.deepEqual((await refused(() => decide('NT-0001', { ...body, reason }, { by: elena }))).at(-1), {
      reason: 'Say why it is declined.',
    });
  await good(decide('NT-0001', { ...body, reason: ' Not in the\nfirst version. ' }, { by: elena }));
  const declined = await one('EXP-001');
  assert.deepEqual([declined.status, declined.can.explain.ok, declined.can.change.ok], ['declined', true, false]);
  assert.equal(declined.requirements[0].requirement.reason, 'Not in the first version.');
  const words = { changed: [{ id: 'EXP-001', version: declined.version, ...wish('x') }] };
  assert.equal((await refused(() => post(words)))[1], 'RULE-DIS-03');
  await good(answer('EXP-001', { version: declined.version, explanation: 'Only see who could swap.' }));
  await translate([item('EXP-001', [business('See who could swap.')])]);
  await yes('EXP-001');
  const done = await one('EXP-001');
  assert.deepEqual([done.status, idsIn(done)], ['confirmed', ['NT-0001 declined', 'NT-0002 confirmed']]);
});

test('BR-DIS-06: a new feature that replaces something waits for the product owner too, and the others of the card do not wait', async (t) => {
  const { agreed, say, translate, withOwner, yes, one, decide, good, ownRows } = await discoveryOf(t);
  withOwner();
  await agreed([business(LEAVE)]);
  await say(['Two']);
  await translate([
    item('EXP-002', [business('Swap.', { action: 'replace', of: 'NT-0001', belongs_to: 'new' }), business('Other.')]),
  ]);
  await yes('EXP-002');
  const card = await one('EXP-002');
  assert.deepEqual([card.status, idsIn(card)], ['to_confirm', ['NT-0002 to_confirm', 'NT-0003 confirmed']]);
  assert.equal(ownRows('requirement')[0].state, 'confirmed');
  await good(decide('NT-0002', { version: 1, decision: 'confirm' }, { by: elena }));
  assert.deepEqual([ownRows('requirement')[0].state, (await one('EXP-002')).status], ['replaced', 'confirmed']);
});

test('RULE-DIS-17: another wording stays to confirm, keeps its place, and a new feature stays one', async (t) => {
  const { say, translate, word, good, one, refused, yes, ownEntries, agreed, withOwner } = await discoveryOf(t);
  withOwner();
  await agreed([business('Something else.')]);
  await say(['Swap days']);
  await translate([item('EXP-002', [business('Swap.', { belongs_to: 'new' }), business(LEAVE)])]);
  await good(word('NT-0002', { version: 1, text: ' Two employees\nof a team can swap. ' }));
  const [swap] = (await one('EXP-002')).requirements;
  assert.deepEqual(
    [
      swap.requirement.text,
      swap.requirement.state,
      swap.requirement.place,
      swap.requirement.version,
      swap.can.decide.ok,
    ],
    ['Two employees of a team can swap.', 'to_confirm', 'new_feature', 2, false],
  );
  assert.equal(ownEntries().at(-1).text, 'changed the wording of NT-0002');
  for (const text of ['', ' ', '...', 'x'.repeat(501)])
    assert.equal((await refused(() => word('NT-0002', { version: 2, text })))[0], 400);
  const [, code, , fields] = await refused(() => word('NT-0003', { version: 1, text: 'something ELSE.' }));
  assert.deepEqual([code, fields], ['RULE-DIS-11', { text: 'NT-0001 says this already, and it is confirmed.' }]);
  await yes('EXP-002');
  assert.equal((await refused(() => word('NT-0003', { version: 2, text: 'Changed' })))[1], 'RULE-DIS-18');
});

test('RULE-DIS-17: explaining again drops what waits, keeps what is confirmed or declined, and the next prompt has the explanation', async (t) => {
  const { say, translate, yes, one, answer, good, readPrompt, ownRows, ownEntries, withOwner, decide } =
    await discoveryOf(t);
  withOwner();
  await say(['Approve on my phone']);
  await translate([item('EXP-001', [business(LEAVE), business('Swap.', { belongs_to: 'new' })])]);
  await yes('EXP-001');
  const card = await one('EXP-001');
  const body = { version: card.version, explanation: ' No swaps, please.\r\nOnly the phone. ' };
  const { data } = await good(answer('EXP-001', body));
  const again = data.expectations[0];
  assert.deepEqual([again.status, again.understood, idsIn(again)], ['draft', '', ['NT-0001 confirmed']]);
  assert.deepEqual(again.answers, [{ question: '', answer: 'No swaps, please.\nOnly the phone.' }]);
  assert.deepEqual(
    ownRows('requirement').map(({ state }) => state),
    ['confirmed', 'dropped'],
  );
  assert.equal(ownEntries().at(-1).text, 'explained EXP-001 again');
  const { text } = (await good(readPrompt())).data;
  assert.ok(text.includes('Explained again by the person: No swaps, please.\n> Only the phone.'));
  assert.ok(text.includes(`Decided already, do not bring it again: NT-0001, confirmed: ${LEAVE}`));
  // The model says again what is there already: that is connected only once.
  await translate([item('EXP-001', [{ action: 'same', of: 'NT-0001' }, technical('It runs on a phone.')])]);
  assert.deepEqual(idsIn(await one('EXP-001')), ['NT-0001 confirmed', 'T-0001 to_confirm']);
  assert.equal((await decide('NT-0002', { version: 2, decision: 'confirm' }, { by: elena })).status, 404); // it was dropped
});

test('RULE-DIS-03, RULE-DIS-17: when everything is confirmed, or nothing was translated, nothing can be explained again', async (t) => {
  const { agreed, say, answer, refused, one } = await discoveryOf(t);
  await agreed([business(LEAVE)]);
  await say(['Two']);
  const { version, can } = await one('EXP-001');
  assert.deepEqual(can.explain, { ok: false, why: 'Everything is confirmed.' });
  for (const [id, seen, wanted] of [
    ['EXP-001', version, /Write another expectation/],
    ['EXP-002', 1, /change its words instead/],
  ]) {
    const [status, code, message] = await refused(() => answer(id, { version: seen, explanation: 'Otherwise' }));
    assert.deepEqual([status, code], [422, 'RULE-DIS-17']);
    assert.match(message, wanted);
  }
  const reply = { version, answers: [{ question: 'Who?', answer: 'We' }] };
  assert.equal((await refused(() => answer('EXP-001', reply)))[1], 'RULE-DIS-12');
  assert.deepEqual((await refused(() => answer('EXP-002', { version: 1 }))).at(-1), {
    explanation: 'Write what you meant.',
  });
});

test('RULE-DIS-12, RULE-DIS-17: an explanation closes an open question too', async (t) => {
  const { say, translate, answer, good, one, readPrompt } = await discoveryOf(t);
  await say(['See who is away']);
  await translate([item('EXP-001', [])], [question('EXP-001')]);
  await good(answer('EXP-001', { version: 2, explanation: 'The team sees it.' }));
  assert.deepEqual((await one('EXP-001')).answers, [{ question: '', answer: 'The team sees it.' }]);
  assert.deepEqual((await good(readPrompt())).data.expectations, ['EXP-001']);
});

test('RULE-DIS-05: nobody confirms or changes what they did not see, and the answer says who was faster', async (t) => {
  const { say, translate, one, word, good, confirm, refused, shownIn, answer, decide, withOwner } =
    await discoveryOf(t);
  withOwner();
  await say(['One', 'Two']);
  await translate([
    item('EXP-001', [business(LEAVE), business('Swap.', { belongs_to: 'new' })]),
    item('EXP-002', [business('Two')]),
  ]);
  const seen = shownIn(await one('EXP-001'));
  await good(word('NT-0001', { version: 1, text: 'Another wording' }, { by: meera }));
  const conflict = async (work, wanted) => {
    const [status, code, message] = await refused(work);
    assert.deepEqual([status, code, message], [409, 'changed', `${wanted} in the meantime, so nothing was saved.`]);
  };
  await conflict(() => confirm('EXP-001', seen), 'Meera Shah changed NT-0001');
  await conflict(() => word('NT-0001', { version: 1, text: 'Mine' }), 'Meera Shah changed NT-0001');
  // Something that the page did not show, or that is not there any more.
  const more = {
    ...seen,
    requirements: [
      { id: 'NT-0001', version: 2 },
      { id: 'NT-0003', version: 1 },
    ],
  };
  assert.equal((await refused(() => confirm('EXP-001', more)))[0], 409);
  await good(word('NT-0002', { version: 1, text: 'Swap a day' }, { by: meera }));
  await conflict(
    () => decide('NT-0002', { version: 1, decision: 'confirm' }, { by: elena }),
    'Meera Shah changed NT-0002',
  );
  await good(answer('EXP-001', { version: 4, explanation: 'Otherwise' }, { by: rajesh })); // after two wordings
  await conflict(
    () => confirm('EXP-001', { ...seen, requirements: [{ id: 'NT-0001', version: 2 }] }),
    'Rajesh V changed EXP-001',
  );
  await conflict(() => answer('EXP-001', { version: 2, explanation: 'Mine' }), 'Rajesh V changed EXP-001');
});

test('S03-4: a repeat of a confirmation, a decision or a wording changes nothing and gives the state of now', async (t) => {
  const { say, translate, one, confirm, decide, word, shownIn, withOwner, good, everything } = await discoveryOf(t);
  withOwner();
  await say(['One']);
  await translate([item('EXP-001', [business(LEAVE), business('Swap.', { belongs_to: 'new' })])]);
  const twice = async (work) => {
    const first = await good(work());
    const before = everything();
    assert.deepEqual(await good(work()), first);
    assert.deepEqual(everything(), before);
  };
  await twice(() => word('NT-0001', { version: 1, text: 'Other' }));
  const body = shownIn(await one('EXP-001'));
  await twice(() => confirm('EXP-001', body));
  await twice(() => decide('NT-0002', { version: 1, decision: 'decline', reason: 'Later' }, { by: elena }));
  // The same of somebody else is no repeat.
  assert.equal((await confirm('EXP-001', body, { by: rajesh })).status, 409);
});

test('BR-DIS-05, RULE-DIS-24: everything that a publish has can be published again, and who changed it is named', async (t) => {
  const { say, translate, yes, get, refused, send, cookies, good, post, word, one, later } = await discoveryOf(t);
  const changes = async () => (await get('/RUN-001')).body.data.changes;
  const counts = async (work) => {
    const before = await changes();
    await work();
    return (await changes()) - before;
  };
  assert.equal(await counts(() => say(['One'])), 0); // expectations are never in a publish
  assert.equal(await counts(() => translate([item('EXP-001', [business(LEAVE)])])), 1); // how many wait is in it
  assert.equal(await counts(() => good(word('NT-0001', { version: 1, text: 'Other' }))), 0);
  const seen = await changes();
  later(1);
  assert.equal(await counts(() => yes('EXP-001', {}, { by: meera })), 1);
  assert.equal(await counts(() => good(post({ added: [wish('Two')] }))), 0);
  const body = { version: (await get('/RUN-001')).body.data.version, changes: seen, replaces: null };
  const publish = () => send('POST', '/projects/SDC/runs/RUN-001/publish', { cookie: cookies[rajesh], body });
  assert.deepEqual((await refused(publish)).slice(0, 3), [
    ...[409, 'changed', 'Meera Shah changed a requirement of RUN-001 in the meantime, so nothing was done.'],
  ]);
  assert.equal((await one('EXP-001')).status, 'confirmed');
});
