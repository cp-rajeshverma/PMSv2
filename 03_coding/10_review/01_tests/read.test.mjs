// What waits, for whom, and what was decided (BR-REV-08, BR-REV-09, BR-REV-12).
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { business } from '../../09_discovery/01_tests/place.mjs';
import schema from '../02_code/sia/server/reviews.schema.json' with { type: 'json' };
import { EXAMPLES, elena, example, fitsOf, meera, paul, rajesh, reviewsOf, tom, XD } from './place.mjs';

test('S03-10: every example fits the contract', () => {
  const schemas = {
    readWaiting: 'WaitingAnswer',
    readSectionReview: 'SectionReviewAnswer',
    listReviews: 'ReviewListAnswer',
    ...{ readChunkReview: 'ChunkReviewAnswer', sendForReview: 'ChunkReviewAnswer', reviewChunk: 'ChunkReviewAnswer' },
  };
  const names = readdirSync(EXAMPLES).map((file) => file.replace('.json', ''));
  for (const name of names.filter((one) => !one.startsWith('error') && one !== 'reviews')) {
    const fits = fitsOf(schemas[name.split('-')[0]]);
    assert.ok(fits(example(name)), `${name} ${JSON.stringify(fits.errors)}`);
  }
  const fits = new Ajv({ strict: false }).compile(schema);
  assert.ok(fits(example('reviews')), JSON.stringify(fits.errors));
});

test('BR-REV-08, RULE-REV-22: the number and the list equal a count by hand, for a person with no, one and two roles', async (t) => {
  const { sent, decided, readWaiting, readSection, good200, give, say, translate } = await reviewsOf(t);
  const look = async (by) => {
    const [{ data }, { data: page }] = [await good200(readWaiting({ by })), await good200(readSection({ by }))];
    assert.deepEqual(
      [data.mine, data.all],
      [page.reviews.mine + page.requirements.mine, page.reviews.all + page.requirements.all],
    );
    assert.equal(page.chunks.flatMap(({ waits_for }) => waits_for).length, page.reviews.all);
    assert.equal(
      page.chunks.flatMap(({ waits_for }) => waits_for).filter(({ is_mine }) => is_mine).length,
      page.reviews.mine,
    );
    return [data.mine, data.all];
  };
  assert.deepEqual(await look(elena), [0, 0]);
  await sent('C');
  await sent('SCR-02');
  assert.deepEqual(
    [await look(elena), await look(paul), await look(tom), await look(meera)],
    [
      [2, 3],
      [0, 3],
      [0, 3],
      [0, 3],
    ],
  );
  give(elena, XD);
  assert.deepEqual(await look(elena), [3, 3]);
  await decided('SCR-02');
  assert.deepEqual(await look(elena), [2, 2]);
  // Requirements: a new feature only for a product owner. Paul only reads.
  const [id] = await say(['Swap days']);
  await translate([
    { expectation: id, understood: 'x', requirements: [business('Swap.', { belongs_to: 'new' }), business('See it.')] },
  ]);
  assert.deepEqual(
    [await look(elena), await look(tom), await look(paul)],
    [
      [4, 4],
      [1, 4],
      [0, 4],
    ],
  );
  const { data } = await good200(readSection({ by: tom }));
  assert.deepEqual(
    data.requirements.first.map(({ text, is_new_feature, is_mine }) => [text, is_new_feature, is_mine]),
    [
      ['See it.', false, true],
      ['Swap.', true, false],
    ],
  );
});

test('BR-REV-08: the list has mine first, then what waits longest, with who has each role', async (t) => {
  const { sent, readSection, good200, give, later, readWaiting } = await reviewsOf(t);
  give(paul, XD);
  await sent('C', { by: rajesh });
  later(1);
  await sent('SCR-02');
  later(1);
  await sent('B');
  const { data } = await good200(readSection({ by: paul }));
  assert.deepEqual(
    data.chunks.map(({ title, name, is_mine, sent: how }) => [title, name, is_mine, how.by]),
    [
      ['Mockups chunk SCR-02', 'New request', true, 'Tom Berg'],
      ['Vision chunk C', data.chunks[1].name, false, 'Rajesh V'],
      ['Vision chunk B', data.chunks[2].name, false, 'Tom Berg'],
    ],
  );
  assert.deepEqual(
    data.chunks[0].waits_for.map(({ name, people, is_mine }) => [name, people, is_mine]),
    [
      ['Product owner', ['Elena Rossi'], false],
      ['Experience designer', ['Paul Weber'], true],
    ],
  );
  assert.equal((await good200(readWaiting({ by: paul }))).data.mine, 1);
});

