// Templates on pages, through the API: what stays fixed, one draft for questions and template, putting into use, and trying a draft.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { held, libraryPagesOf, meera, paul, REASON, rajesh, said, tom, visionIn } from './library-place.mjs';

const MORE = 'Be brief in this part.';
const chunk = ({ chunks }, code = 'A') => chunks.find((one) => one.code === code);
const question = ({ questions }, id = 'Q09') => questions.find((one) => one.id === id);
const mistakesOf = ({ data }) => data.draft.mistakes.map(({ place, text }) => `${place}: ${text}`);
const brief = (content) => {
  chunk(content).instructions = MORE;
};
/** What a model answers to the prompt of chunk A, in the form that the prompt asks for. */
const answerOf = (text) => `=== SIA TEXT ===\n${text}\n=== SIA QUESTIONS ===\n[]\n=== SIA END ===`;

test('BR-CFG-20, CFG-01: a template is read with its questions, chunks, prompts and what stays fixed', async (t) => {
  const { go, templates, template, good, refused } = await libraryPagesOf(t);
  const row = { id: 'vision', name: 'Vision', stage: 0, chunks: 5, questions: 20, revision: 'r0.1', is_own: false };
  const list = { id: 'expectations', name: 'Expectations', stage: 1, chunks: 0, questions: 0 };
  const journeys = { id: 'journeys', name: 'Journeys and screens', stage: 1, chunks: 2, questions: 0 };
  const mockups = { id: 'mockups', name: 'Mockups', stage: 1, chunks: 1, questions: 0 };
  assert.deepEqual((await good(templates())).data, [
    { ...row, has_draft: false },
    { ...row, ...list, has_draft: false },
    { ...row, ...journeys, has_draft: false },
    { ...row, ...mockups, has_draft: false },
  ]);
  const { data, can } = await good(template());
  assert.deepEqual([data.content.questions.length, data.content.chunks.length, can.change], [20, 5, { ok: true }]);
  assert.deepEqual(data.sections[1].used_by_questions, ['Q05', 'Q07', 'Q08', 'Q09']);
  // Which chunk stands for every journey or screen of a run, so a page can ask for one of them.
  const ofJourneys = (await good(go('GET', '/templates/journeys'))).data;
  assert.deepEqual(
    [...data.sections.map((one) => one.for_each), ...ofJourneys.sections.map((one) => `${one.chunk} ${one.for_each}`)],
    [null, null, null, null, null, 'PLAN null', 'JOURNEY journey'],
  );
  const ofMockups = (await good(go('GET', '/templates/mockups'))).data;
  assert.deepEqual(ofMockups.sections, [
    { chunk: 'SCREEN', title: 'One screen', for_each: 'screen', used_by_questions: [] },
  ]);
  // A project admin reads them, and everybody else does not: they hold the prompts.
  assert.equal((await good(template('', { by: rajesh }))).can.change.ok, false);
  for (const read of [template, templates])
    assert.equal(
      (await refused(() => read(...(read === template ? [''] : []), { by: paul })))[0],
      read === template ? 403 : 403,
    );
});

test('RULE-CFG-44, RULE-CFG-45, BR-CFG-20: a changed instruction is in the next prompt once the draft is in use, and not before', async (t) => {
  const { draftTemplate, useTemplate, good, prompt, entriesOf, templates } = await libraryPagesOf(t);
  const text = async () => (await prompt({}, 'A')).body.data.text;
  const before = await text();
  const saved = await draftTemplate(brief);
  assert.deepEqual([saved.data.revision, saved.data.draft.begun_from, saved.data.draft.tried], ['r0.1', 'r0.1', null]);
  assert.equal((await good(templates())).data[0].has_draft, true);
  assert.equal(await text(), before);
  const { data } = await good(useTemplate({ version: 1, reason: REASON }));
  assert.deepEqual([data.revision, data.draft, data.platform_revision], ['r0.2', null, 'r0.2']);
  assert.ok((await text()).includes(MORE));
  assert.deepEqual(entriesOf('library_use'), [
    {
      ...{ text: 'put the template Vision r0.2 into use', reason: REASON, by: meera },
      changed: [
        ['Revision', 'r0.1', 'r0.2'],
        ['Changed parts', '', 'Chunk A'],
      ],
    },
  ]);
});

