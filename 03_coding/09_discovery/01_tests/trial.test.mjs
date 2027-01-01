// The template of the expectations on its page, and "SIA asks a model" (BR-CFG-20, RULE-CFG-50, BR-CFG-13).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerOf, business, discoveryOf, item, meera, paul, rajesh, tom } from './place.mjs';

const TEMPLATE = '/projects/SDC/templates/expectations';
const WHERE = { project: 'SDC', run: 'RUN-001', prompt: 'next' };
/** SDC has an own template with a changed draft: the answers of a customer are only for that. */
async function trialOf(t) {
  const place = await discoveryOf(t);
  const { send, cookies, good, say } = place;
  let count = 0;
  const go = (method, path, body, by = rajesh) => {
    count += 1;
    const key = method === 'POST' ? { key: `key-of-a-template-${count}` } : {};
    return send(method, `${TEMPLATE}${path}`, { cookie: cookies[by], ...key, ...(body ? { body } : {}) });
  };
  const begun = await good(go('POST', '/own'));
  const { content } = begun.data.draft;
  const draft = content.draft.replace('Invent nothing.', 'Never invent anything.');
  await good(go('PUT', '/draft', { seen: 1, begun_from: 'r0.1', content: { ...content, draft } }));
  await say(['One']);
  return { ...place, go };
}

test('RULE-CFG-50, DIS-02: a draft of the template is tried with the expectations of a run, and nothing is saved there', async (t) => {
  const { go, good, readPrompt, ownRows } = await trialOf(t);
  const { data } = await good(go('POST', '/trial', { version: 2, ...WHERE }));
  assert.equal(data.prompt, 'expectations/next-own-trial');
  assert.ok(data.text.includes('Never invent anything.'));
  assert.ok(!(await good(readPrompt())).data.text.includes('Never invent anything.'));
  const check = (content, made_from = data.made_from) =>
    go('POST', '/trial/check', { version: 2, ...WHERE, content, made_from });
  const before = ownRows('requirement').length;
  const bad = await good(check('Some text'));
  assert.deepEqual([bad.data.tried, bad.data.checks[0].result], [false, 'blocking']);
  const state = JSON.stringify(ownRows('expectation'));
  const fine = await good(check(answerOf([item('EXP-001', [business('A')])])));
  assert.deepEqual([fine.data.tried, fine.data.checks[0].result], [true, 'passed']);
  assert.deepEqual([ownRows('requirement').length, JSON.stringify(ownRows('expectation'))], [before, state]);
  assert.equal((await check('x', { ...data.made_from, draft: 1 })).body.code, 'RULE-CFG-50');
});

test('RULE-CFG-50: a prompt that this template does not have is not found, and who may not change it cannot try it', async (t) => {
  const { go } = await trialOf(t);
  for (const prompt of ['B', 'missing'])
    assert.equal((await go('POST', '/trial', { version: 2, ...WHERE, prompt })).status, 404, prompt);
  assert.equal((await go('POST', '/trial', { version: 2, ...WHERE, prompt: 'other' })).status, 400);
  assert.equal((await go('POST', '/trial', { version: 2, ...WHERE }, paul)).status, 403);
});

test('RULE-CFG-52: an own template counts once it is in use, and an answer to the other one gets a warning', async (t) => {
  const { go, good, readPrompt, madeFrom, checkIt, saveIt } = await trialOf(t);
  const earlier = await madeFrom();
  await good(go('POST', '/use', { version: 2, reason: 'Agreed' }));
  const { data } = await good(readPrompt());
  assert.ok(data.text.includes('Never invent anything.'));
  assert.deepEqual([data.made_from.template_of, data.made_from.template], ['project', 'r0.1']);
  const content = answerOf([item('EXP-001', [business('A')])]);
  const checked = await good(checkIt({ content, made_from: earlier }));
  assert.deepEqual(checked.data.checks[0], {
    result: 'warning',
    text: 'The template changed since this prompt was made.',
  });
  await good(saveIt({ content, made_from: data.made_from }));
});

test('BR-CFG-13, RULE-CFG-30: a model gets exactly the prompt of the page, and only for somebody who may write here', async (t) => {
  const { discovery, say, good, readPrompt, person } = await discoveryOf(t);
  await say(['One']);
  const { prompts } = discovery;
  const given = { code: 'SDC', run: 'RUN-001', prompt: 'next' };
  const { data } = await good(readPrompt());
  const made = prompts.promptFor(person(tom), given);
  assert.deepEqual([made.text, made.characters, made.made_from], [data.text, data.characters, data.made_from]);
  assert.deepEqual([made.kind, made.chunk, made.about.stage, made.about.use_case], ['draft', null, 1, 'Expectations']);
  assert.deepEqual([prompts.chunks(), prompts.titleOf('next')], [[], 'the next expectations']);
  assert.deepEqual(
    [tom, meera, paul].map((id) => prompts.mayWrite(person(id), 'SDC', 'next')),
    [true, true, false],
  );
  assert.throws(() => prompts.promptFor(person(paul), given), { status: 403 });
  assert.throws(() => prompts.promptFor(person(tom), { ...given, prompt: 'B' }), { status: 404 });
});
