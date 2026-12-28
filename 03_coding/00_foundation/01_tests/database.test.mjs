import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { findScripts, openDatabase } from '../02_code/packages/database.mjs';
import { folderWith } from './folder.mjs';

const NOW = () => new Date('2026-12-27T10:00:00Z');
const script = (number, sql, module = '01_project') => ({ module, number, name: `${number}_test.sql`, sql });
const THINGS = script(1, 'CREATE TABLE project_thing (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE) STRICT;');
const COLOUR = script(2, "ALTER TABLE project_thing ADD COLUMN colour TEXT NOT NULL DEFAULT 'red';");

/** Opens databases in a folder of its own, and closes them before the folder is removed. */
function place(t) {
  const opened = [];
  t.after(() => {
    for (const database of opened) database.close();
  });
  const root = folderWith(t, { 'backup/.keep': '' });
  const events = [];
  const note = (_module, event, details) => events.push({ event, ...details });
  const open = async (scripts, changes = {}) => {
    const file = join(root, 'sia.db');
    const log = { info: note, warn: note, error: note };
    const options = { app: 'sia', file, backupFolder: join(root, 'backup'), scripts, now: NOW, log, ...changes };
    const database = await openDatabase(options);
    opened.push(database);
    return database;
  };
  return { root, events, open, backups: () => readdirSync(join(root, 'backup')).filter((name) => name !== '.keep') };
}
const add = (database, name) =>
  database.housekeeping((transaction) => transaction.run('INSERT INTO project_thing (name) VALUES (?)', [name]));
const names = (database) => database.all('SELECT name FROM project_thing ORDER BY id').map((row) => row.name);

test('AD-4: scripts run once, in the order of their numbers, and a second start changes nothing', async (t) => {
  const { open, events, backups } = place(t);
  const first = await open([COLOUR, THINGS]);
  add(first, 'one');
  first.close();
  const second = await open([THINGS, COLOUR]);
  assert.deepEqual(names(second), ['one']);
  assert.deepEqual({ ...second.get('SELECT count(*) AS scripts FROM installed_script') }, { scripts: 2 });
  assert.equal(events.filter((line) => line.event === 'script_installed').length, 2);
  assert.deepEqual(backups(), []); // a new database has nothing to lose, and the second start changed nothing
});

test('AD-4: a structure change makes a backup first, with everything from before', async (t) => {
  const { root, open, backups } = place(t);
  const before = await open([THINGS]);
  add(before, 'one');
  before.close();
  const after = await open([THINGS, COLOUR]);
  assert.equal(after.get('SELECT colour FROM project_thing').colour, 'red');
  after.close();

  assert.deepEqual(backups(), ['sia-20261227-100000-before-update.db']);
  const copy = await open([THINGS], { file: join(root, 'backup', backups()[0]) });
  assert.deepEqual(names(copy), ['one']);
});

test('AD-4: without a place for the backup nothing is changed', async (t) => {
  const { root, open } = place(t);
  (await open([THINGS])).close();
  await assert.rejects(open([THINGS, COLOUR], { backupFolder: join(root, 'gone') }), /backup.*gone/i);
  const database = await open([THINGS]);
  assert.throws(() => database.get('SELECT colour FROM project_thing'), /colour/);
});

test('a script that fails takes back all scripts of this start, and is named', async (t) => {
  const { open } = place(t);
  const before = await open([THINGS]);
  add(before, 'one');
  before.close();
  const broken = script(
    3,
    'CREATE TABLE project_more (id INTEGER PRIMARY KEY) STRICT; INSERT INTO nowhere VALUES (1);',
  );
  await assert.rejects(open([THINGS, COLOUR, broken]), /01_project 3_test\.sql.*nowhere/);
  const database = await open([THINGS]);
  assert.deepEqual(names(database), ['one']);
  assert.throws(() => database.get('SELECT * FROM project_more'), /project_more/);
});

test('Backup: failed starts leave no backups, because nothing was changed. A good one keeps its backup', async (t) => {
  const { open, backups, events } = place(t);
  const before = await open([THINGS]);
  add(before, 'one');
  before.close();
  const broken = script(3, 'INSERT INTO nowhere VALUES (1);');
  for (let start = 0; start < 3; start++) await assert.rejects(open([THINGS, COLOUR, broken]), /nowhere/);
  assert.deepEqual(backups(), []);
  assert.equal(events.filter((line) => line.event === 'backup_removed').length, 3);
  (await open([THINGS, COLOUR])).close();
  assert.equal(backups().length, 1);
});

