// What follows from a change (BR-DIS-14, RULE-DIS-41 to 45), what a card says about it before (RULE-DIS-19), and answers to outdated words
// (RULE-DIS-05).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { definitionOf as stageDefinition } from '../../02_run/01_tests/stage.mjs';
import { business, elena, rajesh, technical, tom, VISION } from './place.mjs';
import {
  AUDIT,
  DECIDE,
  JOURNEYS,
  journeyText,
  LEAVE,
  MOCKUPS,
  planningOf,
  planText,
  SCREENS,
  SECOND,
  screenText,
  textAnswer,
} from './planning.mjs';

const DRAFTS = ['PLAN draft', 'UJ-01 draft', 'UJ-02 draft'];
/** Another wish that is translated into this. Gives its card. */
async function waiting(place, requirement) {
  const [id] = await place.say(['Something else']);
  await place.translate([{ expectation: id, understood: 'x', requirements: [requirement] }]);
  return (await place.open()).data.expectations.find((one) => one.id === id);
}

test('BR-DIS-05, RULE-DIS-19, RULE-DIS-41: a card names the plan and the journeys of the earlier text before, and exactly these are marked afterwards', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const card = await waiting(place, {
    ...LEAVE,
    action: 'replace',
    of: 'NT-0001',
    text: 'Leave can be taken in half days.',
  });
  assert.deepEqual(card.requirements[0].affects, ['PLAN', 'UJ-01']);
  assert.deepEqual(await place.states(), DRAFTS);
  await place.yes(card.id);
  const reason = 'NT-0003 replaced NT-0001 after this was drafted.';
  assert.deepEqual(await place.states(), [
    `PLAN needs_regeneration ${reason}`,
    `UJ-01 needs_regeneration ${reason}`,
    'UJ-02 draft',
  ]);
  assert.deepEqual((await place.one('UJ-01')).text, journeyText()); // RULE-DIS-45
  const after = (await place.open()).data.expectations.find((one) => one.id === card.id);
  assert.deepEqual(after.requirements[0].affects, []); // it is done
});

test('RULE-DIS-41: a new requirement marks only the plan, and one that is no longer wanted also its journeys', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const fresh = await waiting(place, AUDIT);
  assert.deepEqual(fresh.requirements[0].affects, ['PLAN']);
  await place.yes(fresh.id);
  assert.deepEqual(await place.states(), [
    'PLAN needs_regeneration NT-0003 was confirmed after this was drafted.',
    ...DRAFTS.slice(1),
  ]);
  await place.plan({ without: [['NT-0003', 'Happens in the background']] });
  const gone = await waiting(place, { action: 'end', of: 'NT-0002' });
  assert.deepEqual(gone.requirements[0].affects, ['PLAN', 'UJ-02']);
  await place.yes(gone.id);
  const reason = 'NT-0002 was ended after this was drafted.';
  assert.deepEqual(await place.states(), [
    `PLAN needs_regeneration ${reason}`,
    'UJ-01 draft',
    `UJ-02 needs_regeneration ${reason}`,
  ]);
});

test('RULE-DIS-41: a technical requirement, "already covered" and a declined feature mark nothing', async (t) => {
  const place = await planningOf(t);
  await place.written();
  for (const one of [technical('Data stays in India.'), { action: 'same', of: 'NT-0001' }]) {
    const card = await waiting(place, one);
    assert.deepEqual(card.requirements[0].affects, []);
    await place.yes(card.id);
  }
  place.withOwner();
  await waiting(place, business('Swap days.', { belongs_to: 'new' }));
  const decline = { version: 1, decision: 'decline', reason: 'Later' };
  await place.good(place.decide('NT-0003', decline, { by: elena }));
  assert.deepEqual(await place.states(), DRAFTS);
});

