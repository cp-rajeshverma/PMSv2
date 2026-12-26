// What the database refuses by itself, even if the code has a mistake.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { databaseOf } from './place.mjs';

const ENTRY = {
  at: '2026-12-27T10:30:15Z',
  person_id: 1,
  person_name: 'Rajesh V',
  role: 'Project admin',
  action: 'test',
  text: 'did it',
  project_id: 7,
  project_code: 'SIARAM',
  search: 'did it',
};
const GOOD = { sia: { ...ENTRY, area: 'runs' }, ram: { ...ENTRY, type: 'gate' } };

const insertInto = (transaction, row, or = '') =>
  transaction.run(
    `INSERT ${or} INTO activity_entry (${Object.keys(row).join()}) VALUES (${Object.keys(row).map(() => '?')})`,
    Object.values(row),
  );

for (const app of ['sia', 'ram']) {
  test(`BR-ACT-05, RULE-ACT-03, RULE-ACT-11: in ${app}, nothing changes, deletes or replaces an entry`, async (t) => {
    const { database, entries } = await databaseOf(t, app);
    const doing = (work) => () => database.housekeeping(work);
    doing((transaction) => insertInto(transaction, GOOD[app]))();
    const before = entries();
    const run = (sql) => doing((transaction) => transaction.run(sql));
    assert.throws(run("UPDATE activity_entry SET text = 'other'"), /RULE-ACT-03/);
    assert.throws(run('DELETE FROM activity_entry'), /RULE-ACT-03/);
    const other = { id: 1, ...GOOD[app], text: 'other' };
    for (const or of ['OR REPLACE', 'OR IGNORE'])
      assert.throws(
        doing((transaction) => insertInto(transaction, other, or)),
        /RULE-ACT-03/,
        or,
      );
    for (const sql of ['DROP TRIGGER activity_entry_no_delete', 'DROP TABLE activity_entry']) {
      assert.throws(run(sql), /not allowed/, sql);
    }
    assert.deepEqual(entries(), before);
  });
}

const REFUSED = {
  sia: [
    ['RULE-ACT-05: by itself without a reason', { person_id: null, role: null }],
    ['RULE-ACT-04: a person without a role', { role: null }],
    ['RULE-ACT-19: a type that does not exist', { ram_type: 'gate', ram_text: 'x' }],
    ['RULE-ACT-19: a type without a sentence', { ram_type: 'review' }],
    ['RULE-ACT-22: people in RAM', { area: 'people', ram_type: 'decision', ram_text: 'x' }],
    [
      'RULE-ACT-22: the platform in RAM',
      { area: 'platform', project_id: null, project_code: null, ram_type: 'decision', ram_text: 'x' },
    ],
    ['an unknown area', { area: 'stage_9' }],
    ['a run without a project', { project_id: null, project_code: null, run_number: 3 }],
    ['a person concerned outside of people', { about_person_id: 5 }],
    ['values that are not a list', { changed: '{}' }],
  ],
  ram: [
    ['RULE-ACT-05: by itself without a reason', { person_id: null, role: null }],
    ['RULE-ACT-19: a type that does not exist', { type: 'review' }],
    ['RULE-ACT-22: people with a type', { about_person_id: 5 }],
    ['RULE-ACT-22: no type and nobody concerned', { type: null }],
    ['a gate without a project', { project_id: null, project_code: null }],
  ],
};
for (const [app, rows] of Object.entries(REFUSED)) {
  for (const [name, change] of rows) {
    test(`${name} is refused by the database of ${app}`, async (t) => {
      const { database, entries } = await databaseOf(t, app);
      const insert = (transaction) => insertInto(transaction, { ...GOOD[app], ...change });
      assert.throws(() => database.housekeeping(insert), /CHECK constraint/);
      assert.deepEqual(entries(), []);
    });
  }
}
