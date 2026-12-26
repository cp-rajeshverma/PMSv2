import { randomBytes } from 'node:crypto';
import fastify from 'fastify';

/**
 * The server with /health and a log line for each request.
 * health: one function for each part. It throws with the reason when the part cannot be used.
 */
export function createServer({ log, health }) {
  const server = fastify({ logger: false, genReqId: () => randomBytes(6).toString('hex') });

  // The pattern of the route, not the address: an address can hold what a person typed (S06-4).
  const about = (request, reply) => ({
    request: request.id,
    method: request.method,
    route: request.routeOptions.url ?? 'unknown',
    duration: Math.round(reply.elapsedTime),
  });
  server.decorateRequest('answered', false);
  server.addHook('onRequest', async (request, reply) => {
    reply.raw.once('close', () => {
      if (!request.answered) log.info('server', 'request_aborted', about(request, reply));
    });
  });
  server.addHook('onResponse', async (request, reply) => {
    request.answered = true;
    log.info('server', 'request', { ...about(request, reply), status: reply.statusCode });
  });
  // Wrong input is the business of the person who sent it. Only our own mistakes need a technician.
  server.addHook('onError', async (request, _reply, error) => {
    if ((error.statusCode ?? 500) >= 500) {
      log.error('server', 'request_failed', { request: request.id, error: error.stack });
    }
  });

  // Browsers keep a connection open for the next request. While stopping there is none, so the answer closes it.
  server.decorate('stopping', false);
  server.addHook('onSend', async (_request, reply) => {
    if (server.stopping) reply.header('connection', 'close');
  });

  const parts = Object.fromEntries(Object.keys(health).map((part) => [part, true]));
  server.get('/health', async (_request, reply) => {
    await Promise.all(Object.entries(health).map(([part, check]) => refresh(parts, part, check, log)));
    const ok = Object.values(parts).every(Boolean);
    return reply.code(ok ? 200 : 503).send({ data: { ok, parts: { ...parts } } });
  });
  return server;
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
  else log.error('server', 'part_unavailable', { part, reason });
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
