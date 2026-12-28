// Who is asking, and in which role: the check that every route goes through.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { readContracts, serverContract } from '../../00_foundation/02_code/contract-files.mjs';
import { createLog } from '../../00_foundation/02_code/packages/log.mjs';
import { createServer } from '../../00_foundation/02_code/packages/server.mjs';
import { accessService } from '../02_code/packages/server/service.mjs';
import { PEOPLE, peopleOf } from './place.mjs';

const { meera, rajesh, elena, nina, omar, tom, ravi, lena } = PEOPLE;
const DOCUMENTS = readContracts(resolve(import.meta.dirname, '../../..'));

/** ask: gives the role, or the status and the message of the refusal. */
async function place(t) {
  const people = await peopleOf(t);
  const { check } = people;
  const ask = (cookie, feature, project, unattended = false) => {
    try {
      return check({ cookie, unattended }, feature, project).role;
    } catch (error) {
      if (!error.status) throw error;
      return `${error.status} ${error.message}`;
    }
  };
  const lastUse = () => people.database.all('SELECT last_used_at FROM user_session').map((row) => row.last_used_at);
  const run = (sql) => people.change((transaction) => transaction.run(sql));
  const takeRole = (user, role) =>
    run(
      `UPDATE user_role_map SET is_active = 0 WHERE user_id = ${user} AND role_id = (SELECT id FROM role WHERE code = '${role}')`,
    );
  return { ...people, ask, lastUse, run, takeRole };
}

test('BR-ACC-01: without a session that exists nobody gets in', async (t) => {
  const { ask, signIn } = await place(t);
  const good = signIn(tom);
  const secret = good.split('=')[1];
  const wrong = {
    'no cookie': undefined,
    'an empty one': '',
    'another secret': `__Host-sia_session=${'x'.repeat(43)}`,
    'a part of the secret': good.slice(0, -1),
    'more than the secret': `${good}6`,
    'the cookie of RAM': `__Host-ram_session=${secret}`,
    'a name that another host name could set': `sia_session=${secret}`,
    'another name that ends the same': `x__Host-sia_session=${secret}`,
    'another name that ends the same, of the right length': `x=__Host-sia_session=${secret}`,
    // Browsers let another host name set these for all, because they do not begin with __Host-. trim() would remove it.
    'a no-break space before the name': `\u00a0${good}`,
    'a byte order mark before the name': `\ufeff${good}`,
    'a vertical tab before the name': `\v${good}`,
    'the same name twice': `${good}; ${good}`,
    'a wrong one before the good one': `__Host-sia_session=${'x'.repeat(43)}; ${good}`,
  };
  for (const [name, cookie] of Object.entries(wrong)) assert.match(ask(cookie, 'signed_in'), /^401 /, name);
  assert.equal(ask(good, 'signed_in'), 'Own account');
  assert.equal(ask(`theme=dark; ${good};other=1`, 'signed_in'), 'Own account');
  assert.equal(ask(`\u00a0${good.replace('=', '=x')}; ${good}`, 'signed_in'), 'Own account'); // it is another cookie
});

test('RULE-ACC-01: RAM looks only at its own cookie', async (t) => {
  const { database, now, signIn } = await place(t);
  const { check } = accessService({ app: 'ram', database, now, activity: { declare() {} } });
  const cookie = signIn(tom);
  assert.throws(() => check({ cookie }, 'signed_in'), { status: 401 });
  assert.equal(check({ cookie: cookie.replace('sia', 'ram') }, 'signed_in').id, tom);
});

test('the secret of a session is not in the database', async (t) => {
  const { database, signIn } = await place(t);
  const secret = signIn(tom).split('=')[1];
  assert.ok(!JSON.stringify(database.all('SELECT * FROM user_session')).includes(secret));
});

test('S05-5, RULE-ACC-20, BR-ACC-10: a session ends after 1 hour without use', async (t) => {
  const { ask, signIn, later } = await place(t);
  const cookie = signIn(tom);
  later(59);
  assert.equal(ask(cookie, 'signed_in'), 'Own account');
  later(59);
  assert.equal(ask(cookie, 'signed_in'), 'Own account');
  later(60);
  assert.match(ask(cookie, 'signed_in'), /^401 /);
});

test('S05-5, RULE-ACC-20: a session ends after 8 hours, however much it is used', async (t) => {
  const { ask, signIn, later } = await place(t);
  const cookie = signIn(tom);
  for (let minutes = 0; minutes < 450; minutes += 30) {
    later(30);
    assert.equal(ask(cookie, 'signed_in'), 'Own account');
  }
  later(29);
  assert.equal(ask(cookie, 'signed_in'), 'Own account');
  later(1);
  assert.match(ask(cookie, 'signed_in'), /^401 /);
});

