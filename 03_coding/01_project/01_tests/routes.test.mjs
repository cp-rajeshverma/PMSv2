// The routes of 01_project: who gets in, the request key, and the answer of the contract.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, fitsList, form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const KEY = 'key-of-this-form-1';

test('S05-2, S05-3: only who has the feature creates a project', async (t) => {
  const { send, signIn, create, giveRole, projectId, all, person } = await siaOf(t);
  create({ code: 'OLD', title: 'Old' }, person(meera, 'Platform admin'));
  giveRole(rajesh, 'project_admin', projectId('OLD'));
  giveRole(tom, 'team_member', projectId('OLD'));
  const cookies = { rajesh: signIn(rajesh), tom: signIn(tom), paul: signIn(paul) };
  const before = all();
  const post = (cookie, key = KEY) => send('POST', '/projects', { body: form(), cookie, key });
  assert.equal((await post(undefined)).status, 401);
  for (const cookie of [cookies.tom, cookies.paul]) {
    const { status, body } = await post(cookie);
    assert.deepEqual([status, body.code], [403, 'not_allowed']);
  }
  assert.equal((await send('POST', '/projects', { body: form(), cookie: cookies.rajesh })).status, 400); // no key
  assert.deepEqual(all(), before);
  const { status, body } = await post(cookies.rajesh);
  assert.equal(status, 201);
  assert.ok(fits(body), JSON.stringify(fits.errors));
});

test('S03-8, BR-ACC-02: a project of another customer answers like one that does not exist', async (t) => {
  const { send, signIn, create, giveRole, projectId } = await siaOf(t);
  create({ customer: 'AISMITH' });
  create({ code: 'OTHER', title: 'Other', customer: 'RV Tech' });
  giveRole(elena, 'project_admin', projectId('SDC'));
  giveRole(paul, 'team_member', projectId('SDC'));
  const [elenaIn, paulIn, meeraIn] = [elena, paul, meera].map(signIn);
  const get = (code, cookie) => send('GET', `/projects/${code}`, { cookie });
  assert.equal((await get('SDC')).status, 401);
  assert.equal((await get('SDC', elenaIn)).body.data.code, 'SDC');
  assert.equal((await get('OTHER', meeraIn)).body.data.profile.customer, 'RV Tech');
  assert.equal((await get('SDC', paulIn)).status, 403);
  const [hidden, missing] = [await get('OTHER', elenaIn), await get('NOPE', elenaIn)];
  assert.equal(hidden.status, 404);
  const { request: _one, ...first } = hidden.body;
  const { request: _two, ...second } = missing.body;
  assert.deepEqual(first, second);
  assert.equal((await get('sdc', elenaIn)).status, 404);
});

test('S03-5: the same form sent twice makes one project, and gets the first answer', async (t) => {
  const { send, signIn, all } = await siaOf(t);
  const cookie = signIn(meera);
  const post = (body, key = KEY) => send('POST', '/projects', { body, cookie, key });
  const answers = await Promise.all([post(form()), post(form())]);
  assert.deepEqual(answers[0], answers[1]);
  assert.equal(answers[0].status, 201);
  const after = all();
  assert.equal((await post(form({ title: 'Changed' }))).body.code, 'request_key_used');
  assert.equal((await post(form(), 'key-of-another-form')).body.code, 'RULE-PRJ-01');
  assert.deepEqual(all(), after);
});

test('two people save the same title at the same time: one is told at the field', async (t) => {
  const { send, signIn, create, giveRole, projectId, database } = await siaOf(t);
  create({ code: 'OLD', title: 'Old' });
  giveRole(rajesh, 'project_admin', projectId('OLD'));
  const answers = await Promise.all(
    [meera, rajesh].map((id, index) =>
      send('POST', '/projects', { body: form({ code: ['ONE', 'TWO'][index] }), cookie: signIn(id), key: KEY }),
    ),
  );
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 422]);
  assert.equal(database.get('SELECT count(*) AS n FROM project').n, 2);
});