test('BR-CFG-20, RULE-CFG-45: questions and template have one revision for people, also when only a question changed', async (t) => {
  const { changeTemplate, template, good, rows, go, prompt } = await libraryPagesOf(t);
  const { made_from: first } = (await prompt({}, 'A')).body.data;
  const { data } = await changeTemplate((content) => {
    question(content).text = 'What gets better?';
  });
  assert.equal(data.revision, 'r0.2');
  const items = Object.fromEntries(rows('library_item').map(({ kind, revision }) => [kind, revision]));
  assert.deepEqual([items.question_set, items.template], [2, 2]);
  const shown = (await go('GET', '/projects/SDC/runs/RUN-001/vision')).body.data.steps.flatMap(
    ({ questions }) => questions,
  );
  assert.equal(shown.find(({ id }) => id === 'Q09').text, 'What gets better?');
  assert.notEqual((await prompt({}, 'A')).body.data.made_from.template, first.template); // the prompt is another one
  await changeTemplate(brief); // the questions keep their own revision
  assert.equal(rows('library_item').find(({ kind }) => kind === 'question_set').revision, 2);
  const textIn = async (revision) => question((await good(template(`?revision=${revision}`))).data.content).text;
  assert.notEqual(await textIn('r0.1'), 'What gets better?');
  assert.deepEqual([await textIn('r0.2'), await textIn('r0.3')], ['What gets better?', 'What gets better?']);
});

test('RULE-CFG-47: chunks, sections, tables, placeholders and dividing lines stay, and every mistake is named', async (t) => {
  const { draftTemplate, template, putTemplate, good, refused } = await libraryPagesOf(t);
  const saved = await draftTemplate((content) => {
    const goals = chunk(content, 'B');
    goals.text = goals.text
      .replace('## 6. Products and services', '## 6. Products')
      .replace('| Priority |', '| Weight |');
    chunk(content, 'D').text = chunk(content, 'D')
      .text.replace('{{VOLUMES_FIVE_YEARS}}', '')
      .replace('### 10.1', '#### 10.1');
    content.draft = content.draft.replace('{{ANSWERS}}', '{{ANSWER}}').replace('\n=== SIA END ===', '');
    content.missing = `{{PROJECT}}\n${content.missing}`;
    question(content).example = ' ';
  });
  const found = mistakesOf(saved).join('\n');
  for (const wanted of [
    /^Question Q09: Enter an example\.$/m,
    /^Chunk B: "Text" has to have exactly these headings: ## 5\. Objectives, ## 6\. Products and services/m,
    /^Chunk B: The table with the columns \|Id\|.*\|Priority\| is missing\. SIA reads it\.$/m,
    /^Chunk D: The heading ### 10\.1 .* is missing\. SIA reads it\.$/m,
    /^Chunk D: The place for \{\{VOLUMES_FIVE_YEARS\}\} is missing\. SIA reads it\.$/m,
    /^Prompt for a draft: SIA does not .*\{\{ANSWER\}\}.*\.$/m,
    /^Prompt for a draft: \{\{ANSWERS\}\} is missing\.$/m,
    /^Prompt for a draft: "=== SIA TEXT ===", .* have to be there once/m,
    /^Prompt for what is missing: \{\{PROJECT\}\} has to stand between two lines/m,
  ])
    assert.match(found, wanted);
  assert.match(saved.can.use.why, /^Correct \d+ mistakes first\.$/);
  const { data } = await good(template());
  const body = (edit) => {
    const content = structuredClone(data.content);
    edit(content);
    return { seen: 1, begun_from: 'r0.1', content };
  };
  for (const edit of [
    (one) => one.chunks.pop(),
    (one) => one.questions.reverse(),
    (one) => one.questions.push({ ...one.questions[0], id: 'Q99' }),
  ])
    assert.equal((await refused(() => putTemplate(body(edit))))[1], 'RULE-CFG-47');
});

