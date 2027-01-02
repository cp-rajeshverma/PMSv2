// What the plan and the journeys say, read from their tables (BR-DIS-08 to BR-DIS-10). The columns are fixed, so the checks, the pages and
// the next stages get everything without a model. Pure functions. What cannot be read is said in words for a person.
import {
  hasColumns,
  headingsOf,
  linesUnder,
  partsIn,
  readTable,
  short,
  tablesIn,
} from '../../../../00_foundation/02_code/packages/tables.mjs';
import { cleanLine, keyOf, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';

const JOURNEYS = { section: '1', columns: ['Id', 'Journey', 'Who', 'Requirements', 'Screens'] };
const SCREENS = { section: '2', columns: ['Id', 'Screen', 'What it is for'] };
const WITHOUT = { section: '3', columns: ['Requirement', 'Why'] };
const ABOUT = { section: '1', columns: ['Item', 'Value'] };
const STEPS = { section: '2', columns: ['No.', 'The person', 'The application', 'Screen', 'Requirements'] };
const WRONG = { section: '3', columns: ['Situation', 'What the person sees'] };
const DESCRIBED = '4';
const FIELDS = ['Field', 'Control', 'Needed', 'Comes from'];
const ACTIONS = ['Action', 'Who', 'Leads to'];
/** The lines of the first table of a journey. */
const ITEMS = { who: 'Who', wants: 'Wants to', begins: 'Begins when', ends: 'Ends when' };

export const BACKGROUND = 'Background';
const STAYS = 'Stays';
const ADDITION = 'In addition';
const ID = /(?<![\p{L}\p{N}_-])[A-Z]{1,5}-\d+(?![\p{L}\p{N}_])/gu;

/** The ids in a cell: { ids, rest: what stands there besides them, or an empty text }. */
export function idsIn(cell) {
  const ids = [...new Set([...cell.matchAll(ID)].map(([id]) => id))];
  const rest = cell.replace(ID, ' ').replace(/[,;&/]|(?<!\p{L})and(?!\p{L})/gu, ' ');
  return { ids, rest: saysSomething(rest) ? cleanLine(rest) : '' };
}
/** The first id, because a name can stand behind it: "PER-01 Employee". */
const firstId = (cell) => [...cell.matchAll(ID)][0]?.[0] ?? '';

/** Reads these tables: { rows by name, problems }. A section that is not there is said by the check of the sections. */
function readAll(parts, tables) {
  const problems = [];
  const rows = Object.entries(tables).map(([name, { mayBeNone = false, ...table }]) => {
    if (headingsOf(parts, table.section).length !== 1) return [name, []];
    const read = readTable(parts, table, { mayBeNone });
    if (read.problem) problems.push(read.problem);
    return [name, read.rows ?? []];
  });
  return { ...Object.fromEntries(rows), problems };
}

/**
 * { journeys: [{ id, name, who, requirements, screens }], screens: [{ id, name, purpose }], without: [{ requirement, why }], problems }.
 * text: null when there is none.
 */
export function readPlan(text) {
  if (text === null) return { journeys: [], screens: [], without: [], problems: [] };
  const read = readAll(partsIn(text), {
    ...{ journeys: JOURNEYS, screens: SCREENS },
    without: { ...WITHOUT, mayBeNone: true },
  });
  const problems = [...read.problems];
  const listIn = (cell, id, what) => {
    const { ids, rest } = idsIn(cell);
    if (rest) problems.push(`"${short(rest)}" in the row of ${short(id) || 'a journey'} is no id of a ${what}.`);
    return ids;
  };
  return {
    journeys: read.journeys.map(([id, name, who, requirements, screens]) => ({
      ...{ id, name, who: firstId(who), people: idsIn(who).ids.length },
      requirements: listIn(requirements, id, 'requirement'),
      screens: listIn(screens, id, 'screen'),
    })),
    screens: read.screens.map(([id, name, purpose]) => ({ id, name, purpose })),
    without: read.without.map(([requirement, why]) => ({ requirement, why })),
    problems,
  };
}

/** RULE-DIS-31: a Map from each screen to the first journey of the plan that uses it. It is in no text, so nothing can contradict it. */
export function describedIn({ journeys }) {
  const first = new Map();
  for (const { id, screens } of journeys) for (const screen of screens) if (!first.has(screen)) first.set(screen, id);
  return first;
}
/** What a journey does with its screens: { describes, adds }, each a list of ids. */
export function rolesOf(plan, journey) {
  const first = describedIn(plan);
  return {
    describes: journey.screens.filter((screen) => first.get(screen) === journey.id),
    adds: journey.screens.filter((screen) => first.get(screen) !== journey.id),
  };
}

const SCREEN_HEADING = /^(SCR-\d+)(?![\p{L}\p{N}])[\s:–—-]*(.*)$/u;
const LABEL = /^(Fields|Actions|States)$/i;
/**
 * The label that a line of a screen begins with: { name: fields, actions or states, rest }, or undefined. "**States:** loading", "States:
 * loading" and "#### States" are one. "States how many days are left." is a sentence.
 */
function labelOf(line) {
  const text = line.trim().replace(/^#{4,6}\s+/, '');
  const [, bold, behind] = /^\*\*([^*]+?)\s*:?\s*\*\*\s*:?(.*)$/.exec(text) ?? [];
  const [name, rest = ''] = bold ? [bold, behind] : (/^([^:]*?)\s*(?::(.*))?$/.exec(text)?.slice(1) ?? ['']);
  return LABEL.test(name) ? { name: name.toLowerCase(), rest: rest.trim() } : undefined;
}
const IS_ROW = /^\s*\|/;
const IS_HEADING = /^\s*#/;

/** What section 4 says about one screen: { id, name, isAddition, purpose, fields, actions, states, problems }. */
function screenIn(parts, heading) {
  const [, id, name] = SCREEN_HEADING.exec(heading.name) ?? [undefined, short(heading.name), ''];
  const lines = linesUnder(parts, heading);
  const problems = [];
  /** The words from here to the next label, table or heading. */
  const wordsFrom = (from) => {
    const end = lines.findIndex(
      (line, at) => at >= from && (labelOf(line) || IS_ROW.test(line) || IS_HEADING.test(line)),
    );
    return lines.slice(from, end < 0 ? undefined : end).join(' ');
  };
  const purpose = cleanLine(wordsFrom(0));
  const tables = tablesIn(lines);
  const rowsIn = (columns, what) => {
    const found = tables.filter((table) => hasColumns(table, columns));
    if (found.length > 1) problems.push(`${id} has two tables of ${what}. Put all rows into one.`);
    const rows = found[0]?.rows ?? [];
    const wrong = rows.find((row) => row.length !== columns.length);
    if (wrong)
      problems.push(
        `A row of the ${what} of ${id} (${short(cleanLine(wrong[0] ?? ''))}) has ${wrong.length} cells and not ${columns.length}. Write "\\|" for a "|" inside a text.`,
      );
    return rows.filter((row) => row.length === columns.length).map((row) => row.map(cleanLine));
  };
  const isInTable = (index) => tables.some(({ start, rows }) => index >= start && index < start + 2 + rows.length);
  const apart = lines.find((line, index) => IS_ROW.test(line) && !isInTable(index));
  if (apart !== undefined)
    problems.push(
      `${id} has a row apart from its table (${short(cleanLine(apart))}). Put all rows into one table, without an empty line between them.`,
    );
  const fields = rowsIn(FIELDS, 'fields');
  const actions = rowsIn(ACTIONS, 'actions');
  if (tables.some((table) => !hasColumns(table, FIELDS) && !hasColumns(table, ACTIONS)))
    problems.push(
      `A table of ${id} has other columns. Fields need ${FIELDS.join(', ')}, and actions ${ACTIONS.join(', ')}.`,
    );
  const at = lines.findIndex((line) => labelOf(line)?.name === 'states');
  const states = at < 0 ? '' : cleanLine(`${labelOf(lines[at]).rest} ${wordsFrom(at + 1)}`);
  return {
    ...{ id, name, isAddition: keyOf(name) === keyOf(ADDITION), purpose, states, problems },
    fields: fields.map(([field, control, needed, comes_from]) => ({ field, control, needed, comes_from })),
    actions: actions.map(([action, who, to]) => {
      const stays = keyOf(to) === keyOf(STAYS);
      return { action, who, screen: stays ? null : firstId(to), written: to };
    }),
  };
}

/**
 * { who, about: { who, wants, begins, ends }, steps: [{ person, application, screen: its id or null, written, requirements }], screens:
 * see screenIn, problems }. text: null when there is none.
 */
export function readJourney(text) {
  if (text === null) return { who: '', about: {}, steps: [], screens: [], problems: [] };
  const parts = partsIn(text);
  const read = readAll(parts, { about: ABOUT, steps: STEPS, wrong: { ...WRONG, mayBeNone: true } });
  const problems = [...read.problems];
  const said = new Map(read.about.map(([item, value]) => [keyOf(item), value]));
  const about = Object.fromEntries(Object.entries(ITEMS).map(([name, item]) => [name, said.get(keyOf(item)) ?? '']));
  const empty = Object.entries(ITEMS).filter(([name]) => !saysSomething(about[name]));
  if (read.about.length > 0)
    for (const [, item] of empty) problems.push(`Section 1 does not say "${item}". Write it into the table.`);
  const steps = read.steps.map(([, person, application, screen, requirements], index) => {
    const { ids, rest } = idsIn(requirements);
    if (rest) problems.push(`"${short(rest)}" in step ${index + 1} is no id of a requirement.`);
    const isBackground = keyOf(screen) === keyOf(BACKGROUND);
    return {
      ...{ person, application, screen: isBackground ? null : firstId(screen), written: screen, requirements: ids },
    };
  });
  const [whole] = headingsOf(parts, DESCRIBED);
  const end = whole && parts.headings.find(({ index, level }) => index > whole.index && level <= 2)?.index;
  const screens = whole
    ? parts.headings
        .filter(({ index, level }) => level === 3 && index > whole.index && index < (end ?? Infinity))
        .map((heading) => screenIn(parts, heading))
    : [];
  return { who: firstId(about.who), about, steps, screens, problems };
}

/** One screen of a journey as the contract has it. */
const summaryOf = (journey, { purpose, fields, actions, states }) => ({
  ...{ journey, purpose, fields, states },
  actions: actions.map(({ action, who, screen }) => ({ action, who, screen })),
});
/**
 * RULE-DIS-33: everything that is said about one screen: { summary: of the journey that describes it, or null, additions: of the others }.
 * textOf(code): the saved text of a journey, or null, read only once.
 */
export function screenOf(plan, screen, readOf) {
  const first = describedIn(plan).get(screen);
  const all = plan.journeys
    .filter(({ screens }) => screens.includes(screen))
    .flatMap(({ id }) => {
      const found = readOf(id).screens.find((one) => one.id === screen);
      return found ? [summaryOf(id, found)] : [];
    });
  return {
    summary: all.find(({ journey }) => journey === first) ?? null,
    additions: all.filter((one) => one.journey !== first),
  };
}
