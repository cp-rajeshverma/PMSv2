// What the pages about usage say, without a browser: times, shares, the filters in the address, and the fields of a price.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filtersFrom, filtersOf, filtersText, isFiltered } from '../02_code/sia/browser/filters.mjs';
import { differing, fieldsFrom, priceFrom, valuesOf } from '../02_code/sia/browser/price-values.mjs';
import { costOf, costOfSum, entriesText, periodOf, shareText, tilesOf } from '../02_code/sia/browser/words.mjs';

const NOW = new Date(2026, 11, 30, 12);
const at = (day, hour, minute) => new Date(2026, 11, day, hour, minute).toISOString();
const sum = (more) => ({
  ...{ entries: 3, tokens: 7303, tokens_estimated: 7303 },
  ...{ cost: { amount: 56612, text: '$0.06' }, cost_estimated: { amount: 56612, text: '$0.06' }, without_price: 1 },
  ...more,
});

test('RULE-USE-10: a sum says how much of it is estimated', () => {
  assert.equal(shareText(sum()), 'All estimated');
  assert.equal(shareText(sum({ tokens_estimated: 0 })), 'All measured');
  assert.equal(shareText(sum({ tokens: 769118, tokens_estimated: 11841 })), '11,841 of them estimated');
});

test('RULE-USE-16: without a price a cost is "No price" and never 0, and a sum says how many entries are missing', () => {
  assert.match(String(costOf(null)), /No price/);
  assert.equal(costOf({ amount: 0, text: '$0.00' }), '$0.00'); // a price of 0 is known
  assert.match(String(costOfSum(sum())), /^\$0\.06<br>.*1 entry has no price/);
  assert.match(String(costOfSum(sum({ without_price: 2 }))), /2 entries have no price/);
  assert.doesNotMatch(String(costOfSum(sum({ cost: null }))), /entry has/); // "No price" says it already
  const tiles = String(tilesOf(sum({ cost: null, cost_estimated: null, without_price: 3 }), ''));
  assert.match(tiles, /No price.*3 entries have no price/);
  assert.doesNotMatch(tiles, /\$|null/);
});

test('RULE-USE-17: the page shows the text of the server and rounds nothing itself', () => {
  assert.equal(costOf({ amount: 1, text: 'less than $0.01' }), 'less than $0.01');
  assert.equal(costOf({ amount: 999999999, text: 'as the server says' }), 'as the server says');
  assert.match(String(tilesOf(sum({ cost: { amount: 1, text: 'said' } }), '')), /said/);
});

test('BR-USE-06: without any entry the tiles have no price and no share, because there is nothing to price', () => {
  const none = sum({ entries: 0, tokens: 0, tokens_estimated: 0, cost: null, cost_estimated: null, without_price: 0 });
  assert.doesNotMatch(String(tilesOf(none, 'With these filters')), /No price|measured|estimated|\$/);
});

test('an entry shows its day once, a second one only when it ends on another day', () => {
  assert.deepEqual(periodOf(at(19, 11, 20), at(19, 11, 25), NOW), ['19 Dec 2026', '11:20 to 11:25']);
  assert.deepEqual(periodOf(at(24, 18, 59), at(25, 5, 52), NOW), ['24 Dec 2026', '18:59 to 25 Dec 2026, 05:52']);
  assert.deepEqual(periodOf(at(30, 9, 12), at(30, 9, 12), NOW), ['Today', '09:12']); // the beginning is not known
  assert.deepEqual(periodOf(at(29, 23, 50), at(30, 0, 5), NOW), ['Yesterday', '23:50 to today, 00:05']);
  assert.deepEqual([entriesText(1), entriesText(1234)], ['1 entry', '1,234 entries']);
});