test('S03-2, RULE-PRJ-02, RULE-PRJ-04: the contract refuses wrong codes, long texts and unknown fields', async (t) => {
  const { send, signIn, all } = await siaOf(t);
  const cookie = signIn(meera);
  const before = all();
  const fieldsOf = async (body) => {
    const answer = await send('POST', '/projects', { body, cookie, key: KEY });
    assert.equal(answer.status, 400);
    return Object.keys(answer.body.fields);
  };
  for (const code of ['AB', 'ABCDEFG', 'abc', 'AB1', '']) assert.deepEqual(await fieldsOf(form({ code })), ['code']);
  assert.deepEqual(await fieldsOf(form({ title: 'x'.repeat(81) })), ['title']);
  assert.deepEqual(await fieldsOf(form({ description: 'x'.repeat(501) })), ['description']);
  assert.deepEqual(await fieldsOf(form({ org_id: 2 })), ['org_id']);
  assert.deepEqual(all(), before);
  const longest = form({ code: 'ABCDEF', title: 'x'.repeat(80), description: 'x'.repeat(500) });
  assert.equal((await send('POST', '/projects', { body: longest, cookie, key: KEY })).status, 201);
});

test('"Your account" shows the new project with the role in it', async (t) => {
  const { send, signIn } = await siaOf(t);
  const cookie = signIn(meera);
  await send('POST', '/projects', { body: form(), cookie, key: KEY });
  const { data } = (await send('GET', '/account', { cookie })).body;
  assert.deepEqual(data.projects, [
    { project: 'SDC', title: 'Software Development Center', roles: [{ role: 'project_admin', name: 'Project admin' }] },
  ]);
});

test('S06-4: the log of the server holds nothing of what was entered', async (t) => {
  const { send, signIn, lines } = await siaOf(t);
  const cookie = signIn(meera);
  await send('POST', '/projects', { body: form({ customer: 'Quite New' }), cookie, key: KEY });
  await send('POST', '/projects', { body: form({ customer: 'Quite New' }), cookie, key: `${KEY}2` });
  for (const text of ['Quite New', 'Software Development']) assert.ok(!lines.join('').includes(text), text);
});

test('the list needs a role in a project, and shows only projects with one', async (t) => {
  const { send, signIn, create, giveRole, projectId, access, change } = await siaOf(t);
  create({ customer: 'AISMITH' });
  create({ code: 'OTHER', title: 'Other', customer: 'RV Tech' });
  giveRole(elena, 'team_member', projectId('SDC'));
  assert.equal((await send('GET', '/projects')).status, 401);
  assert.equal((await send('GET', '/projects', { cookie: signIn(paul) })).status, 403);
  const cookie = signIn(elena);
  const { status, body } = await send('GET', '/projects', { cookie });
  assert.equal(status, 200);
  assert.ok(fitsList(body), JSON.stringify(fitsList.errors));
  assert.deepEqual(
    body.data.map(({ code, can }) => [code, can.open.ok]),
    [['SDC', false]],
  );
  assert.ok(!JSON.stringify(body).includes('Other'));
  // The list and the check of a single project always agree.
  for (const id of [meera, elena, paul]) {
    const ids = access.projectsOf(id, 'project.list');
    for (const [code, org_id] of [
      ['SDC', 2],
      ['OTHER', 3],
    ]) {
      const place = { id: projectId(code), org_id };
      assert.equal(ids === 'all' || ids.includes(place.id), access.mayUse(id, 'project.list', place));
    }
  }
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [elena]));
  assert.equal((await send('GET', '/projects', { cookie })).status, 403);
});

