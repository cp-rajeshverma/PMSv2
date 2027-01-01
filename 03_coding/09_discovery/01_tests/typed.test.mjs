// What a person typed about the expectations, as plain values, without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  hasChanges,
  isFull,
  isTyped,
  isUnsaved,
  namesOf,
  nothingTyped,
  ontoSaved,
  problemsOf,
  sendingOf,
  withAdded,
  withChange,
  withDialog,
  withMine,
  withNext,
  withoutAdded,
  withoutRemoved,
  withRemoved,
  withSaved,
} from '../02_code/sia/browser/typed.mjs';

const entry = (id, text, more = {}) => ({
  ...{ id, text, raised_by: 'Meera Shah', status: 'draft', requirements: [], version: 1 },
  ...more,
});
const PHONE = entry('EXP-001', 'I want to approve on my phone.');
const WEEK = entry('EXP-002', 'I want to see who is away.');
const data = (...expectations) => ({ version: 3, expectations });
const words = (text, raised_by = 'Tom Berg') => ({ text, raised_by });
const nothing = () => nothingTyped('Tom Berg');
const withWish = (typed, text) => withNext({ ...typed, next: words(text) }, 'Tom Berg');
const bodyOf = (typed, as = 'update', saved = data(PHONE, WEEK)) => sendingOf(typed, saved, as).body;

test('BR-DIS-01, RULE-DIS-01: the words and the name are sent exactly as they were typed', () => {
  const typed = withWish(nothing(), '  Two lines\n and a space ');
  assert.deepEqual(bodyOf(typed), {
    ...{ as: 'update', seen: 3, changed: [], removed: [] },
    added: [words('  Two lines\n and a space ')],
  });
  assert.deepEqual(typed.next, words(''));
});

test('RULE-DIS-01: a wish needs words and a name, and both have a longest length as people count it', () => {
  assert.deepEqual(problemsOf(words('A wish')), {});
  assert.deepEqual(problemsOf(words(' \n ', ' ')), {
    text: 'Write what is wanted, in up to 2,000 characters.',
    raised_by: 'Write a name of up to 80 characters.',
  });
  assert.deepEqual(problemsOf(words('😀'.repeat(2000), 'é'.repeat(80))), {});
  assert.deepEqual(Object.keys(problemsOf(words('x'.repeat(2001), 'x'.repeat(81)))), ['text', 'raised_by']);
  assert.deepEqual(problemsOf(words('a\r\n'.repeat(1000))), {}); // a browser sends two signs for a line break
});

test('BR-DIS-02: changed, removed and new entries are one save, and the same words again are no change', () => {
  let typed = withChange(nothing(), PHONE, words('I want to approve on a phone.', 'Meera Shah'));
  typed = withRemoved(typed, WEEK);
  typed = withWish(typed, 'A new one');
  assert.deepEqual(namesOf(typed), ['one new expectation', 'EXP-001', 'EXP-002']);
  const body = bodyOf(typed, 'revision');
  assert.deepEqual(
    [body.as, body.changed, body.removed, body.added.length],
    [
      'revision',
      [{ id: 'EXP-001', version: 1, ...words('I want to approve on a phone.', 'Meera Shah') }],
      [{ id: 'EXP-002', version: 1 }],
      1,
    ],
  );
  assert.deepEqual(withChange(typed, PHONE, words('I want to  approve on my phone. ', 'Meera Shah')).changed, {});
  assert.deepEqual(withoutRemoved(typed, 'EXP-002').removed, {});
  // Changed first and then removed: only the removal counts. Kept again, the typed words are there again.
  const both = withRemoved(typed, PHONE);
  assert.deepEqual([bodyOf(both).changed, namesOf(both)], [[], ['one new expectation', 'EXP-002', 'EXP-001']]);
  assert.deepEqual(withoutRemoved(both, 'EXP-001').changed, typed.changed);
  const [{ key }] = typed.added;
  assert.equal(withAdded(typed, key, words('Another')).added[0].text, 'Another');
  assert.deepEqual(withoutAdded(typed, key).added, []);
});

test('BR-DIS-02: there is something to save only after a change, and a text in a dialog alone is kept but not saved', () => {
  assert.deepEqual([hasChanges(nothing()), isUnsaved(nothing())], [false, false]);
  assert.equal(hasChanges({ ...nothing(), next: words('  ') }), false);
  assert.equal(hasChanges({ ...nothing(), next: words('x') }), true);
  const dialog = withDialog(nothing(), 'explain EXP-001', 'No reminders');
  assert.deepEqual([hasChanges(dialog), isUnsaved(dialog), namesOf(dialog)], [false, true, []]);
  assert.equal(isUnsaved(withDialog(dialog, 'explain EXP-001', '')), false);
});

test('BR-DIS-02: one save takes 40 of each kind', () => {
  let typed = nothing();
  for (let number = 1; number <= 40; number += 1) {
    assert.equal(isFull(typed, 'added'), false);
    typed = withWish(typed, `Wish ${number}`);
  }
  assert.deepEqual([isFull(typed, 'added'), isFull(typed, 'changed')], [true, false]);
  assert.equal(namesOf(typed)[0], '40 new expectations');
});

