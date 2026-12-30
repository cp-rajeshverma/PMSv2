// What the pages do with typed answers and figures, without a browser: reading figures, comparing, and putting two texts
// together after a conflict.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bodyOf,
  changedIn,
  differencesOf,
  figureOf,
  goneIn,
  growthOf,
  isTyped,
  mergedOnto,
  placesOfFields,
  problemsIn,
  valuesOf,
} from '../02_code/sia/browser/typed.mjs';

const row = (number, normal = null, more = {}) => ({
  ...{ id: `VOL-0${number}`, what: `Row ${number}`, who: '', normal, busiest: null, when: '' },
  ...more,
});
/** What the server gives. */
const dataOf = ({ answers = {}, volumes = [row(1), row(2)], growth = 15, later = [] } = {}) => ({
  steps: [
    {
      questions: ['Q01', 'Q02', 'Q03'].map((id) => ({
        ...{ id, text: `Text of ${id}`, answer: answers[id] ?? '', does_not_apply: answers[id] === null },
      })),
    },
  ],
  ...{ volumes, growth, later },
});
const saved = (given) => valuesOf(dataOf(given));
const newRow = (key, what) => ({ key, id: null, what, who: '', normal: '', busiest: '', when: '' });

test('RULE-VIS-07: a figure is read exactly as typed, and what is not certainly a whole number is no figure', () => {
  const right = {
    ...{ 0: 0, 330: 330, '1,200': 1200, '1 200': 1200, '1\u00a0200': 1200, '1\u202f200': 1200, ' 7 ': 7, '007': 7 },
    ...{ '12,34,567': 1_234_567, '1,000,000,000,000': 1_000_000_000_000 },
  };
  for (const [text, figure] of Object.entries(right)) assert.equal(figureOf(text), figure, text);
  for (const text of ['', '  ', '\u00a0']) assert.equal(figureOf(text), null);
  const wrong = [
    '1,5',
    '1.5',
    '1.000',
    '12,34',
    '1,2345',
    '1,000 000',
    ',100',
    '100,',
    '-1',
    '+1',
    '1e3',
    '٣',
    '½',
    'x',
    '1 or 2',
    '1000000000001',
    '9'.repeat(40),
  ];
  for (const text of wrong) assert.equal(figureOf(text), undefined, text);
});

test('RULE-VIS-08: a growth is a whole number from 0 to 500, with or without the sign', () => {
  for (const [text, growth] of [
    ['0', 0],
    ['15', 15],
    [' 500 ', 500],
    ['20%', 20],
    ['20 %', 20],
  ])
    assert.equal(growthOf(text), growth);
  for (const text of ['', '501', '-1', '1.5', '1,5', 'x', '%', '1000']) assert.equal(growthOf(text), undefined, text);
});

test('RULE-VIS-04: spaces, separators and the way letters are written make no difference, everything else does', () => {
  const base = saved({ answers: { Q01: 'A café\nand more' }, volumes: [row(1, 1200)] });
  const same = structuredClone(base);
  same.answers.Q01.text = ' A  cafe\u0301 \nand more ';
  same.rows[0].normal = '1,200';
  same.growth = '15%';
  assert.deepEqual(differencesOf(same, base), []);
  same.answers.Q01.text = 'A café and more';
  same.answers.Q02.does_not_apply = true;
  same.rows[0].normal = '1,20';
  same.growth = '';
  assert.deepEqual(differencesOf(same, base), ['Q01', 'Q02', 'VOL-01', 'growth']);
  const zero = saved({ volumes: [row(1, 0)] });
  assert.deepEqual(differencesOf(zero, saved({ volumes: [row(1)] })), ['VOL-01']); // 0 is not the same as nothing
});

