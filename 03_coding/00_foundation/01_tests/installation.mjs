import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { findScripts, openDatabase } from '../02_code/packages/database.mjs';
import { folderWith } from './folder.mjs';

const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });

/** A database of SIA with its real tables, in a folder of its own, with a clock and a log that the test controls. */
export function installation(t, start = '2026-12-27T10:00:00Z') {
  const opened = [];
  // Before the folder is removed: these run in the order in which they are given.
  t.after(() => {
    for (const database of opened) database.close();
  });
  const root = folderWith(t, { 'backup/.keep': '' });
  const at = { root, backupFolder: join(root, 'backup'), lines: [], time: new Date(start) };
  const note = (level) => (_module, event, details) => at.lines.push({ level, event, ...details });
  at.log = { info: note('info'), warn: note('warn'), error: note('error') };
  at.now = () => new Date(at.time);
  at.later = (minutes) => {
    at.time = new Date(at.time.getTime() + minutes * 60_000);
  };
  at.events = (event) => at.lines.filter((line) => line.event === event);
  /** more: scripts of an update. */
  at.open = async ({ more = [], ...changes } = {}) => {
    const { backupFolder, now, log } = at;
    const file = join(root, 'sia.db');
    const database = await openDatabase({
      app: 'sia',
      file,
      backupFolder,
      scripts: [...scripts, ...more],
      now,
      log,
      ...changes,
    });
    opened.push(database);
    return database;
  };
  at.backups = () => readdirSync(at.backupFolder).filter((name) => name !== '.keep');
  return at;
}

/** Makes the file so large that a copy takes many steps, and that SQLite does not keep all of it in memory. */
export const fill = (database) =>
  database.housekeeping((transaction) =>
    transaction.run(
      `INSERT INTO foundation_job (kind, input, status, most_attempts, repeatable, created_at, ended_at)
       WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 4000)
       SELECT 'filling', json_quote(hex(randomblob(1000))), 'done', 1, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:00:00Z' FROM n`,
    ),
  );

/** Waits until something is true. The runner ends a test that waits too long. */
export async function until(condition) {
  while (!condition()) await new Promise((done) => setImmediate(done));
}

/** Gives everything that is ready to run the time to do so, before a test says that nothing happened. */
export async function quiet() {
  for (let turn = 0; turn < 20; turn++) await new Promise((done) => setImmediate(done));
}
