// A new run gets the answers of an earlier one, when a person wants it (BR-VIS-04).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answersOf, NOTHING, row, STAFFDESK, visionOf } from './place.mjs';

const { rajesh, meera } = PEOPLE;
const NONE = 'No earlier run has answers.';
const second = { run: 'RUN-002' };
const third = { run: 'RUN-003' };

/** RUN-001 with answers, a removed row, and an answer given later. RUN-002 is active. */
async function twoRuns(t) {
  const place = await visionOf(t);
  await place.put(STAFFDESK);
  await place.save({
    as: 'revision',
    volumes: [row(null, 'Invoices'), row(null, 'Orders', { normal: 7 })],
    growth: 20,
  });
  await place.addLater(2, [{ section: '5', question: 'By when?', answer: 'March' }]);
  await place.save({ volumes: [row('VOL-08', 'Invoices')] });
  await place.started('Attempt 2', 'RUN-001');
  return place;
}

test('BR-VIS-04, RULE-VIS-06: answers, volumes, growth and later answers are copied, and the earlier run does not change', async (t) => {
  const { open, takeOver, visionRows, stored, visionEntries, save, addLater, get } = await twoRuns(t);
  const before = [visionRows('vision_input'), visionRows('vision_input_revision'), stored(1)];
  const first = await open();
  const empty = await open(second);
  assert.deepEqual([empty.data.take_over, empty.can.take_over], ['RUN-001', { ok: true }]);
  const { status, body } = await takeOver('RUN-001', { ...second, by: rajesh });
  assert.equal(status, 201);
  assert.deepEqual(body, await open({ ...second, by: rajesh }));
  assert.deepEqual([body.data.revision, body.data.version, body.data.saved.by], ['r0.1', 1, 'Rajesh V']);
  for (const part of ['steps', 'volumes', 'growth', 'later', 'progress'])
    assert.deepEqual(body.data[part], first.data[part], part);
  assert.deepEqual(stored(2), stored(1));
  const [input] = visionRows('vision_input').slice(1);
  assert.deepEqual([input.org_id, input.last_volume, input.last_later, input.run_number], [2, 9, 1, 2]);
  assert.deepEqual(
    [visionRows('vision_input').slice(0, 1), visionRows('vision_input_revision').slice(0, 2), stored(1)],
    before,
  );
  assert.deepEqual((await get('/RUN-002')).body.data.documents, []); // no draft
  const entry = visionEntries().at(-1);
  assert.deepEqual(
    [entry.action, entry.text, entry.user_name, entry.role, entry.run_number],
    ['vision_take_over', 'took over the answers of RUN-001', 'Rajesh V', 'Project admin', 2],
  );
  assert.deepEqual(JSON.parse(entry.changed)[0], ['Revision', '', 'r0.1']);

  // Numbers that the earlier run has used are used here too, and a change here stays here.
  const { data } = await save({ volumes: [row(null, 'Payments')], answers: answersOf({ Q01: 'Changed' }) }, second);
  assert.equal(data.volumes[0].id, 'VOL-10');
  const later = await addLater(2, [{ section: '5', question: 'Who?', answer: 'We' }], second);
  assert.equal(later.body.data.later.at(-1).id, 'LA-02');
  assert.deepEqual(stored(1), before[2]);
});

test('RULE-VIS-06: the newest earlier run that has an answer is offered, and figures alone are no answer', async (t) => {
  const { started, open, takeOver, save, refused } = await twoRuns(t);
  // RUN-002 has only figures.
  await save({ answers: [], volumes: [row('VOL-01', 'Registered users', { normal: 5 })] }, second);
  await started('Attempt 3', 'RUN-002');
  assert.equal((await open(third)).data.take_over, 'RUN-001');
  assert.deepEqual((await refused(() => takeOver('RUN-002', third))).slice(0, 3), [
    ...[409, 'changed', 'The newest answers are now those of RUN-001, so nothing was taken over.'],
  ]);
  assert.equal((await takeOver('RUN-001', third)).status, 201);
  await started('Attempt 4', 'RUN-003');
  assert.equal((await open({ run: 'RUN-004' })).data.take_over, 'RUN-003');
});

