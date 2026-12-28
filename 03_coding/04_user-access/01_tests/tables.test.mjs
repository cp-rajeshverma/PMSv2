// The tables themselves: what identifies a row is there once (S04-3).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyOf, insert } from './place.mjs';

const at = '2026-12-27T10:00:00Z';
const COMMON = { org_id: 1, created_at: at, changed_at: at };
const USER = { ...COMMON, code: 'nina', name: 'Nina', email: 'nina@softsmith.example' };
const ROLE = { ...COMMON, code: 'x', name: 'X', scope: 'project', sort_order: 1 };
const SESSION = { ...COMMON, user_id: 1, token_hash: 'a', last_used_at: at, expires_at: at };
const TOKEN = { ...COMMON, user_id: 1, purpose: 'sign_up', token_hash: 'a', delivery: 'waiting', expires_at: at };

for (const app of ['sia', 'ram']) {
  test(`RULE-ACC-02, S04-3: in ${app}, codes, emails, pairs and secrets are there once`, async (t) => {
    const { change } = await emptyOf(t, { app });
    // The same row again is refused. With the last part it is another one.
    for (const [table, row, other] of [
      ['organization', { ...COMMON, code: 'x', name: 'X' }, { code: 'y' }],
      ['role', ROLE, { code: 'y' }],
      ['feature', { ...COMMON, code: 'a.b', name: 'X', module: 'm' }, { code: 'a.c' }],
      ['role_feature_map', { ...COMMON, role_id: 1, feature_id: 1 }, { feature_id: 2 }],
      ['user_role_map', { ...COMMON, user_id: 1, role_id: 1, project_id: 1 }, { project_id: 2 }],
      ['user_role_map', { ...COMMON, user_id: 1, role_id: 1, project_id: null }, { role_id: 2 }],
      ['user_session', SESSION, { token_hash: 'b' }],
      ['user_token', TOKEN, { token_hash: null }],
      ['sign_in_attempt', { ...COMMON, email_hash: 'a', failed_count: 1 }, { email_hash: 'b' }],
    ]) {
      const add = (values) => change((transaction) => insert(transaction, table, values));
      add(row);
      assert.throws(() => add(row), /UNIQUE/, table);
      add({ ...row, ...other });
    }
  });
}

test('RULE-ACC-02: one email never leads to two users, and neither does one address', async (t) => {
  const { change } = await emptyOf(t);
  const add = (row) => () => change((transaction) => insert(transaction, 'user', { ...USER, ...row }));
  add({})();
  assert.throws(add({ code: 'other' }), /UNIQUE.*user\.email/);
  assert.throws(add({ email: 'other@softsmith.example' }), /UNIQUE.*user\.code/);
});

test('several users can be without an email, and several links without a secret', async (t) => {
  const { change } = await emptyOf(t);
  const add = (table, row) => change((transaction) => insert(transaction, table, row));
  for (const code of ['a', 'b']) add('user', { ...USER, code, email: null });
  for (const user_id of [1, 2]) add('user_token', { ...TOKEN, user_id, token_hash: null });
});
