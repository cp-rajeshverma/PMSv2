// The first platform admin, and help when nobody can sign in as one any more (RULE-ACC-28).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { emptyOf, insert, PEOPLE, peopleOf } from './place.mjs';

const ANA = { email: 'Ana.Ruiz@Softsmith.example', name: 'Ana Ruiz' };
const AT = '2026-12-27T10:00:00Z';
const hashOf = (text) => createHash('sha256').update(text).digest('hex');
const secretOf = (link) => link.split('/').at(-1);
const plain = (rows) => rows.map((row) => ({ ...row }));
const tokensOf = ({ database }) => plain(database.all('SELECT * FROM user_token ORDER BY id'));
const adminsOf = ({ database }) =>
  database
    .all(
      `SELECT u.email FROM user u JOIN user_role_map m ON m.user_id = u.id JOIN role r ON r.id = m.role_id
       WHERE r.code = 'platform_admin' AND m.project_id IS NULL AND m.is_active = 1 ORDER BY u.id`,
    )
    .map(({ email }) => email);
/** Everything that a refused command must leave as it was. */
const allOf = ({ database }) =>
  ['organization', 'user', 'role', 'feature', 'role_feature_map', 'user_role_map', 'user_token', 'activity'].map(
    (name) => plain(database.all(`SELECT * FROM ${name} ORDER BY id`)),
  );
const setUser = (place, id, part) =>
  place.change((transaction) => transaction.run(`UPDATE user SET ${part} WHERE id = ${id}`));

