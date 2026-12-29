// "Your account", signing in again and out, and the whole path of a person.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { pagesOf } from './pages.mjs';
import { PEOPLE } from './place.mjs';
import { PASSWORD } from './site.mjs';

const { nina } = PEOPLE;
const NEW = 'seven green bicycles';
/** Somebody who is signed in, on the page "Your account". The clock of the server is the one of this computer. */
async function signedIn(t, code = 'tom-berg') {
  const place = await pagesOf(t);
  const { open, type, press, titled, address, until, text } = place;
  place.later((Date.now() - place.now().getTime()) / 60_000);
  const enter = async (password = PASSWORD) => {
    await type('email', `${code}@softsmith.example`);
    await type('password', password);
    await press('Enter');
    await titled('Your account');
    await until("document.querySelector('[data-elsewhere]') !== null");
  };
  await open(`${address}/#/account`);
  await enter();
  const said = (part) => until(`document.querySelector('#message').textContent.includes('${part}')`);
  const inDialog = (part) => until(`document.querySelector('dialog[open]')?.textContent.includes('${part}')`);
  const noDialog = () => until("document.querySelector('dialog') === null");
  const change = async (current, next, repeated = next) => {
    await type('current', current);
    await type('new', next);
    await type('repeated', repeated);
    await place.submit();
  };
  return { ...place, enter, said, inDialog, noDialog, change, text };
}

