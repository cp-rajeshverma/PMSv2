// The open questions of documents (BR-VIS-10, ADR-012), through the API: listing, changing, answering, and who may do it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { questionApi } from '../02_code/sia/server/service.mjs';
import { runsOf } from './place.mjs';
import { asAnswer, DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const EXAMPLES = resolve(import.meta.dirname, '../../../02_design/02_run/02_contracts/examples');
const example = (name) => JSON.parse(readFileSync(join(EXAMPLES, `${name}.json`), 'utf8'));
const WHERE = { section: '4', text: 'Do employees outside India use it?', answer: 'Not known yet.' };
const WHEN = {
  ...{ section: '5', text: 'By when should there be no more paper registers?' },
  answer: 'With the first version, in March.',
};
const WHO = { section: '9', text: 'Who approves the leave of a manager?', answer: 'The head of the department.' };
const NO_QUESTION = 'This question does not exist, or you cannot open it.';

/** RUN-001 with a vision that has these questions. */
async function withQuestions(t, questions = [WHERE]) {
  const place = await runsOf(t);
  await place.started('One');
  const stage = stageOf(place);
  stage.save('A', 'One', { questions });
  const changed = async (question, change) => {
    const { status, body } = await place.changeQuestion(question, change);
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const added = async (work) => {
    const before = place.entries().length;
    await work();
    return place.entries().slice(before);
  };
  return { ...place, ...stage, changed, added };
}
const codesOf = ({ body }) => body.data.map(({ question }) => question);

test('BR-VIS-10, RULE-VIS-24, RULE-VIS-25: the list has the open questions first, then the answered ones, as in the contract', async (t) => {
  const { listQuestions, save, changed, later } = await withQuestions(t, [WHERE]);
  const wanted = example('listQuestions');
  save('B', 'Goals', { questions: [WHEN] });
  save('C', 'Users', { questions: [WHO] });
  await changed('OQ-002', { owner: 'Anil Rao', blocks: 'Plan of the first version' });
  await changed('OQ-001', { owner: 'Anil Rao', blocks: 'Laws and rules' });
  later(20);
  await changed('OQ-001', { answer: 'No, only India.', state: 'answered' });
  const { body } = await listQuestions();
  const at = '2026-12-27T10:00:00Z';
  const times = { raised_at: at, changed_at: at, raised_by: 'Rajesh V' };
  assert.deepEqual(body, {
    ...wanted,
    data: wanted.data.map((one) => ({
      ...{ ...one, ...times, version: { 'OQ-001': 3, 'OQ-002': 2 }[one.question] ?? 1 },
      ...(one.question === 'OQ-001' && { changed_at: '2026-12-27T10:20:00Z' }),
    })),
  });
  // Who has no owner and says nothing about what it blocks is empty, and the page says it in words.
  assert.deepEqual([body.data[1].owner, body.data[1].blocks], ['', '']);
});

test('S07-2: a list has at most what was asked for, and says when there is more', async (t) => {
  const { listQuestions, send, cookies } = await withQuestions(t, [WHERE, WHEN, WHO]);
  const two = await listQuestions({ limit: 2 });
  assert.deepEqual([codesOf(two), two.body.more], [['OQ-001', 'OQ-002'], true]);
  const three = await listQuestions({ limit: 3 });
  assert.deepEqual([codesOf(three).length, three.body.more], [3, false]);
  for (const limit of ['0', '501', 'x', '-1'])
    assert.equal(
      (await send('GET', `/projects/SDC/runs/RUN-001/questions?limit=${limit}`, { cookie: cookies[rajesh] })).status,
      400,
    );
});

test('RULE-VIS-24: numbers are counted for each run, over all documents and chunks, and none is used twice', async (t) => {
  const { listQuestions, save, started, rows } = await withQuestions(t, [WHERE]);
  const brd = { document: 'SDC-BRD-PROJECT', definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2 }) };
  save('A', 'Brief', { ...brd, questions: [WHEN] });
  save('B', 'Goals', { questions: [WHO] });
  assert.deepEqual(codesOf(await listQuestions()), ['OQ-001', 'OQ-002', 'OQ-003']);
  assert.deepEqual(
    (await listQuestions()).body.data.map(({ document, chunk }) => [document, chunk]),
    [
      [DOCUMENT, 'A'],
      ['SDC-BRD-PROJECT', 'A'],
      [DOCUMENT, 'B'],
    ],
  );
  await started('Two', 'RUN-001');
  save('A', 'Other', { run: 'RUN-002', questions: [WHO] });
  assert.deepEqual(codesOf(await listQuestions({ run: 'RUN-002' })), ['OQ-001']);
  assert.equal(rows('open_question').length, 4);
});