test('BR-REV-08: what is not ready stands there with its reason and its page, and a chunk without a text does not', async (t) => {
  const { sent, back, readSection, good200, setStatus, started } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  await back('C', 'The swap is missing.');
  setStatus('B', 'needs_regeneration', { reason: 'The goals changed.' });
  const { data } = await good200(readSection());
  const page = (chunk, part) => `#/projects/SDC/runs/RUN-001/${part}/${chunk}`;
  assert.deepEqual(
    data.not_ready.map(({ title, status, reason, page: at }) => [title, status, reason, at]),
    [
      ['Vision chunk B', 'needs_regeneration', 'The goals changed.', page('B', 'vision')],
      ['Vision chunk C', 'rework', 'The swap is missing.', page('C', 'vision')],
      ['Journeys and screens chunk PLAN', 'draft', '', page('PLAN', 'journeys')],
      ['Journeys and screens chunk UJ-01', 'draft', '', page('UJ-01', 'journeys')],
      ['Journeys and screens chunk UJ-02', 'draft', '', page('UJ-02', 'journeys')],
    ],
  );
  await sent('UJ-01');
  await started('Attempt 2', 'RUN-001');
  const after = (await good200(readSection())).data;
  assert.ok(after.not_ready.length === 4 && after.not_ready.every(({ page: at }) => at === undefined));
  assert.equal(after.notices.length, 1);
  // RULE-REV-22: only the active run counts, so here nothing waits for anybody in person.
  const { chunks, reviews, requirements } = (await good200(readSection({ by: elena }))).data;
  assert.deepEqual(
    [chunks.map(({ chunk, is_mine }) => [chunk, is_mine]), reviews],
    [[['UJ-01', false]], { mine: 0, all: 1 }],
  );
  assert.equal(requirements.mine, 0);
});

test('RULE-REV-23: the status of a document follows from its chunks', async (t) => {
  const { sent, decided, readSection, good200, saveAgain } = await reviewsOf(t, { hasMockup: false });
  const status = async () => {
    const { documents, progress } = (await good200(readSection())).data;
    return [documents.map((one) => one.status), progress.validated];
  };
  assert.deepEqual(await status(), [['draft', 'draft'], 0]);
  await sent('PLAN');
  assert.deepEqual(await status(), [['draft', 'in_review'], 0]);
  await decided('PLAN');
  assert.deepEqual(await status(), [['draft', 'draft'], 1]); // a part of it is still a draft
  for (const chunk of ['UJ-01', 'UJ-02']) {
    await sent(chunk);
    await decided(chunk);
  }
  assert.deepEqual(await status(), [['draft', 'approved'], 3]);
  await saveAgain('UJ-02');
  assert.deepEqual(await status(), [['draft', 'draft'], 2]);
});

test('RULE-REV-22: only the active run counts for the navigation, and without one there is no number', async (t) => {
  const { sent, readWaiting, good200, started, runs, person, readSection } = await reviewsOf(t, { hasMockup: false });
  await sent('C');
  assert.deepEqual((await good200(readWaiting())).data, { run: 'RUN-001', mine: 0, all: 1 });
  await started('Attempt 2', 'RUN-001');
  assert.deepEqual((await good200(readWaiting())).data, { run: 'RUN-002', mine: 0, all: 0 });
  assert.deepEqual((await good200(readSection({ run: 'RUN-002' }))).data.documents, []);
  const { version } = runs.getRun(person(rajesh), 'SDC', 'RUN-002').data;
  runs.deactivateRun(person(rajesh), 'SDC', 'RUN-002', { version });
  assert.deepEqual((await good200(readWaiting())).data, { run: null, mine: 0, all: 0 });
});

test('RULE-REV-19, S03-7: the decisions of a run, the newest first, page by page, also of a chunk that left its document', async (t) => {
  const { sent, decided, back, saveAgain, readList, good200, plan, one, readWaiting } = await reviewsOf(t, {
    hasMockup: false,
  });
  await sent('UJ-02');
  await back('UJ-02', 'One');
  await saveAgain('UJ-02');
  await sent('UJ-02');
  await sent('C');
  await decided('C');
  const first = await good200(readList('?limit=1'));
  assert.deepEqual([first.data.map(({ title }) => title), first.more], [['Vision chunk C'], true]);
  const rest = await good200(readList(`?limit=1&before=${first.data[0].number}`));
  assert.deepEqual([rest.data.map(({ comment }) => comment), rest.more], [['One'], false]);
  // The journey leaves the plan while it is in review: it waits for nobody, and its decision stays.
  await plan({
    journeys: [['UJ-01', 'Apply for leave', 'PER-01', 'NT-0001, NT-0002', 'SCR-01, SCR-02']],
    screens: [
      ['SCR-01', 'My requests', 'See'],
      ['SCR-02', 'New request', 'Ask'],
    ],
  });
  assert.equal((await good200(readWaiting())).data.all, 0);
  assert.deepEqual(
    (await good200(readList())).data.map(({ title }) => title),
    [...['Vision chunk C', 'Journeys and screens chunk UJ-02']],
  );
  await assert.rejects(() => one('UJ-02'), /does not exist, or you cannot open it/);
});

