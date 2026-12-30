// What the pages of the vision get: questions, answers, volumes, how far it is, and what this person may do.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { answersOf, example, formOf, NOTHING, row, STAFFDESK, visionOf } from './place.mjs';

const { meera, rajesh, tom, paul } = PEOPLE;
const NONE_ACTIVE = 'No run is active, so nothing can be saved. A project admin can activate one.';
const ONLY_READS =
  'Sponsor, product owner, business analyst, team member and project admin can write here. Ask a project admin if you need to.';
const DRAFT = 'Answer Q01, Q02, Q04, Q09, Q10, Q12 and Q13 first.';
const NEEDED = ['Q01', 'Q02', 'Q04', 'Q09', 'Q10', 'Q12', 'Q13'];
const off = (why) => ({ ok: false, why });

/** An example without what only a drafted chunk has: until then no chunk has a text, and there are no open questions. */
const withoutDraft = (name) => {
  const body = structuredClone(example(name));
  const { data } = body;
  for (const one of [...data.steps.flatMap(({ questions }) => questions), ...data.later]) one.marks = [];
  for (const chunk of data.document.chunks) Object.assign(chunk, { status: 'not_started', reason: '' });
  Object.assign(data, { volume_marks: [], open_questions: 0 });
  data.document.revision = null;
  return body;
};
const at = (body, saved) => ({ ...body, data: { ...body.data, saved } });

/** SDC as the examples of the contract have it: what the project says, and RUN-003 as the active run. */
async function ofExamples(t, given) {
  const place = await visionOf(t, given);
  place.saveProject({
    ...{ customer: 'AISMITH', description: 'Attendance, leave and payroll for our own employees.' },
    ...{ primary_domain: 'other', other_domain: 'Human resources', regions: ['in'], data_types: ['personal'] },
    packs: ['dpdp', 'togaf'],
  });
  await place.started('Attempt 2', 'RUN-001');
  return place;
}
const third = { run: 'RUN-003', by: meera };

test('BR-VIS-01, RULE-VIS-05: an empty run is as in the contract: prepared rows, what the project says, and nothing filled in', async (t) => {
  const { put, started, read, refused } = await ofExamples(t);
  await put(STAFFDESK, { run: 'RUN-002' });
  await started('Attempt 3', 'RUN-002');
  const { status, body } = await read(third);
  assert.deepEqual([status, body], [200, example('readVision-empty')]);
  const [code, , message] = await refused(() => read({ run: 'RUN-009' }));
  assert.deepEqual([code, message], [404, example('error-404').message]);
});

test('BR-VIS-03, BR-VIS-04: saved answers, a save, later answers and taken over ones are as in the contract', async (t) => {
  const { put, started, open, takeOver, addLater, now } = await ofExamples(t);
  await put(STAFFDESK, { run: 'RUN-002' });
  await started('Attempt 3', 'RUN-002');
  const saved = { at: now().toISOString().replace('.000', ''), by: 'Meera Shah' };
  const taken = await takeOver('RUN-002', third);
  assert.deepEqual([taken.status, taken.body], [201, at(withoutDraft('takeOverAnswers'), saved)]);

  // The example has r0.2 in version 7.
  const again = async (as) => assert.equal((await put(formOf(await open(third), { as }), third)).status, 200);
  await again('revision');
  for (let version = 3; version <= 7; version += 1) await again('update');
  assert.deepEqual(await open(third), at(withoutDraft('readVision'), saved));

  const { body } = await addLater(
    7,
    [{ section: '9', question: 'Can a manager approve leave on a phone?', answer: 'Yes, from the first version on.' }],
    third,
  );
  assert.deepEqual(body, at(withoutDraft('addLaterAnswers'), saved));
  // The answer to a save has the next version. Without the later answer it is the example again.
  const last = await put(formOf(await open(third), { later: [] }), third);
  const wanted = withoutDraft('saveAnswers');
  wanted.data.version = 9;
  assert.deepEqual(last.body, at(wanted, saved));
});

