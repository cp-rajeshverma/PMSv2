// The template of the journeys on its page, and "SIA asks a model" (BR-CFG-20, RULE-CFG-50, BR-CFG-13, RULE-CFG-20).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mockupAnswer, mockupsOf } from './mockups.mjs';
import { paul, rajesh, tom } from './place.mjs';
import { journeyText, planningOf, planText, textAnswer } from './planning.mjs';

/** SDC has an own template with a changed draft: the answers of a customer are only for that. The plan is saved. id: of the template. */
async function trialOf(t, { id = 'journeys', placeOf = planningOf } = {}) {
  const TEMPLATE = `/projects/SDC/templates/${id}`;
  const place = await placeOf(t);
  const { send, cookies, good, plan } = place;
  await plan();
  let count = 0;
  const go = (method, path, body, by = rajesh) => {
    count += 1;
    const key = method === 'POST' ? { key: `key-of-a-template-${count}` } : {};
    return send(method, `${TEMPLATE}${path}`, { cookie: cookies[by], ...key, ...(body ? { body } : {}) });
  };
  const { content } = (await good(go('POST', '/own'))).data.draft;
  const chunks = content.chunks.map((one) => ({ ...one, instructions: `Be short. ${one.instructions}` }));
  const saved = await good(go('PUT', '/draft', { seen: 1, begun_from: 'r0.1', content: { ...content, chunks } }));
  assert.deepEqual(saved.data.draft.mistakes, []);
  const tried = (prompt, more) => go('POST', '/trial', { version: 2, project: 'SDC', run: 'RUN-001', prompt, ...more });
  const check = (prompt, content_, made_from) =>
    go('POST', '/trial/check', { version: 2, project: 'SDC', run: 'RUN-001', prompt, content: content_, made_from });
  return { ...place, go, tried, check };
}

test('RULE-CFG-50, DIS-07: a draft of the template is tried with the plan and with one journey of a run, and nothing is saved there', async (t) => {
  const { tried, check, good, everything, readPrompt, draftRows } = await trialOf(t);
  for (const [prompt, text] of [
    ['PLAN', planText()],
    ['UJ-01', journeyText()],
  ]) {
    const { data } = await good(tried(prompt));
    assert.equal(data.prompt, `journeys/${prompt}-own-trial`);
    assert.ok(data.text.includes('Be short.') && !(await good(readPrompt(prompt))).data.text.includes('Be short.'));
    const before = [everything().length, JSON.stringify(draftRows())];
    const bad = await good(check(prompt, 'Some text', data.made_from));
    assert.deepEqual([bad.data.tried, bad.data.checks[0].result], [false, 'blocking']);
    const fine = await good(check(prompt, textAnswer(text), data.made_from));
    assert.deepEqual([fine.data.tried, fine.data.checks[0].result], [true, 'passed'], JSON.stringify(fine.data));
    assert.deepEqual([everything().length, JSON.stringify(draftRows())], before);
  }
});

test('RULE-CFG-50, DIS-08: a draft of the template of the mockups is tried with one screen, and nothing is saved or shown', async (t) => {
  const { tried, check, good, everything, mockupPrompt, draftRows } = await trialOf(t, {
    id: 'mockups',
    placeOf: mockupsOf,
  });
  const { data } = await good(tried('SCR-02'));
  assert.equal(data.prompt, 'mockups/SCR-02-own-trial');
  assert.ok(data.text.includes('Be short.') && !(await good(mockupPrompt('SCR-02'))).data.text.includes('Be short.'));
  const before = [everything().length, JSON.stringify(draftRows())];
  const bad = await good(check('SCR-02', mockupAnswer('<script>x</script>'), data.made_from));
  assert.deepEqual([bad.data.tried, bad.data.checks[0].result], [true, 'blocking']);
  const fine = await good(check('SCR-02', mockupAnswer(), data.made_from));
  assert.deepEqual([fine.data.tried, fine.data.checks[0].result], [true, 'passed'], JSON.stringify(fine.data));
  assert.deepEqual([everything().length, JSON.stringify(draftRows())], before);
  for (const prompt of ['PLAN', 'UJ-01', 'SCR-09']) assert.equal((await tried(prompt)).status, 404, prompt);
  assert.equal((await tried('SCREEN')).status, 400);
});

