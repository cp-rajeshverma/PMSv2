// A new run goes on with what was confirmed in an earlier one (BR-DIS-15).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { usersText } from '../../05_vision/01_tests/drafting.mjs';
import { business, discoveryOf, elena, item, meera, question, TABLES, technical, tom, wish } from './place.mjs';

const TWO = { run: 'RUN-002' };
/** RUN-001 with something in every state, and RUN-002 as the active one. */
async function earlierOf(t) {
  const place = await discoveryOf(t);
  const { say, translate, yes, agreed, withOwner, decide, good, answer, started, one } = place;
  withOwner();
  await agreed([business('Leave.', { user: 'PER-01' }), technical('Folders.')]);
  await say(['Change', 'Swap', 'Away', 'Mixed', 'Unsaid', 'Explained']);
  await translate(
    [
      item('EXP-002', [business('Leave by phone.', { action: 'replace', of: 'NT-0001' })]),
      item('EXP-003', [business('Swap.', { belongs_to: 'new' })]),
      item('EXP-004', []),
      item('EXP-005', [business('Mixed one.'), business('Mixed two.', { belongs_to: 'new' })]),
      item('EXP-006', [{ action: 'same', of: 'T-0001' }, business('Waits.')]),
      item('EXP-007', [business('Dropped.')]),
    ],
    [question('EXP-004', 'Who may see it?')],
  );
  await yes('EXP-002', { on_behalf_of: 'Meera Shah' });
  await good(decide('NT-0003', { version: 1, decision: 'decline', reason: 'Later' }, { by: elena }));
  await yes('EXP-005');
  await good(answer('EXP-007', { version: (await one('EXP-007')).version, explanation: 'Otherwise' }));
  await started('Attempt 2', 'RUN-001');
  return place;
}
const short = ({ expectations }) =>
  expectations
    .map(({ id, status, requirements }) =>
      [
        id,
        status,
        ...requirements.map(({ relation, requirement }) => `${relation} ${requirement.id} ${requirement.state}`),
      ].join(', '),
    )
    .sort();

test('BR-DIS-15, RULE-DIS-06: everything is there again with who confirmed it, and the earlier run stays as it is', async (t) => {
  const { open, takeOver, good, ownRows, ownEntries } = await earlierOf(t);
  const before = await open({ run: 'RUN-001' });
  const offer = (await open(TWO)).data;
  assert.deepEqual(offer.take_over, { run: 'RUN-001', expectations: 7, requirements: 7 });
  const rowsBefore = Object.fromEntries(TABLES.map((table) => [table, ownRows(table)]));
  const { data, can } = await good(takeOver('RUN-001', TWO));
  assert.deepEqual([data.revision, data.version, data.take_over], ['r0.1', 1, null]);
  assert.deepEqual(can.take_over, { ok: false, why: 'This run has expectations already.' });
  const confirmed = (page, id) =>
    page.expectations.flatMap(({ requirements }) => requirements).find(({ requirement }) => requirement.id === id)
      .requirement.confirmed;
  for (const id of ['NT-0001', 'NT-0002', 'T-0001'])
    assert.deepEqual(confirmed(data, id), confirmed(before.data, id), id);
  const texts = ({ data: { expectations } }) =>
    expectations.map(({ text, raised_by, answers }) => JSON.stringify([text, raised_by, answers])).sort();
  assert.deepEqual(texts({ data }), texts(before));
  assert.deepEqual(await open({ run: 'RUN-001' }), before);
  for (const table of TABLES.filter((name) => name !== 'requirement_number'))
    assert.deepEqual(ownRows(table).slice(0, rowsBefore[table].length), rowsBefore[table], table);
  // Every id points into the new run.
  const [first, second] = [1, 2].map(
    (run) =>
      new Set(
        ownRows('requirement')
          .filter((row) => row.run_id === run)
          .map(({ id }) => id),
      ),
  );
  assert.equal(second.size, first.size - 1); // what was dropped is not copied
  for (const { replaces_id, run_id } of ownRows('requirement'))
    assert.ok(replaces_id === null || (run_id === 1 ? first : second).has(replaces_id));
  const entry = ownEntries().at(-1);
  assert.deepEqual(
    [entry.action, entry.text, entry.run_number, entry.created_by],
    ['expectation_take_over', 'took over the expectations of RUN-001', 2, tom],
  );
});

test('RULE-DIS-04, RULE-DIS-06: what somebody decided keeps its number, and what can still change in both gets a new one', async (t) => {
  const { takeOver, good, say } = await earlierOf(t);
  const { data } = await good(takeOver('RUN-001', TWO));
  assert.deepEqual(short(data), [
    'EXP-001, confirmed, brings NT-0001 replaced, brings T-0001 confirmed',
    'EXP-002, confirmed, brings NT-0002 confirmed',
    'EXP-003, declined, brings NT-0003 declined',
    'EXP-005, to_confirm, brings NT-0004 confirmed, brings NT-0008 to_confirm',
    'EXP-008, draft',
    'EXP-009, to_confirm, covers T-0001 confirmed, brings NT-0009 to_confirm',
    'EXP-010, draft',
  ]);
  assert.deepEqual(await say(['New'], TWO), ['EXP-011']);
});

