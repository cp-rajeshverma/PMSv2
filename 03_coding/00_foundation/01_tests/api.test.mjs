// The API frame, tried with the approved contract of 04_user-access, an invented person and the real database.
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { readContracts, serverContract } from '../02_code/contract-files.mjs';
import { findScripts, openDatabase } from '../02_code/packages/database.mjs';
import { inputCheck, wrongInput } from '../02_code/packages/input.mjs';
import { createLog } from '../02_code/packages/log.mjs';
import { Refusal } from '../02_code/packages/refusal.mjs';
import { createServer } from '../02_code/packages/server.mjs';
import { folderWith } from './folder.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const DOCUMENTS = readContracts(ROOT);
const ACCESS = '02_design/04_user-access/02_contracts/api.yaml';
const { schemas } = DOCUMENTS.get('02_design/00_foundation/05_contracts/common.yaml').components;
const ajv = new Ajv({ strict: false });
ajv.addSchema({ $id: 'common', components: { schemas } });
const fitsError = ajv.compile({ $ref: 'common#/components/schemas/Error' });

const ADDRESS = 'https://sia.example.com';
const NINA = { id: 7, name: 'Nina Park', role: 'platform_admin' };
const KEY = 'key-of-this-form-1';
const THING = {
  module: '99_test',
  number: 1,
  name: '001_test.sql',
  sql: 'CREATE TABLE test_thing (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE) STRICT;',
};
const INVITATION = {
  email: 'ana@example.com',
  name: 'Ana Ruiz',
  organization: 'rv-tech',
  projects: [{ project: 'SIARAM', roles: ['team_member'] }],
};

const contract = serverContract(DOCUMENTS, ACCESS, 'sia');
const FEATURES = [...new Set(Object.values(contract.operations).map(({ feature }) => feature))];
/** Only these routes, or with changes to them. */
const only = (operations) => ({ ...contract, operations });

/** A server with the given handlers. check: by default everybody is Nina. */
async function place(t, handlers = {}, changes = {}) {
  let database;
  let server;
  t.after(async () => {
    await server?.close();
    database?.close();
  });
  const clock = { time: new Date('2026-12-27T10:00:00Z') };
  const now = () => clock.time;
  const lines = [];
  const log = createLog({ write: (line) => lines.push(JSON.parse(line)), now });
  const root = folderWith(t, { 'backup/.keep': '' });
  database = await openDatabase({
    app: 'sia',
    file: join(root, 'sia.db'),
    backupFolder: join(root, 'backup'),
    scripts: [...findScripts({ root: resolve(ROOT, '03_coding'), app: 'sia' }), THING],
    now,
    log,
  });
  const start = (more = {}) =>
    createServer({
      log,
      health: {},
      address: ADDRESS,
      check: () => NINA,
      database,
      now,
      apis: [{ contract, handlers }],
      features: FEATURES,
      ...changes,
      ...more,
    });
  server = start();
  const send = async (method, url, { body, headers, ...more } = {}) => {
    const all = { ...(method === 'GET' ? {} : { origin: ADDRESS }), ...headers };
    const answer = await server.inject({
      method,
      url: `/api/v1${url}`,
      headers: Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined)),
      ...(body === undefined ? {} : { payload: body }),
      ...more,
    });
    return { status: answer.statusCode, body: answer.json(), text: answer.body };
  };
  const things = () => database.all('SELECT name FROM test_thing ORDER BY id').map((row) => row.name);
  const keys = () => database.all('SELECT * FROM request_key ORDER BY id').map((row) => ({ ...row }));
  return { database, server, start, clock, lines, send, things, keys };
}

/** Saves a thing with the name of the invited person, as a module would. */
const inviting =
  (calls = [], before = async () => {}) =>
  async ({ person, body, change }) => {
    calls.push(body.name);
    await before(calls.length);
    change((transaction) => {
      transaction.run('INSERT INTO test_thing (name) VALUES (?)', [body.name]);
      transaction.entryWritten();
      return { data: { name: body.name, by: person.name } };
    });
  };
const invite = (frame, { key = KEY, ...changes } = {}) =>
  frame.send('POST', '/invitations', { headers: { 'request-key': key }, body: { ...INVITATION, ...changes } });

function assertError(answer, status, code) {
  assert.equal(answer.status, status, answer.text);
  assert.equal(answer.body.code, code);
  assert.ok(fitsError(answer.body), JSON.stringify(fitsError.errors));
}

