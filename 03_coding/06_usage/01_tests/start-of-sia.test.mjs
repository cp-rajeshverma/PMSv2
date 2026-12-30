// The module is connected in the real start of SIA, as a process of its own.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';

test('S04-2, S05-1, BR-USE-04: SIA has the routes of usage, loads the first prices, and looks every night at the rows', async (t) => {
  const env = settings(t, 'sia');
  const log = { info() {}, warn() {}, error() {} };
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const place = { app: 'sia', file: env.DATABASE_FILE, backupFolder: env.BACKUP_DIR };
  const open = () => openDatabase({ ...place, scripts, now: () => new Date(), log });
  const database = await open();
  database.housekeeping((transaction) => {
    transaction.run(
      `INSERT INTO organization (id, org_id, code, name, is_platform_owner, created_at, changed_at)
       VALUES (1, 1, 'softsmith', 'SOFTSMITH', 1, 'x', 'x')`,
    );
    transaction.run(
      `INSERT INTO usage (
         org_id, project_id, stage, activity_type, activity_subtype, activity_text, started_at, ended_at, source, requests,
         input, cache_write, cache_read, output, session, mark, created_at, changed_at
       ) VALUES (1, 7, 0, 'x', 'x', 'x', 'x', 'x', 'measured', 1, 1, 1, 1, 1, 'x', 'x', 'x', 'x')`,
    );
  });
  database.close();
  const sia = start('sia', env);
  const { address } = await sia.line('started');
  const statusOf = async (path) => (await fetch(`${address}/api/v1${path}`)).status;
  assert.deepEqual(
    await Promise.all(['/projects/SDC/usage', '/usage/projects', '/usage/models', '/usage/x'].map(statusOf)),
    [401, 401, 401, 404],
  );
  // The first backup of an installation follows its start.
  assert.equal((await sia.line('rows_point_to_nothing', { table: 'usage', column: 'project_id' })).rows, 1);
  sia.child.send('stop');
  await sia.ended;
  const after = await open();
  const { n } = after.get('SELECT count(*) AS n FROM language_model');
  const { text } = after.get("SELECT text FROM activity WHERE action = 'model_load'");
  after.close();
  assert.deepEqual([n, text], [4, 'loaded 4 models with their prices']);
});
