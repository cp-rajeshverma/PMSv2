// "Needs regeneration" (BR-VIS-09): which chunks a change marks, why, and that their text stays.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { CHUNKS, draftsOf, FEATURE_ROWS, GOAL_ROWS, goalsText, TEXTS, USER_ROWS, usersText } from './drafting.mjs';
import { row, STAFFDESK } from './place.mjs';

const [set] = deliveredLibrary.question_sets;
const questions = set.steps.flatMap((step) => step.questions);
const [first, second] = GOAL_ROWS;
const after = (what) => `${what} changed after this was drafted.`;
const withAnswer = (id, text) => [
  ...STAFFDESK.answers.filter((one) => one.id !== id),
  { id, text, does_not_apply: false },
];

test('BR-VIS-09, RULE-VIS-21: for each question a changed answer marks exactly the chunks that use it, and says which one', async (t) => {
  const { save, outdated, draft, open } = await draftsOf(t, { drafted: CHUNKS });
  const { steps } = (await open()).data;
  for (const { id, used_by } of questions) {
    // The page can name them before the save.
    assert.deepEqual(steps.flatMap((step) => step.questions).find((one) => one.id === id).marks, used_by, id);
    await save({ answers: withAnswer(id, `Changed ${id}`) });
    const reason = after(`The answer to ${id}`);
    assert.deepEqual(await outdated(), Object.fromEntries(used_by.map((chunk) => [chunk, reason])), id);
    await save({ answers: STAFFDESK.answers });
    for (const chunk of used_by) await draft(chunk);
    assert.deepEqual(await outdated(), {}, id);
  }
});

test('RULE-VIS-21: an answer that came, went or no longer applies is a change, and several have one reason', async (t) => {
  const { save, outdated, draft } = await draftsOf(t, { drafted: CHUNKS });
  const back = async () => {
    await save({ answers: STAFFDESK.answers });
    for (const chunk of Object.keys(await outdated())) await draft(chunk);
  };
  await save({ answers: STAFFDESK.answers.filter(({ id }) => id !== 'Q05') });
  assert.deepEqual(Object.keys(await outdated()), ['A', 'B']);
  await back();
  await save({ answers: withAnswer('Q07', 'Payslips') }); // it did not apply before
  assert.deepEqual(Object.keys(await outdated()), ['B']);
  await back();
  await save({
    answers: STAFFDESK.answers.map((one) => (['Q09', 'Q12', 'Q10'].includes(one.id) ? { ...one, text: 'x' } : one)),
  });
  assert.deepEqual(await outdated(), {
    B: after('The answer to Q09'),
    C: after('The answers to Q10 and Q12'),
    E: after('The answers to Q09, Q10 and Q12'),
  });
});

test('RULE-VIS-21: only the volumes and the growth mark D, and what is no change marks nothing', async (t) => {
  const { save, outdated, draft, open } = await draftsOf(t, { drafted: CHUNKS });
  assert.deepEqual((await open()).data.volume_marks, ['D']);
  const { volumes, answers } = STAFFDESK;
  const isMarked = async (change) => {
    await save(change);
    const found = await outdated();
    await save({ volumes, growth: 15, answers });
    if (found.D) await draft('D', { text: TEXTS.D });
    return found;
  };
  const wanted = { D: after('The volumes') };
  assert.deepEqual(await isMarked({ growth: 16 }), wanted);
  assert.deepEqual(
    await isMarked({ volumes: volumes.map((one) => (one.id === 'VOL-02' ? { ...one, when: 'Mondays' } : one)) }),
    wanted,
  );
  assert.deepEqual(await isMarked({ volumes: volumes.slice(1), answers: withAnswer('Q13', '300') }), {
    D: after('The answer to Q13 and the volumes'),
  });
  assert.deepEqual(await isMarked({ volumes: [...volumes, row(null, 'More')] }), wanted);
  assert.deepEqual(await isMarked({ volumes: volumes.toReversed() }), {});
  assert.deepEqual(await isMarked({ as: 'revision' }), {});
  assert.deepEqual(
    await isMarked({ answers: answers.map((one) => ({ ...one, text: one.text && `${one.text}  \n` })) }),
    {},
  );
});

