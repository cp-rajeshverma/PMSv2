// Using a link, the own account and a new password, through the routes of SIA (RULE-ACC-13, 16, 17, 20).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insert, PEOPLE } from './place.mjs';
import { fits, hashOf, NEW_COOKIE, PASSWORD, siteOf } from './site.mjs';

const { meera, rajesh, nina, tom } = PEOPLE;
const NEW = 'seven green bicycles';
const COMMON = 'Password1234';
const AT = '2026-12-27T10:00:00Z';

/** link(user, more): saves a link and gives its secret. By default an invitation of Rajesh for Nina. */
async function place(t) {
  const site = await siteOf(t);
  const { send, set, change, database } = site;
  set(`UPDATE user SET created_by = ${rajesh} WHERE id = ${nina}`);
  let number = 0;
  const link = (user = nina, more = {}) => {
    number += 1;
    const secret = `${number}`.padEnd(43, 'x');
    const purpose = user === nina ? 'sign_up' : 'password';
    const times = { expires_at: '2026-12-30T10:00:00Z', created_at: AT, changed_at: AT };
    const row = {
      org_id: 1,
      user_id: user,
      purpose,
      token_hash: hashOf(secret),
      delivery: 'copied',
      ...times,
      ...more,
    };
    change((transaction) => insert(transaction, 'user_token', row));
    return secret;
  };
  const checkToken = (secret, more) => send('POST', '/token-checks', { body: { secret }, ...more });
  const signUp = (secret, { name = 'Nina Park', password = NEW, ...more } = {}) =>
    send('POST', '/sign-ups', { body: { secret, name, password }, ...more });
  const reset = (secret, password = NEW, more = {}) =>
    send('POST', '/password-resets', { body: { secret, password }, ...more });
  const account = (cookie) => send('GET', '/account', { cookie });
  const changePassword = (cookie, current = PASSWORD, next = NEW) =>
    send('POST', '/account/password', { cookie, body: { current, new: next } });
  const elsewhere = (cookie) => send('POST', '/account/sign-out-elsewhere', { cookie });
  const user = (id) => database.get('SELECT * FROM user WHERE id = ?', [id]);
  const tokens = () => database.all('SELECT * FROM user_token ORDER BY id').map((row) => ({ ...row }));
  const entries = () => site.entries().filter(({ action }) => action !== 'feature_update');
  const all = () =>
    ['user', 'user_token', 'user_session', 'activity'].map((name) =>
      database.all(`SELECT * FROM ${name} ORDER BY id`).map((row) => ({ ...row })),
    );
  const actions = { link, checkToken, signUp, reset, account, changePassword, elsewhere };
  return { ...site, ...actions, user, tokens, entries, all };
}

const refusal = ({ status, body, set }) => [status, body.code, set];

test('checking a link says who it is for and who invited, and does not use it up', async (t) => {
  const { link, checkToken, all } = await place(t);
  const invitation = link();
  const password = link(tom);
  const before = all();
  const answer = await checkToken(invitation);
  assert.equal(answer.status, 200, answer.text);
  assert.ok(fits('TokenAnswer')(answer.body));
  assert.deepEqual(answer.body.data, {
    purpose: 'sign_up',
    email: 'nina-park@softsmith.example',
    name: 'Nina Park',
    invited_by: 'Rajesh V',
    projects: [
      { project: 'SIARAM', title: 'AI SDLC Pipe Platform', roles: [{ role: 'team_member', name: 'Team member' }] },
    ],
    until: '2026-12-30T10:00:00Z',
  });
  const { data } = (await checkToken(password)).body;
  assert.deepEqual([data.purpose, data.invited_by, data.projects], ['password', null, []]);
  assert.equal((await checkToken(invitation)).status, 200);
  assert.deepEqual(all(), before);
});

test('RULE-ACC-12, RULE-ACC-13: signing up with a link sets the password, uses the link up and signs in', async (t) => {
  const { link, signUp, signIn, isIn, user, tokens, account } = await place(t);
  const secret = link();
  const answer = await signUp(secret, { name: '  Nina  Parker ' });
  assert.equal(answer.status, 200, answer.text);
  assert.match(answer.set, NEW_COOKIE);
  assert.ok(fits('AccountAnswer')(answer.body));
  assert.equal(answer.body.data.name, 'Nina Parker');
  assert.equal(isIn(answer.cookie), nina);
  const row = user(nina);
  assert.match(row.password_hash, /^scrypt\$65536\$8\$2\$/);
  assert.deepEqual([row.name, row.version, row.changed_by, row.last_sign_in_at], ['Nina Parker', 2, nina, AT]);
  const [token] = tokens();
  assert.deepEqual([token.is_active, token.used_at, token.changed_by], [0, AT, nina]);
  assert.equal((await signIn('nina-park', NEW)).status, 200);
  assert.deepEqual((await account(answer.cookie)).body.data.signed_in.length, 2);
  const again = await signUp(secret);
  assert.deepEqual(refusal(again), [422, 'RULE-ACC-13', undefined]);
  assert.match(again.body.message, /whoever gave it to you/); // who has signed up needs no invitation
});

