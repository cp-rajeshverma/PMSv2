// The checks of a draft (BR-VIS-07, RULE-VIS-15 to 18). One function for a pasted answer, a corrected text and the save, so
// saving never accepts what the page refused. Pure functions, which go through the text a few times and never nested.
import { cleanLine, keyOf, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { FEATURES, GOALS, tablesOf, USERS } from './named.mjs';
import { hasVolumes, sectionsIn } from './prompts.mjs';
import { dividingLineIn, hasPlainHeadings, NO_MARKS } from './read-answer.mjs';
import { hasColumns, headingsOf, linesUnder, partsIn, readTable, short, tablesIn } from './tables.mjs';
import { firstYear, NO_FIGURES, yearsOf } from './volumes.mjs';
import { someOf } from './words.mjs';

const LONGEST = 60_000; // as in the contract
const MOST_DIFFERENCES = 12;
const FIRST_YEAR = '10.1';
const FIVE_YEARS = '10.2';

const quoted = (name) => `"${short(name)}"`;
const once = (list) => [...new Set(list)];
/** Every value that is there more than once. */
function twiceIn(list) {
  const seen = new Set();
  return once(
    list.filter((one) => {
      if (seen.has(one)) return true;
      seen.add(one);
      return false;
    }),
  );
}
const isOrAre = (list) => (list.length === 1 ? 'is' : 'are');
const sectionsText = (numbers) => `${numbers.length === 1 ? 'Section' : 'Sections'} ${someOf(numbers)}`;

/** RULE-VIS-15: exactly the sections of this chunk, each once and in order. */
function wrongSections(parts, sections, template) {
  const own = sections.map(({ number }) => number);
  const top = parts.headings.filter(({ level }) => level <= 2);
  const mine = top.filter(({ number }) => own.includes(number));
  const found = mine.map(({ number }) => number);
  const missing = own.filter((number) => !found.includes(number));
  if (missing.length > 0 && hasPlainHeadings(parts.lines, sections))
    return [`${NO_MARKS} Copy it again with the copy button of the code block.`];
  const twice = twiceIn(found);
  const inOrder = own.filter((number) => found.includes(number));
  const chunkOf = new Map(template.chunks.flatMap(({ code, ...one }) => sectionsIn(one).map((s) => [s.number, code])));
  const others = top.filter(({ number }) => !own.includes(number));
  const elsewhere = Map.groupBy(
    others.filter(({ number }) => chunkOf.has(number)),
    ({ number }) => chunkOf.get(number),
  );
  const unknown = once(others.filter(({ number }) => !chunkOf.has(number)).map(({ name }) => quoted(name)));
  const titles = new Map(sections.map(({ number, title }) => [number, title]));
  return [
    missing.length > 0 && `${sectionsText(missing)} ${isOrAre(missing)} missing. Add the heading and its text.`,
    twice.length > 0 && `${sectionsText(twice)} ${isOrAre(twice)} there twice. Keep only one.`,
    ...[...elsewhere].map(([code, list]) => {
      const numbers = once(list.map(({ number }) => number));
      return `${sectionsText(numbers)} ${numbers.length === 1 ? 'belongs' : 'belong'} to chunk ${code}. Take it out here.`;
    }),
    unknown.length > 0 &&
      `${someOf(unknown)} ${isOrAre(unknown)} no section of the vision. A part of a section has three "#".`,
    twice.length === 0 &&
      found.join() !== inOrder.join() &&
      `The sections are in another order. They have to be ${someOf(own)}.`,
    ...mine
      .filter(
        ({ number, title }, index) => found.indexOf(number) === index && keyOf(title) !== keyOf(titles.get(number)),
      )
      .map(
        ({ number, title }) => `Section ${number} is called ${quoted(title)}. It has to be "${titles.get(number)}".`,
      ),
    mine.some(({ level }) => level === 1) && 'The heading of a section has one "#". It needs two.',
  ].filter(Boolean);
}

const isEmpty = (lines) => !lines.some((line) => !/^\s*#/.test(line) && saysSomething(line));

/** The ids of one table, as they stand in its rows. */
function wrongIds({ rows, id, one, section }) {
  const ids = rows.map(([first]) => first);
  const form = new RegExp(`^${id}-\\d{2,3}$`);
  const other = once(ids.filter((name) => !form.test(name)));
  const twice = twiceIn(ids.filter((name) => form.test(name)));
  return [
    twice.length > 0 &&
      `${someOf(twice)} ${isOrAre(twice)} there twice in section ${section}. Each ${one} needs its own id.`,
    other.length > 0 &&
      `${someOf(other.map(quoted))} in section ${section} ${isOrAre(other)} no id of a ${one}. It has to look like ${id}-01.`,
  ].filter(Boolean);
}

/**
 * The ids with one prefix that a text names, each once. Not a part of a longer word. Also with small letters or another
 * hyphen, as some assistants write them: nobody finds such a one later. Only "per-100" is an everyday word.
 */
const namedIn = (text, id) =>
  once(
    [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_-])${id}[-\u2010\u2011\u2013]\\d+(?![\\p{L}\\p{N}_])`, 'giu'))].map(
      ([name]) => name,
    ),
  ).filter((name) => !name.startsWith('per'));

/** RULE-VIS-18: an id that a chunk names has to exist. tables: of this chunk and of those before, with their rows. */
const unknownIds = (text, tables, { code }) =>
  tables.flatMap(({ rows, id, one, chunk, section }) => {
    const known = new Set(rows.map(([first]) => first));
    const unknown = namedIn(text, id).filter((name) => !known.has(name));
    if (unknown.length === 0) return [];
    const place = chunk === code ? `the table of section ${section}` : `chunk ${chunk}`;
    return [
      `${someOf(unknown.map(short))} ${isOrAre(unknown)} no ${one} in ${place}. Correct the id, or add the ${one} there first.`,
    ];
  });

/** A feature that nobody uses, or that serves no goal. tables: { users, goals, features }, those that are there. */
function looseFeatures({ [FEATURES]: features, [USERS]: users, [GOALS]: goals }) {
  if (!features) return [];
  return [users, goals].filter(Boolean).flatMap(({ id, one }) => {
    const loose = features.rows.filter((cells) => !cells.some((cell) => cell.includes(`${id}-`))).map(([name]) => name);
    if (loose.length === 0) return [];
    return [`${someOf(loose.map(short))} ${loose.length === 1 ? 'names' : 'name'} no ${one}.`];
  });
}

const GROUPS = /^\d{1,3}(?:([., \u00a0\u202f'’])\d{3})(?:\1\d{3})*$/;
const INDIAN_GROUPS = /^\d{1,2}(?:,\d{2})+,\d{3}$/;
/** A figure without the signs between thousands: "1,000" and "1 000" are 1000 (RULE-VIS-16). */
const figureText = (text) =>
  text.length < 40 && (GROUPS.test(text) || INDIAN_GROUPS.test(text)) ? text.replace(/\D/g, '') : text;

const isFigure = (value) => value === null || typeof value === 'number';
const saysText = (text) => (text === '' ? 'nothing' : quoted(text));
/** Two long texts from shortly before the place where they differ. Otherwise a message would show the same twice. */
function fromDifference(one, other) {
  let index = 0;
  while (index < one.length && one[index] === other[index]) index += 1;
  const from = index < 60 ? 0 : index - 20;
  return [one, other].map((text) => (from > 0 && text !== '' ? `…${text.slice(from)}` : text));
}

/** One table of §10 against what SIA gave. wanted: { columns, rows }. source: where a figure is from. */
function wrongVolumes(parts, section, wanted, source) {
  const found = headingsOf(parts, section);
  if (found.length !== 1) {
    const problem =
      found.length === 0 ? 'is missing. Write its heading and its table as in the template.' : 'is there twice.';
    return [`Section ${section} ${problem}`];
  }
  const lines = linesUnder(parts, found[0]);
  const [table, ...more] = tablesIn(lines);
  if (more.length > 0) return [`Section ${section} has more than one table. Keep only the one that SIA gave.`];
  if (wanted.rows.length === 0) {
    if (!table && lines.some((line) => line.trim() === NO_FIGURES)) return [];
    return [`Section ${section} has to say "${NO_FIGURES}", without a table.`];
  }
  const columns = `It needs the columns ${wanted.columns.join(', ')}.`;
  if (!table) return [`Section ${section} has no table that can be read. ${columns}`];
  if (!hasColumns(table, wanted.columns)) return [`The table in section ${section} has other columns. ${columns}`];
  const rows = table.rows.map((row) => [cleanLine(row[0] ?? ''), row]);
  const ids = rows.map(([id]) => id);
  const cellsById = new Map(rows);
  const [mine, twice] = [new Set(wanted.rows.map(([id]) => id)), twiceIn(ids)];
  const other = once(ids.filter((id) => !mine.has(id)));
  return [
    ...(twice.length > 0 ? [`${someOf(twice.map(short))} ${isOrAre(twice)} there twice in section ${section}.`] : []),
    ...(other.length > 0
      ? [`${someOf(other.map(quoted))} in section ${section} ${isOrAre(other)} not in the volume table. Take it out.`]
      : []),
    ...wanted.rows.flatMap((row) => {
      const [id] = row;
      if (twice.includes(id)) return [];
      const cells = cellsById.get(id);
      if (!cells) return [`${id} is missing in the table of section ${section}.`];
      if (cells.length !== row.length)
        return [
          `${id} in section ${section} has ${cells.length} cells and not ${row.length}. Write "\\|" for a "|" inside a text.`,
        ];
      return row.flatMap((value, index) => {
        const [says, typed] = [cleanLine(cells[index]), cleanLine(String(value ?? ''))];
        if ((isFigure(value) ? figureText(says) : says) === typed) return [];
        const [wrong, wantedText] = fromDifference(says, typed);
        const given = isFigure(value) ? `${typed} ${source}` : `${quoted(wantedText)} was typed`;
        const right = typed === '' ? 'nothing was typed' : given;
        return [
          `${id}, ${wanted.columns[index]} in section ${section}: the draft says ${saysText(wrong)}, and ${right}.`,
        ];
      });
    }),
  ];
}

/** The growth above the five years is a figure of the person too. */
function wrongGrowth(parts, growth) {
  const [heading] = headingsOf(parts, FIVE_YEARS);
  const line = heading && linesUnder(parts, heading).find((one) => /^[^\p{L}\p{N}]*growth\b/iu.test(one));
  const figure = '\\d{1,9}(?:[.,]\\d{1,9})?';
  // "Growth in 5 years: 15%": the one with the sign counts first.
  const says = line && (new RegExp(`${figure}(?= ?%)`).exec(line) ?? new RegExp(figure).exec(line))?.[0];
  if (!says || says === String(growth)) return [];
  return [`The growth in section ${FIVE_YEARS}: the draft says ${short(says)}%, and ${growth}% was typed.`];
}

/** RULE-VIS-16. */
function volumeChecks(parts, { volumes, growth }) {
  const wanted = firstYear(volumes);
  const wrong = [
    ...wrongVolumes(parts, FIRST_YEAR, wanted, 'was typed'),
    ...wrongGrowth(parts, growth),
    ...wrongVolumes(parts, FIVE_YEARS, yearsOf(volumes, growth), 'was calculated'),
  ];
  const count = wanted.rows.length;
  const passed =
    count === 0
      ? 'No figures were given, and the draft says so.'
      : `All ${count} volumes and their five years are as typed.`;
  const more = wrong.length - MOST_DIFFERENCES;
  return {
    blocking:
      more > 0 ? [...wrong.slice(0, MOST_DIFFERENCES), `There are ${more} more differences in the tables.`] : wrong,
    passed: wrong.length === 0 ? [count === 1 ? 'The volume and its five years are as typed.' : passed] : [],
  };
}

const TOOLS =
  /(?<![\p{L}\p{N}])(?:ChatGPT|GPT[- ]?\d(?:[\w.]*\w)?|Claude|Copilot|Gemini|OpenAI|Anthropic|Llama|Mistral|language models?|LLMs?|as an AI|AI assistants?)(?![\p{L}])/giu;
/** "GPT-4" and "GPT 5" are the same tool, and so are one and several language models. */
const toolOf = (word) =>
  word
    .toLowerCase()
    .replace(/^gpt.*$/, 'gpt')
    .replace(/s$/, '');

/** RULE-VIS-17: always a warning, and not when the answers use the word: then the application is about it. */
function toolsIn(text, { answers, later }) {
  const own = [...Object.values(answers).map((one) => one.text), ...later.map(({ answer }) => answer)].join('\n');
  const known = new Set([...own.matchAll(TOOLS)].map(([word]) => toolOf(word)));
  const named = new Map([...text.matchAll(TOOLS)].map(([word]) => [toolOf(word), word]));
  const found = [...named].filter(([tool]) => !known.has(tool)).map(([, word]) => `"${word}"`);
  if (found.length === 0) return [];
  return [`An AI tool is named: ${someOf(found)}. Take it out if the document is not about it.`];
}

function leftFromTemplate(text, chunk) {
  const left = once(chunk.text.match(/<[^<>\n]+>/g) ?? []).filter((place) => text.includes(place));
  return left.length === 0 ? [] : [`Something from the template was not replaced: ${someOf(left.map(short))}.`];
}

function assumedIn(text) {
  const count = [...text.matchAll(/\(assumed\)/gi)].length;
  if (count === 0) return [];
  return [
    `${count === 1 ? 'One thing is' : `${count} things are`} marked with "(assumed)". Read ${count === 1 ? 'it' : 'them'} with care.`,
  ];
}

/**
 * Everything that is wrong or right with the text of a chunk: [{ result: blocking, warning or passed, text }], blocking first.
 * given: { text: of cleanDraft, template, chunk: of it, content: the saved answers, earlier: { goals: { rows, ... } } of the
 * chunks before, changes: what changed since the prompt, and more warnings, in words }.
 */
export function checksOf({ text, template, chunk, content, earlier, changes = [], warnings = [] }) {
  const parts = partsIn(text);
  const sections = sectionsIn(chunk);
  const wrong = wrongSections(parts, sections, template);
  const there = sections.map(({ number }) => headingsOf(parts, number)[0]);
  const empty = sections.filter((_, index) => there[index] && isEmpty(linesUnder(parts, there[index])));
  const isThere = ({ section }) => there[sections.findIndex(({ number }) => number === section.split('.')[0])];

  // A table whose whole section is missing is named once.
  const read = tablesOf(chunk)
    .filter(isThere)
    .map((table) => ({ ...table, ...readTable(parts, table, table) }));
  const own = read.filter(({ rows }) => rows);
  const ids = own.map((table) => ({ ...table, wrong: wrongIds(table) }));
  const known = [...Object.values(earlier), ...own];
  const names = Object.keys(earlier).length > 0 ? unknownIds(text, known, chunk) : [];
  const volumes = hasVolumes(chunk) && there[0] ? volumeChecks(parts, content) : { blocking: [], passed: [] };
  const length = [...text.trimEnd()].length; // the line break at the end is of SIA
  const dividing = dividingLineIn(text.split('\n'));
  const before = parts.headings.find(({ level }) => level <= 2)?.index;

  const blocking = [
    dividing && `The line "${dividing}" does not belong into the text. Take it out.`,
    parts.isOpen &&
      'A code block has no end. Close it with a line of its own that has ```, or take its first line out.',
    ...wrong,
    empty.length > 0 &&
      `${sectionsText(empty.map(({ number }) => number))} ${empty.length === 1 ? 'has' : 'have'} no text. Write it, or "Not applicable:" with the reason.`,
    length > LONGEST && `The text has ${length.toLocaleString('en-US')} characters. It can have up to 60,000.`,
    ...read.map(({ problem }) => problem),
    ...ids.flatMap((table) => table.wrong),
    ...names,
    ...volumes.blocking,
  ].filter(Boolean);
  const warning = [
    ...changes,
    ...warnings,
    before > 0 &&
      parts.lines.slice(0, before).some(saysSomething) &&
      'There is text before the first section. Take it out if it does not belong to the document.',
    ...looseFeatures(Object.fromEntries(known.map((table) => [table.part, table]))),
    ...leftFromTemplate(text, chunk),
    ...toolsIn(text, content),
    ...assumedIn(text),
  ].filter(Boolean);
  const [first] = sections;
  const passed = [
    wrong.length === 0 &&
      (sections.length === 1
        ? `Section ${first.number} is there.`
        : `All ${sections.length} sections are there, in the right order.`),
    ...ids
      .filter((table) => table.wrong.length === 0)
      .map(({ rows, one }) => (rows.length === 0 ? `No ${one} is named.` : `Each ${one} has its own id.`)),
    names.length === 0 && Object.keys(earlier).length > 0 && 'Everything that is named by its id exists.',
    ...volumes.passed,
  ].filter(Boolean);
  const all = { blocking, warning, passed };
  return Object.entries(all).flatMap(([result, texts]) => texts.map((one) => ({ result, text: one })));
}