test('RULE-CFG-50: only a journey that the run has can be tried, and only by who changes the template', async (t) => {
  const { tried } = await trialOf(t);
  assert.equal((await tried('UJ-07')).status, 404);
  assert.equal((await tried('SCR-01')).status, 404); // a screen belongs to the template of the mockups
  for (const prompt of ['JOURNEY', 'UJ-1', 'SCREEN', 'SCR-1']) assert.equal((await tried(prompt)).status, 400, prompt);
  assert.equal((await tried('PLAN', {})).status, 200);
  const other = await trialOf(t);
  assert.equal(
    (await other.go('POST', '/trial', { version: 2, project: 'SDC', run: 'RUN-001', prompt: 'PLAN' }, paul)).status,
    403,
  );
});

test('RULE-CFG-52: an own template counts once it is in use, and an answer to the other one gets a warning', async (t) => {
  const { go, good, readPrompt, madeBy, found, keep } = await trialOf(t);
  const earlier = await madeBy('UJ-01');
  await good(go('POST', '/use', { version: 2, reason: 'Agreed' }));
  const { data } = await good(readPrompt('UJ-01'));
  assert.ok(data.text.includes('Be short.'));
  assert.equal(data.made_from.template_of, 'project');
  assert.deepEqual(await found('UJ-01', journeyText(), 'warning', { made_from: earlier }), [
    'The template changed since the prompt of this text was made.',
  ]);
  await keep('UJ-01', journeyText());
});

test('BR-CFG-13, RULE-CFG-20, RULE-CFG-30: a model gets exactly the prompt of the page, and is chosen by plan or journey', async (t) => {
  const { discovery, good, readPrompt, person, plan } = await planningOf(t);
  await plan();
  const { journeyPrompts: prompts } = discovery;
  const where = { code: 'SDC', run: 'RUN-001' };
  for (const [prompt, chunk] of [
    ['PLAN', 'PLAN'],
    ['UJ-01', 'JOURNEY'],
  ]) {
    const { data } = await good(readPrompt(prompt));
    const made = prompts.promptFor(person(tom), { ...where, prompt });
    assert.deepEqual([made.text, made.characters, made.made_from], [data.text, data.characters, data.made_from]);
    assert.deepEqual([made.kind, made.chunk], ['draft', chunk]);
    assert.deepEqual(made.about, {
      ...{ stage: 1, use_case: 'Journeys and screens', type: 'Draft', subtype: `Chunk ${prompt}` },
      text: `Journeys and screens chunk ${prompt} drafted`,
    });
  }
  assert.deepEqual(prompts.chunks(), ['PLAN', 'JOURNEY']);
  assert.deepEqual(['PLAN', 'UJ-01', 'UJ-01-trial'].map(prompts.titleOf), [
    'the plan of the journeys',
    'the journey UJ-01',
    'the journey UJ-01, with a draft of its template',
  ]);
  assert.deepEqual(
    [tom, paul].map((id) => prompts.mayWrite(person(id), 'SDC', 'PLAN')),
    [true, false],
  );
  assert.throws(() => prompts.promptFor(person(paul), { ...where, prompt: 'PLAN' }), { status: 403 });
  assert.throws(() => prompts.promptFor(person(tom), { ...where, prompt: 'UJ-09' }), { status: 404 });
});