test('S04-6: an installed script that was edited stops the start. Other line ends are not an edit', async (t) => {
  const { open } = place(t);
  const lines = script(1, 'CREATE TABLE project_thing (\n  id INTEGER PRIMARY KEY\n) STRICT;');
  (await open([lines])).close();
  (await open([{ ...lines, sql: lines.sql.replaceAll('\n', '\r\n') }])).close();
  await assert.rejects(open([{ ...lines, sql: `${lines.sql} -- edited` }]), /S04-6.*1_test\.sql.*edited/);
});

test('scripts that do not fit the database stop the start', async (t) => {
  const { open } = place(t);
  (await open([THINGS, script(3, 'SELECT 1;')])).close();
  await assert.rejects(open([THINGS]), /newer build.*01_project 3/);
  await assert.rejects(open([THINGS, COLOUR, script(3, 'SELECT 1;')]), /2_test\.sql.*after/);
  await assert.rejects(open([THINGS, THINGS]), /twice/);
});

test('a script may not end the transaction it runs in', async (t) => {
  for (const sql of [
    'COMMIT;',
    'SELECT 1; rollback;',
    'PRAGMA foreign_keys = OFF;',
    'VACUUM;',
    'BEGIN;',
    'END;',
    '/* note */ COMMIT;',
    "ATTACH 'x' AS x;",
  ]) {
    await assert.rejects(place(t).open([script(1, sql)]), /1_test\.sql.*transaction/, sql);
  }
});

test('AD-8, BR-ACT-02: a change without an entry is taken back', async (t) => {
  const database = await place(t).open([THINGS]);
  const insert = (transaction) => transaction.run("INSERT INTO project_thing (name) VALUES ('one')");
  assert.throws(() => database.change(insert), /AD-8.*entry/);
  assert.deepEqual(names(database), []);

  const result = database.change((transaction) => {
    insert(transaction);
    transaction.entryWritten();
    return 'done';
  });
  assert.equal(result, 'done');
  assert.deepEqual(names(database), ['one']);
});

test('AD-4: an error takes back everything of the change, also in housekeeping', async (t) => {
  const database = await place(t).open([THINGS]);
  for (const kind of ['change', 'housekeeping']) {
    const failing = (transaction) => {
      transaction.run("INSERT INTO project_thing (name) VALUES ('one')");
      transaction.entryWritten();
      throw new Error('rule not met');
    };
    assert.throws(() => database[kind](failing), /rule not met/);
    assert.deepEqual(names(database), []);
  }
  add(database, 'two'); // the next one works
  assert.deepEqual(names(database), ['two']);
});

test('a change that waits for something, or is inside another one, is refused and taken back', async (t) => {
  const database = await place(t).open([THINGS]);
  let kept;
  const waiting = async (transaction) => {
    kept = transaction;
    transaction.run("INSERT INTO project_thing (name) VALUES ('one')");
    transaction.entryWritten();
  };
  assert.throws(() => database.change(waiting), /wait/);
  assert.throws(() => kept.run("INSERT INTO project_thing (name) VALUES ('late')"), /ended/);
  assert.throws(() => database.housekeeping(() => add(database, 'inner')), /inside another/);
  assert.deepEqual(names(database), []);
});

test('RULE-ACT-03, RULE-ACT-11: inside a change, rows of the activity log can be added and nothing else', async (t) => {
  const log = script(
    1,
    'CREATE TABLE activity (id INTEGER PRIMARY KEY, text TEXT NOT NULL) STRICT;',
    '03_activity-log',
  );
  const database = await place(t).open([THINGS, log]);
  const doing = (sql) => () => database.housekeeping((transaction) => transaction.run(sql));
  doing("INSERT INTO activity (text) VALUES ('one')")();
  for (const sql of [
    "UPDATE activity SET text = 'other'",
    "update or ignore main.activity set text = 'other'",
    'DELETE FROM activity',
    'DELETE FROM activity WHERE id = 1',
    "INSERT INTO activity (id, text) VALUES (1, 'other') ON CONFLICT DO UPDATE SET text = 'other'",
    'WITH a AS (SELECT 1) DELETE FROM activity',
    'DROP TABLE activity',
    // SQLite reports only the INSERT of these, not the row that goes
    "REPLACE INTO activity (id, text) VALUES (1, 'other')",
    "insert or replace into main.[activity] (id, text) VALUES (1, 'other')",
    'WITH a AS (SELECT 1) REPLACE/* */INTO "activity" (id, text) SELECT 1, \'other\'',
  ]) {
    assert.throws(doing(sql), /not allowed/, sql);
  }
  assert.deepEqual(
    database.all('SELECT text FROM activity').map((row) => row.text),
    ['one'],
  );
  assert.equal(database.get("SELECT replace(text, 'one', 'two') AS text FROM activity").text, 'two');
  doing("INSERT INTO activity (text) SELECT replace(text, 'one', 'two') FROM activity")(); // the function changes no row
  doing("REPLACE INTO project_thing (id, name) VALUES (1, 'x')")(); // other tables can
  doing('DELETE FROM project_thing')();
});

