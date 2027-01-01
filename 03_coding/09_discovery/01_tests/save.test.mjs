// Writing down what people expect (BR-DIS-01, BR-DIS-02).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { business, discoveryOf, item, meera, question, rajesh, tom, wish } from './place.mjs';

const WISH = 'I want to approve on my phone.';

test('BR-DIS-01, RULE-DIS-01: the words and the name stay as they were typed, also after every later step', async (t) => {
  const { post, one, translate, yes, good, answer } = await discoveryOf(t);
  const typed = wish('  I am often  not at my desk.\r\nI want to approve on my "phone" <b>now</b>. ', ' Meera  Shah ');
  const { data, can } = await good(post({ added: [typed] }));
  const words = {
    text: 'I am often  not at my desk.\nI want to approve on my "phone" <b>now</b>.',
    raised_by: 'Meera Shah',
  };
  const said = async () => {
    const { text, raised_by } = await one('EXP-001');
    return { text, raised_by };
  };
  assert.deepEqual([data.revision, data.version, data.count.draft, can.translate], ['r0.1', 1, 1, { ok: true }]);
  assert.deepEqual(await said(), words);
  await translate([item('EXP-001', [business('A manager approves on a phone.')])]);
  assert.deepEqual(await said(), words);
  await good(answer('EXP-001', { version: 2, explanation: 'Also at home.' }));
  await translate([item('EXP-001', [business('A manager approves anywhere.')])]);
  await yes('EXP-001');
  assert.deepEqual(await said(), words);
});

test('RULE-DIS-01, S03-2: a wish without words, a name that is missing and a text that is too long are refused at their place', async (t) => {
  const { post, refused } = await discoveryOf(t);
  const long = (count) => 'x'.repeat(count);
  for (const [added, field] of [
    [[wish(' \n ')], 'added.0.text'],
    [[wish('...')], 'added.0.text'],
    [[wish(WISH), wish(long(2001))], 'added.1.text'],
    [[wish(WISH, '  ')], 'added.0.raised_by'],
    [[wish(WISH, long(81))], 'added.0.raised_by'],
    [[wish(WISH, 'Meera\nShah')], 'added.0.raised_by'],
  ]) {
    const [status, code, , fields] = await refused(() => post({ added }));
    assert.deepEqual([status, code, Object.keys(fields)], [400, 'wrong_input', [field]], field);
  }
  assert.equal((await post({ added: [wish(long(2000), long(80))] })).status, 201);
});

test('BR-DIS-02: the save pair writes into the current revision or starts the next one, and earlier words stay', async (t) => {
  const { say, post, good, open, ownRows, ownEntries } = await discoveryOf(t);
  await say([WISH, 'I want a list.']);
  const change = (text, version, more) => post({ changed: [{ id: 'EXP-001', version, ...wish(text) }], ...more });
  const first = await good(change('On my phone, please.', 1));
  assert.deepEqual([first.data.revision, first.data.version], ['r0.1', 2]);
  const second = await good(change('On my phone and at home.', 2, { as: 'revision', seen: 2 }));
  assert.deepEqual([second.data.revision, second.data.version], ['r0.2', 3]);
  assert.deepEqual(
    ownRows('expectation_text').map(({ expectation_id, revision, text }) => [expectation_id, revision, text]),
    [
      [1, 1, 'On my phone, please.'],
      [2, 1, 'I want a list.'],
      [1, 2, 'On my phone and at home.'],
    ],
  );
  // Nothing has to be changed for another revision.
  assert.equal((await good(post({ as: 'revision', seen: 3 }))).data.revision, 'r0.3');
  assert.deepEqual(
    (await open()).data.expectations.map(({ id, text }) => [id, text]),
    [
      ['EXP-001', 'On my phone and at home.'],
      ['EXP-002', 'I want a list.'],
    ],
  );
  assert.deepEqual(
    ownEntries().map(({ action, text, changed }) => [action, text, JSON.parse(changed)]),
    [
      [
        'expectation_save',
        'saved the expectations in r0.1',
        [
          ['Revision', '', 'r0.1'],
          ['Expectations', '', 'EXP-001, EXP-002'],
        ],
      ],
      ['expectation_save', 'saved the expectations in r0.1', [['Expectations', '', 'EXP-001']]],
      [
        'expectation_save_revision',
        'saved the expectations in r0.2',
        [
          ['Revision', 'r0.1', 'r0.2'],
          ['Expectations', '', 'EXP-001'],
        ],
      ],
      [
        'expectation_save_revision',
        'saved the expectations in r0.3',
        [
          ['Revision', 'r0.2', 'r0.3'],
          ['Expectations', '', ''],
        ],
      ],
    ],
  );
});

