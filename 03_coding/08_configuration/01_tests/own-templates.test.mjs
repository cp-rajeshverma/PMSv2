// The template of one project, through the API (BR-CFG-23, CFG-02): it begins with that of the platform, counts only here, and ends.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPagesOf, meera, paul, REASON, rajesh, said, tom, visionIn } from './library-place.mjs';

const MORE = 'Only for this project.';
const edit =
  (text = MORE) =>
  (content) => {
    content.chunks.find(({ code }) => code === 'A').instructions = text;
  };
const question = (text) => (content) => {
  content.questions.find(({ id }) => id === 'Q09').text = text;
};
const answerOf = (text) => `=== SIA TEXT ===\n${text}\n=== SIA QUESTIONS ===\n[]\n=== SIA END ===`;

test('BR-CFG-23, CFG-02, RULE-CFG-52: an own template begins with that of the platform, and counts only here once it is in use', async (t) => {
  const { ofProject, good, prompt, template, rows, entriesOf, refused } = await libraryPagesOf(t);
  const own = ofProject();
  const text = async (code = 'SDC', by = tom) => (await prompt({ code, by }, 'A')).body.data;
  const first = await good(own.template());
  assert.deepEqual([first.data.is_own, first.data.platform_revision, first.data.begun_from], [false, 'r0.1', null]);
  assert.deepEqual([first.can.change.ok, first.can.use.ok], [true, false]);
  const begun = await good(own.begin());
  assert.deepEqual(
    [begun.data.is_own, begun.data.revision, begun.data.begun_from, begun.data.draft.begun_from],
    [true, null, 'r0.1', 'r0.1'],
  );
  assert.deepEqual([begun.data.draft.content, begun.can.use.why], [first.data.content, 'Nothing has changed.']);
  assert.equal((await refused(() => own.begin()))[1], 'RULE-CFG-52');
  await own.draftTemplate(edit());
  assert.ok(!(await text()).text.includes(MORE)); // not yet in use
  assert.deepEqual(
    (await good(own.templates())).data.map((one) => [one.is_own, one.has_draft, one.revision]),
    [
      [false, true, 'r0.1'],
      [false, false, 'r0.1'], // those of the other stage
      [false, false, 'r0.1'],
      [false, false, 'r0.1'],
    ],
  );
  const { data } = await good(own.useTemplate({ version: 2, reason: REASON }));
  assert.deepEqual([data.revision, data.draft, data.platform_revision], ['r0.1', null, 'r0.1']);
  const made = await text();
  assert.ok(made.text.includes(MORE));
  assert.deepEqual([made.made_from.template, made.made_from.template_of], ['r0.1', 'project']);
  const elsewhere = await text('OCP', meera);
  assert.ok(!elsewhere.text.includes(MORE));
  assert.equal(elsewhere.made_from.template_of, 'platform');
  assert.equal((await good(template())).data.revision, 'r0.1');
  assert.deepEqual(
    (await good(own.templates())).data.map((one) => [one.is_own, one.has_draft]),
    [
      [true, false],
      [false, false],
      [false, false],
      [false, false],
    ],
  );
  // Both parts of it are in use, so a later question of the platform does not get between them.
  const items = rows('library_item').filter(({ project_id: id }) => id !== null);
  assert.deepEqual(
    items.map(({ kind, revision }) => [kind, revision]),
    [
      ['question_set', 1],
      ['template', 1],
    ],
  );
  assert.deepEqual(
    [entriesOf('library_project_template_begin'), entriesOf('library_project_use')].map(([{ text: said_ }]) => said_),
    ['began an own template Vision with r0.1 of the platform', 'put the template Vision r0.1 into use'],
  );
  for (const act of [() => own.template('', { by: paul }), () => own.begin({ by: paul })])
    assert.equal((await refused(act))[0], 403);
});