test('BR-VIS-01: without the library nothing fails, a notice says who can help, and everything is off', async (t) => {
  const earlierLibrary = { ...deliveredLibrary, version: 1, question_sets: [], templates: [] };
  const { read, put, prompt, check, takeOver, addLater, refused, started, years } = await visionOf(t, {
    earlierLibrary,
  });
  await started('Attempt 2', 'RUN-001');
  await started('Attempt 3', 'RUN-002');
  assert.deepEqual((await read(third)).body, example('readVision-no-library'));
  for (const work of [
    () => put(STAFFDESK, third),
    () => takeOver('RUN-002', third),
    () => addLater(1, [{ section: '9', question: 'Who?', answer: 'We' }], third),
    () => prompt(third),
    () => check('x', third),
  ])
    assert.deepEqual((await refused(work)).slice(0, 2), [422, 'not_loaded']);
  assert.equal((await years(15, [1], third)).status, 200);
});

test('BR-VIS-01, RULE-VIS-01: all 20 questions can be answered in any order, and the progress equals a count by hand', async (t) => {
  const { open, save } = await visionOf(t);
  const first = await open();
  const ids = first.data.steps.flatMap(({ questions }) => questions.map(({ id }) => id));
  assert.equal(ids.length, 20);
  assert.deepEqual(first.data.progress, { answered: 0, questions: 20, missing: NEEDED });
  const texts = {};
  // From the last to the first, each on its own, as over several days.
  for (const [index, id] of ids.toReversed().entries()) {
    texts[id] = `Answer to ${id}`;
    const { data, can } = await save({ answers: answersOf(texts) });
    const missing = NEEDED.filter((one) => !(one in texts));
    assert.deepEqual(data.progress, { answered: index + 1, questions: 20, missing });
    assert.equal(can.draft.ok, missing.length === 0);
  }
  const { data } = await open();
  const answers = data.steps.flatMap(({ questions }) => questions);
  assert.ok(answers.every(({ id, answer }) => answer === `Answer to ${id}`));
  // An answer can be taken back.
  const left = await save({ answers: answersOf({ ...texts, Q02: '' }) });
  assert.deepEqual(left.data.progress, { answered: 19, questions: 20, missing: ['Q02'] });
  assert.deepEqual(left.can.draft, off('Answer Q02 first.'));
});

test('RULE-VIS-01: these seven are needed, for the draft and not for saving', async (t) => {
  const { open, put } = await visionOf(t);
  const { data } = await open();
  const questions = data.steps.flatMap((step) => step.questions);
  assert.deepEqual(
    questions.filter(({ needed }) => needed).map(({ id }) => id),
    NEEDED,
  );
  const { status, body } = await put({ ...NOTHING, seen: null, as: 'update', volumes: [] });
  assert.deepEqual([status, body.can.draft, body.can.ask], [200, off(DRAFT), off('Answer Q01 first.')]);
});

test('RULE-VIS-01: "Registered users" with a normal figure answers Q13 too, also with 0, and no other row does', async (t) => {
  const { save } = await visionOf(t);
  const missingWith = async (...volumes) => (await save({ volumes })).data.progress.missing.includes('Q13');
  assert.equal(await missingWith(row('VOL-01', 'Registered users', { normal: 330 })), false);
  assert.equal(await missingWith(row('VOL-01', 'Registered users', { normal: 0 })), false);
  assert.equal(await missingWith(row('VOL-01', 'Registered users', { busiest: 330 })), true);
  assert.equal(await missingWith(row('VOL-02', 'Registered users', { normal: 330 })), true);
  assert.equal(await missingWith(), true);
});

test('RULE-VIS-02: "Does not apply" counts as an answer', async (t) => {
  const { save } = await visionOf(t);
  const { data } = await save({ answers: answersOf({ Q07: null, Q08: null, Q15: null }) });
  assert.equal(data.progress.answered, 3);
  const questions = data.steps.flatMap((step) => step.questions);
  assert.deepEqual(
    questions.filter(({ may_not_apply }) => may_not_apply).map(({ id }) => id),
    ['Q07', 'Q08', 'Q15'],
  );
  assert.deepEqual(
    questions.filter(({ does_not_apply }) => does_not_apply).map(({ id }) => id),
    ['Q07', 'Q08', 'Q15'],
  );
});

