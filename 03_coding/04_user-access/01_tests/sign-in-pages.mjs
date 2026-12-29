// The pages before sign-in.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { pagesOf } from './pages.mjs';
import { PEOPLE } from './place.mjs';
import { PASSWORD } from './site.mjs';

const { nina, tom } = PEOPLE;
const NEW = 'seven green bicycles';
/** From now on the page gets every answer later. */
const SLOW =
  '{ const real = window.fetch; window.fetch = async (...given) => { const answer = await real(...given); await new Promise((done) => setTimeout(done, 600)); return answer; }; }';

export const signInTests = [
  [
    'ACC-05: signing in leads to the page that the person wanted to see',
    async (t) => {
      const { open, type, press, titled, address, read, text } = await pagesOf(t);
      await open(`${address}/#/runs`);
      assert.equal(await text('h1'), 'Sign in to SIA');
      await type('email', ' Tom-Berg@softsmith.example ');
      await type('password', PASSWORD);
      await press('Enter');
      await titled('Page not found'); // the address of a page of a project has its code
      assert.equal(await read('location.pathname + location.hash'), '/#/runs');
      assert.equal(await text('.who b'), 'Tom BergSOFTSMITH');
      await open(`${address}/`);
      assert.equal(await text('h1'), 'No approved project');
    },
  ],
  [
    'what is missing is said at its field, and nothing is sent',
    async (t) => {
      const { open, type, submit, text, address, read, focused, attempts } = await pagesOf(t);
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
      const { open, type, submit, noticed, typedIn, focused, address, read, until } = await pagesOf(t);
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
      const { open, type, submit, until, typedIn, address } = await pagesOf(t);
      await open(`${address}/`);
      await type('email', 'tom-berg@softsmith');
      await type('password', PASSWORD);
      await submit();
      await until("document.querySelector('#email-hint').textContent.includes('Enter the whole email')");
      // What only the server finds is said there too.
      await type('email', 'jos\u00e9@x.example');
      await submit();
      await until("document.querySelector('#email-hint').textContent === 'This is not filled in correctly.'");
      assert.equal(await typedIn('password'), PASSWORD);
    },
  ],
  [
    'without a connection the typed text stays, and it can be sent again',
    async (t) => {
      const { open, type, submit, noticed, typedIn, titled, offline, address } = await pagesOf(t);
      await open(`${address}/`);
      await type('email', 'tom-berg@softsmith.example');
      await type('password', PASSWORD);
      await offline(true);
      await submit();
      await noticed('The server did not answer.');
      assert.equal(await typedIn('password'), PASSWORD);
      await offline(false);
      await submit();
      await titled('No approved project');
    },
  ],
  [
    'RULE-ACC-13: the link of an invitation leads to an account, works once, and is not in the address any more',
    async (t) => {
      const { open, type, submit, titled, text, until, address, link, read, typedIn, lines, signIn } = await pagesOf(t);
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
      await titled('No approved project');
      assert.equal(await text('.who b'), 'Nina ParkerSOFTSMITH');
      assert.equal(await read('location.href'), `${address}/#/no-project`);
      await until("document.querySelector('#message').textContent === 'Your account is ready.'");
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
      const { open, type, submit, titled, text, link, set, until } = await pagesOf(t);
      await open(link(tom, 't'.repeat(43)));
      await titled('Choose a new password');
      await type('password', 'too short');
      await type('repeated', 'too short');
      await submit();
      await until("document.querySelector('#password-hint').textContent === 'Enter at least 12 characters.'");
      await type('password', NEW);
      await type('repeated', NEW);
      await submit();
      await titled('No approved project');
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
      const { open, titled, address, link, offline, read, text, goTo, until } = await pagesOf(t);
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
      await titled('Your link');
      await until("document.querySelector('[data-again]') !== null"); // the title is there while it still loads
      await offline(false);
      await read("document.querySelector('[data-again]').click()");
      await titled('Welcome to SIA');
    },
  ],
  [
    'S11-7, S09-6: labels, keyboard, contrast and width, and passwords can be shown',
    async (t) => {
      const { open, titled, address, link, read, size, press, focused, type } = await pagesOf(t);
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
  [
    'what is sent is sent once, and a late answer does not lose the page that the person wanted to see',
    async (t) => {
      const { open, type, titled, address, read, sessions } = await pagesOf(t);
      await open(`${address}/#/runs`);
      await read("document.querySelector('.under a').click()");
      await titled('Set a new password');
      await read("document.querySelector('#view > a').click()");
      await titled('Sign in to SIA');
      assert.equal(await read('location.hash'), '#/runs');
      await type('email', 'tom-berg@softsmith.example');
      await type('password', PASSWORD);
      await read(SLOW);
      await read("for (let i = 0; i < 3; i++) document.querySelector('form button').click()");
      assert.equal(await read("document.querySelector('form').getAttribute('aria-busy')"), 'true');
      await read("location.hash = '#/forgot'");
      await titled('Page not found'); // the address of a page of a project has its code
      assert.equal(await read('location.hash'), '#/runs');
      assert.equal(sessions().length, 1);
    },
  ],
  [
    'an answer for a page that the person left is not shown',
    async (t) => {
      const { goTo, titled, link, read } = await pagesOf(t);
      const invitation = new URL(link(nina, 'l'.repeat(43)));
      await goTo(`${invitation.origin}/link`);
      await titled('This link is not complete');
      await read(SLOW);
      await read(`location.hash = '${invitation.hash}'`);
      await titled('Your link');
      await read("location.hash = '#/forgot'");
      await new Promise((done) => setTimeout(done, 1000));
      await titled('Set a new password');
    },
  ],
  [
    'when the answer to a used link got lost, the page says that the password may be saved',
    async (t) => {
      const { open, type, submit, titled, noticed, link, read } = await pagesOf(t);
      await open(link(nina, 'a'.repeat(43)));
      await titled('Welcome to SIA');
      await type('password', NEW);
      await type('repeated', NEW);
      await read(
        `{ const real = window.fetch; window.fetch = async (...given) => { await real(...given); window.fetch = real; throw new TypeError('lost'); }; }`,
      );
      await submit();
      await noticed('The server did not answer.');
      await submit();
      await titled('Your password may be saved already');
    },
  ],
  [
    'errors: earlier ones go away, a number leads to the log, and the password stays when it was not the problem',
    async (t) => {
      const { open, type, submit, titled, noticed, typedIn, address, link, read, text, until } = await pagesOf(t);
      const answer = (status, content) =>
        read(
          `window.fetch = async () => new Response(${JSON.stringify(JSON.stringify(content))}, { status: ${status} })`,
        );
      await open(`${address}/`);
      await type('email', 'tom-berg@softsmith.example');
      await type('password', PASSWORD);
      await answer(500, { code: 'failed', message: 'Something went wrong.', request: 'abc123' });
      await submit();
      await noticed('Something went wrong. Number: abc123.');
      await answer(503, { code: 'not_available', message: 'Many people sign in.' });
      await submit();
      await noticed('Many people sign in.');
      for (const strange of [null, { error: 'Bad gateway' }]) {
        await answer(502, strange);
        await submit();
        await noticed('The server did not answer.');
      }
      assert.equal(await typedIn('password'), PASSWORD);

      await open(link(nina, 'e'.repeat(43)));
      await titled('Welcome to SIA');
      await type('password', 'Password@1234');
      await type('repeated', 'Password@123');
      await submit();
      assert.equal(await text('#repeated-hint'), 'The two passwords are not the same.');
      await type('password', 'Password@123');
      await submit();
      await until("document.querySelector('#password-hint').textContent.includes('Many people')");
      assert.equal(await text('#repeated-hint'), '');
      assert.equal(await read("document.querySelectorAll('[aria-invalid]').length"), 1);
    },
  ],
  [
    'a browser that keeps no cookie is told so, and a link is no secret outside of /link',
    async (t) => {
      const { open, type, submit, noticed, link, read, text } = await pagesOf(t);
      await open(link(nina, 'o'.repeat(43)).replace('/link#', '/#'));
      assert.equal(await text('h1'), 'Sign in to SIA');
      await type('email', 'tom-berg@softsmith.example');
      await type('password', PASSWORD);
      await read(
        "{ const real = window.fetch; window.fetch = (url, more) => real(url, { ...more, credentials: 'omit' }); }",
      );
      await submit();
      await noticed('This browser does not keep the cookie');
    },
  ],
  [
    'too many requests can be tried again, and an invitation to several projects reads like a sentence',
    async (t) => {
      const { goTo, titled, address, link, read, text, giveRole } = await pagesOf(t);
      giveRole(nina, 'qa', 1);
      giveRole(nina, 'team_member', 2);
      const { hash } = new URL(link(nina, 'v'.repeat(43)));
      await goTo(`${address}/link`);
      await titled('This link is not complete');
      await read(
        `{ const real = window.fetch; window.fetch = async () => { window.fetch = real; return new Response('{"code":"too_many_requests","message":"Try again in a minute."}', { status: 429 }); }; }`,
      );
      await read(`location.hash = '${hash}'`);
      await titled('Your link');
      await read(
        "new Promise((done) => { const look = () => (document.querySelector('[data-again]') ? done(true) : setTimeout(look, 20)); look(); })",
      );
      assert.match(await text('.note'), /Try again in a minute/);
      await read("document.querySelector('[data-again]').click()");
      await titled('Welcome to SIA');
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.equal(
        await text('.head p'),
        'Rajesh V invited you, to AI SDLC Pipe Platform as QA and team member, to Software Development Center as team member.',
      );
      const fields = await read(
        "[...document.querySelectorAll('form input:not([type=checkbox])')].map((one) => [one.name, one.autocomplete, one.getAttribute('aria-describedby')].join())",
      );
      assert.deepEqual(fields, [
        'username,username,',
        'name,name,name-hint',
        'password,new-password,password-hint',
        'repeated,new-password,repeated-hint',
      ]);
    },
  ],
];