test('RULE-CFG-53, RULE-CFG-52: a later template of the platform is named and mixed with nothing', async (t) => {
  const { ofProject, good, changeTemplate, go } = await libraryPagesOf(t);
  const own = ofProject();
  await good(own.begin());
  await own.draftTemplate(edit());
  await changeTemplate(question('Of the platform?')); // while the own one is still a draft
  const waiting = await good(own.template());
  assert.deepEqual(
    [waiting.data.begun_from, waiting.data.platform_revision, waiting.can.use.ok],
    ['r0.1', 'r0.2', true],
  );
  await good(own.useTemplate({ version: 2, reason: REASON }));
  const shown = (await go('GET', '/projects/SDC/runs/RUN-001/vision')).body.data.steps.flatMap((one) => one.questions);
  assert.notEqual(shown.find(({ id }) => id === 'Q09').text, 'Of the platform?');
  // The next draft goes on from the own one, and only a newer own one would be in its way.
  await own.draftTemplate(question('Of the project?'));
  const { data } = await good(own.useTemplate({ version: 3, reason: REASON }));
  assert.deepEqual([data.revision, data.begun_from, data.platform_revision], ['r0.2', 'r0.1', 'r0.2']);
  const read = async (revision) =>
    (await good(own.template(`?revision=${revision}`))).data.content.questions.find(({ id }) => id === 'Q09').text;
  assert.equal(await read('r0.2'), 'Of the project?');
  assert.notEqual(await read('r0.1'), 'Of the project?');
});

test('RULE-CFG-47, RULE-CFG-52: what stays fixed is compared with the template that the own one began with', async (t) => {
  const { ofProject, good, delivered, refused } = await libraryPagesOf(t);
  const own = ofProject();
  await good(own.begin());
  // The platform gets another chunk. The own one does not have it, and can be used all the same.
  delivered((library) => {
    const one = visionIn(library);
    const last = one.chunks.at(-1);
    one.chunks.push({
      ...{ code: 'F', title: '§17', first: 17, sections: ['More'], instructions: 'x', text: '## 17. More\n\n<text>' },
      earlier: [last.code],
    });
  }).importLibrary({ reason: REASON });
  const { data, can } = await own.draftTemplate(edit());
  assert.deepEqual([data.draft.mistakes, can.use.ok], [[], true]);
  const wrong = await own.draftTemplate((content) => {
    content.draft = content.draft.replace('{{ANSWERS}}', '');
  });
  assert.ok(wrong.data.draft.mistakes.length > 0);
  const cut = structuredClone(wrong.data.draft.content);
  cut.chunks.pop();
  assert.equal((await refused(() => own.putTemplate({ seen: 3, begun_from: 'r0.1', content: cut })))[1], 'RULE-CFG-47');
});

test('RULE-CFG-52: the own template ends, and a later one goes on with the next revision and the text of the platform of then', async (t) => {
  const { ofProject, good, prompt, rows, refused, entriesOf, changeTemplate, library } = await libraryPagesOf(t);
  const own = ofProject();
  const made = async () => (await prompt({}, 'A')).body.data;
  const [before] = [await made()];
  // Discarded before it was ever in use.
  await good(own.begin());
  assert.equal((await good(own.dropTemplate(1))).data.item_is_gone, true);
  assert.equal((await good(own.template())).data.is_own, false);

  await good(own.begin());
  const { data } = await own.changeTemplate(edit());
  await own.draftTemplate(edit('Waits.'));
  const { draft } = (await good(own.template())).data;
  assert.equal((await refused(() => own.end(data.version + 7, { draft: draft.version })))[0], 409);
  const ended = await good(own.end(data.version, { draft: draft.version }));
  assert.deepEqual([ended.data.is_own, ended.data.revision, ended.data.draft], [false, 'r0.1', null]);
  assert.equal((await made()).text, before.text);
  assert.equal(rows('library_draft').length, 0);
  assert.equal((await refused(() => own.end(1)))[0], 404);

  await changeTemplate(edit('Of the platform.'));
  const again = await good(own.begin());
  assert.deepEqual(
    [again.data.revision, again.data.begun_from, again.data.revisions.map((one) => one.revision)],
    [null, 'r0.2', ['r0.1']],
  );
  assert.ok(JSON.stringify(again.data.content).includes('Of the platform.')); // what the project uses until then
  assert.ok((await made()).text.includes('Of the platform.'));
  // Discarded: the earlier own one does not come back by itself.
  await good(own.dropTemplate(again.data.draft.version));
  assert.ok((await made()).text.includes('Of the platform.'));
  await good(own.begin());
  const next = await own.changeTemplate(edit('Again.'));
  assert.equal(next.data.revision, 'r0.2');
  assert.ok((await made()).text.includes('Again.'));
  assert.equal(entriesOf('library_project_template_end').length, 1);
  assert.deepEqual(library.lostRows(), []);
});