export const accountTests = [
  [
    'ACC-05: the page shows who I am, my roles and where I am signed in',
    async (t) => {
      const { text, read } = await signedIn(t, 'rajesh-v');
      const facts = await read("[...document.querySelectorAll('.kv dd')].map((one) => one.textContent)");
      assert.deepEqual(facts, ['Rajesh V', 'rajesh-v@softsmith.example', 'SOFTSMITH']);
      const roles = await read("[...document.querySelectorAll('.card .list li')].map((one) => one.textContent)");
      assert.deepEqual(roles, ['SIARAM Business analyst, Project admin', 'SDC Project admin']);
      assert.match(
        await text('section > .above'),
        /^This browser, since (today|yesterday), \d\d:\d\d\. No other browser\.$/,
      );
      assert.equal(await read("document.querySelector('[data-elsewhere]').disabled"), true);
      assert.equal(await read("document.querySelector('.side [aria-current]').textContent"), 'Your account');
    },
  ],
  [
    'signing out everywhere else keeps this browser',
    async (t) => {
      const { signIn, address, open, titled, until, text, read, said, isIn } = await signedIn(t);
      const other = await signIn('tom-berg', PASSWORD, { origin: address });
      await open(`${address}/#/account`);
      await titled('Your account');
      await until("document.querySelector('[data-elsewhere]')?.disabled === false");
      assert.match(await text('section > .above'), /One other browser, since (today|yesterday)/);
      await read("document.querySelector('[data-elsewhere]').click()");
      await said('Signed out everywhere else.');
      assert.match(await text('section > .above'), /No other browser\.$/);
      assert.equal(isIn(other.cookie), 401);
    },
  ],
  [
    'RULE-ACC-17, RULE-ACC-20: a person changes the password, with mistakes at their field first',
    async (t) => {
      const { change, text, until, said, signIn, address, isIn, read } = await signedIn(t);
      const other = await signIn('tom-berg', PASSWORD, { origin: address });
      const hint = (name, part) => until(`document.querySelector('#${name}-hint').textContent.includes('${part}')`);
      await change('', NEW);
      assert.equal(await text('#current-hint'), 'Enter your current password.');
      await change(PASSWORD, NEW, 'another');
      assert.equal(await text('#repeated-hint'), 'The two passwords are not the same.');
      await change(PASSWORD, 'short');
      await hint('new', 'Enter at least 12 characters.');
      await change('wrong password', NEW);
      await hint('current', 'This is not your current password.');
      await change(PASSWORD, NEW);
      await said('Your new password is saved. Other browsers are signed out.');
      assert.equal(await read("document.querySelector('[name=new]').value"), '');
      assert.equal(isIn(other.cookie), 401);
      assert.equal((await signIn('tom-berg', NEW, { origin: address })).status, 200);
    },
  ],
  [
    'S11-6, AD-12: when the session ended, a dialog asks for the password, and what was typed is sent afterwards',
    async (t) => {
      const { change, inDialog, noDialog, later, type, press, said, read, signIn, address, until, text } =
        await signedIn(t);
      later(61);
      await change(PASSWORD, NEW);
      await inDialog('Sign in again');
      assert.equal(await read('document.activeElement.name'), 'password');
      assert.match(await text('dialog'), /tom-berg@softsmith\.example/);
      await press('Escape');
      await noDialog();
      assert.equal(await read("document.querySelector('[name=new]').value"), NEW); // it stays
      await until("document.querySelector('[role=alert]').textContent.includes('Sign in to continue.')");

      await read("document.querySelector('main form button').click()");
      await inDialog('Sign in again');
      await type('password', 'wrong password');
      await press('Enter');
      await inDialog('Email or password is wrong.');
      await type('password', PASSWORD);
      await press('Enter');
      await said('Your new password is saved.');
      await noDialog();
      assert.equal((await signIn('tom-berg', NEW, { origin: address })).status, 200);
    },
  ],
  [
    'signing out leads to the page for signing in, also for the back button, and nothing of the person stays',
    async (t) => {
      const { read, titled, text, sessions, offline, inDialog, until } = await signedIn(t);
      await read("location.hash = '#/other'");
      await titled('Page not found');
      await read("location.hash = '#/account'");
      await titled('Your account');
      await read("document.querySelector('.who').click()");
      await offline(true);
      await read("document.querySelector('[data-sign-out]').click()");
      await inDialog('You are still signed in');
      await offline(false);
      await read("document.querySelector('dialog .primary').click()");
      await titled('Sign in to SIA');
      await until("document.querySelector('.note.info')?.textContent === 'You are signed out.'");
      assert.equal(sessions().at(-1).is_active, 0);
      assert.equal(await read('location.hash'), '#/');
      const toward = async (step) => {
        const { hash } = new URL(await read('location.href'));
        await read(`setTimeout(() => history.${step}())`); // after the answer, because the page can end with it
        await until(`location.hash !== '${hash}'`);
        await titled('Sign in to SIA');
        assert.equal(await read("document.body.textContent.includes('Tom Berg')"), false);
      };
      await toward('back');
      await toward('forward');
      assert.equal(await text('.note.info'), undefined); // said once
    },
  ],
  [
    'S09-3: the whole path: an invitation, an account, a new password, out and in again',
    async (t) => {
      const place = await pagesOf(t);
      const { open, link, type, submit, titled, until, read, entries } = place;
      await open(link(nina, 'w'.repeat(43)));
      await titled('Welcome to SIA');
      await type('password', NEW);
      await type('repeated', NEW);
      await submit();
      await titled('No approved project');
      await read("location.hash = '#/account'");
      await titled('Your account');
      await until("document.querySelector('[name=current]') !== null");
      await type('current', NEW);
      await type('new', `${NEW} and one`);
      await type('repeated', `${NEW} and one`);
      await submit();
      await until("document.querySelector('#message').textContent.includes('is saved')");
      await read("document.querySelector('.who').click()");
      await read("document.querySelector('[data-sign-out]').click()");
      await titled('Sign in to SIA');
      await type('email', 'nina-park@softsmith.example');
      await type('password', `${NEW} and one`);
      await submit();
      await titled('No approved project');
      const actions = entries().map(({ action }) => action);
      assert.deepEqual(actions.slice(-2), ['user_accept_invitation', 'user_set_password']);
    },
  ],
  [
    'S09-6, S11-7: contrast and width of the page and the dialog, and every field has a label',
    async (t) => {
      const { read, size, later, inDialog, press, noDialog } = await signedIn(t, 'meera-shah');
      const look = async (what) => {
        for (const mode of ['light', 'dark']) {
          await read(`document.documentElement.dataset.theme = '${mode}'`);
          const contrast = await read(CONTRAST);
          assert.ok(contrast >= 4.5, `${what} ${mode}: ${contrast}`);
        }
        assert.equal(await read(FITS), true, what);
        const nameless =
          "[...document.querySelectorAll('input:not([aria-hidden])')].filter((one) => !one.labels.length)";
        assert.equal(await read(`${nameless}.length`), 0, what);
      };
      for (const width of [1280, 390]) {
        await size(width);
        await look(`page ${width}`);
        later(61);
        await read("document.querySelector('[data-elsewhere]').disabled = false"); // also without another browser
        await read("document.querySelector('[data-elsewhere]').click()");
        await inDialog('Sign in again');
        await look(`dialog ${width}`);
        await press('Escape');
        await noDialog();
      }
    },
  ],
  [
    'what is typed stays when the others are signed out, also after signing in again, and errors are red',
    async (t) => {
      const place = await signedIn(t);
      const { signIn, address, open, until, read, type, press, offline, later, inDialog, said, typedIn } = place;
      await signIn('tom-berg', PASSWORD, { origin: address });
      await open(`${address}/#/account`);
      await until("document.querySelector('[data-elsewhere]')?.disabled === false");
      await type('new', NEW);
      const signOutOthers = () => read("document.querySelector('[data-elsewhere]').click()");
      await offline(true);
      await signOutOthers();
      await until("document.querySelector('[data-problem] .note.bad')?.textContent.includes('did not answer')");
      await offline(false);
      later(61);
      await signOutOthers();
      await inDialog('Sign in again');
      await type('password', PASSWORD);
      await press('Enter');
      await said('Signed out everywhere else.');
      assert.equal(await typedIn('new'), NEW);
      assert.equal(await read("document.querySelector('[data-problem]').textContent"), '');
    },
  ],
  [
    'a cookie that is not kept is said in the dialog, and going back closes it',
    async (t) => {
      const { change, inDialog, noDialog, later, type, press, read, titled } = await signedIn(t);
      await read("location.hash = '#/other'");
      await titled('Page not found');
      await read("location.hash = '#/account'");
      await titled('Your account');
      await read(
        "new Promise((done) => { const look = () => (document.querySelector('#new') ? done(true) : setTimeout(look, 20)); look(); })",
      );
      later(61);
      await read(
        "{ window.real = window.fetch; window.fetch = (url, more) => real(url, { ...more, credentials: 'omit' }); }",
      );
      await change(PASSWORD, NEW);
      await inDialog('Sign in again');
      await type('password', PASSWORD);
      await press('Enter');
      await inDialog('This browser does not keep the cookie');
      await read('history.back()');
      await noDialog();
      await titled('Page not found');
    },
  ],
  [
    'a lost answer, a late answer, and Esc while something is sent',
    async (t) => {
      const { change, inDialog, noDialog, later, type, press, read, until, noticed, text, sessions } =
        await signedIn(t);
      // The next answer that fits gets lost, or comes late.
      const next = (part, then) =>
        read(
          `{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (!url.includes('${part}')) return answer; window.fetch = real; ${then}; return answer; }; }`,
        );
      const slow = 'await new Promise((done) => setTimeout(done, 800))';
      await next('/password', "throw new TypeError('lost')");
      await change(PASSWORD, NEW);
      await noticed('The server did not answer.');
      await read("document.querySelector('main form button').click()");
      await until("document.querySelector('#current-hint').textContent.includes('may be saved already')");

      later(61);
      await next('/session', slow);
      await change(NEW, `${NEW} and one`);
      await inDialog('Sign in again');
      await type('password', NEW);
      await press('Enter');
      await press('Escape'); // it is on its way, so the dialog stays until the answer is there
      await noDialog();
      await until("document.querySelector('#message').textContent.includes('is saved')");
      assert.equal(sessions().filter((one) => one.is_active === 1).length, 1);
      assert.match(await text('#message'), /saved/);
    },
  ],
  [
    'signing out twice opens one dialog, and a long email does not make a phone wider',
    async (t) => {
      const { read, offline, inDialog, press, noDialog, set, open, address, size, until } = await signedIn(t);
      await offline(true);
      await read("for (let i = 0; i < 2; i++) document.querySelector('[data-sign-out]').click()");
      await inDialog('You are still signed in');
      assert.equal(await read("document.querySelectorAll('dialog').length"), 1);
      await press('Escape');
      await noDialog();
      await offline(false);
      set(
        "UPDATE user SET email = 'maximiliane.schwarzenberger-of-the-long-name@softsmith.example', name = ? WHERE id = 6",
        'Maximiliane'.repeat(7),
      );
      for (const width of [320, 768, 1280]) {
        await size(width);
        await open(`${address}/#/account`);
        await until("document.querySelector('.kv') !== null");
        assert.equal(await read(FITS), true, String(width));
      }
    },
  ],
];
