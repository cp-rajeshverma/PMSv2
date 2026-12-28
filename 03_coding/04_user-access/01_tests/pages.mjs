// The pages of user access in a real browser and with the real access service. One file for each browser uses it.
import { createServer } from 'node:net';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { insert, PEOPLE } from './place.mjs';
import { hashOf, siteOf } from './site.mjs';

const { rajesh, nina } = PEOPLE;
let browser;
let pages;

export const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

/** The server of SIA, as people see it, and a page of the browser. */
export async function pagesOf(t) {
  const port = await freePort();
  // A name of this computer: browsers accept the cookie there without HTTPS.
  const address = `http://sia.localhost:${port}`;
  const site = await siteOf(t, { origin: address, pages });
  const { server, set, change } = site;
  set(`UPDATE user SET created_by = ${rajesh} WHERE id = ${nina}`);
  await server.listen({ port, host: '127.0.0.1' });
  const page = await browser.newPage(t);
  const { read, until } = page;
  /** An open link for a person, as a part of the address. */
  const link = (user_id, secret) => {
    const [purpose, name] = user_id === nina ? ['sign_up', 'welcome'] : ['password', 'reset'];
    const times = { expires_at: '2026-12-30T10:00:00Z', created_at: '2026-12-27T10:00:00Z' };
    const token = { org_id: 1, user_id, purpose, token_hash: hashOf(secret), delivery: 'copied', ...times };
    change((transaction) => insert(transaction, 'user_token', { ...token, changed_at: times.created_at }));
    return `${address}/link#/${name}/${secret}`;
  };
  const submit = () => read("document.querySelector('form button').click()");
  const text = (selector) => read(`document.querySelector('${selector}')?.textContent.trim()`);
  const titled = (title) => until(`document.querySelector('h1')?.textContent === '${title}'`);
  const typedIn = (name) => read(`document.querySelector('[name="${name}"]').value`);
  const focused = () => read('document.activeElement.name || document.activeElement.tagName');
  const noticed = (part) => until(`document.querySelector('[role=alert]').textContent.includes('${part}')`);
  return { ...site, ...page, address, link, submit, text, titled, typedIn, focused, noticed };
}

/** name: Edge or Chrome. tests: [[title, run]]. */
export const pagesTests = (name, tests) =>
  browserTests(name, tests, (parts) => {
    ({ browser, pages } = parts);
  });
