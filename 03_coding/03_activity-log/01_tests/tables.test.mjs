// The tables themselves: only entities (ADR-010), and nothing is lost when an earlier database gets them.
import assert from 'node:assert/strict';
import { Database } from 'node:sqlite';
import { test } from 'node:test';
import { openDatabase } from '../../00_foundation/02_code/packages/database.mjs';
import { databaseOf } from './place.mjs';

const ENTRY = {
  created_at: '2026-12-27T10:30:15Z',
  created_by: 1,
  user_name: 'Rajesh V',
  role: 'Project admin',
  action: 'test',
  text: 'did it',
  project_id: 7,
  project_code: 'SIARAM',
  search: 'did it',
};
const GOOD = { sia: { ...ENTRY, area: 'runs' }, ram: { ...ENTRY, type: 'gate' } };
const insertInto = (table, row) => [
  `INSERT INTO ${table} (${Object.keys(row).join()}) VALUES (${Object.keys(row).map(() => '?')})`,
  Object.values(row),
];

for (const app of ['sia', 'ram']) {
  test(`BR-ACT-05, RULE-ACT-03, RULE-ACT-11: in ${app}, nothing changes or deletes an entry`, async (t) => {
    const { database, entries } = await databaseOf(t, app);
    const doing = (sql, values) => () => database.housekeeping((transaction) => transaction.run(sql, values));
    doing(...insertInto('activity', GOOD[app]))();
    const before = entries();
    for (const sql of ["UPDATE activity SET text = 'other'", 'DELETE FROM activity', 'DROP TABLE activity']) {
      assert.throws(doing(sql), /not allowed/, sql);
    }
    const [insert, values] = insertInto('activity', { id: 1, ...GOOD[app], text: 'other' });
    for (const sql of [insert.replace('INSERT', 'REPLACE'), insert.replace('INSERT', 'INSERT OR REPLACE')]) {
      assert.throws(doing(sql, values), /not allowed/, sql);
    }
    assert.throws(doing(...insertInto('activity', { id: 1, ...GOOD[app] })), /UNIQUE/);
    assert.deepEqual(entries(), before);
  });

  test(`RULE-ACT-19: a type that does not exist is refused by the database of ${app}`, async (t) => {
    const { database, entries } = await databaseOf(t, app);
    const wrong = app === 'sia' ? { ram_type: 'gate' } : { type: 'review' };
    const insert = insertInto('activity', { ...GOOD[app], ...wrong });
    assert.throws(() => database.housekeeping((transaction) => transaction.run(...insert)), /CHECK constraint/);
    assert.deepEqual(entries(), []);
  });
}

// Every column with a value of its own, so a column that gets lost or changes its place is noticed.
const COMPLETE = {
  sia: {
    ...{ ...GOOD.sia, reason: 'why', run_number: 12, item_kind: 'document', item_code: 'UJ-02', about_person_id: null },
    ...{ changed: '[["Status","In review","Validated"]]', ram_type: 'review', ram_text: 'Journey UJ-02 was validated' },
    ...{ ram_item_kind: 'stage', ram_item_code: 'ST-3', search: 'all of it' },
  },
  ram: {
    ...{ ...GOOD.ram, reason: 'why', item_kind: 'stage', item_code: 'ST-3', about_person_id: null },
    ...{ changed: '[["Decision","Open","Taken"]]', search: 'all of it' },
  },
};
// Whose access changed is possible only in an entry of its own.
const ABOUT = {
  sia: { ...GOOD.sia, area: 'people', about_person_id: 5 },
  ram: { ...GOOD.ram, type: null, about_person_id: 5 },
};

/** Before 28 December 2026: the scripts of that time, and rows in all tables that were in use. */
const earlier =
  (app, more = () => {}) =>
  async (options) => {
    const then = ({ module, number }) => number <= (module === '00_foundation' ? 2 : 1);
    (await openDatabase({ ...options, scripts: options.scripts.filter(then) })).close();
    const raw = new Database(options.file);
    try {
      raw.exec('ALTER TABLE installed_script RENAME TO foundation_script');
      const add = (table, row) => {
        const [sql, values] = insertInto(table, row);
        raw.prepare(sql).run(...values);
      };
      const { created_at: at, created_by: person_id, user_name: person_name, ...row } = COMPLETE[app];
      const { created_at, created_by, user_name, ...about } = ABOUT[app];
      add('activity_entry', { id: 3, at, person_id, person_name, ...row });
      add('activity_entry', { id: 8, at, person_name: app.toUpperCase(), ...row, role: null, reason: 'by itself' });
      add('activity_entry', { id: 9, at: created_at, person_id: created_by, person_name: user_name, ...about });
      const known = { person_id: 1, request_key: 'key-of-this-form-1', route: 'startRun', created_at: at };
      add('foundation_request', { ...known, content_hash: 'a'.repeat(64), status: 201, answer: '{"data":1}' });
      const job = { kind: 'backup', attempts: 1, most_attempts: 5, repeatable: 1, created_at: at };
      add('foundation_job', { id: 4, ...job, status: 'done', started_at: at, ended_at: at });
      add('foundation_job', { id: 5, ...job, status: 'waiting', next_attempt_at: at, last_error: 'disk full' });
      more(add);
    } finally {
      raw.close();
    }
  };

