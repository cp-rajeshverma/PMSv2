// What the translation needs of the vision: its users and features by their ids, and the tables for the prompt. Pure functions.
// context: "data" of visionContext in 05_vision.
import { keyOf } from '../../../../00_foundation/02_code/packages/text.mjs';

const GIVENS = 'technical_givens';
/** The chunk that holds users and features. Without it nobody could say what is new (RULE-DIS-07). */
export const CHUNK = 'C';
/** How many columns of each table say what a thing is. The others, for example targets, decide nothing here. */
const COLUMNS = { goals: 2, users: 3, features: 3, [GIVENS]: 2 };
const NOT_YET = 'Not known yet: this part of the vision is not written.';

const namesIn = (parts, name) => new Map((parts.get(name)?.rows ?? []).map(([id, title]) => [id, title]));

/**
 * { users, features: each a Map from id to name, userTable: { columns, rows } of who they are, tables: [{ title, columns, rows, none: what stands there without rows }] }.
 * hasFeatures: whether it can be translated.
 */
export function visionOf({ parts: list }) {
  const parts = new Map(list.map((one) => [one.part, one]));
  const [users, features] = [namesIn(parts, 'users'), namesIn(parts, 'features')];
  const ofUsers = parts.get('users') ?? { columns: [], rows: [] };
  const first = (cells) => cells.slice(0, COLUMNS.users);
  return {
    ...{ users, features, hasFeatures: users.size > 0 && features.size > 0 },
    userTable: { columns: first(ofUsers.columns), rows: ofUsers.rows.map(first) },
    tables: Object.entries(COLUMNS).flatMap(([name, count]) => {
      const part = parts.get(name);
      if (!part) return [];
      const shown = (cells) => cells.slice(0, count);
      const none = part.status === 'not_started' ? NOT_YET : 'None';
      return [{ title: part.title, columns: shown(part.columns), rows: part.rows.map(shown), none }];
    }),
  };
}

/** RULE-DIS-43: the vision does not have this feature any more, or calls it differently. */
export function isGone({ features }, { place, feature_code: code, feature_name: name }) {
  if (place !== 'feature') return false;
  const now = features.get(code);
  return now === undefined || keyOf(now) !== keyOf(name);
}
