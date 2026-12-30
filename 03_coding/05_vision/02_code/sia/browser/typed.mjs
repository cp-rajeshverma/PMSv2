// What a person typed into the vision canvas, as plain values: comparing it with what is saved, putting both together, and
// what is sent. Nothing here knows the page. The server decides everything, and checks it again (AD-3).
import { lookOfText } from '../../../../00_foundation/02_code/packages/browser/looks.mjs';

export const MOST_ROWS = 30;
const LONGEST = { answer: 4000, later: 2000, line: 200 }; // as in the contract
const MOST = 1_000_000_000_000;

/**
 * RULE-VIS-07: null when nothing was typed, undefined for everything that is not a whole number. A separator stands only
 * where thousands end, also in the way of India (12,34,567). So "1,5" never becomes 15.
 */
export function figureOf(text) {
  const typed = text.replace(/\p{Zs}/gu, ' ').trim();
  if (typed === '') return null;
  if (!/^(?:\d+|\d{1,3}([ ,])(?:\d{2,3}\1)*\d{3})$/.test(typed)) return undefined;
  const figure = Number(typed.replace(/[ ,]/g, ''));
  return figure <= MOST ? figure : undefined; // above it JavaScript would round
}
/** RULE-VIS-08: undefined for everything that is not a whole number from 0 to 500. */
export function growthOf(text) {
  const [, typed] = /^(\d{1,3}) ?%?$/.exec(text.trim()) ?? [];
  return typed !== undefined && Number(typed) <= 500 ? Number(typed) : undefined;
}

// Values: { answers: { Q01: { text, does_not_apply, question } }, rows, growth, later: { 'LA-01': { text, removed, question } } }.
// question: its words, so that a typed text can still be shown with them when the question is gone.
const typedFigure = (figure) => (figure === null ? '' : String(figure));

/** What is saved, in the form in which a person changes it. Figures stay as they are typed, also wrong ones. */
export const valuesOf = ({ steps, volumes, growth, later }) => ({
  answers: Object.fromEntries(
    steps
      .flatMap(({ questions }) => questions)
      .map(({ id, text: question, answer, does_not_apply }) => [id, { text: answer, does_not_apply, question }]),
  ),
  rows: volumes.map(({ id, what, who, normal, busiest, when }) => ({
    ...{ key: id, id, what, who, when },
    ...{ normal: typedFigure(normal), busiest: typedFigure(busiest) },
  })),
  growth: String(growth),
  later: Object.fromEntries(later.map(({ id, question, answer }) => [id, { text: answer, removed: false, question }])),
});
/** A row that SIA does not know yet. It gets its number with the save (RULE-VIS-10). */
export const newRow = () => ({
  ...{ key: `new-${crypto.randomUUID()}`, id: null },
  ...{ what: '', who: '', normal: '', busiest: '', when: '' },
});

const isText = (value) => typeof value === 'string';
const isEntry = (flag) => (one) => isText(one?.text) && typeof one[flag] === 'boolean';
const isRow = (row) =>
  ['key', 'what', 'who', 'normal', 'busiest', 'when'].every((name) => isText(row?.[name])) &&
  (row.id === null || isText(row.id));
const areValues = (values) =>
  Object.values(values?.answers ?? { none: 0 }).every(isEntry('does_not_apply')) &&
  Array.isArray(values.rows) &&
  values.rows.every(isRow) &&
  isText(values.growth) &&
  Object.values(values.later ?? { none: 0 }).every(isEntry('removed'));
/** What is stored in the browser can be of another version of this page. */
export const isTyped = (typed) =>
  areValues(typed?.values) &&
  areValues(typed.base) &&
  Array.isArray(typed.sent) &&
  (typed.sentRows ?? []).every(isRow) &&
  Object.values(typed.gone ?? {}).every(({ text }) => isText(text));

const isOfRow = (key) => /^(?:VOL|new)-/.test(key);

/* ---- Comparing ---- */
const lookOfAnswer = ({ text, does_not_apply }) => (does_not_apply ? 'none' : `text ${lookOfText(text)}`);
const lookOfFigure = (text) => figureOf(text) ?? text.trim();
const CELLS = { what: lookOfText, who: lookOfText, when: lookOfText, normal: lookOfFigure, busiest: lookOfFigure };
/** The names of the cells that differ. */
export const differentCells = (one, other) =>
  Object.keys(CELLS).filter((name) => CELLS[name](one[name]) !== CELLS[name](other[name]));