test('S11-4, S05-3: Project setup is for who may open or create a project, in the menu and on the server', async (t) => {
  const { send, signIn, create, giveRole, projectId, change } = await siaOf(t);
  create({ customer: 'AISMITH' });
  create({ code: 'OTHER', title: 'Other', customer: 'RV Tech' });
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  giveRole(rajesh, 'team_member', projectId('OTHER'));
  giveRole(elena, 'team_member', projectId('SDC'));
  giveRole(tom, 'architect', projectId('SDC'));
  giveRole(paul, 'initiator');
  const why = 'Ask a project admin to make a change, or to give you access.';
  const see = async (cookie) => {
    const { can } = (await send('GET', '/account', { cookie })).body;
    const { status, body } = await send('GET', '/projects?for_setup=true', { cookie });
    assert.equal(can.setup.ok, status === 200); // the menu hides nothing that the server gives
    return [status, can.setup.why, body.code ?? body.data.map(({ code }) => code)];
  };
  assert.deepEqual(await see(signIn(meera)), [200, undefined, ['SDC', 'OTHER']]);
  const rajeshIn = signIn(rajesh);
  assert.deepEqual(await see(rajeshIn), [200, undefined, ['SDC', 'OTHER']]);
  for (const id of [elena, tom, paul]) assert.deepEqual(await see(signIn(id)), [403, why, 'not_allowed']);
  const team = { cookie: `__Host-sia_session=${String(elena).repeat(43)}` };
  assert.equal((await send('GET', '/projects?for_setup=true', team)).body.message, why);
  // Other pages will need the list without setup.
  for (const query of ['', '?for_setup=false'])
    assert.equal((await send('GET', `/projects${query}`, team)).status, 200);
  assert.equal((await send('GET', '/projects?for_setup=1', team)).status, 400);
  // A role that was taken away counts at once.
  change((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id = 1', [rajesh]),
  );
  assert.deepEqual(await see(rajeshIn), [403, why, 'not_allowed']);
  // Whoever may only create a project needs the page too. What a role may do is data.
  change((transaction) =>
    transaction.run(
      `INSERT INTO role_feature_map (org_id, role_id, feature_id, created_at, changed_at)
       SELECT 1, r.id, f.id, 'x', 'x' FROM role r, feature f WHERE r.code = 'architect' AND f.code = 'project.create'`,
    ),
  );
  assert.deepEqual(await see(`__Host-sia_session=${String(tom).repeat(43)}`), [200, undefined, ['SDC']]);
});

test('S03-7: the list has 100 rows if nothing else is asked, and refuses more than 500', async (t) => {
  const { send, signIn, change } = await siaOf(t);
  change((transaction) => {
    const numbers = `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 101)`;
    transaction.run(
      `INSERT INTO project (org_id, code, title_key, status, created_at, changed_at)
       ${numbers} SELECT 1, 'AA' || char(65 + i / 26, 65 + i % 26), 't' || i, 'draft', 'x', 'x' FROM n`,
    );
    transaction.run(
      `INSERT INTO project_revision (org_id, project_id, number, title, created_at, changed_at, changed_by)
       SELECT 1, id, 1, title_key, 'x', '2026-12-27T10:00:00Z', 1 FROM project`,
    );
  });
  const cookie = signIn(meera);
  const list = (query) => send('GET', `/projects${query}`, { cookie });
  const { body } = await list('');
  assert.deepEqual([body.data.length, body.more], [100, true]);
  assert.equal((await list('?limit=500')).body.data.length, 101);
  for (const query of ['?limit=501', '?limit=0', '?limit=1.5', '?status=deleted', '?customer=2'])
    assert.equal((await list(query)).status, 400, query);
});

test('saving: only in a project with the role, and with the answers of the contract', async (t) => {
  const { send, signIn, create, giveRole, projectId, all } = await siaOf(t);
  create({ customer: 'AISMITH' });
  create({ code: 'OTHER', title: 'Other', customer: 'RV Tech' });
  giveRole(elena, 'project_admin', projectId('SDC'));
  giveRole(paul, 'team_member', projectId('SDC'));
  const [elenaIn, paulIn, meeraIn] = [elena, paul, meera].map(signIn);
  const body = { version: 1, save: 'update', profile: form({ title: 'New', customer: 'AISMITH' }).profile };
  const put = (code, cookie, changes = {}) =>
    send('PUT', `/projects/${code}`, { cookie, body: { ...body, ...changes } });
  const before = all();
  assert.equal((await put('SDC')).status, 401);
  assert.equal((await put('SDC', paulIn)).status, 403);
  const [hidden, missing] = [await put('OTHER', elenaIn), await put('NOPE', elenaIn)];
  assert.equal(hidden.status, 404);
  assert.deepEqual({ ...hidden.body, request: '' }, { ...missing.body, request: '' });
  const { code: _code, ...wrong } = form();
  for (const changes of [
    { version: 0 },
    { version: '1' },
    { version: undefined },
    { save: 'draft' },
    { save: undefined },
    { code: 'NEW' }, // RULE-PRJ-03
    { profile: { ...wrong.profile, org_id: 3 } },
    { profile: { ...wrong.profile, title: undefined } },
  ])
    assert.equal((await put('SDC', elenaIn, changes)).status, 400, JSON.stringify(changes));
  assert.deepEqual(all(), before);

  const saved = await put('SDC', elenaIn);
  assert.equal(saved.status, 200);
  assert.ok(fits(saved.body), JSON.stringify(fits.errors));
  const late = await put('SDC', meeraIn);
  assert.equal(late.status, 409);
  assert.deepEqual(late.body.changed, { at: '2026-12-27T10:00:00Z', by: 'Elena Rossi' });
});

test('two people save at the same time: one is saved, the other is told', async (t) => {
  const { send, signIn, create, giveRole, projectId, database } = await siaOf(t);
  create();
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  const answers = await Promise.all(
    [meera, rajesh].map((id) =>
      send('PUT', '/projects/SDC', {
        cookie: signIn(id),
        body: { version: 1, save: 'revision', profile: form({ title: `Of ${id}` }).profile },
      }),
    ),
  );
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  assert.equal(database.get('SELECT count(*) AS n FROM project_revision').n, 2);
});

test('S06-4: a refused save leaves nothing of its text in the log of the server', async (t) => {
  const { send, signIn, create, lines } = await siaOf(t);
  create();
  const profile = form({ title: 'Secret title', customer: 'Quite New' }).profile;
  const put = () =>
    send('PUT', '/projects/SDC', { cookie: signIn(meera), body: { version: 2, save: 'update', profile } });
  assert.equal((await put()).status, 409);
  for (const text of ['Secret title', 'Quite New']) assert.ok(!lines.join('').includes(text), text);
});

test('the contract holds the texts for a missing title and a wrong code, others stay general', async (t) => {
  const { send, signIn, create } = await siaOf(t);
  const cookie = signIn(meera);
  const fieldsOf = async (given) =>
    (await send('POST', '/projects', { body: form(given), cookie, key: KEY })).body.fields;
  const title = 'Give your idea a title.';
  const code = 'Enter three to six letters.';
  assert.deepEqual(await fieldsOf({ title: '', code: '' }), { title, code });
  for (const wrong of ['AB', 'ABCDEFG', 'abc', 'AB1']) assert.deepEqual(await fieldsOf({ code: wrong }), { code });
  assert.deepEqual(await fieldsOf({ title: undefined, code: 7, customer: 7 }), {
    ...{ title, code: 'Enter three to six letters.' },
    customer: 'This is not filled in correctly.',
  });
  assert.deepEqual(await fieldsOf({ title: 'x'.repeat(81) }), { title: 'Enter at most 80 characters.' });
  create();
  const body = { version: 1, save: 'update', profile: form({ title: '' }).profile };
  assert.deepEqual((await send('PUT', '/projects/SDC', { cookie, body })).body.fields, { title });
});

test('a page of somebody else is refused before anything else, and nothing is changed', async (t) => {
  const { send, signIn, create, giveRole, projectId, all, lines } = await siaOf(t);
  create({ customer: 'AISMITH' });
  giveRole(elena, 'project_admin', projectId('SDC'));
  const [elenaIn, paulIn, meeraIn] = [elena, paul, meera].map(signIn);
  const page = 'elena-rossi';
  const before = all();
  const body = { version: 1, save: 'update', profile: form({ title: 'Of Elena', customer: 'AISMITH' }).profile };
  const requests = [
    ['GET', '/account', {}],
    ['GET', '/projects', {}],
    ['GET', '/projects/SDC', {}],
    ['GET', '/projects/NOPE', {}],
    ['PUT', '/projects/SDC', { body }],
    ['POST', '/projects', { body: form({ code: 'NEW', title: 'New' }), key: KEY }],
    ['POST', '/account/sign-out-elsewhere', {}],
    ['DELETE', '/session', {}],
    ['POST', '/session', { body: { email: 'elena-rossi@x.example', password: 'x' } }],
  ];
  for (const [method, url, more] of requests) {
    for (const cookie of [paulIn, meeraIn]) {
      const answer = await send(method, url, { ...more, cookie, page });
      assert.deepEqual([answer.status, answer.body.code], [409, 'other_person'], `${method} ${url}`);
      assert.equal(answer.set, undefined);
      assert.doesNotMatch(JSON.stringify(answer.body), /Meera|Paul/); // the page does not say who it is
    }
  }
  assert.deepEqual(all(), before);
  // The right person, a page that names nobody yet, and somebody whose session ended.
  assert.equal((await send('GET', '/projects/SDC', { cookie: elenaIn, page })).status, 200);
  assert.equal((await send('GET', '/projects/SDC', { cookie: elenaIn })).status, 200);
  assert.equal((await send('GET', '/projects/SDC', { page })).status, 401);
  assert.equal((await send('PUT', '/projects/SDC', { body, cookie: elenaIn, page })).status, 200);
  assert.equal((await send('DELETE', '/session', { cookie: elenaIn, page })).status, 200);
  assert.equal((await send('DELETE', '/session', { cookie: elenaIn, page })).status, 200); // a repeat
  assert.ok(!lines.join('').includes(page)); // S06-4
});
