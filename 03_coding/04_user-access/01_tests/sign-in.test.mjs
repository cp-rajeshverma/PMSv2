// Signing in and out, through the routes of SIA (RULE-ACC-18 to RULE-ACC-20).
import assert from 'node:assert/strict';
import { createHash, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { createLog } from '../../00_foundation/02_code/packages/log.mjs';
import { createServer } from '../../00_foundation/02_code/packages/server.mjs';
import { accessApi } from '../02_code/sia/server/service.mjs';
import { insert, PEOPLE, peopleOf } from './place.mjs';

const { meera, elena, tom } = PEOPLE;
const ORIGIN = 'https://sia.example.com';
const PASSWORD = 'correct horse battery';
const NEW_COOKIE = /^__Host-sia_session=([\w-]{43}); Path=\/; HttpOnly; Secure; SameSite=Lax$/;
const COMMON = '02_design/00_foundation/05_contracts/common.yaml';
const ACCESS = '02_design/04_user-access/02_contracts/api.yaml';

const hashOf = (text) => createHash('sha256').update(text).digest('hex');
/** The same format as in the application, with less work. */
const cheapHash = (password) => {
  const salt = Buffer.from('salt-of-the-test');
  const hash = scryptSync(password, salt, 32, { N: 1024, r: 8, p: 1 });
  return `scrypt$1024$8$1$${salt.toString('base64url')}$${hash.toString('base64url')}`;
};
const HASH = cheapHash(PASSWORD);

const documents = readContracts(resolve(import.meta.dirname, '../../..'));
const ajv = new Ajv({ strict: false });
// The references between the files, as addresses that both know.
const asText = (file) =>
  JSON.stringify(documents.get(file)).replaceAll('../../00_foundation/05_contracts/common.yaml', 'https://x/common');
ajv.addSchema({ $id: 'https://x/common', ...JSON.parse(asText(COMMON)) });
ajv.addSchema({ $id: 'https://x/access', ...JSON.parse(asText(ACCESS)) });
const fits = (name) => ajv.compile({ $ref: `https://x/access#/components/schemas/${name}` });

const PROJECTS = new Map([
  [1, { code: 'SIARAM', title: 'AI SDLC Pipe Platform' }],
  [2, { code: 'SDC', title: 'Software Development Center' }],
]);

/** The server of SIA with eight people. Everybody who has signed up has the same password. */
async function place(t) {
  const people = await peopleOf(t);
  const { database, change, newAccess, now } = people;
  change((transaction) => transaction.run('UPDATE user SET password_hash = ? WHERE password_hash IS NOT NULL', [HASH]));
  const access = newAccess({ projectWithId: (id) => PROJECTS.get(id) });
  const lines = [];
  const server = createServer({
    log: createLog({ write: (line) => lines.push(line), now }),
    health: {},
    address: ORIGIN,
    check: access.check,
    features: access.saveFeatures(),
    database,
    now,
    apis: [accessApi(access)],
  });
  t.after(() => server.close());
  const send = async (method, { body, cookie, network = '192.0.2.7', origin = ORIGIN } = {}) => {
    const answer = await server.inject({
      method,
      url: '/api/v1/session',
      remoteAddress: network,
      headers: { origin, ...(cookie ? { cookie } : {}) },
      ...(body ? { payload: body } : {}),
    });
    const set = answer.headers['set-cookie'];
    return { status: answer.statusCode, body: answer.json(), text: answer.body, set, cookie: set?.split(';')[0] };
  };
  const signIn = (code, password = PASSWORD, more = {}) =>
    send('POST', { body: { email: code.includes('@') ? code : `${code}@softsmith.example`, password }, ...more });
  const signOut = (cookie, more) => send('DELETE', { cookie, ...more });
  const isIn = (cookie) => {
    try {
      return access.check({ cookie }, 'signed_in').id;
    } catch (error) {
      return error.status;
    }
  };
  const sessions = () => database.all('SELECT * FROM user_session ORDER BY id').map((row) => ({ ...row }));
  const attempts = () => database.all('SELECT * FROM sign_in_attempt ORDER BY id').map((row) => ({ ...row }));
  const waits = () => people.entries().filter(({ action }) => action === 'user_wait');
  const set = (sql, ...values) => change((transaction) => transaction.run(sql, values));
  return { ...people, access, lines, signIn, signOut, isIn, sessions, attempts, waits, set };
}

const statuses = (answers) => answers.map(({ status }) => status);
async function wrongTimes(times, signIn, code = 'tom-berg', more = {}) {
  const answers = [];
  for (let time = 0; time < times; time++) answers.push(await signIn(code, 'wrong password', more));
  return statuses(answers);
}

test('RULE-ACC-20: signing in gives a cookie that only the server can read, and stores only its hash', async (t) => {
  const { signIn, sessions, isIn, database } = await place(t);
  const answer = await signIn('Tom-Berg');
  assert.equal(answer.status, 200, answer.text);
  const secret = NEW_COOKIE.exec(answer.set)[1];
  assert.deepEqual(sessions(), [
    {
      ...{ id: 1, org_id: 1, user_id: tom, token_hash: hashOf(secret), is_active: 1 },
      ...{ last_used_at: '2026-12-27T10:00:00Z', expires_at: '2026-12-27T18:00:00Z' },
      ...{ created_at: '2026-12-27T10:00:00Z', created_by: tom, changed_at: '2026-12-27T10:00:00Z', changed_by: tom },
    },
  ]);
  assert.ok(!answer.text.includes(secret));
  assert.equal(isIn(answer.cookie), tom);
  const { last_sign_in_at, version } = database.get('SELECT last_sign_in_at, version FROM user WHERE id = ?', [tom]);
  assert.deepEqual([last_sign_in_at, version], ['2026-12-27T10:00:00Z', 1]);
});

test('RULE-ACC-20: the session ends after 8 hours, also when it is used all the time', async (t) => {
  const { signIn, isIn, later } = await place(t);
  const { cookie } = await signIn('tom-berg');
  for (let half = 1; half < 16; half++) {
    later(30);
    assert.equal(isIn(cookie), tom);
  }
  later(30);
  assert.equal(isIn(cookie), 401);
});

test('the answer to signing in says who it is and what they may do, as in the contract', async (t) => {
  const { signIn, giveRole } = await place(t);
  const fitsAccount = fits('AccountAnswer');
  const answers = {};
  for (const code of ['rajesh-v', 'meera-shah', 'elena-rossi', 'tom-berg', 'ravi-menon', 'lena-koch']) {
    answers[code] = (await signIn(code)).body;
    assert.ok(fitsAccount(answers[code]), `${code} ${JSON.stringify(fitsAccount.errors)}`);
  }
  assert.deepEqual(answers['rajesh-v'], {
    data: {
      user: 'rajesh-v',
      name: 'Rajesh V',
      email: 'rajesh-v@softsmith.example',
      organization: { organization: 'softsmith', name: 'SOFTSMITH', own: true },
      platform_admin: false,
      initiator: false,
      projects: [
        {
          project: 'SIARAM',
          title: 'AI SDLC Pipe Platform',
          roles: [
            { role: 'business_analyst', name: 'Business analyst' },
            { role: 'project_admin', name: 'Project admin' },
          ],
        },
        {
          project: 'SDC',
          title: 'Software Development Center',
          roles: [{ role: 'project_admin', name: 'Project admin' }],
        },
      ],
      signed_in: [{ since: '2026-12-27T10:00:00Z', this_browser: true }],
      session_ends_at: '2026-12-27T18:00:00Z',
    },
    can: {
      users: { ok: true },
      platform: { ok: false, why: 'Only a platform admin changes platform settings.' },
      invite: { ok: true },
    },
  });
  const short = (code) => {
    const { data, can } = answers[code];
    return [data.platform_admin, data.initiator, data.organization.own, can.users.ok, can.platform.ok, can.invite.ok];
  };
  assert.deepEqual(short('meera-shah'), [true, false, true, true, true, true]);
  assert.deepEqual(short('lena-koch'), [false, true, false, true, false, true]);
  assert.deepEqual(short('tom-berg'), [false, false, true, false, false, false]);
  assert.deepEqual(answers['ravi-menon'].data.projects, []);
  // A project that does not exist is left out, and a role that was taken away too.
  giveRole(PEOPLE.ravi, 'team_member', 99);
  assert.deepEqual((await signIn('ravi-menon')).body.data.projects, []);
  giveRole(PEOPLE.ravi, 'platform_admin', 1); // it counts only without a project
  assert.equal((await signIn('ravi-menon')).body.data.platform_admin, false);
});

test('it names every open session of the person, the newest first, and which one is this browser', async (t) => {
  const { signIn, signOut, later } = await place(t);
  await signIn('tom-berg');
  await signIn('meera-shah');
  later(10);
  const second = await signIn('tom-berg');
  await signOut(second.cookie);
  later(10);
  const { data } = (await signIn('tom-berg')).body;
  assert.deepEqual(data.signed_in, [
    { since: '2026-12-27T10:20:00Z', this_browser: true },
    { since: '2026-12-27T10:00:00Z', this_browser: false },
  ]);
  assert.equal(data.session_ends_at, '2026-12-27T18:20:00Z');
  later(59); // the first one was not used for more than an hour
  assert.equal((await signIn('tom-berg')).body.data.signed_in.length, 2);
});

test('RULE-ACC-19: a wrong password, an unknown email and an invitation get exactly the same answer', async (t) => {
  const { signIn, sessions } = await place(t);
  const answers = [
    await signIn('tom-berg', 'wrong password'),
    await signIn('nobody@x.example', 'wrong password'),
    await signIn('nina-park', PASSWORD), // has not signed up yet
    await signIn('omar-haddad', 'wrong password'), // inactive
  ];
  const same = answers.map(({ status, body: { request: _request, ...body }, set }) => ({ status, body, set }));
  assert.equal(same[0].status, 401);
  assert.equal(same[0].body.code, 'wrong_sign_in');
  for (const one of same) assert.deepEqual(one, { ...same[0], set: undefined });
  assert.deepEqual(sessions(), []);
});

test('that an account is inactive is said only after the right password, and nobody is signed in', async (t) => {
  const { signIn, sessions } = await place(t);
  const answer = await signIn('omar-haddad');
  assert.deepEqual([answer.status, answer.body.code, answer.set], [403, 'inactive', undefined]);
  assert.deepEqual(sessions(), []);
});

test('RULE-ACC-18: after 5 wrong attempts even the right password has to wait 15 minutes', async (t) => {
  const { signIn, attempts, waits, later, isIn } = await place(t);
  const earlier = (await signIn('tom-berg')).cookie;
  assert.deepEqual(await wrongTimes(6, signIn), [401, 401, 401, 401, 401, 422]);
  const refused = await signIn('TOM-berg');
  assert.deepEqual([refused.status, refused.body.code, refused.set], [422, 'RULE-ACC-18', undefined]);
  assert.equal(isIn(earlier), tom); // who is signed in already stays
  assert.equal((await signIn('meera-shah')).status, 200);
  assert.equal(attempts()[0].locked_until, '2026-12-27T10:15:00Z'); // trying again does not make it longer
  later(14.9);
  assert.equal((await signIn('tom-berg')).status, 422);
  later(0.1);
  assert.equal((await signIn('tom-berg')).status, 200);
  assert.equal(waits().length, 1);
  const [entry] = waits();
  assert.deepEqual([entry.user_name, entry.about_user_id, entry.area], ['SIA', tom, 'people']);
  assert.match(entry.text, /Tom Berg/);
  assert.ok(entry.reason);
});

test('after the wait there are 5 new attempts', async (t) => {
  const { signIn, later, waits } = await place(t);
  await wrongTimes(5, signIn);
  later(15);
  assert.deepEqual(await wrongTimes(6, signIn), [401, 401, 401, 401, 401, 422]);
  assert.equal(waits().length, 2);
});

test('RULE-ACC-19: an unknown email waits in the same way, but has no entry and is not stored', async (t) => {
  const { signIn, attempts, waits } = await place(t);
  const email = 'nobody@x.example';
  assert.deepEqual(await wrongTimes(6, signIn, email), [401, 401, 401, 401, 401, 422]);
  assert.deepEqual(waits(), []);
  const [row] = attempts();
  assert.deepEqual([row.email_hash, row.org_id, row.failed_count], [hashOf(email), 1, 5]);
});

test('attempts at the same time do not get more than 5 tries, and the right one among them stays outside', async (t) => {
  const { signIn, sessions } = await place(t);
  const passwords = [...Array(7).fill('wrong password'), PASSWORD]; // as many as one network may try at the same time;
  const answers = await Promise.all(passwords.map((password) => signIn('tom-berg', password)));
  assert.deepEqual(statuses(answers), [401, 401, 401, 401, 401, 422, 422, 422]);
  assert.deepEqual(sessions(), []);
});

test('a right password sets the count to zero, and attempts older than an hour do not count', async (t) => {
  const { signIn, attempts, later } = await place(t);
  await wrongTimes(4, signIn);
  assert.equal((await signIn('tom-berg')).status, 200);
  assert.deepEqual([attempts()[0].failed_count, attempts()[0].changed_by], [0, tom]);
  assert.deepEqual(await wrongTimes(4, signIn), [401, 401, 401, 401]);
  later(60);
  assert.deepEqual(await wrongTimes(2, signIn), [401, 401]);
  assert.equal(attempts()[0].failed_count, 2);
});

test('a clock that goes back a little does not end a wait', async (t) => {
  const { signIn, later } = await place(t);
  await wrongTimes(5, signIn);
  later(-1);
  assert.equal((await signIn('tom-berg')).status, 422);
});

test('a session that was used in the future does not count, because the clock was wrong', async (t) => {
  const { signIn, isIn, later } = await place(t);
  const { cookie } = await signIn('tom-berg');
  later(-4);
  assert.equal(isIn(cookie), tom);
  later(-24 * 60);
  assert.equal(isIn(cookie), 401);
  assert.equal((await signIn('tom-berg')).body.data.signed_in.length, 1);
});

test('during the wait no password is looked at, so it costs the server nothing', async (t) => {
  const { signIn, access } = await place(t);
  await wrongTimes(5, signIn);
  const body = { email: 'tom-berg@softsmith.example', password: PASSWORD };
  // More than one network may calculate at the same time: each is refused because of the wait, not of the queue.
  const tries = Array.from({ length: 12 }, () => access.signIn(body, { network: '192.0.2.7' }));
  for (const { reason } of await Promise.allSettled(tries)) assert.equal(reason.status, 422);
});

test('a network that tried before the clock was set back is not refused', async (t) => {
  const { access, later } = await place(t);
  const body = { email: 'tom-berg@softsmith.example', password: PASSWORD };
  const start = () => access.signIn(body, { network: '192.0.2.7' });
  for (let i = 0; i < 60; i++) await start();
  await assert.rejects(start(), { status: 429 });
  later(-60);
  await start();
});

test('a wait that is longer than possible comes from a wrong clock, and does not count', async (t) => {
  const { signIn, set } = await place(t);
  await wrongTimes(5, signIn);
  set("UPDATE sign_in_attempt SET locked_until = '2027-12-27T10:00:00Z'");
  assert.equal((await signIn('tom-berg')).status, 200);
});

test('a password or an account that changes while the hash is calculated counts as it is afterwards', async (t) => {
  for (const [change, status] of [
    [`password_hash = '${cheapHash('a new password')}'`, 401],
    ['is_active = 0', 403],
    ["email = 'other@x.example'", 401],
  ]) {
    const { access, set, sessions } = await place(t);
    const body = { email: 'tom-berg@softsmith.example', password: PASSWORD };
    const signing = access.signIn(body, { network: '192.0.2.7' });
    set(`UPDATE user SET ${change} WHERE id = ${tom}`);
    await assert.rejects(signing, (error) => error.status === status, change);
    assert.deepEqual(sessions(), []);
  }
});

test('at most 60 sign-ins in a minute from one network, and others are not concerned', async (t) => {
  const { signIn, later } = await place(t);
  const from = async (network) => (await signIn('tom-berg', PASSWORD, { network })).status;
  for (let i = 0; i < 60; i++) {
    if (i === 30) later(0.5);
    assert.equal(await from('192.0.2.7'), 200);
  }
  const refused = await signIn('tom-berg');
  assert.deepEqual([refused.status, refused.body.code, refused.set], [429, 'too_many_requests', undefined]);
  assert.equal(await from('192.0.2.8'), 200);
  later(0.5); // the first 30 are a minute old
  for (let i = 0; i < 30; i++) assert.equal(await from('192.0.2.7'), 200);
  assert.equal(await from('192.0.2.7'), 429);
});

test('a second sign-in ends the session that this browser had, also of another person', async (t) => {
  const { signIn, isIn, sessions } = await place(t);
  const first = await signIn('tom-berg');
  const elsewhere = await signIn('tom-berg');
  const second = await signIn('meera-shah', PASSWORD, { cookie: first.cookie });
  assert.deepEqual(
    [first, elsewhere, second].map(({ cookie }) => isIn(cookie)),
    [401, tom, meera],
  );
  assert.deepEqual([sessions()[0].is_active, sessions()[0].changed_by], [0, tom]);
});

test('a secret that the browser brings along is never taken over', async (t) => {
  const { signIn, isIn } = await place(t);
  const planted = `__Host-sia_session=${'x'.repeat(43)}`;
  const { cookie } = await signIn('tom-berg', PASSWORD, { cookie: planted });
  assert.notEqual(cookie, planted);
  assert.equal(isIn(planted), 401);
});

test('a wrong sign-in does not end the session of the browser', async (t) => {
  const { signIn, isIn } = await place(t);
  const { cookie } = await signIn('tom-berg');
  await signIn('tom-berg', 'wrong password', { cookie });
  assert.equal(isIn(cookie), tom);
});

test('signing out ends this session only, removes the cookie, and a repeat gets the same answer', async (t) => {
  const { signIn, signOut, isIn } = await place(t);
  const [here, elsewhere] = [await signIn('tom-berg'), await signIn('tom-berg')];
  const answers = [await signOut(here.cookie), await signOut(here.cookie), await signOut(undefined)];
  for (const { status, body, set } of answers) {
    assert.equal(status, 200);
    assert.ok(fits('DoneAnswer')(body));
    assert.equal(set, '__Host-sia_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  }
  assert.deepEqual([isIn(here.cookie), isIn(elsewhere.cookie)], [401, tom]);
});

test('AD-7: a page of another address can sign nobody in or out', async (t) => {
  const { signIn, signOut, isIn } = await place(t);
  const { cookie } = await signIn('tom-berg');
  const origin = 'https://ram.example.com';
  assert.equal((await signIn('meera-shah', PASSWORD, { origin })).status, 403);
  assert.equal((await signOut(cookie, { origin })).status, 403);
  assert.equal(isIn(cookie), tom);
});

test('S06-4: no password, email, secret or network address gets into the log, and no password into the database', async (t) => {
  const { signIn, signOut, lines, database } = await place(t);
  const wrong = 'my-other-secret-word';
  for (let i = 0; i < 6; i++) await signIn('tom-berg', wrong);
  const { cookie } = await signIn('meera-shah');
  await signOut(cookie);
  const secret = cookie.split('=')[1];
  const log = lines.join();
  for (const text of [wrong, PASSWORD, secret, 'tom-berg', 'meera-shah', '192.0.2.7'])
    assert.ok(!log.includes(text), text);
  const tables = database.all("SELECT name FROM sqlite_schema WHERE type = 'table'").map(({ name }) => name);
  const rows = JSON.stringify(tables.map((name) => database.all(`SELECT * FROM "${name}"`)));
  for (const text of [wrong, PASSWORD, secret, '192.0.2.7']) assert.ok(!rows.includes(text), text);
  assert.ok(!/@|tom-berg/.test(JSON.stringify(database.all('SELECT * FROM activity'))));
});

test('before the first person a wrong sign-in gets the normal answer and is not counted', async (t) => {
  const { access, attempts, set } = await place(t);
  set('UPDATE organization SET is_platform_owner = 0');
  const tries = Array.from({ length: 6 }, () =>
    access.signIn({ email: 'nobody@x.example', password: 'x' }, { network: '192.0.2.7' }),
  );
  for (const { reason } of await Promise.allSettled(tries)) assert.equal(reason.status, 401);
  assert.deepEqual(attempts(), []);
});

test('what has ended is removed, and what still counts stays', async (t) => {
  const { access, change, now, later, sessions, attempts, database } = await place(t);
  later(40 * 24 * 60); // 5 February 2027, 10:00
  assert.equal(now().toISOString(), '2027-02-05T10:00:00.000Z');
  const audit = { org_id: 1, created_at: '2027-01-01T00:00:00Z' };
  const session = (token_hash, last_used_at, expires_at, is_active = 1) => ({
    table: 'user_session',
    row: { ...audit, user_id: tom, token_hash, last_used_at, expires_at, is_active, changed_at: last_used_at },
  });
  const attempt = (email_hash, changed_at) => ({
    table: 'sign_in_attempt',
    row: { ...audit, email_hash, failed_count: 1, changed_at },
  });
  const link = (token_hash, is_active, changed_at, expires_at) => ({
    table: 'user_token',
    row: {
      ...audit,
      user_id: tom,
      purpose: 'password',
      delivery: 'sent',
      token_hash,
      is_active,
      changed_at,
      expires_at,
    },
  });
  const all = [
    session('open', '2027-02-05T09:00:01Z', '2027-02-05T10:00:01Z'),
    session('unused for an hour', '2027-02-05T09:00:00Z', '2027-02-05T12:00:00Z'),
    session('older than 8 hours', '2027-02-05T09:59:00Z', '2027-02-05T10:00:00Z'),
    session('signed out', '2027-02-05T09:59:00Z', '2027-02-05T12:00:00Z', 0),
    attempt('of this hour', '2027-02-05T09:00:01Z'),
    attempt('an hour old', '2027-02-05T09:00:00Z'),
    link('open', 1, '2027-02-04T10:00:00Z', '2027-02-07T10:00:00Z'),
    link('used 29 days ago', 0, '2027-01-07T10:00:00Z', '2027-01-08T10:00:00Z'),
    link('used 30 days ago', 0, '2027-01-06T10:00:00Z', '2027-01-08T10:00:00Z'),
    link('ended 29 days ago', 1, '2027-01-04T10:00:00Z', '2027-01-07T10:00:00Z'),
    link('ended 30 days ago', 1, '2027-01-03T10:00:00Z', '2027-01-06T10:00:00Z'),
  ];
  change((transaction) => {
    for (const { table, row } of all) insert(transaction, table, row);
  });
  database.housekeeping(access.removeOld);
  assert.deepEqual(
    sessions().map((row) => row.token_hash),
    ['open'],
  );
  assert.deepEqual(
    attempts().map((row) => row.email_hash),
    ['of this hour'],
  );
  const links = database.all('SELECT token_hash FROM user_token ORDER BY id').map((row) => row.token_hash);
  assert.deepEqual(links, ['open', 'used 29 days ago', 'ended 29 days ago']);
});

test('S04-2: active rows that point to nothing are found, in every table', async (t) => {
  const { access, set, database, signIn } = await place(t);
  await signIn('tom-berg');
  await signIn('tom-berg', 'wrong password');
  set(
    "INSERT INTO user_token (org_id, user_id, purpose, delivery, expires_at, created_at, changed_at) VALUES (1, 6, 'password', 'sent', 'x', 'x', 'x')",
  );
  const found = () => access.lostRows().map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  assert.deepEqual(found(), []);
  const ids = {
    user_role_map: ['user_id', 'role_id', 'project_id'],
    role_feature_map: ['role_id', 'feature_id'],
    user_session: ['user_id'],
    user_token: ['user_id'],
  };
  const script = readFileSync(
    resolve(import.meta.dirname, '../02_code/packages/server/database/001_tables.sql'),
    'utf8',
  );
  const tables = [...script.matchAll(/^CREATE TABLE (\w+)/gm)].map(([, name]) => name);
  assert.equal(tables.length, 9);
  for (const table of tables) {
    for (const column of ['org_id', 'created_by', 'changed_by', ...(ids[table] ?? [])]) {
      const { id, was } = database.get(`SELECT id, ${column} AS was FROM ${table} WHERE is_active = 1 LIMIT 1`);
      set(`UPDATE ${table} SET ${column} = 999 WHERE id = ${id}`);
      assert.deepEqual(found(), [`${table}.${column} 1`]);
      set(`UPDATE ${table} SET is_active = 0 WHERE id = ${id}`);
      assert.deepEqual(found(), [], `${table}.${column} of a row that is switched off`);
      set(`UPDATE ${table} SET is_active = 1, ${column} = ? WHERE id = ${id}`, was);
    }
  }
});

test('people of customers sign in with their own organization', async (t) => {
  const { signIn, sessions } = await place(t);
  const { data } = (await signIn('elena-rossi')).body;
  assert.deepEqual(data.organization, { organization: 'aismith', name: 'AISMITH', own: false });
  assert.deepEqual([sessions()[0].org_id, sessions()[0].user_id], [2, elena]);
});