test('S03-2: a handler gets the person and the checked input as plain values, and the contract gives the status', async (t) => {
  let given;
  const frame = await place(t, {
    saveUserRoles: async (input) => {
      given = input;
      return { data: 'saved' };
    },
    forgotPassword: async () => ({ data: { done: true } }),
  });
  const body = { version: 3, projects: [{ project: 'SIARAM', roles: ['team_member', 'qa'] }] };
  const saved = await frame.send('PUT', '/users/ana-ruiz/roles', { body });
  assert.deepEqual([saved.status, saved.body], [200, { data: 'saved' }]);
  assert.deepEqual(given.person, NINA);
  assert.deepEqual(given.body, body);
  assert.deepEqual({ ...given.path }, { user: 'ana-ruiz' });
  const asked = await frame.send('POST', '/password-requests', { body: { email: 'ana@example.com' } });
  assert.equal(asked.status, 202);
});

test('S03-2: what lies deep in the content is named with its whole path, so two of the same name are two', () => {
  const rates = { type: 'object', properties: { input: { type: 'string', 'x-text': 'Enter a price.' } } };
  const price = { type: 'object', properties: { rates, long: { type: 'object', properties: { rates } } } };
  const check = inputCheck({ schema: { type: 'object', properties: { price } }, httpPart: 'body' });
  const { error } = check({ price: { rates: { input: 1 }, long: { rates: { input: 2 } } } });
  const text = 'Enter a price.';
  assert.deepEqual(wrongInput({ validation: error, validationContext: 'body' }).more.fields, {
    ...{ 'price.rates.input': text, 'price.long.rates.input': text },
  });
});

test('S03-2: unknown fields are refused, everywhere', async (t) => {
  const frame = await place(t, { inviteUser: inviting(), listUsers: async () => ({ data: [] }) });
  const more = await invite(frame, { admin: true });
  assertError(more, 400, 'wrong_input');
  assert.deepEqual(Object.keys(more.body.fields), ['admin']);
  const deep = await invite(frame, { projects: [{ ...INVITATION.projects[0], admin: true }] });
  assert.deepEqual(Object.keys(deep.body.fields), ['projects.0.admin']);
  const query = await frame.send('GET', '/users?limit=5&limits=6');
  assert.deepEqual(Object.keys(query.body.fields), ['limits']);
  assert.deepEqual(frame.things(), []);
});

test('S03-2: a value of another type is refused and not turned into the wanted one', async (t) => {
  const frame = await place(t, { deactivateUser: async () => ({ data: {} }) });
  for (const version of ['3', true, null, 1.5, 0, [3]]) {
    const answer = await frame.send('POST', '/users/ana-ruiz/deactivate', { body: { version } });
    assertError(answer, 400, 'wrong_input');
    assert.deepEqual(Object.keys(answer.body.fields), ['version']);
  }
  assert.equal((await frame.send('POST', '/users/ana-ruiz/deactivate', { body: { version: 3 } })).status, 200);
});

test('S03-7: a number in an address is digits only, and a default comes from the contract', async (t) => {
  const limits = [];
  const frame = await place(t, {
    listUsers: async ({ query }) => {
      limits.push(query.limit);
      return { data: [] };
    },
  });
  for (const limit of ['1e2', '0x10', '%205', '', '5.0', '501', '0', '5&limit=6', 'all']) {
    assertError(await frame.send('GET', `/users?limit=${limit}`), 400, 'wrong_input');
  }
  await frame.send('GET', '/users?limit=500');
  await frame.send('GET', '/users');
  assert.deepEqual(limits, [500, 100]);
});

test('every wrong field is named at once, in plain words', async (t) => {
  const frame = await place(t, { inviteUser: inviting() });
  const answer = await invite(frame, { email: 'nobody', name: 'x'.repeat(81), projects: [{ project: 'SIARAM' }] });
  assertError(answer, 400, 'wrong_input');
  const names = ['email', 'name', 'projects.0.roles'];
  assert.deepEqual(Object.keys(answer.body.fields).sort(), names);
  assert.match(answer.body.fields.name, /80/);
  assert.doesNotMatch(JSON.stringify(answer.body.fields), /must|pattern|property/);
});

test('every wrong field is named, also next to a long text', async (t) => {
  const frame = await place(t, { inviteUser: inviting() });
  const answer = await invite(frame, { email: 'x'.repeat(5000), name: '', organization: 'RV' });
  assert.deepEqual(Object.keys(answer.body.fields).sort(), ['email', 'name', 'organization']);
});

