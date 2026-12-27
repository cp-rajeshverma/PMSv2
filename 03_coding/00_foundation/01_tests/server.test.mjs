import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Agent, get } from 'node:http';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { createLog } from '../02_code/packages/log.mjs';
import { Refusal } from '../02_code/packages/refusal.mjs';
import { createServer, stopServer } from '../02_code/packages/server.mjs';

const contract = parse(
  readFileSync(resolve(import.meta.dirname, '../../../02_design/00_foundation/05_contracts/health.yaml'), 'utf8'),
);
const fitsContract = new Ajv({ strict: false }).compile(contract.components.schemas.HealthAnswer);

function serverWith(t, health = {}) {
  const lines = [];
  const log = createLog({ write: (line) => lines.push(JSON.parse(line)), now: () => new Date('2026-12-27T10:00:00Z') });
  const server = createServer({ log, health, address: 'https://sia.example.com' });
  t.after(() => server.close());
  return { server, log, lines };
}
const listen = (server) => server.listen({ port: 0, host: '127.0.0.1' });
const nothing = () => {};
/** A route for everyone. The rules for routes are in api.test.mjs. */
const open = (server, url, handler) => {
  const schema = { params: { type: 'object', properties: {} }, querystring: { type: 'object', properties: {} } };
  server.get(url, { config: { roles: ['everyone'] }, schema }, handler);
};

test('S06-2: a log line is one line of JSON with time, level, module and event', () => {
  const written = [];
  const log = createLog({ write: (line) => written.push(line), now: () => new Date('2026-12-27T10:00:00Z') });
  log.warn('jobs', 'job_failed', { attempts: 3, error: 'two\nlines' });
  assert.equal(written.length, 1);
  assert.match(written[0], /^[^\n]+\n$/);
  assert.deepEqual(JSON.parse(written[0]), {
    time: '2026-12-27T10:00:00.000Z',
    level: 'warn',
    module: 'jobs',
    event: 'job_failed',
    attempts: 3,
    error: 'two\nlines',
  });
});

test('/health answers 200 when every part can be used, as in the contract', async (t) => {
  const { server } = serverWith(t, { database: nothing, exchange: nothing });
  const answer = await server.inject('/health');
  assert.equal(answer.statusCode, 200);
  assert.deepEqual(answer.json(), { data: { ok: true, parts: { database: true, exchange: true } } });
  assert.ok(fitsContract(answer.json()));
});

test('S06-8: /health answers 503 without details, and the log has the reason once', async (t) => {
  let broken = true;
  const exchange = async () => {
    if (broken) throw new Error('D:/exchange cannot be opened');
  };
  const { server, lines } = serverWith(t, { database: nothing, exchange });
  const answer = await server.inject('/health');
  await server.inject('/health');
  assert.equal(answer.statusCode, 503);
  assert.deepEqual(answer.json(), { data: { ok: false, parts: { database: true, exchange: false } } });
  assert.ok(fitsContract(answer.json()));
  const about = (event) => lines.filter((line) => line.event === event);
  assert.equal(about('part_unavailable').length, 1);
  assert.equal(about('part_unavailable')[0].reason, 'D:/exchange cannot be opened');
  assert.equal(about('part_unavailable')[0].level, 'warn');

  broken = false;
  assert.equal((await server.inject('/health')).statusCode, 200);
  assert.equal(about('part_available').length, 1);
});

test('S06-2, S06-4: each request has a line with its own number, and no text from the request', async (t) => {
  const { server, lines } = serverWith(t);
  open(server, '/things/:id', async () => ({}));
  await server.inject({
    url: '/things/private-id?text=private-text',
    headers: { cookie: 'sia_session=private-cookie' },
  });
  await server.inject('/private-address');
  await server.inject('/private-%ff'); // cannot be read, so it never reaches a route
  const requests = lines.filter((line) => line.event === 'request');
  assert.equal(requests.length, 3);
  assert.equal(requests[0].route, '/things/:id');
  assert.equal(requests[0].status, 200);
  assert.equal(typeof requests[0].duration, 'number');
  assert.deepEqual([requests[1].status, requests[2].status], [404, 404]);
  assert.notEqual(requests[0].request, requests[1].request);
  assert.ok(!JSON.stringify(lines).includes('private'));
});

test('S08-4: a running request gets its answer before the server stops, a new one is not taken', async (t) => {
  const { server, log, lines } = serverWith(t);
  const { promise: arrived, resolve: arrive } = Promise.withResolvers();
  const { promise: finished, resolve: finish } = Promise.withResolvers();
  open(server, '/slow', async () => {
    arrive();
    await finished;
    return { done: true };
  });
  const address = await listen(server);
  const running = fetch(`${address}/slow`);
  await arrived;
  const stopped = stopServer(server, { log, seconds: 10 });
  await new Promise(setImmediate);
  await assert.rejects(fetch(`${address}/health`));
  finish();
  assert.deepEqual(await (await running).json(), { done: true });
  assert.equal(await stopped, true);
  assert.ok(!lines.some((line) => line.event === 'requests_cut_off'));
});

