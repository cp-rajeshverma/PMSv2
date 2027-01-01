// The page of a project, "New project", and text that is not saved yet, in a real browser.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { PEOPLE } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const NEW = 'New project';
const SDC = 'Software Development Center';
const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
const FIELDS = ['title', 'description', 'customer', 'compliance_owner'];

/** What the tests of these pages need besides the site. */
export const toolsOf = (place) => {
  const { read, until, texts } = place;
  const click = (selector) => read(`document.querySelector('${selector}').click()`);
  const typedIn = (name) => read(`document.querySelector('[name="${name}"]').value`);
  const hint = (name) => read(`document.querySelector('#${name}-hint').textContent`);
  const has = (selector) => read(`document.querySelector('${selector}') !== null`);
  const inDialog = (part) =>
    until(`document.querySelector('dialog[open]')?.textContent.includes(${JSON.stringify(part)})`);
  const noDialog = () => until("document.querySelector('dialog') === null");
  const said = (part) => until(`document.querySelector('#message').textContent.includes(${JSON.stringify(part)})`);
  const noticed = (part) =>
    until(`document.querySelector('[data-notice]')?.textContent.includes(${JSON.stringify(part)})`);
  const formThere = () => until("document.querySelector('#title') !== null");
  const address = () => read('location.hash');
  const stored = async () => JSON.parse((await read("localStorage.getItem('texts')")) ?? '[]');
  /**
   * The next answer that fits gets lost: the server has done it, and the page does not know. Not one with suggestions: the
   * page asks for them by itself, a moment after typing.
   */
  const loseAnswer = (method) =>
    read(
      `{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.method !== '${method}' || String(url).includes('project-suggestions')) return answer; window.fetch = real; throw new TypeError('lost'); }; }`,
    );
  /** Somebody signs in in another tab of the same browser. */
  const signInElsewhere = async (email) => {
    const body = JSON.stringify({ email, password: PASSWORD });
    const headers = { 'content-type': 'application/json' };
    const request = `fetch('/api/v1/session', { method: 'POST', headers: ${JSON.stringify(headers)}, body: ${JSON.stringify(body)} })`;
    assert.equal(await read(`${request}.then((answer) => answer.status)`), 200);
  };
  /**
   * Types, and does something else in the same moment. SIA suggests 0.3 seconds after the last key, and between two steps of a
   * test more time can pass. then: an expression.
   */
  const typeAnd = (name, text, then) =>
    read(
      `{ const one = document.querySelector('[name="${name}"]'); one.focus(); one.select(); document.execCommand('insertText', false, ${JSON.stringify(text)}); ${then}; }`,
    );
  const cells = () => texts('[data-use-saved]').then(() => texts('main table td, main table tbody th'));
  const look = { click, typedIn, hint, has, inDialog, noDialog, said, noticed, formThere, address, stored };
  return { ...look, typeAnd, loseAnswer, signInElsewhere, cells };
};