test('RULE-CFG-47, DIS-02: a template whose answer is a list has one prompt, and never gets another one', async (t) => {
  const { go, good, refused } = await libraryPagesOf(t);
  const address = '/templates/expectations';
  const { data } = await good(go('GET', address, { by: meera }));
  assert.deepEqual([data.sections, data.content.chunks, data.content.questions], [[], [], []]);
  assert.equal(data.content.missing, null);
  const put = (content, seen = null) =>
    go('PUT', `${address}/draft`, { by: meera, body: { seen, begun_from: 'r0.1', content } });
  assert.equal((await refused(() => put({ ...data.content, missing: 'Ask.' })))[1], 'RULE-CFG-47');
  const draft = data.content.draft.replace('Invent nothing.', 'Never invent anything.');
  const saved = await good(put({ ...data.content, draft }));
  assert.deepEqual([saved.data.draft.mistakes, saved.data.draft.content.missing], [[], null]);
  const wrong = await good(put({ ...data.content, draft: draft.replace('{{VISION}}', 'The vision') }, 1));
  assert.deepEqual(mistakesOf(wrong), ['Prompt for a draft: {{VISION}} is missing.']);
  const vision = (await good(go('GET', '/templates/vision', { by: meera }))).data.content;
  const body = { seen: null, begun_from: 'r0.1', content: { ...vision, missing: null } };
  const without = () => go('PUT', '/templates/vision/draft', { by: meera, body });
  assert.equal((await refused(without))[1], 'RULE-CFG-47');
});

test('RULE-CFG-44, AD-9: the draft of a template is one for everybody, and is discarded as a whole', async (t) => {
  const { draftTemplate, putTemplate, template, useTemplate, dropTemplate, good, refused, rows } =
    await libraryPagesOf(t);
  await draftTemplate(brief);
  const { data } = await good(template());
  const body = { seen: 1, begun_from: 'r0.1', content: data.draft.content };
  await draftTemplate(
    (content) => {
      question(content).text = 'Another?';
    },
    { by: tom },
  );
  const version = rows('library_draft').map((row) => row.version);
  assert.deepEqual(version, [2, 2]);
  assert.match((await refused(() => putTemplate(body)))[2], /^Tom Berg changed this/);
  assert.equal((await refused(() => useTemplate({ version: 1, reason: REASON })))[0], 409);
  assert.equal((await refused(() => dropTemplate(1)))[0], 409);
  for (const act of [
    () => putTemplate({ ...body, seen: 2 }, { by: rajesh }),
    () => useTemplate({ version: 2, reason: REASON }, { by: rajesh }),
    () => dropTemplate(2, { by: rajesh }),
  ])
    assert.equal((await refused(act))[0], 403);
  await good(dropTemplate(2));
  assert.deepEqual(rows('library_draft'), []);
});

test('RULE-CFG-47: headings and tables in another order, and new ones, are a mistake', async (t) => {
  const { draftTemplate } = await libraryPagesOf(t);
  const ORDER = 'Chunk D: Headings and tables have to stay as they are, in the same order and without new ones.';
  const saved = await draftTemplate((content) => {
    chunk(content, 'D').text += '\n\n### 10.9 More';
  });
  assert.deepEqual(mistakesOf(saved), [ORDER]);
  const turned = await draftTemplate((content) => {
    const { text } = chunk(content, 'D');
    const [first, second] = ['{{VOLUMES_FIRST_YEAR}}', '{{VOLUMES_FIVE_YEARS}}'];
    chunk(content, 'D').text = text
      .replace('\n\n### 10.9 More', '')
      .replace(first, 'x')
      .replace(second, first)
      .replace('x', second);
  });
  assert.deepEqual(mistakesOf(turned), [ORDER]);
});

