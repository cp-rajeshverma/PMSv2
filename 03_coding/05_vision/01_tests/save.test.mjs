// Saving the answers and volumes of a run, through the API: revisions, repeats, conflicts, cleaning, and what is refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE, withFeatures } from '../../01_project/01_tests/place.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { libraryService } from '../../08_configuration/02_code/sia/server/service.mjs';
import { answersOf, example, formOf, NOTHING, row, STAFFDESK, visionOf } from './place.mjs';

const { rajesh, tom, meera } = PEOPLE;
const FIRST = { ...NOTHING, seen: null, as: 'update', volumes: [] };
const changedOf = (entry) => JSON.parse(entry.changed);
const answerOf = ({ data }, id) => data.steps.flatMap(({ questions }) => questions).find((one) => one.id === id);
const OLD = 'Load the page again.';

test('BR-VIS-03: the first save makes r0.1, whichever button was used', async (t) => {
  for (const as of ['update', 'revision']) {
    const { put, visionRows, stored } = await visionOf(t);
    const { body } = await put({ ...STAFFDESK, as });
    assert.deepEqual([body.data.revision, body.data.version], ['r0.1', 1]);
    assert.equal(visionRows('vision_input_revision').length, 1);
    const { answers, volumes, growth, later } = stored();
    assert.deepEqual(answers.Q07, { text: '', does_not_apply: true });
    assert.equal(answers.Q06, undefined); // not answered, so not stored
    assert.deepEqual([Object.keys(answers).length, volumes, growth, later], [13, STAFFDESK.volumes, 15, []]);
  }
});

test('BR-VIS-03: "Save" writes into the current revision, "Save as revision" keeps it and starts the next one', async (t) => {
  const { save, later, visionRows, now } = await visionOf(t);
  await save({ answers: answersOf({ Q01: 'One' }) });
  later(1);
  const second = await save({ answers: answersOf({ Q01: 'Two' }) }, { by: rajesh });
  assert.deepEqual([second.data.revision, second.data.version, second.data.saved.by], ['r0.1', 2, 'Rajesh V']);
  later(1);
  const third = await save({ answers: answersOf({ Q01: 'Three' }), as: 'revision' });
  assert.deepEqual([third.data.revision, third.data.version], ['r0.2', 3]);
  await save({ answers: answersOf({ Q01: 'Four' }) });
  const texts = visionRows('vision_input_revision').map(({ number, content, created_by, changed_by }) => [
    ...[number, JSON.parse(content).answers.Q01.text, created_by, changed_by],
  ]);
  assert.deepEqual(texts, [
    [1, 'Two', tom, rajesh],
    [2, 'Four', tom, tom],
  ]);
  const [input] = visionRows('vision_input');
  const at = now().toISOString().replace('.000', '');
  assert.deepEqual(
    [input.org_id, input.run_number, input.revision, input.version, input.created_by, input.changed_at],
    [2, 1, 2, 4, tom, at],
  );
  assert.deepEqual(new Set(visionRows('vision_input_revision').map(({ org_id }) => org_id)), new Set([2]));
});