test('RULE-ACC-28: on an empty installation it makes the organization, the platform admin and one link', async (t) => {
  const place = await emptyOf(t);
  const link = place.newAccess().firstPerson(ANA).link;
  assert.match(link, /^https:\/\/sia\.example\.com\/link#\/welcome\/[\w-]{43}$/);
  const { database } = place;
  const [organization, ...others] = plain(database.all('SELECT * FROM organization'));
  assert.deepEqual(others, []);
  const audit = { created_at: AT, created_by: null, changed_at: AT, changed_by: null };
  assert.deepEqual(organization, {
    ...{ id: 1, org_id: 1, code: 'softsmith', name: 'SOFTSMITH', is_platform_owner: 1, onboarded_at: AT },
    ...{ version: 1, is_active: 1, ...audit },
  });
  assert.deepEqual(plain(database.all('SELECT * FROM user')), [
    {
      ...{ id: 1, org_id: 1, code: 'ana-ruiz', name: 'Ana Ruiz', email: 'ana.ruiz@softsmith.example' },
      ...{ password_hash: null, last_sign_in_at: null, version: 1, is_active: 1, ...audit },
    },
  ]);
  assert.deepEqual(adminsOf(place), ['ana.ruiz@softsmith.example']);
  assert.deepEqual(tokensOf(place), [
    {
      ...{ id: 1, org_id: 1, user_id: 1, purpose: 'sign_up', token_hash: hashOf(secretOf(link)), delivery: 'copied' },
      ...{ expires_at: '2026-12-30T10:00:00Z', used_at: null, is_active: 1, ...audit },
    },
  ]);
  assert.equal(database.get('SELECT count(*) AS n FROM role').n, 14);
  assert.ok(!JSON.stringify(allOf(place)).includes(secretOf(link)));
});

test('RULE-ACT-05: SIA itself did it, with a reason, and the entry holds neither email nor link', async (t) => {
  const place = await emptyOf(t);
  const link = place.newAccess().firstPerson(ANA).link;
  const entry = place.entries().find(({ action }) => action === 'user_invite');
  assert.deepEqual([entry.user_name, entry.created_by, entry.area, entry.about_user_id], ['SIA', null, 'people', 1]);
  assert.match(entry.text, /Ana Ruiz/);
  assert.ok(entry.reason);
  const text = JSON.stringify(place.entries());
  assert.ok(!text.includes(secretOf(link)) && !/@/.test(text));
});

test('the start after it changes nothing, and the platform admin may do what the role allows', async (t) => {
  const place = await emptyOf(t);
  place.newAccess().firstPerson(ANA);
  const before = allOf(place);
  place.later(5);
  const { check } = place.start();
  assert.deepEqual(allOf(place), before);
  // Who has not signed up cannot be signed in, so the test gives Ana a password and a session.
  setUser(place, 1, "password_hash = 'x'");
  const times = { last_used_at: AT, expires_at: '2026-12-27T18:00:00Z', created_at: AT, changed_at: AT };
  const session = { org_id: 1, user_id: 1, token_hash: hashOf('a'.repeat(43)), ...times };
  place.change((transaction) => insert(transaction, 'user_session', session));
  const cookie = `__Host-sia_session=${'a'.repeat(43)}`;
  assert.equal(check({ cookie }, 'role.change_features').role, 'Platform admin');
});

test('RULE-ACC-13: the same email again gives a new link, and the earlier one ends', async (t) => {
  const place = await emptyOf(t);
  const first = place.newAccess().firstPerson(ANA).link;
  place.later(60);
  const second = place.newAccess().firstPerson({ email: 'ana.ruiz@softsmith.example' }).link;
  assert.notEqual(second, first);
  const [old, now, ...more] = tokensOf(place);
  assert.deepEqual(more, []);
  assert.deepEqual([old.is_active, old.changed_at, now.is_active], [0, '2026-12-27T11:00:00Z', 1]);
  assert.equal(now.expires_at, '2026-12-30T11:00:00Z');
  assert.equal(place.database.get('SELECT count(*) AS n FROM user').n, 1);
  assert.equal(place.entries().at(-1).action, 'user_send_link');
});

test('a platform admin who has signed up gets a link for a new password, and the earlier links of others stay', async (t) => {
  const place = await peopleOf(t);
  const token = { org_id: 1, user_id: PEOPLE.nina, purpose: 'sign_up', token_hash: 'x', delivery: 'sent' };
  const times = { expires_at: AT, created_at: AT, changed_at: AT };
  place.change((transaction) => insert(transaction, 'user_token', { ...token, ...times }));
  const link = place.newAccess().firstPerson({ email: 'meera-shah@softsmith.example' }).link;
  assert.match(link, /\/link#\/reset\/[\w-]{43}$/);
  const [ninas, meeras] = tokensOf(place);
  assert.equal(ninas.is_active, 1);
  assert.deepEqual([meeras.user_id, meeras.purpose], [PEOPLE.meera, 'password']);
  // Until the link is used, the password and the sessions stay.
  assert.equal(place.database.get('SELECT password_hash FROM user WHERE id = 1').password_hash, 'hash');
});

test('another person needs a reason while somebody is platform admin', async (t) => {
  const place = await peopleOf(t);
  const before = allOf(place);
  for (const reason of [undefined, '', '  ']) {
    for (const person of [ANA, { email: 'tom-berg@softsmith.example' }]) {
      assert.throws(() => place.newAccess().firstPerson({ ...person, reason }), /reason/);
    }
  }
  assert.deepEqual(allOf(place), before);
  const reason = 'Meera is ill for some weeks.';
  place.newAccess().firstPerson({ ...ANA, reason });
  assert.equal(place.entries().at(-1).reason, reason);
  assert.deepEqual(adminsOf(place), ['meera-shah@softsmith.example', 'ana.ruiz@softsmith.example']);
});

test('without an active platform admin no reason is needed', async (t) => {
  const place = await peopleOf(t);
  setUser(place, PEOPLE.meera, 'is_active = 0');
  place.newAccess().firstPerson(ANA);
  assert.ok(place.entries().at(-1).reason);
});

test('RULE-ACC-02: a user who is there already becomes platform admin, and keeps account, name and roles', async (t) => {
  const place = await peopleOf(t);
  const rolesOf = () =>
    plain(place.database.all(`SELECT * FROM user_role_map WHERE user_id = ${PEOPLE.tom} ORDER BY id`));
  const [users, roles] = [place.database.get('SELECT count(*) AS n FROM user').n, rolesOf()];
  const link = place.newAccess().firstPerson({ email: 'TOM-BERG@softsmith.example', name: 'Other', reason: 'x' }).link;
  assert.match(link, /#\/reset\//);
  assert.equal(place.database.get('SELECT count(*) AS n FROM user').n, users);
  const { name, version } = place.database.get(`SELECT name, version FROM user WHERE id = ${PEOPLE.tom}`);
  assert.deepEqual([name, version], ['Tom Berg', 2]); // AD-9: a page that shows his roles is out of date
  assert.deepEqual(rolesOf().slice(0, -1), roles);
  assert.ok(adminsOf(place).includes('tom-berg@softsmith.example'));
  assert.equal(place.entries().at(-1).action, 'user_assign_platform_admin');
});

test('a platform admin whose role was taken away gets it back in the same row', async (t) => {
  const place = await peopleOf(t);
  place.change((transaction) =>
    transaction.run(`UPDATE user_role_map SET is_active = 0 WHERE user_id = ${PEOPLE.meera}`),
  );
  place.newAccess().firstPerson({ email: 'meera-shah@softsmith.example' });
  assert.deepEqual(adminsOf(place), ['meera-shah@softsmith.example']);
});

test('RULE-ACC-06, RULE-ACC-21: people of customers and inactive accounts are refused', async (t) => {
  const place = await peopleOf(t);
  const before = allOf(place);
  const reason = 'x';
  const ask = (code) => () => place.newAccess().firstPerson({ email: `${code}@softsmith.example`, reason });
  assert.throws(ask('elena-rossi'), /customer/);
  assert.throws(ask('omar-haddad'), /inactive/);
  assert.deepEqual(allOf(place), before);
});

test('an email or a name that is missing or wrong is refused, and nothing is saved', async (t) => {
  const place = await emptyOf(t);
  const before = allOf(place);
  for (const [change, expected] of [
    [{ email: undefined }, /email/],
    [{ email: 'ana' }, /email/],
    [{ email: 'ana@x.example, tom@x.example' }, /email/],
    [{ email: `${'a'.repeat(120)}@x.example` }, /email/],
    [{ name: undefined }, /name/],
    [{ name: ' ' }, /name/],
    [{ name: 'x'.repeat(81) }, /name/],
    [{ name: 'Ana\nRuiz' }, /name/],
    [{ reason: 'x'.repeat(1001) }, /reason/],
    [{ reason: 'One.\nTwo.' }, /reason/],
    [{ reason: '\u200b' }, /reason/],
    [{ reason: '...' }, /reason/],
    [{ name: '\u3164' }, /name/],
    [{ name: 'Ana \u202eRuiz' }, /name/],
    [{ name: '---' }, /name/],
    ...[
      'mailto:a@x.example',
      'a@x.example.',
      'a@x..',
      '"a"@x.example',
      'a@x',
      'a\u200b@x.example',
      'jos\u00e9@x.example',
    ].map((email) => [{ email }, /email/]),
  ]) {
    assert.throws(() => place.newAccess().firstPerson({ ...ANA, ...change }), expected, JSON.stringify(change));
  }
  assert.deepEqual(allOf(place), before);
});

test('two people with the same name get two addresses, also without Latin letters', async (t) => {
  const place = await emptyOf(t);
  const add = (email, name) => place.newAccess().firstPerson({ email, name, reason: 'x' });
  add('a@x.example', 'Zoë  Müller');
  add('b@x.example', 'Zoe Muller');
  add('c@x.example', '李雷');
  add('d@x.example', '韩梅梅');
  const codes = place.database.all('SELECT code FROM user ORDER BY id').map(({ code }) => code);
  assert.deepEqual(codes, ['zoe-muller', 'zoe-muller-2', 'user', 'user-2']);
});

test('another name in OWN_COMPANY than in the database stops the start and the command', async (t) => {
  const place = await emptyOf(t);
  place.newAccess().firstPerson(ANA);
  const before = allOf(place);
  const other = place.newAccess({ organization: 'AISMITH' });
  assert.throws(() => other.saveFeatures(), /OWN_COMPANY/);
  assert.throws(() => place.newAccess({ organization: 'AISMITH' }).firstPerson(ANA), /OWN_COMPANY/);
  assert.deepEqual(allOf(place), before);
  place.newAccess({ organization: ' softsmith ' }).saveFeatures(); // capital letters and spaces make no difference
});

test('it says what it did and for whom, so that a typing mistake is seen at once', async (t) => {
  const place = await emptyOf(t);
  const use = (given) => {
    const { link, ...rest } = place.newAccess().firstPerson(given);
    assert.match(link, /^https:/);
    return rest;
  };
  const ana = { name: 'Ana Ruiz', email: 'ana.ruiz@softsmith.example', organization: 'SOFTSMITH' };
  assert.deepEqual(use(ANA), { ...ana, did: 'New account, as platform admin' });
  assert.deepEqual(use({ ...ANA, name: 'Another' }), {
    ...ana,
    did: 'New link only. This person was platform admin already',
  });
  assert.throws(() => place.newAccess({ organization: 'AISMITH' }).firstPerson(ANA), /has "SOFTSMITH"/);
});

test('the entries say whose access changed, what changed and why', async (t) => {
  const place = await emptyOf(t);
  place.newAccess().firstPerson(ANA);
  place.newAccess().firstPerson({ email: 'tom@x.example', name: 'Tom Berg', reason: 'Ana is ill.' });
  place.newAccess().firstPerson({ email: 'tom@x.example' });
  const role = '[["Roles","","Platform admin"]]';
  assert.deepEqual(
    place
      .entries()
      .map(({ action, about_user_id, reason, changed }) => [
        action,
        about_user_id,
        reason,
        action === 'feature_update' || changed,
      ]),
    [
      ['feature_update', null, 'The roles and features of a new installation.', true],
      ['user_invite', 1, 'The first person of this installation.', role],
      ['user_invite', 2, 'Ana is ill.', role],
      ['user_send_link', 2, 'A new link was needed.', '[]'],
    ],
  );
});

test('a role for one project never counts as platform admin', async (t) => {
  const place = await peopleOf(t);
  place.change((transaction) =>
    transaction.run(`UPDATE user_role_map SET project_id = 1 WHERE user_id = ${PEOPLE.meera}`),
  );
  const { did } = place.newAccess().firstPerson({ ...ANA }); // no reason needed: nobody is platform admin
  assert.equal(did, 'New account, as platform admin');
});

test('AD-4: a failure in the middle takes everything back', async (t) => {
  const place = await emptyOf(t);
  const before = allOf(place);
  const activity = {
    declare() {},
    write() {
      throw new Error('The disk is full');
    },
  };
  assert.throws(() => place.newAccess({ activity }).firstPerson(ANA), /disk is full/);
  assert.deepEqual(allOf(place), before);
});

test('an own organization that was switched off by hand is still the only one', async (t) => {
  const place = await emptyOf(t);
  place.newAccess().firstPerson(ANA);
  place.change((transaction) => transaction.run('UPDATE organization SET is_active = 0'));
  assert.throws(() => place.newAccess({ organization: 'AISMITH' }).firstPerson(ANA), /OWN_COMPANY/);
  assert.equal(place.database.get('SELECT count(*) AS n FROM organization').n, 1);
});

test('the same name in another form of its letters is the same organization', async (t) => {
  const place = await emptyOf(t);
  place.newAccess({ organization: 'M\u00fcller' }).firstPerson(ANA);
  place.newAccess({ organization: 'Mu\u0308ller' }).saveFeatures();
});

test('RULE-ACC-28: when the role cannot be given, the command says so and changes nothing', async (t) => {
  const { newAccess, change, database } = await peopleOf(t);
  change((transaction) => transaction.run("UPDATE role SET is_active = 0 WHERE code = 'platform_admin'"));
  const users = () => database.get('SELECT count(*) AS n FROM user').n;
  const before = users();
  const ana = { email: 'ana.new@softsmith.example', name: 'Ana New', reason: 'Meera is ill.' };
  assert.throws(() => newAccess().firstPerson(ana), /role platform_admin/);
  assert.equal(users(), before);
});

test('RULE-CFG-08: whether the own organization is there, and which one it is, can be asked before the first person', async (t) => {
  const { newAccess, database } = await emptyOf(t);
  const access = newAccess();
  assert.equal(access.ownOrganization(), undefined);
  access.firstPerson(ANA);
  assert.equal(access.ownOrganization(), database.get('SELECT id FROM organization').id);
  assert.throws(() => newAccess({ organization: 'AISMITH' }).ownOrganization(), /OWN_COMPANY/);
});
