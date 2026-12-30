// The five years, and the two tables of the volumes. Pure functions, and the route that a page asks while somebody types.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fiveYears, tableOfFirstYear, tableOfFiveYears } from '../02_code/sia/server/volumes.mjs';
import { example, row, visionOf } from './place.mjs';

const LARGEST = 1_000_000_000_000;

test('BR-VIS-02, RULE-VIS-09: the five years equal a calculation by hand, rounded once at the end and half upwards', () => {
  for (const [figure, growth, wanted] of [
    [330, 15, [330, 380, 436, 502, 577]], // 379.5 in the second year, where decimal numbers give a little less
    [60, 15, [60, 69, 79, 91, 105]],
    [300, 15, [300, 345, 397, 456, 525]],
    [1, 50, [1, 2, 2, 3, 5]], // 1.5, 2.25, 3.375, 5.0625. Rounded each year it would be 2, 3, 5, 8
    [10, 5, [10, 11, 11, 12, 12]], // 10.5, 11.025, 11.576, 12.155
    [7, 0, [7, 7, 7, 7, 7]],
    [0, 500, [0, 0, 0, 0, 0]],
    [1, 500, [1, 6, 36, 216, 1296]],
    [LARGEST, 500, [1e12, 6e12, 36e12, 216e12, 1296e12]],
    [999_999_999_999, 1, [999999999999, 1009999999999, 1020099999999, 1030300999999, 1040604009999]],
  ])
    assert.deepEqual(fiveYears(figure, growth), wanted, `${figure} with ${growth}%`);
});

test('RULE-VIS-09, RULE-VIS-07: a row without a normal figure has no five years, and 0 is a figure', () => {
  assert.deepEqual([fiveYears(null, 15), fiveYears(0, 15)], [null, [0, 0, 0, 0, 0]]);
});

test('RULE-VIS-09: the tables have the rows with a figure, the second one only those with a normal one', () => {
  const rows = [
    row('VOL-01', 'Users | people', { who: 'A|B', normal: 330 }),
    row('VOL-02', 'At the same time', { busiest: 200, when: 'Mondays' }),
    row('VOL-03', 'Customers', { who: 'Nobody typed a figure' }),
    row('VOL-04', '', { normal: 0 }),
  ];
  assert.equal(
    tableOfFirstYear(rows),
    `| Id | What | Who or which | Normal | Busiest | When is it busiest |
| --- | --- | --- | --- | --- | --- |
| VOL-01 | Users \\| people | A\\|B | 330 | | |
| VOL-02 | At the same time | | | 200 | Mondays |
| VOL-04 | | | 0 | | |`,
  );
  assert.equal(
    tableOfFiveYears(rows, 0),
    `Growth: 0% a year.

| Id | What | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
| --- | --- | --- | --- | --- | --- | --- |
| VOL-01 | Users \\| people | 330 | 330 | 330 | 330 | 330 |
| VOL-04 | | 0 | 0 | 0 | 0 | 0 |`,
  );
  assert.equal(tableOfFirstYear([rows[2]]), 'No figures were given.');
  assert.equal(tableOfFiveYears([rows[1]], 15), 'Growth: 15% a year.\n\nNo figures were given.');
});

test('BR-VIS-02: the page gets the five years of figures that nobody has saved, and nothing is saved', async (t) => {
  const { years, everything } = await visionOf(t);
  const before = everything();
  const { status, body } = await years(15, [330, null, 300]);
  assert.deepEqual([status, body], [200, example('calculateFiveYears')]);
  assert.deepEqual((await years(500, [LARGEST])).body.data.rows, [[1e12, 6e12, 36e12, 216e12, 1296e12]]);
  assert.deepEqual((await years(0, [])).body.data.rows, []);
  assert.deepEqual(everything(), before);
});

test('RULE-VIS-07, RULE-VIS-08: a figure or a growth outside the limits is refused, with a text at its field', async (t) => {
  const { years, refused } = await visionOf(t);
  const FIGURE = 'Enter a whole number.';
  const GROWTH = 'Enter a whole number from 0 to 500.';
  for (const [growth, figures, wanted] of [
    [15, [LARGEST + 1], { 'figures.0': 'Enter 1000000000000 or less.' }],
    [15, [1, -1], { 'figures.1': 'Enter 0 or more.' }],
    [15, [1.5], { 'figures.0': FIGURE }],
    [15, ['330'], { 'figures.0': FIGURE }],
    [501, [1], { growth: 'Enter 500 or less.' }],
    [-1, [1], { growth: 'Enter 0 or more.' }],
    [1.5, [1], { growth: GROWTH }],
    [null, [1], { growth: GROWTH }],
  ]) {
    const [status, code, , fields] = await refused(() => years(growth, figures));
    assert.deepEqual([status, code, fields], [400, 'wrong_input', wanted]);
  }
  assert.equal((await years(500, Array(30).fill(0))).status, 200);
  assert.equal((await refused(() => years(15, Array(31).fill(1))))[0], 400);
});

test('RULE-VIS-07: a backslash that a person typed before a line does not end its cell', () => {
  const table = tableOfFirstYear([row('VOL-01', 'a\\|b', { who: 'C:\\', normal: 1 })]);
  assert.equal(table.split('\n').at(-1), String.raw`| VOL-01 | a\\\|b | C:\\ | 1 | | |`);
});