test('BR-VIS-13: each save has one entry with person, role, run and time, and names what changed without its text', async (t) => {
  const { put, save, visionEntries, projectId } = await visionOf(t);
  await put(STAFFDESK);
  const kept = STAFFDESK.answers.filter(({ id }) => id !== 'Q20');
  await save({
    as: 'revision',
    answers: [...kept.filter(({ id }) => id !== 'Q01'), ...answersOf({ Q01: 'Secret answer', Q15: null })],
    growth: 20,
    volumes: [
      { ...STAFFDESK.volumes[1], when: 'Secret time' },
      ...[STAFFDESK.volumes[0], ...STAFFDESK.volumes.slice(3)], // the order says nothing, and VOL-03 is gone
      row(null, 'Secret row'),
    ],
  });
  await save();
  const [first, second, third] = visionEntries();
  const { action, area, user_name, role, created_by, project_id, project_code, run_number, text, ram_type } = second;
  assert.deepEqual(
    { action, area, user_name, role, created_by, project_id, project_code, run_number, text, ram_type },
    {
      ...{ action: 'vision_save_revision', area: 'stage_0', user_name: 'Tom Berg', role: 'Team member' },
      ...{ created_by: tom, project_id: projectId('SDC'), project_code: 'SDC', run_number: 1 },
      ...{ text: 'saved the answers of the vision in r0.2', ram_type: null },
    },
  );
  assert.deepEqual(changedOf(second), [
    ['Revision', 'r0.1', 'r0.2'],
    ['Questions', '', 'Q01, Q15, Q20'],
    ['Volumes', '', 'VOL-02, VOL-03, VOL-08, growth'],
  ]);
  assert.deepEqual([first.action, third.action], ['vision_save', 'vision_save']);
  assert.deepEqual(changedOf(first)[0], ['Revision', '', 'r0.1']);
  assert.deepEqual(changedOf(third), []); // a save that changes nothing is written all the same
});

test('BR-VIS-03: the same save again gives the saved state and writes nothing, also with a new row', async (t) => {
  const { open, put, everything } = await visionOf(t);
  const forms = [
    { ...STAFFDESK, volumes: [...STAFFDESK.volumes, row(null, 'Invoices', { normal: 5 })] },
    (page) => formOf(page, { answers: answersOf({ Q01: ' Two  \r\n' }), volumes: [row(null, '  A   row ')] }),
    (page) => formOf(page, { as: 'revision', answers: answersOf({ Q01: 'Three' }) }),
  ];
  for (const form of forms) {
    const body = typeof form === 'function' ? form(await open()) : form;
    const first = await put(body);
    const before = everything();
    const second = await put(body);
    assert.deepEqual([second.status, second.body], [200, first.body]);
    assert.deepEqual(everything(), before);
  }
});

test('RULE-VIS-04: what only looks like a repeat is a conflict', async (t) => {
  const { open, put, addLater, refused } = await visionOf(t);
  await put(STAFFDESK);
  const page = await open();
  const body = formOf(page, { answers: answersOf({ Q01: 'Two' }) });
  await put(body);
  const isConflict = async (form, given) => assert.equal((await refused(() => put(form, given)))[0], 409);
  await isConflict(body, { by: rajesh }); // another person
  await isConflict({ ...body, as: 'revision' }); // the other button
  await isConflict({ ...body, answers: answersOf({ Q01: 'Three' }) }); // another text
  await isConflict({ ...body, growth: 16 });
  await isConflict({ ...body, volumes: body.volumes.toReversed() });
  await isConflict({ ...body, volumes: body.volumes.slice(1) });
  await isConflict({ ...body, volumes: [{ ...body.volumes[0], when: 'Mondays' }, ...body.volumes.slice(1)] });
  await isConflict({ ...body, later: [{ id: 'LA-01', answer: 'x' }] });
  await isConflict({ ...body, seen: null });
  const { body: now } = await addLater(2, [{ section: '5', question: 'Who?', answer: 'We' }]);
  await isConflict(body); // it was not the last change
  const again = formOf(now, { as: 'revision' });
  await put(again);
  await isConflict({ ...again, as: 'update' });
  await isConflict({ ...again, later: [] });
});

