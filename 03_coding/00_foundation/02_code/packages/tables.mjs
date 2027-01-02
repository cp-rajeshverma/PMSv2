// The text of a chunk: its headings, and reading and writing the tables under them. Pure functions. Each one goes through the text once,
// because a pasted answer can have 200,000 characters.
import { cleanLine, keyOf } from './text.mjs';

const HEADING = /^ {0,3}(#{1,6})(?=\s|$)/;
const NUMBER = /^(\d{1,2}(?:\.\d{1,2})?)\.?(?=\s|$)/;
const IS_ROW = /^\s*\|/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const IN_BLOCK = '` '; // before a line of a code block, so it is neither a heading nor a row
const SHORTEST = 80;

/** A piece of a pasted text in a message, which can be very long. */
export const short = (text) => (text.length > SHORTEST ? `${text.slice(0, SHORTEST).trimEnd()}…` : text);

/** The code blocks of a text, which readers show as they are written: { lines, blocks, isOpen: whether the last one has no end }. */
function withBlocks(written) {
  const lines = [...written];
  const blocks = [];
  let from;
  let fence;
  written.forEach((line, index) => {
    const [, marks, rest] = FENCE.exec(line) ?? [];
    if (!marks) return;
    if (fence === undefined) {
      if (marks[0] === '`' && rest.includes('`')) return; // code inside a sentence
      [from, fence] = [index, marks];
    } else if (marks[0] === fence[0] && marks.length >= fence.length && rest.trim() === '') {
      for (let inside = from + 1; inside < index; inside += 1) lines[inside] = `${IN_BLOCK}${written[inside]}`;
      blocks.push({ from, to: index });
      fence = undefined;
    }
  });
  return { lines, blocks, isOpen: fence !== undefined };
}

/**
 * { lines, blocks: [{ from, to }]: the first and the last line of each code block, isOpen: a code block has no end, headings: [{ index: of its line, level: how many "#", number: '5', '10.1' or
 * undefined, title, name: both }] }.
 */
export function partsIn(text) {
  const { lines, blocks, isOpen } = withBlocks(text.split('\n'));
  const headings = lines.flatMap((line, index) => {
    const marks = HEADING.exec(line)?.[1];
    if (!marks) return [];
    const name = line.trim().slice(marks.length).trim().replace(/ #+$/, '').trimEnd(); // "## 5. Objectives ##"
    const [found = '', number] = NUMBER.exec(name) ?? [];
    return [{ index, level: marks.length, number, title: name.slice(found.length).trim(), name }];
  });
  return { lines, blocks, isOpen, headings };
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

/** Every table in these lines: [{ start: its first line, columns, rows }], each a list of cells that are not cleaned yet. */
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
 * The first cell of a row that stands apart from a table, up to the headings around it, or undefined. Such a row belongs to
 * no table, for example after an empty line, so later parts would miss it.
 */
function rowApart(lines, { start, rows }) {
  const from = lines.findLastIndex((line, index) => index < start && HEADING.test(line)) + 1;
  const end = start + 2 + rows.length;
  const next = lines.findIndex((line, index) => index >= end && HEADING.test(line));
  const isApart = (line, index) =>
    index >= from && (next < 0 || index < next) && (index < start || index >= end) && IS_ROW.test(line);
  const found = lines.find(isApart);
  return found && (cellsOf(found)[0] ?? '');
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
  const apart = rowApart(lines, table);
  if (apart !== undefined)
    return {
      problem: `Section ${section} has a row or a table apart from its table (${short(cleanLine(apart))}). Put all rows into one table, without an empty line between them.`,
    };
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

/** A text of a person cannot end its cell, also not with a backslash of its own before the line. */
const cell = (value) => String(value ?? '').replace(/[\\|]/g, '\\$&');
const line = (cells) => `|${cells.map((value) => (cell(value) === '' ? ' ' : ` ${cell(value)} `)).join('|')}|`;

/** A table as Markdown, whose cells can hold any text. */
export const tableText = ({ columns, rows }) =>
  [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n');