test('RULE-DIS-41, RULE-DIS-16: a confirmed new feature marks the plan, and what has no text is never marked', async (t) => {
  const place = await planningOf(t);
  place.withOwner();
  const before = await waiting(place, business('Swap days.', { belongs_to: 'new' }));
  assert.deepEqual(before.requirements[0].affects, []); // there is no plan
  await place.good(place.decide('NT-0003', { version: 1, decision: 'confirm', reason: '' }, { by: elena }));
  assert.deepEqual(await place.states(), ['PLAN not_started']);
  await place.plan({ without: [['NT-0003', 'Later']] });
  await waiting(place, business('Pay for days.', { belongs_to: 'new' }));
  await place.good(place.decide('NT-0004', { version: 1, decision: 'confirm', reason: '' }, { by: elena }));
  assert.deepEqual(await place.states(), [
    'PLAN needs_regeneration NT-0004 was confirmed after this was drafted.',
    ...['UJ-01 not_started', 'UJ-02 not_started'],
  ]);
});

test('RULE-DIS-28, RULE-DIS-25: while the plan gives a journey something that is replaced, its journeys wait, and then go on', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const body = await place.bodyFor('UJ-01', journeyText());
  const card = await waiting(place, {
    ...LEAVE,
    action: 'replace',
    of: 'NT-0001',
    text: 'Leave can be taken in half days.',
  });
  await place.yes(card.id);
  const first = /^The plan gives NT-0001 to this journey, which is not in force any more\. Draft the plan first\.$/;
  for (const work of [() => place.readPrompt('UJ-01'), () => place.put('UJ-01', body)]) {
    const [status, code, message] = await place.refused(work);
    assert.deepEqual([status, code], [422, 'RULE-DIS-28']);
    assert.match(message, first);
  }
  const page = (await place.readOne('UJ-01')).body;
  assert.match(page.can.prompt.why, first);
  const other = JOURNEYS.map((row) => row.map((cell) => cell.replace('NT-0001', 'NT-0003')));
  await place.plan({ journeys: other });
  assert.equal((await place.states())[0], 'PLAN draft'); // RULE-DIS-45
  await place.keep('UJ-01', journeyText().replaceAll('NT-0001', 'NT-0003'));
  assert.deepEqual(await place.states(), DRAFTS);
});

test('RULE-DIS-42: a journey needs regeneration when its title, person, requirements or screens change in the plan, and no other one does', async (t) => {
  const place = await planningOf(t, { requirements: [[LEAVE], [DECIDE], [AUDIT]] });
  const base = { without: [['NT-0003', 'Later']] };
  await place.plan(base);
  await place.keep('UJ-01', journeyText());
  await place.keep('UJ-02', SECOND);
  const marked = [
    'PLAN draft',
    'UJ-01 draft',
    'UJ-02 needs_regeneration The plan of UJ-02 changed after this was drafted.',
  ];
  const second = (change) => ({ journeys: [JOURNEYS[0], JOURNEYS[1].map((cell, index) => change[index] ?? cell)] });
  const tries = {
    title: { ...base, ...second({ 1: 'Say yes or no' }) },
    person: { ...base, ...second({ 2: 'PER-01' }) },
    requirements: second({ 3: 'NT-0002, NT-0003' }),
    screens: { ...base, ...second({ 4: 'SCR-01, SCR-02, SCR-03' }) },
  };
  for (const [name, given] of Object.entries(tries)) {
    const made_from = await place.madeBy('PLAN');
    const { data } = await place.good(place.check('PLAN', { content: textAnswer(planText(given)), made_from }));
    assert.deepEqual(data.changes, [{ chunk: 'UJ-02', change: 'needs_regeneration' }], name); // said before
    await place.plan(given);
    assert.deepEqual(await place.states(), marked, name);
    await place.plan(base);
    await place.keep('UJ-02', SECOND);
    assert.deepEqual(await place.states(), DRAFTS, name);
  }
  // What a screen is for, another order and the third table say nothing about a journey.
  const screens = SCREENS.map(([id, name]) => [id, name, 'In other words']);
  await place.plan({ journeys: [...JOURNEYS].reverse(), screens, without: [['NT-0003', 'For another reason']] });
  assert.equal((await place.states()).includes('UJ-02 draft'), false); // it describes SCR-01 now, because it is the first
  await place.plan(base);
  await place.keep('UJ-01', journeyText());
  await place.keep('UJ-02', SECOND);
  await place.plan({ screens, without: [['NT-0003', 'For another reason']] });
  assert.deepEqual(await place.states(), DRAFTS);
});