test('RULE-CFG-52, RULE-VIS-20: a text that was made with the template of the platform can still be saved, with a warning, and the page says whose it was', async (t) => {
  const { ofProject, good, prompt, check, putChunk, readChunk, visionRows, refused } = await libraryPagesOf(t);
  const { TEXTS } = await import('../../05_vision/01_tests/drafting.mjs');
  const { made_from: ofPlatform } = (await prompt({}, 'B')).body.data;
  const own = ofProject();
  await good(own.begin());
  await own.changeTemplate(edit());
  const WARNING = 'The template changed since this prompt was made.';
  const warnings = async (made_from) =>
    (await good(check(answerOf(TEXTS.B), { name: 'B', made_from }))).data.checks
      .filter(({ result }) => result === 'warning')
      .map(({ text }) => text);
  assert.ok((await warnings(ofPlatform)).includes(WARNING));
  const { made_from: ofProject_ } = (await prompt({}, 'B')).body.data;
  assert.ok(!(await warnings(ofProject_)).includes(WARNING));
  const save = (made_from, seen = null) =>
    putChunk('B', { as: 'update', seen, text: TEXTS.B, made_from, open_questions: [] });
  const withoutTime = ({ at: _at, ...marks }) => marks;
  const saved = await good(save(withoutTime(ofPlatform)));
  assert.equal(saved.data.made_from.template_of, 'platform');
  assert.ok(
    saved.data.notices.some(({ text }) => text === 'The template changed since the prompt of this text was made.'),
  );
  const next = await good(save(withoutTime(ofProject_), saved.data.seen));
  assert.deepEqual([next.data.made_from.template_of, next.data.made_from.template], ['project', 'r0.1']);
  assert.equal(visionRows('vision_draft')[0].template_of, 'project');
  // One that a page kept from before this story names nobody: it was of the platform.
  const { template_of: _of, ...earlier } = withoutTime(ofPlatform);
  assert.equal((await good(save(earlier, next.data.seen))).data.made_from.template_of, 'platform');
  // A revision that this template never had, and an own one of a project that never had one.
  const { data } = await good(readChunk('B'));
  const wrong = { ...withoutTime(ofProject_), template: 'r0.2' };
  assert.equal((await refused(() => save(wrong, data.seen)))[1], 'unknown_prompt');
  const ended = await good(own.template());
  await good(own.end(ended.data.version));
  assert.equal((await good(save(withoutTime(ofProject_), data.seen))).data.made_from.template_of, 'project');
});

test('RULE-VIS-19: nobody can name an own template of a project that never had one', async (t) => {
  const { prompt, putChunk, refused } = await libraryPagesOf(t);
  const { TEXTS } = await import('../../05_vision/01_tests/drafting.mjs');
  const { at: _, ...made_from } = (await prompt({}, 'B')).body.data.made_from;
  const body = { as: 'update', seen: null, text: TEXTS.B, open_questions: [] };
  const answer = await refused(() => putChunk('B', { ...body, made_from: { ...made_from, template_of: 'project' } }));
  assert.equal(answer[1], 'unknown_prompt');
});

