import assert from 'node:assert/strict';
import { test } from 'node:test';
import { housekeepingUses, tables } from '../../02_code/check/tables.mjs';
import { folderWith } from '../folder.mjs';

const run = (fn, t, files) => fn({ root: folderWith(t, files), files: Object.keys(files) });
const sql = (capability, app = 'sia') => `03_coding/${capability}/02_code/${app}/server/database/001_tables.sql`;
const GOOD = 'CREATE TABLE project_thing (id INTEGER PRIMARY KEY, name TEXT) STRICT;';

test('good tables give no problem, also when both applications have a table of the same name', (t) => {
  const activity = 'CREATE TABLE activity_entry (id INTEGER PRIMARY KEY) STRICT;';
  const found = run(tables, t, {
    [sql('01_project')]: GOOD,
    [sql('03_activity-log', 'sia')]: activity,
    [sql('03_activity-log', 'ram')]: activity,
  });
  assert.deepEqual(found, []);
});

const refused = [
  ['S04-1: a table that is not strict', 'CREATE TABLE project_a (id INTEGER PRIMARY KEY);', /S04-1.*project_a.*STRICT/],
  [
    'S04-1: a table without a whole number as key',
    'CREATE TABLE project_a (id TEXT PRIMARY KEY) STRICT;',
    /S04-1.*project_a/,
  ],
  ['S04-8: a decimal column', 'CREATE TABLE project_a (id INTEGER PRIMARY KEY, cost REAL) STRICT;', /S04-8.*cost/],
  ['a script that ends its transaction', `${GOOD} END;`, /001_tables\.sql.*transaction/],
  ['a script that fails', 'CREATE TABEL x;', /001_tables\.sql/],
];
for (const [name, text, expected] of refused) {
  test(`${name} is reported`, (t) => {
    const found = run(tables, t, { [sql('01_project')]: text });
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], expected);
  });
}

test('S04-1, AD-2: a module has its own table names, and refers only to its own tables', (t) => {
  const found = run(tables, t, {
    [sql('01_project')]: GOOD,
    [sql('02_run')]:
      'CREATE TABLE run_run (id INTEGER PRIMARY KEY, thing INTEGER REFERENCES project_thing (id)) STRICT;' +
      'CREATE TABLE project_other (id INTEGER PRIMARY KEY) STRICT;',
  });
  assert.equal(found.length, 2, found.join('\n'));
  assert.match(found.join('\n'), /S04-1.*run_run.*project_thing/);
  assert.match(found.join('\n'), /AD-2.*project_/);
});

test('S04-5: SQL that is put together from text is reported', (t) => {
  const file = '03_coding/01_project/02_code/sia/server/store.mjs';
  for (const line of [
    't.run(`DELETE FROM a WHERE id = ${id}`);',
    "database.all('SELECT * FROM ' + name);",
    't.get(\n  `SELECT ${x}`,\n);',
    'const sql = `SELECT * FROM a WHERE id = ${id}`;',
    'const sql = `select * from a where id = ${id}`;',
    "const sql = 'SELECT a ' + x;",
  ]) {
    assert.match(run(tables, t, { [file]: line }).join(), /S04-5/, line);
  }
  for (const line of ['new Error(`Select ${name} first`)', "new Error('Delete the run ' + n)", 'log(`Update ${x}`)']) {
    assert.deepEqual(run(tables, t, { [file]: line }), [], line);
  }
  assert.deepEqual(run(tables, t, { [file]: "t.run('DELETE FROM a WHERE id = ?', [id]);\nmap.get(`a${b}`);" }), []);
});

test('ADR-001: only the database module uses node:sqlite', (t) => {
  const line = "import { Database } from 'node:sqlite';";
  assert.match(run(tables, t, { '03_coding/01_project/02_code/sia/server/store.mjs': line }).join(), /ADR-001/);
  assert.deepEqual(run(tables, t, { '03_coding/00_foundation/02_code/packages/database.mjs': line }), []);
});

