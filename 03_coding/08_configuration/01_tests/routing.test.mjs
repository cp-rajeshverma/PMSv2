// What a person changes on the page of models and rules, before it is saved. Pure functions.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  differences,
  hasChanged,
  isKept,
  merged,
  mistakesOf,
  modelFrom,
  numberFrom,
  ruleFrom,
  withModel,
  withRuleUp,
  wrongInModel,
  wrongInRule,
} from '../02_code/sia/browser/routing.mjs';
import first from '../02_code/sia/server/first-configuration.json' with { type: 'json' };

const NEW = { ...first.models[0], id: null, name: 'Quick' };
const edited = (work) => {
  const content = structuredClone(first);
  work(content);
  return content;
};
const VALUES = {
  ...{ name: ' Quick ', model: 'claude-haiku-5-5', use: '', effort: 'low', largest_prompt: '400,000' },
  ...{ longest_answer: '1000', key_name: 'SIA_KEY_TWO', data_note: '' },
};

test('RULE-CFG-18: what is typed becomes a model, and every mistake has its field', () => {
  assert.deepEqual(wrongInModel(VALUES, ['Drafting']), {});
  assert.deepEqual(modelFrom(VALUES), {
    ...{ id: null, name: 'Quick', model: 'claude-haiku-5-5', use: '', effort: 'low', largest_prompt: 400_000 },
    ...{ longest_answer: 1000, key_name: 'SIA_KEY_TWO', data_note: '', offered: true },
  });
  assert.equal(modelFrom(VALUES, first.models[0]).offered, false); // the tick was taken away
  assert.equal(modelFrom({ ...VALUES, offered: 'on' }, first.models[0]).id, 'drafting');
  for (const [field, text] of [
    ['name', ''],
    ['name', 'DRAFTING'],
    ['model', ''],
    ['effort', ''],
    ['largest_prompt', '4,000,001'],
    ['largest_prompt', ''],
    ['longest_answer', '999'],
    ['longest_answer', '64,001'],
    ['longest_answer', 'many'],
    ['key_name', 'SMTP_PASSWORD'],
    ['key_name', ''],
  ])
    assert.deepEqual(
      Object.keys(wrongInModel({ ...VALUES, [field]: text }, ['Drafting'])),
      [field],
      `${field} ${text}`,
    );
});

test('RULE-CFG-26: whoever pastes a key is told to replace it', () => {
  const { key_name: text } = wrongInModel({ ...VALUES, key_name: ['sk', 'ant', 'x'].join('-') }, []);
  assert.equal(
    text,
    'This looks like a key. Enter only the name of the variable, and replace this key at the provider.',
  );
});

test('RULE-CFG-20, RULE-CFG-21: what is typed becomes a rule, with "any" for what is left empty', () => {
  const values = {
    kind: 'draft',
    stage: '0',
    chunk: '',
    smallest: '',
    largest: '9 400',
    'use-0': 'a',
    'use-1': '',
    'use-2': 'b',
  };
  assert.deepEqual(wrongInRule(values), {});
  assert.deepEqual(ruleFrom(values), {
    ...{ kind: 'draft', stage: 0, chunk: null, smallest: null, largest: 9400, use: ['a', 'b'] },
  });
  assert.equal(ruleFrom({ ...values, stage: '' }).stage, null);
  for (const [more, field] of [
    [{ smallest: '9401' }, 'smallest'],
    [{ smallest: 'x' }, 'smallest'],
    [{ largest: '0' }, 'largest'],
    [{ 'use-0': '' }, 'use-0'],
    [{ 'use-2': 'a' }, 'use-2'],
  ])
    assert.deepEqual(Object.keys(wrongInRule({ ...values, ...more })), [field]);
  assert.deepEqual(['', ' 1,000 ', '1.5', '-1', 'x'].map(numberFrom), [null, 1000, undefined, undefined, undefined]);
});

test('RULE-CFG-18: a rule follows a new model that gets another name, and rules change places', () => {
  const with_ = edited(({ models, rules }) => {
    models.push(NEW);
    rules[1].use = ['Quick', 'drafting'];
  });
  assert.deepEqual(withModel(with_, 3, { ...NEW, name: 'Fast' }).rules[1].use, ['Fast', 'drafting']);
  assert.deepEqual(withModel(first, 0, { ...first.models[0], name: 'Other' }).rules, first.rules);
  assert.deepEqual(withRuleUp(first, 1).rules, first.rules.toReversed());
});

test('AD-9: the changes of two people come together, and what a person changed is named beside what is saved', () => {
  const state = {
    base: first,
    content: edited(({ models }) => {
      models[0].longest_answer = 24_000;
      models[0].use = 'Mine';
      models.push(NEW);
    }),
  };
  const now = edited(({ models, rules }) => {
    models[0].longest_answer = 16_000;
    models[0].effort = 'high';
    models[1].offered = false;
    rules.pop();
  });
  const { models, rules } = merged(state, now);
  assert.deepEqual([models[0].longest_answer, models[0].use, models[0].effort], [24_000, 'Mine', 'high']);
  assert.deepEqual([models[1].offered, models.at(-1), rules], [false, NEW, now.rules]);
  assert.deepEqual(differences(state, now), [
    { label: 'What it is for of "Drafting"', mine: 'Mine', now: first.models[0].use },
    { label: 'Longest answer of "Drafting"', mine: '24000', now: '16000' },
  ]);
  const withRules = { base: first, content: edited((content) => content.rules.reverse()) };
  assert.deepEqual(merged(withRules, now).rules, first.rules.toReversed());
  assert.deepEqual(differences(withRules, now), [{ label: 'Rules', mine: '2 rules', now: '1 rule' }]);
  // A model that somebody else removed cannot stay in a rule.
  const without = edited(({ models: list }) => list.shift());
  assert.deepEqual(
    merged(withRules, without).rules.map(({ use }) => use),
    [['drafting-second-choice'], ['questions']],
  );
});

test('S11-6: what the browser kept is used only when it has the form of now', () => {
  assert.equal(isKept({ version: 1, base: first, content: first }), true);
  for (const kept of [undefined, {}, { version: 1, base: first }, { version: 'x', base: first, content: first }])
    assert.equal(isKept(kept), false);
  assert.equal(hasChanged({ base: first, content: structuredClone(first) }), false);
});

test('RULE-CFG-18: a mistake that the server found is named with its model or rule', () => {
  assert.deepEqual(mistakesOf({ 'models.0.key_name': 'Wrong.', 'rules.1.use.0': 'Gone.', other: 'Else.' }, first), [
    ...['Drafting, name of the key: Wrong.', 'Rule 2: Gone.', 'Else.'],
  ]);
});