test('RULE-DIS-03: once a requirement came from an expectation, its words can neither be changed nor removed', async (t) => {
  const { say, post, translate, good, refused, answer, one } = await discoveryOf(t);
  await say([WISH, 'Another']);
  await translate(
    [item('EXP-001', [business('It works on a phone.')]), item('EXP-002', [], 'You want more.')],
    [question('EXP-002')],
  );
  const { version, can } = await one('EXP-001');
  assert.equal(can.change.ok, false);
  const change = { id: 'EXP-001', version, ...wish('Other words') };
  for (const body of [{ changed: [change] }, { removed: [{ id: 'EXP-001', version }] }]) {
    const [status, code, message] = await refused(() => post({ ...body, added: [wish('A third one')] }));
    assert.deepEqual([status, code], [422, 'RULE-DIS-03']);
    assert.match(message, /^A requirement came from EXP-001/);
  }
  // Only a question came back: nothing was agreed, so the words can change.
  assert.equal((await one('EXP-002')).can.change.ok, true);
  await good(post({ changed: [{ id: 'EXP-002', version: 2, ...wish('More exactly') }] }));
  // What was dropped does not count either.
  await good(answer('EXP-001', { version, explanation: 'I meant something else.' }));
  assert.equal((await one('EXP-001')).can.change.ok, true);
  await good(post({ removed: [{ id: 'EXP-001', version: version + 1 }] }));
  assert.equal(await one('EXP-001'), undefined);
});

test('RULE-DIS-05: a save on an outdated state saves nothing, and names who was faster and each entry that differs', async (t) => {
  const { say, post, good, refused } = await discoveryOf(t);
  await say(['One', 'Two', 'Three']);
  const entry = (id, version) => ({ id, version, ...wish('Changed') });
  await good(post({ changed: [entry('EXP-001', 1)], removed: [{ id: 'EXP-003', version: 1 }] }, { by: meera }));
  const [status, code, message, fields] = await refused(() =>
    post({
      added: [wish('Four')],
      changed: [entry('EXP-002', 1), entry('EXP-001', 1)],
      removed: [{ id: 'EXP-003', version: 1 }],
    }),
  );
  assert.deepEqual([status, code], [409, 'changed']);
  assert.match(message, /^Meera Shah changed EXP-001 and EXP-003 in the meantime, so nothing was saved\.$/);
  assert.deepEqual(fields, {
    'changed.1': 'EXP-001 was changed in the meantime.',
    'removed.0': 'EXP-003 was removed in the meantime.',
  });
  // Who adds something disturbs nobody, whatever the page saw.
  await good(post({ added: [wish('Four')] }, { by: rajesh }));
  // Two people could otherwise start two revisions.
  for (const seen of [2, null]) {
    const [, other, text] = await refused(() => post({ as: 'revision', seen, added: [wish('Five')] }));
    assert.deepEqual(
      [other, text],
      ['changed', 'Rajesh V changed the expectations in the meantime, so nothing was saved.'],
    );
  }
});

test('S03-5: a repeat with the same key gets the first answer, and adds nothing twice', async (t) => {
  const { ask, open } = await discoveryOf(t);
  const body = { as: 'update', seen: null, added: [wish(WISH)], changed: [], removed: [] };
  const send = () => ask('POST', '/expectations', { body, key: 'one-key-for-this-form' });
  const [first, second] = [await send(), await send()];
  assert.deepEqual([first.status, second], [201, first]);
  assert.equal((await open()).data.expectations.length, 1);
});