test('RULE-ACC-20: a page that asks by itself does not keep the session alive', async (t) => {
  const { ask, signIn, later, lastUse } = await place(t);
  const cookie = signIn(tom);
  later(59);
  assert.equal(ask(cookie, 'signed_in', undefined, true), 'Own account');
  assert.deepEqual(lastUse(), ['2026-12-27T10:00:00Z']);
  later(1);
  assert.match(ask(cookie, 'signed_in', undefined, true), /^401 /);
});

test('the time of last use is written at most once a minute', async (t) => {
  const { ask, signIn, later, lastUse } = await place(t);
  const cookie = signIn(tom);
  later(0.9);
  ask(cookie, 'signed_in');
  assert.deepEqual(lastUse(), ['2026-12-27T10:00:00Z']);
  later(0.1);
  ask(cookie, 'signed_in');
  assert.deepEqual(lastUse(), ['2026-12-27T10:01:00Z']);
});

test('BR-ACC-12, RULE-ACC-21: a session that was ended, and one of an inactive user, let nobody in', async (t) => {
  const { ask, signIn, run } = await place(t);
  const cookie = signIn(tom);
  assert.equal(ask(cookie, 'chunk.save', 'SIARAM'), 'Architect');
  run(`UPDATE user SET is_active = 0 WHERE id = ${tom}`);
  assert.match(ask(cookie, 'chunk.save', 'SIARAM'), /^401 /);
  assert.match(ask(signIn(omar), 'signed_in'), /^401 /);
  const other = signIn(ravi);
  run(`UPDATE user_session SET is_active = 0 WHERE user_id = ${ravi}`);
  assert.match(ask(other, 'signed_in'), /^401 /);
});

test('RULE-ACC-12: who has not signed up yet is not let in, even with a session', async (t) => {
  const { ask, signIn } = await place(t);
  assert.match(ask(signIn(nina), 'signed_in'), /^401 /);
});

test('BR-ACC-02, S03-8: a project without a role looks like one that does not exist', async (t) => {
  const { ask, signIn } = await place(t);
  const [tomIn, elenaIn, raviIn, meeraIn] = [tom, elena, ravi, meera].map((person) => signIn(person));
  const gone = ask(tomIn, 'chunk.save', 'NOPE');
  assert.match(gone, /^404 /);
  for (const feature of ['chunk.save', 'user.read', 'chunk.decide', 'user.update']) {
    assert.equal(ask(tomIn, feature, 'SDC'), gone);
    assert.equal(ask(elenaIn, feature, 'SIARAM'), gone);
    assert.equal(ask(raviIn, feature, 'SIARAM'), gone);
  }
  assert.equal(ask(tomIn, 'chunk.save', 'siaram'), gone);
  // A platform admin sees every project, but not one that does not exist.
  assert.equal(ask(meeraIn, 'chunk.save', 'OCP'), 'Platform admin');
  assert.equal(ask(meeraIn, 'chunk.save', 'NOPE'), gone);
});

test('RULE-ACC-05: a role in one project gives nothing in another', async (t) => {
  const { ask, signIn, giveRole } = await place(t);
  giveRole(tom, 'team_member', 2);
  const cookie = signIn(tom);
  assert.equal(ask(cookie, 'code.review', 'SIARAM'), 'Architect');
  assert.match(ask(cookie, 'code.review', 'SDC'), /^403 /);
});

test('RULE-ACC-25: an initiator counts in the projects of the own organization, and in no other', async (t) => {
  const { ask, signIn } = await place(t);
  const cookie = signIn(lena); // of AISMITH, the customer of SDC
  assert.equal(ask(cookie, 'user.invite', 'SDC'), 'Initiator');
  assert.match(ask(cookie, 'user.invite', 'SIARAM'), /^404 /);
  assert.match(ask(cookie, 'user.invite', 'OCP'), /^404 /);
  assert.equal(ask(cookie, 'user.invite'), 'Initiator');
  assert.match(ask(cookie, 'user.update'), /^403 /);
});

test('a role counts only where its scope says, also when a row says something else', async (t) => {
  const { ask, signIn, giveRole } = await place(t);
  giveRole(ravi, 'platform_admin', 1);
  giveRole(ravi, 'project_admin', null);
  giveRole(ravi, 'initiator', 1);
  const cookie = signIn(ravi);
  for (const project of ['SIARAM', 'SDC']) assert.match(ask(cookie, 'user.invite', project), /^404 /);
  assert.match(ask(cookie, 'user.invite'), /^403 /);
});

