import { join, resolve } from 'node:path';
import { folderWith } from '../../00_foundation/01_tests/folder.mjs';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';

const CODING = resolve(import.meta.dirname, '../..');
// Something that a module changes, so a test can see whether it stays together with the entry.
const THING = {
  module: '99_test',
  number: 1,
  name: '001_test.sql',
  sql: 'CREATE TABLE test_thing (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;',
};

/**
 * The database of one application with its real scripts, in a folder of its own.
 * prepare: what happens to the file before.
 */
export async function databaseOf(t, app, prepare = async () => {}) {
  let database;
  t.after(() => database?.close()); // before the folder is removed: Windows keeps an open file
  const root = folderWith(t, { 'backup/.keep': '' });
  const log = { info() {}, warn() {}, error() {} };
  const options = {
    app,
    file: join(root, `${app}.db`),
    backupFolder: join(root, 'backup'),
    scripts: [...findScripts({ root: CODING, app }), THING],
    now: () => new Date('2026-12-27T10:00:00Z'),
    log,
  };
  await prepare(options);
  database = await openDatabase(options);
  const entries = () => database.all('SELECT * FROM activity ORDER BY id').map((row) => ({ ...row }));
  const things = () => database.all('SELECT name FROM test_thing ORDER BY id').map((row) => row.name);
  const addThing = (transaction, name) => transaction.run('INSERT INTO test_thing (name) VALUES (?)', [name]);
  return { database, entries, things, addThing };
}
