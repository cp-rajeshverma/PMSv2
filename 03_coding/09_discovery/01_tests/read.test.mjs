// What the page of the expectations gets (AD-3): order, counts, what this person may do, and the notices.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { differsFrom } from '../02_code/sia/server/differs.mjs';
import { business, discoveryOf, elena, example, item, paul, question, technical, wish } from './place.mjs';

const order = ({ data }) => data.expectations.map(({ id, status }) => `${id} ${status}`);

test('BR-DIS-04: those that wait for an answer come first, and among them what this person can decide', async (t) => {
  const { agreed, say, translate, open, withOwner, good, decide } = await discoveryOf(t);
  withOwner();
  await agreed([business('Leave.')]);
  await say(['Two', 'Three', 'Four', 'Five']);
  await translate(
    [
      item('EXP-002', [business('Swap.', { belongs_to: 'new' })]),
      item('EXP-003', [business('Phone.')]),
      item('EXP-004', [business('Gifts.', { belongs_to: 'new' })]),
      item('EXP-005', []),
    ],
    [question('EXP-005')],
  );
  await good(decide('NT-0004', { version: 1, decision: 'decline', reason: 'No' }, { by: elena }));
  const page = await open();
  assert.deepEqual(order(page), [
    'EXP-003 to_confirm',
    'EXP-002 to_confirm',
    'EXP-005 draft',
    'EXP-001 confirmed',
    'EXP-004 declined',
  ]);
  assert.equal(order(await open({ by: elena }))[0], 'EXP-002 to_confirm');
  assert.deepEqual(page.data.count, { draft: 1, to_confirm: 2, confirmed: 1, declined: 1 });
});

test('S03-7: a list has a limit and says whether there is more. The counts are of all', async (t) => {
  const { say, readList } = await discoveryOf(t);
  await say(['One', 'Two', 'Three']);
  const { body } = await readList({}, '?limit=2');
  assert.deepEqual([body.data.expectations.length, body.more, body.data.count.draft], [2, true, 3]);
  assert.equal((await readList({}, '?limit=3')).body.more, false);
  assert.equal((await readList({}, '?limit=501')).status, 400);
});

test('BR-DIS-16: before the first save the page is empty, and says what can be done', async (t) => {
  const { open } = await discoveryOf(t);
  const { data, can, more } = await open();
  const empty = example('readExpectations-empty');
  assert.deepEqual([data, more], [{ ...empty.data, run: 'RUN-001', take_over: null }, false]);
  assert.deepEqual(can.translate, empty.can.translate);
  const reads = (await open({ by: paul })).can;
  const why = 'Your role can read this. Ask a project admin if you need to write here.';
  for (const button of Object.values(reads)) assert.deepEqual(button, { ok: false, why });
});

test('BR-DIS-16: a role that only reads sees everything, and every button says why it is off', async (t) => {
  const { say, translate, open } = await discoveryOf(t);
  await say(['One']);
  await translate([item('EXP-001', [business('Leave.'), technical('Folders.')])]);
  const mine = (await open()).data.expectations[0];
  const theirs = (await open({ by: paul })).data.expectations[0];
  assert.deepEqual([theirs.text, theirs.understood, theirs.status], [mine.text, mine.understood, mine.status]);
  for (const button of [
    ...Object.values(theirs.can),
    theirs.requirements[0].can.confirm,
    theirs.requirements[0].can.change,
  ])
    assert.equal(button.ok, false);
});

test('RULE-CFG-17: until the library is imported, expectations can be written and the prompts are off', async (t) => {
  const earlier = {
    ...deliveredLibrary,
    version: 2,
    templates: deliveredLibrary.templates.filter(({ id }) => id === 'vision'),
  };
  const { say, open, readPrompt, refused } = await discoveryOf(t, { earlierLibrary: earlier });
  await say(['One']);
  const { data, can } = await open();
  assert.match(
    data.notices.at(-1).text,
    /^The prompt for translating is not loaded yet\. A platform admin imports the library/,
  );
  assert.deepEqual([can.save.ok, can.translate.ok], [true, false]);
  assert.equal((await refused(() => readPrompt()))[1], 'not_loaded');
});

test('BR-PRJ-11: in an archived project everything can be read, and nothing changes', async (t) => {
  const { say, open, post, refused, archive } = await discoveryOf(t);
  await say(['One']);
  archive();
  const { data, can } = await open();
  assert.deepEqual([data.expectations.length, data.notices.length, can.save.ok], [1, 1, false]);
  assert.equal((await refused(() => post({ added: [wish('Two')] })))[1], 'RULE-PRJ-20');
});

test('RULE-DIS-19: what differs is marked word by word, and the pieces together are the whole text', () => {
  for (const [today, next, wanted] of [
    ['A manager approves a request.', 'A manager approves a request.', ['=A manager approves a request.']],
    [
      'A manager approves or refuses a request.',
      'A manager approves or refuses a request on a phone too. The application reminds the manager after two days.',
      [
        '=A manager approves or refuses a request',
        '+ on a phone too. The application reminds the manager after two days',
        '=.',
      ],
    ],
    ['One area for each project.', 'Two areas for each project.', ['+Two areas', '= for each project.']],
    ['Leave is asked for on paper.', 'Leave is asked for on a phone.', ['=Leave is asked for on ', '+a phone', '=.']],
    ['', 'New', ['+New']],
    ['Gone and more', 'more', ['=more']],
  ]) {
    const pieces = differsFrom(today, next);
    assert.deepEqual(
      pieces.map(({ text, same }) => `${same ? '=' : '+'}${text}`),
      wanted,
      next,
    );
    assert.equal(pieces.map(({ text }) => text).join(''), next);
  }
  // The longest texts that a person can write, without one word in common order.
  const words = (from) =>
    Array.from({ length: 250 }, (_, index) => String.fromCharCode(97 + ((index * from) % 26))).join(' ');
  const begun = performance.now();
  for (let count = 0; count < 100; count += 1) differsFrom(words(3), words(7));
  assert.ok(performance.now() - begun < 2000);
});