test('RULE-VIS-06: a later run, and one of another project, are never offered', async (t) => {
  const { create, approve, person, started, send, cookies, open, put, refused, takeOver } = await visionOf(t);
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  await put(STAFFDESK, { code: 'OTHER', by: meera });
  await started('Attempt 2', 'RUN-001');
  assert.equal((await open(second)).data.take_over, null); // only the other project has answers of a RUN-001
  await put(STAFFDESK, second);
  await send('POST', '/projects/SDC/runs/RUN-001/activate', {
    cookie: cookies[rajesh],
    body: { version: 2, replaces: 'RUN-002' },
  });
  const { data, can } = await open();
  assert.deepEqual([data.take_over, can.take_over], [null, { ok: false, why: NONE }]);
  for (const from of ['RUN-001', 'RUN-002'])
    assert.deepEqual((await refused(() => takeOver(from))).slice(0, 3), [422, 'RULE-VIS-06', NONE]);
});

test('RULE-VIS-06: it is possible only while the run has no saved answers, also when a colleague was faster', async (t) => {
  const { takeOver, put, open, refused } = await twoRuns(t);
  await put({ ...NOTHING, seen: null, as: 'update', volumes: [] }, { ...second, by: rajesh });
  const page = await open(second);
  assert.deepEqual(
    [page.data.take_over, page.can.take_over],
    [null, { ok: false, why: 'This run has its own answers already.' }],
  );
  assert.deepEqual((await refused(() => takeOver('RUN-001', second))).slice(0, 3), [
    ...[409, 'changed', 'Rajesh V saved the answers in the meantime, so nothing was saved.'],
  ]);
});

test('RULE-VIS-03, RULE-VIS-06: a run that is not active takes nothing over', async (t) => {
  const { takeOver, started, refused, archive } = await twoRuns(t);
  await started('Attempt 3', 'RUN-002');
  assert.deepEqual((await refused(() => takeOver('RUN-001', second))).slice(0, 2), [422, 'RULE-RUN-07']);
  archive();
  assert.deepEqual((await refused(() => takeOver('RUN-001', third))).slice(0, 2), [422, 'RULE-PRJ-20']);
});

test('S03-5: the same request again gets the first answer, and nothing is copied twice', async (t) => {
  const { takeOver, everything } = await twoRuns(t);
  const given = { ...second, key: 'the-key-of-one-form' };
  const first = await takeOver('RUN-001', given);
  const before = everything();
  assert.deepEqual(await takeOver('RUN-001', given), first);
  assert.deepEqual(everything(), before);
});

test('RULE-VIS-06: a run that was deleted is not offered, and its answers are gone', async (t) => {
  const { read, send, cookies, refused, takeOver, visionRows, vision, stored, change } = await twoRuns(t);
  const run = visionRows('vision_input')[0].run_id;
  const values = [2, 1, run, 'A', 1, '{}', 1, 'x', 'x'];
  change((transaction) =>
    transaction.run(
      `INSERT INTO vision_draft (org_id, project_id, run_id, chunk, input_version, input_marks, template_revision,
         created_at, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      values,
    ),
  );
  await takeOver('RUN-001', second);
  const kept = stored(2);
  const answer = await send('DELETE', '/projects/SDC/runs/RUN-001?version=2', { cookie: cookies[rajesh] });
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  assert.deepEqual(
    [visionRows('vision_input').length, visionRows('vision_input_revision').length, visionRows('vision_draft').length],
    [1, 1, 0],
  );
  assert.deepEqual([stored(2), vision.lostRows()], [kept, []]);
  assert.equal((await refused(() => read({ run: 'RUN-001' })))[0], 404);
});
