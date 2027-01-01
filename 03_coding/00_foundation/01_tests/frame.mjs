// The frame of the pages in a real browser: as built, with the content security policy. One file for each browser uses it.
import assert from 'node:assert/strict';
import { createLog } from '../02_code/packages/log.mjs';
import { Refusal } from '../02_code/packages/refusal.mjs';
import { createServer } from '../02_code/packages/server.mjs';
import { browserTests, CONTRAST, FITS } from './browser.mjs';

const NAME = 'Ana <img src=x onerror=alert(1)> & "Ruiz"';
const contract = {
  source: 'test',
  operations: {
    getAccount: {
      ...{ method: 'GET', address: '/api/v1/account', feature: 'signed_in', status: 200 },
      ...{ path: { type: 'object' }, query: { type: 'object' } },
    },
    listProjects: {
      ...{ method: 'GET', address: '/api/v1/projects', feature: 'signed_in', status: 200 },
      path: { type: 'object' },
      query: { type: 'object', properties: { status: { type: 'string' }, limit: { type: 'integer' } } },
    },
  },
};

async function place(t) {
  // refused: the account is not given, although the page was. delay: milliseconds before the account comes
  const state = { signedIn: false, broken: false, refused: false, delay: 0, asked: 0 };
  const check = () => {
    if (!state.signedIn) throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
    return { id: 1, name: NAME, role: 'Own account' };
  };
  const getAccount = async () => {
    state.asked += 1;
    await new Promise((done) => setTimeout(done, state.delay));
    if (state.refused) throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
    if (state.broken) throw new Error('broken');
    const signed_in = [{ since: '2026-12-27T10:00:00Z', this_browser: true }];
    const organization = { name: 'SOFTSMITH' };
    const more = { email: 'ana@x.example', projects: [], signed_in };
    const data = { name: NAME, platform_admin: true, initiator: false, organization, ...more };
    return { data, can: { setup: { ok: false }, cost: { ok: false } } };
  };
  const server = createServer({
    ...{ log: createLog({ write() {}, now: () => new Date() }), health: {}, address: 'http://127.0.0.1' },
    ...{ check, pages, apis: [{ contract, handlers: { getAccount, listProjects: () => ({ data: [] }) } }] },
  });
  const address = await server.listen({ port: 0, host: '127.0.0.1' });
  const page = await browser.newPage(t); // it is closed before the server, which waits for its connections
  t.after(() => server.close());
  return { ...page, address, state };
}

const theme = '[document.documentElement.dataset.theme, document.documentElement.dataset.palette].join()';

