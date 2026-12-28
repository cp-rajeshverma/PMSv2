// The pages before sign-in, in a real browser and with the real access service. One file for each browser uses it.
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { browserTests, CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { insert, PEOPLE } from './place.mjs';
import { hashOf, PASSWORD, siteOf } from './site.mjs';

const { rajesh, nina, tom } = PEOPLE;
const NEW = 'seven green bicycles';
let browser;
let pages;

const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

async function place(t) {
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

const tests = [
  [
    'ACC-05: signing in leads to the page that the person wanted to see',
    async (t) => {
      const { open, type, press, titled, address, read, text } = await place(t);
      await open(`${address}/#/runs`);
      assert.equal(await text('h1'), 'Sign in to SIA');
      await type('email', ' Tom-Berg@softsmith.example ');
      await type('password', PASSWORD);
      await press('Enter');
      await titled('Page not found'); // the page of runs is not built yet
      assert.equal(await read('location.pathname + location.hash'), '/#/runs');
      assert.equal(await text('.who b'), 'Tom BergSOFTSMITH');
      await open(`${address}/`);
      assert.equal(await text('h1'), 'You are signed in');
    },
  ],
  [
    'what is missing is said at its field, and nothing is sent',
    async (t) => {
      const { open, type, submit, text, address, read, focused, attempts } = await place(t);
      await open(`${address}/`);
      await submit();
      assert.equal(await text('#email-hint'), 'Enter your email.');
      assert.equal(await text('#password-hint'), 'Enter your password.');
      assert.equal(await focused(), 'email');
      assert.equal(await read("document.querySelector('#email').getAttribute('aria-invalid')"), 'true');
      await type('email', 'tom');
      assert.equal(await text('#email-hint'), '');
      assert.equal(await read("document.querySelector('#email').hasAttribute('aria-invalid')"), false);
      assert.deepEqual(attempts(), []);
    },
  ],
  [
    'RULE-ACC-18: a wrong password has a notice, the email stays, and after 5 the button waits for new input',
    async (t) => {
      const { open, type, submit, noticed, typedIn, focused, address, read, until } = await place(t);
      await open(`${address}/`);
      await type('email', 'tom-berg@softsmith.example');
      for (let i = 0; i < 5; i++) {
        await type('password', 'wrong password');
        await submit();
        await until("document.querySelector('#password').value === ''");
        await noticed('Email or password is wrong.');
      }
      assert.deepEqual([await typedIn('email'), await focused()], ['tom-berg@softsmith.example', 'password']);
      const isOff = "document.querySelector('form button').disabled";
      assert.equal(await read(isOff), false);
      await type('password', PASSWORD);
      await submit();
      await noticed('Try again in 15 minutes');
      assert.equal(await read(isOff), true);
      await type('password', 'x');
      assert.equal(await read(isOff), false);
    },
  ],
  [
    'an email that is not complete is an error of its field, and the password stays',
    async (t) => {
      const { open, type, submit, until, typedIn, address } = await place(t);
      await open(`${address}/`);
      await type('email', 'tom');
      await type('password', PASSWORD);
      await submit();
      await until("document.querySelector('#email-hint').className === 'fail'");
      assert.equal(await typedIn('password'), PASSWORD);
    },
  ],
  [
    'without a connection the typed text stays, and it can be sent again',
    async (t) => {
      const { open, type, submit, noticed, typedIn, titled, offline, address } = await place(t);
      await open(`${address}/`);
      await type('email', 'tom-berg@softsmith.example');
      await type('password', PASSWORD);
      await offline(true);
      await submit();
      await noticed('The server did not answer.');
      assert.equal(await typedIn('password'), PASSWORD);
      await offline(false);
      await submit();
      await titled('You are signed in');
    },
  ],
  [
    'RULE-ACC-13: the link of an invitation leads to an account, works once, and is not in the address any more',
    async (t) => {
      const { open, type, submit, titled, text, until, address, link, read, typedIn, lines, signIn } = await place(t);
      const secret = 'n'.repeat(43);
      const invitation = link(nina, secret);
      await open(invitation);
      await titled('Welcome to SIA');
      assert.equal(await text('.head p'), 'Rajesh V invited you to AI SDLC Pipe Platform as team member.');
      assert.equal(await typedIn('name'), 'Nina Park');
      assert.equal(await typedIn('username'), 'nina-park@softsmith.example');
      await type('password', 'Password@123');
      await type('repeated', 'Password@12');
      await submit();
      assert.equal(await text('#repeated-hint'), 'The two passwords are not the same.');
      await type('repeated', 'Password@123');
      await submit();
      await until("document.querySelector('#password-hint').textContent.includes('Many people use this password')");
      await type('name', 'Nina Parker');
      await type('password', NEW);
      await type('repeated', NEW);
      await submit();
      await titled('You are signed in');
      assert.equal(await text('.who b'), 'Nina ParkerSOFTSMITH');
      assert.equal(await read('location.href'), `${address}/`);
      assert.equal((await signIn('nina-park', NEW, { origin: address })).status, 200);
      await open(invitation);
      await titled('This link does not work any more');
      assert.match(await text('.card p'), /^A link works once, for 72 hours\. Ask whoever gave it to you/);
      assert.ok(!lines.join().includes(secret)); // S06-4
    },
  ],
  [
    'a link for a new password signs in, and one that ended meanwhile says so instead of the form',
    async (t) => {
      const { open, type, submit, titled, text, link, set, until } = await place(t);
      await open(link(tom, 't'.repeat(43)));
      await titled('Choose a new password');
      await type('password', 'too short');
      await type('repeated', 'too short');
      await submit();
      await until("document.querySelector('#password-hint').textContent === 'Enter at least 12 characters.'");
      await type('password', NEW);
      await type('repeated', NEW);
      await submit();
      await titled('You are signed in');
      await open(link(nina, 'm'.repeat(43)));
      await titled('Welcome to SIA');
      set('UPDATE user_token SET is_active = 0');
      await type('password', NEW);
      await type('repeated', NEW);
      await submit();
      await titled('This link does not work any more');
      assert.match(await text('.card p'), /Ask Rajesh V, who invited you, to send a new one\.$/);
    },
  ],
  [
    'an incomplete link, no connection and a forgotten password have pages that say what to do',
    async (t) => {
      const { open, titled, address, link, offline, read, text, goTo } = await place(t);
      for (const part of ['', '#/welcome', '#/welcome/abc', '#/other/x']) {
        await goTo(`${address}/link${part}`);
        await titled('This link is not complete');
      }
      await open(`${address}/`);
      await read("document.querySelector('.under a').click()");
      await titled('Set a new password');
      assert.match(await text('.card'), /Ask a platform admin/);
      await read("document.querySelector('#view > a').click()");
      await titled('Sign in to SIA');
      const invitation = link(nina, 'k'.repeat(43));
      await open(`${address}/link`);
      await offline(true);
      await read(`location.hash = '${new URL(invitation).hash}'`);
      await titled('The link could not be checked');
      await offline(false);
      await read("document.querySelector('[data-again]').click()");
      await titled('Welcome to SIA');
    },
  ],
  [
    'S11-7, S09-6: labels, keyboard, contrast and width, and passwords can be shown',
    async (t) => {
      const { open, titled, address, link, read, size, press, focused, type } = await place(t);
      const all = [
        `${address}/`,
        `${address}/#/forgot`,
        `${address}/link`,
        link(nina, 'c'.repeat(43)),
        `${address}/wrong`,
      ];
      for (const width of [1280, 390]) {
        await size(width);
        for (const page of all) {
          await open(page);
          if (page.includes('welcome')) await titled('Welcome to SIA');
          for (const mode of ['light', 'dark']) {
            await read(`document.documentElement.dataset.theme = '${mode}'`);
            const contrast = await read(CONTRAST);
            assert.ok(contrast >= 4.5, `${page} ${mode} ${width}: ${contrast}`);
          }
          assert.equal(await read(FITS), true, `${page} ${width}`);
          const nameless =
            "[...document.querySelectorAll('input:not([aria-hidden])')].filter((one) => !one.labels.length)";
          assert.equal(await read(`${nameless}.length`), 0, page);
        }
      }
      await open(all[3]);
      await titled('Welcome to SIA');
      await type('name', 'Nina');
      const order = [];
      for (let i = 0; i < 4; i++) {
        await press('Tab');
        order.push(await focused());
      }
      assert.deepEqual(order, ['password', 'repeated', 'INPUT', 'BUTTON']);
      const types = "[...document.querySelectorAll('#password, #repeated')].map((one) => one.type).join()";
      assert.equal(await read(types), 'password,password');
      await read("document.querySelector('[data-show]').click()");
      assert.equal(await read(types), 'text,text');
    },
  ],
];

/** name: Edge or Chrome. */
export const signInPagesTests = (name) =>
  browserTests(name, tests, (parts) => {
    ({ browser, pages } = parts);
  });