test('content that cannot be read, or that the route does not expect, is wrong input', async (t) => {
  const frame = await place(t, { inviteUser: inviting(), signOutElsewhere: async () => ({ data: {} }) });
  const post = (payload, type) =>
    frame.send('POST', '/invitations', { payload, headers: { 'request-key': KEY, 'content-type': type } });
  assertError(await post('{', 'application/json'), 400, 'wrong_input');
  assertError(await post('a=1', 'application/x-www-form-urlencoded'), 400, 'wrong_input');
  assertError(await post(JSON.stringify('x'.repeat(2_000_000)), 'application/json'), 400, 'wrong_input');
  assertError(await post('{"__proto__": {"a": 1}}', 'application/json'), 400, 'wrong_input');
  assertError(await frame.send('POST', '/invitations', { headers: { 'request-key': KEY } }), 400, 'wrong_input');
  assertError(await frame.send('POST', '/account/sign-out-elsewhere', { body: { a: 1 } }), 400, 'wrong_input');
  assert.equal((await frame.send('POST', '/account/sign-out-elsewhere')).status, 200);
});

test('S08: one request with a very long list does not hold up the server', async (t) => {
  const frame = await place(t, { inviteUser: inviting() });
  const roles = Array.from({ length: 120_000 }, (_, index) => index);
  const started = performance.now();
  assertError(await invite(frame, { projects: [{ project: 'SIARAM', roles }] }), 400, 'wrong_input');
  assert.ok(performance.now() - started < 1500, `${performance.now() - started} ms`);
});

test('S08: a long text that is slow to compare, or many small lists, do not hold up the server', async (t) => {
  const frame = await place(t, { forgotPassword: async () => ({ data: {} }), inviteUser: inviting() });
  const started = performance.now();
  const email = `${'@.'.repeat(4000)} `;
  const long = await frame.send('POST', '/password-requests', { body: { email } });
  assertError(long, 400, 'wrong_input');
  assert.deepEqual(Object.keys(long.body.fields), ['email']);
  for (let count = 0; count < 20; count += 1) {
    await frame.send('POST', '/password-requests', { body: { email: `${'@.'.repeat(499)} ` } });
  }
  const roles = Array.from({ length: 900 }, (_, index) => index);
  const projects = Array.from({ length: 200 }, () => ({ project: 'SIARAM', roles }));
  assertError(await invite(frame, { projects }), 400, 'wrong_input');
  assert.ok(performance.now() - started < 600, `${performance.now() - started} ms`);
});

test('content that is nested very deeply is wrong input, not a mistake of the server', async (t) => {
  const frame = await place(t, { forgotPassword: async () => ({ data: {} }) });
  const payload = `${'{"a":'.repeat(100_000)}1${'}'.repeat(100_000)}`;
  const headers = { 'content-type': 'application/json' };
  assertError(await frame.send('POST', '/password-requests', { payload, headers }), 400, 'wrong_input');
});

test('S03-8: an address that does not exist, or whose parts have a wrong form, is not found', async (t) => {
  const frame = await place(t, { getUser: async () => ({ data: {} }) });
  assertError(await frame.send('GET', '/nothing'), 404, 'not_found');
  assertError(await frame.send('POST', '/users/ana-ruiz'), 404, 'not_found');
  assertError(await frame.send('GET', '/users/ANA'), 404, 'not_found');
  assertError(await frame.send('GET', `/users/${'a'.repeat(200)}`), 404, 'not_found');
  assertError(await frame.send('GET', '/users/%ff'), 404, 'not_found');
  assertError(await frame.send('GET', '/account'), 404, 'not_found'); // in the contract, but not built yet
});