test('RULE-ACT-04: accepting has one entry for each project, with the name before and after', async (t) => {
  const { link, signUp, entries, giveRole } = await place(t);
  giveRole(nina, 'qa', 1);
  giveRole(nina, 'team_member', 2);
  await signUp(link(), { name: 'Nina Parker' });
  assert.deepEqual(
    entries().map((entry) => [entry.action, entry.user_name, entry.role, entry.project_code, entry.about_user_id]),
    [
      ['user_accept_invitation', 'Nina Parker', 'Own account', 'SIARAM', nina],
      ['user_accept_invitation', 'Nina Parker', 'Own account', 'SDC', nina],
    ],
  );
  for (const { changed } of entries()) assert.equal(changed, '[["Name","Nina Park","Nina Parker"]]');
});

test('RULE-ACC-13: a link that is unknown, used, too old, ended or for something else changes nothing', async (t) => {
  const { link, checkToken, signUp, reset, all, set } = await place(t);
  const wrong = {
    unknown: 'y'.repeat(43),
    'exactly 72 hours old': link(nina, { expires_at: AT }),
    ended: link(nina, { is_active: 0 }),
    'an invitation for somebody who has signed up': link(tom, { purpose: 'sign_up' }),
    'a new password for somebody who has none': link(nina, { purpose: 'password' }),
  };
  const [invitation, password] = [link(), link(tom)];
  const omars = link(PEOPLE.omar); // inactive
  const before = all();
  for (const [name, secret] of Object.entries({ ...wrong, 'of an inactive user': omars })) {
    for (const answer of [await checkToken(secret), await signUp(secret), await reset(secret)]) {
      assert.deepEqual(refusal(answer), [422, 'RULE-ACC-13', undefined], name);
    }
  }
  assert.equal((await signUp(password)).status, 422);
  assert.equal((await reset(invitation)).status, 422);
  assert.deepEqual(all(), before);
  const messageOf = async (secret) => (await checkToken(secret)).body.message;
  assert.match(await messageOf(wrong.ended), /Ask Rajesh V, who invited you,/);
  assert.match(await messageOf(wrong.unknown), /Ask whoever gave it to you/);
  set(`UPDATE user SET is_active = 0 WHERE id = ${rajesh}`);
  assert.match(await messageOf(wrong.ended), /Ask whoever gave it to you/);
});

test('a link that is used twice at the same time works once', async (t) => {
  const { link, signUp, sessions, entries } = await place(t);
  const secret = link();
  const answers = await Promise.all([signUp(secret), signUp(secret, { password: `${NEW} two` })]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 422]);
  assert.equal(sessions().length, 1);
  assert.equal(entries().length, 1);
});

test('RULE-ACC-20: a new password with a link ends the wait, every session and every other link', async (t) => {
  const { link, reset, signIn, isIn, tokens, entries } = await place(t);
  const [here, elsewhere, other] = [await signIn('tom-berg'), await signIn('tom-berg'), await signIn('meera-shah')];
  link(tom);
  const secret = link(tom);
  link(meera);
  for (let i = 0; i < 5; i++) await signIn('tom-berg', 'wrong password');
  assert.equal((await signIn('tom-berg')).status, 422);
  const answer = await reset(secret, NEW, { cookie: here.cookie });
  assert.equal(answer.status, 200, answer.text);
  assert.deepEqual(
    [here, elsewhere, other, answer].map(({ cookie }) => isIn(cookie)),
    [401, 401, meera, tom],
  );
  assert.deepEqual(
    tokens().map(({ is_active, used_at }) => [is_active, used_at]),
    [
      [0, null],
      [0, AT],
      [1, null],
    ],
  );
  assert.equal((await signIn('tom-berg', PASSWORD)).status, 401);
  assert.equal((await signIn('tom-berg', NEW)).status, 200);
  const { action, user_name, about_user_id, text } = entries().at(-1);
  assert.deepEqual([action, user_name, about_user_id], ['user_set_password', 'Tom Berg', tom]);
  assert.match(text, /link/);
});

