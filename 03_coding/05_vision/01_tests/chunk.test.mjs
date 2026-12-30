// Reading and saving one chunk of the draft through the API (BR-VIS-06, BR-VIS-07).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { CHUNKS, draftsOf, GOAL_ROWS, goalsText, TEXTS } from './drafting.mjs';
import { formOf, STAFFDESK } from './place.mjs';

const { meera, rajesh, tom } = PEOPLE;
const OK = { prompt: { ok: true }, save: { ok: true } };
const ASKED = { section: '5', question: 'By when should there be no more paper registers?', answer: 'In March.' };
const NAMES = {
  A: ['§1–§4', 'Document control, Introduction, Vision statement, Business domain and context'],
  B: ['§5–§7', 'Objectives, Products and services, Market'],
  C: ['§8–§9', 'Users, Key features'],
  D: ['§10', 'Volumes and growth'],
};

test('BR-VIS-06: before the first text every chunk is empty, and the first save makes the document with all five', async (t) => {
  const { readChunk, draft, open, readDocument, everything } = await draftsOf(t);
  const empty = {
    ...{ run: 'RUN-001', document: 'SDC-VISION-001', chunk: 'B', title: NAMES.B[0], name: NAMES.B[1] },
    ...{ status: 'not_started', reason: '', text: null, seen: null, made_from: null },
    // Whichever button was used, a new document starts with r0.1.
    ...{ saves: { update: 'r0.1', revision: 'r0.1', locked: false }, notices: [] },
    ...{ before: { chunk: 'A', status: 'not_started' }, next: 'C' },
  };
  const before = everything();
  assert.deepEqual((await readChunk('B')).body, { data: empty, can: OK });
  assert.deepEqual(everything(), before);
  const page = await open();
  assert.deepEqual([page.data.document.revision, page.can.draft], [null, { ok: true }]);
  const saved = await draft('B', { as: 'revision' });
  assert.deepEqual(
    [saved.data.seen, saved.data.saves],
    [
      { revision: 'r0.1', version: 2 },
      { update: 'r0.1', revision: 'r0.2', locked: false },
    ],
  );
  const { data } = await open();
  assert.deepEqual([data.document.code, data.document.revision], ['SDC-VISION-001', 'r0.1']);
  assert.deepEqual(
    data.document.chunks.map(({ code, status }) => [code, status]),
    [
      ...[
        ['A', 'not_started'],
        ['B', 'draft'],
        ['C', 'not_started'],
        ['D', 'not_started'],
        ['E', 'not_started'],
      ],
    ],
  );
  const { chunks, title } = (await readDocument('RUN-001', 'SDC-VISION-001')).body.data;
  assert.deepEqual([title, chunks.map(({ text }) => text)], ['Vision', [null, TEXTS.B, null, null, null]]);
});