test('S04-6: a database that still has the earlier name of the table of scripts is taken over', async (t) => {
  const { root, open, backups } = place(t);
  const before = await open([THINGS]);
  add(before, 'one');
  before.close();
  const raw = new Database(join(root, 'sia.db'));
  raw.exec('ALTER TABLE installed_script RENAME TO foundation_script');
  raw.close();
  await assert.rejects(open([THINGS, script(2, 'CREATE TABEL x;')]), /2_test\.sql/); // taken back completely
  assert.deepEqual(backups(), []);
  const after = await open([THINGS, COLOUR]);
  assert.deepEqual(names(after), ['one']);
  assert.equal(after.all('SELECT number FROM installed_script').length, 2);
  assert.throws(() => after.get('SELECT * FROM foundation_script'), /no such table/);
});

test('AD-4: a second process, or a second start, cannot open the same database', async (t) => {
  const { open } = place(t);
  await open([THINGS]);
  await assert.rejects(open([THINGS]), /in use by another/);
});

test('S08-5: what is not a database of this application is refused, and stays as it is', async (t) => {
  const { root, open } = place(t);
  writeFileSync(join(root, 'text.db'), 'this is only some text and no database at all');
  await assert.rejects(open([THINGS], { file: join(root, 'text.db') }), /text\.db.*not a database/);
  const other = new Database(join(root, 'other.db'));
  other.exec('CREATE TABLE theirs (id INTEGER)');
  other.close();
  const before = readFileSync(join(root, 'other.db'));
  await assert.rejects(open([THINGS], { file: join(root, 'other.db') }), /not made by sdlcpipe/);
  assert.ok(before.equals(readFileSync(join(root, 'other.db'))));
  await assert.rejects(open([THINGS], { file: join(root, 'no-folder', 'sia.db') }), /no-folder/);
  assert.equal(existsSync(join(root, 'no-folder')), false);
  mkdirSync(join(root, 'folder.db'));
  await assert.rejects(open([THINGS], { file: join(root, 'folder.db') }), /folder\.db/);

  (await open([], { app: 'ram', file: join(root, 'ram.db') })).close();
  await assert.rejects(open([], { file: join(root, 'ram.db') }), /belongs to ram/);
});