test('RULE-ACC-16: a common password is refused in every place, and one with 11 characters too', async (t) => {
  const { link, signUp, reset, changePassword, signIn, all } = await place(t);
  const [invitation, password] = [link(), link(tom)];
  const { cookie } = await signIn('tom-berg');
  const before = all();
  const answers = {
    password: [await signUp(invitation, { password: COMMON }), await reset(password, COMMON)],
    new: [await changePassword(cookie, PASSWORD, COMMON)],
  };
  for (const [field, list] of Object.entries(answers)) {
    for (const { status, body } of list) {
      assert.deepEqual([status, body.code, Object.keys(body.fields)], [422, 'RULE-ACC-16', [field]]);
    }
  }
  // Six letters that were typed in two parts each are still only six.
  for (const short of ['x7!kqpwz9ab', 'e\u0301'.repeat(6)]) {
    for (const answer of [await reset(password, short), await changePassword(cookie, PASSWORD, short)]) {
      assert.equal(answer.status, 400);
    }
  }
  for (const common of ['Password@123', 'ｐａｓｓｗｏｒｄ１２３４']) {
    assert.equal((await reset(password, common)).body.code, 'RULE-ACC-16', common);
  }
  assert.deepEqual(all(), before);
});

test('a name with nothing to read, or with hidden characters, is refused at its field', async (t) => {
  const { link, signUp, user } = await place(t);
  const secret = link();
  // The last ones get longer than 80 characters when their letters get one form.
  const long = ['A'.padEnd(159, '\u{1D160}'), '\u0958'.repeat(80)];
  for (const name of [' ', '---', 'Nina\u202ePark', 'Nina\nPark', 'Nina\u034fPark', ...long]) {
    const { status, body } = await signUp(secret, { name });
    assert.deepEqual([status, Object.keys(body.fields)], [400, ['name']], JSON.stringify(name));
  }
  assert.equal(user(nina).password_hash, null);
  await signUp(secret, { name: '\u00a0Zoe\u0308\u00a0 Park' });
  assert.equal(user(nina).name, 'Zo\u00eb Park');
});

test('the own account needs a session, and is the same as after signing in', async (t) => {
  const { signIn, account } = await place(t);
  assert.equal((await account(undefined)).status, 401);
  const { cookie, body } = await signIn('rajesh-v');
  assert.deepEqual((await account(cookie)).body, body);
});

test('changing the password keeps this session and ends the others', async (t) => {
  const { signIn, changePassword, isIn, user, link, tokens, entries } = await place(t);
  const [here, elsewhere, other] = [await signIn('tom-berg'), await signIn('tom-berg'), await signIn('meera-shah')];
  link(tom);
  const answer = await changePassword(here.cookie);
  assert.equal(answer.status, 200, answer.text);
  assert.ok(fits('AccountAnswer')(answer.body));
  assert.equal(answer.body.data.signed_in.length, 1);
  assert.deepEqual(
    [here, elsewhere, other].map(({ cookie }) => isIn(cookie)),
    [tom, 401, meera],
  );
  assert.equal(tokens()[0].is_active, 0);
  assert.equal(user(tom).name, 'Tom Berg');
  assert.equal((await signIn('tom-berg')).status, 401);
  assert.equal((await signIn('tom-berg', NEW)).status, 200);
  assert.deepEqual([entries().length, entries()[0].action, entries()[0].role], [1, 'user_set_password', 'Own account']);
});

test('RULE-ACC-18: a wrong current password is an error of its field, and counts as an attempt', async (t) => {
  const { signIn, changePassword, isIn, user } = await place(t);
  const { cookie } = await signIn('tom-berg');
  const { password_hash } = user(tom);
  await signIn('tom-berg', 'wrong password');
  for (let i = 0; i < 4; i++) {
    const { status, body } = await changePassword(cookie, 'wrong password');
    assert.deepEqual([status, body.code, Object.keys(body.fields)], [422, 'wrong_password', ['current']]);
  }
  assert.deepEqual(refusal(await changePassword(cookie)), [422, 'RULE-ACC-18', undefined]);
  assert.equal((await signIn('tom-berg')).status, 422);
  assert.deepEqual([isIn(cookie), user(tom).password_hash], [tom, password_hash]);
});

test('attempts with the current password at the same time do not get more than 5 tries', async (t) => {
  const { signIn, changePassword, user } = await place(t);
  const { cookie } = await signIn('tom-berg');
  const { password_hash } = user(tom);
  const tries = [...Array(7).fill('wrong password'), PASSWORD].map((current) => changePassword(cookie, current));
  const codes = (await Promise.all(tries)).map(({ body }) => body.code);
  // Two are calculated side by side, so neighbours can change places. The right one is the last, or the one before.
  assert.deepEqual(codes.sort(), [...Array(3).fill('RULE-ACC-18'), ...Array(5).fill('wrong_password')]);
  assert.equal(user(tom).password_hash, password_hash);
});

