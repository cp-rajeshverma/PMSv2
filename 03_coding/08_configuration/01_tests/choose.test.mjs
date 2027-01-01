// Which model a prompt gets. The table in the BRD, "Which model", worked out by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choose, warningsOf } from '../02_code/sia/server/choose.mjs';
import first from '../02_code/sia/server/first-configuration.json' with { type: 'json' };

const [OPUS, SONNET] = ['claude-opus-5-6', 'claude-sonnet-5-6'];
const priced = (model) => ({ model, offered: true, prices: [{}] });
const ABOUT = { content: first, excluded: [], prices: [priced(OPUS), priced(SONNET)], isSet: () => true };
const PROMPT = { kind: 'draft', stage: 0, chunk: 'B', characters: 9400 };
const chosen = (prompt = {}, about = {}) => {
  const { rule, order, suggested } = choose({ ...PROMPT, ...prompt }, { ...ABOUT, ...about });
  return [rule, order.map(({ model, state, why }) => [model.name, state, why]), suggested?.model.model ?? null];
};
const [DRAFTING, SECOND, QUESTIONS] = ['Drafting', 'Drafting, second choice', 'Questions'];
const BOTH = [
  [DRAFTING, 'use', null],
  [SECOND, 'next', null],
];
const without = (index, changes) => ({
  ...first,
  models: first.models.map((one, at) => (at === index ? { ...one, ...changes } : one)),
});

test('BR-CFG-10, RULE-CFG-20, RULE-CFG-21: every line of the example has the order that was worked out by hand', () => {
  const ofQuestions = [
    [QUESTIONS, 'use', null],
    [DRAFTING, 'next', null],
  ];
  assert.deepEqual(chosen({ kind: 'questions', chunk: null, characters: 6900 }), [1, ofQuestions, SONNET]);
  assert.deepEqual(chosen(), [2, BOTH, OPUS]);
  assert.deepEqual(chosen({}, { excluded: [OPUS] }), [
    2,
    [
      [DRAFTING, 'skipped', 'It is not allowed in this project.'],
      [SECOND, 'use', null],
    ],
    SONNET,
  ]);
  assert.deepEqual(chosen({ characters: 400_000 }), [2, BOTH, OPUS]);
  assert.deepEqual(chosen({ characters: 400_001 }), [null, [], null]);
  const noKey = [DRAFTING, SECOND].map((name) => [name, 'skipped', 'Its key is not set on the server.']);
  assert.deepEqual(chosen({}, { isSet: () => false }), [2, noKey, OPUS]);
});

test('RULE-CFG-19: a model needs the offer here and in the price list, a price and a key', () => {
  const states = (about) => chosen({}, about)[1][0].slice(1);
  assert.deepEqual(states({ content: without(0, { offered: false }) }), ['skipped', 'It is not offered here.']);
  const opus = (more) => ({ prices: [{ ...priced(OPUS), ...more }, priced(SONNET)] });
  assert.deepEqual(states(opus({ offered: false })), ['skipped', 'It is not offered in the price list.']);
  assert.deepEqual(states({ prices: [priced(SONNET)] }), ['skipped', 'It is not offered in the price list.']);
  assert.deepEqual(states(opus({ prices: [] })), ['skipped', 'It has no price.']);
});

test('RULE-CFG-21, RULE-CFG-23: a prompt that is too large for one model goes to the next, also as a suggestion', () => {
  const content = without(0, { largest_prompt: 9399 });
  const large = [DRAFTING, 'skipped', 'The prompt is too large for it.'];
  assert.deepEqual(chosen({}, { content }), [2, [large, [SECOND, 'use', null]], SONNET]);
  assert.deepEqual(chosen({ characters: 9399 }, { content }), [2, BOTH, OPUS]);
  // The key is the last reason, because the others count for copy and paste too.
  assert.deepEqual(chosen({}, { content, isSet: () => false })[2], SONNET);
});

test('RULE-CFG-20: the first rule from the top counts, by kind, stage, chunk and both sizes', () => {
  const rule = (use, more) => ({ ...first.rules[1], largest: null, use: [use], ...more });
  const rules = [
    rule('questions', { kind: 'questions' }),
    rule('questions', { stage: 2 }),
    rule('questions', { chunk: 'C' }),
    rule('questions', { smallest: 9401 }),
    rule('questions', { largest: 9399 }),
    rule('drafting', { kind: null, smallest: 9400, largest: 9400 }),
    rule('questions', {}),
  ];
  const at = (prompt) => chosen(prompt, { content: { ...first, rules } })[0];
  assert.deepEqual(
    [{}, { kind: 'questions' }, { stage: 2 }, { chunk: 'C' }, { characters: 9401 }, { characters: 9399 }].map(at),
    [6, 1, 2, 3, 4, 5],
  );
});

test('BR-CFG-10: a rule that is never reached and a kind without a rule are named', () => {
  assert.deepEqual(warningsOf(first), []);
  const [questions, draft] = first.rules;
  const lost = 'Rule 3 is never used, because rule 2 fits everything before it.';
  assert.deepEqual(warningsOf({ rules: [questions, draft, { ...draft, chunk: 'B', largest: 5 }] }), [lost]);
  assert.deepEqual(warningsOf({ rules: [questions, draft, { ...draft, largest: 400_001 }] }), []);
  assert.deepEqual(warningsOf({ rules: [questions, draft, { ...draft, largest: null }] }), []);
  assert.deepEqual(warningsOf({ rules: [questions, { ...draft, chunk: 'B' }, draft] }), []);
  assert.deepEqual(warningsOf({ rules: [draft] }), [
    'Asking what is missing has no rule, so it is only possible with copy and paste.',
  ]);
  assert.deepEqual(warningsOf({ rules: [{ ...questions, kind: null }] }), []);
});
