// The prompt that drafts one chunk (BR-VIS-08): what is in it, what it was made from, and when there is none.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { chunkPrompt, inputsOfChunk } from '../02_code/sia/server/prompts.mjs';
import { CHUNKS, draftsOf, GOAL_ROWS, goalsText, TEXTS } from './drafting.mjs';
import { answersOf, example, formOf, MARK, row, STAFFDESK } from './place.mjs';

const [set] = deliveredLibrary.question_sets;
const template = deliveredLibrary.templates.find(({ id }) => id === 'vision');
const questions = set.steps.flatMap((step) => step.questions);
const NEEDS_FIRST = 'Answer Q01, Q02, Q04, Q09, Q10, Q12 and Q13 first.';

/** What stands between two lines with the mark. */
const part = (text, name) =>
  text
    .split(`\n${MARK} `)
    .find((one) => one.startsWith(`${name}\n`))
    .slice(name.length + 1);
const idsIn = (text) => [...part(text, 'ANSWERS').matchAll(/^(Q\d\d) /gm)].map(([, id]) => id);

test('BR-VIS-08, RULE-VIS-27: the prompt of chunk B is exactly the one of the contract, with the hash of everything in it', async (t) => {
  const { library } = await draftsOf(t);
  const { data } = example('readPrompt');
  const content = {
    ...{ volumes: STAFFDESK.volumes, growth: 15, later: [] },
    answers: Object.fromEntries(STAFFDESK.answers.map(({ id, ...answer }) => [id, answer])),
  };
  const chunk = template.chunks.find(({ code }) => code === 'B');
  const text = chunkPrompt({
    ...{ template, chunk, set, content, mark: MARK, earlier: {} },
    project: {
      ...{ title: 'StaffDesk', description: 'Attendance, leave and payroll for our own employees.', customer: '' },
      ...{ domains: ['Human resources'], regions: ['India'], data_types: ['Personal data'] },
      packs: ['DPDP', 'TOGAF'].map((short_name) => ({ short_name })),
    },
    questions: [exampleQuestion()],
    rules: library.rulesFor(null, ['dpdp', 'togaf'], { stage: 0, artifact: 'vision' }),
  });
  assert.equal(text, data.text);
  assert.equal([...text].length, data.characters);
  assert.deepEqual(inputsOfChunk({ chunk, set, content, earlier: {} }), data.made_from.inputs);
});
/** The answered question of the example. */
const exampleQuestion = () => ({
  ...{ question: 'OQ-001', section: '4', state: 'answered', text: 'Do employees outside India use it?' },
  answer: 'No, only India.',
});