test('BR-REV-06: one chunk has its text, who wrote and sent it, the checks, its open questions and its page', async (t) => {
  const { sent, one, later } = await reviewsOf(t, { hasMockup: false });
  later(1);
  const before = (await one('C')).data;
  await sent('C', { by: rajesh });
  const { data } = await one('C', { by: elena });
  assert.deepEqual(
    [data.title, data.type, data.run, data.page],
    ['Vision chunk C', 'vision', 'RUN-001', '#/projects/SDC/runs/RUN-001/vision/C'],
  );
  assert.deepEqual([data.saved.by, data.saved.is_me, data.sent.by], ['Tom Berg', false, 'Rajesh V']);
  assert.ok(data.saved.at < data.sent.at);
  assert.deepEqual([data.text, data.saved.at, data.checks], [before.text, before.saved.at, before.checks]);
  assert.ok(data.checks.some(({ result }) => result === 'passed'));
});

test('BR-REV-06: an open question of the chunk is there, and an answered one or one of another chunk is not', async (t) => {
  const { one, chunkForm, putChunk, changeQuestion, good200 } = await reviewsOf(t, { hasMockup: false });
  const { text } = (await one('C')).data;
  const raise = (section, question) => ({ section, question, answer: '' });
  const form = await chunkForm('C', { text, open_questions: [raise('9', 'Who may swap?'), raise('8', 'How many?')] });
  await good200(putChunk('C', form));
  const open = async () => (await one('C')).data.questions.map(({ question, text: asked }) => [question, asked]);
  const both = await open();
  assert.deepEqual(
    both.map(([, asked]) => asked),
    ['Who may swap?', 'How many?'],
  );
  await good200(changeQuestion(both[1][0], { state: 'answered', answer: 'Two' }));
  assert.deepEqual(await open(), [both[0]]);
  assert.deepEqual((await one('B')).data.questions, []);
});

test('BR-REV-12, RULE-REV-24: a publish has every decision of the run and who still has to decide, and no comment', async (t) => {
  const { sent, back, decided, saveAgain, publishNow, later, entries, get } = await reviewsOf(t);
  assert.deepEqual((await publishNow()).parts.reviews, { reviews: [], waiting: [] });
  await sent('C');
  await back('C', 'A secret comment');
  // While the chunk is in Rework its comment is there as the reason, and only there.
  const between = await publishNow();
  const reasonOf = ({ documents }) => documents.flatMap(({ chunks }) => chunks).find(({ code }) => code === 'C').reason;
  assert.equal(reasonOf(between), 'A secret comment');
  assert.doesNotMatch(JSON.stringify(between.parts), /secret/);
  await saveAgain('C');
  later(1);
  await sent('C');
  await sent('SCR-02');
  await decided('SCR-02', { comment: 'Another secret' });
  const { parts, documents } = await publishNow();
  const at = entries().findLast(({ action }) => action === 'review_validate').created_at;
  assert.deepEqual(
    parts.reviews.reviews.map(({ chunk, revision, role, decision }) => [chunk, revision, role, decision]),
    [
      ['C', 'r0.1', 'Product owner', 'sent_back'],
      ['SCR-02', 'r0.1', 'Product owner', 'validated'],
    ],
  );
  assert.deepEqual(parts.reviews.waiting, [
    { document: 'SDC-VISION-001', chunk: 'C', role: 'Product owner', since: at },
    { document: 'SDC-MOCKUP-001', chunk: 'SCR-02', role: 'Experience designer', since: at },
  ]);
  assert.doesNotMatch(JSON.stringify(parts), /secret/);
  assert.equal(documents.flatMap(({ chunks }) => chunks).find(({ code }) => code === 'SCR-02').status, 'in_review');
  assert.ok((await get('/RUN-001')).body.data.published);
});

test('BR-RUN-10: a publish that is based on an earlier state is refused with who reviewed', async (t) => {
  const { sent, decided, get, send, cookies, later } = await reviewsOf(t);
  await sent('SCR-02');
  const { data } = (await get('/RUN-001')).body;
  later(1);
  await decided('SCR-02'); // not the last role, so no chunk changed
  const { status, body } = await send('POST', '/projects/SDC/runs/RUN-001/publish', {
    cookie: cookies[rajesh],
    body: { version: data.version, changes: data.changes, replaces: null },
  });
  assert.equal(status, 409);
  assert.match(body.message, /^Elena Rossi changed a review of RUN-001/);
});