const lookOfRow = (row) => JSON.stringify(Object.entries(CELLS).map(([name, lookOf]) => lookOf(row[name])));
const lookOfLater = ({ text, removed }) => (removed ? 'removed' : `text ${lookOfText(text)}`);
const looksOf = ({ answers, rows, growth, later }) => ({
  ...Object.fromEntries(Object.entries(answers).map(([id, one]) => [id, lookOfAnswer(one)])),
  ...Object.fromEntries(rows.map((row) => [row.key, lookOfRow(row)])),
  growth: growthOf(growth) ?? growth.trim(),
  ...Object.fromEntries(Object.entries(later).map(([id, one]) => [id, lookOfLater(one)])),
});
const PARTS = [/^Q/, /^(?:VOL|new)-/, /^growth$/, /^LA-/];
const partOf = (key) => PARTS.findIndex((pattern) => pattern.test(key));
/** The keys of everything that differs: Q03, VOL-02, growth, LA-01, in the order of the page. */
export function differencesOf(one, other) {
  const [looks, others] = [looksOf(one), looksOf(other)];
  const keys = [...new Set([...Object.keys(others), ...Object.keys(looks)])];
  return keys.filter((key) => looks[key] !== others[key]).sort((a, b) => partOf(a) - partOf(b));
}

/**
 * What a person changed: everything that differs from "base", which was saved when the person began. sent: the keys of a save
 * without an answer. They count too, also when they are as before again: SIA can have the other text by now.
 */
export const changedIn = ({ values, base, sent }) => [...new Set([...differencesOf(values, base), ...sent])];

/**
 * What a person typed, on top of what is saved now. What the person did not touch follows the saved one: otherwise it would
 * take back what somebody else saved (AD-9). typed: { values, base, sent, sentRows }, see changedIn. sentRows: the rows as
 * they were in a save without an answer.
 */
export function mergedOnto(saved, typed) {
  const { values, base, sent, sentRows } = withNumbers(saved, typed);
  const changed = changedIn({ values, base, sent });
  const isMine = (key) => changed.includes(key);
  const choose = (part) =>
    Object.fromEntries(Object.entries(saved[part]).map(([id, one]) => [id, (isMine(id) && values[part][id]) || one]));
  return {
    answers: choose('answers'),
    rows: mergedRows(saved, { values, base, sentRows, isMine }),
    growth: isMine('growth') ? values.growth : saved.growth,
    later: choose('later'),
  };
}

/**
 * Typed texts whose question is not there any more, because somebody removed it or the library did: { 'LA-01': { text,
 * question } }. They can never be saved there, and only the person decides that they are not needed (BR-VIS-03).
 */
export function goneIn(saved, typed) {
  const changed = changedIn(typed);
  const { answers, later } = typed.values;
  const isLost = ([id, { text, removed, does_not_apply }]) =>
    !(id in saved.answers || id in saved.later) &&
    changed.includes(id) &&
    !removed &&
    !does_not_apply &&
    lookOfText(text) !== '';
  const lost = [...Object.entries(answers), ...Object.entries(later)].filter(isLost);
  return Object.fromEntries(lost.map(([id, { text, question = '' }]) => [id, { text, question }]));
}

/** A new row whose save had no answer is there already, with its number. From then on it is that row, also when it changed. */
function withNumbers(saved, { values, base, sent, sentRows = [] }) {
  const known = base.rows.map(({ key }) => key);
  const numbers = new Map(); // by the key of the new row
  const asSent = [];
  for (const { id, ...row } of saved.rows.filter(({ key }) => !known.includes(key))) {
    const found = [...sentRows, ...values.rows].find(
      (one) => one.id === null && !numbers.has(one.key) && lookOfRow(one) === lookOfRow(row),
    );
    if (!found) continue; // of somebody else
    numbers.set(found.key, id);
    asSent.push({ ...found, key: id, id });
  }
  const numbered = (row) => {
    const id = numbers.get(row.key);
    return id ? { ...row, key: id, id } : row;
  };
  return {
    values: { ...values, rows: values.rows.map(numbered) },
    base: { ...base, rows: [...base.rows, ...asSent] },
    sent: sent.map((key) => numbers.get(key) ?? key),
    sentRows: sentRows.filter(({ key }) => !numbers.has(key)),
  };
}

function mergedRows(saved, { values, base, sentRows, isMine }) {
  const [mine, before, now] = [values, base, saved].map(({ rows }) => new Map(rows.map((row) => [row.key, row])));
  const kept = saved.rows.flatMap((row) => {
    const was = before.get(row.key);
    if (!was) return [row]; // of somebody else
    const own = mine.get(row.key);
    if (!own) return []; // removed by this person
    const versions = [own, ...sentRows.filter(({ key }) => key === row.key)];
    const touched = versions.flatMap((one) => differentCells(one, was));
    return [{ ...row, ...Object.fromEntries(touched.map((name) => [name, own[name]])) }];
  });
  // Changed by this person, and removed by somebody else.
  const gone = values.rows.filter(({ id, key }) => id !== null && isMine(key) && !now.has(key));
  return [...kept, ...gone, ...values.rows.filter(({ id }) => id === null)];
}