test('RULE-CFG-49, RULE-CFG-45: a template that is newer than its draft is said with an answer after which the page reads again', async (t) => {
  const { draftTemplate, delivered, useTemplate, refused } = await libraryPagesOf(t);
  await draftTemplate(brief);
  delivered((library) => {
    visionIn(library).draft += '\nOf the file.';
  }).importLibrary({ reason: REASON });
  assert.deepEqual((await refused(() => useTemplate({ version: 1, reason: REASON }))).slice(0, 2), [
    409,
    'newer_revision',
  ]);
});

test('RULE-CFG-50, AD-9: an answer to a discarded draft does not count for the next one, and a page with it changes nothing', async (t) => {
  const { draftTemplate, tryIt, checkIt, dropTemplate, useTemplate, good, refused, template } = await libraryPagesOf(t);
  await draftTemplate(brief);
  const { made_from } = (await good(tryIt())).data;
  await good(dropTemplate(1));
  const { data } = await draftTemplate(
    (content) => {
      chunk(content).instructions = 'Of Tom.';
    },
    { by: tom },
  );
  assert.equal((await refused(() => checkIt({ content: answerOf('## 1. X'), made_from })))[0], 409);
  assert.equal((await refused(() => useTemplate({ version: 1, reason: REASON })))[0], 409);
  assert.deepEqual([data.draft.version, (await good(template())).data.draft.tried], [2, null]);
});

test('RULE-CFG-50: whoever cannot read the runs of a project does not get its answers in a prompt', async (t) => {
  const { draftTemplate, tryIt, refused, database } = await libraryPagesOf(t);
  await draftTemplate(brief);
  database.housekeeping((transaction) =>
    transaction.run(
      `UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = 'run.read')
         AND role_id = (SELECT id FROM role WHERE code = 'platform_admin')`,
    ),
  );
  // Meera made the project, so she is its project admin too.
  assert.equal((await refused(() => tryIt({}, { by: tom })))[0], 404);
});

test('RULE-CFG-50, BR-CFG-21: the prompt of a draft is made with the answers of a run, and its answer checked, without saving anything there', async (t) => {
  const { draftTemplate, tryIt, checkIt, good, refused, template, rows, visionRows, usageRows, useTemplate } =
    await libraryPagesOf(t);
  await draftTemplate(brief);
  const before = JSON.stringify([rows('library_item_revision'), rows('activity'), usageRows()]);
  const { data } = await good(tryIt());
  assert.equal(data.prompt, 'vision/A-trial');
  assert.ok(data.text.includes(MORE));
  const unreadable = await good(checkIt({ content: 'Only words', made_from: data.made_from }));
  assert.deepEqual([unreadable.data.tried, unreadable.data.checks[0].result], [false, 'blocking']);
  assert.equal((await good(template())).data.draft.tried, null);
  const { data: checked } = await good(
    checkIt({ content: answerOf('## 1. Document control\n\nText'), made_from: data.made_from }),
  );
  assert.equal(checked.tried, true); // it could be read. What is wrong in it is for the person
  assert.ok(checked.checks.some(({ result }) => result === 'blocking'));
  assert.notEqual((await good(template())).data.draft.tried, null);
  assert.equal(JSON.stringify([rows('library_item_revision'), rows('activity'), usageRows()]), before);
  assert.equal(visionRows?.('vision_draft')?.length ?? 0, 0);

  // Another text was not tried, and an answer to the earlier one says nothing about it.
  const next = await draftTemplate((content) => {
    chunk(content).instructions = 'Another.';
  });
  assert.equal(next.data.draft.tried, null);
  assert.equal((await refused(() => checkIt({ content: answerOf('## 1. X'), made_from: data.made_from })))[0], 409);
  const old = await refused(() => checkIt({ version: 2, content: answerOf('## 1. X'), made_from: data.made_from }));
  assert.match(old[2], /belongs to an earlier draft/);
  for (const made_from of [{}, { draft: 2, inputs: null }, { draft: 2, inputs: { Q01: 7 } }])
    assert.equal((await refused(() => checkIt({ version: 2, content: 'x', made_from })))[0], 400);
  await good(useTemplate({ version: 2, reason: REASON })); // also without a trial: the page says so
});

