// What the pages of the mockups decide, as plain values, without a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  frameAddress,
  isOlder,
  leadsToText,
  previewOf,
  shownMockup,
  stepsOf,
} from '../02_code/sia/browser/mockups/values.mjs';

const EXAMPLES = resolve(import.meta.dirname, '../../../02_design/09_discovery/02_contracts/examples');
const example = (name) => JSON.parse(readFileSync(resolve(EXAMPLES, `${name}.json`), 'utf8'));

test('BR-DIS-11: the page shows the saved mockup, a checked one that is not saved, or says why there is none', () => {
  const saved = { text: 'Saved' };
  assert.equal(shownMockup({}, { text: null }), undefined);
  assert.deepEqual(shownMockup({}, saved), { is: 'saved' });
  const checked = example('checkMockupAnswer');
  const { text, preview: key } = checked.data;
  const state = { draft: { text }, ...previewOf(checked, text) };
  assert.deepEqual(shownMockup(state, saved), { is: 'preview', key });
  // Typed on since the check, or nobody checked it yet.
  assert.deepEqual(shownMockup({ ...state, draft: { text: 'Other' } }, saved), { is: 'unseen' });
  assert.deepEqual(shownMockup({ draft: { text } }, saved), { is: 'unseen' });
  // RULE-DIS-34: what does more than show is never shown.
  const refused = example('checkMockupAnswer-blocking');
  const other = { draft: { text: refused.data.text }, ...previewOf(refused, refused.data.text) };
  assert.deepEqual(shownMockup(other, saved), { is: 'refused' });
});

test('BR-DIS-11: the page knows when its frame shows another text than the one that is written, also after going back to the saved one', () => {
  const saved = { text: 'Saved' };
  const key = (text, id) => ({ draft: { text }, preview: { of: text, key: id } });
  const shownB = shownMockup(key('B', 'b'), saved);
  assert.equal(isOlder(shownB, key('B', 'b'), saved), false);
  assert.equal(isOlder(shownB, {}, saved), true); // the draft is gone, because it is the saved text again
  assert.equal(isOlder(shownB, { ...key('B', 'b'), draft: { text: 'C' } }, saved), true);
  assert.equal(isOlder({ is: 'saved' }, {}, saved), false);
  // Half an answer has no text, so what was checked before stays.
  const half = { data: { text: '', preview: null } };
  assert.deepEqual({ ...key('B', 'b'), ...previewOf(half, '') }, key('B', 'b'));
});

test('RULE-DIS-35: the address of the frame has the look of the page, and the key only for a text that is not saved', () => {
  const place = { code: 'SDC', run: 'RUN-003', screen: 'SCR-02' };
  const look = { theme: 'dark', palette: 'plum' };
  const address = '/api/v1/projects/SDC/runs/RUN-003/mockups/SCR-02/page?theme=dark&palette=plum';
  assert.equal(frameAddress(place, look, { is: 'saved' }), address);
  assert.equal(frameAddress(place, look, { is: 'preview', key: 'k_-' }), `${address}&preview=k_-`);
});

test('RULE-DIS-32: where an action leads is named with its screen', () => {
  const { screens } = example('readJourneys').data;
  const { leads_to: actions } = example('readMockup').data;
  assert.deepEqual(
    actions.map((one) => leadsToText(one, screens)),
    [
      { action: 'Send', screen: 'SCR-01', words: 'SCR-01 My requests' },
      { action: 'Cancel', screen: 'SCR-01', words: 'SCR-01 My requests' },
    ],
  );
  assert.deepEqual(leadsToText({ action: 'Close', screen: null }, screens), {
    ...{ action: 'Close', screen: null, words: 'Stays on this screen' },
  });
});

test('BR-DIS-11: each step of a journey has its screen with the mockup, or the words that stand in its place', () => {
  const { data } = example('readJourneys');
  const steps = stepsOf(data, 'UJ-01');
  const { steps: written } = data.journeys[0];
  assert.equal(steps.length, written.length);
  for (const [index, step] of steps.entries()) {
    assert.equal(step.person, written[index].person);
    if (written[index].screen === null) assert.deepEqual([step.shows, step.screen], ['background', undefined]);
    else {
      const screen = data.screens.find(({ id }) => id === written[index].screen);
      assert.deepEqual(
        [step.shows, step.screen.id],
        [screen.mockup.status === 'not_started' ? 'text' : 'mockup', screen.id],
      );
    }
  }
  assert.equal(stepsOf(data, 'UJ-77'), undefined);
  // The plan does not have the screen any more, and the journey was not drafted again yet.
  const lost = stepsOf({ ...data, screens: [] }, 'UJ-01').find(({ shows }) => shows !== 'background');
  assert.deepEqual(
    [lost.shows, lost.screen.id, lost.screen.name],
    ['text', written.find((one) => one.screen).screen, ''],
  );
});
