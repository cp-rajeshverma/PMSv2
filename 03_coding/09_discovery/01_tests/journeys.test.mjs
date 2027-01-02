// The plan and the journeys as chunks (BR-DIS-08, BR-DIS-09, BR-DIS-10): the prompt, saving, and what saving the plan does to the others.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elena, paul, rajesh, technical } from './place.mjs';
import {
  AUDIT,
  asked,
  DECIDE,
  DOCUMENT,
  JOURNEYS,
  journeyText,
  LEAVE,
  planningOf,
  planText,
  SCREENS,
  SECOND,
  textAnswer,
} from './planning.mjs';

test('BR-DIS-08, RULE-DIS-26: after saving a plan with three journeys there are three chunks, and each can be saved without the others', async (t) => {
  const { plan, keep, states, runs, all, one } = await planningOf(t);
  assert.deepEqual(await states(), ['PLAN not_started']);
  await plan({ journeys: [...JOURNEYS, ['UJ-03', 'See what was decided', 'PER-01', 'NT-0001', 'SCR-01']] });
  assert.deepEqual(await states(), ['PLAN draft', 'UJ-01 not_started', 'UJ-02 not_started', 'UJ-03 not_started']);
  await keep('UJ-02', SECOND);
  assert.deepEqual(await states(), ['PLAN draft', 'UJ-01 not_started', 'UJ-02 draft', 'UJ-03 not_started']);
  const document = runs.readDocument('SDC', 'RUN-001', DOCUMENT).data;
  assert.deepEqual(
    [document.title, ...document.chunks.map(({ code, title }) => `${code} ${title}`)],
    [
      'Journeys and screens',
      'PLAN Journeys and screens',
      'UJ-01 Apply for leave',
      'UJ-02 Decide about a request',
      'UJ-03 See what was decided',
    ],
  );
  const { data } = await all();
  assert.deepEqual(data.documents, {
    journeys: { code: DOCUMENT, revision: 'r0.1' },
    mockups: { code: 'SDC-MOCKUP-001', revision: null },
  });
  const first = await one('PLAN');
  assert.deepEqual([first.before, first.next, first.name], [null, 'UJ-01', 'Journeys and screens']);
  const last = await one('UJ-03');
  assert.deepEqual([last.before, last.next], [{ chunk: 'PLAN', status: 'draft' }, null]); // GEN-11
});

test('BR-DIS-10, RULE-DIS-31, RULE-DIS-32: a page gets each journey with its steps, and each screen with its UX summary and additions', async (t) => {
  const { written, all } = await planningOf(t);
  await written();
  const { journeys, screens } = (await all()).data;
  assert.deepEqual(journeys[0].steps.at(-1), {
    ...{ person: '', application: 'Tells the manager', screen: null, requirements: [] },
  });
  assert.equal(journeys[0].who, 'PER-01 Employee');
  const [list, form, decision] = screens;
  assert.deepEqual([list.described_in, form.described_in, decision.described_in], ['UJ-01', 'UJ-01', 'UJ-02']);
  assert.deepEqual(list.summary, {
    ...{ journey: 'UJ-01', purpose: 'What it is for.', states: 'Loading' },
    fields: [{ field: 'First day', control: 'Date', needed: 'Yes', comes_from: 'The person' }],
    actions: [{ action: 'Close', who: 'PER-01', screen: null }],
  });
  assert.deepEqual(
    list.additions.map(({ journey, fields }) => [journey, fields]),
    [['UJ-02', []]],
  );
  assert.deepEqual(form.mockup, { status: 'not_started', reason: '' });
});