test('every use of housekeeping is listed', (t) => {
  const found = run(housekeepingUses, t, {
    '03_coding/04_user-access/02_code/packages/store.mjs': 'a();\ndatabase.housekeeping((t) => t);',
    '03_coding/04_user-access/01_tests/store.test.mjs': 'database.housekeeping((t) => t);',
  });
  assert.deepEqual(found, ['03_coding/04_user-access/02_code/packages/store.mjs:2']);
});

test('a view is not a table', (t) => {
  assert.deepEqual(
    run(tables, t, { [sql('01_project')]: `${GOOD} CREATE VIEW project_names AS SELECT name FROM project_thing;` }),
    [],
  );
});

test('scripts are installed as at the start of a server: by number, once, and with references off', (t) => {
  const at = (part, name) => `03_coding/01_project/02_code/${part}/database/${name}`;
  const later = 'ALTER TABLE project_thing ADD COLUMN colour TEXT;';
  assert.deepEqual(
    run(tables, t, {
      [at('sia', '001_a.sql')]: GOOD,
      [at('ram', '001_a.sql')]: GOOD,
      [at('packages', '002_b.sql')]: later,
    }),
    [],
  );
  const twice = run(tables, t, { [at('sia', '001_a.sql')]: GOOD, [at('packages', '001_b.sql')]: 'SELECT 1;' });
  assert.match(twice.join('\n'), /same number/);
  const rebuild = `${GOOD}
    CREATE TABLE project_part (id INTEGER PRIMARY KEY, thing INTEGER REFERENCES project_thing (id)) STRICT;
    INSERT INTO project_thing VALUES (1, 'one'); INSERT INTO project_part VALUES (1, 1);
    CREATE TABLE project_new (id INTEGER PRIMARY KEY, name TEXT) STRICT;
    INSERT INTO project_new SELECT * FROM project_thing;
    DROP TABLE project_thing; ALTER TABLE project_new RENAME TO project_thing;`;
  assert.deepEqual(run(tables, t, { [sql('01_project')]: rebuild }), []);
  const lost = rebuild.replace('INSERT INTO project_new SELECT * FROM project_thing;', '');
  assert.match(run(tables, t, { [sql('01_project')]: lost }).join(), /project_part.*project_thing/);
});

test('AD-2: a script that touches the table or a trigger of another module is reported', (t) => {
  const guarded = `${GOOD} CREATE TRIGGER project_keep BEFORE DELETE ON project_thing BEGIN SELECT RAISE(ABORT, 'no'); END;`;
  for (const other of [
    'DROP TRIGGER project_keep;',
    'ALTER TABLE project_thing ADD COLUMN x TEXT;',
    'CREATE INDEX run_x ON project_thing (name);',
    'DROP TABLE project_thing;',
  ]) {
    const found = run(tables, t, { [sql('01_project')]: guarded, [sql('02_run')]: other });
    assert.match(found.join('\n'), /AD-2 02_run.*project_thing.*01_project/, other);
  }
});

test('housekeeping is listed also when it is passed on', (t) => {
  const file = '03_coding/04_user-access/02_code/packages/store.mjs';
  for (const line of ['retry(database.housekeeping, work);', 'const { housekeeping: quiet } = database;']) {
    assert.deepEqual(run(housekeepingUses, t, { [file]: line }), [`${file}:1`], line);
  }
});

test('S04-5: a part that is added to SQL with a value in it is reported', (t) => {
  const file = '03_coding/01_project/02_code/sia/server/store.mjs';
  for (const line of [
    "sql += ` AND name = '${x}'`;",
    'const where = `WHERE a = ${x}`;',
    "sql += ' ORDER BY ' + column;",
  ]) {
    assert.match(run(tables, t, { [file]: line }).join(), /S04-5/, line);
  }
  assert.deepEqual(run(tables, t, { [file]: "sql += ' AND name = ?';" }), []);
});
