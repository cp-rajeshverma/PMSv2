// Models with their use, and the rules: reading, saving, trying, keys.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example, HAIKU, KEY, meera, modelsOf, OPUS, paul, rajesh, SONNET, storedSender } from './models-place.mjs';

const NEW = {
  ...{ id: null, name: 'Quick', model: HAIKU, use: 'Short texts', effort: 'low', largest_prompt: 1000 },
  ...{ longest_answer: 1000, key_name: KEY, data_note: '', offered: true },
};
const RULE = { kind: 'draft', stage: 0, chunk: 'A', smallest: null, largest: null, use: ['Quick'] };

test('BR-CFG-09, RULE-CFG-18, S03-10: a new installation has the models and rules of the example, and nobody can call yet', async (t) => {
  const place = await modelsOf(t, { limit: null });
  const { readConfiguration, callEntries, readProject } = place;
  const { data, can } = (await readConfiguration()).body;
  const wanted = example('readModelConfiguration');
  assert.deepEqual([data.content, data.states, can], [wanted.data.content, wanted.data.states, wanted.can]);
  assert.deepEqual([data.revision, data.version, data.locked, data.warnings], ['r0.1', 1, false, []]);
  assert.deepEqual(data.choices, wanted.data.choices);
  assert.equal(data.saved.by, null);
  assert.deepEqual(
    callEntries().map(({ action, user_name, text }) => [action, user_name, text]),
    [['routing_load', 'SIA', 'loaded 3 models with their use and 2 rules']],
  );
  assert.equal((await readProject()).body.data.state, 'off');
});

test('RULE-CFG-19, RULE-CFG-25, RULE-CFG-26: people see whether a key is set, and nothing else about it', async (t) => {
  const { readConfiguration, sender, checkKey } = await modelsOf(t);
  const keys = async () =>
    (await readConfiguration()).body.data.states.map(({ key, can_be_called: can }) => [key, can.ok]);
  assert.deepEqual(await keys(), Array(3).fill(['set', true]));
  sender.result = 'not_accepted';
  const { body } = await checkKey({ key_name: KEY, model: OPUS });
  assert.deepEqual(body, example('checkKey-not-accepted'));
  assert.deepEqual(await keys(), Array(3).fill(['not_accepted', true]));
  sender.result = 'works';
  assert.deepEqual((await checkKey({ key_name: KEY, model: OPUS })).body, example('checkKey'));
  assert.deepEqual(await keys(), Array(3).fill(['set', true]));
  sender.keys.clear();
  assert.deepEqual(await keys(), Array(3).fill(['not_set', false]));
  assert.equal((await checkKey({ key_name: KEY, model: OPUS })).body.data.result, 'not_set');
  const { status, body: refusal } = await checkKey({ key_name: KEY, model: 'model-x' });
  assert.deepEqual([status, refusal.fields], [422, { model: 'This model is not in the price list.' }]);
});

test('RULE-CFG-24: "Save" changes the current revision, "Save as revision" starts the next, and earlier ones stay', async (t) => {
  const { configure, readConfiguration, callEntries, rows, readProject } = await modelsOf(t);
  const first = await configure((content) => {
    content.models[0].largest_prompt = 300_000;
  });
  assert.deepEqual([first.data.revision, first.data.version, first.data.saved.by], ['r0.1', 2, 'Meera Shah']);
  const second = await configure(
    (content) => {
      content.models.push(NEW);
      content.rules.unshift(RULE);
    },
    { as_revision: true },
  );
  const { data } = second;
  assert.deepEqual(
    [data.revision, data.version, data.revisions.map(({ revision }) => revision)],
    ['r0.2', 3, ['r0.2', 'r0.1']],
  );
  assert.deepEqual([data.content.models.at(-1).id, data.content.rules[0].use], ['quick', ['quick']]);
  const earlier = (await readConfiguration('?revision=r0.1')).body;
  assert.deepEqual([earlier.data.revision, earlier.data.content.models.length], ['r0.1', 3]);
  assert.equal(earlier.can.save.ok, false);
  assert.equal((await readConfiguration('?revision=r0.9')).status, 404);
  assert.equal(rows('model_configuration_revision').length, 2);
  const entry = callEntries().at(-1);
  assert.deepEqual([entry.text, entry.area, entry.ram_type], ['changed models and routing, r0.2', 'platform', null]);
  assert.deepEqual(JSON.parse(entry.changed), [
    ['Revision', 'r0.1', 'r0.2'],
    ['New models', '', 'Quick'],
    ['Rules', '2 rules', '3 rules'],
  ]);
  assert.doesNotMatch(JSON.stringify(callEntries()), /SIA_KEY/);
  assert.equal((await readProject()).body.data.models.length, 3);
});