test('BR-VIS-06: five answers give a document with all 16 sections, each once and in order', async (t) => {
  const { readDocument, statuses } = await draftsOf(t, { drafted: CHUNKS });
  const { data } = (await readDocument('RUN-001', 'SDC-VISION-001')).body;
  const whole = data.chunks.map(({ text }) => text).join('\n');
  const numbers = [...whole.matchAll(/^## (\d+)\. /gm)].map(([, number]) => Number(number));
  assert.deepEqual(
    numbers,
    Array.from({ length: 16 }, (_, index) => index + 1),
  );
  assert.deepEqual(
    await statuses(),
    CHUNKS.map(() => 'draft'),
  );
});

test('RULE-VIS-20: a chunk keeps what it was built with, also when its text is corrected by hand later', async (t) => {
  const { draft, readChunk, prompt, save, visionRows, saveProject, runs } = await draftsOf(t);
  const { at, ...made_from } = (await prompt({}, 'B')).body.data.made_from;
  const saved = await draft('B', { made_from: { ...made_from, at } });
  assert.deepEqual(saved, (await readChunk('B')).body);
  // The time of the prompt is only for counting an answer (06_usage), so it is not kept.
  assert.deepEqual([saved.data.made_from, saved.data.text, saved.data.status], [made_from, TEXTS.B, 'draft']);
  assert.deepEqual(saved.data.made_from.configuration, runs.configurationMarks('SDC'));
  const [row] = visionRows('vision_draft');
  assert.deepEqual(
    [row.chunk, row.input_version, JSON.parse(row.input_marks), row.template_revision, row.created_by],
    [...['B', 1, made_from.inputs, 1, tom]],
  );
  // Answers and configuration change, and a person corrects a word without a new prompt.
  await save({
    growth: 20,
    answers: STAFFDESK.answers.map((one) => (one.id === 'Q09' ? { ...one, text: 'New' } : one)),
  });
  saveProject({ customer: 'AISMITH', description: 'New words' });
  const corrected = await draft('B', { text: TEXTS.B.replace('Must', 'Could'), made_from }, { by: rajesh });
  assert.deepEqual(corrected.data.made_from, made_from);
  assert.deepEqual([corrected.data.status, corrected.data.reason], ['draft', '']);
  // It goes on saying what changed since.
  const text = 'The answers to Q09 changed since the prompt of this text was made.';
  assert.deepEqual(corrected.data.notices, [{ kind: 'warn', text }]);
  assert.equal(visionRows('vision_draft').length, 1);
  assert.equal(visionRows('vision_draft')[0].changed_by, rajesh);
  // With a new prompt it is built with what is saved now.
  const again = await draft('B');
  assert.deepEqual([again.data.notices, again.data.made_from.answers], [[], 2]);
  assert.notDeepEqual(again.data.made_from.configuration, made_from.configuration);
});

test('BR-VIS-06: a page knows the chunk before while it is not validated, and the next one', async (t) => {
  const { readChunk, setStatus } = await draftsOf(t, { drafted: ['A', 'B'] });
  const around = async (chunk) => {
    const { before, next, title, name } = (await readChunk(chunk)).body.data;
    if (NAMES[chunk]) assert.deepEqual([title, name], NAMES[chunk]);
    return [before && `${before.chunk} ${before.status}`, next];
  };
  assert.deepEqual(
    [await around('A'), await around('C'), await around('E')],
    [
      [null, 'B'],
      ['B draft', 'D'],
      ['D not_started', null],
    ],
  );
  setStatus('B', 'validated');
  assert.deepEqual(await around('C'), [null, 'D']);
});

test('GEN-06: "Save as revision" starts the next one, and a validated text is never changed', async (t) => {
  const { draft, readChunk, setStatus, chunkForm, putChunk, database } = await draftsOf(t, { drafted: ['A', 'B'] });
  assert.equal((await draft('B', { as: 'revision' })).data.seen.revision, 'r0.2');
  setStatus('B', 'validated');
  const locked = async () => (await readChunk('B')).body.data.saves;
  assert.deepEqual(await locked(), { update: 'r0.3', revision: 'r0.3', locked: true });
  // It stays locked when it needs regeneration.
  setStatus('B', 'needs_regeneration', { reason: 'x' });
  assert.deepEqual(await locked(), { update: 'r0.3', revision: 'r0.3', locked: true });
  const text = TEXTS.B.replace('Must', 'Should');
  const { body } = await putChunk('B', await chunkForm('B', { text }));
  assert.deepEqual(
    [body.data.seen.revision, body.data.saves],
    ['r0.3', { update: 'r0.3', revision: 'r0.4', locked: false }],
  );
  const texts = database.all('SELECT text, is_locked FROM chunk_text WHERE chunk_id = 2 ORDER BY revision');
  assert.deepEqual(
    texts.map((one) => [one.text === TEXTS.B, one.is_locked]),
    [
      [true, 0],
      [true, 1],
      [false, 0],
    ],
  );
});

test('BR-VIS-07, RULE-VIS-19: each kind of blocking problem is refused by the save too, also when the page is bypassed', async (t) => {
  const { chunkForm, putChunk, refused } = await draftsOf(t, { drafted: ['B', 'C'] });
  const refusedWith = async (chunk, text) => {
    const form = await chunkForm(chunk, { text });
    const [status, code, message] = await refused(() => putChunk(chunk, form));
    assert.deepEqual([status, code], [422, 'RULE-VIS-19'], message);
    return message;
  };
  for (const [chunk, text, wanted] of [
    ['B', 'Goals', /The text has a problem|Sections 5, 6 and 7 are missing/],
    ['B', '  \n ', /Sections 5, 6 and 7 are missing/],
    ['B', TEXTS.C, /missing/],
    ['B', TEXTS.B.split('## 7.')[0], /Section 7 is missing/],
    ['B', `${TEXTS.B}\n${TEXTS.B}`, /there twice/],
    ['B', TEXTS.B.replace(/^\|.*\n/gm, ''), /no text/],
    ['B', goalsText(GOAL_ROWS[0], GOAL_ROWS[0]), /OBJ-01 is there twice/],
    ['C', TEXTS.C.replaceAll('OBJ-02', 'OBJ-09'), /OBJ-09 is no goal in chunk B/],
    ['D', TEXTS.D.replace('| 330 | 380 |', '| 330 | 381 |'), /VOL-01, Year 2 .* "381", and 380 was calculated/],
    ['E', TEXTS.E.replaceAll('FEAT-01', 'FEAT-09'), /FEAT-09 is no feature in chunk C/],
    ['E', TEXTS.E.replace('TG-01', 'TG'), /no id of a technical given/],
    ['A', `${TEXTS.A}\n=== SIA END ===\n`, /does not belong into the text/],
  ])
    assert.match(await refusedWith(chunk, text), wanted);
  const long = await chunkForm('B', { text: `${TEXTS.B}${'x'.repeat(60_000)}` });
  assert.deepEqual((await refused(() => putChunk('B', long))).slice(0, 2), [400, 'wrong_input']);
});

test('RULE-VIS-19: a warning does not stop a save', async (t) => {
  const { draft } = await draftsOf(t);
  const text = `Written by ChatGPT.\n\n${TEXTS.A.replace('Not stated', '<What makes it necessary now. "Not stated" when the answers do not say it.> (assumed)')}`;
  assert.equal((await draft('A', { text })).data.text, text);
});

test('RULE-VIS-13, RULE-VIS-01: a chunk is not saved before what it needs, also when the page is bypassed', async (t) => {
  const { prompt, putChunk, refused, open, put, readChunk, draft } = await draftsOf(t);
  const { made_from } = (await prompt({}, 'A')).body.data;
  const form = { as: 'update', seen: null, made_from, open_questions: [] };
  const why = async (chunk) => (await refused(() => putChunk(chunk, { ...form, text: TEXTS[chunk] }))).slice(0, 3);
  assert.deepEqual(await why('C'), [422, 'RULE-VIS-13', 'Chunk B has no text yet. Draft it first.']);
  assert.deepEqual(await why('E'), [422, 'RULE-VIS-13', 'Chunks B and C have no text yet. Draft them first.']);
  await put(formOf(await open(), { answers: STAFFDESK.answers.filter(({ id }) => id !== 'Q12') }));
  assert.deepEqual(await why('B'), [422, 'RULE-VIS-01', 'Answer Q12 first.']);
  assert.deepEqual((await readChunk('B')).body.can.save, { ok: false, why: 'Answer Q12 first.' });
  await put(formOf(await open(), { answers: STAFFDESK.answers }));
  await draft('B'); // D may still be missing
  await draft('C');
  assert.equal((await draft('E')).data.before.chunk, 'D');
});

test('RULE-VIS-03: a chunk is saved only while its run is active, and an archived project refuses first', async (t) => {
  const { chunkForm, putChunk, refused, started, archive } = await draftsOf(t, { drafted: ['B'] });
  const form = await chunkForm('B');
  await started('Attempt 2', 'RUN-001');
  assert.deepEqual((await refused(() => putChunk('B', form))).slice(0, 3), [
    ...[422, 'RULE-RUN-07', 'RUN-001 is not the active run, so nothing was saved.'],
  ]);
  archive();
  assert.match((await refused(() => putChunk('B', form)))[2], /archived/);
});

test('RULE-VIS-04: of two people who save the same chunk the second is told who was faster, and nothing is saved', async (t) => {
  const { chunkForm, putChunk, refused, readChunk, draft } = await draftsOf(t);
  const [first, second] = [await chunkForm('B'), await chunkForm('B', { text: TEXTS.B.replace('Must', 'Could') })];
  assert.deepEqual([first.seen, second.seen], [null, null]);
  assert.equal((await putChunk('B', first, { by: meera })).status, 200);
  const [status, code, message] = await refused(() => putChunk('B', second));
  assert.deepEqual([status, code], [409, 'changed']);
  assert.match(message, /^Meera Shah saved this document for the first time in the meantime/);
  const form = await chunkForm('B', { text: TEXTS.B.replace('Must', 'Could') });
  await draft('B', { text: TEXTS.B.replace('Must', 'Should') }, { by: rajesh });
  assert.match((await refused(() => putChunk('B', form)))[2], /^Rajesh V changed this chunk in the meantime/);
  // Another chunk of the same document is nobody's conflict.
  const other = await chunkForm('A');
  await draft('B');
  assert.equal((await putChunk('A', other)).status, 200);
  assert.equal((await readChunk('B')).body.data.text, TEXTS.B);
});

test('S03-4: a repeat after a lost answer gets the saved state, and writes no question, no draft and no mark twice', async (t) => {
  const { chunkForm, putChunk, everything, questionRows, draft, outdated } = await draftsOf(t, { drafted: ['B'] });
  await draft('C');
  const form = await chunkForm('B', {
    text: goalsText(GOAL_ROWS[0], ['OBJ-02', 'Less paper', 'x', 'Open', 'Must']),
    open_questions: [ASKED],
  });
  const { body: first } = await putChunk('B', form);
  assert.deepEqual(Object.keys(await outdated()), ['C']);
  const before = everything();
  const { status, body } = await putChunk('B', form);
  assert.deepEqual([status, body], [200, first]);
  assert.deepEqual(everything(), before);
  assert.equal(questionRows().length, 1);
  // Somebody else with the same content is no repeat.
  assert.equal((await putChunk('B', form, { by: rajesh })).status, 409);
});

test('RULE-VIS-24, BR-VIS-10: questions that are kept become records with number, section, chunk and the answer used for now', async (t) => {
  const { draft, questionRows, open, listQuestions } = await draftsOf(t);
  await draft('B', { open_questions: [ASKED, { section: '7', question: ' Who\n else? ', answer: '' }] });
  await draft('A', { open_questions: [{ section: '4', question: 'Where?', answer: 'India' }] });
  const { data } = (await listQuestions()).body;
  assert.deepEqual(
    data.map(({ question, document, chunk, section, text, answer, state, owner, blocks, raised_by, version }) => [
      ...[question, document, chunk, section, text, answer, state, owner, blocks, raised_by, version],
    ]),
    [
      ['OQ-001', 'SDC-VISION-001', 'B', '5', ASKED.question, 'In March.', 'open', '', '', 'Tom Berg', 1],
      ['OQ-002', 'SDC-VISION-001', 'B', '7', 'Who else?', '', 'open', '', '', 'Tom Berg', 1],
      ['OQ-003', 'SDC-VISION-001', 'A', '4', 'Where?', 'India', 'open', '', '', 'Tom Berg', 1],
    ],
  );
  assert.equal(questionRows().length, 3);
  assert.equal((await open()).data.open_questions, 3);
});

test('RULE-VIS-12: a question that is kept has a section of the chunk and a text, otherwise nothing is saved', async (t) => {
  const { chunkForm, putChunk, refused } = await draftsOf(t);
  const save = async (question) =>
    putChunk('B', await chunkForm('B', { open_questions: [ASKED, { ...ASKED, ...question }] }));
  assert.deepEqual((await refused(() => save({ section: '8' }))).slice(0, 3), [
    ...[422, 'unknown_section', 'Chunk B has no section 8. Load the page again.'],
  ]);
  assert.deepEqual((await refused(() => save({ question: ' \u200b ' })))[3], {
    'open_questions.1.question': 'This question cannot be read.',
  });
  assert.equal((await refused(() => save({ question: 'q'.repeat(501) })))[0], 400);
  assert.equal((await refused(() => save({ answer: 'a'.repeat(1001) })))[0], 400);
  const five = await chunkForm('B', { open_questions: Array(5).fill(ASKED) });
  assert.equal((await refused(() => putChunk('B', five)))[0], 400);
});

test('RULE-RUN-12: marks that no prompt of SIA had are refused, and an earlier configuration is kept as it was', async (t) => {
  const { chunkForm, putChunk, refused } = await draftsOf(t);
  const form = await chunkForm('B');
  const withMarks = (more) => ({ ...form, made_from: { ...form.made_from, ...more } });
  for (const more of [{ answers: 2 }, { template: 'r0.2' }, { template: `r0.${'9'.repeat(30)}` }])
    assert.deepEqual((await refused(() => putChunk('B', withMarks(more)))).slice(0, 2), [422, 'unknown_prompt']);
  for (const configuration of [{ other: 'a'.repeat(64) }, { profile: 'x' }, {}])
    assert.equal((await refused(() => putChunk('B', withMarks({ configuration }))))[0], 400);
  // A wrong hash of an answer only leads to a warning, so nobody gains anything by changing it.
  const { status, body } = await putChunk('B', withMarks({ inputs: { Q09: '0'.repeat(64) } }));
  assert.deepEqual([status, body.data.notices.length], [200, 1]);
});

test('BR-VIS-13: a saved chunk and each question has an entry with person, role, run and time, without their texts', async (t) => {
  const { draft, entries } = await draftsOf(t);
  const before = entries().length;
  await draft('B', { open_questions: [ASKED] });
  assert.deepEqual(
    entries()
      .slice(before)
      .map((one) => [
        one.action,
        one.text,
        one.user_name,
        one.role,
        one.run_number,
        one.area,
        one.created_at,
        one.ram_type,
      ]),
    [
      [
        'chunk_save',
        'saved Vision chunk B in r0.1',
        'Tom Berg',
        'Team member',
        1,
        'stage_0',
        '2026-12-27T10:00:00Z',
        null,
      ],
      [
        'question_raise',
        'raised OQ-001 in Vision chunk B',
        'Tom Berg',
        'Team member',
        1,
        'stage_0',
        '2026-12-27T10:00:00Z',
        null,
      ],
    ],
  );
});

test('BR-RUN-01: the chunks of one run are not those of another', async (t) => {
  const { started, put, draft, readChunk, statuses } = await draftsOf(t, { drafted: ['A', 'B'] });
  await started('Attempt 2', 'RUN-001');
  const run = 'RUN-002';
  await put(STAFFDESK, { run });
  assert.deepEqual((await readChunk('B', { run })).body.data.text, null);
  await draft('B', { text: TEXTS.B.replace('Must', 'Could') }, { run });
  assert.equal((await readChunk('B')).body.data.text, TEXTS.B);
  assert.deepEqual(await statuses({ run }), ['not_started', 'draft', 'not_started', 'not_started', 'not_started']);
});

test('S03-8: a chunk that the vision does not have answers 404', async (t) => {
  const { ask, refused, chunkForm } = await draftsOf(t);
  const body = await chunkForm('B');
  for (const chunk of ['F', 'b', 'AB'])
    for (const [method, given] of [
      ['GET', {}],
      ['PUT', { body }],
    ])
      assert.equal((await refused(() => ask(method, `/chunks/${chunk}`, given)))[0], 404);
});
