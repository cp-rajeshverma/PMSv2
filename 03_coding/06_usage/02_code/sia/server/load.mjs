// Loading the token log of a project (RULE-USE-23 to 26, BR-USE-13). A command does it, after a platform admin decided so.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { markOf } from './count.mjs';
import * as store from './store.mjs';

const LOAD = 'usage_load';
export const LOAD_ACTIONS = [{ action: LOAD, area: 'setup', needsReason: true }];
const LONGEST_REASON = 1000;

/** Why somebody loads it. The command also asks before it opens the database. */
export function readReason(reason = '') {
  const text = reason.trim();
  if (!text) throw new Error('RULE-USE-23 loading needs a reason. It should say who decided');
  const problem = problemOf(text, LONGEST_REASON);
  if (problem) throw new Error(`The reason ${problem}`);
  return text;
}

/** Whether what is stored says the same as a line of the file. */
const isSame = (saved, row) =>
  Object.entries({
    ...{ stage: row.stage, activity_type: row.type, activity_subtype: row.subtype, activity_text: row.text },
    ...{ use_case: row.use_case, source: row.source, requests: row.requests, cost: row.cost, note: row.note },
    ...{ input: row.input, cache_write: row.cache_write, cache_read: row.cache_read, output: row.output },
  }).every(([name, value]) => saved[name] === value);

/** projects: the service of 01_project. entries: of readTokenLog. */
export function loading({ database, now, activity, projects }) {
  /** RULE-USE-25: the project that was named, whatever the file says. It needs no approval, because a log can be older. */
  const projectOf = (code) => {
    const place = projects.findProject(code);
    if (!place) throw new Error(`There is no project ${code}`);
    const [{ title, customer, archived }] = projects.overviewOf([place.id]);
    if (archived) throw new Error(`The project ${code} is archived. Restore it first`);
    return { ...place, code, title, customer };
  };

  /** What loading would add. from: also a transaction. */
  const compared = (from, code, entries) => {
    const project = projectOf(code);
    const saved = new Map(store.loadedEntries(from, project.id).map((row) => [row.mark, row]));
    const all = entries.map((entry) => ({ ...entry, mark: markOf(...entry.key) }));
    const known = all.filter(({ mark }) => saved.has(mark));
    return {
      project,
      added: all.filter(({ mark }) => !saved.has(mark)),
      known: known.length,
      different: known.filter(({ mark, row }) => !isSame(saved.get(mark), row)).map(({ line }) => line),
      whose: [...new Set(entries.map(({ whose }) => JSON.stringify(whose)))].map((one) => JSON.parse(one)),
    };
  };

  return {
    /**
     * Without changing anything: { project: { code, title, customer }, added: [entries], known: how many are there already,
     * different: the lines of those that are there with other content, whose: [{ customer, application }] of the file }.
     */
    previewTokenLog: (code, entries) => compared(database, code, entries),

    /** Adds what is new, all in one change, and gives the same as the preview. Can be repeated (RULE-USE-24). */
    loadTokenLog(code, entries, { reason }) {
      const given = readReason(reason);
      const preview = compared(database, code, entries);
      if (preview.added.length === 0) return preview;
      return database.change((transaction) => {
        const comparison = compared(transaction, code, entries);
        const { project, added } = comparison;
        const at = timeText(now());
        for (const { row, mark } of added) {
          store.addUsage(transaction, {
            ...{ ...row, org: project.org_id, project: project.id, run: null, mark, price: null, at, by: null },
            ...{ prompt_characters: null, answer_characters: null, per_ten: null },
          });
        }
        activity.write(transaction, {
          ...{ action: LOAD, person: null, reason: given, project: { id: project.id, code } },
          text: `loaded ${added.length} ${added.length === 1 ? 'entry' : 'entries'} of the token log`,
        });
        return comparison;
      });
    },
  };
}
