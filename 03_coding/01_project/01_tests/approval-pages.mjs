// Sending, withdrawing, sending back and approving on the project page, and earlier revisions, in a real browser.
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { form, PEOPLE } from './place.mjs';
import { toolsOf } from './project-pages.mjs';

const { meera, rajesh, elena } = PEOPLE;
const SHOP = 'Shop Orders';
const CHOICES = {
  ...{ primary_domain: 'retail', regions: ['in'], data_types: ['personal'], packs: ['dpdp', 'wcag'] },
  ...{ description: 'A web shop.', customer: 'AISMITH' },
};
const COUNT = '.side a[href="#/setup"] .count';
/** The page has asked so many times for the number of waiting projects, and has the answer. */
const askedFor = (times) =>
  `performance.getEntriesByType('resource').filter(({ name }) => name.includes('limit=1')).length >= ${times}`;
const REFUSE = "Storage.prototype.setItem = () => { throw new Error('full'); }";

/** Gives onShop: somebody on the page of a complete project. The tests of archiving use it too. */
export const shopOf = (siteOf) => {
  /** SHO, complete and with its folders, made by Rajesh. before: more, before somebody signs in and opens it. */
  const onShop = async (t, { id = rajesh, before = () => {}, title = SHOP, path = '', given = {} } = {}) => {
    const site = await siteOf(t, { isEmpty: true });
    const tools = toolsOf(site);
    const { projects, person, database, inside, giveRole, create, projectId, later } = site;
    create({ code: 'FIRST', title: 'First' });
    giveRole(rajesh, 'project_admin', projectId('FIRST'));
    const folders = { repository_folder: inside('shop'), output_folder: inside('shop', 'sia') };
    const full = { code: 'SHO', title: SHOP, ...CHOICES, ...folders, ...given };
    await projects.createWithFolders(person(rajesh), form(full), database.change);
    const now = () => projects.getProject(person(meera), 'SHO').data;
    /** A step of somebody else, in another browser. */
    const act = (name, by, more = {}) => {
      later(0.1);
      return projects[name](person(by), 'SHO', { version: now().version, ...more });
    };
    const all = { ...site, ...tools, now, act, full };
    await before(all);
    await site.signedIn(id, title, `#/setup/SHO${path}`);
    const button = (name) => site.read(`document.querySelector('[data-step="${name}"]')?.disabled`);
    const ready = () => site.until("document.querySelector('[data-packs] h3') !== null");
    const confirm = () => tools.click('dialog .primary, dialog form .row button:not([data-cancel])');
    return { ...all, button, ready, confirm };
  };
  return onShop;
};

