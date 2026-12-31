// Reads a token log: a table as text, with commas between the values (RULE-USE-23, 24, 26). Pure functions.

/** The columns that docs/usage/log-usage.mjs writes. */
const COLUMNS = [
  ...['date', 'from', 'to', 'activity_type', 'activity_subtype', 'activity_text', 'provider', 'model', 'model_version'],
  ...['customer', 'application', 'use_case', 'requests', 'input', 'cache_write', 'cache_read', 'output'],
  ...['tokens_consumed', 'cost_usd', 'source', 'session', 'note'],
];
const KINDS = ['input', 'cache_write', 'cache_read', 'output'];
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/;
const WHOLE = /^\d{1,12}$/;
const AMOUNT = /^(\d{1,7})(?:\.(\d{1,6}))?$/;

const STAGE_OF_TYPE = new Map([
  ...[
    ['Setup', 0],
    ['Planning', 0],
    ['Communication', 0],
  ],
  ...[
    ['Mockup', 1],
    ['Design', 3],
    ['Coding', 5],
  ],
]);
const STAGE_OF_BRD = 2;

/** RULE-USE-26. undefined: a type that is not known. */
const stageOf = ({ activity_type: type, activity_subtype: subtype }) =>
  type === 'Mockup' && subtype === 'BRD' ? STAGE_OF_BRD : STAGE_OF_TYPE.get(type);

/**
 * The rows as { line, cells }, each with the line on which it begins, and problem: what ended the reading. It goes through the
 * text once and never back, so no text keeps it busy.
 */
function rowsIn(text) {
  const rows = [];
  let at = 0;
  let line = 1;
  /** Where the value without quotation marks ends that begins here. */
  const endOfPlain = () => {
    let end = at;
    while (end < text.length && !',\r\n"'.includes(text[end])) end += 1;
    return end;
  };
  while (at < text.length) {
    const row = { line, cells: [] };
    const stop = (what) => ({ rows, problem: `Line ${row.line}: ${what}` });
    for (;;) {
      let cell = '';
      if (text[at] === '"') {
        for (;;) {
          const end = text.indexOf('"', at + 1);
          if (end < 0) return stop('a quotation mark has no end.');
          const part = text.slice(at + 1, end);
          for (let next = part.indexOf('\n'); next >= 0; next = part.indexOf('\n', next + 1)) line += 1;
          cell += part;
          at = end + 1;
          if (text[at] !== '"') break;
          cell += '"'; // two of them stand for one
        }
      } else {
        const end = endOfPlain();
        cell = text.slice(at, end);
        at = end;
      }
      row.cells.push(cell);
      if (text[at] !== ',') break;
      at += 1;
    }
    // Cut off inside its last value a line looks complete, and an entry never changes (RULE-USE-24).
    if (at >= text.length) return stop('the file ends without a line break, so its end can be missing.');
    if (text[at] === '\r' && text[at + 1] === '\n') at += 1;
    if (text[at] !== '\n') return stop('a quotation mark or a line break is in the wrong place.');
    at += 1;
    line += 1;
    if (row.cells.length > 1 || row.cells[0] !== '') rows.push(row); // an empty line says nothing
  }
  return { rows };
}

/** Date.parse makes 2 March out of 30 February, and the next day out of 24:00. */
function isTime(text) {
  const time = TIME.test(text) ? Date.parse(text) : Number.NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 19) === text.slice(0, 19);
}

/** What is wrong with the values of a line. */
function mistakesOf(value) {
  const mistakes = [];
  const check = (isRight, text) => {
    if (!isRight) mistakes.push(text);
  };
  for (const name of ['from', 'to']) check(isTime(value[name]), `"${name}" is no time like 2026-12-30T10:06:42.839Z`);
  if (mistakes.length === 0) check(Date.parse(value.from) <= Date.parse(value.to), '"to" is before "from"');
  const numbers = ['requests', ...KINDS, 'tokens_consumed'];
  const wrong = numbers.filter((name) => !WHOLE.test(value[name]));
  for (const name of wrong) check(false, `"${name}" is no whole number`);
  if (wrong.length === 0) {
    check(Number(value.requests) > 0, '"requests" is 0');
    const sum = KINDS.reduce((all, name) => all + Number(value[name]), 0);
    check(Number(value.tokens_consumed) === sum, `"tokens_consumed" is not the sum of its four kinds, ${sum}`);
  }
  check(
    value.cost_usd === '' || AMOUNT.test(value.cost_usd),
    '"cost_usd" is no amount with at most six decimal places',
  );
  check(['measured', 'estimated'].includes(value.source), '"source" is not "measured" or "estimated"');
  check(value.session.trim() !== '', '"session" is empty');
  check(value.activity_text.trim() !== '', '"activity_text" is empty');
  check(stageOf(value) !== undefined, `the type "${value.activity_type.slice(0, 40)}" has no stage`);
  return mistakes;
}

function amountIn(text) {
  if (text === '') return null; // no price, and never 0 (RULE-USE-16)
  const [, whole, rest = ''] = AMOUNT.exec(text);
  return Number(whole) * 1_000_000 + Number(rest.padEnd(6, '0'));
}
const wholeSeconds = (time) => `${time.slice(0, 19)}Z`;

/** A line as an entry. key: what makes it the same line, as it stands in the file (RULE-USE-24). */
const entryOf = (value, line) => ({
  line,
  key: ['session', 'from', 'to', 'provider', 'model', 'model_version'].map((name) => value[name]),
  whose: { customer: value.customer, application: value.application },
  row: {
    ...{ stage: stageOf(value), type: value.activity_type, subtype: value.activity_subtype, text: value.activity_text },
    ...{ use_case: value.use_case, from: wholeSeconds(value.from), to: wholeSeconds(value.to) },
    ...{ provider: value.provider, model: value.model, model_version: value.model_version, source: value.source },
    requests: Number(value.requests),
    ...Object.fromEntries(KINDS.map((name) => [name, Number(value[name])])),
    ...{ cost: amountIn(value.cost_usd), session: value.session, note: value.note },
  },
});

/** Gives { entries: [{ line, key, whose, row }], mistakes: [text] }. With a mistake nothing of the file counts. */
export function readTokenLog(text) {
  const { rows, problem } = rowsIn(text);
  const mistakes = problem ? [problem] : [];
  const [head, ...lines] = rows;
  if (!head || head.cells.length !== COLUMNS.length || COLUMNS.some((name, index) => head.cells[index] !== name))
    return { entries: [], mistakes: [`Line 1: a token log has these columns: ${COLUMNS.join(',')}`] };
  const entries = [];
  const first = new Map(); // key: the line that has it
  for (const { line, cells } of lines) {
    if (cells.length !== COLUMNS.length) {
      mistakes.push(`Line ${line}: it has ${cells.length} values, not ${COLUMNS.length}.`);
      continue;
    }
    const value = Object.fromEntries(COLUMNS.map((name, index) => [name, cells[index]]));
    const wrong = mistakesOf(value);
    mistakes.push(...wrong.map((what) => `Line ${line}: ${what}.`));
    if (wrong.length > 0) continue;
    const entry = entryOf(value, line);
    const key = JSON.stringify(entry.key);
    if (first.has(key)) mistakes.push(`Line ${line}: it is there already, in line ${first.get(key)}.`);
    else first.set(key, line);
    entries.push(entry);
  }
  return { entries, mistakes };
}