test('no lost work: what was confirmed is there after the process was killed', async (t) => {
  const { root, open } = place(t);
  const code = `
    import { openDatabase } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, '../02_code/packages/database.mjs')))};
    const log = { info() {}, warn() {}, error() {} };
    const database = await openDatabase(${JSON.stringify({ app: 'sia', file: join(root, 'sia.db'), backupFolder: join(root, 'backup'), scripts: [THINGS] }).slice(0, -1)}, now: () => new Date(), log });
    for (let i = 0; i < 50; i++) database.housekeeping((t) => t.run('INSERT INTO project_thing (name) VALUES (?)', ['n' + i]));
    process.stdout.write('confirmed');
    setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
  const ended = new Promise((done) => child.on('close', done));
  await Promise.race([new Promise((said) => child.stdout.once('data', said)), ended]);
  child.kill('SIGKILL');
  await ended;
  assert.equal(names(await open([THINGS])).length, 50);
});

test('scripts are found in every capability, for this application and shared', (t) => {
  const root = folderWith(t, {
    '01_project/02_code/sia/server/database/001_tables.sql': 'one',
    '03_activity-log/02_code/ram/server/database/001_tables.sql': 'ram',
    '04_user-access/02_code/packages/database/001_tables.sql': 'shared',
    '04_user-access/02_code/sia/server/database/002_onboarding.sql': 'two',
    '04_user-access/01_tests/database/009_no.sql': '',
    'node_modules/x/database/001_no.sql': '',
  });
  const found = findScripts({ root, app: 'sia' }).map(({ module, number, name, sql }) => [module, number, name, sql]);
  assert.deepEqual(found, [
    ['01_project', 1, '001_tables.sql', 'one'],
    ['04_user-access', 1, '001_tables.sql', 'shared'],
    ['04_user-access', 2, '002_onboarding.sql', 'two'],
  ]);
  const wrong = folderWith(t, { '01_project/02_code/sia/server/database/tables.sql': '' });
  assert.throws(() => findScripts({ root: wrong, app: 'sia' }), /tables\.sql.*number/);
});

test('S04-7: a script can build a table again, and rows that name one of its rows stay', async (t) => {
  const { open } = place(t);
  // An earlier script may hold a reference. Nothing follows it: rules are in the services (ADR-010).
  const parts = script(
    2,
    `CREATE TABLE project_part (
       id INTEGER PRIMARY KEY,
       thing INTEGER NOT NULL REFERENCES project_thing (id) ON DELETE CASCADE
     ) STRICT;`,
  );
  const before = await open([THINGS, parts]);
  add(before, 'one');
  before.housekeeping((transaction) => transaction.run('INSERT INTO project_part (thing) VALUES (1)'));
  before.close();
  const again = script(
    3,
    `CREATE TABLE project_new (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
     INSERT INTO project_new SELECT id, name FROM project_thing;
     DROP TABLE project_thing;
     ALTER TABLE project_new RENAME TO project_thing;`,
  );
  const database = await open([THINGS, parts, again]);
  assert.equal(database.all('SELECT * FROM project_part').length, 1);
  assert.deepEqual(names(database), ['one']);
});

test('a text in a script may look like a statement', async (t) => {
  const database = await place(t).open([
    THINGS,
    script(2, "INSERT INTO project_thing (name) VALUES ('a; release b');"),
  ]);
  assert.deepEqual(names(database), ['a; release b']);
});

test('AD-8: outside a change only reading is possible, whatever the function is called', async (t) => {
  const database = await place(t).open([THINGS]);
  const insert = "INSERT INTO project_thing (name) VALUES ('one') RETURNING id";
  for (const read of [database.get, database.all]) assert.throws(() => read(insert), /inside a change/);
  assert.throws(() => database.get('PRAGMA user_version = 7'), /inside a change/);
  assert.deepEqual(names(database), []);
  const id = database.housekeeping((transaction) => transaction.get(insert).id);
  assert.equal(id, 1);
});

test('AD-4: when the database itself takes a change back, nothing more is written', async (t) => {
  const database = await place(t).open([THINGS]);
  add(database, 'one');
  const insert = (transaction, name, or = '') =>
    transaction.run(`INSERT ${or} INTO project_thing (name) VALUES (?)`, [name]);
  const goesOn = (transaction) => {
    insert(transaction, 'two');
    assert.throws(() => insert(transaction, 'one', 'OR ROLLBACK'), /UNIQUE/);
    insert(transaction, 'three');
  };
  assert.throws(() => database.housekeeping(goesOn), /taken back/);
  const silent = (transaction) => {
    try {
      insert(transaction, 'one', 'OR ROLLBACK');
    } catch {}
  };
  assert.throws(() => database.housekeeping(silent), /taken back/);
  for (const sql of ['COMMIT', 'ROLLBACK', 'PRAGMA foreign_keys = OFF', 'DROP TABLE project_thing']) {
    assert.throws(() => database.housekeeping((transaction) => transaction.run(sql)), /not allowed/, sql);
  }
  assert.deepEqual(names(database), ['one']);
});

test('a second statement in one text is refused, because SQLite would leave it out without a word', async (t) => {
  const database = await place(t).open([THINGS]);
  const two = "INSERT INTO project_thing (name) VALUES ('one'); INSERT INTO project_thing (name) VALUES ('two')";
  assert.throws(() => database.housekeeping((transaction) => transaction.run(two)), /one statement/);
  assert.throws(() => database.all('SELECT 1; SELECT 2'), /one statement/);
  assert.deepEqual(names(database), []);
  add(database, 'a; b');
  assert.equal(database.all("SELECT name FROM project_thing WHERE name = 'a; b';\n").length, 1);
});
