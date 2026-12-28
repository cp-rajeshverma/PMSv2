// The routes of 01_project: who gets in, the request key, and the answer of the contract.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, form, PEOPLE, siaOf } from './place.mjs';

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
