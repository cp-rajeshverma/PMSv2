// The API frame: every route comes from a contract, and nobody gets in unless the route says so (AD-7).
import { networkOf } from './network.mjs';
import { Refusal } from './refusal.mjs';
import { requestKeys } from './request-key.mjs';

const READING = ['GET', 'HEAD'];
// Two words that are allowed instead of a feature: nobody has to be signed in, or every signed-in person may.
const EVERYONE = 'everyone';
const SIGNED_IN = 'signed_in';
const PROJECT = '/api/v1/projects/:code';
const FEATURE = /^[a-z_]+\.[a-z_]+$/;

/** Also used by the check command. */
export const isFeature = (name) =>
  typeof name === 'string' && (name === EVERYONE || name === SIGNED_IN || FEATURE.test(name));

/**
 * Prepares the server: closed routes only, and who may use them.
 * address: where people open this application, for example https://sia.example.com
 * check(request, feature, project): gives the person, { id, name, role }, or throws a Refusal with 401, 403 or 404, and
 * with 409 when the page belongs to somebody else. request: { cookie, unattended, page: the code of that person }.
 */
export function guard(server, { address, check = nobody }) {
  server.addHook('onRoute', refuseOpenRoute);
  server.decorateRequest('person', null);
  server.addHook('onRequest', async (request) => {
    if (request.is404) return;
    // Browsers send the origin with every change. It is not needed for reading, and a link from outside has none.
    if (!READING.includes(request.method) && request.headers.origin !== address) {
      throw new Refusal(403, 'wrong_origin', 'This request did not come from a page of this application.');
    }
    const { feature } = request.routeOptions.config;
    const { cookie, unattended, 'page-person': page } = request.headers;
    const asking = { cookie, unattended: unattended === '1', page };
    if (feature === EVERYONE) return page === undefined ? undefined : refuseOtherPerson(check, asking);
    const person = await check(asking, feature, projectOf(request));
    if (!person?.id) throw new Error('The check gave no person');
    request.person = person;
  });
}

/**
 * Signing out and in again are open to everybody, so nobody is checked there. But a page of one person must not end the
 * session that somebody else started in the same browser.
 */
async function refuseOtherPerson(check, asking) {
  try {
    await check(asking, SIGNED_IN);
  } catch (error) {
    if (!(error instanceof Refusal) || error.status !== 401) throw error; // 401: nobody is signed in any more
  }
}

/** Until 04_user-access connects its check, nobody can be signed in. */
function nobody() {
  throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
}

const projectOf = ({ params, routeOptions }) => (routeOptions.url.startsWith(PROJECT) ? params.code : undefined);

/** Stops the start (S05-1, ADR-005). Fastify calls it for every route, also for one that was added by hand. */
function refuseOpenRoute({ method, url, config, schema }) {
  const route = `${method} ${url}`;
  const feature = config?.feature;
  if (!isFeature(feature)) throw new Error(`S05-1 the route ${route} names no feature`);
  // Otherwise the feature would be checked without the project, see projectOf.
  if (/^\/api\/v1\/projects\/:(?!code(\/|$))/.test(url)) {
    throw new Error(`AD-7 the route ${route} has to call its project ":code"`);
  }
  if (url.startsWith(PROJECT) && !FEATURE.test(feature)) {
    throw new Error(`AD-7 the route ${route} is in a project, so it needs a feature and not "${feature}"`);
  }
  if (!schema?.params || !schema.querystring || (!READING.includes(method) && !schema.body)) {
    throw new Error(`ADR-005 the route ${route} has no schema for its input`);
  }
  if (schema.headers && feature === EVERYONE)
    throw new Error(`S03-5 the route ${route} has a request key, but no person`);
}

/** An operation of a contract.json as Fastify wants it, without the handler. problem: see addApis, only for a page. */
export const routeOf = (
  { method, address, feature, path, query, body, requestKey, mostBytes },
  problem = undefined,
) => ({
  method,
  url: address,
  ...(mostBytes ? { bodyLimit: mostBytes } : {}), // all others have 1 MB, as Fastify does it
  config: { feature, problem },
  schema: {
    params: path,
    querystring: query,
    ...(body ? { body } : {}),
    ...(requestKey
      ? { headers: { type: 'object', required: ['request-key'], properties: { 'request-key': requestKey } } }
      : {}),
  },
});

