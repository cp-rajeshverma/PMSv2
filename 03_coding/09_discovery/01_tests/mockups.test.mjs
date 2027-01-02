// The mockups of a run (BR-DIS-11, BR-DIS-12): the prompt, the checks, the save, the page in the frame, and what makes one outdated.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostilePages } from './hostile.mjs';
import { askedAbout, CODE, journeyWith, mockupAnswer, mockupsOf, mockupText } from './mockups.mjs';
import { elena, paul, rajesh } from './place.mjs';
import { JOURNEYS, journeyText, MOCKUPS, SCREENS, screenText, textAnswer } from './planning.mjs';

const ONE_ACTION = [
  ['Send', 'PER-01', 'SCR-01'],
  ['Cancel', 'PER-01', 'Stays'],
];
const FIELDS = [
  ['First day', 'Date', 'Yes', 'The person'],
  ['Days left', 'Text', 'Shown', 'The application'],
];

test('BR-DIS-11, RULE-DIS-33: each screen has its mockup, made from its UX summary and the additions of other journeys', async (t) => {
  const { keepMockup, mockup, mockupPrompt, good, all, mockupStates, runs } = await mockupsOf(t);
  const empty = await mockup('SCR-01');
  assert.deepEqual([empty.status, empty.text, empty.seen, empty.next], ['not_started', null, null, 'SCR-02']);
  assert.deepEqual([empty.document, empty.name], [MOCKUPS, 'My requests']);
  assert.deepEqual(empty.before, { chunk: 'UJ-01', status: 'draft' }); // GEN-11
  const { text, made_from, characters } = (await good(mockupPrompt('SCR-01'))).data;
  assert.match(text, /THIS SCREEN\n### SCR-01 My requests\n\nWhat it is for\./);
  assert.match(text, /### SCR-01 In addition, for UJ-02\n/);
  assert.match(text, /\| First day \| Date \| Yes \| The person \|/);
  assert.match(text, /\| Close \| PER-01 \| Stays \|/);
  assert.match(text, /\*\*States:\*\* Loading/);
  // The requirements of every journey that uses it.
  const own = text.slice(text.indexOf('REQUIREMENTS OF ITS'), text.indexOf('ANSWERED ALREADY'));
  assert.ok(own.includes('NT-0001') && own.includes('NT-0002'));
  assert.deepEqual(Object.keys(made_from.inputs).sort(), ['NT-0001', 'NT-0002', 'summary']);
  assert.equal(characters, [...text].length);
  assert.ok(!text.includes('{{'));
  // Only its own: SCR-02 belongs to UJ-01 alone.
  const second = (await good(mockupPrompt('SCR-02'))).data;
  assert.ok(!second.text.includes('NT-0002') && !second.text.includes('In addition, for'));

  const saved = await keepMockup('SCR-02');
  assert.deepEqual([saved.status, saved.seen.revision, saved.text], ['draft', 'r0.1', mockupText(CODE)]);
  assert.deepEqual(mockupStates(), ['SCR-01 not_started', 'SCR-02 draft', 'SCR-03 not_started']);
  const { data } = await all();
  assert.deepEqual(data.documents.mockups, { code: MOCKUPS, revision: 'r0.1' });
  assert.deepEqual(
    data.screens.map((one) => one.mockup.status),
    ['not_started', 'draft', 'not_started'],
  );
  const document = runs.readDocument('SDC', 'RUN-001', MOCKUPS).data;
  assert.deepEqual([document.title, document.chunks.length], ['Mockups', 3]);
});

test('RULE-DIS-34: the prompt names everything that a mockup can have, as the check knows it', async (t) => {
  const { mockupPrompt, good } = await mockupsOf(t);
  const { text } = (await good(mockupPrompt('SCR-02'))).data;
  assert.match(text, /\nElements: h1 h2 h3 h4 p ul /);
  assert.match(text, /\nAttributes: class id for type /);
  assert.match(text, /\nClasses: main hint tick row two card tag notice ok warn bad picture\n/);
  assert.match(text, /\nTypes of "input": text number date /);
});

test('RULE-DIS-25: a mockup is drafted after the journey that describes its screen has a text', async (t) => {
  const { plan, keep, readMockup, mockupPrompt, refused, putMockup, mockupBody, mockup, page } = await mockupsOf(t, {
    isWritten: false,
  });
  assert.equal((await readMockup('SCR-01')).status, 404); // no plan yet
  await plan();
  const why = 'UJ-01 describes SCR-02 and has no text yet. Draft UJ-01 first.';
  assert.deepEqual((await refused(() => mockupPrompt('SCR-02'))).slice(0, 3), [422, 'RULE-DIS-25', why]);
  assert.deepEqual((await readMockup('SCR-02')).body.can, { prompt: { ok: false, why }, save: { ok: false, why } });
  assert.equal((await readMockup('SCR-04')).status, 404);
  await keep('UJ-01', journeyText());
  const body = await mockupBody('SCR-02');
  // The plan gives a new screen to a journey that was written before.
  await plan({
    journeys: [['UJ-01', 'Apply for leave', 'PER-01', 'NT-0001', 'SCR-01, SCR-02, SCR-04'], JOURNEYS[1]],
    screens: [...SCREENS, ['SCR-04', 'Balance', 'See the days']],
  });
  const other = (await refused(() => mockupPrompt('SCR-04')))[2];
  assert.equal(other, 'UJ-01 does not describe SCR-04 yet. Draft UJ-01 again first.');
  assert.equal((await putMockup('SCR-02', body)).status, 200);
  assert.equal((await mockup('SCR-02')).text, body.text);
  assert.match((await page('SCR-04')).body, /There is no mockup of SCR-04 yet\./);
});

test('BR-DIS-13, RULE-DIS-13, RULE-DIS-34, RULE-DIS-38: what does more than show is refused, also when the page is bypassed', async (t) => {
  const { look, refused, putMockup, mockupBody, checkMockup, madeForMockup, good } = await mockupsOf(t);
  const body = await mockupBody('SCR-02');
  for (const [name, code] of Object.entries(hostilePages('https://out.example.net'))) {
    const { blocking, save, data } = await look('SCR-02', code);
    assert.ok(blocking.length > 0 && !save && data.preview === null, name);
    const [status, rule] = await refused(() => putMockup('SCR-02', { ...body, text: mockupText(code) }));
    assert.deepEqual([status, rule], [422, 'RULE-DIS-38'], name);
  }
  const made_from = await madeForMockup('SCR-02');
  const half = (await good(checkMockup('SCR-02', { content: mockupAnswer().slice(0, 120), made_from }))).data;
  assert.match(half.checks[0].text, /^The answer is not complete\./);
  assert.deepEqual([half.text, half.preview], ['', null]);
});

test('RULE-DIS-36, RULE-DIS-37: a field or an action that is missing, a field without a label and a real email address are warnings', async (t) => {
  const { look, keep } = await mockupsOf(t);
  await keep('UJ-01', journeyWith({ fields: FIELDS, actions: ONE_ACTION }));
  const good = `<p>Days left: 12</p><label>First day <input type="date"></label><button>Send</button><button>Cancel</button>`;
  const fine = await look('SCR-02', good);
  assert.deepEqual([fine.blocking, fine.warning], [[], []]);
  assert.deepEqual(fine.passed, [
    'It only shows: nothing in it can run, be loaded or be sent.',
    'All 2 fields and 2 actions of the UX summary are there.',
  ]);
  const poor = await look(
    'SCR-02',
    '<p>Resending</p><label>First day <input></label>\n<input value="meera@company.com">',
  );
  assert.deepEqual(poor.blocking, []);
  assert.ok(poor.save);
  assert.deepEqual(poor.warning, [
    'The field "Days left" of the UX summary is not there.',
    'The actions "Send" and "Cancel" of the UX summary are not there.',
    'The field "input" in line 2 of the code has no label. People and screen readers do not know what it is for.',
    '"meera@company.com" is no invented email address. Use one that ends with example.com.',
  ]);
  const people = await look('SCR-02', `${good}<p>a@example.com b@mail.example.org c@example.net d@myexample.com</p>`);
  assert.deepEqual(people.warning, [
    '"d@myexample.com" is no invented email address. Use one that ends with example.com.',
  ]);
  const named = await look('SCR-02', `${good}<p>Made with ChatGPT (assumed)</p>`);
  assert.equal(named.warning.length, 2);
  // In words also for one of each, and when there is no field.
  await keep('UJ-01', journeyWith());
  const one = await look('SCR-02', CODE);
  assert.equal(one.passed[1], '1 field and 1 action of the UX summary are there.');
  await keep('UJ-01', journeyWith({ fields: null }));
  assert.equal((await look('SCR-02', CODE)).passed[1], '1 action of the UX summary is there.');
  await keep('UJ-01', journeyWith({ fields: FIELDS, actions: ONE_ACTION }));
  // With a mistake in the code, what could be read is still judged.
  const both = await look('SCR-02', `${good}<script>x</script>`);
  assert.deepEqual([both.blocking.length, both.passed.length], [1, 1]);
});

test('S07-1: a text that is too long is refused without reading its code', async (t) => {
  const { look } = await mockupsOf(t);
  const { blocking, passed, data } = await look('SCR-02', '<p>x</p>'.repeat(10_000));
  assert.deepEqual([blocking.length, passed, data.preview], [1, [], null]);
  assert.match(blocking[0], /It can have up to 60,000\.$/);
});

test('GEN-05, RULE-DIS-12: a question about a mockup has no section, and stays open or gets its answer for the next prompt', async (t) => {
  const { checkMockup, madeForMockup, good, keepMockup, putAnswers, mockupPrompt, mockup, runs } = await mockupsOf(t);
  const made_from = await madeForMockup('SCR-02');
  const { data } = await good(checkMockup('SCR-02', { content: mockupAnswer(CODE, [askedAbout()]), made_from }));
  assert.deepEqual(data.questions, [askedAbout()]);
  await keepMockup('SCR-02', undefined, {
    questions: [{ section: '', question: 'Is half a day possible?', answer: 'Yes' }],
  });
  const [open] = runs.questionsOf('SDC', 'RUN-001', MOCKUPS);
  assert.deepEqual([open.chunk, open.section, open.text], ['SCR-02', '', 'Is half a day possible?']);
  assert.match((await good(mockupPrompt('SCR-02'))).data.text, /, SCR-02, open: Is half a day possible\?\nYes/);
  const answers = [{ question: 'How many days?', answer: 'Thirty' }];
  const saved = (await good(putAnswers('SCR-02', { version: 0, answers }))).data;
  assert.deepEqual([saved.chunk, saved.answers, saved.answers_version], ['SCR-02', answers, 1]);
  assert.match((await good(mockupPrompt('SCR-02'))).data.text, /Question: How many days\?\nAnswer: Thirty/);
  assert.ok(!(await good(mockupPrompt('SCR-01'))).data.text.includes('Thirty'));
  assert.equal((await mockup('SCR-02')).notices.at(-1).kind, 'info');
});

test('RULE-DIS-05: an answer to other answers is refused, and another UX summary is a warning, because "Needs regeneration" follows it', async (t) => {
  const { madeForMockup, good, putAnswers, putMockup, mockupBody, refused, look, keep, keepMockup } =
    await mockupsOf(t);
  const made_from = await madeForMockup('SCR-02');
  await keep('UJ-01', journeyWith({ states: 'Sending failed' }));
  const other = await look('SCR-02', CODE, { made_from });
  assert.deepEqual([other.blocking, other.save], [[], true]);
  assert.deepEqual(other.warning, ['The UX summary of SCR-02 changed since the prompt of this text was made.']);
  const body = await mockupBody('SCR-02');
  await good(putAnswers('SCR-02', { version: 0, answers: [{ question: 'Who?', answer: 'We' }] }, { by: rajesh }));
  const old = await look('SCR-02', CODE, { made_from: body.made_from });
  assert.deepEqual(old.blocking, [
    'The answers about SCR-02 changed since this prompt was made. Make the prompt again.',
  ]);
  assert.ok(old.data.preview); // it can be looked at all the same: it only shows
  const [status, code, message] = await refused(() => putMockup('SCR-02', body));
  assert.deepEqual([status, code], [409, 'changed']);
  assert.match(message, /^Rajesh V changed the answers about SCR-02 in the meantime/);
  await keepMockup('SCR-02');
});

test('BR-DIS-14, RULE-DIS-44, RULE-DIS-45: another UX summary marks exactly its mockup, before the save it is said, and saving again ends it', async (t) => {
  const { keepMockup, keep, check, good, mockupStates, madeBy, mockup, putMockup } = await mockupsOf(t);
  for (const screen of ['SCR-01', 'SCR-02', 'SCR-03']) await keepMockup(screen);
  const text = journeyWith({ states: 'Sending failed' });
  const { data } = await good(check('UJ-01', { content: textAnswer(text), made_from: await madeBy('UJ-01') }));
  assert.deepEqual(data.changes, [{ chunk: 'SCR-02', change: 'needs_regeneration' }]);
  await keep('UJ-01', text);
  const reason = 'The UX summary of SCR-02 changed after this was drafted.';
  assert.deepEqual(mockupStates(), ['SCR-01 draft', `SCR-02 needs_regeneration ${reason}`, 'SCR-03 draft']);
  const marked = await mockup('SCR-02');
  assert.deepEqual([marked.text, marked.reason], [mockupText(CODE), reason]);
  // RULE-DIS-39: the same text again, when it is still right. It keeps what it was made with.
  const again = { as: 'update', seen: marked.seen, text: marked.text, made_from: marked.made_from, open_questions: [] };
  const saved = (await good(putMockup('SCR-02', again))).data;
  assert.deepEqual([saved.status, saved.made_from], ['draft', marked.made_from]);
  assert.deepEqual(
    saved.notices.map((one) => one.text),
    ['The UX summary of SCR-02 changed since the prompt of this text was made.'],
  );
});

test('RULE-DIS-26: a screen that leaves the plan takes its mockup along, and its text comes back with the same id', async (t) => {
  const { keepMockup, plan, mockupStates, readMockup, mockup, page } = await mockupsOf(t);
  await keepMockup('SCR-03');
  const smaller = {
    journeys: [JOURNEYS[0], ['UJ-02', 'Decide about a request', 'PER-02', 'NT-0002', 'SCR-01']],
    screens: SCREENS.slice(0, 2),
  };
  await plan(smaller);
  assert.deepEqual(mockupStates(), ['SCR-01 not_started', 'SCR-02 not_started']);
  assert.equal((await readMockup('SCR-03')).status, 404);
  assert.equal((await page('SCR-03')).statusCode, 404);
  await plan();
  const back = await mockup('SCR-03');
  assert.deepEqual([back.status, back.text], ['needs_regeneration', mockupText(CODE)]);
});

test('BR-DIS-02, RULE-DIS-05, S03-4: a conflict names who was faster, a repeat writes nothing, and a validated mockup starts a new revision', async (t) => {
  const { keepMockup, mockupBody, putMockup, refused, good, everything, validate, mockup, entries } =
    await mockupsOf(t);
  const body = await mockupBody('SCR-02');
  await good(putMockup('SCR-02', body));
  const before = everything();
  await good(putMockup('SCR-02', body));
  assert.deepEqual(everything(), before);
  const [status, , message] = await refused(() => putMockup('SCR-02', body, { by: rajesh }));
  assert.equal(status, 409);
  assert.match(message, /saved this document for the first time in the meantime/);
  validate('SCR-02', MOCKUPS);
  assert.deepEqual((await mockup('SCR-02')).saves, { update: 'r0.2', revision: 'r0.2', locked: true });
  const next = await keepMockup('SCR-02', mockupText(`${CODE}<p>More</p>`), { by: rajesh });
  assert.equal(next.seen.revision, 'r0.2');
  assert.equal(entries().at(-1).text, 'saved Mockups chunk SCR-02 as the new revision r0.2'); // BR-DIS-17
  assert.deepEqual([(await refused(() => putMockup('SCR-02', { ...body, text: ' ' })))[0]], [400]);
  const wrong = { ...(await mockupBody('SCR-01')), open_questions: [{ section: '1', question: 'x?', answer: '' }] };
  assert.equal((await refused(() => putMockup('SCR-01', wrong)))[1], 'unknown_section');
});

/* ---- The page in the frame ---- */
const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
  'cache-control': 'no-store',
};
const assertWall = ({ headers }, name) => {
  for (const [header, value] of Object.entries(HEADERS)) assert.equal(headers[header], value, `${name} ${header}`);
  assert.match(
    headers['content-security-policy'],
    /^sandbox; default-src 'none'; style-src 'sha256-[A-Za-z0-9+/]{43}='; form-action 'none'; base-uri 'none'; frame-ancestors 'self'$/,
    name,
  );
};

test('BR-DIS-12, RULE-DIS-35: a mockup is a page only for a frame, and every error is a page with the same headers', async (t) => {
  const { keepMockup, page } = await mockupsOf(t);
  await keepMockup('SCR-02');
  const shown = await page('SCR-02', '?theme=dark&palette=plum', { by: paul }); // whoever reads the run
  assert.equal(shown.statusCode, 200);
  assertWall(shown, 'the mockup');
  assert.ok(shown.body.includes(CODE) && shown.body.includes('data-theme="dark" data-palette="plum"'));
  for (const [name, status, says, answer] of [
    ['nobody', 401, 'Sign in', page('SCR-02', '', { by: null })],
    ['another project', 404, '', page('SCR-02', '', { by: elena })],
    ['another run', 404, '', page('SCR-02', '', { run: 'RUN-009' })],
    ['no mockup', 404, 'There is no mockup of SCR-01 yet.', page('SCR-01')],
    ['no screen', 404, '', page('SCR-77')],
    ['a wrong screen', 404, '', page('UJ-01')],
    ['a wrong theme', 400, '', page('SCR-02', '?theme=x')],
    ['a wrong key', 400, '', page('SCR-02', '?preview=x')],
    ['no frame', 422, 'only inside SIA', page('SCR-02', '', { headers: { 'sec-fetch-dest': 'document' } })],
    ['an old browser', 422, 'only inside SIA', page('SCR-02', '', { headers: { 'sec-fetch-dest': undefined } })],
  ]) {
    const given = await answer;
    assert.equal(given.statusCode, status, `${name} ${given.body.slice(-300)}`);
    assertWall(given, name);
    assert.ok(given.body.includes(says) && !given.body.includes(CODE), name);
  }
});

test('RULE-DIS-35: the page of a saved text does not trust the first wall: what got into the database is shown with the second one alone', async (t) => {
  const { keepMockup, page, change } = await mockupsOf(t);
  await keepMockup('SCR-02');
  const code = hostilePages('https://out.example.net')['a script'];
  change((transaction) =>
    transaction.run("UPDATE chunk_text SET text = ? WHERE text LIKE '%New request%```%'", [mockupText(code)]),
  );
  const answer = await page('SCR-02');
  assert.ok(answer.body.includes(code));
  assertWall(answer, 'a script');
});

test('BR-DIS-11, RULE-DIS-35: a checked text can be looked at before it is saved, only by the same person, for one hour, and only the last one', async (t) => {
  const { look, page, later, checkMockup, madeForMockup, good } = await mockupsOf(t);
  const first = (await look('SCR-02')).data.preview;
  assert.match(first, /^[A-Za-z0-9_-]{32}$/);
  const shown = await page('SCR-02', `?preview=${first}`);
  assert.equal(shown.statusCode, 200);
  assert.ok(shown.body.includes(CODE));
  assertWall(shown, 'a preview');
  const again = 'This preview is over. Check the text again.';
  const isOver = async (answer) => {
    const { statusCode, body } = await answer;
    assert.ok(statusCode === 404 && body.includes(again), body.slice(-200));
  };
  await isOver(page('SCR-02', `?preview=${first}`, { by: rajesh }));
  await isOver(page('SCR-01', `?preview=${first}`));
  await isOver(page('SCR-02', `?preview=${'x'.repeat(32)}`));
  // The same text again keeps its key, for example in two tabs. Another one ends it.
  assert.equal((await look('SCR-02')).data.preview, first);
  const made_from = await madeForMockup('SCR-02');
  const byHand = { kind: 'text', content: mockupText(`${CODE}<p>More</p>`), made_from };
  const second = (await good(checkMockup('SCR-02', byHand))).data.preview;
  assert.notEqual(second, first);
  await isOver(page('SCR-02', `?preview=${first}`));
  later(59);
  assert.equal((await page('SCR-02', `?preview=${second}`)).statusCode, 200);
  later(2);
  await isOver(page('SCR-02', `?preview=${second}`));
});

test('RULE-DIS-02, RULE-DIS-22: mockups of an inactive run can be looked at and not changed', async (t) => {
  const { keepMockup, started, page, readMockup, refused, putMockup, mockupBody } = await mockupsOf(t);
  await keepMockup('SCR-02');
  const body = await mockupBody('SCR-02');
  await started('Attempt 2', 'RUN-001');
  assert.equal((await page('SCR-02')).statusCode, 200);
  const { data, can } = (await readMockup('SCR-02')).body;
  assert.deepEqual([data.text, can.save.ok], [mockupText(CODE), false]);
  assert.equal((await refused(() => putMockup('SCR-02', body)))[0], 422);
});

test('BR-DIS-10, RULE-DIS-32: where the actions lead stands beside the mockup, with those of the additions', async (t) => {
  const { keep, mockup, SECOND } = await mockupsOf(t);
  const more = screenText('SCR-01', { name: 'In addition', fields: null, actions: [['Decide', 'PER-02', 'SCR-03']] });
  await keep('UJ-02', SECOND.replace(screenText('SCR-01', { name: 'In addition', fields: null }), more));
  assert.deepEqual((await mockup('SCR-01')).leads_to, [
    { action: 'Close', who: 'PER-01', screen: null },
    { action: 'Decide', who: 'PER-02', screen: 'SCR-03' },
  ]);
  assert.equal((await mockup('SCR-03')).next, null);
});