test('BR-CFG-13, RULE-CFG-20, RULE-DIS-40: a model gets the prompt of a mockup as the page has it, and is chosen by "SCREEN"', async (t) => {
  const { discovery, good, mockupPrompt, person } = await mockupsOf(t);
  const { mockupPrompts: prompts } = discovery;
  const where = { code: 'SDC', run: 'RUN-001', prompt: 'SCR-02' };
  const { data } = await good(mockupPrompt('SCR-02'));
  const made = prompts.promptFor(person(tom), where);
  assert.deepEqual([made.text, made.made_from, made.kind, made.chunk], [data.text, data.made_from, 'draft', 'SCREEN']);
  assert.deepEqual(made.about, {
    ...{ stage: 1, use_case: 'Mockups', type: 'Draft', subtype: 'Chunk SCR-02', text: 'Mockups chunk SCR-02 drafted' },
  });
  assert.deepEqual([prompts.name, prompts.chunks()], ['mockups', ['SCREEN']]);
  assert.equal(prompts.titleOf('SCR-02-trial'), 'the mockup SCR-02, with a draft of its template');
  assert.throws(() => prompts.promptFor(person(paul), where), { status: 403 });
  assert.throws(() => prompts.promptFor(person(tom), { ...where, prompt: 'UJ-01' }), { status: 404 });
});

test('RULE-CFG-20: a stage with several templates is one choice for a rule, with the chunks of all of them', async (t) => {
  const { send, cookies, good } = await planningOf(t);
  const { data } = await good(send('GET', '/model-configuration', { cookie: cookies[1] }));
  assert.deepEqual(
    data.choices.stages.map(({ stage, chunks }) => [stage, chunks]),
    [
      [0, ['A', 'B', 'C', 'D', 'E']],
      [1, ['PLAN', 'JOURNEY', 'SCREEN']],
    ],
  );
});

test('S07-1: a run of the largest size is read, checked and saved in time: 50 journeys and 100 screens', async (t) => {
  const place = await planningOf(t);
  const two = (number) => String(number).padStart(2, '0');
  const list = (count, form) => Array.from({ length: count }, (_, index) => form(two(index + 1), index));
  const screens = list(100, (n) => [`SCR-${n}`, `Screen ${n}`, 'x']);
  const rows = (name = 'Journey') =>
    list(50, (n, index) => {
      const mine = [`SCR-${two(index * 2 + 1)}`, `SCR-${two(index * 2 + 2)}`];
      return [`UJ-${n}`, `${name} ${n}`, 'PER-01', 'NT-0001, NT-0002', mine.join(', ')];
    });
  await place.plan({ journeys: rows(), screens });
  const text = (index) => {
    const [one, other] = [two(index * 2 + 1), two(index * 2 + 2)];
    const long = Array.from({ length: 250 }, () => ['What can go wrong here', 'x'.repeat(200)]);
    return journeyText({
      steps: [
        ['1', 'a', 'b', 'SCR-01', 'NT-0001, NT-0002'],
        ['2', 'a', 'b', 'SCR-02', ''],
      ],
      wrong: long,
    })
      .replaceAll('SCR-01', `SCR-${one}`)
      .replaceAll(/SCR-02(?!\d)/g, `SCR-${other}`);
  };
  for (let index = 0; index < 50; index += 1) await place.keep(`UJ-${two(index + 1)}`, text(index));
  const times = {};
  const timed = async (name, work) => {
    const begun = performance.now();
    const result = await work();
    times[name] = Math.round(performance.now() - begun);
    return result;
  };
  await timed('all', () => place.all());
  await timed('chunk', () => place.one('UJ-50'));
  const [id] = await place.say(['Something else']);
  await place.translate([{ expectation: id, understood: 'x', requirements: [{ action: 'end', of: 'NT-0001' }] }]);
  await timed('expectations', () => place.open());
  const body = await place.bodyFor('PLAN', planText({ journeys: rows('Other'), screens }));
  await timed('save', () => place.good(place.put('PLAN', body))); // marks every journey
  assert.equal((await place.states()).filter((one) => one.includes('needs_regeneration')).length, 50);
  await timed('confirm', () => place.yes(id));
  // S07-1 wants 1 second, and the design 200 ms. Other tests run beside this one, so it is compared with the standard.
  for (const [name, time] of Object.entries(times)) assert.ok(time < 1000, `${name} took ${time} ms`);
  t.diagnostic(
    Object.entries(times)
      .map((one) => one.join(' '))
      .join(', '),
  );
});