test('RULE-DIS-42, RULE-DIS-44: another name or UX summary of a screen marks its mockup, and a change of a step alone marks none', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const { runs, person } = place;
  const screens = SCREENS.map(([code, title]) => ({ code, title }));
  // As story 56 will save a mockup.
  const mockup = (chunk) =>
    runs.change((transaction) => {
      const now = runs.readChunk('SDC', 'RUN-001', MOCKUPS, chunk);
      const given = {
        ...{ run: 'RUN-001', document: MOCKUPS, chunk, text: 'A mockup', as: 'update', chunks: screens },
        seen: now && { revision: now.revision, version: now.version },
        built_with: runs.configurationMarks('SDC'),
        definition: stageDefinition({ type: 'mockups', title: 'Mockups', stage: 1, position: 2, chunks: screens }),
      };
      runs.saveChunk(transaction, { ...person(tom), role: 'Team member' }, 'SDC', given);
    });
  for (const { code } of screens) mockup(code);
  const marked = () =>
    runs
      .chunkStates('SDC', 'RUN-001', MOCKUPS)
      .flatMap((one) => (one.status === 'draft' ? [] : [`${one.chunk} ${one.reason}`]));
  await place.keep('UJ-01', journeyText({ wrong: [['Another thing', 'Is said']] }));
  assert.deepEqual(marked(), []);
  const more = journeyText({
    screens: [screenText('SCR-01'), screenText('SCR-02', { fields: [['Last day', 'Date', 'Yes', 'The person']] })],
  });
  const made_from = await place.madeBy('UJ-01');
  const { data } = await place.good(place.check('UJ-01', { content: textAnswer(more), made_from }));
  assert.deepEqual(data.changes, [{ chunk: 'SCR-02', change: 'needs_regeneration' }]);
  await place.keep('UJ-01', more);
  assert.deepEqual(marked(), ['SCR-02 The UX summary of SCR-02 changed after this was drafted.']);
  // An addition of another journey counts too, and so does a name.
  const addition = screenText('SCR-01', {
    name: 'In addition',
    fields: null,
    actions: [['Decide', 'PER-02', 'SCR-03']],
  });
  await place.keep('UJ-02', SECOND.replace(screenText('SCR-01', { name: 'In addition', fields: null }), addition));
  await place.plan({ screens: SCREENS.map((row, at) => (at === 2 ? [row[0], 'Say yes or no', row[2]] : row)) });
  assert.deepEqual(
    marked().map((one) => one.slice(0, 6)),
    ['SCR-01', 'SCR-02', 'SCR-03'],
  );
  // A screen that leaves the plan takes its mockup along, and the page is told before.
  const smaller = { journeys: [JOURNEYS[0]], screens: SCREENS.slice(0, 2), without: [['NT-0002', 'On paper']] };
  const asking = { content: textAnswer(planText(smaller)), made_from: await place.madeBy('PLAN') };
  const { changes } = (await place.good(place.check('PLAN', asking))).data;
  assert.ok(changes.some(({ chunk, change }) => chunk === 'SCR-03' && change === 'leaves'));
  await place.plan(smaller);
  assert.equal(runs.chunkStates('SDC', 'RUN-001', MOCKUPS).length, 2);
});

test('RULE-DIS-43: another name of a user or feature in the vision marks the plan that was made with it, and nothing else does', async (t) => {
  const place = await planningOf(t);
  await place.written();
  await place.draft('C', { text: VISION.replace('Who leads a team', 'Who leads people') }); // not the name
  await place.draft('B');
  assert.deepEqual(await place.states(), DRAFTS);
  await place.draft('C', { text: VISION.replace('| PER-02 | Manager |', '| PER-02 | Team lead |') });
  const users = 'PLAN needs_regeneration The users of the vision changed after this was drafted.';
  assert.deepEqual(await place.states(), [users, ...DRAFTS.slice(1)]);
  // Requirements stay confirmed (RULE-DIS-43). The plan can be saved again and then counts.
  assert.equal((await place.open()).data.count.confirmed, 2);
  await place.plan();
  assert.deepEqual(await place.states(), DRAFTS);
  await place.draft('C', {
    text: VISION.replace('| FEAT-02 | Approve leave |', '| FEAT-02 | Say yes or no |').replace('Manager', 'Boss'),
  });
  assert.match((await place.states())[0], /The users and features of the vision changed after this was drafted\.$/);
});