export const projectPageTests = (siteOf) => {
  const place = async (t, more) => {
    const site = await siteOf(t, more);
    return { ...site, ...toolsOf(site) };
  };
  /** Somebody on the page of a project. */
  const onProject = async (t, { id = meera, code = 'OWN', title = 'Own', before = () => {} } = {}) => {
    const site = await place(t);
    if (id !== meera) site.giveRole(id, 'project_admin', site.projectId(code));
    before(site);
    await site.signedIn(id, title, `#/setup/${code}`).catch(() => site.titled(title));
    await site.formThere();
    return site;
  };
  const projectIn = ({ projects, person }, code) => projects.getProject(person(meera), code).data;

  return [
    [
      'BR-PRJ-02, PRJ-01, PRJ-02: a new project with title and suggested code, with the keyboard, and found again',
      async (t) => {
        const site = await place(t, { isEmpty: true });
        const {
          signedIn,
          click,
          titled,
          until,
          type,
          press,
          said,
          address,
          typedIn,
          texts,
          text,
          read,
          codes,
          problems,
        } = site;
        await signedIn(meera);
        await click('.state a');
        await titled(NEW);
        await site.formThere();
        assert.deepEqual(await texts('.crumb li'), ['Configuration', 'Project setup', NEW]);
        assert.equal(await text('.side [aria-current] .t'), 'Project setup');
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        await press('Tab');
        assert.equal(await read('document.activeElement.name'), 'title');
        await type('title', 'Shop Orders');
        await until("document.querySelector('#code').value === 'SOR'");
        assert.equal(await text('#why'), 'Only the title and the code are needed to save. Saving starts r0.1.');
        assert.deepEqual(await texts('.save button'), ['Save']);
        await press('Enter');
        await titled('Shop Orders');
        await said('Shop Orders saved in r0.1.');
        assert.equal(await address(), '#/setup/SOR');
        assert.deepEqual(await site.stored(), []);
        assert.match(await text('.head p'), /^✎Draft\s*SOR r0\.1 · saved today, \d\d:\d\d, Meera Shah$/);
        assert.equal(await typedIn('code'), 'SOR');
        assert.equal(await read("document.querySelector('#code').readOnly"), true); // RULE-PRJ-03
        const missing = await texts('.list li:not(#account li)');
        assert.deepEqual(missing.slice(0, 2), ['A short description', 'The customer']);
        await read('history.back()'); // to the list, and not to a new form
        await titled('Project setup');
        await until("document.querySelector('tbody a') !== null");
        assert.deepEqual(await codes(), ['SOR']);
        await click('tbody a');
        await titled('Shop Orders');
        assert.deepEqual(problems, []);
      },
    ],
    [
      'RULE-PRJ-01, RULE-PRJ-02: mistakes are said at their field, and what is typed stays',
      async (t) => {
        const site = await place(t);
        const { signedIn, click, until, type, hint, read, typedIn, formThere } = site;
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await click('.save button');
        await until("document.querySelectorAll('[aria-invalid]').length === 2");
        assert.equal(await hint('title'), 'Give your idea a title.');
        assert.equal(await hint('code'), 'Enter three to six letters.');
        assert.equal(await read('document.activeElement.name'), 'title');
        await type('title', 'own');
        await until("document.querySelector('#code').value === 'OWNN' || document.querySelector('#code').value === ''");
        await type('code', 'a1b-cd');
        assert.equal(await typedIn('code'), 'ABCD');
        await type('code', 'sdc');
        await click('.save button');
        await until("document.querySelector('#code-hint').className === 'fail'");
        assert.equal(await hint('title'), 'Another project already has this title.');
        assert.equal(await hint('code'), 'Another project already uses this code.');
        assert.deepEqual([await typedIn('title'), await typedIn('code')], ['own', 'SDC']);
        // The own code stays with another title, and SIA suggests again once it is empty.
        await type('title', 'Shop Orders');
        await read('new Promise((done) => setTimeout(done, 600))');
        assert.equal(await typedIn('code'), 'SDC');
        await type('code', '');
        await type('title', 'Shop Orders Two');
        await until("document.querySelector('#code').value === 'SOT'");
        await type('title', '');
        await until("document.querySelector('#code').value === ''");
      },
    ],
    [
      'a late suggestion for an earlier title changes nothing',
      async (t) => {
        const { signedIn, type, until, read, typedIn, formThere } = await place(t);
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.body?.includes('Slow')) await new Promise((done) => { window.late = done; }); return answer; }; }",
        );
        await type('title', 'Slow Title Here');
        await until('window.late !== undefined');
        await type('title', 'Fast Title');
        await until("document.querySelector('#code').value === 'FTT'");
        await read('window.late(); new Promise((done) => setTimeout(done, 100))');
        assert.equal(await typedIn('code'), 'FTT');
      },
    ],
    [
      'S03-5: sending twice, and a lost answer, also after a reload, make one project',
      async (t) => {
        const site = await place(t, { isEmpty: true });
        const { signedIn, type, until, read, click, noticed, titled, formThere, loseAnswer, open, address, database } =
          site;
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await type('title', 'Shop Orders');
        await until("document.querySelector('#code').value === 'SOR'");
        await read(
          "{ window.posts = 0; const real = window.fetch; window.fetch = (url, more) => { if (url.endsWith('/projects')) window.posts += 1; return real(url, more); }; }",
        );
        await loseAnswer('POST');
        await read("for (let i = 0; i < 2; i++) document.querySelector('.save button').click()");
        await noticed('The server did not answer. Try again in a moment. What you typed is still on this page.');
        const count = () => database.get('SELECT count(*) AS n FROM project').n;
        assert.equal(count(), 1);
        assert.equal(await read('window.posts'), 1); // the second click sent nothing
        await open(new URL('/#/setup/new', await read('location.href')).href);
        await until("document.querySelector('[data-discard]') !== null");
        await click('.save button');
        await titled('Shop Orders');
        assert.equal(await address(), '#/setup/SOR');
        assert.equal(count(), 1);
      },
    ],
    [
      'after a lost answer a changed form says that the project was saved before',
      async (t) => {
        const site = await place(t, { isEmpty: true });
        const { signedIn, type, until, click, noticed, formThere, loseAnswer, hint, database } = site;
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await type('title', 'Shop Orders');
        await until("document.querySelector('#code').value === 'SOR'");
        await loseAnswer('POST');
        await click('.save button');
        await noticed('did not answer');
        await type('description', 'More text');
        await click('.save button');
        await noticed('This project was saved already, before your last changes.');
        await click('.save button'); // no endless circle: now the fields say it
        await until("document.querySelector('#title-hint').className === 'fail'");
        assert.equal(await hint('title'), 'Another project already has this title.');
        assert.equal(database.get('SELECT count(*) AS n FROM project').n, 1);
      },
    ],
    [
      'RULE-PRJ-18, GEN-06: both ways to save, and the line says which revision is written',
      async (t) => {
        const site = await onProject(t);
        const { text, texts, type, click, said, until, read, approve, open, titled, formThere, press } = site;
        const line = () => text('#why');
        assert.equal(await line(), 'Save updates r0.1. Save as revision keeps r0.1 and starts r0.2.');
        await type('description', 'First line');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.equal(await read('document.activeElement.dataset.save'), 'update');
        await type('customer', 'aismith');
        await press('Enter'); // the usual one
        await until("document.querySelector('#customer').value === 'AISMITH'");
        assert.equal(projectIn(site, 'OWN').revision, 'r0.1');
        await type('title', 'Own two');
        await click('[data-save=revision]');
        await said('Saved as r0.2.');
        await titled('Own two');
        assert.equal(await line(), 'Save updates r0.2. Save as revision keeps r0.2 and starts r0.3.');
        assert.ok(!(await texts('main .list li')).includes('The customer'));
        approve('OWN');
        await open(await read('location.href'));
        await formThere();
        assert.equal(await line(), 'r0.2 is locked because it was approved. Saving starts r0.3.');
        await type('description', '');
        await click('[data-save=update]');
        await until("document.querySelector('#description-hint').className === 'fail'");
        await type('description', 'Changed');
        await click('[data-save=update]');
        await said('Saved as r0.3.');
        const { profile, revision } = projectIn(site, 'OWN');
        assert.deepEqual([profile.title, profile.description, revision], ['Own two', 'Changed', 'r0.3']);
      },
    ],
    [
      'S11-6, AD-12: typed text comes back after a reload, with "Discard", and only for its project',
      async (t) => {
        const site = await onProject(t);
        const { type, open, until, typedIn, text, click, has, stored, read, goTo, titled, formThere } = site;
        const href = await read('location.href');
        await type('description', '\nTwo\nlines');
        await open(href);
        await until("document.querySelector('[data-discard]') !== null");
        assert.equal(await typedIn('description'), '\nTwo\nlines');
        assert.match(await text('.note.info'), /^Your text from today, \d\d:\d\d is back\. It is not saved yet\./);
        await click('[data-discard]');
        assert.equal(await typedIn('description'), '');
        assert.equal(await has('[data-discard]'), false);
        assert.deepEqual(await stored(), []);
        // Typed and taken back again: nothing is unsaved.
        await type('customer', 'X');
        assert.equal((await stored()).length, 1);
        await type('customer', '');
        assert.deepEqual(await stored(), []);
        await goTo('#/setup/OCP');
        await titled('Open Capability Platform');
        await formThere();
        assert.equal(await has('[data-discard]'), false);
      },
    ],
    [
      'BR-PRJ-02: a code that SIA suggests while the person is in that field is replaced by what they type',
      async (t) => {
        const { signedIn, formThere, typeAnd, read, until, typedIn } = await place(t);
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await typeAnd('title', 'Shop Orders', "document.querySelector('#code').focus()");
        await until("document.querySelector('#code').value !== ''");
        await read("document.execCommand('insertText', false, 'MINE')"); // where the cursor is, as a person types
        assert.equal(await typedIn('code'), 'MINE');
      },
    ],
    [
      'S11-6: a new project comes back too, with its code',
      async (t) => {
        const { signedIn, formThere, type, open, read, until, typedIn, click, text } = await place(t);
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await type('title', 'Shop Orders');
        await type('code', 'MINE');
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        assert.deepEqual([await typedIn('title'), await typedIn('code')], ['Shop Orders', 'MINE']);
        await type('title', 'Shop Orders Two');
        await read('new Promise((done) => setTimeout(done, 600))');
        assert.equal(await typedIn('code'), 'MINE'); // still the own one
        await click('[data-discard]');
        assert.deepEqual([await typedIn('title'), await typedIn('code')], ['', '']);
        assert.equal(await text('h1'), NEW);
      },
    ],
    [
      'leaving asks first, for a link and for the buttons of the browser, and the history stays right',
      async (t) => {
        const site = await place(t);
        const { signedIn, goTo, titled, formThere, type, click, inDialog, noDialog, press, address, typedIn } = site;
        const { read, stored, until } = site;
        await signedIn(meera);
        await goTo('#/setup/OCP');
        await titled('Open Capability Platform');
        await goTo('#/setup/OWN');
        await titled('Own');
        await formThere();
        await type('title', 'Changed');
        const stay = async () => {
          await inDialog('Leave without saving?');
          assert.equal(await address(), '#/setup/OWN');
          await press('Escape');
          await noDialog();
          assert.deepEqual([await address(), await typedIn('title')], ['#/setup/OWN', 'Changed']);
        };
        await click('.crumb a');
        await stay();
        await read('history.back()');
        await stay();
        await read('history.go(-2)');
        await stay();
        assert.equal((await stored()).length, 1);
        await read('history.back()');
        await inDialog('Your changes on this page are not saved and will be lost.');
        await click('dialog .danger');
        await titled('Open Capability Platform');
        assert.equal(await address(), '#/setup/OCP');
        assert.deepEqual(await stored(), []);
        await read('history.forward()');
        await titled('Own'); // the way forward is still there, without the text
        await formThere();
        assert.equal(await typedIn('title'), 'Own');
        await type('title', 'Changed');
        await click('.crumb a');
        await inDialog('Leave without saving?');
        await click('dialog .danger');
        await titled('Project setup');
        await until("document.querySelector('tbody') !== null");
        await read('history.back()');
        await titled('Own');
      },
    ],
    [
      'AD-12: signing out names what is not saved, also of other pages, and deletes it',
      async (t) => {
        const site = await onProject(t);
        const { type, click, inDialog, noDialog, press, texts, stored, offline, titled, typedIn, read, enter } = site;
        await type('title', 'Changed');
        // Of another tab, and of another person.
        await read(
          `{ const list = JSON.parse(localStorage.getItem('texts')); const [one] = list; list.push({ ...one, item: 'project/new', name: 'New project: ${'<b>x</b>'}', stamp: 'b' }, { ...one, person: 'tom-berg', stamp: 'c' }); localStorage.setItem('texts', JSON.stringify(list)); }`,
        );
        await click('[data-sign-out]');
        await inDialog('Sign out without saving?');
        assert.deepEqual(await texts('dialog li'), ['OWN, Own', 'New project: <b>x</b>']);
        await press('Escape');
        await noDialog();
        assert.equal(await typedIn('title'), 'Changed');
        await offline(true);
        await click('[data-sign-out]');
        await inDialog('Sign out without saving?');
        await click('dialog .danger');
        await inDialog('The server did not answer.');
        assert.equal((await stored()).length, 3); // still signed in, so it is still needed
        await offline(false);
        await click('dialog .danger');
        await titled('Sign in to SIA');
        assert.deepEqual(
          (await stored()).map(({ person }) => person),
          ['tom-berg'],
        );
        await enter(meera, 'Runs');
      },
    ],
    [
      'AD-9: after a conflict the page shows what differs, and "Keep my text" takes nothing back that others saved',
      async (t) => {
        const site = await onProject(t, { id: rajesh });
        const { type, click, until, cells, text, save, typedIn, said, has, open, read, titled } = site;
        await type('title', 'Of Rajesh');
        save({ title: 'Of Meera', description: 'Written by Meera' }, { code: 'OWN' });
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.equal(
          await text('.note.warn'),
          'Meera Shah changed this project while you were working on it. Your text is still on this page.',
        );
        assert.deepEqual(await cells(), ['Title', 'Of Meera', 'Of Rajesh']);
        assert.equal(await has('.save'), false); // first the choice
        // The choice is still there after a reload.
        await open(await read('location.href'));
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.deepEqual(await cells(), ['Title', 'Of Meera', 'Of Rajesh']);
        await click('[data-keep-mine]');
        assert.deepEqual([await typedIn('title'), await typedIn('description')], ['Of Rajesh', 'Written by Meera']);
        assert.equal(projectIn(site, 'OWN').profile.title, 'Of Meera'); // nothing is saved without "Save"
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        const { profile } = projectIn(site, 'OWN');
        assert.deepEqual([profile.title, profile.description], ['Of Rajesh', 'Written by Meera']);

        await type('title', 'Again');
        save({ title: 'Meera again' }, { code: 'OWN' });
        await click('[data-save=revision]');
        await until("document.querySelector('[data-use-saved]') !== null");
        await click('[data-use-saved]');
        await titled('Meera again');
        assert.equal(await typedIn('title'), 'Meera again');
        assert.deepEqual(await site.stored(), []);
        assert.equal(projectIn(site, 'OWN').revision, 'r0.1');
      },
    ],
    [
      'a lost answer to a save is no conflict, and the same text of two people neither',
      async (t) => {
        const site = await onProject(t);
        const { type, click, noticed, said, loseAnswer, save, person, typedIn, has, giveRole, projectId, stored } =
          site;
        await type('description', 'Once');
        await loseAnswer('PUT');
        await click('[data-save=revision]');
        await noticed('The server did not answer.');
        await click('[data-save=revision]');
        await said('Saved as r0.2.');
        assert.equal(projectIn(site, 'OWN').revision, 'r0.2');
        giveRole(rajesh, 'project_admin', projectId('OWN'));
        await type('description', 'Same');
        save({ title: 'Own', description: 'Same' }, { code: 'OWN', by: person(rajesh) });
        await click('[data-save=update]');
        await said('Your text is saved already.');
        assert.equal(await has('[data-use-saved]'), false);
        assert.equal(await typedIn('description'), 'Same');
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'after a lost answer a change that is taken back is a change too',
      async (t) => {
        const site = await onProject(t);
        const { type, click, noticed, loseAnswer, until, cells, said, open, read, inDialog, press, noDialog } = site;
        await type('title', 'Wrong name');
        await loseAnswer('PUT');
        await click('[data-save=update]');
        await noticed('The server did not answer.');
        await type('title', 'Own');
        await click('.crumb a'); // it is not known what is saved, so leaving asks
        await inDialog('Leave without saving?');
        await press('Escape');
        await noDialog();
        await open(await read('location.href'));
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.deepEqual(await cells(), ['Title', 'Wrong name', 'Own']);
        await click('[data-keep-mine]');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.equal(projectIn(site, 'OWN').profile.title, 'Own');
      },
    ],
    [
      'texts that only differ in what nobody sees are no conflict, and line breaks can be seen',
      async (t) => {
        const site = await onProject(t);
        const { type, click, noticed, loseAnswer, until, open, read, formThere, has, stored, save } = site;
        await type('title', 'Own  project ');
        await type('customer', 'aismith');
        await type('description', 'A li\u00adne. \n');
        await loseAnswer('PUT');
        await click('[data-save=update]');
        await noticed('The server did not answer.');
        await open(await read('location.href'));
        await formThere();
        assert.equal(await has('[data-use-saved], [data-discard]'), false);
        assert.deepEqual(await stored(), []);
        await type('description', 'A\nline.');
        save({ title: 'Own project', customer: 'AISMITH', description: 'Another line.' }, { code: 'OWN' });
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        const space = "getComputedStyle(document.querySelector('main tbody td')).whiteSpaceCollapse";
        assert.equal(await read(space), 'preserve');
      },
    ],
    [
      'an early save never takes the code of an earlier title, and the suggestion comes afterwards',
      async (t) => {
        const site = await place(t, { isEmpty: true });
        const { signedIn, formThere, type, typeAnd, until, read, typedIn, database } = site;
        await signedIn(meera, NEW, '#/setup/new');
        await formThere();
        await type('title', 'Shop Orders');
        await until("document.querySelector('#code').value === 'SOR'");
        await read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (url.endsWith('/projects')) await new Promise((done) => setTimeout(done, 1000)); return answer; }; }",
        );
        // The next suggestion takes the message away after a moment, so what the page showed is written down.
        await read(
          "{ window.shown = []; new MutationObserver(() => { const { className, textContent } = document.querySelector('#code-hint'); if (className === 'fail') window.shown.push(textContent); }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); }",
        );
        await typeAnd('title', 'Billing', "document.querySelector('.save button').click()");
        await until("window.shown.includes('Enter three to six letters.')");
        await until("document.querySelector('#code').value === 'BLL'");
        assert.equal(await typedIn('title'), 'Billing');
        assert.equal(database.get('SELECT count(*) AS n FROM project').n, 0);
      },
    ],
    [
      'the text of another tab stays after a conflict, and this one is not lost when the project goes into review',
      async (t) => {
        const site = await onProject(t);
        const { type, click, read, until, stored, openTab, setProject, inDialog, has } = site;
        const other = await openTab();
        await other.open(await read('location.href'));
        await other.until("document.querySelector('#title') !== null");
        await type('description', 'First tab');
        await other.type('customer', 'Second tab');
        setProject("status = 'in_review', version = version + 1", 'OWN');
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.equal(await has('[data-keep-mine]'), false);
        await click('.crumb a');
        await inDialog('Leave without saving?'); // the store has only the text of the other tab
        await click('dialog [data-cancel]');
        await click('[data-use-saved]');
        assert.equal((await stored())[0].value.values.customer, 'Second tab');
      },
    ],
    [
      'signing out in one tab covers the others of this person, so that nothing deleted is stored again',
      async (t) => {
        const site = await onProject(t);
        const { type, read, stored, openTab, titled, click } = site;
        const other = await openTab();
        await other.open(`${await read('location.origin')}/#/account`);
        await other.until("document.querySelector('h1').textContent === 'Your account'");
        await type('title', 'Secret');
        await other.read("document.querySelector('[data-sign-out]').click()");
        await other.until("document.querySelector('dialog[open]')?.textContent.includes('OWN, Own') === true");
        await other.read("document.querySelector('dialog .danger').click()");
        await titled('You are signed out');
        assert.equal(await read('/Secret|Own|Meera/.test(document.body.innerHTML + document.title)'), false);
        assert.deepEqual(await stored(), []);
        await click('[data-load]');
        await titled('Sign in to SIA');
      },
    ],
    [
      'a late answer shows nothing on a covered page, and closes the question about leaving',
      async (t) => {
        const site = await place(t);
        const { signedIn, formThere, type, until, click, read, signInElsewhere, titled, goTo, inDialog, noDialog } =
          site;
        const { said, problems } = site;
        const slow = (method) =>
          read(
            `{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.method !== '${method}' || url.includes('suggest')) return answer; window.fetch = real; await new Promise((done) => { window.late = done; }); return answer; }; }`,
          );
        await signedIn(meera);
        await goTo('#/setup/OWN');
        await titled('Own');
        await formThere();
        await type('title', 'Own two');
        await slow('PUT');
        await click('[data-save=update]');
        await until('window.late !== undefined');
        await click('.crumb a');
        await inDialog('Leave without saving?');
        await read('window.late(); window.late = undefined');
        await said('Saved in r0.1.');
        await noDialog();
        await titled('Project setup'); // where the person wanted to go

        await goTo('#/setup/new');
        await formThere();
        await type('title', 'Secret of Meera');
        await until("document.querySelector('#code').value !== ''");
        await slow('POST');
        await click('.save button');
        await until('window.late !== undefined');
        await signInElsewhere('rajesh-v@x.example');
        await read("document.dispatchEvent(new Event('visibilitychange'))");
        await titled('Somebody else is signed in');
        await read('window.late(); new Promise((done) => setTimeout(done, 200))');
        assert.equal(await read("document.body.textContent.includes('Secret')"), false);
        assert.deepEqual(
          problems.filter((one) => !one.includes('409')),
          [],
        );
      },
    ],
    [
      'two tabs: each keeps what it typed, and saving in one does not delete the text of the other',
      async (t) => {
        const site = await onProject(t);
        const { type, click, said, read, stored, openTab } = site;
        const other = await openTab();
        await other.open(await read('location.href'));
        await other.until("document.querySelector('#title') !== null");
        await type('description', 'First tab');
        await other.type('customer', 'Second tab');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.equal((await stored()).length, 1);
        await other.read("document.querySelector('[data-save=update]').click()");
        await other.until("document.querySelector('[data-use-saved]') !== null");
        assert.match(
          await other.read("document.querySelector('.note.warn').textContent"),
          /^You changed this project in the meantime/,
        );
        await other.read("document.querySelector('[data-keep-mine]').click()");
        await other.read("document.querySelector('[data-save=update]').click()");
        await other.until("document.querySelector('#message').textContent.includes('Saved in r0.1.')");
        const { profile } = projectIn(site, 'OWN');
        assert.deepEqual([profile.description, profile.customer], ['First tab', 'Second tab']);
      },
    ],
    [
      'another person in the same browser: the page is covered, nothing is saved, and each gets only the own text',
      async (t) => {
        const site = await onProject(t, { id: rajesh });
        const { type, click, titled, read, text, signInElsewhere, until, typedIn, has, formThere, enter, all } = site;
        await type('title', 'Secret of Rajesh');
        await signInElsewhere('meera-shah@x.example');
        const before = all();
        await click('[data-save=update]');
        await titled('Somebody else is signed in');
        assert.deepEqual(all(), before);
        assert.equal(await read('/Rajesh|Own|Secret|Meera/.test(document.body.innerHTML + document.title)'), false);
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        await read("history.pushState(null, '', '#/account'); window.dispatchEvent(new HashChangeEvent('hashchange'))");
        assert.equal(await text('h1'), 'Somebody else is signed in');
        await read('new Promise((done) => setTimeout(done, 300))');
        assert.equal(await has('dialog'), false);
        assert.deepEqual(
          site.problems.filter((one) => !one.includes('409')),
          [],
        ); // the page does nothing any more
        await read("history.replaceState(null, '', '#/setup/OWN')");
        await click('[data-load]');
        await titled('Own');
        await formThere();
        assert.equal(await text('.who b'), 'Meera ShahPlatform admin');
        assert.deepEqual([await typedIn('title'), await has('[data-discard]')], ['Own', false]);
        await click('[data-sign-out]'); // nothing of Meera is unsaved, so nobody is asked
        await titled('Sign in to SIA');
        await enter(rajesh, 'Project setup');
        await read("location.hash = '#/setup/OWN'");
        await until("document.querySelector('[data-discard]') !== null");
        assert.equal(await typedIn('title'), 'Secret of Rajesh');
      },
    ],
    [
      'another person: noticed when the tab becomes visible, and an old page cannot sign the new person out',
      async (t) => {
        const site = await onProject(t, { id: rajesh });
        const { click, titled, read, signInElsewhere, later, database, change } = site;
        const see = () => read("document.dispatchEvent(new Event('visibilitychange'))");
        const lastUse = () => database.get('SELECT max(last_used_at) AS at FROM user_session').at;
        const used = lastUse();
        later(5);
        await see();
        await read("fetch('/health').then(() => new Promise((done) => setTimeout(done, 200)))");
        assert.equal(lastUse(), used); // the page asked by itself, which is no use of the session
        assert.equal(await read("document.querySelector('h1').textContent"), 'Own');
        await signInElsewhere('meera-shah@x.example');
        await click('[data-sign-out]');
        await titled('Somebody else is signed in');
        assert.equal(await read("document.querySelector('dialog') === null"), true);
        assert.equal(await read("fetch('/api/v1/account').then((answer) => answer.status)"), 200);
        await click('[data-load]');
        await titled('Own');
        await signInElsewhere('rajesh-v@x.example');
        await see();
        await titled('Somebody else is signed in');
        change((transaction) => transaction.run('UPDATE user_session SET is_active = 0'));
        await click('[data-load]');
        await titled('Sign in to SIA');
      },
    ],
    [
      'S11-6: when the session ended, the person signs in again and the text is saved',
      async (t) => {
        const site = await onProject(t);
        const { type, click, inDialog, press, said, later } = site;
        await type('description', 'Typed for a long time');
        later(61);
        await click('[data-save=update]');
        await inDialog('Sign in again');
        await type('password', PASSWORD);
        await press('Enter');
        await said('Saved in r0.1.');
        assert.equal(projectIn(site, 'OWN').profile.description, 'Typed for a long time');
      },
    ],
    [
      'save failed: the text stays and can be sent again, and nothing can be typed while it is on its way',
      async (t) => {
        const site = await onProject(t);
        const { type, click, noticed, offline, said, read, typedIn, has, until } = site;
        await type('title', 'Changed');
        await offline(true);
        await click('[data-save=update]');
        await noticed('The server did not answer.');
        assert.equal(await typedIn('title'), 'Changed');
        await offline(false);
        await read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.method === 'PUT') await new Promise((done) => { window.late = done; }); return answer; }; }",
        );
        await click('[data-save=update]');
        await until('window.late !== undefined');
        assert.equal(await read("document.querySelector('#title').readOnly"), true);
        assert.equal(await has('[data-notice] .note'), false);
        await read('window.late()');
        await said('Saved in r0.1.');
        assert.equal(await read("document.querySelector('#title').readOnly"), false);
      },
    ],
    [
      'who leaves while a save is on its way stays on the other page',
      async (t) => {
        const site = await onProject(t);
        const { type, click, read, until, inDialog, titled, said, address, stored } = site;
        await type('title', 'Changed');
        await read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.method === 'PUT') await new Promise((done) => { window.late = done; }); return answer; }; }",
        );
        await click('[data-save=update]');
        await until('window.late !== undefined');
        await click('.crumb a');
        await inDialog('Leave without saving?');
        await click('dialog .danger');
        await titled('Project setup');
        await read('window.late()');
        await said('Saved in r0.1.');
        assert.deepEqual(
          [await address(), await read("document.querySelector('h1').textContent")],
          ['#/setup', 'Project setup'],
        );
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'S11-5: loading, load error, a project that does not exist, and one of another customer',
      async (t) => {
        const site = await place(t);
        const { signedIn, goTo, titled, read, until, text, formThere, giveRole, projectId, click, has } = site;
        giveRole(elena, 'project_admin', projectId('SDC'));
        await signedIn(elena);
        await read(
          '{ window.real = window.fetch; window.fetch = () => new Promise((_done, failed) => { window.fail = failed; }); }',
        );
        await goTo('#/setup/SDC');
        await titled('SDC');
        assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
        await read("window.fail(new TypeError('gone'))");
        await until(
          "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
        );
        await read('{ window.fetch = window.real; document.querySelector("[data-again]").click(); }');
        await titled(SDC);
        assert.equal(await has('.save'), false); // in review
        const pages = [];
        for (const code of ['OCP', 'NOPE']) {
          await goTo(`#/setup/${code}`);
          await titled('Project not found');
          pages.push(await text('main'));
        }
        assert.equal(pages[0], pages[1]); // S03-8
        assert.doesNotMatch(pages[0], /OCP|RV Tech/);
        await click('.state a');
        await titled('Project setup');
        await goTo('#/setup/new');
        await titled(NEW);
        await formThere(); // a project admin may create one
      },
    ],
    [
      'S05-3, S11-4: who may not open or create a project is told whom to ask, and gets no link',
      async (t) => {
        const site = await place(t);
        const { signedIn, goTo, titled, until, text, giveRole, projectId, change, has, texts, read, open } = site;
        giveRole(tom, 'team_member', projectId('SDC'));
        giveRole(paul, 'project_admin', projectId('SDC'));
        await signedIn(tom, 'Your account', '#/account');
        for (const page of ['new', 'SDC']) {
          await goTo(`#/setup/${page}`);
          await until("document.querySelector('.state h2')?.textContent === 'This area is for project admins'");
          assert.match(await text('.state p'), /[Aa]sk a project admin/);
          assert.equal(await has('#title'), false);
          await goTo('#/account');
          await titled('Your account');
        }
        // What a role may do is data: one that opens projects and creates none.
        change((transaction) =>
          transaction.run(
            `UPDATE role_feature_map SET is_active = 0 WHERE feature_id IN (SELECT id FROM feature WHERE code IN ('project.create', 'project.update'))
             AND role_id IN (SELECT id FROM role WHERE code = 'project_admin')`,
          ),
        );
        await read("fetch('/api/v1/session', { method: 'DELETE' })");
        await open(`${await read('location.origin')}/`);
        await site.enter(paul, 'Project setup');
        await until("document.querySelector('tbody') !== null");
        assert.deepEqual(await texts('.head a'), []);
        await goTo('#/setup/new');
        await until("document.querySelector('.state p')?.textContent === 'Ask a project admin or a platform admin.'");
        change((transaction) => transaction.run("UPDATE project SET status = 'draft'"));
        await goTo('#/setup/SDC');
        await titled(SDC);
        assert.equal(
          await text('.note.info'),
          'This page can only be read. Your role in this project does not include this.',
        );
        assert.equal(await has('.save'), false);
        assert.equal(await read("document.querySelector('#title').readOnly"), true);
        // Sent back: the comment, and still why nothing can be changed.
        change((transaction) =>
          transaction.run(
            `INSERT INTO project_approval (org_id, project_id, revision_id, step, comment, is_active, created_at, created_by, changed_at, changed_by)
             SELECT org_id, project_id, id, 'sent_back', 'Name the owner.', 1, created_at, created_by, changed_at, changed_by
             FROM project_revision WHERE project_id = ${site.projectId('SDC')}`,
          ),
        );
        await open(await read('location.href'));
        await until("document.querySelectorAll('.note').length === 2");
        const [sentBack, closed] = await texts('.note');
        assert.match(sentBack, /^Sent back by .* Name the owner\.$/);
        assert.match(closed, /^This page can only be read\. /);
      },
    ],
    [
      'RULE-PRJ-15, RULE-PRJ-20: a project in review and an archived one can only be read, and typed text is not lost',
      async (t) => {
        const site = await place(t);
        const { signedIn, goTo, titled, text, has, read, type, click, setProject, until, cells, formThere } = site;
        const { typedIn, stored, noDialog, address } = site;
        await signedIn(meera, SDC, '#/setup/SDC');
        assert.match(await text('.note.info'), /^Rajesh V sent this project for approval /);
        assert.equal(await has('.save, [data-save]'), false);
        assert.ok(await read("document.querySelector('#title').readOnly"));
        await goTo('#/setup/OLD');
        await titled('An archived project');
        assert.match(await text('.note.info'), /^Archived .*, by .*\. Its records and files are kept\. /);
        assert.equal(await has('.save'), false);

        await goTo('#/setup/OWN');
        await titled('Own');
        await formThere();
        await type('title', 'Too late');
        setProject("status = 'in_review', version = version + 1", 'OWN');
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.deepEqual(await cells(), ['Title', 'Own', 'Too late']);
        assert.equal(await has('[data-keep-mine]'), false);
        assert.equal(await typedIn('title'), 'Own');
        await goTo('#/setup'); // the text stays until it can be saved, so nobody is asked
        await titled('Project setup');
        await noDialog();
        assert.equal((await stored()).length, 1);
        setProject("status = 'draft', version = version + 1", 'OWN');
        await goTo('#/setup/OWN');
        await until("document.querySelector('[data-keep-mine]') !== null");
        await click('[data-keep-mine]');
        assert.equal(await typedIn('title'), 'Too late');
        assert.equal(await address(), '#/setup/OWN');
      },
    ],
    [
      'S05-6: script text in every field is shown as text, in the form, the conflict, the dialog and after a reload',
      async (t) => {
        const site = await onProject(t);
        const { type, click, said, titled, typedIn, has, open, read, until, save, cells, inDialog, problems } = site;
        for (const name of FIELDS) await type(name, `${name} ${SCRIPT}</textarea>`);
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        await titled(`title ${SCRIPT}</textarea>`.replaceAll("'", "\\'"));
        await open(await read('location.href'));
        await until("document.querySelector('#title') !== null");
        for (const name of FIELDS) {
          assert.equal(await typedIn(name), `${name} ${SCRIPT}</textarea>`);
          await type(name, `${SCRIPT} mine`);
        }
        save({ title: `${SCRIPT} saved` }, { code: 'OWN' });
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.ok((await cells()).includes(`${SCRIPT} mine`));
        await click('[data-sign-out]');
        await inDialog(SCRIPT);
        assert.equal(await has('img'), false);
        // The browser itself writes a line for each refused request.
        assert.deepEqual(
          problems.filter((one) => !one.includes('409')),
          [],
        );
      },
    ],
    [
      'AD-12: text older than 7 days is gone, a spoiled store stops nothing, and with a full one closing asks',
      async (t) => {
        const site = await onProject(t);
        const {
          type,
          read,
          open,
          stored,
          formThere,
          until,
          typedIn,
          problems,
          click,
          inDialog,
          texts,
          titled,
          press,
          noDialog,
          openTab,
        } = site;
        const href = await read('location.href');
        const change = (work) =>
          read(
            `{ const list = JSON.parse(localStorage.getItem('texts')); ${work}; localStorage.setItem('texts', JSON.stringify(list)); }`,
          );
        const daysAgo = (days) => `new Date(Date.now() - ${days} * 86400000).toISOString()`;
        await type('title', 'Old text');
        await change(`list[0].at = ${daysAgo(6.9)}`);
        await open(href);
        await until("document.querySelector('[data-discard]') !== null");
        await change(`list[0].at = ${daysAgo(7.1)}; list.push({ ...list[0], person: 'tom-berg' })`);
        const other = await openTab();
        await other.open(href);
        await other.until("document.querySelector('#title') !== null");
        assert.equal(await other.read("document.querySelector('[data-discard]') === null"), true);
        assert.deepEqual(await stored(), []);
        await click('[data-discard]');
        const wrong = [
          '{',
          'null',
          '{}',
          '[null, 7, {}]',
          `[{"person":"meera-shah","item":"project/OWN","name":"x","stamp":"a","at":"${new Date().toISOString()}","value":{"values":7}}]`,
        ];
        for (const text of wrong) {
          await read(`localStorage.setItem('texts', ${JSON.stringify(text)})`);
          await open(href);
          await formThere();
          assert.equal(await typedIn('title'), 'Own', text);
        }
        await read("localStorage.removeItem('texts'); Storage.prototype.setItem = () => { throw new Error('full'); }");
        const isAsked = "!window.dispatchEvent(new Event('beforeunload', { cancelable: true }))";
        assert.equal(await read(isAsked), false);
        await type('title', 'Not stored');
        assert.equal(await read(isAsked), true);
        await click('[data-sign-out]');
        await inDialog('Sign out without saving?');
        assert.deepEqual(await texts('dialog li'), ['OWN, Own']);
        await press('Escape');
        await noDialog();
        site.save({ title: 'Of somebody' }, { code: 'OWN' });
        await click('[data-save=update]');
        await until("document.querySelector('[data-keep-mine]') !== null"); // also without a store nothing is lost
        await click('[data-keep-mine]');
        assert.equal(await typedIn('title'), 'Not stored');
        await titled('Of somebody');
        assert.deepEqual(
          problems.filter((one) => !one.includes('409')),
          [],
        );
      },
    ],
    [
      'S09-6, S11-7: contrast, width, labels and keyboard of every state, wide and on a phone, light and dark',
      async (t) => {
        const site = await place(t);
        const {
          signedIn,
          goTo,
          formThere,
          size,
          read,
          type,
          click,
          until,
          titled,
          create,
          save,
          inDialog,
          press,
          noDialog,
        } = site;
        const long = 'W'.repeat(80);
        create({ code: 'LONG', title: long, customer: 'M'.repeat(80), description: 'D'.repeat(500) });
        const look = async (what) => {
          for (const mode of ['light', 'dark']) {
            for (const palette of ['blue', 'teal', 'plum', 'slate']) {
              await read(
                `Object.assign(document.documentElement.dataset, { theme: '${mode}', palette: '${palette}' })`,
              );
              const contrast = await read(CONTRAST);
              assert.ok(contrast >= 4.5, `${what} ${mode} ${palette}: ${contrast}`);
            }
          }
          assert.equal(await read(FITS), true, what);
          const nameless =
            "[...document.querySelectorAll('input, select, textarea')].filter((one) => !one.labels.length).length";
          assert.equal(await read(nameless), 0, what);
        };
        await size(1280);
        await signedIn(meera);
        let version = 0;
        for (const width of [1280, 390, 320]) {
          await size(width);
          await goTo('#/setup/new');
          await titled(NEW);
          await formThere();
          await click('.save button');
          await until("document.querySelector('[aria-invalid]') !== null");
          await look(`new ${width}`);
          await goTo('#/setup/SDC');
          await titled(SDC);
          await look(`in review ${width}`);
          await goTo('#/setup/LONG');
          await formThere();
          await until("document.querySelector('.save') !== null");
          await look(`form ${width}`);
          if (width < 900)
            assert.ok(await read("document.querySelector('#title').getBoundingClientRect().height >= 44"));
          version += 1;
          await type('description', 'E'.repeat(500));
          save(
            { title: long, customer: 'M'.repeat(80), description: `${version}${'F'.repeat(499)}` },
            { code: 'LONG' },
          );
          await click('.crumb a');
          await inDialog('Leave without saving?');
          await look(`dialog ${width}`);
          await press('Escape');
          await noDialog();
          await click('[data-save=update]');
          await until("document.querySelector('[data-use-saved]') !== null");
          await look(`conflict ${width}`);
          await click('[data-use-saved]');
        }
        await size(1280);
        await read("document.querySelector('h1').focus()");
        const order = [];
        for (let i = 0; i < 33; i += 1) {
          await press('Tab');
          order.push(
            await read(
              '{ const { name, dataset, id } = document.activeElement; name || dataset.save || (dataset.choose ? "choose" : Object.keys(dataset)[0]) || id; }',
            ),
          );
          assert.notEqual(await read('getComputedStyle(document.activeElement).outlineStyle'), 'none');
        }
        assert.deepEqual(order, [
          'step', // "Archive project", next to the title
          ...['title', 'description', 'customer', 'code', 'primary_domain', 'secondary_domain', 'other_sub_domains'],
          ...[
            ...Array(7).fill('regions'),
            ...Array(6).fill('data_types'),
            'own-packs', // the link to the packs that only this project has
            ...Array(3).fill('packs'),
            'compliance_owner',
          ],
          ...['repository_folder', 'choose', 'output_folder', 'choose', 'check', 'update', 'revision'],
        ]);
        // A long text can be read with the keyboard also when nobody may change it.
        await goTo('#/setup/SDC');
        await titled(SDC);
        await until("document.querySelector('#title') !== null");
        await read("document.querySelector('#title').focus()"); // the buttons of the approval come before it
        await press('Tab');
        assert.equal(await read('document.activeElement.name'), 'description');
        await type('description', 'x');
        assert.equal(await read("document.querySelector('#description').value"), '');
      },
    ],
  ];
};