test('RULE-CFG-50, RULE-CFG-54: an own template is tried only with the answers of its project, also of a customer, and by its admins', async (t) => {
  const { ofProject, good, refused, start, asked, sender, usageRows, callEntries, open } = await libraryPagesOf(t);
  open();
  const own = ofProject();
  await good(own.begin());
  await own.draftTemplate(edit());
  const at = { version: 2, project: 'SDC' };
  const { data } = await good(own.tryIt(at));
  assert.deepEqual([data.prompt, data.made_from.draft], ['vision/A-own-trial', 2]);
  assert.ok(data.text.includes(MORE));
  const elsewhere = await refused(() => own.tryIt({ version: 2, project: 'OCP' }, { by: tom }));
  assert.deepEqual([elsewhere[1], Object.keys(elsewhere[3])], ['RULE-CFG-50', ['project']]);
  assert.equal((await refused(() => own.tryIt(at, { by: paul })))[0], 403);
  const checked = await good(
    own.checkIt({ ...at, content: answerOf('## 1. Document control\n\nText'), made_from: data.made_from }),
  );
  assert.equal(checked.data.tried, true);

  // With a call: it counts for the project, and the prompt of the platform cannot be tried here.
  sender.plan(said(answerOf('## 1. Document control\n\nText')));
  const call = await asked(data.prompt, { by: rajesh, trial: 2 });
  assert.equal(call.status, 'done');
  assert.ok(sender.sent.at(-1).prompt.includes(MORE));
  assert.equal(usageRows().at(-1).activity_subtype, 'Tried a template');
  assert.match(callEntries().at(-1).text, /chunk A of the vision, with a draft of the own template/);
  const noOne = await refused(() => start('vision/A-own-trial', { by: paul, trial: 2 }));
  assert.ok(noOne[0] === 403 || noOne[0] === 404);
  const ofPlatform = await refused(() => start('vision/A-trial', { by: rajesh, trial: 1 }));
  assert.ok([403, 422].includes(ofPlatform[0]));
});

test('RULE-CFG-44, AD-9: nobody ends an own template with a draft of a colleague that the page did not show', async (t) => {
  const { ofProject, good, refused, entriesOf } = await libraryPagesOf(t);
  const own = ofProject();
  await good(own.begin());
  const { data } = await own.changeTemplate(edit());
  const { data: changed } = await own.draftTemplate(edit('Of Tom.'), { by: tom });
  const [status, , message] = await refused(() => own.end(data.version));
  assert.deepEqual([status, message.startsWith('Tom Berg changed this')], [409, true]);
  await good(own.end(data.version, { draft: changed.draft.version }));
  assert.equal(entriesOf('library_project_template_end')[0].text, 'ended the own template Vision, with its draft');
});

test('AD-9, RULE-CFG-53: a page with a draft that a colleague has put into use hears of the change, whatever revision the platform has', async (t) => {
  const { ofProject, good, refused, changeTemplate } = await libraryPagesOf(t);
  const own = ofProject();
  await changeTemplate(edit('Of the platform.'));
  const { data } = await good(own.begin()); // it begins with r0.2 of the platform
  const body = { seen: data.draft.version, begun_from: 'r0.2', content: data.draft.content };
  await own.draftTemplate(edit('Of Tom.'), { by: tom });
  const { draft } = (await good(own.template())).data;
  await good(own.useTemplate({ version: draft.version, reason: REASON }, { by: tom }));
  assert.deepEqual((await refused(() => own.putTemplate(body))).slice(0, 2), [409, 'changed']);
});

test('RULE-CFG-44, AD-9: the draft of an own template is one for its admins, and an old page changes nothing', async (t) => {
  const { ofProject, good, refused } = await libraryPagesOf(t);
  const own = ofProject();
  await good(own.begin());
  await own.draftTemplate(edit(), { by: tom });
  const { data } = await good(own.template());
  const body = { seen: 1, begun_from: 'r0.1', content: data.content };
  assert.equal((await refused(() => own.putTemplate(body)))[0], 409);
  assert.equal((await refused(() => own.useTemplate({ version: 1, reason: REASON })))[0], 409);
  assert.equal((await refused(() => own.useTemplate({ version: 2, reason: ' ' })))[0], 422);
  const moved = { ...body, seen: 2, begun_from: 'r0.7' };
  assert.equal((await refused(() => own.putTemplate(moved)))[1], 'RULE-CFG-44');
});