test('RULE-VIS-04: a save on an outdated state is not carried out, and says who saved and when', async (t) => {
  const { open, put, save, refused, later, now, ask } = await visionOf(t);
  await save({ answers: answersOf({ Q01: 'One' }) });
  const page = await open();
  later(5);
  await save({ answers: answersOf({ Q01: 'Of Meera' }) }, { by: meera });
  const changed = { at: now().toISOString().replace('.000', ''), by: 'Meera Shah' };
  later(5);
  const mine = formOf(page, { answers: answersOf({ Q01: 'Mine' }) });
  const [status, code, message] = await refused(() => put(mine));
  const wanted = example('error-409');
  assert.deepEqual([status, code, message], [409, wanted.code, wanted.message]);
  const { body } = await ask('PUT', '/answers', { body: mine });
  assert.deepEqual(body.changed, changed);
  assert.equal(answerOf(await open(), 'Q01').answer, 'Of Meera');
  // Whoever changed it in another window is told so.
  const [, , own] = await refused(() => put(mine, { by: meera }));
  assert.equal(own, 'You saved the answers in the meantime, so nothing was saved.');
  // With the state of now the same text is saved.
  await put({ ...mine, seen: formOf(await open()).seen });
  assert.equal(answerOf(await open(), 'Q01').answer, 'Mine');
});

test('RULE-VIS-04: of two first saves at once the second is told, and a wrong revision with the right version too', async (t) => {
  const { put, refused, open } = await visionOf(t);
  const [first, second] = await Promise.all([
    put({ ...FIRST, answers: answersOf({ Q01: 'Of Tom' }) }),
    put({ ...FIRST, answers: answersOf({ Q01: 'Of Rajesh' }) }, { by: rajesh }),
  ]);
  assert.deepEqual([first.status, second.status, second.body.code], [200, 409, 'changed']);
  assert.equal(answerOf(await open(), 'Q01').answer, 'Of Tom');
  for (const seen of [
    { revision: 'r0.2', version: 1 },
    { revision: 'r0.1', version: 2 },
  ])
    assert.equal((await refused(() => put({ ...FIRST, seen })))[0], 409);
});

test('RULE-VIS-04: a page that saw answers which are not there is told, and nothing is made', async (t) => {
  const { put, refused } = await visionOf(t);
  const seen = { revision: 'r0.1', version: 1 };
  assert.deepEqual((await refused(() => put({ ...FIRST, seen }))).slice(0, 2), [409, 'changed']);
});

test('RULE-VIS-03: nothing is saved into a run that is not active, or of an archived project', async (t) => {
  const { put, started, refused, archive, send, cookies } = await visionOf(t);
  const body = { ...FIRST, answers: answersOf({ Q01: 'Late' }) };
  await started('Attempt 2', 'RUN-001');
  await started('Attempt 3', 'RUN-002');
  const wanted = example('error-422');
  const told = (run) => [422, wanted.code, wanted.message.replace('RUN-003', run)];
  assert.deepEqual((await refused(() => put(body, { run: 'RUN-001' }))).slice(0, 3), told('RUN-001'));
  assert.equal((await refused(() => put(body, { run: 'RUN-009' })))[0], 404);
  await send('POST', '/projects/SDC/runs/RUN-003/deactivate', { cookie: cookies[rajesh], body: { version: 1 } });
  assert.deepEqual((await refused(() => put(body, { run: 'RUN-003' }))).slice(0, 2), [422, 'RULE-RUN-07']);
  archive();
  assert.deepEqual((await refused(() => put(body, { run: 'RUN-003' }))).slice(0, 2), [422, 'RULE-PRJ-20']);
});

test('RULE-VIS-03: a save that was done is not repeated after the run was deactivated', async (t) => {
  const { put, started, refused } = await visionOf(t);
  await put(STAFFDESK);
  await started('Attempt 2', 'RUN-001');
  assert.equal((await refused(() => put(STAFFDESK)))[1], 'RULE-RUN-07');
});

