// The module is connected in the real start of SIA, as a process of its own.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';

test('S04-2, S05-1: SIA has the routes of the vision, closed without a session, and looks every night at their rows', async (t) => {
  const env = settings(t, 'sia');
  const log = { info() {}, warn() {}, error() {} };
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const place = { app: 'sia', file: env.DATABASE_FILE, backupFolder: env.BACKUP_DIR };
  const database = await openDatabase({ ...place, scripts, now: () => new Date(), log });
  database.housekeeping((transaction) =>
    transaction.run(
      `INSERT INTO vision_input (org_id, project_id, run_id, run_number, last_volume, created_at, changed_at)
       VALUES (1, 7, 7, 1, 7, 'x', 'x')`,
    ),
  );
  database.close();
  const sia = start('sia', env);
  const { address } = await sia.line('started');
  const statusOf = async (path) => (await fetch(`${address}/api/v1/projects/SDC/runs/RUN-001${path}`)).status;
  const paths = [
    '/vision',
    '/vision/prompts/missing',
    '/vision/chunks/A',
    '/vision/context',
    '/questions',
    '/vision/x',
  ];
  assert.deepEqual(await Promise.all(paths.map(statusOf)), [401, 401, 401, 401, 401, 404]);
  // The first backup of an installation follows its start.
  assert.equal((await sia.line('rows_point_to_nothing', { table: 'vision_input', column: 'run_id' })).rows, 1);
});
