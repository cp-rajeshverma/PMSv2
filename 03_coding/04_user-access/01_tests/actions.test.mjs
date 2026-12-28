// BR-ACT-01: every action that user access declares, carried out once, gives one entry.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyOf, peopleOf } from './place.mjs';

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
  user_send_link: async (t) => {
    const place = await peopleOf(t);
    return { place, act: () => place.newAccess().firstPerson({ email: 'meera-shah@softsmith.example' }) };
  },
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
