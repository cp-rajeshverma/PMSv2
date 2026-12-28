// BR-ACT-01: every action that user access declares, carried out once, gives one entry.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyOf, insert, PEOPLE, peopleOf } from './place.mjs';
import { hashOf } from './site.mjs';

/** Uses a link that was saved for this person. */
async function withLink(t, user_id, purpose, use) {
  const place = await peopleOf(t);
  const secret = 'x'.repeat(43);
  const at = '2026-12-27T10:00:00Z';
  const token = { org_id: 1, user_id, purpose, token_hash: hashOf(secret), delivery: 'copied' };
  place.change((transaction) =>
    insert(transaction, 'user_token', { ...token, expires_at: '2026-12-30T10:00:00Z', created_at: at, changed_at: at }),
  );
  const given = { secret, name: 'Nina Park', password: 'seven green bicycles' };
  return { place, act: () => use(place.newAccess(), given, { network: '192.0.2.7' }) };
}

const ANA = { email: 'ana.ruiz@softsmith.example', name: 'Ana Ruiz', reason: 'Meera is ill.' };
/** One for each action. A new action without one here fails the first test. */
const TRIES = {
  feature_update: async (t) => {
    const place = await emptyOf(t);
    place.addOwner();
    return { place, act: () => place.start() };
  },
  user_invite: async (t) => {
    const place = await peopleOf(t);
    return { place, act: () => place.newAccess().firstPerson(ANA) };
  },
  user_assign_platform_admin: async (t) => {
    const place = await peopleOf(t);
    return { place, act: () => place.newAccess().firstPerson({ email: 'tom-berg@softsmith.example', reason: 'x' }) };
  },
  user_become_project_admin: async (t) => {
    const place = await peopleOf(t);
    const [project, person] = [
      { id: 9, org_id: 1, code: 'NEW' },
      { id: PEOPLE.tom, name: 'Tom Berg', role: 'Project admin' },
    ];
    const { addProjectAdmin } = place.newAccess();
    return { place, act: () => place.database.change((transaction) => addProjectAdmin(transaction, project, person)) };
  },
  user_send_link: async (t) => {
    const place = await peopleOf(t);
    return { place, act: () => place.newAccess().firstPerson({ email: 'meera-shah@softsmith.example' }) };
  },
  user_accept_invitation: (t) =>
    withLink(t, PEOPLE.nina, 'sign_up', (access, given, browser) => access.signUp(given, browser)),
  user_set_password: (t) =>
    withLink(t, PEOPLE.tom, 'password', (access, given, browser) => access.resetPassword(given, browser)),
  user_wait: async (t) => {
    const place = await peopleOf(t);
    const known = { email: 'nina-park@softsmith.example', password: 'x' }; // without a password, so all are wrong
    const access = place.newAccess();
    return {
      place,
      act: () => Promise.allSettled(Array.from({ length: 5 }, () => access.signIn(known, { network: '192.0.2.7' }))),
    };
  },
};

test('BR-ACT-01: each declared action has a try here', async (t) => {
  const { newAccess } = await emptyOf(t);
  const declared = [];
  newAccess({ activity: { declare: (list) => declared.push(...list.map(({ action }) => action)) } });
  assert.deepEqual(declared.sort(), Object.keys(TRIES).sort());
});

for (const [action, prepare] of Object.entries(TRIES)) {
  test(`BR-ACT-01: ${action} gives one entry`, async (t) => {
    const { place, act } = await prepare(t);
    const before = place.entries().length;
    await act();
    assert.deepEqual(
      place
        .entries()
        .slice(before)
        .map((entry) => entry.action),
      [action],
    );
  });
}