test('RULE-ACT-04: the entry names the first role that allowed the action', async (t) => {
  const { ask, signIn, takeRole, giveRole } = await place(t);
  const [rajeshIn, tomIn, elenaIn, meeraIn] = [rajesh, tom, elena, meera].map((person) => signIn(person));
  assert.equal(ask(rajeshIn, 'chunk.save', 'SIARAM'), 'Business analyst');
  assert.equal(ask(rajeshIn, 'chunk.save', 'SDC'), 'Project admin');
  assert.equal(ask(rajeshIn, 'user.invite', 'SIARAM'), 'Project admin');
  // Several reviewer roles: in the order of the list, not in which they were given.
  assert.equal(ask(tomIn, 'code.review', 'SIARAM'), 'Architect');
  takeRole(tom, 'architect');
  assert.equal(ask(tomIn, 'code.review', 'SIARAM'), 'Dev lead');
  takeRole(tom, 'dev_lead');
  assert.equal(ask(tomIn, 'chunk.save', 'SIARAM'), 'Team member');
  assert.equal(ask(elenaIn, 'chunk.decide', 'SDC'), 'Sponsor');
  assert.equal(ask(meeraIn, 'user.invite', 'SIARAM'), 'Platform admin');
  // Project admin before platform admin, for someone who is both.
  giveRole(rajesh, 'platform_admin', null);
  assert.equal(ask(rajeshIn, 'user.invite', 'SDC'), 'Project admin');
});

test('BR-ACC-05, RULE-ACC-07: being an admin is not enough for a decision', async (t) => {
  const { ask, signIn } = await place(t);
  for (const person of [meera, rajesh]) assert.match(ask(signIn(person), 'chunk.decide', 'SDC'), /^403 /);
});

test('BR-ACC-03: a refusal says which role is needed and who can help', async (t) => {
  const { ask, signIn, run } = await place(t);
  const [tomIn, rajeshIn, meeraIn, raviIn] = [tom, rajesh, meera, ravi].map((person) => signIn(person));
  assert.equal(
    ask(tomIn, 'user.read', 'SIARAM'),
    '403 This needs the role Project admin in this project. Ask a project admin.',
  );
  assert.equal(
    ask(tomIn, 'chunk.decide', 'SIARAM'),
    '403 This needs one of these roles in this project: Sponsor, Product owner. Ask a project admin.',
  );
  // Nobody changes their own roles (RULE-ACC-08).
  const another = '403 This needs the role QA in this project. Another admin can give it to you.';
  assert.equal(ask(rajeshIn, 'test.review', 'SDC'), another);
  assert.equal(ask(meeraIn, 'test.review', 'SDC'), another);
  assert.equal(ask(rajeshIn, 'user.update'), '403 Only a platform admin can do this. Ask one of them.');
  assert.equal(ask(raviIn, 'user.read'), '403 This needs the role Project admin in a project. Ask a project admin.');
  assert.equal(ask(raviIn, 'chunk.save'), '403 This needs a role in a project. Ask a project admin.');
  assert.equal(
    ask(rajeshIn, 'organization.finish_onboarding'),
    '403 This needs the role Initiator. Ask a platform admin.',
  );
  run('UPDATE role_feature_map SET is_active = 0');
  assert.equal(ask(tomIn, 'user.read', 'SIARAM'), '403 No role can do this at the moment. Ask a platform admin.');
});

test('a route without a project counts the roles in all projects', async (t) => {
  const { ask, signIn } = await place(t);
  assert.equal(ask(signIn(rajesh), 'user.read'), 'Project admin');
  assert.equal(ask(signIn(meera), 'user.read'), 'Platform admin');
  assert.match(ask(signIn(tom), 'user.read'), /^403 /);
  assert.match(ask(signIn(ravi), 'chunk.save'), /^403 /);
});