test('S08-4: a connection that is open but not used does not delay the stop', async (t) => {
  const { server, log } = serverWith(t);
  const address = await listen(server);
  const agent = new Agent({ keepAlive: true });
  t.after(() => agent.destroy());
  await new Promise((done) => get(`${address}/health`, { agent }, (answer) => answer.resume().on('end', done)));
  const started = performance.now();
  assert.equal(await stopServer(server, { log, seconds: 5 }), true);
  assert.ok(performance.now() - started < 2000);
});

test('S08-4: a request that takes too long is cut off, and the log says so', async (t) => {
  const { server, log, lines } = serverWith(t);
  const { promise: arrived, resolve: arrive } = Promise.withResolvers();
  open(server, '/stuck', () => {
    arrive();
    return new Promise(nothing);
  });
  const address = await listen(server);
  const running = assert.rejects(fetch(`${address}/stuck`));
  await arrived;
  assert.equal(await stopServer(server, { log, seconds: 0.2 }), false);
  await running;
  assert.equal(lines.filter((line) => line.event === 'requests_cut_off').length, 1);
});

test('S02-6: the reason of a failed request is in the log, with the number of the request', async (t) => {
  const { server, lines } = serverWith(t);
  open(server, '/boom', async () => {
    throw new Error('table missing');
  });
  const wrong = new Refusal(400, 'wrong_input', 'typed text');
  open(server, '/wrong', async () => {
    throw wrong;
  });
  await server.inject('/boom');
  await server.inject('/wrong');
  const failed = lines.filter((line) => line.event === 'request_failed');
  assert.equal(failed.length, 1);
  assert.equal(failed[0].level, 'error');
  assert.match(failed[0].error, /table missing/);
  assert.equal(failed[0].request, lines.find((line) => line.event === 'request').request);
});

test('S06-2: a request whose browser left before the answer has a line too', async (t) => {
  const { server, lines } = serverWith(t);
  const { promise: arrived, resolve: arrive } = Promise.withResolvers();
  const { promise: finished, resolve: finish } = Promise.withResolvers();
  open(server, '/slow', async (_request, reply) => {
    reply.raw.once('close', finish);
    arrive();
    await finished;
    return {};
  });
  const address = await listen(server);
  const leaving = new AbortController();
  const running = assert.rejects(fetch(`${address}/slow`, { signal: leaving.signal }));
  await arrived;
  leaving.abort();
  await running;
  await finished;
  await new Promise(setImmediate);
  const about = lines.filter((line) => line.route === '/slow');
  assert.deepEqual(
    about.map((line) => line.event),
    ['request_aborted'],
  );
});

/** Sends text on a connection of its own and gives everything that comes back until it closes. */
async function talk(address, text, { leave = false } = {}) {
  const { port, hostname } = new URL(address);
  const socket = connect(Number(port), hostname);
  let answer = '';
  socket.on('data', (data) => {
    answer += data;
  });
  const closed = new Promise((done) => socket.on('close', done));
  socket.write(text, () => leave && socket.destroy());
  await closed;
  return answer;
}

test('S06-3: a browser that leaves while it sends is no mistake of the server', async (t) => {
  const { server, lines } = serverWith(t);
  const schema = { params: {}, querystring: {}, body: {} };
  server.post('/form', { config: { roles: ['everyone'] }, schema }, async () => ({}));
  const address = await listen(server);
  const head = 'POST /form HTTP/1.1\r\nHost: x\r\nOrigin: https://sia.example.com\r\n';
  await talk(address, `${head}Content-Type: application/json\r\nContent-Length: 100\r\n\r\n{"a"`, { leave: true });
  while (!lines.some((line) => line.event === 'request_aborted')) await new Promise((done) => setTimeout(done, 5));
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(
    lines.map((line) => line.event),
    ['request_aborted'],
  );
});

test('S06-6: a request that is no correct HTTP gets the one error format and a line in the log', async (t) => {
  const { server, lines } = serverWith(t);
  const address = await listen(server);
  for (const text of ['nonsense\r\n\r\n', `GET /health HTTP/1.1\r\nHost: x\r\nCookie: ${'x'.repeat(20_000)}\r\n\r\n`]) {
    const answer = await talk(address, text);
    assert.match(answer, /^HTTP\/1\.1 400 /);
    const body = JSON.parse(answer.split('\r\n\r\n')[1]);
    assert.equal(body.code, 'wrong_input');
    assert.equal(lines.at(-1).request, body.request);
    assert.equal(lines.at(-1).status, 400);
  }
});

test('S06-2: a request that is refused before its content has arrived has one line', async (t) => {
  const { server, lines } = serverWith(t);
  const schema = { params: {}, querystring: {}, body: {} };
  server.post('/form', { config: { roles: ['everyone'] }, schema }, async () => ({}));
  const { port, hostname } = new URL(await listen(server));
  const socket = connect(Number(port), hostname);
  const answered = new Promise((done) => socket.once('data', done));
  const head = 'POST /form HTTP/1.1\r\nHost: x\r\nOrigin: https://other.example.com\r\n';
  socket.write(`${head}Content-Type: application/json\r\nContent-Length: 100\r\n\r\n{"a"`);
  assert.match(String(await answered), /^HTTP\/1\.1 403 /);
  socket.end();
  await new Promise((done) => socket.on('close', done));
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(
    lines.map(({ event, status }) => [event, status]),
    [['request', 403]],
  );
});