test('RULE-DIS-28: a user that the vision does not have any more is named, and the journey waits for the plan', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const text = VISION.split('\n')
    .filter((line) => !line.startsWith('| PER-02 |'))
    .join('\n')
    .replaceAll('PER-02', 'PER-01');
  await place.draft('C', { text });
  const [, code, message] = await place.refused(() => place.readPrompt('UJ-02'));
  assert.equal(code, 'RULE-DIS-28');
  assert.match(message, /^The plan names PER-02 for this journey, and the vision does not have this user any more/);
});

test('RULE-DIS-12: an answer about a part is in its next prompt, and only there', async (t) => {
  const place = await planningOf(t);
  await place.plan();
  const first = { question: 'May it be changed?', answer: 'No.\nNever.' };
  const { data } = await place.answers('UJ-01', [first]);
  assert.deepEqual([data.answers, data.answers_version], [[first], 1]);
  const { text, made_from } = (await place.good(place.readPrompt('UJ-01'))).data;
  assert.match(text, /ANSWERED ALREADY\nQuestion: May it be changed\?\nAnswer: No\.\n> Never\.\n/);
  assert.ok('answers' in made_from.inputs);
  assert.match((await place.good(place.readPrompt('UJ-02'))).data.text, /ANSWERED ALREADY\nNone\n/);
  // Saving the text keeps the answers and their version.
  await place.keep('UJ-01', journeyText());
  const saved = await place.one('UJ-01');
  assert.deepEqual([saved.answers, saved.answers_version, saved.notices], [[first], 1, []]);
  await place.answers('UJ-01', [first, { question: 'Who is told?', answer: 'The manager' }]);
  const later = await place.one('UJ-01');
  assert.deepEqual([later.status, later.notices.map(({ kind }) => kind)], ['draft', ['info']]); // it marks no text
});

test('RULE-DIS-05, S03-4: answers about a part are never lost: a conflict names who was faster, and a repeat writes nothing', async (t) => {
  const { putAnswers, good, refused, everything } = await planningOf(t);
  const body = { version: 0, answers: [{ question: 'Who?', answer: 'We' }] };
  await good(putAnswers('PLAN', body)); // before the plan has a text
  const before = everything();
  await good(putAnswers('PLAN', body));
  assert.deepEqual(everything(), before);
  const [status, , message] = await refused(() => putAnswers('PLAN', { ...body, answers: [] }, { by: rajesh }));
  assert.equal(status, 409);
  assert.match(message, /^Tom .* changed the answers about PLAN in the meantime, so nothing was saved\.$/);
  const empty = await refused(() => putAnswers('PLAN', { version: 1, answers: [{ question: '–', answer: ' ' }] }));
  assert.deepEqual([empty[0], Object.keys(empty[3])], [400, ['answers.0.question', 'answers.0.answer']]);
  assert.equal((await refused(() => putAnswers('UJ-07', { version: 0, answers: [] })))[0], 404);
  assert.equal((await refused(() => putAnswers('SCR-01', { version: 0, answers: [] })))[0], 404); // with the mockups
});

test('RULE-DIS-05: an answer to other words is refused: answers about the part changed since the prompt', async (t) => {
  const place = await planningOf(t);
  await place.plan();
  const made_from = await place.madeBy('UJ-01');
  const body = await place.bodyFor('UJ-01', journeyText(), { made_from });
  await place.answers('UJ-01', [{ question: 'Who?', answer: 'We' }], { by: rajesh });
  const text = 'The answers about UJ-01 changed since this prompt was made. Make the prompt again.';
  assert.deepEqual(await place.found('UJ-01', journeyText(), 'blocking', { made_from }), [text]);
  const [status, code, message] = await place.refused(() => place.put('UJ-01', body));
  assert.deepEqual([status, code], [409, 'changed']);
  assert.match(message, /^Rajesh V changed the answers about UJ-01 in the meantime, so nothing was saved\.$/);
  await place.keep('UJ-01', journeyText()); // with a prompt of now
});

