// An installation that already runs learns with an update whose template a draft was made with, and keeps everything it has.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { findScripts } from '../../00_foundation/02_code/packages/database.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';

const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
const isNew = ({ module, number }) => module === '05_vision' && number === 2;
const DRAFT = {
  ...{ id: 1, org_id: 1, project_id: 1, run_id: 1, chunk: 'B', input_version: 3, input_marks: '{"Q09":"x"}' },
  ...{ template_revision: 2, created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' },
};

test('S04-6, S08-3, RULE-CFG-52: every draft from before the update was made with the template of the platform', async (t) => {
  const at = installation(t);
  const earlier = scripts.filter((script) => !isNew(script));
  assert.equal(earlier.length, scripts.length - 1);
  const before = await at.open({ scripts: earlier });
  before.housekeeping((transaction) => insert(transaction, 'vision_draft', DRAFT));
  const saved = { ...before.get('SELECT * FROM vision_draft') };
  before.close();
  const after = await at.open();
  assert.deepEqual({ ...after.get('SELECT * FROM vision_draft') }, { ...saved, template_of: 'platform' });
  assert.throws(
    () =>
      after.housekeeping((transaction) =>
        insert(transaction, 'vision_draft', { ...DRAFT, id: 2, chunk: 'C', template_of: 'somebody' }),
      ),
    /CHECK/,
  );
  assert.equal(at.backups().length, 1);
});