test('RULE-VIS-21: an answer given later marks the chunk with its section when it is added, changed or removed', async (t) => {
  const { addLater, save, outdated, draft, open } = await draftsOf(t, { drafted: CHUNKS });
  const wanted = { E: after('An answer to a later question about §12') };
  await addLater(1, [{ section: '12', question: 'Which sign-in?', answer: 'Ours.' }]);
  assert.deepEqual(await outdated(), wanted);
  assert.deepEqual((await open()).data.later[0].marks, ['E']); // also while it needs regeneration already
  await draft('E');
  await save({ later: [{ id: 'LA-01', answer: 'Another one.' }] });
  assert.deepEqual(await outdated(), wanted);
  await draft('E');
  await save({ later: [] });
  assert.deepEqual(await outdated(), wanted);
  await draft('E');
  const { version } = (await open()).data;
  await addLater(
    version,
    ['5', '7', '9'].map((section) => ({ section, question: 'Who?', answer: 'We' })),
  );
  assert.deepEqual(await outdated(), {
    B: after('Answers to later questions about §5 and §7'),
    C: after('An answer to a later question about §9'),
  });
});

test('RULE-VIS-22: another id or name of a goal marks C and E, and another target marks nothing', async (t) => {
  const { draft, outdated } = await draftsOf(t, { drafted: CHUNKS });
  const wanted = { C: after('The goals in chunk B'), E: after('The goals in chunk B') };
  const again = async () => {
    await draft('B');
    await draft('C');
    await draft('E');
    assert.deepEqual(await outdated(), {});
  };
  const other = (cells) => second.map((cell, index) => cells[index] ?? cell);
  for (const [text, expected] of [
    [goalsText(first, other({ 2: 'Another measure', 3: 'March', 4: 'Could' })), {}],
    [TEXTS.B.replace('for internal use only', 'nobody else uses it'), {}],
    [goalsText(second, first), {}], // another order
    [goalsText(first, other({ 1: ' No paper  registers for leave ' })), {}],
    [goalsText(first, other({ 1: 'Less paper' })), wanted],
    [goalsText(first, second, ['OBJ-03', 'More', 'x', 'x', 'Could']), wanted],
    [goalsText(first, other({ 0: 'OBJ-03' })), wanted],
  ]) {
    await draft('B', { text });
    assert.deepEqual(await outdated(), expected, text);
    if (Object.keys(expected).length === 0) continue;
    // C names OBJ-02, which is gone in the last of them, so B comes back first.
    await again();
  }
});

test('RULE-VIS-22: another user or feature in C marks E, and nothing before it', async (t) => {
  const { draft, outdated } = await draftsOf(t, { drafted: CHUNKS });
  const wanted = { E: after('The users or features in chunk C') };
  const [user, feature] = [USER_ROWS[0], FEATURE_ROWS[0]];
  for (const [text, expected] of [
    [usersText({ users: [user.with(3, 'Something else')], features: [feature.with(5, 'Could')] }), {}],
    [usersText({ users: [user.with(1, 'Worker')] }), wanted],
    [usersText({ features: [feature.with(1, 'Ask for leave')] }), wanted],
  ]) {
    await draft('C', { text });
    assert.deepEqual(await outdated(), expected);
    await draft('C');
    await draft('E');
  }
});

test('BR-VIS-09: the examples of the BRD', async (t) => {
  const { draft, save, outdated, statuses } = await draftsOf(t, { drafted: CHUNKS });
  await save({ answers: withAnswer('Q09', 'Other goals') });
  const ofQ09 = after('The answer to Q09');
  assert.deepEqual(await outdated(), { B: ofQ09, E: ofQ09 });
  await draft('B', { text: goalsText(first, second.with(3, 'March')) });
  assert.deepEqual([await outdated(), (await statuses())[2]], [{ E: ofQ09 }, 'draft']);
  await draft('B', { text: goalsText(first, second.with(1, 'Less paper')) });
  // E keeps its first reason.
  assert.deepEqual(await outdated(), { C: after('The goals in chunk B'), E: ofQ09 });
});

test('RULE-VIS-23: marking changes no text and no revision, and saving the chunk again ends the mark', async (t) => {
  const { draft, save, outdated, readChunk, database, setStatus } = await draftsOf(t, { drafted: CHUNKS });
  setStatus('B', 'validated');
  const texts = () => database.all('SELECT * FROM chunk_text ORDER BY id').map((one) => ({ ...one }));
  const before = texts();
  await save({ answers: withAnswer('Q09', 'New') });
  assert.deepEqual(texts(), before);
  const { data } = (await readChunk('B')).body;
  assert.deepEqual(
    [data.status, data.reason, data.text, data.notices],
    ['needs_regeneration', after('The answer to Q09'), TEXTS.B, []],
  );
  // Saved as it is, because it is still right. Its text is locked, so it is the next revision.
  const { made_from } = data;
  const saved = await draft('B', { made_from });
  assert.deepEqual([saved.data.status, saved.data.reason, saved.data.seen.revision], ['draft', '', 'r0.2']);
  assert.equal(saved.data.notices[0].text, 'The answers to Q09 changed since the prompt of this text was made.');
  assert.deepEqual(Object.keys(await outdated()), ['E']);
});