/* ---- For the person ---- */
/** Whether a key is about the table: one of its rows, or the growth. */
export const isOfVolumes = (key) => key === 'growth' || isOfRow(key);
/** Q03, the volumes, the growth, LA-01: each once. */
export const namesOf = (keys) => [
  ...new Set(
    keys.map((key) => {
      if (isOfRow(key)) return 'the volumes';
      return key === 'growth' ? 'the growth' : key;
    }),
  ),
];
/** RULE-VIS-21: the chunks that need regeneration when these are saved. data: of the server, which knows them. */
export function marksOf({ steps, volume_marks, later }, keys) {
  const marks = [
    ...steps.flatMap(({ questions }) => questions).filter(({ id }) => keys.includes(id)),
    ...later.filter(({ id }) => keys.includes(id)),
  ].flatMap((one) => one.marks);
  return [...new Set([...marks, ...(keys.some(isOfVolumes) ? volume_marks : [])])].sort();
}

/* ---- Saving ---- */
const tooLong = (text, most) =>
  [...text].length > most ? `This has more than ${most.toLocaleString('en-US')} characters.` : undefined;
/** The text before "Does not apply" is only on the page, so it stops nothing. */
export const problemOfAnswer = ({ text, does_not_apply }) =>
  does_not_apply ? undefined : tooLong(text, LONGEST.answer);
export const problemOfFigure = (text) => {
  if (figureOf(text) !== undefined) return undefined;
  return /^[\d ,]{13,}$/.test(text.trim())
    ? 'Enter a whole number up to 1,000,000,000,000.'
    : 'Enter a whole number, for example 1200.';
};
export const problemOfGrowth = (text) =>
  growthOf(text) === undefined ? 'Enter a whole number from 0 to 500.' : undefined;
export const problemOfLine = (text) => tooLong(text, LONGEST.line);
export const problemOfLater = ({ text, removed }) => {
  if (removed) return undefined;
  return lookOfText(text) === '' ? 'Write an answer, or remove it.' : tooLong(text, LONGEST.later);
};

/** The name of a field on its page. */
export const ANSWER = 'answer';
export const rowField = (name, index) => `${name}-${index}`;

/**
 * What cannot be sent, as [{ place, fields: { name: text } }], in the order of the page. A wrong figure would arrive as
 * another one or as none, so it is never sent.
 */
export function problemsIn({ answers, rows, growth, later }) {
  const found = [];
  const add = (place, name, text) => {
    if (!text) return;
    const known = found.find((one) => one.place === place);
    if (known) known.fields[name] = text;
    else found.push({ place, fields: { [name]: text } });
  };
  for (const [id, one] of Object.entries(answers)) add(id, ANSWER, problemOfAnswer(one));
  for (const [index, row] of rows.entries()) {
    for (const name of ['what', 'who', 'when']) add('volumes', rowField(name, index), problemOfLine(row[name]));
    for (const name of ['normal', 'busiest']) add('volumes', rowField(name, index), problemOfFigure(row[name]));
  }
  add('volumes', 'growth', problemOfGrowth(growth));
  // After a conflict the rows of both can be more.
  add('volumes', 'rows', rows.length > MOST_ROWS && `The table can have ${MOST_ROWS} rows. Remove some of them.`);
  for (const [id, one] of Object.entries(later)) add('later', id, problemOfLater(one));
  return found;
}

/** What saveAnswers gets. seen: revision and version that the page saw, or null. as: update or revision. */
export const bodyOf = ({ values, seen }, as) => ({
  ...{ seen, as },
  answers: Object.entries(values.answers)
    .filter(([, one]) => one.does_not_apply || lookOfText(one.text) !== '')
    .map(([id, { text, does_not_apply }]) => ({ id, text: does_not_apply ? '' : text, does_not_apply })),
  volumes: values.rows.map(({ id, what, who, normal, busiest, when }) => ({
    ...{ id, what, who, when },
    ...{ normal: figureOf(normal), busiest: figureOf(busiest) },
  })),
  growth: growthOf(values.growth),
  later: Object.entries(values.later)
    .filter(([, { removed }]) => !removed)
    .map(([id, { text }]) => ({ id, answer: text })),
});

/** Where the fields are that the server found wrong, as problemsIn gives it. body: what was sent. */
export function placesOfFields(fields, body) {
  const found = new Map();
  for (const [name, text] of Object.entries(fields)) {
    const [part, index, field] = name.split('.');
    const target = {
      answers: () => [body.answers[index]?.id, ANSWER],
      volumes: () => field && ['volumes', rowField(field, index)],
      growth: () => ['volumes', 'growth'],
      later: () => body.later[index] && ['later', body.later[index].id],
    }[part]?.();
    if (!target?.[0]) continue;
    const [place, own] = target;
    found.set(place, { ...found.get(place), [own]: text });
  }
  return [...found].map(([place, wrong]) => ({ place, fields: wrong }));
}