test('S06-6: every refusal has one form, with the number that is in the log', async (t) => {
  let refusal;
  const frame = await place(t, {
    getUser: async () => {
      throw refusal;
    },
  });
  const changed = { at: '2026-12-27T09:00:00Z', by: 'Meera Shah' };
  const cases = [
    [new Refusal(403, 'not_allowed', 'Only a platform admin can do this.')],
    [new Refusal(404, 'not_found', 'This person does not exist, or you cannot see them.')],
    [new Refusal(409, 'changed', 'Meera Shah changed this person.', { changed }), { changed }],
    [new Refusal(422, 'RULE-ACC-09', 'Name another one first.', { fields: { a: 'b' } }), { fields: { a: 'b' } }],
    [new Refusal(503, 'not_available', 'The folders cannot be reached.')],
  ];
  for (const [error, more = {}] of cases) {
    refusal = error;
    const answer = await frame.send('GET', '/users/ana-ruiz');
    assertError(answer, error.status, error.code);
    const { request } = frame.lines.at(-1);
    assert.deepEqual(answer.body, { code: error.code, message: error.message, ...more, request });
  }
  assert.ok(!frame.lines.some((line) => line.event === 'request_failed')); // nothing for a technician
  assert.throws(() => new Refusal(500, 'x', 'y'), /500/);
});

test('S02-6, S05-8: a mistake of the server shows nothing from inside, and the log has all of it', async (t) => {
  let error;
  const frame = await place(t, {
    getUser: async () => {
      throw error;
    },
    getAccount: async () => undefined,
  });
  const withStatus = Object.assign(new Error('private detail'), { statusCode: 400, code: 'X' });
  for (error of [new Error('private detail'), withStatus, 'private detail', undefined]) {
    const answer = await frame.send('GET', '/users/ana-ruiz');
    assertError(answer, 500, 'failed');
    assert.doesNotMatch(answer.text, /private|stack|Error/);
    const line = frame.lines.filter((one) => one.event === 'request_failed').at(-1);
    assert.equal(line.request, answer.body.request);
    if (error) assert.match(line.error, /private detail/);
  }
  assertError(await frame.send('GET', '/account'), 500, 'failed'); // a handler that gives nothing
});

test('S05-1: a route without a feature or without a schema stops the start', async (t) => {
  const handlers = { listUsers: async () => ({}) };
  const frame = await place(t, handlers);
  const { listUsers, inviteUser: inviteRoute } = contract.operations;
  const startWith = (operation) => () =>
    frame.start({ apis: [{ contract: only({ listUsers: operation }), handlers }] });
  for (const feature of [undefined, '', 'user', 'platform_admin', ['user.read'], 'user.read, everyone']) {
    assert.throws(startWith({ ...listUsers, feature }), /S05-1.*users/, String(feature));
  }
  assert.throws(startWith({ ...listUsers, query: undefined }), /schema/);
  assert.throws(startWith({ ...inviteRoute, body: undefined }), /schema/);
  assert.throws(startWith({ ...inviteRoute, feature: 'everyone' }), /person/);
  assert.throws(() => frame.server.get('/by-hand', async () => ({})), /S05-1/);
  // The feature is checked in the project that is called "code" in the address. With another name it would be in none.
  for (const address of ['/api/v1/projects/:project/users', '/api/v1/projects/:codes']) {
    assert.throws(startWith({ ...listUsers, address }), /AD-7.*:code/, address);
  }
});

test('ADR-005: code for a route that is in no contract stops the start', async (t) => {
  await assert.rejects(place(t, { listUsres: async () => ({}) }), /listUsres/);
});

test('until 04_user-access is there, a route that needs a person answers 401', async (t) => {
  const done = async () => ({ data: {} });
  const calls = [];
  const frame = await place(
    t,
    { getAccount: done, listUsers: done, inviteUser: inviting(calls), signOut: done },
    { check: undefined },
  );
  for (const url of ['/account', '/users', '/users?limit=x'])
    assertError(await frame.send('GET', url), 401, 'not_signed_in');
  assertError(await invite(frame, { wrong: 1 }), 401, 'not_signed_in');
  assert.deepEqual(calls, []);
  assert.equal((await frame.send('DELETE', '/session')).status, 200); // everyone
});

test('S05-2: the check is asked for every route except "everyone", with feature and project', async (t) => {
  const asked = [];
  const done = async ({ person }) => ({ data: person });
  const check = async (...given) => {
    asked.push(given);
    if (given[2] === 'SECRET') throw new Refusal(404, 'not_found', 'This project does not exist.');
    return NINA;
  };
  const frame = await place(t, { getAccount: done, listProjectUsers: done, signOut: done }, { check });
  const headers = { cookie: 'sia_session=abc', unattended: '1' };
  assert.deepEqual((await frame.send('GET', '/account', { headers })).body, { data: NINA });
  await frame.send('GET', '/projects/SIARAM/users', { headers: { 'page-person': 'nina-park' } });
  assertError(await frame.send('GET', '/projects/SECRET/users'), 404, 'not_found');
  assert.deepEqual((await frame.send('DELETE', '/session')).body, { data: null });
  assert.deepEqual(asked, [
    [{ cookie: 'sia_session=abc', unattended: true, page: undefined }, 'signed_in', undefined],
    [{ cookie: undefined, unattended: false, page: 'nina-park' }, 'user.read', 'SIARAM'],
    [{ cookie: undefined, unattended: false, page: undefined }, 'user.read', 'SECRET'],
  ]);
});