for (const app of ['sia', 'ram']) {
  test(`S04-6, S04-7: an earlier database of ${app} gets the new tables and keeps every row`, async (t) => {
    const { database, entries } = await databaseOf(t, app, earlier(app));
    const renamed = ({ about_person_id: about_user_id, ...row }) => ({ ...row, about_user_id });
    const complete = renamed(COMPLETE[app]);
    const itself = { created_by: null, user_name: app.toUpperCase(), role: null, reason: 'by itself' };
    const empty = Object.fromEntries(Object.keys(complete).map((name) => [name, null]));
    assert.deepEqual(entries(), [
      { id: 3, ...complete },
      { id: 8, ...complete, ...itself },
      { id: 9, ...empty, reason: '', changed: '[]', ...renamed(ABOUT[app]) },
    ]);
    const { id, ...key } = database.get('SELECT * FROM request_key');
    assert.deepEqual(key, {
      ...{ user_id: 1, request_key: 'key-of-this-form-1', route: 'startRun', content_hash: 'a'.repeat(64) },
      ...{ status: 201, answer: '{"data":1}', created_at: ENTRY.created_at },
    });
    const jobs = database.all('SELECT * FROM job ORDER BY id').map((row) => Object.values(row));
    const at = ENTRY.created_at;
    assert.deepEqual(jobs, [
      [4, 'backup', '{}', 'done', 1, 5, 1, null, null, at, at, at],
      [5, 'backup', '{}', 'waiting', 1, 5, 1, at, 'disk full', at, null, null],
    ]);
    const all = database.all('SELECT type, name, sql FROM sqlite_schema');
    assert.deepEqual(
      all.filter(
        ({ type, name, sql }) =>
          type === 'trigger' || /^(foundation_|activity_entry)|_new$/.test(name) || /REFERENCES/.test(sql),
      ),
      [],
    );
  });
}

test('S04-7: rows that nothing could have written stop the update, and nothing is lost', async (t) => {
  const commit = { project_id: 7, hash: 'a'.repeat(40), at: ENTRY.created_at, person_name: 'A', text: 'x' };
  let file;
  const prepare = async (options) => {
    file = options.file;
    await earlier('sia', (add) => add('activity_commit', commit))(options);
  };
  await assert.rejects(databaseOf(t, 'sia', prepare), /002_entities\.sql failed.*org_id/);
  const raw = new Database(file);
  t.after(() => raw.isOpen && raw.close());
  assert.equal(raw.prepare('SELECT count(*) AS n FROM activity_commit').get().n, 1);
  assert.equal(raw.prepare('SELECT count(*) AS n FROM activity_entry').get().n, 3);
  raw.close();
});

test('S04-3: what identifies a row is there once', async (t) => {
  const at = ENTRY.created_at;
  const common = { org_id: 1, project_id: 7, created_at: at, changed_at: at };
  const known = { user_id: 1, request_key: 'key-of-this-form-1', route: 'startRun', created_at: at };
  const published = { ...common, position: 1, happened_at: at, type: 'commit', text: 'x', reason: '', search: 'x' };
  for (const [app, table, row, other] of [
    ['sia', 'request_key', { ...known, content_hash: 'a', status: 201, answer: '' }, { user_id: 2 }],
    ['sia', 'activity_publish', { ...common, sequence: 1, run_number: 3, last_activity_id: 1 }, { sequence: 2 }],
    [
      'sia',
      'repository_commit',
      { ...common, hash: 'a', committed_at: at, author_name: 'A', text: 'x' },
      { hash: 'b' },
    ],
    ['ram', 'published_activity', published, { position: 2 }],
  ]) {
    const { database } = await databaseOf(t, app);
    const add = (values) => database.housekeeping((transaction) => transaction.run(...insertInto(table, values)));
    add(row);
    assert.throws(() => add(row), /UNIQUE/, table);
    add({ ...row, ...other });
  }
});
