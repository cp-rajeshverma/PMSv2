// The examples of the BRD, calculated by hand there, and what lies between them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moneyText } from '../02_code/packages/server/money.mjs';
import { sumOf } from '../02_code/packages/server/sums.mjs';
import {
  amountOf,
  costOf,
  dollarsText,
  perTenOf,
  perTokenText,
  rowFor,
  tokensOf,
} from '../02_code/sia/server/calculate.mjs';
import firstModels from '../02_code/sia/server/first-models.json' with { type: 'json' };
import { lineOf } from '../02_code/sia/server/line.mjs';
import { beginningOf, sessionOf } from '../02_code/sia/server/sessions.mjs';

const OPUS = [{ prompt_over: 0, input: 4_000_000, output: 20_000_000 }];
const HAIKU = [
  { prompt_over: 0, input: 100_000, output: 500_000 },
  { prompt_over: 100_000, input: 500_000, output: 2_500_000 },
];
const cost = (rows, input, output) => costOf({ input, output }, rowFor(rows, input));

test('RULE-USE-08, RULE-USE-09: characters divided by those of one token, rounded up for prompt and answer', () => {
  for (const [characters, perTen, tokens] of [
    [3424, 27, 1269],
    [2700, 27, 1000],
    [2701, 27, 1001],
    [3424, 30, 1142],
    [2700, 30, 900],
    [4774, 27, 1769],
    [600, 27, 223],
    [5400, 27, 2000],
    [1, 200, 1],
    [1, 10, 1],
    [200_000, 10, 200_000],
  ])
    assert.equal(tokensOf(characters, perTen), tokens, `${characters} ${perTen}`);
  assert.deepEqual(['1', '2.7', '3', '20.0', '1.1'].map(perTenOf), [10, 27, 30, 200, 11]);
  assert.deepEqual([10, 27, 30, 200].map(perTokenText), ['1', '2.7', '3', '20']);
});

test('RULE-USE-13, BR-USE-02: the cost of the examples, rounded once to a millionth of a dollar', () => {
  assert.equal(cost(OPUS, 1269, 1000), 25_076);
  assert.equal(cost(OPUS, 1769, 223), 11_536);
  assert.equal(cost(OPUS, 1269, 2000), 45_076);
  assert.equal(cost(HAIKU, 4, 1), 1);
  // Half upwards, and once: each part alone would be rounded up too, and give one more.
  const half = [{ prompt_over: 0, input: 500_000, output: 500_000 }];
  assert.deepEqual([cost(half, 1, 0), cost(half, 1, 1), cost(half, 1, 2)], [1, 1, 2]);
  assert.equal(cost([{ prompt_over: 0, input: 499_999, output: 0 }], 1, 0), 0);
  // Larger than a decimal number of JavaScript is exact.
  assert.equal(cost([{ prompt_over: 0, input: 9_999_999_999, output: 0 }], 900_001, 0), 9_000_009_999);
});

test('RULE-USE-14: other prices for a prompt over the limit, for the whole entry', () => {
  assert.equal(cost(HAIKU, 100_000, 1000), 10_500);
  assert.equal(cost(HAIKU, 100_001, 1000), 52_501);
  assert.equal(cost(HAIKU.toReversed(), 100_001, 1000), 52_501);
});

test('RULE-USE-17: two decimal places, half upwards, and less than one cent is said', () => {
  for (const [amount, text] of [
    [25_076, '$0.03'],
    [11_536, '$0.01'],
    [10_500, '$0.01'],
    [52_501, '$0.05'],
    [1, 'less than $0.01'],
    [9_999, 'less than $0.01'],
    [10_000, '$0.01'],
    [14_999, '$0.01'],
    [15_000, '$0.02'],
    [0, '$0.00'],
    [461_020_000, '$461.02'],
    [1_234_567_890_000, '$1,234,567.89'],
  ])
    assert.equal(moneyText(amount), text, String(amount));
});

test('BR-USE-04: prices are texts on the way, so nothing is lost', () => {
  for (const [text, amount] of [
    ['4', 4_000_000],
    ['0.125', 125_000],
    ['0.000001', 1],
    ['9999.999999', 9_999_999_999],
    ['0', 0],
  ])
    assert.deepEqual([amountOf(text), dollarsText(amount)], [amount, text]);
  assert.deepEqual([amountOf('0.10'), amountOf('4.0')], [100_000, 4_000_000]);
});

