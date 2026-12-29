// What is recorded about the configuration of a run, and when it counts as changed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comparedParts, noticesOf, partsOf } from '../02_code/sia/server/configuration.mjs';

const DPDP = { id: 'dpdp', short_name: 'DPDP', revision: 'r0.1', mark: 'a' };
const ISO = { id: 'iso', short_name: 'ISO 27001', revision: 'r0.2', mark: 'b' };
const parts = (packs) => partsOf({ revision: 'r0.2', saved_at: '2026-12-22T10:00:00Z', mark: 'm', packs });

test('RULE-RUN-05: a pack counts as changed with another text for prompts, and not with another order', () => {
  const [profile, packs] = parts([DPDP, ISO]);
  assert.deepEqual([profile.shown, packs.shown], ['r0.2, saved 22 Dec 2026', 'DPDP r0.1, ISO 27001 r0.2']);
  const isChanged = (now) => comparedParts(parts([DPDP, ISO]), parts(now)).map(({ changed }) => changed);
  assert.deepEqual(isChanged([ISO, DPDP]), [false, false]);
  assert.deepEqual(isChanged([DPDP]), [false, true]);
  assert.deepEqual(isChanged([DPDP, { ...ISO, revision: 'r0.3', mark: 'c' }]), [false, true]);
  // A confirmation gives a new revision with the same text for prompts.
  assert.deepEqual(isChanged([DPDP, { ...ISO, revision: 'r0.3' }]), [false, false]);
});

test('RULE-RUN-11, RULE-RUN-12: one changed part is enough for the notice, whichever it is', () => {
  const noticeWith = (now) => noticesOf(comparedParts(parts([DPDP]), now)).map(({ kind }) => kind);
  assert.deepEqual(noticeWith(parts([DPDP])), []);
  assert.deepEqual(noticeWith(parts([ISO])), ['warn']);
  const [profile, packs] = parts([DPDP]);
  assert.deepEqual(noticeWith([{ ...profile, mark: 'n' }, packs]), ['warn']);
});