test('BR-USE-06: the filters are in the address, and what is wrong there is ignored', () => {
  const all = { run: 'RUN-003', stage: '0', source: 'estimated', page: '2' };
  assert.equal(filtersText(all), 'run=RUN-003&stage=0&source=estimated&page=2');
  assert.deepEqual(filtersFrom(filtersText(all)), all);
  assert.equal(filtersFrom('run=none').run, 'none');
  const none = { run: '', stage: '', source: '', page: '' };
  for (const wrong of [
    undefined,
    '',
    'run=RUN-3',
    'stage=9',
    'stage=-1',
    'source=guessed',
    'page=0',
    'page=1e9',
    'x=1',
    '%',
  ])
    assert.deepEqual(filtersFrom(wrong), none, wrong);
  assert.equal(filtersText({ ...none, page: '1' }), '');
  assert.equal(isFiltered({ ...none, page: '3' }), false);
  assert.equal(isFiltered({ ...none, stage: '0' }), true);
  // What the server used counts, also stage 0.
  const used = filtersOf({ filters: { run: null, stage: 0, source: null }, page: 1 });
  assert.deepEqual(used, { run: '', stage: '0', source: '', page: '1' });
});

const RATES = { input: '4', output: '20', cache_read: '0.2', cache_write_5m: null, cache_write_1h: '8' };
const model = (more) => ({
  price: { rates: RATES, long_prompt: null },
  characters_per_token: '2.7',
  offered: true,
  ...more,
});
const LONG = { over: 100000, rates: { ...RATES, input: '0.5', output: '2.5' } };

test('BR-USE-04: what the fields of a model show is sent again exactly, with and without prices for long prompts', () => {
  for (const long_prompt of [null, LONG]) {
    const price = { rates: RATES, long_prompt };
    assert.deepEqual(priceFrom(valuesOf(model({ price }))), price);
  }
});

test('BR-USE-04: an optional price without a value is none, a needed one stays empty, so the server names its field', () => {
  const values = { ...valuesOf(model()), input: ' ', cache_read: ' ', cache_write_1h: ' 9 ' };
  const { rates } = priceFrom(values);
  assert.deepEqual([rates.input, rates.cache_read, rates.cache_write_1h], ['', null, '9']);
  // Any value for long prompts asks for the others that it needs.
  assert.deepEqual(priceFrom({ ...values, long_output: '1' }).long_prompt.over, '');
  assert.equal(priceFrom({ ...values, long_over: '100,000' }).long_prompt.over, '100,000');
  assert.equal(priceFrom({ ...values, long_over: '100000' }).long_prompt.over, 100000);
});

test('BR-USE-04: a mistake is said at its own field, also when both prices have one with the same name', () => {
  const wrong = {
    'price.rates.input': 'a',
    'price.long_prompt.rates.input': 'b',
    'price.long_prompt.over': 'c',
    model: 'd',
  };
  const values = valuesOf(model({ price: { rates: RATES, long_prompt: LONG } }));
  assert.deepEqual(fieldsFrom(wrong, values), { input: 'a', long_input: 'b', long_over: 'c', model: 'd' });
  // The API frame names only the last word.
  const short = (more) => Object.keys(fieldsFrom({ input: 'a' }, { ...values, ...more }));
  assert.deepEqual(short({ input: 'four' }), ['input']);
  assert.deepEqual(short({ long_input: '' }), ['long_input']);
  assert.deepEqual(short({ input: '1,5', long_input: '-1' }), ['input', 'long_input']);
  assert.deepEqual(Object.keys(fieldsFrom({ cache_read: 'a' }, { ...values, long_cache_read: 'x' })), [
    'long_cache_read',
  ]);
  assert.deepEqual(fieldsFrom({ over: 'a' }, values), { long_over: 'a' });
  assert.deepEqual(fieldsFrom({ input: 'a' }, valuesOf(model())), { input: 'a' });
});

test('AD-9: after somebody else was faster, only what differs from the typed values is shown beside them', () => {
  const typed = { ...valuesOf(model()), output: '21', offered: 'on' };
  assert.deepEqual(differing(typed, valuesOf(model())), { output: '20' });
  const { offered: _offered, ...off } = typed;
  assert.deepEqual(differing(off, valuesOf(model({ price: { rates: RATES, long_prompt: LONG } }))), {
    ...{ output: '20', offered: true, long_over: '100000', long_input: '0.5', long_output: '2.5' },
    ...{ long_cache_read: '0.2', long_cache_write_1h: '8' },
  });
});