const group = (source, entries, tokens, amount, priced = amount === null ? 0 : entries) => ({
  ...{ source, entries, tokens, cost: amount, priced },
});
test('RULE-USE-16, RULE-USE-10, BR-USE-03: a sum says what is estimated and what has no price', () => {
  const day = [group('estimated', 3, 7303, 56_612, 2)];
  assert.deepEqual(sumOf(day), {
    ...{ entries: 3, tokens: 7303, tokens_estimated: 7303, without_price: 1 },
    ...{ cost: { amount: 56_612, text: '$0.06' }, cost_estimated: { amount: 56_612, text: '$0.06' } },
  });
  assert.deepEqual(sumOf([group('measured', 1, 5, 7), group('estimated', 1, 2042, null)]), {
    ...{ entries: 2, tokens: 2047, tokens_estimated: 2042, without_price: 1 },
    ...{ cost: { amount: 7, text: 'less than $0.01' }, cost_estimated: null },
  });
  for (const [groups, line] of [
    [day, '7,303 tokens, $0.06, estimated. 1 entry has no price'],
    [[group('estimated', 3, 7303, 5, 1)], '7,303 tokens, less than $0.01, estimated. 2 entries have no price'],
    [[group('estimated', 1, 2042, null)], '2,042 tokens, no price, estimated'],
    [[group('measured', 1, 638_181, 1_276_300)], '638,181 tokens, $1.28'],
    [[group('measured', 1, 5, 0), group('estimated', 1, 2, 9)], '7 tokens, less than $0.01, partly estimated'],
    [[group('measured', 1, 1, 0)], '1 token, $0.00'],
    [[], 'Not measured yet'],
  ])
    assert.equal(lineOf(groups), line);
});

test('RULE-USE-06: an entry begins with its prompt, up to 60 minutes before its end', () => {
  const END = '2026-12-19T09:12:00Z';
  for (const [made, begin] of [
    ['2026-12-19T09:05:00Z', '2026-12-19T09:05:00Z'],
    ['2026-12-19T08:12:00Z', '2026-12-19T08:12:00Z'], // exactly 60
    ['2026-12-19T08:11:59Z', END],
    ['2026-12-19T08:00:00Z', END],
    ['2026-12-19T09:12:01Z', END], // in the future
    [END, END],
    ['2026-13-45T99:00:00Z', END], // the form is right, and there is no such time
    [undefined, END],
  ])
    assert.equal(beginningOf(made, END), begin, made);
});

test('RULE-USE-18: at most 60 minutes between the end of one entry and the beginning of the next', () => {
  const last = { ended_at: '2026-12-19T09:12:00Z', session: 'first' };
  const session = (begin, before = last) => sessionOf(before, begin, () => 'new');
  assert.equal(session('2026-12-19T10:12:00Z'), 'first');
  assert.equal(session('2026-12-19T10:12:01Z'), 'new');
  assert.equal(session('2026-12-19T09:00:00Z'), 'first'); // it began before the other ended
  assert.equal(
    sessionOf(undefined, '2026-12-19T09:13:00Z', () => 'new'),
    'new',
  );
});

test('BR-USE-04, RULE-USE-12: the first price list is that of the token log, so both calculate alike', async () => {
  const file = new URL('../../../docs/usage/model-prices.json', import.meta.url);
  const { default: logged } = await import(file, { with: { type: 'json' } });
  const numbers = (rates) => Object.fromEntries(Object.entries(rates).map(([name, text]) => [name, Number(text)]));
  assert.deepEqual(firstModels.map(({ model }) => model).sort(), Object.keys(logged.models).sort());
  for (const { model, characters_per_token: per, price } of firstModels) {
    const { over_100k_prompt: long, ...rates } = logged.models[model];
    assert.deepEqual([numbers(price.rates), per], [rates, '2.7'], model);
    assert.deepEqual(
      price.long_prompt && [price.long_prompt.over, numbers(price.long_prompt.rates)],
      long ? [100_000, long] : null,
    );
  }
});