test('S06-6: wrong HTTP after a request that was answered has a line of its own', async (t) => {
  const { server, lines } = serverWith(t);
  const { port, hostname } = new URL(await listen(server));
  const socket = connect(Number(port), hostname);
  const answered = new Promise((done) => socket.once('data', done));
  const closed = new Promise((done) => socket.on('close', done));
  socket.write('GET /health HTTP/1.1\r\nHost: x\r\n\r\n');
  await answered;
  socket.write('nonsense\r\n\r\n');
  await closed;
  assert.deepEqual(
    lines.map(({ status }) => status),
    [200, 400],
  );
});

test('S06-2, S06-6: requests that Node.js would answer by itself have a line and the one error format', async (t) => {
  const { server, lines } = serverWith(t);
  const address = await listen(server);
  const requests = [
    ['GET /health HTTP/1.1\r\nConnection: close\r\n\r\n', 200], // without Host
    ['GET /health HTTP/1.1\r\nHost: x\r\nExpect: x\r\nConnection: close\r\n\r\n', 200],
    ['CONNECT other.example.com:443 HTTP/1.1\r\nHost: x\r\n\r\n', 400],
  ];
  for (const [index, [text, status]] of requests.entries()) {
    const answer = await talk(address, text);
    assert.match(answer, new RegExp(`^HTTP/1\\.1 ${status} `), text);
    const body = JSON.parse(answer.split('\r\n\r\n')[1]);
    assert.equal(lines.length, index + 1);
    assert.equal(lines.at(-1).status, status);
    if (status === 400) {
      assert.equal(body.code, 'wrong_input');
      assert.equal(body.request, lines.at(-1).request);
    }
  }
});

test('a connection that breaks after CONNECT does not end the server', async (t) => {
  const { server } = serverWith(t);
  const address = await listen(server);
  // Node.js takes its own listeners away with this event, and an error without a listener ends the process.
  server.server.on('connect', (_request, socket) =>
    socket.emit('error', Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })),
  );
  await talk(address, 'CONNECT other.example.com:443 HTTP/1.1\r\nHost: x\r\n\r\n');
  assert.equal((await fetch(`${address}/health`)).status, 200);
});

test('S06-3: a connection that never sends anything is closed without a line', async (t) => {
  const { server, lines } = serverWith(t);
  const { port, hostname } = new URL(await listen(server));
  const arrived = new Promise((done) => server.server.once('connection', done));
  const socket = connect(Number(port), hostname);
  const closed = new Promise((done) => socket.on('close', done));
  let answer = '';
  socket.on('data', (data) => {
    answer += data;
  });
  // What Node.js does after 60 seconds.
  const late = Object.assign(new Error('Request timeout'), { code: 'ERR_HTTP_REQUEST_TIMEOUT' });
  server.server.emit('clientError', late, await arrived);
  await closed;
  assert.deepEqual([answer, lines], ['', []]);
});

test('S08-4: a connection with wrong HTTP is closed, also when the other side never closes it', async (t) => {
  const { server, log } = serverWith(t);
  const { port, hostname } = new URL(await listen(server));
  const socket = connect({ port: Number(port), host: hostname, allowHalfOpen: true });
  t.after(() => socket.destroy());
  const ended = new Promise((done) => socket.on('end', done));
  socket.resume().write('nonsense\r\n\r\n');
  await ended;
  assert.equal(await stopServer(server, { log, seconds: 1 }), true);
});

test('S08-4, S06-6: a request on an open connection while the server stops gets 503 in the one error format', async (t) => {
  const { server, log, lines } = serverWith(t);
  const { promise: arrived, resolve: arrive } = Promise.withResolvers();
  const { promise: finished, resolve: finish } = Promise.withResolvers();
  open(server, '/slow', async () => {
    arrive();
    await finished;
    return {};
  });
  const address = await listen(server);
  // The second request is only half sent when the stop begins, so its connection is still in use.
  const { port, hostname } = new URL(address);
  const socket = connect(Number(port), hostname);
  let answer = '';
  socket.on('data', (data) => {
    answer += data;
  });
  const closed = new Promise((done) => socket.on('close', done));
  socket.write('GET /health HTTP/1.1\r\nHost: x\r\n');
  const running = fetch(`${address}/slow`);
  await arrived;
  const stopped = stopServer(server, { log, seconds: 5 });
  await new Promise(setImmediate);
  socket.write('\r\n');
  await closed;
  finish();
  await (await running).text();
  await stopped;
  assert.match(answer, /^HTTP\/1\.1 503 /);
  const body = JSON.parse(answer.split('\r\n\r\n')[1]);
  assert.equal(body.code, 'not_available');
  assert.ok(lines.some((line) => line.request === body.request && line.status === 503));
});