test('RULE-CFG-50, S04-10: only answers of the own company, of a run that is there, with a draft without mistakes', async (t) => {
  const { draftTemplate, tryIt, checkIt, refused, good } = await libraryPagesOf(t);
  assert.match((await refused(() => tryIt()))[2], /There is no draft/);
  await draftTemplate(brief);
  const made = (await good(tryIt())).data;
  const ofCustomer = await refused(() => tryIt({ project: 'SDC' }));
  assert.deepEqual([ofCustomer[0], ofCustomer[1], Object.keys(ofCustomer[3])], [422, 'RULE-CFG-50', ['project']]);
  assert.equal((await refused(() => checkIt({ project: 'SDC', content: 'x', made_from: made.made_from })))[0], 422);
  assert.equal((await refused(() => tryIt({ project: 'NONE' })))[0], 404);
  assert.equal((await refused(() => tryIt({ run: 'RUN-009' })))[0], 404);
  assert.equal((await refused(() => tryIt({ prompt: 'Z' })))[0], 404);
  assert.equal((await refused(() => tryIt({ prompt: 'C' })))[1], 'RULE-VIS-13'); // it needs the text of chunk B
  assert.equal((await refused(() => tryIt({}, { by: rajesh })))[0], 403);
  await draftTemplate((content) => {
    content.draft += '\n{{NOTHING}}';
  });
  assert.match((await refused(() => tryIt({ version: 2 })))[2], /^Correct 1 mistake first\.$/);
});

test('RULE-CFG-50: a call with a draft counts for its project, and needs the version that the page showed', async (t) => {
  const {
    draftTemplate,
    tryIt,
    checkIt,
    good,
    refused,
    start,
    asked,
    choice,
    setLimit,
    open: jobs,
    sender,
    usageRows,
    callEntries,
  } = await libraryPagesOf(t);
  jobs();
  const where = { by: meera, code: 'OCP' };
  await setLimit(20, where);
  await draftTemplate(brief);
  const { prompt } = (await good(tryIt())).data;
  const shown = await good(choice(prompt, where));
  assert.equal(shown.can.call.ok, true);
  const refusedStart = async (given, name = prompt) =>
    (await refused(() => start(name, { ...where, ...given }))).slice(0, 2);
  assert.deepEqual(await refusedStart({ trial: null }), [422, 'RULE-CFG-50']);
  assert.deepEqual(await refusedStart({ trial: 1 }, 'vision/A'), [422, 'RULE-CFG-50']);
  assert.deepEqual(await refusedStart({ trial: 7 }), [409, 'changed']);
  sender.plan(said(answerOf('## 1. Document control\n\nText')));
  const call = await asked(prompt, { ...where, trial: 1 });
  assert.equal(call.status, 'done');
  assert.ok(sender.sent.at(-1).prompt.includes(MORE));
  const last = usageRows().at(-1);
  assert.deepEqual([last.activity_subtype, last.source, last.is_call], ['Tried a template', 'measured', 1]);
  assert.match(callEntries().at(-1).text, /asked a model for chunk A of the vision, with a draft of its template/);
  const { data } = await good(checkIt({ content: call.answer, made_from: call.made_from }));
  assert.equal(data.tried, true);
});

test('RULE-CFG-50, RULE-CFG-29: a trial that waits is not sent when its person is no platform admin any more', async (t) => {
  const {
    draftTemplate,
    tryIt,
    good,
    start,
    setLimit,
    sender,
    open: jobs,
    settled,
    database,
  } = await libraryPagesOf(t);
  const where = { by: tom, code: 'OCP' };
  await setLimit(20, { by: meera, code: 'OCP' });
  await draftTemplate(brief);
  const { prompt } = (await good(tryIt())).data;
  sender.plan(held());
  await good(start(prompt, { ...where, trial: 1 }));
  database.housekeeping((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id IS NULL', [tom]),
  );
  jobs();
  await settled();
  assert.deepEqual(
    [sender.sent.length, database.get('SELECT status FROM model_call ORDER BY id DESC LIMIT 1').status],
    [0, 'failed'],
  );
});