test('RULE-DIS-14, RULE-DIS-40: the prompt of the plan has the confirmed business requirements and users, and nothing that waits', async (t) => {
  const {
    readPrompt,
    say,
    translate,
    item: _item,
    good,
  } = await planningOf(t, {
    requirements: [[LEAVE], [DECIDE], [technical('Data stays in India.')]],
  });
  const [id] = await say(['Something else']);
  await translate([{ expectation: id, understood: 'x', requirements: [{ ...AUDIT, text: 'Nobody confirmed this.' }] }]);
  const { data } = await good(readPrompt('PLAN'));
  assert.match(data.text, /\| NT-0001 \| An employee can apply for leave\. \| FEAT-01 .* \| PER-01 Employee \|/);
  assert.match(data.text, /\| PER-02 \| Manager \| Who leads a team \|/);
  for (const other of ['Nobody confirmed this', 'Data stays in India']) assert.ok(!data.text.includes(other), other);
  assert.match(data.text, /PLAN\nNone\n/);
  assert.match(data.text, /THIS PART\nThe plan of all journeys and screens\n/);
  assert.deepEqual(Object.keys(data.made_from.inputs).sort(), ['NT-0001', 'NT-0002', 'features', 'users']);
  assert.equal(data.characters, [...data.text].length);
  assert.ok(!data.text.includes('{{'));
});

test('RULE-DIS-31, RULE-DIS-40: the prompt of a journey has only its requirements, what it describes, and the screens of earlier journeys', async (t) => {
  const { plan, keep, readPrompt, good } = await planningOf(t);
  await plan();
  const first = (await good(readPrompt('UJ-02'))).data.text;
  assert.match(
    first,
    /THIS PART\nUJ-02 Decide about a request, PER-02, requirements NT-0002\nDescribes: SCR-03\nOnly adds to: SCR-01\n/,
  );
  assert.match(first, /SCR-01 My requests, described in UJ-01\nNot written yet\n/);
  await keep('UJ-01', journeyText());
  const { text, made_from } = (await good(readPrompt('UJ-02'))).data;
  assert.match(text, /SCR-01 My requests, described in UJ-01\nWhat it is for\.\n\| Field \|/);
  const own = text.slice(text.indexOf('CONFIRMED REQUIREMENTS FOR'), text.indexOf('SCREENS THAT ARE DESCRIBED'));
  assert.ok(own.includes('NT-0002') && !own.includes('NT-0001'));
  assert.deepEqual(Object.keys(made_from.inputs).sort(), ['NT-0002', 'plan', 'summary', 'users']);
});

test('GEN-09, RULE-DIS-40: a prompt has the rules of the packs for the UX of stage 1, and names their packs', async (t) => {
  const { readPrompt, good, saveProject } = await planningOf(t);
  const before = (await good(readPrompt('PLAN'))).data;
  saveProject({ customer: 'AISMITH', description: 'New words', packs: ['dpdp', 'wcag'] });
  const { text, packs } = (await good(readPrompt('PLAN'))).data;
  assert.ok(packs.includes('WCAG') && /WCAG-02 [^\n]+: /.test(text) && !before.text.includes('WCAG-02'));
});

test('RULE-DIS-25, RULE-DIS-14: without a confirmed business requirement there is no plan, and without a plan no journey', async (t) => {
  const { readPrompt, refused, readOne, all } = await planningOf(t, {
    requirements: [[technical('Data stays in India.')]],
  });
  const [status, code, message] = await refused(() => readPrompt('PLAN'));
  assert.deepEqual([status, code], [422, 'RULE-DIS-14']);
  assert.match(message, /^No business requirement is confirmed yet/);
  assert.equal((await readOne('UJ-01')).status, 404);
  assert.equal((await refused(() => readPrompt('UJ-01')))[0], 404);
  assert.deepEqual((await all()).can.draft, { ok: false, why: message });
});

test('RULE-DIS-26: the first plan says which journeys are new, and does not name itself', async (t) => {
  const { check, madeBy, good } = await planningOf(t);
  const given = { content: textAnswer(planText()), made_from: await madeBy('PLAN') };
  assert.deepEqual((await good(check('PLAN', given))).data.changes, [
    { chunk: 'UJ-01', change: 'new' },
    { chunk: 'UJ-02', change: 'new' },
  ]);
});