test('RULE-VIS-04: only what a person touched stays on top of what somebody else saved, with rows and later answers', () => {
  const one = { id: 'LA-01', section: '5', question: 'A?', answer: 'Yes' };
  const base = saved({
    answers: { Q01: 'One', Q02: 'Two' },
    volumes: [row(1, 1), row(2, 2), row(3, 3), row(4, 4)],
    later: [one],
  });
  const values = structuredClone(base);
  values.answers.Q01.text = 'Mine';
  values.rows[0].normal = '10'; // changed by both
  values.rows[2].normal = '30'; // changed here, removed there
  values.rows.splice(3, 1); // removed here
  values.rows.push(newRow('new-1', 'New'));
  values.later['LA-01'].removed = true;
  const now = saved({
    answers: { Q01: 'Hers', Q02: 'Hers too', Q03: null },
    volumes: [row(1, 11), row(2, 22), row(4, 4), row(5, 5)],
    growth: 20,
    later: [one, { ...one, id: 'LA-02' }],
  });
  const merged = mergedOnto(now, { values, base, sent: [] });
  assert.deepEqual(
    Object.values(merged.answers).map(({ text, does_not_apply }) => (does_not_apply ? 'none' : text)),
    ['Mine', 'Hers too', 'none'],
  );
  assert.deepEqual(
    merged.rows.map(({ key, normal }) => [key, normal]),
    [
      ['VOL-01', '10'],
      ['VOL-02', '22'],
      ['VOL-05', '5'],
      ['VOL-03', '30'],
      ['new-1', ''],
    ],
  );
  assert.equal(merged.growth, '20');
  assert.deepEqual(
    Object.values(merged.later).map(({ removed }) => removed),
    [true, false],
  );
  assert.deepEqual(differencesOf(merged, now), ['Q01', 'VOL-01', 'VOL-04', 'VOL-03', 'new-1', 'LA-01']);
});

test('RULE-VIS-04: after a save without an answer its fields count as touched, and a new row is not there twice', () => {
  const base = saved({ answers: { Q01: 'One' } });
  const values = structuredClone(base);
  values.rows.push(newRow('new-1', 'Invoices'), newRow('new-2', ''), newRow('new-3', ''));
  const sentRows = structuredClone(values.rows.slice(2));
  const now = saved({
    answers: { Q01: 'Sent' },
    volumes: [
      row(1),
      row(2),
      row(3, null, { what: 'Invoices' }),
      row(4, null, { what: '' }),
      row(5, null, { what: '' }),
    ],
  });
  assert.deepEqual(changedIn({ values, base, sent: ['Q01'] }), ['new-1', 'new-2', 'new-3', 'Q01']);
  const typed = { values, base, sent: ['Q01', 'new-1', 'new-2', 'new-3'], sentRows };
  const merged = mergedOnto(now, typed);
  assert.equal(merged.answers.Q01.text, 'One'); // the person has gone back to it
  assert.deepEqual(
    merged.rows.map(({ key }) => key),
    ['VOL-01', 'VOL-02', 'VOL-03', 'VOL-04', 'VOL-05'],
  );
  // Changed, and removed, since it was sent.
  values.rows[2].normal = '5';
  values.rows.splice(3, 1);
  assert.deepEqual(
    mergedOnto(now, typed)
      .rows.map(({ key, what, normal }) => [key, what, normal])
      .slice(2),
    [
      ['VOL-03', 'Invoices', '5'],
      ['VOL-05', '', ''],
    ],
  );
});

test('RULE-VIS-04, AD-9: a row that both still have is put together cell by cell, and a removed one is one decision', () => {
  const base = saved({ volumes: [row(1, 330, { busiest: 330 }), row(2, 2)] });
  const values = structuredClone(base);
  values.rows[0].normal = '340';
  values.rows.splice(1, 1);
  const now = saved({ volumes: [row(1, 500, { busiest: 600, who: 'Staff' }), row(2, 3)] });
  const typed = { values, base, sent: [], sentRows: [] };
  assert.deepEqual(mergedOnto(now, typed).rows, [{ ...now.rows[0], normal: '340' }]);
  // Sent without an answer and typed back: SIA can have the 340 by now, so the 330 counts.
  values.rows[0].normal = '330';
  const again = { ...typed, sent: ['VOL-01'], sentRows: [{ ...base.rows[0], normal: '340' }] };
  assert.deepEqual(mergedOnto(now, again).rows, [{ ...now.rows[0], normal: '330' }]);
});