test('RULE-VIS-02: "Does not apply" is refused for every other question, and together with a text', async (t) => {
  const { put, refused, open } = await visionOf(t);
  const { data } = await open();
  const others = data.steps.flatMap(({ questions }) => questions).filter(({ may_not_apply }) => !may_not_apply);
  assert.equal(others.length, 17);
  for (const { id } of others) {
    const message = `"Does not apply" is not possible for ${id}.`;
    const answers = answersOf({ Q07: null, [id]: null });
    const index = answers.findIndex((one) => one.id === id);
    assert.deepEqual(await refused(() => put({ ...FIRST, answers })), [
      ...[422, 'RULE-VIS-02', message],
      { [`answers.${index}.does_not_apply`]: message },
    ]);
  }
  const both = [{ id: 'Q07', text: 'Consulting', does_not_apply: true }];
  assert.deepEqual((await refused(() => put({ ...FIRST, answers: both }))).slice(0, 2), [422, 'RULE-VIS-02']);
  // Only spaces are no text.
  assert.equal((await put({ ...FIRST, answers: [{ ...both[0], text: ' \n ' }] })).status, 200);
});

test('RULE-VIS-10: a new row gets the next number, and the number of a removed one is not used again', async (t) => {
  const { save, open } = await visionOf(t);
  const idsOf = ({ data }) => data.volumes.map(({ id }) => id);
  const { data } = await open();
  const rows = formOf({ data }).volumes;
  const first = await save({ volumes: [row(null, 'Invoices'), ...rows, row(null, 'Orders')] });
  assert.deepEqual(idsOf(first), ['VOL-08', ...rows.map(({ id }) => id), 'VOL-09']); // in the order that was sent
  assert.deepEqual(idsOf(await save({ volumes: [] })), []);
  assert.deepEqual(idsOf(await save({ volumes: [row(null, 'Payments')], as: 'revision' })), ['VOL-10']);
  // Every prepared row can be removed before the first save, and its number is used up too.
  const other = await visionOf(t);
  assert.deepEqual(idsOf(await other.save({ volumes: [row(null, 'Payments')] })), ['VOL-08']);
});

test('RULE-VIS-10: a row that this run never had is refused, and one whose id was used comes back with it', async (t) => {
  const { put, save, open, refused } = await visionOf(t);
  for (const id of ['VOL-08', 'VOL-00', 'VOL-001', 'VOL-999'])
    assert.deepEqual((await refused(() => put({ ...FIRST, volumes: [row(id, 'x')] }))).slice(0, 3), [
      ...[422, 'RULE-VIS-10', `The row ${id} does not exist. ${OLD}`],
    ]);
  await save({ volumes: [row(null, 'Invoices')] });
  await save({ volumes: [] });
  // Somebody kept the own text after a conflict, and it still has the row.
  const { data } = await save({ volumes: [row('VOL-08', 'Invoices')] });
  assert.deepEqual(
    data.volumes.map(({ id }) => id),
    ['VOL-08'],
  );
  const page = await open();
  assert.equal((await refused(() => put(formOf(page, { volumes: [row('VOL-09', 'x')] }))))[0], 422);
});

test('RULE-VIS-10: 30 rows are saved, and 31 are not', async (t) => {
  const { save, open, put, refused } = await visionOf(t);
  const rows = (count) => Array.from({ length: count }, (_, index) => row(null, `Row ${index}`));
  const { data } = await save({ volumes: rows(30) });
  assert.deepEqual([data.volumes.length, data.volumes.at(-1).id], [30, 'VOL-37']);
  const page = await open();
  const [status, code] = await refused(() => put(formOf(page, { volumes: rows(31) })));
  assert.deepEqual([status, code], [400, 'wrong_input']);
});

test('RULE-VIS-10: after number 999 no row is added any more, because its id would not fit', async (t) => {
  const { save, open, put, change, refused } = await visionOf(t);
  await save();
  change((transaction) => transaction.run('UPDATE vision_input SET last_volume = 998'));
  const { data } = await save({ volumes: [row(null, 'Last')] });
  assert.equal(data.volumes[0].id, 'VOL-999');
  const page = await open();
  const form = formOf(page, { volumes: [row(null, 'One more')] });
  assert.deepEqual((await refused(() => put(form))).slice(0, 2), [422, 'RULE-VIS-10']);
});

