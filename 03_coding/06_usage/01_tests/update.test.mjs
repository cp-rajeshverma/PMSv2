// An installation that already runs gets the tables of usage with an update, then the first prices, and keeps everything it has.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { findScripts } from '../../00_foundation/02_code/packages/database.mjs';
import { modulesOf } from '../../00_foundation/02_code/sia/modules.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';

const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
const AT = { org_id: 1, created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' };
const ROWS = {
  organization: { id: 1, code: 'softsmith', name: 'SOFTSMITH', is_platform_owner: 1 },
  run: { id: 1, project_id: 1, number: 1, purpose: 'x' },
  vision_input: { id: 1, project_id: 1, run_id: 1, run_number: 1, last_volume: 7 },
};

test('S04-6, S08-3, BR-USE-04: an update adds the tables after a backup, changes no row, and the start brings models and features', async (t) => {
  const at = installation(t);
  const before = await at.open({ scripts: scripts.filter(({ module }) => module !== '06_usage') });
  before.housekeeping((transaction) => {
    for (const [table, row] of Object.entries(ROWS)) insert(transaction, table, { ...AT, ...row });
  });
  const rowsOf = (database) => Object.keys(ROWS).map((table) => ({ ...database.get(`SELECT * FROM ${table}`) }));
  const saved = rowsOf(before);
  assert.throws(() => before.all('SELECT * FROM usage'), /no such table/);
  before.close();
  const database = await at.open();
  assert.deepEqual(rowsOf(database), saved);
  assert.deepEqual([at.backups().length, at.events('script_installed').at(-1).script], [1, '06_usage 001_tables.sql']);
  const settings = { ADDRESS: 'https://sia.example.com', OWN_COMPANY: 'SOFTSMITH' };
  const { access, usage } = modulesOf({ database, now: at.now, settings, log: at.log });
  assert.ok(access.saveFeatures().includes('usage.read'));
  usage.loadFirst();
  assert.equal(usage.modelChoices().length, 4);
});
