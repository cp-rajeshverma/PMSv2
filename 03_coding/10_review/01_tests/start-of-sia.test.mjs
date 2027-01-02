// The module is connected in the real start of SIA, as a process of its own.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';

test('S04-2, S05-1: SIA has the routes of the reviews, closed without a session, and looks every night at their rows', async (t) => {
  const env = settings(t, 'sia');
  const log = { info() {}, warn() {}, error() {} };
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const place = { app: 'sia', file: env.DATABASE_FILE, backupFolder: env.BACKUP_DIR };
  const database = await openDatabase({ ...place, scripts, now: () => new Date(), log });
  database.housekeeping((transaction) =>
    transaction.run(
      "INSERT INTO review_request (org_id, run_id, document_code, chunk_code, revision, roles, created_at, changed_at) VALUES (1, 7, 'X', 'A', 1, '[]', 'x', 'x')",
    ),
  );
  database.close();
  const sia = start('sia', env);
  const { address } = await sia.line('started');
  const statusOf = async (path) => (await fetch(`${address}/api/v1/projects/SDC${path}`)).status;
  const all = [
    '/waiting-reviews',
    '/runs/RUN-001/review',
    '/runs/RUN-001/reviews',
    '/runs/RUN-001/documents/SDC-VISION-001/chunks/C/review',
  ];
  assert.deepEqual(
    await Promise.all(all.map(statusOf)),
    all.map(() => 401),
  );
  assert.equal((await sia.line('rows_point_to_nothing', { table: 'review_request', column: 'run_id' })).rows, 1);
});
