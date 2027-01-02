import { randomBytes } from 'node:crypto';
import fastify from 'fastify';
import { addApis, guard, hasPages, routeOf, sendPageProblem } from './api.mjs';
import contract from './contract.json' with { type: 'json' };
import { inputCheck, notFound, unreadable, wrongInput } from './input.mjs';
import { addPages, sendProblem } from './pages.mjs';
import { Refusal } from './refusal.mjs';

const newNumber = () => randomBytes(6).toString('hex');

/** What a page or a file did not set itself. Answers are about a person, so nobody keeps them. */
function protect(reply) {
  const usual = {
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  };
  for (const [name, value] of Object.entries(usual)) if (!reply.hasHeader(name)) reply.header(name, value);
}

/**
 * The server with /health, the routes of the capabilities and a log line for each request.
 * health: one function for each part. It throws with the reason when the part cannot be used.
 * A missing folder is a warning, because everything else works (S08-5).
 * address and check: who may use a route, see guard. apis, features and webServer: the routes and what they do, see addApis.
 * pages: what readPages gives. Left out: only the API.
 */
export function createServer({
  log,
  health,
  address,
  check,
  database,
  now,
  apis = [],
  features = [],
  webServer,
  pages,
}) {
  const answerError = (error, request, reply) => {
    const { status, code, message, more } = refusalFor(error, request, log);
    protect(reply); // for some errors no hook runs
    if (sendPageProblem(request, reply, { status, message })) return reply;
    if (sendProblem({ pages, request, reply, status })) return reply;
    return reply.code(status).send({ code, message, ...more, request: request.id });
  };
  // What reaches no route and no hook gets its line in the log here.
  const logUnread = (request, status, method) =>
    log.info('server', 'request', { request, method, route: 'unknown', duration: 0, status });
  const refuseUnread = (socket, method) => {
    const request = newNumber();
    logUnread(request, 400, method);
    const { code, message } = unreadable();
    const body = JSON.stringify({ code, message, request });
    const head = `Content-Type: application/json; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(body)}`;
    socket.end(`HTTP/1.1 400 Bad Request\r\nConnection: close\r\n${head}\r\n\r\n${body}`, () => socket.destroy());
  };
  const inRequest = new WeakSet();
  const server = fastify({
    logger: false,
    genReqId: newNumber,
    return503OnClosing: false, // the hook below answers instead, in the format of all errors
    http: { requireHostHeader: false }, // otherwise Node.js answers such a request itself, without a line in the log
    frameworkErrors: (_error, request, reply) => {
      logUnread(request.id, 404, request.method);
      return answerError(notFound(), request, reply);
    },
    clientErrorHandler: (error, socket) => {
      // In the middle of a request, that request gets the line in the log.
      if (error.code === 'ECONNRESET' || !socket.writable || inRequest.has(socket)) return socket.destroy();
      // Browsers open a connection in advance and may never use it.
      if (error.code === 'ERR_HTTP_REQUEST_TIMEOUT' && socket.bytesRead === 0) return socket.destroy();
      refuseUnread(socket);
    },
  });
  // Node.js would answer these two itself, or only close the connection. "Expect" is a wish that a server may ignore.
  server.server.on('checkExpectation', (request, response) => server.server.emit('request', request, response));
  server.server.on('connect', ({ method }, socket) => {
    socket.on('error', () => socket.destroy()); // Node.js no longer listens here, and the error would end the server
    refuseUnread(socket, method);
  });
  server.setValidatorCompiler(inputCheck);
  server.setErrorHandler(answerError);
  server.setNotFoundHandler((request, reply) => answerError(notFound(), request, reply));

  // The pattern of the route, not the address: an address can hold what a person typed (S06-4).
  const about = (request, reply) => ({
    request: request.id,
    method: request.method,
    route: request.routeOptions.url ?? 'unknown',
    duration: Math.round(reply.elapsedTime),
  });
  server.decorateRequest('answered', false);
  server.addHook('onRequest', async (request, reply) => {
    const { socket } = request.raw;
    inRequest.add(socket);
    reply.raw.once('close', () => {
      // When it was refused before its content had arrived, the rest still comes. That is no new request.
      if (request.raw.complete) inRequest.delete(socket);
      if (!request.answered) log.info('server', 'request_aborted', about(request, reply));
    });
  });
  server.addHook('onResponse', async (request, reply) => {
    request.answered = true;
    log.info('server', 'request', { ...about(request, reply), status: reply.statusCode });
  });
  // Browsers keep a connection open for the next request. While stopping there is none, so the answer closes it.
  server.decorate('stopping', false);
  server.addHook('onRequest', async () => {
    if (server.stopping)
      throw new Refusal(503, 'not_available', 'The server is being restarted. Try again in a minute.');
  });
  server.addHook('onSend', async (_request, reply) => {
    if (server.stopping) reply.header('connection', 'close');
    protect(reply);
  });
  guard(server, { address, check });

  const parts = Object.fromEntries(Object.keys(health).map((part) => [part, true]));
  const answerHealth = async (_request, reply) => {
    await Promise.all(Object.entries(health).map(([part, check]) => refresh(parts, part, check, log)));
    const ok = Object.values(parts).every(Boolean);
    return reply.code(ok ? 200 : 503).send({ data: { ok, parts: { ...parts } } });
  };
  server.route({ ...routeOf(contract.operations.getHealth), handler: answerHealth });
  addApis(server, { apis, features, database, now, webServer, log });
  if (pages) addPages(server, { pages, check, hasFrames: hasPages(apis) });
  return server;
}

/** What the person is told. Only a mistake of the server needs a technician, so only that is in the log (S02-6). */
function refusalFor(error, request, log) {
  if (error instanceof Refusal) return error;
  if (error?.validation) return wrongInput(error);
  // Content that Fastify cannot read, that is too large or that is not JSON.
  if (error?.code?.startsWith?.('FST_') && error.statusCode < 500) return unreadable();
  // The browser left while it was sending. The log has a line for that already.
  if (error?.code === 'ECONNRESET' && request.raw.readableAborted) return unreadable();
  log.error('server', 'request_failed', { request: request.id, error: error?.stack ?? String(error) });
  const message = 'Something went wrong on the server. Try again. If it stays like this, tell an admin the number.';
  return { status: 500, code: 'failed', message };
}

/** The log gets a line only when something changed, because /health is asked again and again. */
async function refresh(parts, part, check, log) {
  const reason = await Promise.try(check).then(
    () => undefined,
    (error) => error.message,
  );
  const usable = reason === undefined;
  if (parts[part] === usable) return;
  parts[part] = usable;
  if (usable) log.info('server', 'part_available', { part });
  else log[part === 'database' ? 'error' : 'warn']('server', 'part_unavailable', { part, reason });
}

/**
 * Takes no new requests and lets the running ones finish (S08-4).
 * Gives false when some were cut off, because they took longer than the given seconds.
 */
export async function stopServer(server, { log, seconds }) {
  let cutOff = false;
  const limit = setTimeout(() => {
    cutOff = true;
    log.warn('server', 'requests_cut_off', { seconds });
    server.server.closeAllConnections();
  }, seconds * 1000);
  server.stopping = true;
  await server.close();
  clearTimeout(limit);
  return !cutOff;
}