test('AD-9, S03-4: a save on top of another one is refused, and a repeat of the same one is not', async (t) => {
  const { readConfiguration, saveConfiguration, refused, rows, callEntries } = await modelsOf(t);
  const { content } = (await readConfiguration()).body.data;
  content.models.push(NEW);
  const body = { version: 1, as_revision: true, content };
  assert.equal((await saveConfiguration(body)).status, 200);
  const before = [rows('model_configuration_revision'), callEntries()];
  const again = await saveConfiguration(body);
  assert.deepEqual([again.status, again.body.data.version], [200, 2]);
  assert.deepEqual([rows('model_configuration_revision'), callEntries()], before);
  const other = structuredClone(body);
  other.content.models[0].name = 'Other';
  const [status, code, text] = await refused(() => saveConfiguration(other));
  assert.deepEqual([status, code, text], [409, 'changed', 'You changed this in the meantime, so nothing was saved.']);
  const same = await saveConfiguration({ version: 2, as_revision: false, content: again.body.data.content });
  assert.deepEqual([same.status, same.body.data.version], [200, 2]); // nothing has changed
});

test('RULE-CFG-18: every mistake stands at its field, and nothing is saved', async (t) => {
  const { readConfiguration, saveConfiguration, refused } = await modelsOf(t);
  const { content } = (await readConfiguration()).body.data;
  const wrong = async (work) => {
    const given = structuredClone(content);
    work(given);
    const [status, , , fields] = await refused(() =>
      saveConfiguration({ version: 1, as_revision: false, content: given }),
    );
    return [status, fields];
  };
  const TAKEN = 'There is a model with this name already.';
  for (const [work, field, text] of [
    [({ models }) => models.push({ ...NEW, name: 'drafting' }), 'models.3.name', TAKEN],
    [
      ({ models }) => models.push({ ...NEW, model: 'model-x' }),
      'models.3.model',
      'This model is not in the price list.',
    ],
    [
      ({ models }) => models.push({ ...NEW, id: 'gone' }),
      'models.3.name',
      'This model is not there any more. Add it again.',
    ],
    [
      ({ models }) => models.push({ ...NEW, name: ' - ' }),
      'models.3.name',
      'Enter a name in one line, with letters or numbers.',
    ],
    [({ models }) => models.push({ ...NEW, use: 'a\nb' }), 'models.3.use', 'Enter one line with letters or numbers.'],
    [({ rules }) => rules.push(RULE), 'rules.2.use.0', 'This model does not exist. Choose another one.'],
    [
      ({ rules }) => rules.push({ ...RULE, use: ['drafting', 'Drafting'] }),
      'rules.2.use.1',
      'This model does not exist. Choose another one.',
    ],
    [
      ({ rules }) => rules.push({ ...RULE, use: ['drafting'], smallest: 5, largest: 4 }),
      'rules.2.smallest',
      'The smallest size is above the largest one.',
    ],
  ]) {
    const [status, fields] = await wrong(work);
    assert.deepEqual([status, fields[field]], [422, text], field);
  }
});

test('RULE-CFG-25, RULE-CFG-26, RULE-CFG-27: a key and any other variable are refused, and never repeated', async (t) => {
  const { readConfiguration, saveConfiguration, checkKey, refused, lines, callEntries } = await modelsOf(t);
  const { content } = (await readConfiguration()).body.data;
  const key = ['sk', 'ant', 'invented'].join('-');
  const answers = [];
  for (const [field, value, wanted] of [
    ['key_name', key, 400],
    ['key_name', 'SMTP_PASSWORD', 400],
    ['name', key, 422],
    ['use', `It is ${key}`, 422],
    ['data_note', key, 422],
  ]) {
    const given = structuredClone(content);
    given.models[0][field] = value;
    const found = await refused(() => saveConfiguration({ version: 1, as_revision: false, content: given }));
    assert.deepEqual([found[0], Object.keys(found[3])], [wanted, [`models.0.${field}`]]);
    answers.push(found);
  }
  assert.equal((await checkKey({ key_name: 'SMTP_PASSWORD', model: OPUS })).status, 400);
  assert.doesNotMatch(JSON.stringify([answers, lines, callEntries()]), /invented|SMTP/);
});