test('RULE-DIS-26, RULE-DIS-27: a journey that leaves the plan leaves the document, and comes back with its text', async (t) => {
  const { written, plan, states, check, madeBy, one, readOne, good } = await planningOf(t);
  await written();
  const without = [['NT-0002', 'Happens on paper']];
  const smaller = { journeys: [JOURNEYS[0]], screens: SCREENS.slice(0, 2), without };
  const made_from = await madeBy('PLAN');
  const say = async (given) =>
    (await good(check('PLAN', { content: textAnswer(planText(given)), made_from }))).data.changes;
  assert.deepEqual(await say(smaller), [{ chunk: 'UJ-02', change: 'leaves' }]);
  await plan(smaller);
  assert.deepEqual(await states(), ['PLAN draft', 'UJ-01 draft']);
  assert.equal((await readOne('UJ-02')).status, 404);
  assert.deepEqual(await say(), [{ chunk: 'UJ-02', change: 'comes_back' }]);
  await plan();
  const back = await one('UJ-02');
  assert.equal(back.text, SECOND);
  assert.equal(back.status, 'needs_regeneration');
});

test('RULE-DIS-26, GEN-06: with something validated another plan starts the next revision, and the check says it before', async (t) => {
  const { written, validate, found, plan, one, runs } = await planningOf(t);
  await written();
  const other = { journeys: [JOURNEYS[0], ['UJ-02', 'Say yes or no', ...JOURNEYS[1].slice(2)]] };
  const isSaid = (texts) => texts.some((text) => text.startsWith('Something is validated, so saving this plan starts'));
  assert.equal(isSaid(await found('PLAN', planText(other), 'warning')), false);
  validate('UJ-01');
  assert.equal(isSaid(await found('PLAN', planText(), 'warning')), false); // the same list
  assert.equal(isSaid(await found('PLAN', planText(other), 'warning')), true);
  await plan(other);
  const saved = await one('PLAN');
  assert.deepEqual([saved.seen.revision, saved.saves], ['r0.2', { update: 'r0.2', revision: 'r0.3', locked: false }]);
  assert.equal(runs.readChunk('SDC', 'RUN-001', DOCUMENT, 'UJ-01').status, 'validated'); // nothing about it changed
});

test('GEN-06: the save pair, a locked text, and a save that starts with r0.1', async (t) => {
  const { plan, keep, one, validate } = await planningOf(t);
  await plan({}, { as: 'revision' });
  assert.equal((await one('PLAN')).seen.revision, 'r0.1');
  await keep('UJ-01', journeyText());
  assert.deepEqual((await one('UJ-01')).saves, { update: 'r0.1', revision: 'r0.2', locked: false });
  validate('UJ-01');
  assert.deepEqual((await one('UJ-01')).saves, { update: 'r0.2', revision: 'r0.2', locked: true });
  await keep('UJ-01', journeyText({ wrong: [['Nothing is left', 'Ask the manager']] }));
  assert.equal((await one('UJ-01')).seen.revision, 'r0.2');
});

test('BR-DIS-02, AD-9: a save on something outdated is refused with who was faster, and a repeat writes nothing', async (t) => {
  const { plan, bodyFor, put, refused, everything, good } = await planningOf(t);
  await plan();
  const body = await bodyFor('UJ-01', journeyText());
  await good(put('UJ-01', body));
  const before = everything();
  await good(put('UJ-01', body)); // its answer was lost
  assert.deepEqual(everything(), before);
  const [status, code, message] = await refused(() =>
    put('UJ-01', { ...body, text: journeyText({ wrong: [['x', 'y']] }) }, { by: rajesh }),
  );
  assert.deepEqual([status, code], [409, 'changed']);
  assert.match(message, /^Tom .* in the meantime, so nothing was done/);
  // The plan too, with its list of chunks.
  const again = await bodyFor(
    'PLAN',
    planText({ journeys: [...JOURNEYS, ['UJ-03', 'Look', 'PER-01', 'NT-0001', 'SCR-01']] }),
  );
  await good(put('PLAN', again));
  const saved = everything();
  await good(put('PLAN', again));
  assert.deepEqual(everything(), saved);
});