test('AD-7: a check that gives no person lets nobody in', async (t) => {
  let called = false;
  const getAccount = async () => {
    called = true;
    return {};
  };
  const frame = await place(t, { getAccount }, { check: async () => undefined });
  assertError(await frame.send('GET', '/account'), 500, 'failed');
  assert.equal(called, false);
});

test('AD-7: a request that changes something must come from the own address, reading need not', async (t) => {
  let changes = 0;
  const change = async () => {
    changes += 1;
    return { data: {} };
  };
  const frame = await place(t, { signOut: change, deactivateUser: change, getAccount: async () => ({ data: {} }) });
  const others = [
    'https://ram.example.com',
    'http://sia.example.com',
    `${ADDRESS}:8443`,
    `${ADDRESS}.evil.com`,
    'null',
    '',
  ];
  for (const origin of [...others, undefined]) {
    const headers = { origin };
    assertError(await frame.send('DELETE', '/session', { headers }), 403, 'wrong_origin');
    const block = await frame.send('POST', '/users/ana-ruiz/deactivate', { headers, body: { version: 1 } });
    assertError(block, 403, 'wrong_origin');
    assert.equal((await frame.send('GET', '/account', { headers })).status, 200);
  }
  assert.equal(changes, 0);
  assert.equal((await frame.send('DELETE', '/session')).status, 200);
});

test('S03-5: a repeat with the same key gets the first answer and changes nothing', async (t) => {
  const calls = [];
  const frame = await place(t, { inviteUser: inviting(calls) });
  const first = await invite(frame);
  assert.deepEqual([first.status, first.body], [201, { data: { name: 'Ana Ruiz', by: 'Nina Park' } }]);
  const second = await invite(frame);
  assert.deepEqual([second.status, second.text], [201, first.text]);
  assert.deepEqual(calls, ['Ana Ruiz']);
  assert.deepEqual(frame.things(), ['Ana Ruiz']);
  const [{ id, content_hash, ...row }] = frame.keys();
  assert.deepEqual(row, {
    user_id: 7,
    request_key: KEY,
    route: 'inviteUser',
    status: 201,
    answer: first.text,
    created_at: '2026-12-27T10:00:00Z',
  });
});

test('S03-5: the same key twice at the same time makes one change, and both get the first answer', async (t) => {
  const { promise: bothInside, resolve: letGo } = Promise.withResolvers();
  const before = async (number) => {
    if (number === 2) letGo();
    await bothInside;
  };
  const calls = [];
  const frame = await place(t, { inviteUser: inviting(calls, before) });
  const answers = await Promise.all([invite(frame), invite(frame)]);
  assert.equal(calls.length, 2); // both had passed the first look
  assert.deepEqual(
    answers.map(({ status }) => status),
    [201, 201],
  );
  assert.equal(answers[0].text, answers[1].text);
  assert.deepEqual(frame.things(), ['Ana Ruiz']);
  assert.equal(frame.keys().length, 1);
});

test('S03-5: the same key with other content is refused, also at the same time or at another address', async (t) => {
  const { promise: bothInside, resolve: letGo } = Promise.withResolvers();
  const frame = await place(t, {
    inviteUser: inviting([], async (number) => {
      if (number === 2) letGo();
      await bothInside;
    }),
  });
  const answers = await Promise.all([invite(frame), invite(frame, { name: 'Ben Ode' })]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 422]);
  assertError(
    answers.find(({ status }) => status === 422),
    422,
    'request_key_used',
  );
  assertError(await invite(frame, { name: 'Cleo Ray' }), 422, 'request_key_used');
  assert.equal(frame.things().length, 1);
  frame.database.housekeeping((transaction) => transaction.run("UPDATE request_key SET route = 'createProject'"));
  assertError(await invite(frame, { name: frame.things()[0] }), 422, 'request_key_used');
});