test('RULE-DIS-06: what was copied can go on: an open question, a change, and a confirmation', async (t) => {
  const { takeOver, good, one, answer, yes, readPrompt } = await earlierOf(t);
  await good(takeOver('RUN-001', TWO));
  assert.equal((await one('EXP-008', TWO)).can.explain.ok, true);
  await good(answer('EXP-008', { version: 1, answers: [{ question: 'Who may see it?', answer: 'The team' }] }, TWO));
  await yes('EXP-009', {}, TWO);
  assert.equal((await one('EXP-009', TWO)).status, 'confirmed');
  // This run has no vision yet, so nothing can be translated.
  assert.equal((await readPrompt(TWO)).body.code, 'RULE-DIS-07');
});

test('RULE-DIS-06: only while nobody saved an expectation in the run, and only from the run that the question named', async (t) => {
  const { takeOver, say, refused, started, good, open, post } = await earlierOf(t);
  assert.deepEqual((await refused(() => takeOver('RUN-002', TWO))).slice(0, 3), [
    ...[409, 'changed', 'The newest expectations are now those of RUN-001, so nothing was taken over.'],
  ]);
  await say([wish('One')], { ...TWO, by: meera });
  const taken = async () => (await refused(() => takeOver('RUN-001', TWO))).slice(0, 3);
  assert.deepEqual(await taken(), [
    409,
    'changed',
    'Meera Shah saved expectations in this run in the meantime, so nothing was saved.',
  ]);
  // Also when everything was removed again: somebody has worked here.
  await good(post({ removed: [{ id: 'EXP-008', version: 1 }] }, TWO));
  assert.equal((await taken())[0], 409);
  // A run without any is left out, and the one before it counts.
  await started('Attempt 3', 'RUN-002');
  assert.equal((await open({ run: 'RUN-003' })).data.take_over.run, 'RUN-001');
});

test('RULE-DIS-06: without an earlier run there is nothing to take over', async (t) => {
  const { takeOver, refused, open } = await discoveryOf(t);
  const why = 'No earlier run has expectations.';
  assert.deepEqual((await refused(() => takeOver('RUN-001'))).slice(0, 3), [422, 'RULE-DIS-06', why]);
  const { data, can } = await open();
  assert.deepEqual([data.take_over, can.take_over], [null, { ok: false, why }]);
});

test('RULE-DIS-04: the numbers go on after the run was deleted, so none gets another meaning', async (t) => {
  const { takeOver, good, send, cookies, say, ownRows } = await earlierOf(t);
  await good(takeOver('RUN-001', TWO));
  const gone = await send('DELETE', '/projects/SDC/runs/RUN-001?version=2', { cookie: cookies[2] });
  assert.equal(gone.status, 200, JSON.stringify(gone.body));
  assert.ok(ownRows('requirement').every(({ run_id }) => run_id === 2));
  assert.deepEqual(await say(['Next'], TWO), ['EXP-011']);
  assert.equal(ownRows('requirement_number')[0].last_business, 9);
});

test('RULE-DIS-43: a requirement whose feature is gone or has another name stays confirmed, and says so', async (t) => {
  const { agreed, one, draft, good, takeOver, started } = await discoveryOf(t);
  await agreed([business('Leave.'), business('All.', { belongs_to: 'application' })]);
  const gone = async (given) =>
    (await one('EXP-001', given)).requirements.map(({ requirement }) => [
      requirement.state,
      requirement.feature_is_gone,
    ]);
  assert.deepEqual(await gone(), [
    ['confirmed', false],
    ['confirmed', false],
  ]);
  const named = (name) =>
    usersText({ features: [['FEAT-01', name, 'x', 'PER-01', 'OBJ-02', 'Must', 'First version']] });
  await draft('C', { text: named('apply  for LEAVE') });
  assert.deepEqual(await gone(), [
    ['confirmed', false],
    ['confirmed', false],
  ]); // spaces and capital letters do not count
  await draft('C', { text: named('Ask for holidays') });
  assert.deepEqual(await gone(), [
    ['confirmed', true],
    ['confirmed', false],
  ]);
  assert.equal((await one('EXP-001')).requirements[0].requirement.feature, 'FEAT-01 Apply for leave'); // as it was then
  await started('Attempt 2', 'RUN-001');
  await good(takeOver('RUN-001', TWO));
  assert.deepEqual(await gone(TWO), [
    ['confirmed', true],
    ['confirmed', false],
  ]); // another vision
});