test('RULE-DIS-02, RULE-DIS-46: nobody saves into an inactive run, and who only reads can read everything', async (t) => {
  const { written, started, bodyFor, put, refused, readOne, readPrompt, all } = await planningOf(t);
  await written();
  const body = await bodyFor('UJ-01', journeyText());
  const reader = (await readOne('UJ-01', { by: paul })).body;
  assert.deepEqual([reader.can.save.ok, reader.can.prompt.ok, reader.data.text], [false, false, journeyText()]);
  assert.equal((await refused(() => put('UJ-01', body, { by: paul })))[0], 403);
  assert.equal((await readOne('UJ-01', { by: elena })).status, 404); // she has no role in the project
  await started('Attempt 2', 'RUN-001');
  const [status, code] = await refused(() => put('UJ-01', body));
  assert.deepEqual([status, code], [422, 'RULE-RUN-07']);
  assert.equal((await refused(() => readPrompt('UJ-01')))[1], 'RULE-DIS-02');
  assert.equal((await all()).data.journeys.length, 2);
  assert.equal((await all()).can.draft.ok, false);
});

test('BR-DIS-13, RULE-DIS-38: saving repeats every check, also when the page is bypassed', async (t) => {
  const { plan, bodyFor, put, refused } = await planningOf(t);
  const wrong = planText({ journeys: [JOURNEYS[0]], screens: SCREENS.slice(0, 2) });
  const body = await bodyFor('PLAN', wrong);
  const [status, code, message] = await refused(() => put('PLAN', body));
  assert.deepEqual([status, code], [422, 'RULE-DIS-38']);
  assert.match(message, /NT-0002 is in no journey/);
  await plan();
  const ofJourney = await bodyFor('UJ-01', journeyText({ who: 'PER-02' }));
  assert.equal((await refused(() => put('UJ-01', ofJourney)))[1], 'RULE-DIS-38');
  const fine = await bodyFor('UJ-01', journeyText(), { questions: [{ section: '9', question: 'Who?', answer: '' }] });
  assert.equal((await refused(() => put('UJ-01', fine)))[1], 'unknown_section');
  const unknown = { ...fine, open_questions: [], made_from: { ...fine.made_from, template: 'r0.9' } };
  assert.equal((await refused(() => put('UJ-01', unknown)))[1], 'unknown_prompt');
  const empty = { ...unknown, made_from: { ...fine.made_from, inputs: {} } };
  assert.equal((await refused(() => put('UJ-01', empty)))[1], 'unknown_prompt');
});

test('RULE-DIS-12, AD-13: questions come back with the answer, and one that stays open is a record of the run', async (t) => {
  const { check, madeBy, keep, good, listQuestions, readPrompt } = await planningOf(t);
  const made_from = await madeBy('PLAN');
  const { data } = await good(check('PLAN', { content: textAnswer(planText(), [asked('§2')]), made_from }));
  assert.deepEqual(data.questions, [asked('2')]);
  await keep('PLAN', planText(), { questions: [{ section: '2', question: 'May it be changed?', answer: 'No' }] });
  const [question] = (await listQuestions()).body.data;
  assert.deepEqual(
    [question.document, question.chunk, question.section, question.answer],
    [DOCUMENT, 'PLAN', '2', 'No'],
  );
  assert.match((await good(readPrompt('UJ-01'))).data.text, /OQ-001, PLAN section 2, open: May it be changed\?\nNo\n/);
});