test('RULE-VIS-07: figures are saved exactly as typed, and an empty field is never 0', async (t) => {
  const { save, stored, open, put, refused } = await visionOf(t);
  const rows = [
    row('VOL-01', 'Registered users', { normal: 0, busiest: null }),
    row('VOL-02', 'Users at the same time', { normal: null, busiest: 0 }),
    row('VOL-03', 'Customers', { normal: 1_000_000_000_000, busiest: 1_000_000_000_000 }),
    row('VOL-04', 'Services', { normal: 200, busiest: 60 }), // the page says that this is odd, and it can be saved
  ];
  const { data } = await save({ volumes: rows });
  assert.deepEqual(formOf({ data }).volumes, rows);
  assert.deepEqual(stored().volumes, rows);
  assert.deepEqual(data.volumes[1].five_years, null);
  const page = await open();
  for (const [name, value] of [
    ['normal', 1_000_000_000_001],
    ['normal', -1],
    ['busiest', 1.5],
    ['busiest', '60'],
  ]) {
    const volumes = [row('VOL-01', 'Registered users', { [name]: value })];
    const [status, code, , fields] = await refused(() => put(formOf(page, { volumes })));
    assert.deepEqual([status, code, Object.keys(fields)], [400, 'wrong_input', [`volumes.0.${name}`]]);
  }
});

test('RULE-VIS-08: a growth from 0 to 500 is saved, and no other', async (t) => {
  const { save, open, put, refused } = await visionOf(t);
  for (const growth of [0, 500]) assert.equal((await save({ growth })).data.growth, growth);
  const page = await open();
  for (const growth of [-1, 501, 2.5, '15', null])
    assert.equal((await refused(() => put(formOf(page, { growth }))))[0], 400, String(growth));
});

test('BR-VIS-03: texts are cleaned before they are saved, as everywhere', async (t) => {
  const { save, stored } = await visionOf(t);
  await save({
    answers: answersOf({
      Q01: '  One\u00ad\u200b \t\r\n\r\n  Two\u2028Three 👨‍👩‍👧 \n ',
      Q02: ' \n ',
      Q03: 'Cafe\u0301',
    }),
    volumes: [row('VOL-01', '  Registered   users ', { who: ' ', when: '\u00a0Mondays' })],
  });
  const { answers, volumes } = stored();
  assert.deepEqual(answers, {
    Q01: { text: 'One\n\n  Two\nThree 👨‍👩‍👧', does_not_apply: false },
    Q03: { text: 'Caf\u00e9', does_not_apply: false },
  });
  assert.deepEqual(volumes, [row('VOL-01', 'Registered users', { when: 'Mondays' })]);
});

test('S03-2: an answer of 4,000 characters and a line of 200 are saved, and longer ones are refused at their field', async (t) => {
  const { save, open, put, refused } = await visionOf(t);
  const answers = answersOf({ Q01: '😀'.repeat(4000) });
  await save({ answers, volumes: [row('VOL-01', 'x'.repeat(200))] });
  const page = await open();
  assert.equal(answerOf(page, 'Q01').answer, answers[0].text);
  const TOO_LONG = 'This has more than 4,000 characters.';
  // This letter becomes two when it is cleaned, after the contract has counted it as one.
  const grows = '\u0958';
  for (const [change, status, wanted] of [
    [{ answers: answersOf({ Q01: 'x'.repeat(4001) }) }, 400, { 'answers.0.text': 'Enter at most 4000 characters.' }],
    [{ answers: answersOf({ Q02: 'a', Q01: grows.repeat(4000) }) }, 400, { 'answers.1.text': TOO_LONG }],
    [{ volumes: [row('VOL-01', 'x'.repeat(201))] }, 400, { 'volumes.0.what': 'Enter at most 200 characters.' }],
    [
      { volumes: [row('VOL-01', 'a', { who: grows.repeat(200) })] },
      400,
      { 'volumes.0.who': 'This has more than 200 characters.' },
    ],
    [
      { volumes: [row('VOL-01', 'a\nb', { when: '...' })] },
      400,
      {
        'volumes.0.what': 'This has more than one line, or characters that nobody can see.',
        'volumes.0.when': 'This has no letter and no number.',
      },
    ],
  ]) {
    const [given, code, , fields] = await refused(() => put(formOf(page, change)));
    assert.deepEqual([given, code, fields], [status, 'wrong_input', wanted]);
  }
});

