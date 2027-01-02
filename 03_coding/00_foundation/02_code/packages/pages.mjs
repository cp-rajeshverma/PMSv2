// Serves the pages of one application. Before sign-in a browser gets only the small script for signing in (AD-3).
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Refusal } from './refusal.mjs';

const TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};
// Scripts, styles and pictures only from this application (S05-7, S11-9). HTML only through html.mjs (S05-6).
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "form-action 'none'", // scripts send forms. Otherwise a password could get into an address
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "require-trusted-types-for 'script'",
  'trusted-types pages',
].join('; ');
const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': POLICY,
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
};
const OPEN = { 'cache-control': 'public, max-age=31536000, immutable' }; // another content has another name
const CLOSED = { 'cache-control': 'private, no-cache' }; // the browser asks each time, so the session is checked

/** Reads what the build wrote, once at the start. Gives undefined when it is not there: then only the API works. */
export function readPages(folder) {
  const assetsIn = (...path) =>
    new Map(
      readdirSync(join(folder, ...path), { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map(({ name }) => [name, readFileSync(join(folder, ...path, name))]),
    );
  try {
    return {
      signIn: readFileSync(join(folder, 'sign-in.html')),
      application: readFileSync(join(folder, 'application.html')),
      notFound: readFileSync(join(folder, 'not-found.html')),
      failed: readFileSync(join(folder, 'failed.html')),
      open: assetsIn('assets'),
      closed: assetsIn('assets', 'application'),
    };
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Somebody opened an address in the browser and gets an error, so it is a page. A script gets the format of all errors. */
export function sendProblem({ pages, request, reply, status }) {
  const { method, url, headers } = request;
  if (!pages || method !== 'GET' || !headers.accept?.includes('text/html') || /^\/(?:api|assets)\//.test(url))
    return false;
  reply
    .headers({ ...HEADERS, 'cache-control': 'no-store' })
    .code(status)
    .send(status === 404 ? pages.notFound : pages.failed);
  return true;
}

/** check: as for every other route, see guard. hasFrames: whether the application shows pages of this server in a frame. */
export function addPages(server, { pages, check, hasFrames = false }) {
  const inside = hasFrames ? { ...HEADERS, 'content-security-policy': `${POLICY}; frame-src 'self'` } : HEADERS;
  const everything = { type: 'object', properties: {} }; // an address in an email can have additions that mean nothing here
  const route = (url, feature, handler) =>
    server.route({
      method: 'GET',
      url,
      config: { feature },
      schema: { params: everything, querystring: everything },
      handler,
    });
  const isSignedIn = async (cookie) => {
    try {
      return Boolean(await check({ cookie, unattended: false }, 'signed_in'));
    } catch (error) {
      if (error instanceof Refusal && error.status === 401) return false;
      throw error;
    }
  };
  const asset = (files, keeping) => async (request, reply) => {
    const { name } = request.params;
    const content = files.get(name);
    if (!content) throw new Refusal(404, 'not_found', 'This address does not exist.');
    const etag = `"${name}"`;
    reply.headers({ 'content-type': TYPES[extname(name)], etag, ...keeping });
    return request.headers['if-none-match'] === etag ? reply.code(304).send() : reply.send(content);
  };

  route('/', 'everyone', async ({ headers }, reply) =>
    (await isSignedIn(headers.cookie))
      ? reply.headers(inside).send(pages.application)
      : reply.headers(HEADERS).send(pages.signIn),
  );
  // Links that work once lead here, also for somebody who is signed in.
  route('/link', 'everyone', async (_request, reply) => reply.headers(HEADERS).send(pages.signIn));
  route('/assets/:name', 'everyone', asset(pages.open, OPEN));
  route('/assets/application/:name', 'signed_in', asset(pages.closed, CLOSED));
}