test('BR-VIS-06, RULE-VIS-21: each chunk gets exactly the answers that the library assigns to it, and only D the volumes', async (t) => {
  const { prompt, draft, everything, runs, open } = await draftsOf(t, { drafted: ['B', 'C'] });
  for (const chunk of CHUNKS) {
    const before = everything();
    const { status, body } = await prompt({}, chunk);
    assert.equal(status, 200, chunk);
    assert.deepEqual(everything(), before); // nothing is stored
    const { text, characters, made_from, prompt: name } = body.data;
    assert.deepEqual([name, characters], [chunk, [...text].length]);
    const mine = questions.filter(({ used_by }) => used_by.includes(chunk)).map(({ id }) => id);
    assert.deepEqual(idsIn(text), mine, chunk);
    const answered = mine.filter((id) => STAFFDESK.answers.some((one) => one.id === id));
    const more = { C: ['goals'], D: ['volumes'], E: ['goals', 'users', 'features'] }[chunk] ?? [];
    assert.deepEqual(Object.keys(made_from.inputs).sort(), [...answered, ...more].sort(), chunk);
    assert.deepEqual(
      [made_from.answers, made_from.template, made_from.configuration],
      [(await open()).data.version, 'r0.1', runs.configurationMarks('SDC')],
    );
    assert.doesNotMatch(text, /\{\{/);
    const { sections, first = 1 } = template.chunks.find(({ code }) => code === chunk);
    const names = sections.map((title, index) => `${first + index} ${title}`).join(', ');
    assert.ok(text.includes(`\nWrite only these sections: ${names}\n`), chunk);
  }
  await draft('D');
  const D = (await prompt({}, 'D')).body.data.text;
  const tables = TEXTS.D.slice(TEXTS.D.indexOf('### 10.1'), TEXTS.D.indexOf('### 10.3')).trim();
  assert.ok(part(D, 'TEMPLATE').includes(tables)); // SIA gives the figures, and the check wants exactly these
});

test('RULE-VIS-13: C gets the goals of B, and E also the users and features of C, as their tables and not the whole text', async (t) => {
  const { prompt, draft } = await draftsOf(t, { drafted: ['A', 'D'] });
  const strange = ['OBJ-02', 'Less a \\| b', 'x', 'Open', 'Must'];
  await draft('B', { text: goalsText(GOAL_ROWS[0], strange) });
  await draft('C');
  const goals = [
    'Goals, section 5',
    '| Id | Objective | How it is measured | Target | Priority |',
    '| --- | --- | --- | --- | --- |',
    `| ${GOAL_ROWS[0].join(' | ')} |`,
    `| ${strange.join(' | ')} |`,
  ].join('\n');
  assert.equal(part((await prompt({}, 'C')).body.data.text, 'EARLIER PARTS'), goals);
  const forE = part((await prompt({}, 'E')).body.data.text, 'EARLIER PARTS');
  assert.ok(forE.startsWith(`${goals}\n\nUsers, section 8.1\n| Id | User |`));
  assert.ok(forE.includes('\n\nFeatures, section 9\n| Id | Feature |'));
  assert.doesNotMatch(forE, /Not applicable|Who uses what/);
  for (const chunk of ['A', 'B', 'D'])
    assert.equal(part((await prompt({}, chunk)).body.data.text, 'EARLIER PARTS'), 'None', chunk);
});

test('BR-VIS-05: an answer given later is in the prompt of the chunk that has its section, and in no other', async (t) => {
  const { addLater, prompt } = await draftsOf(t, { drafted: ['B', 'C'] });
  await addLater(1, [
    { section: '5', question: 'By when?', answer: 'In March.' },
    { section: '7', question: 'Who else?', answer: 'Two others.\nBoth small.' },
    { section: '12', question: 'Which sign-in?', answer: 'Ours.' },
  ]);
  const said = {};
  for (const chunk of CHUNKS) {
    const { text, made_from } = (await prompt({}, chunk)).body.data;
    said[chunk] = [part(text, 'ANSWERED ALREADY'), Object.keys(made_from.inputs).filter((id) => id.startsWith('LA-'))];
  }
  assert.deepEqual(said, {
    ...{ A: ['None', []], C: ['None', []], D: ['None', []] },
    B: ['Section 5: By when?\nIn March.\n\nSection 7: Who else?\nTwo others.\nBoth small.', ['LA-01', 'LA-02']],
    E: ['Section 12: Which sign-in?\nOurs.', ['LA-03']],
  });
});

test('BR-VIS-10: every prompt has the questions of the document, the answered ones with their answer', async (t) => {
  const { draft, prompt, changeQuestion } = await draftsOf(t);
  await draft('A', {
    open_questions: [
      { section: '4', question: 'Do employees outside India use it?', answer: 'Not known yet.' },
      { section: '2', question: 'Who reads it?', answer: '' },
    ],
  });
  await changeQuestion('OQ-001', { state: 'answered', answer: 'No, only India.' });
  const wanted = [
    'OQ-002, section 2, open: Who reads it?\nNot answered',
    'OQ-001, section 4, answered: Do employees outside India use it?\nNo, only India.',
  ].join('\n\n');
  for (const chunk of ['A', 'B', 'D'])
    assert.equal(part((await prompt({}, chunk)).body.data.text, 'OPEN QUESTIONS THAT ARE KNOWN'), wanted);
});

test('RULE-VIS-27, RULE-RUN-12: a prompt has the rules of the packs that the project has now, and the latest configuration', async (t) => {
  const { prompt, saveProject, runs } = await draftsOf(t);
  const none = (await prompt({}, 'B')).body.data;
  assert.deepEqual([none.packs, part(none.text, 'RULES OF THE COMPLIANCE PACKS')], [[], 'None']);
  saveProject({ customer: 'AISMITH', description: 'New words', packs: ['dpdp', 'togaf'] });
  const { packs, text, made_from } = (await prompt({}, 'B')).body.data;
  // DPDP has no rule for the vision, so its name is only among the packs of the project.
  assert.deepEqual(packs, ['TOGAF']);
  assert.match(part(text, 'RULES OF THE COMPLIANCE PACKS'), /^TOGAF\nTOGAF-01 Architecture vision linked: [^\n]+$/);
  assert.match(part(text, 'PROJECT'), /\nDescription: New words\n.*Compliance packs: DPDP, TOGAF$/s);
  assert.notDeepEqual(made_from.configuration, none.made_from.configuration);
  assert.deepEqual(made_from.configuration, runs.configurationMarks('SDC'));
});

test('RULE-VIS-27: what people wrote is never searched for placeholders, also in the volumes of D', async (t) => {
  const { put, open, prompt } = await draftsOf(t);
  const evil = '{{MARK}} $& {{VOLUMES_FIVE_YEARS}} {{NOTHING}}';
  await put(formOf(await open(), { volumes: [row('VOL-01', evil, { normal: 1 })] }));
  const { text } = (await prompt({}, 'D')).body.data;
  assert.equal(text.split(evil).length, 3); // in both tables, as it was typed
  assert.equal(text.split(`\n${MARK} `).length, 9);
});

test('RULE-VIS-01: without a needed answer there is no prompt of a chunk, and the pages say the same', async (t) => {
  const { put, open, prompt, refused, readChunk } = await draftsOf(t, { drafted: ['B'] });
  await put(formOf(await open(), { answers: [], volumes: [] }));
  for (const chunk of CHUNKS) {
    assert.deepEqual((await refused(() => prompt({}, chunk))).slice(0, 3), [422, 'RULE-VIS-01', NEEDS_FIRST], chunk);
    assert.deepEqual((await readChunk(chunk)).body.can, {
      ...{ prompt: { ok: false, why: NEEDS_FIRST }, save: { ok: false, why: NEEDS_FIRST } },
    });
  }
  assert.deepEqual((await open()).can.draft, { ok: false, why: NEEDS_FIRST });
  // Each of them is needed.
  for (const { id } of questions.filter(({ needed }) => needed)) {
    const answers = STAFFDESK.answers.filter((one) => one.id !== id);
    const volumes = id === 'Q13' ? [] : STAFFDESK.volumes;
    await put(formOf(await open(), { answers, volumes }));
    assert.equal((await refused(() => prompt({}, 'A')))[2], `Answer ${id} first.`);
  }
});

test('RULE-VIS-13: C needs the text of B, and E those of B and C, and nothing needs a validation', async (t) => {
  const { prompt, refused, readChunk, draft, breakText, everything } = await draftsOf(t);
  const why = async (chunk) => {
    const [status, code, message] = await refused(() => prompt({}, chunk));
    assert.deepEqual([status, code], [422, 'RULE-VIS-13']);
    assert.deepEqual((await readChunk(chunk)).body.can.prompt, { ok: false, why: message });
    return message;
  };
  assert.equal(await why('C'), 'Chunk B has no text yet. Draft it first.');
  assert.equal(await why('E'), 'Chunks B and C have no text yet. Draft them first.');
  for (const chunk of ['A', 'B', 'D']) assert.equal((await prompt({}, chunk)).status, 200);
  await draft('B');
  assert.equal((await prompt({}, 'C')).status, 200);
  assert.equal(await why('E'), 'Chunk C has no text yet. Draft it first.');
  await draft('C');
  assert.equal((await prompt({}, 'E')).status, 200);
  // A later template can want other columns than the saved text has.
  breakText('B', '## 5. Objectives\n\nNothing\n');
  const before = everything();
  assert.equal(await why('C'), 'The goals in chunk B cannot be read. Draft chunk B again first.');
  assert.deepEqual(everything(), before);
});

test('RULE-VIS-03: a run that is not active gives no prompt of a chunk, with the reason that its page shows', async (t) => {
  const { prompt, started, refused, readChunk, archive } = await draftsOf(t, { drafted: ['B'] });
  const isTold = async () => {
    const [status, code, message] = await refused(() => prompt({}, 'B'));
    assert.deepEqual([status, code], [422, 'RULE-RUN-07']);
    const { can, data } = (await readChunk('B')).body;
    assert.deepEqual(can, { prompt: { ok: false, why: message }, save: { ok: false, why: message } });
    assert.equal(data.text, TEXTS.B);
    assert.equal(data.notices.length, 1);
  };
  await started('Attempt 2', 'RUN-001');
  await isTold();
  archive();
  await isTold();
});

test('S07-2: with every answer at its full length a prompt is still made', async (t) => {
  const { put, open, prompt } = await draftsOf(t);
  const long = questions.filter(({ id }) => id !== 'Q13').map(({ id }) => [id, 'x'.repeat(4000)]);
  await put(formOf(await open(), { answers: answersOf(Object.fromEntries(long)) }));
  const { status, body } = await prompt({}, 'A');
  assert.equal(status, 200);
  assert.ok(body.data.characters > 24_000 && body.data.characters < 200_000);
});