export const approvalPageTests = (siteOf) => {
  const onShop = shopOf(siteOf);
  return [
    [
      'BR-PRJ-11, PRJ-12: the project is sent, waits with a number in the navigation, and is approved',
      async (t) => {
        const site = await onShop(t);
        const { click, button, inDialog, confirm, said, text, until, has, now, act, goTo, titled, read, ready } = site;
        await ready();
        assert.equal(await button('send'), false);
        assert.equal(
          await text('#send-why'),
          'Everything is filled in and saved. A platform admin approves the project.',
        );
        await click('[data-step=send]');
        await inDialog('Send Shop Orders for approval?');
        await confirm();
        await said('Shop Orders sent for approval.');
        assert.equal(now().status, 'in_review');
        assert.match(
          await text('[data-approval]'),
          /^Waiting for a platform admin since today, \d\d:\d\d\. The project cannot be changed until it is approved or you withdraw it\. ?Withdraw$/,
        );
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.equal(await has('.save, [data-step=send], [data-step=approve]'), false);
        assert.ok(await read("document.querySelector('#title').readOnly"));
        await until(askedFor(2)); // when SIA opened, and after the step
        assert.equal(await has(COUNT), false); // it is not this person who may approve
        await click('[data-step=withdraw]');
        await said('Shop Orders withdrawn. You can change it again.');
        assert.equal(await has('.save'), true);
        await act('sendProject', rajesh);

        await site.signInElsewhere('meera-shah@x.example');
        await site.open(await read('location.href'));
        await titled(SHOP);
        await until(`document.querySelector('${COUNT}')?.textContent === '1 project waiting for approval'`);
        assert.match(await text('[data-approval]'), /^Rajesh V sent this project for approval today, /);
        assert.deepEqual(await site.texts('[data-approval] button'), ['Withdraw', 'Send back', 'Approve project']);
        await click('[data-step=approve]');
        await inDialog('r0.1 is locked');
        await confirm();
        await said('Shop Orders approved.');
        await until(`document.querySelector('${COUNT}') === null`);
        assert.match(await text('.head p'), /^✓Approved\s*SHO r0\.1 · approved in r0\.1 · saved today/);
        assert.equal(await text('#why'), 'r0.1 is locked because it was approved. Saving starts r0.2.');
        assert.deepEqual(await site.texts('[data-step]'), ['Archive project']);
        await goTo('#/setup');
        await titled('Project setup');
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'BR-PRJ-12: "Send back" asks for a comment, with the keyboard, and the project admin reads it above the form',
      async (t) => {
        const site = await onShop(t, { id: meera, before: ({ act }) => act('sendProject', rajesh) });
        const { read, press, inDialog, type, confirm, hint, until, said, text, now, click, has, ready, button } = site;
        await read("document.querySelector('[data-step=send-back]').focus()");
        await press('Enter');
        await inDialog('What has to change?');
        assert.equal(await read('document.activeElement.name'), 'comment');
        await confirm();
        await until("document.querySelector('#comment-hint').className === 'fail'");
        assert.equal(await hint('comment'), 'Say what has to change.');
        await type('comment', '   ');
        await confirm();
        await until("document.querySelector('#comment-hint').className === 'fail'");
        await press('Escape');
        await site.noDialog();
        assert.deepEqual([now().status, await has('[data-step=approve]')], ['in_review', true]);
        await click('[data-step=send-back]');
        await inDialog('What has to change?');
        await type('comment', 'Name the <b>owner</b>.\nAnd the regions.');
        await confirm();
        await said('Shop Orders sent back.');
        assert.match(
          await text('[data-approval]'),
          /^Sent back by Meera Shah, today, \d\d:\d\d\. Name the <b>owner<\/b>\.And the regions\.$/,
        );
        assert.equal(await read("document.querySelectorAll('[data-approval] br').length"), 1);
        await ready();
        assert.equal(await button('send'), false);
      },
    ],
    [
      'only what is saved can be sent: not with typed text, and not with a pack that SIA has just ticked',
      async (t) => {
        const site = await onShop(t, { given: { packs: ['dpdp'] } });
        const { until, button, text, click, said, type, now, texts, ready, goTo, titled } = site;
        const off = () => until("document.querySelector('[data-step=send]').disabled");
        const on = () => until("!document.querySelector('[data-step=send]').disabled");
        await until("document.querySelector('#packs-wcag')?.checked");
        // Before SIA has answered, nobody knows whether it ticks something.
        await goTo('#/setup');
        await titled('Project setup');
        await site.read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { if (String(url).includes('project-suggestions')) await new Promise((go) => { window.release = go; }); return real(url, more); }; }",
        );
        await goTo('#/setup/SHO');
        await until("window.release && document.querySelector('[data-step=send]') !== null");
        assert.equal(await button('send'), true);
        assert.equal(await text('#send-why'), 'SIA is looking for packs that fit.');
        await site.read('window.release()');
        await until("document.querySelector('#packs-wcag').checked");
        await site.open(await site.read('location.href'));
        await until("document.querySelector('#packs-wcag')?.checked");
        assert.equal(await button('send'), true);
        assert.equal(await text('#send-why'), 'Save first, then send.');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual(now().profile.packs, ['dpdp', 'wcag']);
        await ready();
        await on();
        await type('description', 'Another shop.');
        await off();
        await type('description', 'A web shop.');
        await on();
        await click('#data_types-personal');
        await off();
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        await until("document.querySelector('main .list li') !== null");
        assert.deepEqual(await texts('main .list li'), ['The sensitive data types, or "None of these"']);
        assert.equal(await button('send'), true);
      },
    ],
    [
      'AD-9: when somebody else was faster, nothing happens, and the page then shows the project as it is now',
      async (t) => {
        const site = await onShop(t, { before: ({ act }) => act('sendProject', rajesh) });
        const { click, until, text, act, now, has, read, inDialog, confirm, ready, noDialog } = site;
        await act('approveProject', meera);
        await click('[data-step=withdraw]');
        await until("document.querySelector('[data-now]') !== null");
        assert.match(
          await text('[data-step-problem]'),
          /^Meera Shah changed this project in the meantime, so nothing was done\./,
        );
        await click('[data-now]');
        await until("document.querySelector('.head p')?.textContent.includes('approved in r0.1')");
        assert.equal(await has('[data-step-problem]'), false);
        // The same with a question before the step.
        site.change((transaction) => transaction.run("UPDATE project SET status = 'draft'"));
        await site.open(await read('location.href'));
        await ready();
        await click('[data-step=send]');
        await inDialog('Send Shop Orders');
        site.change((transaction) => transaction.run('UPDATE project SET version = version + 1'));
        await confirm();
        await inDialog('so nothing was done');
        await click('[data-cancel]');
        await noDialog();
        await ready();
        await click('[data-step=send]');
        await confirm();
        await until("document.querySelector('[data-step=withdraw]') !== null");
        assert.equal(now().status, 'in_review');
      },
    ],
    [
      'S03-4: after a lost answer the step can be confirmed again, and is taken once',
      async (t) => {
        const site = await onShop(t);
        const { click, loseAnswer, inDialog, confirm, said, ready, database } = site;
        await ready();
        await click('[data-step=send]');
        await inDialog('Send Shop Orders');
        await loseAnswer('POST');
        await confirm();
        await inDialog('The server did not answer.');
        await confirm();
        await said('Shop Orders sent for approval.');
        await loseAnswer('POST');
        await click('[data-step=withdraw]');
        await site.until("document.querySelector('[data-step-problem] .note') !== null");
        await click('[data-step=withdraw]');
        await said('Shop Orders withdrawn.');
        const steps = database.all('SELECT step FROM project_approval ORDER BY id').map(({ step }) => step);
        assert.deepEqual(steps, ['sent', 'withdrawn']);
      },
    ],
    [
      'S03-4: the comment stays while the page is open, and "Cancel" after a lost answer shows what has happened',
      async (t) => {
        const site = await onShop(t, { id: meera });
        const { click, inDialog, noDialog, type, typedIn, press, confirm, loseAnswer, until, text, act, read } = site;
        await until(askedFor(1));
        assert.equal(await site.has(COUNT), false);
        await act('sendProject', rajesh);
        await read("document.dispatchEvent(new Event('visibilitychange'))"); // the person comes back to the tab
        await until(`document.querySelector('${COUNT}') !== null`);
        await site.open(await read('location.href'));
        await until("document.querySelector('[data-step=send-back]') !== null");
        await click('[data-step=send-back]');
        await inDialog('What has to change?');
        await type('comment', 'Name the owner.');
        await press('Escape');
        await noDialog();
        await click('[data-step=send-back]');
        await inDialog('What has to change?');
        assert.equal(await typedIn('comment'), 'Name the owner.');
        await loseAnswer('POST');
        await confirm();
        await inDialog('The server did not answer.');
        await click('[data-cancel]');
        await noDialog();
        await until("document.querySelector('[data-approval]')?.textContent.startsWith('Sent back by')");
        assert.match(await text('[data-approval]'), /Name the owner\.$/);
      },
    ],
    [
      'RULE-PRJ-14: when the folders do not pass any more, the dialog says why, and the page shows it afterwards',
      async (t) => {
        const site = await onShop(t);
        const { click, inDialog, confirm, ready, inside, until, texts, now, noDialog, button } = site;
        await ready();
        rmSync(inside('shop', 'sia'), { recursive: true });
        writeFileSync(inside('shop', 'sia'), 'a file');
        await click('[data-step=send]');
        await inDialog('Send Shop Orders');
        await confirm();
        await inDialog('The folder check does not pass any more.');
        await click('[data-cancel]');
        await noDialog();
        await until("document.querySelector('main .list li') !== null");
        assert.deepEqual(await texts('main .list li'), ['A passed folder check']);
        assert.match((await texts('[data-folders] li')).join(), /Blocking/);
        assert.deepEqual([now().status, await button('send')], ['draft', true]);
      },
    ],
    [
      'typed text that waits in the browser is there again after the project was withdrawn',
      async (t) => {
        const site = await onShop(t);
        const { type, act, click, until, said, typedIn, ready, stored } = site;
        await ready();
        await type('description', 'Typed before.');
        await act('sendProject', rajesh);
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        await click('[data-step=withdraw]');
        await said('Shop Orders withdrawn.');
        await until("document.querySelector('.save') !== null");
        assert.equal(await typedIn('description'), 'Typed before.');
        assert.equal((await stored()).length, 1);
        await site.open(await site.read('location.href')); // it belongs to the new version in the store too
        await until("document.querySelector('.save') !== null");
        assert.equal(await typedIn('description'), 'Typed before.');
      },
    ],
    [
      'typed text that the browser could not store is not lost by a step, nor by one that was refused',
      async (t) => {
        const site = await onShop(t);
        const { type, act, click, until, said, typedIn, ready, stored, text, now, change } = site;
        await ready();
        await site.read(REFUSE);
        await type('description', 'Typed before.');
        await act('sendProject', rajesh);
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        change((transaction) => transaction.run('UPDATE project SET version = version + 1'));
        await click('[data-step=withdraw]');
        await until("document.querySelector('[data-now]') !== null");
        await click('[data-now]');
        await until(
          "document.querySelector('[data-now]') === null && document.querySelector('[data-differs]') !== null",
        );
        assert.match(await text('[data-differs]'), /Typed before\./);
        await click('[data-step=withdraw]');
        await said('Shop Orders withdrawn.');
        await until("document.querySelector('.save') !== null");
        assert.equal(await typedIn('description'), 'Typed before.');
        assert.match(await text('.note.info'), /^Your text is back\./);
        assert.deepEqual(await stored(), []);
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.equal(now().profile.description, 'Typed before.');
      },
    ],
    [
      'PRJ-08, BR-PRJ-13: the revisions are listed, an earlier one can only be read, and the current one is the project',
      async (t) => {
        const site = await onShop(t, {
          before: ({ act, save, full, person, change }) =>
            act('sendProject', rajesh).then(() => {
              act('approveProject', meera);
              save({ ...full, title: 'Shop two', packs: ['iso-27001'] }, { by: person(rajesh), code: 'SHO' });
              change((transaction) => transaction.run("UPDATE library_item SET is_offered = 0 WHERE code = 'dpdp'"));
            }),
          title: 'Shop two',
        });
        const { click, titled, texts, read, text, has, typedIn, open, address, until, press, problems } = site;
        await click('.head a');
        await titled('Revisions of Shop two');
        assert.equal(await address(), '#/setup/SHO/revisions');
        assert.deepEqual(await texts('.crumb li'), ['Configuration', 'Project setup', 'Shop two', 'Revisions']);
        assert.deepEqual(await texts('td:first-child'), ['r0.2 Current', 'r0.1']);
        const approved = await texts('td:last-child');
        assert.equal(approved[0], 'Not approved');
        assert.match(approved[1], /^today, /);
        assert.equal(await text('.side [aria-current] .t'), 'Project setup');
        await click('tr:last-child a');
        await titled('Shop Orders, r0.1');
        assert.match(await text('.head p'), /^SHO r0\.1 · approved today, \d\d:\d\d, Meera Shah · saved today, /);
        assert.match(await text('.note.info'), /^This is an earlier revision\. It can only be read\./);
        const ticked = await read(
          "[...document.querySelectorAll('input[name=packs]:checked')].map(({ value }) => value).join()",
        );
        assert.deepEqual([ticked, await typedIn('title')], ['dpdp,wcag', SHOP]);
        assert.match(await text('label:has(#packs-dpdp)'), /No longer offered/);
        assert.equal(await has('.save, [data-step], [data-in-force], [data-check], [data-domains]'), false);
        assert.equal(await read("document.querySelectorAll('#view input[type=checkbox]:not(:disabled)').length"), 0);
        await read("document.querySelector('#title').focus()");
        await press('Tab');
        assert.equal(await read('document.activeElement.name'), 'description');
        await click('.note a');
        await titled('Shop two');
        const base = (await read('location.href')).split('#')[0];
        await open(`${base}#/setup/SHO/r0.2`);
        await titled('Shop two');
        await until("location.hash === '#/setup/SHO'");
        assert.deepEqual(problems, []);
        await open(`${base}#/setup/SHO/r0.9`);
        await titled('Project not found');
      },
    ],
    [
      'S03-8: the revisions of a project that this person may not open are not found',
      async (t) => {
        const site = await onShop(t, {
          id: elena,
          title: 'Project not found',
          path: '/revisions',
          before: ({ giveRole, projectId }) => giveRole(elena, 'project_admin', projectId('FIRST')),
        });
        assert.equal(await site.has('table'), false);
      },
    ],
    [
      'S09-6, S11-7: contrast and width of every state of the approval, wide and on a phone, light and dark',
      async (t) => {
        const site = await onShop(t, { id: meera });
        const { size, read, act, open, ready, click, inDialog, goTo, titled, until, press } = site;
        const look = async (what) => {
          for (const width of [1280, 390, 320]) {
            await size(width);
            for (const mode of ['light', 'dark']) {
              await read(`document.documentElement.dataset.theme = '${mode}'`);
              const contrast = await read(CONTRAST);
              assert.ok(contrast >= 4.5, `${what} ${width} ${mode}: ${contrast}`);
            }
            assert.equal(await read(FITS), true, `${what} ${width}`);
          }
        };
        const again = async () => {
          await open(await read('location.href'));
          await ready();
        };
        await ready();
        await look('draft');
        await act('sendProject', rajesh);
        await again();
        await until(`document.querySelector('${COUNT}') !== null`);
        await look('in review');
        await click('[data-step=send-back]');
        await inDialog('What has to change?');
        await look('question');
        await press('Escape');
        await act('sendProjectBack', meera, { comment: 'W'.repeat(1000) });
        await again();
        await look('sent back');
        site.save({ ...site.full, title: 'T'.repeat(80) }, { by: site.person(rajesh), code: 'SHO', as: 'revision' });
        await goTo('#/setup/SHO/revisions');
        await titled(`Revisions of ${'T'.repeat(80)}`);
        await look('revisions');
        await goTo('#/setup/SHO/r0.1');
        await titled('Shop Orders, r0.1');
        await look('earlier revision');
      },
    ],
  ];
};
