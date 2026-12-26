import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Agent, get } from 'node:http';
import { resolve } from 'node:path';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { createLog } from '../02_code/packages/log.mjs';
import { createServer, stopServer } from '../02_code/packages/server.mjs';

const contract = parse(
  readFileSync(resolve(import.meta.dirname, '../../../02_design/00_foundation/05_contracts/health.yaml'), 'utf8'),
);
const fitsContract = new Ajv({ strict: false }).compile(contract.components.schemas.HealthAnswer);

function serverWith(t, health = {}) {
  const lines = [];
  const log = createLog({ write: (line) => lines.push(JSON.parse(line)), now: () => new Date('2026-12-27T10:00:00Z') });
  const server = createServer({ log, health });
  t.after(() => server.close());
  return { server, log, lines };
}
const listen = (server) => server.listen({ port: 0, host: '127.0.0.1' });
const nothing = () => {};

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

  broken = false;
  assert.equal((await server.inject('/health')).statusCode, 200);
  assert.equal(about('part_available').length, 1);
});

test('S06-2, S06-4: each request has a line with its own number, and no text from the request', async (t) => {
  const { server, lines } = serverWith(t);
  server.get('/things/:id', async () => ({}));
  await server.inject({
    url: '/things/private-id?text=private-text',
    headers: { cookie: 'sia_session=private-cookie' },
  });
  await server.inject('/private-address');
  const requests = lines.filter((line) => line.event === 'request');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].route, '/things/:id');
  assert.equal(requests[0].status, 200);
  assert.equal(typeof requests[0].duration, 'number');
  assert.equal(requests[1].status, 404);
  assert.notEqual(requests[0].request, requests[1].request);
  assert.ok(!JSON.stringify(lines).includes('private'));
});

test('S08-4: a running request gets its answer before the server stops, a new one is not taken', async (t) => {
  const { server, log, lines } = serverWith(t);
  const { promise: arrived, resolve: arrive } = Promise.withResolvers();
  const { promise: finished, resolve: finish } = Promise.withResolvers();
  server.get('/slow', async () => {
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
  server.get('/stuck', () => {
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
  server.get('/boom', async () => {
    throw new Error('table missing');
  });
  const wrong = Object.assign(new Error('typed text'), { statusCode: 400 });
  server.get('/wrong', async () => {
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
  server.get('/slow', async (_request, reply) => {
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