test('S03-4: the same question of the same person is raised once, also with another text of the chunk, until somebody changes it', async (t) => {
  const { listQuestions, save, changed } = await withQuestions(t, [WHERE]);
  save('A', 'One, and more', { questions: [WHERE, WHO] }); // the answer to the first save was lost
  assert.deepEqual(codesOf(await listQuestions()), ['OQ-001', 'OQ-002']);
  // Another person, chunk, section or answer makes it another one.
  save('A', 'Two', { by: meera, questions: [WHERE] });
  save('B', 'Two', { questions: [WHERE] });
  save('A', 'Three', {
    questions: [
      { ...WHERE, section: '5' },
      { ...WHERE, answer: 'Two' },
    ],
  });
  assert.equal((await listQuestions()).body.data.length, 6);
  // Answered since: whoever keeps it open again means it.
  await changed('OQ-001', { version: 1, owner: '', blocks: '', answer: WHERE.answer, state: 'answered' });
  save('A', 'Four', { questions: [WHERE] });
  assert.equal((await listQuestions()).body.data.length, 7);
});

test('RULE-VIS-24: a change keeps number and text, and can say who answers, what is used for now and what it blocks', async (t) => {
  const { changed, changeQuestion, listQuestions, rows, refused } = await withQuestions(t);
  const [before] = (await listQuestions()).body.data;
  const change = { owner: '  Anil   Rao ', answer: ' Only India.\r\nFor now. ', blocks: 'Laws ' };
  const { data, can } = await changed('OQ-001', { ...change, by: tom });
  assert.deepEqual(data, {
    ...{ ...before, owner: 'Anil Rao', answer: 'Only India.\nFor now.', blocks: 'Laws', version: 2 },
  });
  assert.deepEqual(can, { update: { ok: true } });
  assert.deepEqual((await listQuestions()).body.data, [data]);
  // Text and number are not known to the route.
  assert.equal((await refused(() => changeQuestion('OQ-001', { text: 'Other' })))[0], 400);
  const [row] = rows('open_question');
  assert.deepEqual([row.text, row.number, row.changed_by, row.created_by], [WHERE.text, 1, tom, rajesh]);
});

test('BR-VIS-10: a question is answered with its final answer, stays in the list, and can be opened again', async (t) => {
  const { changed, changeQuestion, refused, listQuestions } = await withQuestions(t, [{ ...WHERE, answer: '' }]);
  const [status, code, message, fields] = await refused(() => changeQuestion('OQ-001', { state: 'answered' }));
  assert.deepEqual([status, code, message], [422, 'RULE-VIS-24', 'Write the final answer first.']);
  assert.deepEqual(fields, { answer: message });
  assert.equal((await refused(() => changeQuestion('OQ-001', { state: 'answered', answer: ' \n ' })))[0], 422);
  assert.equal((await changed('OQ-001', { state: 'answered', answer: 'No.' })).data.state, 'answered');
  assert.deepEqual(codesOf(await listQuestions()), ['OQ-001']);
  assert.equal((await refused(() => changeQuestion('OQ-001', { answer: '' })))[0], 422); // it is still answered
  assert.equal((await changed('OQ-001', { state: 'open', answer: '' })).data.state, 'open');
});

test('S03-2: what does not fit is named at its field, also when only cleaning shows it', async (t) => {
  const { changeQuestion, refused } = await withQuestions(t);
  const wrong = async (change) => {
    const [status, code, , fields] = await refused(() => changeQuestion('OQ-001', change));
    assert.deepEqual([status, code], [400, 'wrong_input']);
    return fields;
  };
  assert.deepEqual(await wrong({ owner: 'x'.repeat(81) }), { owner: 'Enter at most 80 characters.' });
  assert.deepEqual(await wrong({ blocks: 'x'.repeat(201) }), { blocks: 'Enter at most 200 characters.' });
  assert.deepEqual(await wrong({ answer: 'x'.repeat(1001) }), { answer: 'Enter at most 1000 characters.' });
  assert.deepEqual(await wrong({ owner: '...', blocks: 'a\nb' }), {
    owner: 'This has no letter and no number.',
    blocks: 'This has more than one line, or characters that nobody can see.',
  });
  // One letter of the font "Arabic presentation forms" becomes several when it is evened out.
  assert.deepEqual(await wrong({ answer: '\ufb2c'.repeat(1000) }), {
    answer: 'Write an answer of up to 1,000 characters.',
  });
  for (const change of [{ state: 'closed' }, { state: undefined }, { version: 0 }]) await wrong(change);
});

test('AD-9, RULE-VIS-04: of two people who change a question the second is told who was faster', async (t) => {
  const { changed, changeQuestion, refused } = await withQuestions(t);
  await changed('OQ-001', { owner: 'Anil Rao', by: meera });
  const late = () => changeQuestion('OQ-001', { version: 1, owner: 'Tom Berg', by: tom });
  assert.deepEqual((await refused(late)).slice(0, 3), [
    ...[409, 'changed', 'Meera Shah changed OQ-001 in the meantime, so nothing was saved.'],
  ]);
  const own = () => changeQuestion('OQ-001', { version: 1, owner: 'Other', by: meera });
  assert.match((await refused(own))[2], /^You changed OQ-001/);
});