test('RULE-VIS-04: an id that is not known or there twice is refused, and nothing is guessed', async (t) => {
  const { save, addLater, open, put, refused } = await visionOf(t);
  await save({ answers: answersOf({ Q01: 'One' }) });
  await addLater(1, [{ section: '5', question: 'Who?', answer: 'We' }]);
  const page = await open();
  const twice = (id) => `${id} was sent twice. ${OLD}`;
  const later = { id: 'LA-01', answer: 'We' };
  for (const [change, code, message] of [
    [{ answers: answersOf({ Q21: 'x' }) }, 'unknown_question', `The question Q21 does not exist any more. ${OLD}`],
    [{ answers: [...answersOf({ Q01: 'a' }), ...answersOf({ Q01: 'b' })] }, 'sent_twice', twice('Q01')],
    [{ volumes: [row('VOL-01', 'a'), row('VOL-01', 'b')] }, 'sent_twice', twice('VOL-01')],
    [{ later: [later, later] }, 'sent_twice', twice('LA-01')],
    [
      { later: [{ id: 'LA-02', answer: 'x' }] },
      'unknown_answer',
      `The later answer LA-02 does not exist any more. ${OLD}`,
    ],
  ])
    assert.deepEqual((await refused(() => put(formOf(page, change)))).slice(0, 3), [422, code, message]);
});

test('RULE-VIS-12: a later answer can be corrected and removed with the others, and its question never changes', async (t) => {
  const { save, addLater, open, put, refused, visionEntries, stored } = await visionOf(t);
  await save({ answers: answersOf({ Q01: 'One' }) });
  const three = ['One?', 'Two?', 'Three?'].map((question) => ({ section: '5', question, answer: 'Old' }));
  await addLater(1, three);
  const page = await open();
  await put(
    formOf(page, {
      later: [
        { id: 'LA-03', answer: ' New \u00ad' },
        { id: 'LA-01', answer: 'Old' },
      ],
    }),
  );
  assert.deepEqual(stored().later, [
    { id: 'LA-01', section: '5', question: 'One?', answer: 'Old' },
    { id: 'LA-03', section: '5', question: 'Three?', answer: 'New' },
  ]);
  assert.deepEqual(changedOf(visionEntries().at(-1)), [['Questions', '', 'LA-02, LA-03']]);
  const now = await open();
  const [status, , , fields] = await refused(() => put(formOf(now, { later: [{ id: 'LA-01', answer: ' ' }] })));
  assert.deepEqual([status, fields], [400, { 'later.0.answer': 'Write an answer of up to 2,000 characters.' }]);
  const sent = { ...formOf(now).later[0], question: 'Another?' };
  assert.equal((await refused(() => put(formOf(now, { later: [sent] }))))[0], 400);
  // A removed one does not come back, and its number is not used again.
  const gone = formOf(now, { later: [{ id: 'LA-02', answer: 'x' }] });
  assert.equal((await refused(() => put(gone)))[1], 'unknown_answer');
  const { body } = await addLater(now.data.version, [three[0]]);
  assert.equal(body.data.later.at(-1).id, 'LA-04');
});

/** Imports a later version of the library, as the command does it. */
function importNext({ database, now, access }, edit) {
  const library = structuredClone(deliveredLibrary);
  library.version += 1;
  edit(library.question_sets[0].steps);
  const activity = activityService({ now });
  const service = libraryService({ database, now, activity, access: withFeatures(access), library });
  service.importLibrary({ reason: 'Decided' });
  return (more) => {
    library.version += 1;
    more(library.question_sets[0].steps);
    service.importLibrary({ reason: 'Decided' });
  };
}