test('S03-2: what does not fit together is refused', async (t) => {
  const { say, post, refused } = await discoveryOf(t);
  assert.equal((await refused(() => post({})))[1], 'nothing_to_save');
  assert.equal((await refused(() => post({ as: 'revision' })))[1], 'nothing_to_save');
  assert.equal((await refused(() => post({ as: 'revision', seen: 1, added: [wish('x')] })))[1], 'unknown_version');
  await say(['One']);
  const removed = { id: 'EXP-001', version: 1 };
  assert.equal(
    (await refused(() => post({ removed: [removed], changed: [{ ...removed, ...wish('x') }] })))[1],
    'sent_twice',
  );
  assert.equal((await refused(() => post({ removed: [{ id: 'EXP-009', version: 1 }] })))[1], 'unknown_expectation');
  const many = Array.from({ length: 41 }, () => wish('x'));
  assert.equal((await refused(() => post({ added: many })))[0], 400);
});

test('RULE-DIS-04: a number is never used for something else, also not after its expectation was removed', async (t) => {
  const { say, post, good, ownRows } = await discoveryOf(t);
  assert.deepEqual(await say(['One', 'Two']), ['EXP-001', 'EXP-002']);
  await good(post({ removed: [{ id: 'EXP-002', version: 1 }] }));
  assert.deepEqual(await say(['Three']), ['EXP-003']);
  assert.deepEqual(
    ownRows('requirement_number').map(({ last_expectation }) => last_expectation),
    [3],
  );
});

test('RULE-DIS-04: a run has at most 300 expectations, and a project at most 9,999 ids. The refusal says so', async (t) => {
  const { say, post, refused, change, good } = await discoveryOf(t);
  const forty = Array.from({ length: 40 }, (_, index) => `Wish ${index}`);
  for (let round = 0; round < 7; round += 1) await say(forty);
  await say(forty.slice(0, 20));
  const [, code, message] = await refused(() => post({ added: [wish('One more')] }));
  assert.deepEqual([code, message], ['too_many', 'A run can have 300 expectations. Nothing was saved.']);
  // One goes, one comes.
  await good(post({ added: [wish('One more')], removed: [{ id: 'EXP-001', version: 1 }] }));
  change((transaction) => transaction.run('UPDATE requirement_number SET last_expectation = 9999'));
  const last = { added: [wish('The last')], removed: [{ id: 'EXP-002', version: 1 }] };
  assert.equal((await refused(() => post(last)))[1], 'RULE-DIS-04');
});

test('RULE-DIS-02: nothing changes in a run that is not active, and everything in it can be read', async (t) => {
  const {
    say,
    post,
    refused,
    started,
    open,
    translate,
    yes,
    confirm,
    word,
    decide,
    answer,
    takeOver,
    shownIn,
    one,
    madeFrom,
    saveIt,
  } = await discoveryOf(t);
  await say([WISH, 'Two']);
  await translate([
    item('EXP-001', [business('Phone.'), business('Swap.', { belongs_to: 'new' })]),
    item('EXP-002', [business('Two.')]),
  ]);
  await yes('EXP-002');
  await say(['Three']);
  const made_from = await madeFrom();
  const body = shownIn(await one('EXP-001'));
  await started('Attempt 2', 'RUN-001');
  const page = await open();
  assert.deepEqual([page.data.expectations.length, page.data.notices.length], [3, 1]);
  for (const button of Object.values(page.can)) assert.equal(button.ok, false);
  const where = { run: 'RUN-001', by: tom };
  for (const [name, work] of Object.entries({
    save: () => post({ added: [wish('x')] }, where),
    translation: () => saveIt({ content: 'x', made_from }, where),
    confirm: () => confirm('EXP-001', body, where),
    word: () => word('NT-0001', { version: 1, text: 'x' }, where),
    answer: () => answer('EXP-001', { version: 2, explanation: 'x' }, where),
    takeOver: () => takeOver('RUN-002', where),
  })) {
    const [status, code] = await refused(work);
    assert.deepEqual([status, code], [422, 'RULE-RUN-07'], name);
  }
  assert.equal((await refused(() => decide('NT-0002', { version: 1, decision: 'confirm' }, where)))[0], 403);
  assert.deepEqual(await open(), page);
});