test('S03-4: the same change again, after its answer was lost, gives the saved state and writes nothing', async (t) => {
  const { changed, changeQuestion, everything } = await withQuestions(t);
  const change = { owner: 'Anil Rao', answer: 'No.', blocks: '', state: 'answered', by: tom };
  const first = await changed('OQ-001', { version: 1, ...change });
  const before = everything();
  assert.deepEqual(await changed('OQ-001', { version: 1, ...change }), first);
  assert.deepEqual(everything(), before);
  assert.equal((await changeQuestion('OQ-001', { version: 1, ...change, by: rajesh })).status, 409);
  assert.equal((await changeQuestion('OQ-001', { version: 1, ...change, answer: 'Yes.' })).status, 409);
});

test('BR-VIS-13, RULE-ACT-22: raising, changing and answering have an entry without the answer, and RAM gets only the last one', async (t) => {
  const { raise, changed, added } = await withQuestions(t);
  const seen = ({
    action,
    text,
    role,
    run_number,
    area,
    item_code,
    changed: list,
    ram_type,
    ram_text,
    ram_item_code,
  }) => [
    ...[action, text, role, run_number, area, item_code, JSON.parse(list)],
    ...[ram_type, ram_text, ram_item_code],
  ];
  const [, raised] = await added(() => raise([WHEN], { by: tom }));
  assert.deepEqual(seen(raised), [
    ...['question_raise', 'raised OQ-002 in Vision chunk A', 'Team member', 1, 'stage_0', DOCUMENT, []],
    ...[null, null, null],
  ]);
  const [updated] = await added(() => changed('OQ-001', { owner: 'Anil Rao', answer: 'Secret', by: tom }));
  assert.deepEqual(seen(updated), [
    ...['question_update', 'changed OQ-001', 'Team member', 1, 'stage_0', DOCUMENT, [['Owner', '', 'Anil Rao']]],
    ...[null, null, null],
  ]);
  const [answered] = await added(() => changed('OQ-001', { answer: 'Secret two', blocks: 'Laws', state: 'answered' }));
  assert.deepEqual(seen(answered), [
    ...['question_answer', 'answered OQ-001', 'Project admin', 1, 'stage_0', DOCUMENT],
    [
      ['Blocks', '', 'Laws'],
      ['State', 'Open', 'Answered'],
    ],
    ...['status_change', 'OQ-001 of the vision was answered', DOCUMENT],
  ]);
  // Another word in a final answer, and opening it again, are changes.
  for (const change of [{ answer: 'Secret three' }, { state: 'open' }]) {
    const [entry] = await added(() => changed('OQ-001', change));
    assert.deepEqual([entry.action, entry.ram_type], ['question_update', null]);
  }
  for (const entry of [raised, updated, answered]) assert.doesNotMatch(JSON.stringify(entry), /secret|registers/i);
});

test('RULE-VIS-03, RULE-RUN-07: questions of an inactive run or an archived project are read, and nobody changes them', async (t) => {
  const { listQuestions, changeQuestion, refused, started, setProject } = await withQuestions(t);
  await started('Two', 'RUN-001');
  const isRefused = async (code, text) => {
    const answer = await refused(() => changeQuestion('OQ-001', { owner: 'Anil Rao' }));
    assert.deepEqual([answer[0], answer[1]], [422, code]);
    const { body } = await listQuestions();
    assert.deepEqual([codesOf({ body }), body.can.update.ok], [['OQ-001'], false]);
    assert.match(body.can.update.why, text);
  };
  await isRefused('RULE-RUN-07', /^RUN-001 is not the active run/);
  setProject('is_active = 0');
  await isRefused('RULE-PRJ-20', /archived/);
});

test('S05-3: nobody gets in without a session, and a person of another project finds nothing', async (t) => {
  const { listQuestions, changeQuestion, refused, send, create, approve, person, started } = await withQuestions(t);
  assert.deepEqual(Object.keys(questionApi({}).handlers), ['listQuestions', 'updateQuestion']);
  const body = { version: 1, owner: '', answer: '', blocks: '', state: 'open' };
  const path = '/projects/SDC/runs/RUN-001/questions';
  assert.equal((await send('GET', path)).status, 401);
  assert.equal((await send('PUT', `${path}/OQ-001`, { body })).status, 401);
  assert.equal((await listQuestions({ by: elena })).status, 404);
  assert.equal((await refused(() => changeQuestion('OQ-001', { by: elena })))[0], 404);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  // The question is there, but not in this project or run.
  for (const where of [{ code: 'OTHER' }, { run: 'RUN-009' }, { run: 'RUN-0001' }])
    assert.equal((await refused(() => changeQuestion('OQ-001', { by: meera, ...where })))[0], 404);
  for (const question of ['OQ-002', 'OQ-0001', 'OQ-1000'])
    assert.deepEqual((await refused(() => changeQuestion(question)))[2], NO_QUESTION, question);
  for (const question of ['OQ-1', 'x']) assert.equal((await refused(() => changeQuestion(question)))[0], 404);
  assert.equal((await listQuestions({ by: meera, code: 'OTHER', run: 'RUN-002' })).status, 404);
});