test('S03-5: the same key and content in another project is refused, and not answered with the first project', async (t) => {
  const runs = serverContract(DOCUMENTS, '02_design/02_run/02_contracts/api.yaml', 'sia');
  const features = Object.values(runs.operations).map(({ feature }) => feature);
  const startRun = async ({ path, change }) =>
    change((transaction) => {
      transaction.run('INSERT INTO test_thing (name) VALUES (?)', [path.code]);
      transaction.entryWritten();
      return { data: { project: path.code } };
    });
  const frame = await place(t, {}, { features, apis: [{ contract: runs, handlers: { startRun } }] });
  const startIn = (code) =>
    frame.send('POST', `/projects/${code}/runs`, {
      headers: { 'request-key': KEY },
      body: { purpose: 'Shorter chunks', replaces: null },
    });
  assert.equal((await startIn('AAA')).status, 201);
  assertError(await startIn('BBB'), 422, 'request_key_used');
  assert.deepEqual(frame.things(), ['AAA']);
  assert.equal(frame.keys().length, 1);
});

test('S03-5: a handler that saves twice with one key fails, and only the first is saved', async (t) => {
  const frame = await place(t, {
    inviteUser: async ({ change }) => {
      for (const name of ['one', 'two']) {
        change((transaction) => {
          transaction.run('INSERT INTO test_thing (name) VALUES (?)', [name]);
          transaction.entryWritten();
          return { data: name };
        });
      }
    },
  });
  assertError(await invite(frame), 500, 'failed');
  assert.match(frame.lines.find((line) => line.event === 'request_failed').error, /only once/);
  assert.deepEqual(frame.things(), ['one']);
  assert.equal(frame.keys().length, 1);
});

test('S03-5: a key belongs to one person', async (t) => {
  let person = NINA;
  const frame = await place(t, { inviteUser: inviting() }, { check: () => person });
  await invite(frame);
  person = { ...NINA, id: 8 };
  assert.equal((await invite(frame, { name: 'Ben Ode' })).status, 201);
  assert.deepEqual(frame.things(), ['Ana Ruiz', 'Ben Ode']);
});

test('S05-2: a person who lost the role does not get the first answer again', async (t) => {
  let allowed = true;
  const check = () => {
    if (!allowed) throw new Refusal(403, 'not_allowed', 'No.');
    return NINA;
  };
  const frame = await place(t, { inviteUser: inviting() }, { check });
  await invite(frame);
  allowed = false;
  assertError(await invite(frame), 403, 'not_allowed');
});

test('S03-5: a refused or failed attempt stores nothing, so the corrected form can use the same key', async (t) => {
  let error = new Refusal(422, 'RULE-ACC-04', 'No.');
  const frame = await place(t, {
    inviteUser: async ({ body, change }) =>
      change((transaction) => {
        transaction.run('INSERT INTO test_thing (name) VALUES (?)', [body.name]);
        transaction.entryWritten();
        if (error) throw error;
        return { data: body.name };
      }),
  });
  assertError(await invite(frame), 422, 'RULE-ACC-04');
  error = new Error('broken');
  assertError(await invite(frame), 500, 'failed');
  assert.deepEqual([frame.things(), frame.keys()], [[], []]);
  error = undefined;
  assert.equal((await invite(frame, { name: 'Ben Ode' })).status, 201);
});

test('AD-8, S03-5: change and key are one transaction', async (t) => {
  let withEntry = false;
  let answer = { data: 1 };
  const frame = await place(t, {
    inviteUser: async ({ body, change }) =>
      change((transaction) => {
        transaction.run('INSERT INTO test_thing (name) VALUES (?)', [body.name]);
        if (withEntry) transaction.entryWritten();
        return answer;
      }),
  });
  assertError(await invite(frame), 500, 'failed');
  withEntry = true;
  for (answer of [undefined, Promise.resolve({ data: 1 })]) assertError(await invite(frame), 500, 'failed');
  assert.deepEqual([frame.things(), frame.keys()], [[], []]);
});

test('S03-5: a route with a key that does not save with it fails loudly', async (t) => {
  const frame = await place(t, { inviteUser: async () => ({ data: {} }) });
  assertError(await invite(frame), 500, 'failed');
  assert.match(frame.lines.find((line) => line.event === 'request_failed').error, /invite/);
});