test('RULE-VIS-05: what the project says is only offered, also next to an answer, and never stored', async (t) => {
  const { open, save, stored } = await ofExamples(t);
  const second = { run: 'RUN-002' };
  const suggested = async () =>
    Object.fromEntries(
      (await open(second)).data.steps
        .flatMap(({ questions }) => questions)
        .filter((one) => one.suggested)
        .map((one) => [one.id, one.suggested]),
    );
  const wanted = {
    Q01: 'Attendance, leave and payroll for our own employees.',
    ...{ Q04: 'Human resources', Q05: 'India', Q06: 'DPDP, TOGAF' },
  };
  assert.deepEqual(await suggested(), wanted);
  const { data } = await save({ answers: answersOf({ Q02: 'By hand' }) }, second);
  assert.equal(data.progress.answered, 1);
  assert.deepEqual(stored(2).answers, { Q02: { text: 'By hand', does_not_apply: false } });
  await save({ answers: answersOf({ Q04: 'Something else' }) }, second);
  assert.deepEqual(await suggested(), wanted);
});

test('RULE-VIS-08: the growth is 15% until a person changes it', async (t) => {
  const { open, save } = await visionOf(t);
  assert.equal((await open()).data.growth, 15);
  const { data } = await save({ growth: 0, volumes: [row('VOL-01', 'Registered users', { normal: 330 })] });
  assert.deepEqual([data.growth, data.volumes[0].five_years], [0, [330, 330, 330, 330, 330]]);
});

test('RULE-VIS-03: an inactive run is read as before, with the notice and the reason of the run', async (t) => {
  const { put, open, started, send, cookies, get } = await visionOf(t);
  await put(STAFFDESK);
  const active = await open();
  await started('Attempt 2', 'RUN-001');
  const inactive = await open();
  const { notices } = (await get('/RUN-001')).body.data;
  assert.equal(notices.length, 1);
  assert.deepEqual(inactive.data, { ...active.data, notices });
  const why = 'RUN-001 is not the active run, so nothing can be saved.';
  assert.deepEqual(inactive.can, { save: off(why), take_over: off(why), ask: off(why), draft: off(why) });

  const body = { version: 1 };
  await send('POST', '/projects/SDC/runs/RUN-002/deactivate', { cookie: cookies[rajesh], body });
  const none = await open({ run: 'RUN-002' });
  assert.deepEqual(none.data.notices, (await get('/RUN-002')).body.data.notices);
  assert.deepEqual([none.data.notices[0].kind, none.can.save], ['warn', off(NONE_ACTIVE)]);
});

test('RULE-VIS-03: a run of an archived project is read, and says what its page says', async (t) => {
  const { put, open, archive, get } = await visionOf(t);
  await put(STAFFDESK);
  archive();
  const { data, can } = await open();
  assert.deepEqual(data.notices, (await get('/RUN-001')).body.data.notices);
  assert.match(data.notices[0].text, /archived/);
  assert.deepEqual([data.progress.answered, can.save], [14, off('The project is archived. Restore it first.')]);
});

test('BR-VIS-12: whoever only reads sees everything, is told who can write, and gets no notice', async (t) => {
  const { put, open } = await visionOf(t);
  await put(STAFFDESK);
  const [writes, reads] = [await open({ by: tom }), await open({ by: paul })];
  assert.deepEqual(reads.data, writes.data);
  const no = off(ONLY_READS);
  assert.deepEqual(reads.can, { save: no, take_over: no, ask: no, draft: no });
  const ok = { ok: true };
  assert.deepEqual(writes.can, {
    save: ok,
    take_over: off('This run has its own answers already.'),
    ask: ok,
    draft: ok,
  });
});