const tests = [
  [
    `before sign-in there is a title and no navigation, and the look is remembered`,
    async (t) => {
      const { open, read, problems, address, prefers, until, press } = await place(t);
      await prefers('dark');
      await open(`${address}/`);
      assert.equal(await read('document.title'), 'Sign in to SIA · SIA');
      assert.equal(await read("document.querySelector('.side, .who, #navbtn') === null"), true);
      assert.equal(await read(theme), 'dark,blue');
      await prefers('light');
      await until("document.documentElement.dataset.theme === 'light'"); // it follows the system
      await read("document.querySelector('#themebtn').click()");
      await read("document.querySelector('#palbtn').click()");
      await read("document.querySelector('#palette [value=plum]').click()");
      assert.equal(await read(theme), 'dark,plum');
      const accent = await read("getComputedStyle(document.querySelector('.swatch.plum')).backgroundColor");
      assert.equal(accent, 'rgb(238, 150, 203)');
      await open(`${address}/link`);
      assert.equal(await read(theme), 'dark,plum');
      await press('Tab');
      assert.equal(await read('document.activeElement.textContent'), 'Skip to content');
      await press('Enter');
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.deepEqual(problems, []);
    },
  ],

  [
    `signed in, with the name as text, navigation and an address that leads nowhere`,
    async (t) => {
      const { open, read, problems, address, state, size, press, until } = await place(t);
      state.signedIn = true;
      await size(1280);
      await open(`${address}/#/account`);
      assert.equal(await read("document.querySelector('.who b').firstChild.data"), NAME); // S05-6
      assert.equal(await read("document.querySelector('img') === null"), true);
      assert.equal(await read("document.querySelector('.who span').textContent"), 'Platform admin');
      assert.equal(await read("document.querySelector('.side [aria-current]').textContent"), 'Your account');
      assert.equal(
        await read(
          "document.getElementById(document.querySelector('.side [aria-current]').closest('ul').getAttribute('aria-labelledby')).textContent",
        ),
        'You',
      );

      const sideIsVisible = "document.querySelector('#side').checkVisibility()";
      await read("document.querySelector('#navbtn').click()");
      assert.equal(await read(sideIsVisible), false);
      await open(`${address}/`);
      assert.equal(await read(sideIsVisible), false); // remembered
      await size(390);
      assert.equal(await read(FITS), true);
      await read("document.querySelector('#navbtn').click()");
      assert.equal(await read(sideIsVisible), true); // a drawer on a narrow screen
      await press('Escape');
      assert.equal(await read(sideIsVisible), false);
      assert.equal(await read('document.activeElement.id'), 'navbtn');

      await read("document.querySelector('#navbtn').click()");
      await read('document.querySelector(\'.side a[href="#/account"]\').click()');
      assert.equal(await read(sideIsVisible), false);
      assert.equal(await read('document.activeElement.tagName'), 'H1');

      await read("location.hash = '#/nothing'");
      await until("document.title === 'Page not found · SIA'");
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.deepEqual(problems, []);
    },
  ],

  [
    `S09-6 contrast and width in every look`,
    async (t) => {
      const { open, read, address, state, size } = await place(t);
      state.signedIn = true;
      for (const width of [1280, 390]) {
        await size(width);
        await open(`${address}/`);
        for (const mode of ['light', 'dark']) {
          for (const palette of ['blue', 'teal', 'plum', 'slate']) {
            await read(`Object.assign(document.documentElement.dataset, { theme: '${mode}', palette: '${palette}' })`);
            const contrast = await read(CONTRAST);
            assert.ok(contrast >= 4.5, `${mode} ${palette} ${width}: ${contrast}`);
          }
        }
        assert.equal(await read(FITS), true, String(width));
      }
    },
  ],

  [
    `S05-7 the policy stops scripts, styles and HTML that come from somewhere else`,
    async (t) => {
      const { open, read, address } = await place(t);
      await open(`${address}/`);
      const added = `(() => { const one = document.createElement('script'); one.src = 'data:text/javascript,window.added=1'; document.body.append(one); return new Promise((done) => { one.onerror = () => done('refused'); one.onload = () => done('ran'); }); })()`;
      assert.match(await read(`Promise.resolve().then(() => ${added}).catch(() => 'refused')`), /refused/);
      const html = "try { document.body.innerHTML = '<b>x</b>'; 'done' } catch { 'refused' }";
      assert.equal(await read(html), 'refused');
      assert.equal(await read("fetch('http://127.0.0.1:1/').then(() => 'sent', () => 'refused')"), 'refused');
    },
  ],

  [
    `a session that ended gives the pages for signing in, and an error can be tried again`,
    async (t) => {
      const { open, read, address, state, until } = await place(t);
      state.signedIn = true;
      state.broken = true;
      await open(`${address}/`);
      assert.equal(await read("document.querySelector('h1').textContent"), 'SIA could not be loaded');
      state.broken = false;
      await read("document.querySelector('.note a').click()");
      await until("document.querySelector('h1')?.textContent === 'No approved project'");
    },
  ],

  [
    `settings that somebody spoiled do not stop the page`,
    async (t) => {
      const { open, read, address, problems } = await place(t);
      await open(`${address}/`);
      for (const wrong of ['{', 'null', '[]', '"x"', '{"theme":"<b>","palette":"constructor","navigation":7}']) {
        await read(`localStorage.setItem('settings', ${JSON.stringify(wrong)})`);
        await open(`${address}/`);
        assert.match(await read(theme), /^(light|dark),blue$/, wrong);
      }
      assert.deepEqual(problems, []);
    },
  ],

  [
    `while the account is not there yet, the page has the right look and says that it loads`,
    async (t) => {
      const { goTo, read, address, state, prefers, until } = await place(t);
      Object.assign(state, { signedIn: true, delay: 2500 });
      await prefers('dark');
      await goTo(`${address}/`);
      await until("document.querySelector('.waiting')?.checkVisibility({ visibilityProperty: true })");
      assert.match(await read(theme), /^dark,/);
      assert.match(await read("document.querySelector('.waiting').textContent"), /is loading.*reload this page/s);
      await until("document.querySelector('h1')?.textContent === 'No approved project'");
      assert.equal(await read("document.querySelector('.waiting') === null"), true);
    },
  ],

  [
    `a session that ended leads to the pages for signing in, and never reloads without an end`,
    async (t) => {
      const { goTo, read, address, state, until } = await place(t);
      state.signedIn = true;
      state.refused = true;
      await goTo(`${address}/#/runs`);
      await until("document.querySelector('h1')?.textContent === 'Your session has ended'");
      assert.equal(state.asked, 2);
      state.refused = false;
      await goTo(`${address}/?again`);
      await until("document.querySelector('h1')?.textContent === 'No approved project'");
      assert.equal(await read('location.search'), '');
      state.refused = true;
      state.delay = 300;
      const before = state.asked;
      await goTo(`${address}/#/x`);
      while (state.asked === before) await new Promise((done) => setTimeout(done, 5));
      state.signedIn = false; // it ends between the page and the account
      await until("document.querySelector('h1')?.textContent === 'Sign in to SIA'");
      assert.equal(await read('location.hash'), '#/x');
    },
  ],

  [
    `AD-12 two tabs keep the settings of each other, spoiled ones are repaired, and a full store stops nothing`,
    async (t) => {
      const { open, read, address, state } = await place(t);
      state.signedIn = true;
      await open(`${address}/`);
      const stored = "localStorage.getItem('settings')";
      // As another tab would do it.
      await read(`localStorage.setItem('settings', '{"palette":"plum","navigation":"off"}')`);
      await read("document.querySelector('#themebtn').click()");
      assert.deepEqual(JSON.parse(await read(stored)), { palette: 'plum', navigation: 'off', theme: 'dark' });
      await read("localStorage.setItem('settings', '{')");
      await read("document.querySelector('#themebtn').click()");
      assert.deepEqual(Object.keys(JSON.parse(await read(stored))), ['theme']);
      await read("Storage.prototype.setItem = () => { throw new Error('full'); }");
      const before = await read(theme);
      await read("document.querySelector('#themebtn').click()");
      assert.notEqual(await read(theme), before);
    },
  ],
];

let browser;
let pages;

/** name: Edge or Chrome. */
export const frameTests = (name) =>
  browserTests(name, tests, (parts) => {
    ({ browser, pages } = parts);
  });