test('using a link ends the session that this browser had, of another person', async (t) => {
  const { link, signUp, signIn, isIn } = await place(t);
  const { cookie } = await signIn('meera-shah');
  assert.equal((await signUp(link(), { cookie })).status, 200);
  assert.equal(isIn(cookie), 401);
});

test('one person cannot take the places of the others who change their password', async (t) => {
  const { signIn, changePassword } = await place(t);
  const [toms, meeras] = [await signIn('tom-berg'), await signIn('meera-shah')];
  const many = Array.from({ length: 9 }, () => changePassword(toms.cookie));
  const answers = await Promise.all([changePassword(meeras.cookie), ...many]);
  assert.equal(answers[0].status, 200);
  assert.equal(answers.at(-1).status, 429);
});

test('a name that is corrected while the hash is calculated stays, and is in the entry', async (t) => {
  const { access, signIn, set, user, entries } = await place(t);
  const { cookie } = await signIn('tom-berg');
  const changing = access.changePassword(access.check({ cookie }, 'signed_in'), { current: PASSWORD, new: NEW });
  set(`UPDATE user SET name = 'Thomas Berg' WHERE id = ${tom}`);
  await changing;
  assert.deepEqual([user(tom).name, entries().at(-1).user_name], ['Thomas Berg', 'Thomas Berg']);
});

test('a session that ends while the hash is calculated cannot change the password any more', async (t) => {
  const changes = [
    ['UPDATE user_session SET is_active = 0', 401],
    ['UPDATE user SET is_active = 0 WHERE id = 6', 401],
    ["UPDATE user SET password_hash = 'other' WHERE id = 6", 422],
  ];
  // At once: during the first hash. After 60 ms: during the second one, which takes much longer than the first in a test.
  for (const [sql, status, wait] of [0, 60].flatMap((time) => changes.map((change) => [...change, time]))) {
    const { access, signIn, set, user } = await place(t);
    const { cookie } = await signIn('tom-berg');
    const person = access.check({ cookie }, 'signed_in');
    const changing = access.changePassword(person, { current: PASSWORD, new: NEW });
    if (wait > 0) await new Promise((done) => setTimeout(done, wait));
    set(sql);
    const { password_hash } = user(tom);
    await assert.rejects(changing, (error) => error.status === status, sql);
    assert.equal(user(tom).password_hash, password_hash);
  }
});

test('signing out elsewhere ends only the other sessions of this person', async (t) => {
  const { signIn, elsewhere, isIn, entries, sessions } = await place(t);
  const all = [await signIn('tom-berg'), await signIn('tom-berg'), await signIn('meera-shah')];
  const answer = await elsewhere(all[0].cookie);
  assert.deepEqual([answer.status, answer.body.data.signed_in.length], [200, 1]);
  assert.deepEqual(
    all.map(({ cookie }) => isIn(cookie)),
    [tom, 401, meera],
  );
  assert.equal(sessions()[1].changed_by, tom);
  assert.deepEqual(entries(), []); // RULE-ACT-08
  assert.equal((await elsewhere(undefined)).status, 401);
});

test('links count for the limit of a network, together with signing in', async (t) => {
  const { access, checkToken, reset, signUp } = await place(t);
  const secret = 'y'.repeat(43);
  for (let i = 0; i < 60; i++)
    assert.throws(() => access.checkToken({ secret }, { network: '192.0.2.7' }), { status: 422 });
  for (const answer of [await checkToken(secret), await reset(secret), await signUp(secret)]) {
    assert.deepEqual(refusal(answer), [429, 'too_many_requests', undefined]);
  }
  assert.equal((await checkToken(secret, { network: '192.0.2.8' })).status, 422);
});

test('S06-4: no password and no link gets into the log or the database, and answers are kept nowhere', async (t) => {
  const { link, signUp, signIn, changePassword, checkToken, lines, database, server } = await place(t);
  const secret = link();
  await checkToken(secret);
  await signUp(secret);
  const { cookie } = await signIn('tom-berg');
  await changePassword(cookie, 'my-old-secret-word');
  await changePassword(cookie);
  const names = database.all("SELECT name FROM sqlite_schema WHERE type = 'table'").map(({ name }) => name);
  const stored = JSON.stringify(names.map((name) => database.all(`SELECT * FROM "${name}"`)));
  for (const text of [secret, NEW, PASSWORD, 'my-old-secret-word', cookie.split('=')[1]]) {
    assert.ok(!stored.includes(text) && !lines.join().includes(text), text);
  }
  const { headers } = await server.inject({ url: '/api/v1/account', headers: { cookie } });
  assert.equal(headers['cache-control'], 'no-store');
});