/** A typing mistake in a contract would close its route to everybody. A route without a feature is refused when it is added. */
function refuseUnknownFeature({ source, operations }, features) {
  for (const [name, { feature }] of Object.entries(operations)) {
    if (isFeature(feature) && ![EVERYONE, SIGNED_IN, ...features].includes(feature)) {
      throw new Error(`S05-1 ${name} in ${source} names the feature "${feature}", which no module declared`);
    }
  }
}

/**
 * Adds the routes of the capabilities. apis: [{ contract, handlers: { operationId: handler } }]
 * features: the names of all that the modules declared. webServer: the setting WEB_SERVER, see networkOf.
 * A handler gets { person, path, query, body } as plain values and gives the answer. In a route with a request key it
 * also gets "change", in which it makes its change and gives the answer. An operation without a handler is not built yet.
 * Only an operation that its contract marks gets "browser": { cookie, network, setCookie }.
 * One whose contract has x-page answers with a page. Its handler is { answer(input), problem({ status, message, query }) }, and both
 * give { html, headers }: every error of this route is such a page too. "askedFor" of its input is what the browser wants it for.
 */
export function addApis(server, { apis, features, database, now, webServer, log }) {
  const once = database && requestKeys({ database, now });
  let isWarned = false;
  const warnOnce = ({ 'x-forwarded-for': forwarded }) => {
    if (webServer || !forwarded || isWarned) return;
    isWarned = true;
    // All people behind a web server would count as one network. Without the address, because it is about a person.
    log.warn('server', 'web_server_not_set', { setting: 'WEB_SERVER' });
  };
  for (const { contract, handlers } of apis) {
    refuseUnknownFeature(contract, features);
    for (const [name, handler] of Object.entries(handlers)) {
      const operation = contract.operations[name];
      if (!operation) throw new Error(`ADR-005 "${name}" is not in ${contract.source}`);
      const isPage = typeof handler !== 'function';
      if (isPage !== Boolean(operation.page))
        throw new Error(`S05-6 ${name}: a handler for a page and "x-page" in ${contract.source} belong together`);
      if (isPage) {
        server.route(pageRoute(operation, handler));
        continue;
      }
      server.route({
        ...routeOf(operation),
        handler: async ({ person, params, query, body, headers, raw }, reply) => {
          const input = { person, path: params, query, body };
          if (operation.browser) {
            warnOnce(headers);
            input.browser = browserOf({ headers, raw, reply, webServer });
          }
          if (operation.requestKey) {
            const content = [params, query, body];
            const request = { person: person.id, key: headers['request-key'], route: name, content };
            const { status, answer } = await once(request, operation.status, (change) => handler({ ...input, change }));
            return reply.code(status).send(answer);
          }
          const answer = await handler(input);
          if (answer === null || typeof answer !== 'object') throw new Error(`${name} gave no answer`);
          return reply.code(operation.status).send(answer);
        },
      });
    }
  }
}

const pageRoute = (operation, { answer, problem }) => ({
  ...routeOf(operation, problem),
  handler: async ({ person, params, query, headers }, reply) => {
    const input = { person, path: params, query, askedFor: headers['sec-fetch-dest'] };
    return sendPage(reply, operation.status, await answer(input));
  },
});
const sendPage = (reply, status, { html, headers }) =>
  reply
    .headers({ ...headers, 'content-type': 'text/html; charset=utf-8' })
    .code(status)
    .send(html);
/** An error of a route that answers with a page. Gives false for every other one. */
export function sendPageProblem(request, reply, { status, message }) {
  const problem = request.routeOptions?.config?.problem;
  if (!problem) return false;
  sendPage(reply, status, problem({ status, message, query: request.query ?? {} }));
  return true;
}
/** Whether a module shows a page in a frame. */
export const hasPages = (apis) =>
  apis.some(({ contract, handlers }) => Object.keys(handlers).some((name) => contract.operations[name]?.page));

/** The cookie is as good as a password, so only a few routes see it. */
const browserOf = ({ headers, raw, reply, webServer }) => ({
  cookie: headers.cookie,
  network: networkOf({ remote: raw.socket.remoteAddress, forwarded: headers['x-forwarded-for'], webServer }),
  setCookie: (cookie) => reply.header('set-cookie', cookie),
});