test('BR-VIS-12: exactly six roles change a question, and every other role in the project reads them', async (t) => {
  const { access, change, giveRole, projectId, listQuestions, changeQuestion, refused } = await withQuestions(t);
  const writers = ['sponsor', 'product_owner', 'business_analyst', 'team_member', 'project_admin'];
  for (const role of access.rolesInProject) {
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [paul]));
    giveRole(paul, role, projectId('SDC'));
    const { body } = await listQuestions({ by: paul });
    assert.equal(body.can.update.ok, writers.includes(role), role);
    const work = () => changeQuestion('OQ-001', { owner: `By ${role}`, by: paul });
    if (writers.includes(role)) assert.equal((await work()).status, 200, role);
    else assert.equal((await refused(work))[0], 403, role);
  }
  assert.equal((await changeQuestion('OQ-001', { owner: 'Meera', by: meera })).status, 200);
});

test('RULE-ACC-10: a role that was taken away while the request was on its way counts at once', async (t) => {
  const { runs, person, change, refused } = await withQuestions(t);
  const by = person(tom, 'Team member');
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [tom]));
  const given = { version: 1, owner: 'x', answer: '', blocks: '', state: 'open' };
  const work = asAnswer(() => runs.updateQuestion(by, 'SDC', 'RUN-001', 'OQ-001', given));
  assert.deepEqual((await refused(work)).slice(0, 2), [403, 'not_allowed']);
});

test('ADR-012: a stage raises questions with a text, and a wrong one takes back the whole save', async (t) => {
  const { raise, refused, rows, save } = await withQuestions(t, []);
  assert.deepEqual(rows('open_question'), []);
  for (const wrong of [{ text: '' }, { text: ' \u200b' }, { text: 'x'.repeat(501) }, { answer: 'x'.repeat(1001) }])
    assert.equal((await refused(asAnswer(() => raise([WHERE, { ...WHERE, ...wrong }]))))[0], 400);
  save('B', 'Goals', { questions: [{ ...WHERE, text: 'Who\n decides?', answer: ' One \n\nTwo ' }] });
  const [{ text, answer }] = rows('open_question');
  assert.deepEqual([text, answer], ['Who decides?', 'One\n\nTwo']);
});

test('RUN-04, BR-VIS-10: a document is read with its own questions, and one without any has none', async (t) => {
  const { readDocument, save, listQuestions, changed } = await withQuestions(t, [WHERE, WHEN]);
  const brd = { document: 'SDC-BRD-PROJECT', definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2 }) };
  save('A', 'Brief', brd);
  await changed('OQ-001', { state: 'answered' });
  const { data } = (await readDocument('RUN-001', DOCUMENT, { by: paul })).body;
  assert.equal(data, undefined); // Paul has no role here
  const read = async (document) => (await readDocument('RUN-001', document, { by: tom })).body.data.questions;
  assert.deepEqual(await read(DOCUMENT), (await listQuestions()).body.data);
  assert.deepEqual(
    (await read(DOCUMENT)).map(({ question }) => question),
    ['OQ-002', 'OQ-001'],
  );
  assert.equal(await read('SDC-BRD-PROJECT'), undefined);
});

test('S07-2: questions are found with an index, however many other runs have', async (t) => {
  const { database, rows } = await withQuestions(t);
  const store = await import('../02_code/sia/server/question-store.mjs');
  const asked = [];
  const note = (sql, values) => {
    asked.push([sql, values]);
    return { number: 0 };
  };
  const [{ run_id, document_id }] = rows('open_question');
  for (const [read, ...values] of [
    ...[
      [store.findQuestion, run_id, 1],
      [store.questionsOfRun, run_id, 5],
      [store.questionsOfDocument, document_id],
    ],
    ...[
      [store.highestNumber, run_id],
      [store.lastQuestionChange, run_id],
    ],
  ])
    read({ get: note, all: note }, ...values);
  assert.equal(asked.length, 5);
  for (const [sql, values] of asked) {
    const steps = database.all(`EXPLAIN QUERY PLAN ${sql}`, values).map(({ detail }) => detail);
    for (const step of steps) assert.doesNotMatch(step, /^SCAN/, steps.join('\n'));
  }
});
