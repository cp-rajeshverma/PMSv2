// User access in RAM: the same rules with an account, a cookie and a log of its own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE, ramOf } from '../../07_dashboard/01_tests/place.mjs';
import contract from '../02_code/ram/server/contract.json' with { type: 'json' };
import siaContract from '../02_code/sia/server/contract.json' with { type: 'json' };
import { PASSWORD } from './site.mjs';

const ORIGIN = 'https://ram.example.com';

test('RULE-ACC-01, RULE-ACC-28, RULE-ACC-13: the first person of RAM signs up with the link, signs out and in again', async (t) => {
  const { firstPerson, server, rows, good } = await ramOf(t, { isNew: true });
  const { link } = firstPerson();
  const secret = link.split('/').at(-1);
  const send = async (method, path, { body, cookie } = {}) => {
    const answer = await server().inject({
      ...{ method, url: `/api/v1${path}`, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) } },
      ...(body ? { payload: body } : {}),
    });
    return { status: answer.statusCode, body: answer.json(), cookie: answer.headers['set-cookie']?.split(';')[0] };
  };
  assert.equal((await send('POST', '/token-checks', { body: { secret } })).body.data.purpose, 'sign_up');
  const signedUp = await send('POST', '/sign-ups', { body: { secret, name: 'Meera Shah', password: PASSWORD } });
  assert.match(signedUp.cookie, /^__Host-ram_session=[\w-]{43}$/);
  const account = await send('GET', '/account', { cookie: signedUp.cookie });
  assert.deepEqual([account.status, account.body.data.platform_admin, account.body.can.setup.ok], [200, true, false]);
  assert.equal(account.body.can.cost.ok, true);
  assert.equal((await send('DELETE', '/session', { cookie: signedUp.cookie })).status, 200);
  assert.equal((await send('GET', '/account', { cookie: signedUp.cookie })).status, 401);
  const signIn = (password) => send('POST', '/session', { body: { email: 'meera@x.example', password } });
  assert.equal((await signIn('something else')).status, 401);
  const { cookie } = await signIn(PASSWORD);
  assert.equal((await send('GET', '/projects', { cookie })).status, 200);
  // A session of SIA is none of RAM.
  assert.equal((await send('GET', '/projects', { cookie: cookie.replace('ram', 'sia') })).status, 401);
  // Everything about people and features is in the log of RAM, and none of it is for the activity page.
  assert.deepEqual([...new Set(rows('activity').map(({ type }) => type))], [null]);
  assert.ok(rows('activity').some(({ action }) => action === 'feature_update'));
  assert.deepEqual(await good('/projects', { by: PEOPLE.meera }), { data: [], notices: [] });
});

test('RULE-ACC-03, AD-1: RAM has no routes for organizations, and the others are those of SIA', () => {
  const missing = Object.keys(siaContract.operations).filter((name) => !(name in contract.operations));
  assert.ok(
    missing.length > 0 && missing.every((name) => /Organization|Initiator|Onboarding/i.test(name)),
    missing.join(),
  );
  for (const [name, operation] of Object.entries(contract.operations))
    assert.deepEqual(operation, siaContract.operations[name], name);
});
