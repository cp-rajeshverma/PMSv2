// An installation of RAM from before the import gets the new tables with an update, and keeps everything it has.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { modulesOf } from '../../00_foundation/02_code/ram/modules.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';
import { scriptsOf } from './place.mjs';

const NEW = ['06_usage', '07_dashboard'];
const AT = '2026-12-27T09:00:00Z';
const ROWS = {
  organization: { id: 5, org_id: 5, code: 'aismith', name: 'AISMITH', created_at: AT, changed_at: AT },
  published_activity: {
    ...{ id: 1, org_id: 5, project_id: 1, position: 1, happened_at: AT, type: 'review', text: 'x', reason: '' },
    ...{ search: 'x', created_at: AT, changed_at: AT },
  },
};

test('S04-6, S08-3, BR-DSH-01: an update adds the tables after a backup, changes no row, and then RAM can begin', async (t) => {
  const at = installation(t);
  const scripts = scriptsOf();
  const open = (some) => at.open({ app: 'ram', scripts: some });
  const before = await open(scripts.filter(({ module }) => !NEW.includes(module)));
  before.housekeeping((transaction) => {
    for (const [table, row] of Object.entries(ROWS)) insert(transaction, table, row);
  });
  const rowsOf = (database) => Object.keys(ROWS).map((table) => ({ ...database.get(`SELECT * FROM ${table}`) }));
  const saved = rowsOf(before);
  assert.throws(() => before.all('SELECT * FROM project'), /no such table/);
  before.close();
  const database = await open(scripts);
  assert.deepEqual(rowsOf(database), saved);
  assert.equal(at.backups().length, 1);
  assert.deepEqual(
    at
      .events('script_installed')
      .slice(-2)
      .map(({ script }) => script),
    NEW.map((module) => `${module} 001_tables.sql`),
  );
  const settings = { ADDRESS: 'https://ram.example.com', OWN_COMPANY: 'SOFTSMITH' };
  const { access } = modulesOf({ database, now: at.now, settings });
  const features = access.saveFeatures();
  for (const feature of ['overview.read', 'usage.read', 'signed_in'])
    assert.equal(features.includes(feature), feature !== 'signed_in');
  const ana = { email: 'ana@x.example', name: 'Ana Ruiz' };
  assert.match(
    modulesOf({ database, now: at.now, settings }).access.firstPerson(ana).link,
    /^https:\/\/ram\.example\.com\/link/,
  );
});
