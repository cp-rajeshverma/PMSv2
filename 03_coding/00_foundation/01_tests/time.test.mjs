import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.TZ = 'Europe/Berlin'; // so that the test does not depend on the computer
const { dayOf, timeOf } = await import('../02_code/packages/browser/time.mjs'); // it looks at the time zone when it is loaded

/** A time of this computer, as the API gives it. */
const at = (...parts) => new Date(...parts).toISOString();

test('times read as people say them, in the time zone of the computer', () => {
  const now = new Date(2026, 11, 28, 0, 30);
  assert.equal(timeOf(at(2026, 11, 28, 0, 5), now), 'today, 00:05');
  assert.equal(timeOf(at(2026, 11, 27, 23, 59), now), 'yesterday, 23:59');
  assert.equal(timeOf(at(2026, 11, 26, 9, 12), now), '26 Dec 2026, 09:12');
  assert.equal(timeOf(at(2025, 8, 5, 16, 40), now), '5 Sep 2025, 16:40');
});

test('a day without a clock is the same in every time zone', () => {
  assert.deepEqual(['2026-12-01', '2027-02-28'].map(dayOf), ['1 Dec 2026', '28 Feb 2027']);
});

test('yesterday is the day before in the calendar, also when a day has 23 or 25 hours', () => {
  const spring = new Date(2026, 2, 30, 0, 30);
  assert.equal(timeOf(at(2026, 2, 29, 20, 0), spring), 'yesterday, 20:00');
  assert.equal(timeOf(at(2026, 2, 28, 23, 45), spring), '28 Mar 2026, 23:45');
  assert.equal(timeOf(at(2026, 9, 24, 12, 0), new Date(2026, 9, 25, 23, 30)), 'yesterday, 12:00');
});