test('RULE-DIS-05: the answer is also one to other words when an earlier journey says something else about a screen', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const body = await place.bodyFor('UJ-02', SECOND);
  const step = journeyText({ wrong: [['Another thing', 'Is said']] });
  await place.keep('UJ-01', step); // nothing about a screen
  await place.good(place.check('UJ-02', { content: textAnswer(SECOND), made_from: body.made_from }));
  assert.deepEqual(await place.found('UJ-02', SECOND, 'blocking', { made_from: body.made_from }), []);
  await place.keep(
    'UJ-01',
    journeyText({ screens: [screenText('SCR-01', { purpose: 'For all lists.' }), screenText('SCR-02')] }),
  );
  const asking = { ...body.made_from, inputs: { ...body.made_from.inputs, answers: '0'.repeat(64) } };
  const two = await place.found('UJ-02', SECOND, 'blocking', { made_from: asking });
  assert.equal(two.length, 2);
  const [status, , message] = await place.refused(() => place.put('UJ-02', body));
  assert.equal(status, 409);
  assert.match(message, /^What an earlier journey says about a screen of UJ-02 changed since this prompt was made\./);
});

test('RULE-DIS-39 wins over RULE-DIS-05: a correction of the saved text stays possible after another answer, and says so', async (t) => {
  const place = await planningOf(t);
  await place.written();
  await place.answers('UJ-01', [{ question: 'Who?', answer: 'We' }]);
  const { seen, made_from } = await place.one('UJ-01');
  const text = journeyText({ wrong: [['By hand', 'Corrected']] });
  const warned = await place.good(place.check('UJ-01', { kind: 'text', content: text, made_from }));
  assert.deepEqual(
    warned.data.checks.filter(({ result }) => result !== 'passed'),
    [{ result: 'warning', text: 'The answers about UJ-01 changed since the prompt of this text was made.' }],
  );
  await place.good(place.put('UJ-01', { as: 'update', seen, text, made_from, open_questions: [] }));
  // The same as a pasted answer is one to other words.
  const pasted = await place.found('UJ-01', text, 'blocking', { made_from });
  assert.equal(pasted.length, 1);
});

test('the design wins over RULE-DIS-05: another requirement, vision or plan since the prompt is a warning, as far as the text still fits', async (t) => {
  const place = await planningOf(t);
  await place.plan();
  const made_from = await place.madeBy('UJ-01');
  await place.draft('C', { text: VISION.replace('| PER-02 | Manager |', '| PER-02 | Team lead |') });
  await place.plan({ journeys: [['UJ-01', 'Ask for leave', ...JOURNEYS[0].slice(2)], JOURNEYS[1]] });
  const since = 'changed since the prompt of this text was made.';
  const warned = await place.found('UJ-01', journeyText(), 'warning', { made_from });
  assert.deepEqual(warned, [`The users of the vision ${since}`, `The plan of this journey ${since}`]);
  await place.keep('UJ-01', journeyText(), { made_from });
  const { notices, status } = await place.one('UJ-01');
  assert.deepEqual([status, notices.map(({ text }) => text)], ['draft', warned]);
  // For the plan a requirement more is missing in it, so it is blocking for another reason.
  const ofPlan = await place.madeBy('PLAN');
  await place.agreed([AUDIT]);
  assert.deepEqual(await place.found('PLAN', planText(), 'blocking', { made_from: ofPlan }), [
    'NT-0003 is in no journey. Add it to one, or to section 3 with a reason.',
  ]);
});

test('BR-DIS-07: a later stage hears inside the change which requirements are new, replaced or ended, and can stop it', async (t) => {
  const place = await planningOf(t);
  const heard = [];
  place.discovery.onRequirementChange((transaction, change) => {
    assert.ok(transaction);
    heard.push(change);
  });
  const where = { code: 'SDC', run: 'RUN-001' };
  const card = await waiting(place, { ...LEAVE, action: 'replace', of: 'NT-0001', text: 'Half days too.' });
  await place.yes(card.id);
  await place.yes((await waiting(place, technical('Data stays in India.'))).id);
  await place.yes((await waiting(place, { action: 'end', of: 'NT-0002' })).id);
  await place.yes((await waiting(place, { action: 'same', of: 'NT-0003' })).id);
  assert.deepEqual(heard, [
    { ...where, confirmed: ['NT-0003'], replaced: [{ from: 'NT-0001', to: 'NT-0003' }], ended: [] },
    { ...where, confirmed: ['T-0001'], replaced: [], ended: [] },
    { ...where, confirmed: [], replaced: [], ended: ['NT-0002'] },
  ]);
  place.discovery.onRequirementChange(() => {
    throw new Error('the later stage is broken');
  });
  const last = await waiting(place, AUDIT);
  const before = place.everything();
  assert.equal((await place.confirm(last.id, place.shownIn(last))).status, 500);
  assert.deepEqual(place.everything(), before);
});