test('RULE-VIS-21: only a chunk with a text is marked, and one that is marked already keeps its first reason', async (t) => {
  const { save, outdated, statuses, open, draft } = await draftsOf(t, { drafted: ['B'] });
  const marksOf = async (id) =>
    (await open()).data.steps.flatMap((step) => step.questions).find((one) => one.id === id).marks;
  assert.deepEqual([await marksOf('Q09'), await marksOf('Q12'), (await open()).data.volume_marks], [['B'], [], []]);
  await save({ growth: 20, answers: withAnswer('Q09', 'One') });
  assert.deepEqual(await statuses(), ['not_started', 'needs_regeneration', ...Array(3).fill('not_started')]);
  await save({ answers: withAnswer('Q05', 'Everywhere') });
  assert.deepEqual(await outdated(), { B: after('The answer to Q09') });
  assert.deepEqual(await marksOf('Q09'), ['B']);
  await draft('B'); // the first C, so no chunk names a goal yet
  assert.deepEqual(await outdated(), {});
});

test('BR-VIS-09: marks belong to the save, so when one cannot be written nothing is saved', async (t) => {
  const { put, open, everything, refused, runs } = await draftsOf(t, { drafted: ['B'] });
  const { data } = await open();
  const real = runs.setStatus;
  const form = {
    ...{ seen: { revision: data.revision, version: data.version }, as: 'update', later: [], growth: 15 },
    ...{ volumes: STAFFDESK.volumes, answers: withAnswer('Q09', 'New') },
  };
  runs.setStatus = () => {
    throw new Error('disk full');
  };
  const before = everything();
  const [status] = await refused(() => put(form));
  assert.deepEqual([status, everything()], [500, before]);
  runs.setStatus = real;
  assert.equal((await put(form)).status, 200);
});

test('BR-VIS-13: each marked chunk has an entry of SIA itself with its reason, after the one of the save', async (t) => {
  const { save, entries } = await draftsOf(t, { drafted: ['B', 'C'] });
  const before = entries().length;
  await save({ answers: withAnswer('Q10', 'New') });
  assert.deepEqual(
    entries()
      .slice(before)
      .map(({ action, user_name, text, reason }) => [action, user_name, text, reason]),
    [
      ['vision_save', 'Tom Berg', 'saved the answers of the vision in r0.1', ''],
      ['chunk_needs_regeneration', 'SIA', 'set Vision chunk C to Needs regeneration', after('The answer to Q10')],
    ],
  );
});

test('RULE-RUN-12, RULE-VIS-06: a changed configuration and taking over answers mark nothing', async (t) => {
  const { saveProject, outdated, started, takeOver, readChunk } = await draftsOf(t, { drafted: ['B'] });
  const { made_from } = (await readChunk('B')).body.data;
  saveProject({ customer: 'AISMITH', description: 'New', packs: ['dpdp'] });
  assert.deepEqual([await outdated(), (await readChunk('B')).body.data.made_from], [{}, made_from]);
  await started('Attempt 2', 'RUN-001');
  await takeOver('RUN-001', { run: 'RUN-002' });
  assert.deepEqual([await outdated(), await outdated({ run: 'RUN-002' })], [{}, {}]);
});

test('RULE-DIS-43: a later stage hears inside the change when an id or a name changes, and nothing for another word or a first text', async (t) => {
  const place = await draftsOf(t, { drafted: ['B'] });
  const heard = [];
  place.vision.onNamesChange((transaction, change) => {
    assert.ok(transaction);
    heard.push(change);
  });
  await place.draft('C');
  const text = place.runs.readChunk('SDC', 'RUN-001', 'SDC-VISION-001', 'C').text;
  await place.draft('C', { text: text.replace('Everybody in the company', 'All people') });
  assert.deepEqual(heard, []);
  await place.draft('C', { text: text.replace('| PER-01 | Employee |', '| PER-01 | Colleague |') });
  assert.deepEqual(heard, [{ code: 'SDC', run: 'RUN-001', parts: ['users'] }]);
  place.vision.onNamesChange(() => {
    throw new Error('the later stage is broken');
  });
  const before = place.everything();
  const form = await place.chunkForm('C', { text });
  assert.equal((await place.putChunk('C', form)).status, 500);
  assert.deepEqual(place.everything(), before);
});
