// A run of the largest size with its mockups: 50 journeys, 100 screens, each mockup with 60,000 characters (S07-1). Also its publish, and how long
// RAM needs to take it over.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ramOf } from '../../07_dashboard/01_tests/place.mjs';
import { CODE, mockupsOf, mockupText } from './mockups.mjs';
import { journeyText, MOCKUPS } from './planning.mjs';

const two = (number) => String(number).padStart(2, '0');
const list = (count, form) => Array.from({ length: count }, (_, index) => form(two(index + 1), index));
const screensOf = (index) => [`SCR-${two(index * 2 + 1)}`, `SCR-${two(index * 2 + 2)}`];

/** The plan, and every journey with its two screens. */
async function largest(t) {
  const place = await mockupsOf(t, { isWritten: false });
  await place.plan({
    journeys: list(50, (n, index) => [
      `UJ-${n}`,
      `Journey ${n}`,
      'PER-01',
      'NT-0001, NT-0002',
      screensOf(index).join(', '),
    ]),
    screens: list(100, (n) => [`SCR-${n}`, `Screen ${n}`, 'x']),
  });
  for (let index = 0; index < 50; index += 1) {
    const [first, second] = screensOf(index);
    const steps = [
      ['1', 'a', 'b', 'SCR-AA', 'NT-0001, NT-0002'],
      ['2', 'a', 'b', 'SCR-BB', ''],
    ];
    const text = journeyText({ steps }).replaceAll('SCR-01', first).replaceAll('SCR-02', second);
    await place.keep(`UJ-${two(index + 1)}`, text.replaceAll('SCR-AA', first).replaceAll('SCR-BB', second));
  }
  return place;
}

test('S07-1, BR-DIS-11, BR-DIS-07: 100 mockups of full length are read, checked, saved, published and taken over by RAM in time', async (t) => {
  const place = await largest(t);
  const line = '<p class="hint">What a person reads here</p>\n';
  const long = mockupText(`${CODE}\n${line.repeat(Math.floor((60_000 - CODE.length - 80) / line.length))}`);
  assert.ok(long.length > 59_000 && long.length <= 60_000);
  const times = {};
  const timed = async (name, work) => {
    const begun = performance.now();
    const result = await work();
    times[name] = Math.round(performance.now() - begun);
    return result;
  };
  // Without opening the page of each: what the prompt was made from does not matter here.
  const first = await place.mockupBody('SCR-01', long);
  for (const n of list(99, (one) => one)) {
    const seen = n === '01' ? null : { revision: 'r0.1', version: 1 };
    await place.good(place.putMockup(`SCR-${n}`, { ...first, seen }));
  }
  const body = await place.mockupBody('SCR-100', long);
  await timed('save', () => place.good(place.putMockup('SCR-100', body)));
  await timed('all', () => place.all());
  await timed('mockup', () => place.mockup('SCR-100'));
  await timed('prompt', () => place.mockupPrompt('SCR-100'));
  const made_from = await place.madeForMockup('SCR-100');
  await timed('check', () => place.good(place.checkMockup('SCR-100', { kind: 'text', content: long, made_from })));
  const shown = await timed('page', () => place.page('SCR-100'));
  assert.equal(shown.statusCode, 200);

  const file = await timed('publish', () => place.publishNow());
  const document = file.documents.find(({ code }) => code === MOCKUPS);
  assert.deepEqual([document.chunks.length, document.chunks[99].text], [100, long]);
  const size = JSON.stringify(file).length;
  assert.ok(size > 6_000_000, String(size));

  const ram = await ramOf(t);
  await ram.publishList({ code: 'SDC', title: 'Software Development Center', customer: 'AISMITH', status: 'approved' });
  await ram.look();
  ram.put(`run-SDC-${String(file.sequence).padStart(8, '0')}.json`, file);
  await timed('RAM', () => ram.look());
  assert.equal((await ram.overview('SDC')).data.published.run, 'RUN-001');

  // S07-1 wants 1 second. Publishing and taking over are work in the background (S07-4), and other tests run beside this one, so for these two only
  // something that is far off is a mistake.
  for (const [name, time] of Object.entries(times))
    assert.ok(time < (['publish', 'RAM'].includes(name) ? 10_000 : 1000), `${name} took ${time} ms`);
  t.diagnostic(
    `${Math.round(size / 1e6)} MB, in ms: ${Object.entries(times)
      .map((one) => one.join(' '))
      .join(', ')}`,
  );
});