test('RULE-DIS-39: a plan that was just saved is not outdated, and a correction of it has no warning', async (t) => {
  const place = await planningOf(t);
  for (const purpose of ['See what was asked for', 'See all requests']) {
    await place.plan({ screens: [['SCR-01', 'My requests', purpose], ...SCREENS.slice(1)] });
    const { text, made_from, notices } = await place.one('PLAN');
    assert.deepEqual(notices, []);
    const { data } = await place.good(place.check('PLAN', { kind: 'text', content: text, made_from }));
    assert.deepEqual(
      data.checks.filter(({ result }) => result !== 'passed'),
      [],
    );
  }
});

test('S03-4: the repeat of a journey is known after another summary, other answers and another place in the plan', async (t) => {
  const changes = {
    summary: (place) =>
      place.keep('UJ-01', journeyText({ screens: [screenText('SCR-01', { purpose: 'All.' }), screenText('SCR-02')] }), {
        by: rajesh,
      }),
    answers: (place) => place.answers('UJ-02', [{ question: 'Who?', answer: 'We' }], { by: rajesh }),
    place: async (place) => {
      const third = ['UJ-03', 'Look', 'PER-01', 'NT-0001', 'SCR-01'];
      await place.plan({ journeys: [JOURNEYS[0], third, JOURNEYS[1]] }, { by: rajesh });
    },
  };
  for (const [name, change] of Object.entries(changes)) {
    const place = await planningOf(t);
    await place.plan();
    await place.keep('UJ-01', journeyText());
    const body = await place.bodyFor('UJ-02', SECOND);
    await place.good(place.put('UJ-02', body));
    await change(place);
    const before = place.everything();
    assert.equal((await place.put('UJ-02', body)).status, 200, name);
    assert.deepEqual(place.everything(), before, name);
  }
});

test('RULE-DIS-42: another name of a screen that an earlier journey describes is a change of the plan, and only a warning', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const made_from = await place.madeBy('UJ-02');
  await place.plan({ screens: [['SCR-01', 'All requests', 'x'], ...SCREENS.slice(1)] });
  assert.deepEqual(await place.found('UJ-02', SECOND, 'blocking', { made_from }), []);
  assert.deepEqual(await place.found('UJ-02', SECOND, 'warning', { made_from }), [
    'The plan of this journey changed since the prompt of this text was made.',
  ]);
});

test('RULE-DIS-05, S03-4: who changed the answers stays known when somebody else saves the text', async (t) => {
  const place = await planningOf(t);
  await place.plan();
  const made_from = await place.madeBy('UJ-01');
  const old = await place.bodyFor('UJ-01', journeyText({ wrong: [['x', 'y']] }), { made_from });
  const body = { version: 0, answers: [{ question: 'Who?', answer: 'We' }] };
  await place.good(place.putAnswers('UJ-01', body)); // Tom
  await place.keep('UJ-01', journeyText(), { by: rajesh });
  await place.good(place.putAnswers('UJ-01', body)); // the repeat
  const [status, , message] = await place.refused(() => place.put('UJ-01', old, { by: rajesh }));
  assert.equal(status, 409);
  assert.match(message, /^Tom .* changed the answers about UJ-01/);
});

test('RULE-DIS-39: "Keep my text" can be saved after a colleague drafted again with other answers', async (t) => {
  const place = await planningOf(t);
  await place.written();
  const { made_from } = await place.one('UJ-01');
  await place.answers('UJ-01', [{ question: 'Who?', answer: 'We' }], { by: rajesh });
  await place.keep('UJ-01', journeyText({ wrong: [['Of Rajesh', 'x']] }), { by: rajesh });
  const { seen } = await place.one('UJ-01'); // the person saw both texts
  const text = journeyText({ wrong: [['Of Tom', 'x']] });
  const { data } = await place.good(place.put('UJ-01', { as: 'update', seen, text, made_from, open_questions: [] }));
  assert.equal(data.text, text);
});