test('RULE-DIS-39: a correction by hand needs no new prompt, and keeps what the text was made with', async (t) => {
  const { written, one, put, check, good } = await planningOf(t);
  await written();
  const { seen, made_from } = await one('UJ-01');
  const text = journeyText({ wrong: [['The server is away', 'Try again']] });
  const { data } = await good(check('UJ-01', { kind: 'text', content: text, made_from }));
  assert.deepEqual(
    [data.text, data.questions, data.checks.filter(({ result }) => result !== 'passed')],
    [text, [], []],
  );
  const saved = (await good(put('UJ-01', { as: 'update', seen, text, made_from, open_questions: [] }))).data;
  assert.deepEqual([saved.text, saved.made_from], [text, made_from]);
});

test('RULE-USE-01: a pasted answer that could be read is counted once, and one of a correction or an unread one is not', async (t) => {
  const { plan, check, madeBy, good, database } = await planningOf(t);
  const count = () =>
    database
      .all(
        "SELECT activity_subtype AS subtype, activity_text AS text FROM usage WHERE use_case = 'Journeys and screens'",
      )
      .map((row) => ({ ...row }));
  const made_from = await madeBy('PLAN');
  await good(check('PLAN', { content: 'Some text', made_from }));
  await good(check('PLAN', { kind: 'text', content: planText(), made_from }));
  assert.deepEqual(count(), []);
  await good(check('PLAN', { content: textAnswer(planText()), made_from }));
  await good(check('PLAN', { content: textAnswer(planText()), made_from }));
  assert.deepEqual(count(), [{ subtype: 'Chunk PLAN', text: 'Journeys and screens chunk PLAN drafted' }]);
  await plan();
  await good(check('UJ-01', { content: textAnswer('x'), made_from: await madeBy('UJ-01') }));
  assert.equal(count()[1].subtype, 'Chunk UJ-01');
});

test('BR-DIS-07, BR-DIS-10: later stages get the journeys with what is missing as notices, also of an inactive run', async (t) => {
  const { plan, keep, discovery, started, agreed, all } = await planningOf(t);
  const noticesNow = () => discovery.journeysOf('SDC', 'RUN-001').notices.map(({ text }) => text);
  assert.deepEqual(noticesNow(), ['There is no plan of the journeys yet.']);
  await plan();
  await keep('UJ-01', journeyText());
  assert.deepEqual(noticesNow(), ['UJ-02 has no text yet.', 'SCR-01, SCR-02 and SCR-03 have no mockup yet.']);
  await agreed([AUDIT]);
  const missing = '1 confirmed requirement is in no journey yet: NT-0003. Draft the plan again.';
  assert.deepEqual(noticesNow(), [
    'PLAN needs regeneration.',
    'UJ-02 has no text yet.',
    'SCR-01, SCR-02 and SCR-03 have no mockup yet.',
    missing,
  ]);
  const { data } = await all();
  assert.deepEqual([data.not_planned, data.notices.at(-1).text], [['NT-0003'], missing]);
  await started('Attempt 2', 'RUN-001');
  const late = discovery.journeysOf('SDC', 'RUN-001');
  assert.deepEqual([late.journeys.length, late.screens[0].summary.journey], [2, 'UJ-01']);
});

test('RULE-DIS-29: a requirement without a journey is shown with its words and the reason', async (t) => {
  const { plan, all } = await planningOf(t, { requirements: [[LEAVE], [DECIDE], [AUDIT]] });
  await plan({ without: [['NT-0003', 'Happens in the background']] });
  const { data } = await all();
  assert.deepEqual(data.without_journey, [
    { requirement: 'NT-0003', text: 'It is known who decided, and when.', why: 'Happens in the background' },
  ]);
  assert.deepEqual(data.not_planned, []);
});

test('BR-RUN-06: the run page leads to the page of each part, and the file has them in the order of the plan', async (t) => {
  const { written, get } = await planningOf(t);
  await written();
  const document = (await get('/RUN-001')).body.data.documents.find(({ code }) => code === DOCUMENT);
  assert.deepEqual(
    document.chunks.map(({ page }) => page),
    ['PLAN', 'UJ-01', 'UJ-02'].map((chunk) => `#/projects/SDC/runs/RUN-001/journeys/${chunk}`),
  );
});
