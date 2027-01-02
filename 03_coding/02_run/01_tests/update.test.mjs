// An installation that already runs gets the tables of open questions and of changed lists of chunks with an update, and keeps everything it has.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { findScripts } from '../../00_foundation/02_code/packages/database.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';

const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
const isNew = ({ module, number }) => module === '02_run' && number >= 3;
const AT = { org_id: 1, created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' };
const ROWS = {
  run: { id: 1, project_id: 1, number: 1, purpose: 'x' },
  document: { id: 1, run_id: 1, code: 'SDC-VISION-001', stage: 0, type: 'vision', title: 'Vision', position: 1 },
  document_chunk: { id: 1, document_id: 1, code: 'A', title: 'A', position: 1, status: 'draft' },
  chunk_text: { id: 1, chunk_id: 1, revision: 1, text: 'Saved text', same_mark: 'x', built_with: '{}' },
  vision_input: { id: 1, project_id: 1, run_id: 1, run_number: 1, last_volume: 7 },
  vision_input_revision: { id: 1, input_id: 1, number: 1, content: '{"answers":{}}' },
};

test('S04-6, S08-3: an update adds the tables of open questions and of changed lists of chunks after a backup, and changes no row', async (t) => {
  const at = installation(t);
  const earlier = scripts.filter((script) => !isNew(script));
  assert.equal(earlier.length, scripts.length - 2);
  const before = await at.open({ scripts: earlier });
  before.housekeeping((transaction) => {
    for (const [table, row] of Object.entries(ROWS)) insert(transaction, table, { ...AT, ...row });
  });
  const rowsOf = (database) => Object.keys(ROWS).map((table) => ({ ...database.get(`SELECT * FROM ${table}`) }));
  const saved = rowsOf(before);
  const added = ['open_question', 'document_outline'];
  for (const table of added) assert.throws(() => before.all(`SELECT * FROM ${table}`), /no such table/);
  before.close();
  const after = await at.open();
  assert.deepEqual(rowsOf(after), saved);
  for (const table of added) assert.deepEqual(after.all(`SELECT * FROM ${table}`), []);
  assert.deepEqual(
    [
      at.backups().length,
      at
        .events('script_installed')
        .slice(-2)
        .map(({ script }) => script),
    ],
    [1, ['02_run 003_open_questions.sql', '02_run 004_document_outline.sql']],
  );
});
