import assert from 'node:assert/strict';
import { test } from 'node:test';
import { housekeepingUses, tables } from '../../02_code/check/tables.mjs';
import { folderWith } from '../folder.mjs';

const run = (fn, t, files) => fn({ root: folderWith(t, files), files: Object.keys(files) });
const sql = (capability, app = 'sia') => `03_coding/${capability}/02_code/${app}/server/database/001_tables.sql`;
const COLUMNS =
  'org_id INTEGER, is_active INTEGER, created_at TEXT, created_by INTEGER, changed_at TEXT, changed_by INTEGER';
const GOOD = `CREATE TABLE project_thing (id INTEGER PRIMARY KEY, name TEXT, ${COLUMNS}) STRICT;`;

test('good tables give no problem, also when both applications have a table of the same name', (t) => {
  const activity = 'CREATE TABLE activity (id INTEGER PRIMARY KEY, created_at TEXT, created_by INTEGER) STRICT;';
  const found = run(tables, t, {
    [sql('01_project')]: GOOD,
    [sql('03_activity-log', 'sia')]: activity,
    [sql('03_activity-log', 'ram')]: activity,
  });
  assert.deepEqual(found, []);
});

const refused = [
  [
    'S04-1: a table that is not strict',
    `CREATE TABLE project_a (id INTEGER PRIMARY KEY, ${COLUMNS});`,
    /S04-1.*project_a.*STRICT/,
  ],
  [
    'S04-1: a table without a whole number as key',
    `CREATE TABLE project_a (id TEXT PRIMARY KEY, ${COLUMNS}) STRICT;`,
    /S04-1.*project_a/,
  ],
  [
    'S04-8: a decimal column',
    `CREATE TABLE project_a (id INTEGER PRIMARY KEY, cost REAL, ${COLUMNS}) STRICT;`,
    /S04-8.*cost/,
  ],
  [
    'S04-1: a reference that the database keeps',
    `${GOOD} CREATE TABLE project_a (id INTEGER PRIMARY KEY, thing INTEGER REFERENCES project_thing (id), ${COLUMNS}) STRICT;`,
    /S04-1.*project_a.*foreign key/,
  ],
  [
    'S04-1: a trigger',
    `${GOOD} CREATE TRIGGER project_keep BEFORE DELETE ON project_thing BEGIN SELECT RAISE(ABORT, 'no'); END;`,
    /S04-1.*project_thing.*project_keep/,
  ],
  [
    'S04-4: a business table without one of the common columns',
    GOOD.replace('org_id INTEGER, ', ''),
    /S04-4.*project_thing.*org_id/,
  ],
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

test('S04-1: what an earlier script made and a later one removed is no problem', (t) => {
  const old = `CREATE TABLE project_old (id INTEGER PRIMARY KEY, thing INTEGER REFERENCES project_old (id)) STRICT;
    CREATE TRIGGER project_keep BEFORE DELETE ON project_old BEGIN SELECT RAISE(ABORT, 'no'); END;`;
  const at = (name) => `03_coding/01_project/02_code/sia/server/database/${name}`;
  assert.equal(run(tables, t, { [at('001_a.sql')]: old }).filter((one) => /S04-1/.test(one)).length, 2);
  assert.deepEqual(
    run(tables, t, { [at('001_a.sql')]: old, [at('002_b.sql')]: `DROP TABLE project_old; ${GOOD}` }),
    [],
  );
});

test('S04-4: technical tables of the foundation need no common columns, and an entry needs only two', (t) => {
  const job = 'CREATE TABLE job (id INTEGER PRIMARY KEY) STRICT;';
  const at = '03_coding/00_foundation/02_code/packages/database/001_tables.sql';
  assert.deepEqual(run(tables, t, { [at]: job }), []);
  const found = run(tables, t, { [sql('03_activity-log')]: 'CREATE TABLE activity (id INTEGER PRIMARY KEY) STRICT;' });
  assert.match(found.join(), /S04-4.*activity.*created_at, created_by/);
});

test('AD-2: SQL that names a table of another module is reported', (t) => {
  const other = '03_coding/02_run/02_code/sia/server/store.mjs';
  const own = '03_coding/01_project/02_code/sia/server/store.mjs';
  for (const line of [
    "database.all('SELECT name FROM project_thing');",
    "t.run('UPDATE project_thing SET name = ?', [x]);",
    't.run(`INSERT INTO "project_thing" (name) VALUES (?)`, [x]);',
    "database.all('SELECT 1 FROM run r\\n JOIN project_thing p');",
    "database.all('SELECT 1 FROM run r, project_thing p');",
    "database.all('SELECT name FROM main.project_thing');",
    "database.all('SELECT name FROM [project_thing]');",
    "database.all('select name from project_thing');",
    "t.run('UPDATE OR IGNORE project_thing SET name = ?', [x]);",
    "sql += ' LEFT JOIN project_thing p ON p.id = r.id';",
  ]) {
    assert.match(run(tables, t, { [sql('01_project')]: GOOD, [other]: line }).join(), /AD-2.*project_thing/, line);
    assert.deepEqual(run(tables, t, { [sql('01_project')]: GOOD, [own]: line }), [], line);
  }
  for (const line of [
    '// takes the number FROM project_thing',
    '/** the number\n * FROM project_thing */',
    "throw new Error('cannot read from project_thing');",
    "database.all('WITH project_thing AS (SELECT 1 AS a) SELECT a FROM project_thing');",
  ]) {
    assert.deepEqual(run(tables, t, { [sql('01_project')]: GOOD, [other]: line }), [], line);
  }
  const ram = other.replace('/sia/', '/ram/'); // RAM has no such table
  assert.deepEqual(run(tables, t, { [sql('01_project')]: GOOD, [ram]: "x('SELECT name FROM project_thing');" }), []);
});

test('RULE-ACT-03: SQL that changes, replaces or removes entries of the activity log is reported', (t) => {
  const file = '03_coding/03_activity-log/02_code/sia/server/store.mjs';
  for (const line of [
    "t.run('UPDATE activity SET text = ?', [x]);",
    "t.run('delete from activity');",
    "t.run('REPLACE INTO activity (id) VALUES (1)');",
    't.run(`INSERT OR REPLACE\n INTO "activity" (id) VALUES (1)`);',
    "t.run('REPLACE INTO main.activity (id) VALUES (1)');",
    "t.run('INSERT OR IGNORE INTO [activity] (id) VALUES (1)');",
    "t.run('UPDATE activity AS a SET text = ?', [x]);",
    "t.run('UPDATE OR IGNORE activity SET text = ?', [x]);",
    "t.run('DELETE FROM main.activity');",
    "t.run('INSERT INTO activity (id) VALUES (1) ON CONFLICT DO UPDATE SET text = 1');",
  ]) {
    assert.match(run(tables, t, { [file]: line }).join(), /RULE-ACT-03/, line);
  }
  for (const line of [
    "t.run('INSERT INTO activity (text) VALUES (?)', [x]);",
    "t.run('DELETE FROM activity_publish');",
  ]) {
    assert.deepEqual(run(tables, t, { [file]: line }), [], line);
  }
});

test('RULE-ACT-03: a script that changes, replaces or removes entries is reported, with its line', (t) => {
  const log = `CREATE TABLE activity (id INTEGER PRIMARY KEY, text TEXT, created_at TEXT, created_by INTEGER) STRICT;`;
  for (const line of [
    "UPDATE activity SET text = 'x';",
    'DELETE FROM activity;',
    'REPLACE INTO activity (id) VALUES (1);',
  ]) {
    const found = run(tables, t, { [sql('03_activity-log')]: log, [sql('05_later')]: `${GOOD}\n${line}` });
    assert.match(found.join(), /RULE-ACT-03 .*05_later.*001_tables\.sql:2 /, line);
  }
  const fine = "-- nobody may DELETE FROM activity\nINSERT INTO activity (text) SELECT 'x';";
  assert.deepEqual(run(tables, t, { [sql('03_activity-log')]: `${log}\n${fine}` }), []);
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

test('scripts are installed as at the start of a server: by number, and once', (t) => {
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
});

test('AD-2: a script that touches the table or an index of another module is reported', (t) => {
  const guarded = `${GOOD} CREATE INDEX project_name ON project_thing (name);`;
  for (const other of [
    'DROP INDEX project_name;',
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