test('S02-6: an error after the change is in the log, and a repeat gets the first answer', async (t) => {
  const save = inviting();
  const frame = await place(t, {
    inviteUser: async (input) => {
      await save(input);
      throw new Error('later');
    },
  });
  assertError(await invite(frame), 500, 'failed');
  assert.equal((await invite(frame)).status, 201);
  assert.deepEqual(frame.things(), ['Ana Ruiz']);
});

test('S03-5: the key is needed and has 16 to 64 characters', async (t) => {
  const frame = await place(t, { inviteUser: inviting() });
  for (const key of ['short', 'x'.repeat(65)]) assertError(await invite(frame, { key }), 400, 'wrong_input');
  assertError(await frame.send('POST', '/invitations', { body: INVITATION }), 400, 'wrong_input');
});

test('S03-5: a key counts for 24 hours, and old ones are removed with a new key and at the start', async (t) => {
  const frame = await place(t, { inviteUser: inviting() });
  await invite(frame);
  frame.clock.time = new Date('2026-12-28T09:59:59Z');
  assert.equal((await invite(frame)).status, 201);
  assert.deepEqual(frame.things(), ['Ana Ruiz']);
  frame.clock.time = new Date('2026-12-28T10:00:00Z');
  assert.equal((await invite(frame, { name: 'Ben Ode' })).status, 201); // the same key, and nothing is in its way
  assert.deepEqual(
    frame.keys().map((row) => row.created_at),
    ['2026-12-28T10:00:00Z'],
  );
  frame.clock.time = new Date('2026-12-29T10:00:00Z');
  await frame.start().close();
  assert.deepEqual(frame.keys(), []);
});

test('S05-1: a contract that names a feature nobody declared stops the start, also for a route that is not built yet', async (t) => {
  const { start } = await place(t);
  const { listUsers } = contract.operations;
  const wrong = only({ listUsers: { ...listUsers, feature: 'user.raed' } });
  assert.throws(() => start({ apis: [{ contract: wrong, handlers: {} }] }), /S05-1 listUsers.*user\.raed/);
  assert.throws(() => start({ features: undefined }), /S05-1.*which no module declared/);
});

test('AD-7: a route of a project needs a feature, because signed_in and everyone do not look at the project', async (t) => {
  const { start } = await place(t);
  const { listProjectUsers } = contract.operations;
  const handlers = { listProjectUsers: async () => ({}) };
  for (const feature of ['signed_in', 'everyone']) {
    const wrong = only({ listProjectUsers: { ...listProjectUsers, feature } });
    assert.throws(() => start({ apis: [{ contract: wrong, handlers }] }), /AD-7.*users/, feature);
  }
});

test('only a route that its contract marks gets the cookie and the network address, and can set a cookie', async (t) => {
  const seen = {};
  const handlers = {
    signIn: ({ browser }) => {
      seen.signIn = { cookie: browser.cookie, network: browser.network };
      browser.setCookie('a=1; Path=/');
      return { data: {} };
    },
    getAccount: (input) => {
      seen.getAccount = Object.keys(input).sort();
      return { data: {} };
    },
  };
  const { server } = await place(t, handlers, { webServer: '10.0.0.5' });
  const headers = { origin: ADDRESS, cookie: 'a=0', 'x-forwarded-for': '198.51.100.1, 203.0.113.9:4711' };
  const payload = { email: 'ana@example.com', password: 'x' };
  const ask = (method, url, remoteAddress, body) =>
    server.inject({ method, url: `/api/v1${url}`, headers, remoteAddress, ...(body ? { payload: body } : {}) });
  const answer = await ask('POST', '/session', '10.0.0.5', payload);
  assert.deepEqual([answer.statusCode, answer.headers['set-cookie']], [200, 'a=1; Path=/']);
  assert.deepEqual(seen.signIn, { cookie: 'a=0', network: '203.0.113.9' });
  await ask('POST', '/session', '192.0.2.7', payload);
  assert.equal(seen.signIn.network, '192.0.2.7');
  assert.equal((await ask('GET', '/account', '10.0.0.5')).headers['set-cookie'], undefined);
  assert.deepEqual(seen.getAccount, ['body', 'path', 'person', 'query']);
});

test('too many requests can be refused with 429', async (t) => {
  const refuse = () => {
    throw new Refusal(429, 'too_many_requests', 'Try again in a minute.');
  };
  const { send } = await place(t, { getAccount: refuse });
  assertError(await send('GET', '/account'), 429, 'too_many_requests');
});