test('RULE-DIS-05: only the entries that differ are named, and everything else stays typed', () => {
  let typed = withChange(nothing(), PHONE, words('Mine'));
  typed = withChange(typed, WEEK, words('Mine too'));
  typed = withWish(typed, 'New');
  const now = data({ ...PHONE, text: 'Of a colleague', version: 2 }, WEEK);
  const { typed: next, differs } = ontoSaved(now, typed);
  assert.deepEqual(
    differs.map(({ id, saved, mine, isOpen }) => [id, saved.text, mine.text, isOpen]),
    [['EXP-001', 'Of a colleague', 'Mine', true]],
  );
  const saved = withSaved(next, differs);
  assert.deepEqual([Object.keys(saved.changed), saved.added.length], [['EXP-002'], 1]);
  const mine = withMine(next, differs);
  assert.deepEqual(mine.changed['EXP-001'], { version: 2, ...words('Mine') });
  assert.deepEqual(ontoSaved(now, mine).differs, []);
});

test('RULE-DIS-05: the same words of two people are no conflict, and neither is an entry that both removed', () => {
  const typed = withRemoved(withChange(nothing(), PHONE, words('The same')), WEEK);
  const now = data({ ...PHONE, ...words('The  same '), version: 2 });
  const { typed: next, differs } = ontoSaved(now, typed);
  assert.deepEqual([differs, next.changed, next.removed], [[], {}, {}]);
});

test('RULE-DIS-03, RULE-DIS-05: a text whose place is gone becomes a new expectation, and a removal is given up', () => {
  const typed = withRemoved(withChange(nothing(), PHONE, words('Mine')), WEEK);
  const translated = { status: 'to_confirm', requirements: [{}], version: 2 };
  for (const now of [data({ ...WEEK, ...translated }), data({ ...PHONE, ...translated }, { ...WEEK, ...translated })]) {
    const { typed: next, differs } = ontoSaved(now, typed);
    assert.deepEqual(
      differs.map(({ id, mine, isOpen }) => [id, mine?.text, isOpen]),
      [
        ['EXP-001', 'Mine', false],
        ['EXP-002', undefined, false],
      ],
    );
    const mine = withMine(next, differs);
    assert.deepEqual([mine.changed, mine.removed, mine.added.map(({ text }) => text)], [{}, {}, ['Mine']]);
  }
  const { differs } = ontoSaved(data(PHONE, { ...WEEK, text: 'Changed', version: 2 }), withRemoved(nothing(), WEEK));
  assert.deepEqual(withMine(withRemoved(nothing(), WEEK), differs).removed, { 'EXP-002': { version: 2 } });
});

test('S03-5: the same save again is exactly the same, also when somebody else has saved meanwhile', () => {
  const typed = withWish(nothing(), 'New');
  const { body, sent } = sendingOf(typed, data(PHONE), 'update');
  const again = sendingOf({ ...typed, sent }, { version: 9, expectations: [PHONE] }, 'update');
  assert.equal(again.body, body);
  assert.notDeepEqual(sendingOf(withWish({ ...typed, sent }, 'More'), data(PHONE), 'update').body, body);
});

test('S03-5, BR-DIS-02: a save whose answer was lost is found again, and only what was typed after it is left', () => {
  let typed = withRemoved(withChange(nothing(), PHONE, words('Mine')), WEEK);
  typed = withWish(withWish(typed, 'First'), 'Second');
  const { sent } = sendingOf(typed, data(PHONE, WEEK), 'update');
  const first = entry('EXP-003', 'First', { raised_by: 'Tom Berg' });
  const second = entry('EXP-004', 'Second', { raised_by: 'Tom Berg' });
  const now = data({ ...PHONE, ...words('Mine'), version: 2 }, first, second);
  const all = ontoSaved(now, { ...typed, sent });
  assert.deepEqual([all.differs, hasChanges(all.typed), all.typed.sent], [[], false, null]);
  assert.notEqual(all.typed.key, typed.key);
  // Changed after it was sent: the saved entry is changed then, and not added a second time.
  const later = withAdded({ ...typed, sent }, typed.added[1].key, words('Second, better'));
  const left = ontoSaved(now, later).typed;
  assert.deepEqual([left.added, left.changed], [[], { 'EXP-004': { version: 1, ...words('Second, better') } }]);
  // It never arrived.
  const never = ontoSaved(data(PHONE, WEEK), { ...typed, sent });
  assert.deepEqual([never.typed.added.length, never.typed.sent], [2, sent]);
});

test('S11-6: what the browser has stored counts only when this page can read it', () => {
  const typed = withDialog(withWish(withRemoved(withChange(nothing(), PHONE, words('Mine')), WEEK), 'New'), 'a', 'b');
  const { sent } = sendingOf(typed, data(PHONE, WEEK), 'update');
  assert.equal(isTyped(JSON.parse(JSON.stringify({ ...typed, sent }))), true);
  for (const wrong of [
    undefined,
    {},
    { ...typed, added: [{ text: 1 }] },
    { ...typed, changed: { 'EXP-001': {} } },
    { ...typed, next: undefined },
    { ...typed, sent: {} },
  ])
    assert.equal(isTyped(wrong), false, JSON.stringify(wrong));
});