test('RULE-ACC-10: roles, and what they may do, are read with every request', async (t) => {
  const { ask, signIn, run, takeRole } = await place(t);
  const cookie = signIn(tom);
  assert.equal(ask(cookie, 'code.review', 'SIARAM'), 'Architect');
  run("UPDATE role_feature_map SET is_active = 0 WHERE role_id = (SELECT id FROM role WHERE code = 'architect')");
  assert.equal(ask(cookie, 'code.review', 'SIARAM'), 'Dev lead');
  run("UPDATE role SET is_active = 0 WHERE code = 'dev_lead'");
  assert.match(ask(cookie, 'code.review', 'SIARAM'), /^403 /);
  run("UPDATE feature SET is_active = 0 WHERE code = 'chunk.save'");
  assert.match(ask(cookie, 'chunk.save', 'SIARAM'), /^403 /);
  for (const role of ['architect', 'team_member']) takeRole(tom, role);
  assert.match(ask(cookie, 'chunk.save', 'SIARAM'), /^404 /);
});

test('a feature that no module declared is a mistake of the server, not a refusal', async (t) => {
  const { ask, signIn } = await place(t);
  assert.throws(() => ask(signIn(meera), 'user.raed'), /user\.raed/);
});

test('the check gives what an activity entry needs', async (t) => {
  const { check, signIn } = await place(t);
  const person = check({ cookie: signIn(elena), unattended: false }, 'chunk.decide', 'SDC');
  assert.deepEqual(person, { id: elena, name: 'Elena Rossi', role: 'Sponsor', session: 1 });
});

test('S05-2, S05-3: the routes of the contract answer 401, 403 and 404, and let the right person in', async (t) => {
  const { database, now, check, names, signIn } = await place(t);
  const lines = [];
  const contract = serverContract(DOCUMENTS, '02_design/04_user-access/02_contracts/api.yaml', 'sia');
  const answer = async ({ person }) => ({ data: person });
  const server = createServer({
    log: createLog({ write: (line) => lines.push(line), now }),
    health: {},
    address: 'https://sia.example.com',
    check,
    features: names,
    database,
    now,
    apis: [{ contract, handlers: { getAccount: answer, listProjectUsers: answer } }],
  });
  t.after(() => server.close());
  const get = async (url, cookie) => {
    const { statusCode, body } = await server.inject({ url: `/api/v1${url}`, headers: cookie ? { cookie } : {} });
    const { code, data } = JSON.parse(body);
    return [statusCode, code ?? data.role];
  };
  const [rajeshIn, tomIn, elenaIn] = [rajesh, tom, elena].map((person) => signIn(person));
  assert.deepEqual(await get('/account'), [401, 'not_signed_in']);
  assert.deepEqual(await get('/account', tomIn), [200, 'Own account']);
  assert.deepEqual(await get('/projects/SIARAM/users'), [401, 'not_signed_in']);
  assert.deepEqual(await get('/projects/SIARAM/users', tomIn), [403, 'not_allowed']);
  assert.deepEqual(await get('/projects/SIARAM/users', elenaIn), [404, 'not_found']);
  assert.deepEqual(await get('/projects/NOPE/users', elenaIn), [404, 'not_found']);
  assert.deepEqual(await get('/projects/SIARAM/users', rajeshIn), [200, 'Project admin']);
  assert.ok(!lines.join().includes(tomIn.split('=')[1])); // S06-4
});

test('a use of the session is noted with its time and its user', async (t) => {
  const { database, ask, signIn, later } = await place(t);
  const cookie = signIn(tom);
  later(5);
  ask(cookie, 'signed_in');
  const { changed_at, changed_by } = database.get('SELECT changed_at, changed_by FROM user_session');
  assert.deepEqual([changed_at, changed_by], ['2026-12-27T10:05:00Z', tom]);
});

test('AD-7: an empty project, and one that is found without its ids, never count as all projects', async (t) => {
  const { database, now, ask, signIn } = await place(t);
  const cookie = signIn(rajesh);
  assert.match(ask(cookie, 'user.read', ''), /^404 /);
  for (const wrong of [{}, { org_id: 1 }, { id: 1 }, { id: null, org_id: 1 }, { id: '1', org_id: 1 }]) {
    const options = { app: 'sia', database, now, activity: { declare() {} }, findProject: () => wrong };
    const { check } = accessService(options);
    assert.throws(() => check({ cookie }, 'user.read', 'NOPE'), /project.*id/, JSON.stringify(wrong));
  }
});

test('a refusal names only roles and features that are in use', async (t) => {
  const { ask, signIn, run } = await place(t);
  const cookie = signIn(tom);
  run("UPDATE role SET is_active = 0 WHERE code = 'sponsor'");
  assert.match(ask(cookie, 'chunk.decide', 'SIARAM'), /needs the role Product owner in this project/);
  run("UPDATE feature SET is_active = 0 WHERE code = 'chunk.decide'");
  assert.match(ask(cookie, 'chunk.decide', 'SIARAM'), /No role can do this/);
});