test('BR-VIS-03: the answer to a question that left the library stays, is not shown, and comes back with the question', async (t) => {
  const place = await visionOf(t);
  const { save, open, put, stored, everything, refused } = place;
  await save({ answers: answersOf({ Q01: 'One', Q03: 'Three' }) });
  let question;
  const next = importNext(place, ([idea]) => {
    question = idea.questions.pop();
  });
  const page = await open();
  assert.deepEqual(
    [answerOf(page, 'Q03'), page.data.progress.questions, page.data.progress.answered],
    [undefined, 19, 1],
  );
  const form = formOf(page, { answers: answersOf({ Q01: 'New', Q02: 'Two' }) });
  const first = await put(form);
  assert.deepEqual(stored().answers.Q03, { text: 'Three', does_not_apply: false });
  const before = everything();
  assert.deepEqual((await put(form)).body, first.body); // still a repeat
  assert.deepEqual(everything(), before);
  const forbidden = formOf(await open(), { answers: answersOf({ Q03: 'x' }) });
  assert.equal((await refused(() => put(forbidden)))[1], 'unknown_question');
  next(([idea]) => idea.questions.push(question));
  assert.equal(answerOf(await open(), 'Q03').answer, 'Three');
});

test('RULE-VIS-02: when the library takes "Does not apply" away, the question is open again and the rest can be saved', async (t) => {
  const place = await visionOf(t);
  const { save, prompt } = place;
  await save({ answers: answersOf({ Q01: 'One', Q07: null }) });
  importNext(place, ([, business]) => {
    delete business.questions.find(({ id }) => id === 'Q07').may_not_apply;
  });
  assert.match((await prompt()).body.data.text, /Q07 .*\nNot answered\n/);
  const { data } = await save();
  assert.deepEqual([answerOf({ data }, 'Q07').does_not_apply, data.progress.answered], [false, 1]);
});

test('S03-2: the largest answers that are possible fit into one request, and a larger request changes nothing', async (t) => {
  const { save, addLater, open, put, refused, ask } = await visionOf(t);
  const letter = '\u0939'; // three bytes
  const texts = Object.fromEntries(
    Array.from({ length: 20 }, (_, index) => [`Q${String(index + 1).padStart(2, '0')}`, letter.repeat(4000)]),
  );
  const line = letter.repeat(200);
  const figures = { normal: 1_000_000_000_000, busiest: 1_000_000_000_000 };
  const volumes = Array.from({ length: 30 }, () => row(null, line, { who: line, when: line, ...figures }));
  await save({ answers: answersOf(texts), volumes });
  const one = { section: '16', question: letter.repeat(500), answer: letter.repeat(2000) };
  for (let version = 1; version <= 10; version += 1)
    assert.equal((await addLater(version, [one, one, one, one])).status, 201);
  const form = formOf(await open());
  assert.equal(form.later.length, 40);
  assert.ok(Buffer.byteLength(JSON.stringify(form)) > 500_000);
  assert.equal((await put(form)).status, 200);
  const page = await open();
  // One byte below the limit of a request it is read, and one above it is not.
  const LIMIT = 1024 * 1024;
  const sized = (bytes) => {
    const empty = Buffer.byteLength(JSON.stringify({ ...form, more: '' }));
    return { ...form, more: 'x'.repeat(bytes - empty) };
  };
  const [below, , , fields] = await refused(() => ask('PUT', '/answers', { body: sized(LIMIT) }));
  assert.deepEqual([below, Object.keys(fields)], [400, ['more']]);
  const [above, code, message] = await refused(() => ask('PUT', '/answers', { body: sized(LIMIT + 1) }));
  assert.deepEqual([above, code, message], [400, 'wrong_input', 'The content of this request cannot be read.']);
  assert.deepEqual(await open(), page);
});