test('BR-CFG-11, RULE-CFG-20, RULE-CFG-21: a prompt is tried against rules that are not saved, and nothing is sent or saved', async (t) => {
  const { readConfiguration, tryPrompt, exclude, everything, sender } = await modelsOf(t);
  const { content } = (await readConfiguration()).body.data;
  const prompt = { kind: 'draft', stage: 0, chunk: 'B', characters: 9400, project: null };
  await exclude(OPUS);
  const before = everything();
  const tried = async (more = {}) => (await tryPrompt({ content, ...prompt, ...more })).body;
  assert.deepEqual(await tried(), example('tryPrompt'));
  assert.deepEqual(await tried({ project: 'SDC' }), example('tryPrompt-excluded'));
  assert.deepEqual(await tried({ characters: 400_001 }), example('tryPrompt-no-rule'));
  const changed = structuredClone(content);
  changed.models.push(NEW);
  changed.rules.unshift({ ...RULE, chunk: 'B' });
  const { data } = await tried({ content: changed, characters: 1000 });
  assert.deepEqual([data.rule, data.order[0].name, data.order[0].state], [1, 'Quick', 'use']);
  assert.deepEqual((await tried({ project: 'NONE' })).fields, { project: 'This project does not exist.' });
  assert.deepEqual([everything(), sender.sent, sender.checks], [before, [], []]);
});

test('S05-3, BR-CFG-09: only a platform admin reads or changes the configuration, tries a prompt or checks a key', async (t) => {
  const { readConfiguration, saveConfiguration, tryPrompt, checkKey, listProjects, refused } = await modelsOf(t);
  const { content } = (await readConfiguration()).body.data;
  const prompt = { content, kind: 'draft', stage: 0, chunk: 'B', characters: 9400, project: null };
  for (const by of [rajesh, paul])
    for (const work of [
      () => readConfiguration('', { by }),
      () => saveConfiguration({ version: 1, as_revision: false, content }, { by }),
      () => tryPrompt(prompt, { by }),
      () => checkKey({ key_name: KEY, model: OPUS }, { by }),
      () => listProjects({ by }),
    ])
      assert.equal((await refused(work))[0], 403);
});

test('RULE-RUN-05, RULE-RUN-11: a run keeps the models that it began with, and a plain save is a change', async (t) => {
  const { get, configure, exclude, database } = await modelsOf(t);
  const part = async () => (await get('/RUN-001')).body.data.configuration.at(-1);
  const wanted = { part: 'models', name: 'Models and routing', at_start: 'r0.1' };
  assert.deepEqual(await part(), { ...wanted, now: 'r0.1', changed: false });
  await exclude(SONNET); // it belongs to the project and changes no text
  assert.equal((await part()).changed, false);
  await configure(({ models }) => {
    models[0].effort = 'high';
  });
  assert.deepEqual(await part(), { ...wanted, now: 'r0.1', changed: true });
  assert.ok((await get('/RUN-001')).body.data.notices.some(({ text }) => /configuration changed/.test(text)));
  // A run from before this part existed never gets it.
  database.housekeeping((transaction) => transaction.run("DELETE FROM run_configuration WHERE part = 'models'"));
  assert.equal((await part()).part, 'packs');
});

test('RULE-CFG-30: another model changes no prompt, so what a prompt is made from does not name the models', async (t) => {
  const { prompt, configure } = await modelsOf(t);
  const marks = async () => (await prompt({ by: rajesh }, 'A')).body.data.made_from.configuration;
  const before = await marks();
  assert.deepEqual(Object.keys(before), ['profile', 'packs']);
  await configure(({ models }) => {
    models[0].effort = 'high';
  });
  assert.deepEqual(await marks(), before);
});

test('S09-7: a sender without keys says that none is set, and asks nobody', async (t) => {
  const { readConfiguration } = await modelsOf(t, { sender: Object.assign(storedSender(), { isSet: () => false }) });
  const { data } = (await readConfiguration('', { by: meera })).body;
  assert.deepEqual(data.states, example('readModelConfiguration-no-key').data.states);
});