test('a web server in front that is not in the settings is named once in the log, without an address', async (t) => {
  const handlers = { signIn: () => ({ data: {} }) };
  const payload = { email: 'ana@example.com', password: 'x' };
  const warnings = async (webServer, headers) => {
    const { server, lines } = await place(t, handlers, { webServer });
    for (let i = 0; i < 2; i++) {
      await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        headers: { origin: ADDRESS, ...headers },
        payload,
      });
    }
    assert.ok(!JSON.stringify(lines).includes('203.0.113.9'));
    return lines.filter(({ event }) => event === 'web_server_not_set').length;
  };
  const forwarded = { 'x-forwarded-for': '203.0.113.9' };
  assert.equal(await warnings(undefined, forwarded), 1);
  assert.equal(await warnings(undefined, {}), 0);
  assert.equal(await warnings('127.0.0.1', forwarded), 0);
});

/* ---- An answer that is a page ---- */
const PAGE_HEADERS = { 'content-security-policy': "sandbox; default-src 'none'", 'x-extra': 'yes' };
/** getAccount as if its contract had x-page. */
const withPage = (answer) => {
  const contractOf = only({ ...contract.operations, getAccount: { ...contract.operations.getAccount, page: true } });
  const problem = ({ status, message, query }) => ({
    html: `<p>${status} ${message} ${JSON.stringify(query)}</p>`,
    headers: PAGE_HEADERS,
  });
  return { apis: [{ contract: contractOf, handlers: { getAccount: { answer, problem } } }] };
};

test('BR-DIS-12, S05-6: a page has the headers that its module gives, in place of the usual ones, and knows who asks for it', async (t) => {
  const given = [];
  const { server } = await place(
    t,
    {},
    withPage((input) => {
      given.push(input);
      return { html: '<p>x</p>', headers: PAGE_HEADERS };
    }),
  );
  const answer = await server.inject({ url: '/api/v1/account', headers: { 'sec-fetch-dest': 'iframe' } });
  assert.deepEqual([answer.statusCode, answer.body], [200, '<p>x</p>']);
  assert.equal(answer.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(answer.headers['content-security-policy'], PAGE_HEADERS['content-security-policy']);
  assert.deepEqual([answer.headers['x-extra'], answer.headers['cache-control']], ['yes', 'no-store']);
  assert.equal(answer.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual([given[0].askedFor, given[0].person], ['iframe', NINA]);
  await server.inject('/api/v1/account');
  assert.equal(given[1].askedFor, undefined);
});

test('BR-DIS-12: every error of such a route is a page with the same headers, whatever went wrong and whoever asks', async (t) => {
  const fails = (error) =>
    withPage(() => {
      throw error;
    });
  const refusal = new Refusal(404, 'not_found', 'Nothing is here.');
  const nobody = () => {
    throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
  };
  for (const [changes, url, status, says] of [
    [fails(refusal), '/account', 404, 'Nothing is here.'],
    [fails(new Error('The disk is full')), '/account', 500, 'Something went wrong on the server.'],
    [{ ...fails(refusal), check: nobody }, '/account', 401, 'Sign in to continue.'],
    [fails(refusal), '/account?theme=dark', 400, 'Some fields are not filled in correctly.'],
  ]) {
    const { server } = await place(t, {}, changes);
    for (const accept of ['text/html', '*/*']) {
      const { statusCode, headers, body } = await server.inject({ url: `/api/v1${url}`, headers: { accept } });
      assert.equal(statusCode, status);
      assert.ok(body.startsWith(`<p>${status} ${says}`), body);
      assert.ok(!body.includes('disk'));
      assert.equal(headers['content-security-policy'], PAGE_HEADERS['content-security-policy']);
      assert.equal(headers['content-type'], 'text/html; charset=utf-8');
      assert.equal(headers['x-content-type-options'], 'nosniff');
    }
  }
});

test('S05-6: only a route that its contract marks can answer with a page', async (t) => {
  const page = { html: '<p>x</p>', headers: {} };
  const { start, send } = await place(t, { getAccount: () => '<p>x</p>' });
  assertError(await send('GET', '/account'), 500, 'failed');
  const handlers = { getAccount: { answer: () => page, problem: () => page } };
  assert.throws(() => start({ apis: [{ contract, handlers }] }), /getAccount.*page/);
  const marked = withPage(() => page).apis[0].contract;
  assert.throws(
    () => start({ apis: [{ contract: marked, handlers: { getAccount: () => page } }] }),
    /getAccount.*page/,
  );
});
