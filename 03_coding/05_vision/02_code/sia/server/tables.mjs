// Reading the text of a chunk: its headings, and the tables under them. Pure functions. Each one goes through the text once,
// because a pasted answer can have 200,000 characters.
import { cleanLine, keyOf } from '../../../../00_foundation/02_code/packages/text.mjs';

const HEADING = /^ {0,3}(#{1,6})(?=\s|$)/;
const NUMBER = /^(\d{1,2}(?:\.\d{1,2})?)\.?(?=\s|$)/;
const IS_ROW = /^\s*\|/;
const SHORTEST = 80;

/** A piece of a pasted text in a message, which can be very long. */
export const short = (text) => (text.length > SHORTEST ? `${text.slice(0, SHORTEST).trimEnd()}…` : text);

/**
 * { lines, headings: [{ index: of its line, level: how many "#", number: '5', '10.1' or undefined, title, name: both }] }.
 */
export function partsIn(text) {
  const lines = text.split('\n');
  const headings = lines.flatMap((line, index) => {
    const marks = HEADING.exec(line)?.[1];
    if (!marks) return [];
    const name = line.trim().slice(marks.length).trim();
    const [found = '', number] = NUMBER.exec(name) ?? [];
    return [{ index, level: marks.length, number, title: name.slice(found.length).trim(), name }];
  });
  return { lines, headings };
}

/** Sections have two "#", and parts of them, such as 10.1, three or more. */
export const headingsOf = ({ headings }, number) =>
  headings.filter((one) => one.number === number && (number.includes('.') ? one.level > 2 : one.level === 2));

/** The lines under a heading, until the next one of the same level or a higher one. */
export function linesUnder({ lines, headings }, { index, level }) {
  const next = headings.find((one) => one.index > index && one.level <= level);
  return lines.slice(index + 1, next?.index);
}

/** The cells of a row, not cleaned. "\|" is a line inside a text. "\\" is a backslash and protects nothing. */
function cellsOf(row) {
  const line = row.trim();
  const cells = [''];
  const add = (text) => {
    cells[cells.length - 1] += text;
  };
  let from = 0;
  for (const { 0: found, index } of line.matchAll(/\\[\\|]|\|/g)) {
    add(line.slice(from, index));
    from = index + found.length;
    if (found === '|') cells.push('');
    else add(found[1]);
  }
  add(line.slice(from));
  const last = cells.at(-1) === '' ? -1 : undefined; // the line at the end closes the last cell
  return cells.slice(1, last);
}

/** The line under the names of the columns. Without one for each of them no reader shows a table. */
const isDivider = (line, { length }) => {
  const cells = cellsOf(line);
  return cells.length === length && cells.every((cell) => /^:?-+:?$/.test(cell.trim()));
};

/** Every table in these lines: [{ columns, rows }], each a list of cells that are not cleaned yet. */
export function tablesIn(lines) {
  const tables = [];
  let current;
  lines.forEach((line, index) => {
    if (!IS_ROW.test(line)) {
      current = undefined;
      return;
    }
    if (current) {
      if (index > current.start + 1) current.rows.push(cellsOf(line));
      return;
    }
    const next = lines[index + 1] ?? '';
    if (!IS_ROW.test(next)) return;
    const columns = cellsOf(line);
    if (columns.length === 0 || !isDivider(next, columns)) return;
    current = { start: index, columns, rows: [] };
    tables.push(current);
  });
  return tables;
}

/** Whether a table has exactly these columns. Capital letters make no difference. */
export const hasColumns = ({ columns }, wanted) =>
  columns.length === wanted.length && columns.every((name, index) => keyOf(name) === keyOf(wanted[index]));

/** "Not applicable: no technology was named." stands in the place of a table (rule 4 of the prompt). */
const SAYS_NONE = /^[^\p{L}\p{N}]*(?:not applicable|not stated)(?![\p{L}\p{N}])/iu;

/** Where a part such as 12.2 is missing, its whole section can say that it does not apply. */
function isLeftOut(parts, section) {
  const [whole] = headingsOf(parts, section.split('.')[0]);
  if (!whole) return false;
  const under = linesUnder(parts, whole);
  const first = under.findIndex((line) => HEADING.test(line));
  return under.slice(0, first < 0 ? undefined : first).some((line) => SAYS_NONE.test(line));
}

/**
 * Reads one table that later parts use: { rows: [[id, ...]] }, or { problem: what is wrong, in words }. definition: of the
 * template, { section, columns }. mayBeNone: a line can say that there is nothing. Then there are no rows.
 */
export function readTable(parts, { section, columns }, { mayBeNone = false } = {}) {
  const found = headingsOf(parts, section);
  const place = `Section ${section}`;
  if (found.length === 0)
    return mayBeNone && isLeftOut(parts, section)
      ? { rows: [] }
      : { problem: `${place} is missing. Write its heading and its table as in the template.` };
  if (found.length > 1) return { problem: `${place} is there ${found.length} times. Keep only one.` };
  const lines = linesUnder(parts, found[0]);
  const [table] = tablesIn(lines);
  const wanted = `It needs the columns ${columns.join(', ')}.`;
  if (!table)
    return mayBeNone && lines.some((line) => SAYS_NONE.test(line))
      ? { rows: [] }
      : { problem: `${place} has no table that can be read. ${wanted}` };
  if (!hasColumns(table, columns)) return { problem: `The table in section ${section} has other columns. ${wanted}` };
  const rows = table.rows.map((row) => (row.length === columns.length ? row.map(cleanLine) : row));
  const wrong = rows.findIndex((row) => row.length !== columns.length);
  if (wrong >= 0) {
    const [{ length }, name] = [rows[wrong], short(cleanLine(rows[wrong][0] ?? ''))];
    const text = `Row ${wrong + 1} (${name}) of the table in section ${section} has ${length} cells and not ${columns.length}.`;
    return { problem: `${text} Write "\\|" for a "|" inside a text.` };
  }
  if (rows.length === 0 && !mayBeNone) return { problem: `The table in section ${section} has no row.` };
  return { rows };
}
