// What later parts name by its id: goals, users, features and technical givens. The template says in which chunk and in which
// table each of them stands. Pure functions.
import { partsIn, readTable } from '../../../../00_foundation/02_code/packages/tables.mjs';

const NAMES = {
  goals: { title: 'Goals', one: 'goal' },
  users: { title: 'Users', one: 'user' },
  features: { title: 'Features', one: 'feature' },
  // The only ones that a person can leave out: the application then has none.
  technical_givens: { title: 'Technical givens', one: 'technical given', mayBeNone: true },
};
export const GOALS = 'goals';
export const USERS = 'users';
export const FEATURES = 'features';

/** The tables of one chunk that others use: [{ part: 'goals', title, one, mayBeNone, chunk: its code, section, id, columns }]. */
export const tablesOf = ({ code, tables = {} }) =>
  Object.entries(tables).map(([part, { section, id, columns }]) => ({
    ...{ part, ...NAMES[part], chunk: code, section, id, columns },
  }));

export const chunkOf = (template, code) => template.chunks.find((chunk) => chunk.code === code);

/** The chunks before that this one names something of. */
const earlierChunks = (template, { earlier = [] }) => earlier.map((code) => chunkOf(template, code));

/** The same for everything that a chunk names from the chunks before. */
export const earlierTables = (template, chunk) => earlierChunks(template, chunk).flatMap(tablesOf);

/** The rows in the text of its chunk, or null when a later template cannot read it any more. text: null when there is none. */
export const rowsOf = (table, text) => (text === null ? null : (readTable(partsIn(text), table, table).rows ?? null));

/** Every table with its rows: { goals: { ...table, rows } }. textOf(code): the saved text of a chunk, or null. */
export const withRows = (tables, textOf) =>
  Object.fromEntries(tables.map((table) => [table.part, { ...table, rows: rowsOf(table, textOf(table.chunk)) }]));