test('RULE-VIS-04, BR-VIS-03: typed text whose question is gone is given back, with its question', () => {
  const later = ['LA-01', 'LA-02', 'LA-03'].map((id) => ({ id, section: '5', question: `${id}?`, answer: 'Yes' }));
  const base = saved({ answers: { Q01: 'One' }, later });
  const values = structuredClone(base);
  values.later['LA-01'].text = 'Typed';
  values.later['LA-02'].removed = true;
  values.answers.Q03.text = 'Also typed';
  const now = dataOf({ answers: { Q01: 'One' } });
  now.steps[0].questions.pop(); // Q03 left the library
  const typed = { values, base, sent: [], sentRows: [] };
  assert.deepEqual(goneIn(valuesOf(now), typed), {
    Q03: { text: 'Also typed', question: 'Text of Q03' },
    'LA-01': { text: 'Typed', question: 'LA-01?' },
  });
  assert.deepEqual(goneIn(base, typed), {});
});

test('BR-VIS-03: what is sent has every answer, figures as numbers, null for nothing, and no removed later answer', () => {
  const later = ['LA-01', 'LA-02'].map((id) => ({ id, section: '5', question: '?', answer: 'Yes' }));
  const values = saved({ answers: { Q01: 'One', Q02: null, Q03: '' }, volumes: [row(1, 0)], later });
  values.answers.Q02.text = 'typed before';
  values.rows[0].busiest = '1,200';
  values.later['LA-01'].removed = true;
  const body = bodyOf({ values, seen: null }, 'update');
  assert.deepEqual(body, {
    ...{ seen: null, as: 'update', growth: 15 },
    answers: [
      { id: 'Q01', text: 'One', does_not_apply: false },
      { id: 'Q02', text: '', does_not_apply: true },
    ],
    volumes: [{ ...row(1, 0), busiest: 1200 }],
    later: [{ id: 'LA-02', answer: 'Yes' }],
  });
  const fields = {
    'answers.0.text': 'a',
    'volumes.0.when': 'b',
    'later.0.answer': 'c',
    growth: 'd',
    'answers.7.text': 'e',
    volumes: 'f',
    x: 'g',
  };
  assert.deepEqual(placesOfFields(fields, body), [
    { place: 'Q01', fields: { answer: 'a' } },
    { place: 'volumes', fields: { 'when-0': 'b', growth: 'd' } },
    { place: 'later', fields: { 'LA-02': 'c' } },
  ]);
});

test('RULE-VIS-07, RULE-VIS-10: a wrong figure stops the save in every column, and limits are counted in letters', () => {
  const values = saved({ later: [{ id: 'LA-01', section: '5', question: '?', answer: 'Yes' }] });
  assert.deepEqual(problemsIn(values), []);
  values.answers.Q02.text = '😀'.repeat(4000);
  assert.deepEqual(problemsIn(values), []);
  values.answers.Q02.text += 'x';
  Object.assign(values.rows[1], { busiest: '1.5', who: 'x'.repeat(201) });
  values.growth = '';
  values.later['LA-01'].text = ' ';
  const many = { ...values, rows: Array.from({ length: 31 }, (_, index) => newRow(`new-${index}`, '')) };
  assert.ok(problemsIn(many).some(({ place, fields }) => place === 'volumes' && fields.rows.includes('30 rows')));
  assert.deepEqual(
    problemsIn(values).map(({ place, fields }) => [place, Object.keys(fields)]),
    [
      ['Q02', ['answer']],
      ['volumes', ['who-1', 'busiest-1', 'growth']],
      ['later', ['LA-01']],
    ],
  );
});

test('AD-12: what the browser kept is used only when it has the form of now', () => {
  const values = saved();
  const typed = { values, base: values, seen: null, sent: [] };
  assert.equal(isTyped(JSON.parse(JSON.stringify(typed))), true);
  const wrong = [
    ...[undefined, null, 7, {}, { ...typed, sent: undefined }, { ...typed, base: undefined }],
    { ...typed, values: { ...values, answers: undefined } },
    { ...typed, values: { ...values, answers: { Q01: 'text' } } },
    { ...typed, values: { ...values, rows: [{ key: 'VOL-01' }] } },
    { ...typed, values: { ...values, growth: 15 } },
    { ...typed, values: { ...values, later: undefined } },
  ];
  for (const one of wrong) assert.equal(isTyped(one), false, JSON.stringify(one));
});
