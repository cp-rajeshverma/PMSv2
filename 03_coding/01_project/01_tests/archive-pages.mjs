// Archiving and restoring on the project page, and a long list of revisions, in a real browser.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { shopOf } from './approval-pages.mjs';
import { PEOPLE } from './place.mjs';

const { meera, rajesh } = PEOPLE;
const REFUSE = "Storage.prototype.setItem = () => { throw new Error('full'); }";
const ARCHIVE = '[data-step=archive]';
const RESTORE = '[data-step=restore]';
const QUESTION = 'Archive Shop Orders?';

export const archivePageTests = (siteOf) => {
  const onShop = shopOf(siteOf);
  const approve = async ({ act }) => {
    await act('sendProject', rajesh);
    await act('approveProject', meera);
  };

  return [
    [
      'BR-PRJ-14, PRJ-14: a project is archived after a question, can only be read, and is restored, with the keyboard',
      async (t) => {
        const site = await onShop(t, { before: approve });
        const { read, press, inDialog, noDialog, said, text, texts, has, now, until, goTo, titled, open, codes } = site;
        assert.deepEqual(await texts('.head .row [data-step], .head .row a'), ['Archive project']);
        await read(`document.querySelector('${ARCHIVE}').focus()`);
        await press('Enter');
        await inDialog(QUESTION);
        assert.equal(
          await text('dialog p'),
          'Nobody can select or change it any more, in SIA and RAM, and its active run is deactivated. All records and files are kept, and you can restore it later.',
        );
        assert.equal((await texts('dialog p')).length, 1);
        await press('Escape');
        await noDialog();
        assert.equal(now().status, 'approved');
        await press('Enter');
        await inDialog(QUESTION);
        await read("document.querySelector('dialog form .primary').focus()");
        await press('Enter');
        await said('Shop Orders archived.');
        assert.equal(now().status, 'archived');
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.match(
          await text('.note.info'),
          /^Archived today, \d\d:\d\d, by Rajesh V\. Its records and files are kept\. Nobody can select or change it until it is restored\. ?See its runs ?Restore project$/,
        );
        assert.equal(await read("document.querySelector('.note.info a').getAttribute('href')"), '#/projects/SHO/runs');
        assert.match(await text('.head p'), /^▣Archived\s*SHO r0\.1 · approved in r0\.1 · saved today/);
        assert.equal(await has(`.save, ${ARCHIVE}, [data-step=send]`), false);
        assert.equal(
          await read("document.querySelectorAll('#view form input:not([type=checkbox]):not([readonly])').length"),
          0,
        );
        await goTo('#/setup');
        await titled('Project setup');
        await until("document.querySelector('tbody') !== null");
        assert.deepEqual([await codes(), (await texts('tbody .badge')).at(-1)], [['FIRST', 'SHO'], '▣Archived']);
        await goTo('#/setup/SHO');
        await titled('Shop Orders');
        await open(await read('location.href'));
        await until(`document.querySelector('${RESTORE}') !== null`);
        await read(`document.querySelector('${RESTORE}').focus()`);
        await press('Enter');
        await said('Shop Orders restored. It can be selected again.');
        assert.deepEqual([now().status, await has('.save'), await has(ARCHIVE)], ['approved', true, true]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-PRJ-19: while the project is in review there is no button, and a draft is restored as a draft',
      async (t) => {
        const site = await onShop(t, { before: ({ act }) => act('sendProject', rajesh) });
        const { click, has, said, inDialog, confirm, now, ready, text } = site;
        assert.equal(await has(ARCHIVE), false);
        await click('[data-step=withdraw]');
        await said('Shop Orders withdrawn.');
        await click(ARCHIVE);
        await inDialog(QUESTION);
        await confirm();
        await said('Shop Orders archived.');
        assert.doesNotMatch(await text('.head p'), /approved/);
        assert.equal(await has('.note.info a'), false); // never approved, so it has no run
        await click(RESTORE);
        await said('Shop Orders restored as a draft.');
        await ready();
        assert.deepEqual([now().status, await has('[data-step=send]')], ['draft', true]);
      },
    ],
    [
      'S11-4: whoever may not archive has no button, and sees why an archived project cannot be changed',
      async (t) => {
        const site = await onShop(t, {
          before: ({ change }) =>
            change((transaction) =>
              transaction.run(
                "UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = 'project.archive')",
              ),
            ),
        });
        const { has, setProject, open, read, until, text } = site;
        assert.equal(await has(ARCHIVE), false);
        setProject('is_active = 0', 'SHO');
        await open(await read('location.href'));
        await until("document.querySelector('.note.info') !== null");
        assert.match(await text('.note.info'), /until it is restored\.$/);
        assert.equal(await has(RESTORE), false);
      },
    ],
    [
      'S11-6: typed text that is not saved stays when the project is archived, after a reload, and after restoring',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, inDialog, confirm, said, cells, text, stored, now, has } = site;
        const { goTo, titled, noDialog, open, read, until, typedIn } = site;
        await ready();
        await type('description', 'Typed before.');
        await click('#regions-uk');
        await click(ARCHIVE);
        await inDialog(QUESTION);
        await inDialog('What you typed and did not save stays in this browser for 7 days.');
        await confirm();
        await said('Shop Orders archived.');
        assert.equal(now().profile.description, 'A web shop.');
        assert.ok((await cells()).includes('Typed before.'));
        assert.match(await text('[aria-labelledby=differs] .note'), /^Your text is not saved\. /);
        assert.equal(await typedIn('description'), 'A web shop.');
        assert.equal(await has('[data-keep-mine]'), false);
        assert.equal((await stored()).length, 1);
        await goTo('#/setup'); // it is stored, so nobody is asked
        await titled('Project setup');
        await noDialog();
        await goTo('#/setup/SHO');
        await until("document.querySelector('[data-differs]') !== null");
        await open(await read('location.href'));
        await until("document.querySelector('[data-differs]') !== null");
        await click(RESTORE);
        await said('Shop Orders restored as a draft.');
        await until("document.querySelector('.save') !== null");
        assert.equal(await typedIn('description'), 'Typed before.');
        assert.ok(await read("document.querySelector('#regions-uk').checked"));
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual([now().profile.description, now().profile.regions], ['Typed before.', ['in', 'uk']]);
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'S11-6: text that the browser could not store is not lost either, also when archiving was refused',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, inDialog, confirm, said, noDialog, until, typedIn, read, change, text, act } = site;
        await ready();
        await read(REFUSE);
        await type('description', 'Typed before.');
        change((transaction) => transaction.run("UPDATE project SET version = version + 1 WHERE code = 'SHO'"));
        await click(ARCHIVE);
        await inDialog('What you typed and did not save stays only while this page is open.');
        await confirm();
        await inDialog('so nothing was done');
        await click('[data-cancel]');
        await noDialog();
        await until("document.querySelector('[data-keep-mine]') !== null");
        assert.match(await text('[data-differs]'), /Typed before\./);
        // The text can also wait in the comparison while the project is archived.
        await click(ARCHIVE);
        await inDialog('stays only while this page is open');
        await confirm();
        await said('Shop Orders archived.');
        assert.match(await text('[data-differs]'), /Typed before\./);
        await act('restoreProject', meera);
        await click(RESTORE);
        await until("document.querySelector('[data-step-problem] .note') !== null");
        assert.match(
          await text('[data-step-problem]'),
          /^Meera Shah changed this project in the meantime, so nothing was done\./,
        );
        await click('[data-now]');
        await until("document.querySelector('[data-keep-mine]') !== null");
        await click('[data-keep-mine]');
        assert.equal(await typedIn('description'), 'Typed before.');
      },
    ],
    [
      'S03-4: after a lost answer archiving and restoring can be repeated, and are done once',
      async (t) => {
        const site = await onShop(t);
        const { ready, click, loseAnswer, inDialog, confirm, said, until, noDialog, entries, type, text, typedIn } =
          site;
        await ready();
        site.later(1); // the clock of the test stands still, and the project was saved just now
        await click(ARCHIVE);
        await inDialog(QUESTION);
        await loseAnswer('POST');
        await confirm();
        await inDialog('The server did not answer.');
        await confirm();
        await said('Shop Orders archived.');
        await loseAnswer('POST');
        await click(RESTORE);
        await until("document.querySelector('[data-step-problem] .note') !== null");
        await click(RESTORE);
        await said('Shop Orders restored as a draft.');
        const actions = () =>
          entries()
            .map(({ action }) => action)
            .filter((one) => /archive|restore/.test(one));
        assert.deepEqual(actions(), ['project_archive', 'project_restore']);
        // "Cancel" after a lost answer shows what has happened, with the typed text.
        await ready();
        await type('description', 'Typed before.');
        await click(ARCHIVE);
        await inDialog(QUESTION);
        await loseAnswer('POST');
        await confirm();
        await inDialog('The server did not answer.');
        await click('[data-cancel]');
        await noDialog();
        await until(`document.querySelector('${RESTORE}') !== null`);
        assert.match(await text('[data-differs]'), /Typed before\./);
        await click(RESTORE);
        await said('restored as a draft');
        await until("document.querySelector('.save') !== null");
        assert.equal(await typedIn('description'), 'Typed before.');
      },
    ],
    [
      'AD-9: a text that somebody else has saved over before archiving is compared after restoring, and not taken over',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, said, until, text, act, full, person, read, open, now, typedIn, later } = site;
        await ready();
        await type('description', 'Of Rajesh.');
        later(1);
        site.save({ ...full, description: 'Of Meera.' }, { by: person(meera), code: 'SHO' });
        await act('archiveProject', meera);
        await open(await read('location.href'));
        await until("document.querySelector('[data-differs]') !== null");
        assert.match(await text('[aria-labelledby=differs] .note'), /^Meera Shah saved this project /);
        await click(RESTORE);
        await said('restored as a draft');
        await until("document.querySelector('[data-keep-mine]') !== null");
        assert.match(await text('[data-differs]'), /Of Meera\.\s*Of Rajesh\./);
        await click('[data-keep-mine]');
        assert.equal(await typedIn('description'), 'Of Rajesh.');
        assert.equal(now().profile.description, 'Of Meera.');
      },
    ],
    [
      'AD-9: when somebody else restores, the page does not speak of a save that did not happen',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, inDialog, confirm, said, act, open, read, until, text } = site;
        await ready();
        await type('description', 'Typed before.');
        await click(ARCHIVE);
        await inDialog(QUESTION);
        await confirm();
        await said('Shop Orders archived.');
        await act('restoreProject', meera);
        await open(await read('location.href'));
        await until("document.querySelector('[data-keep-mine]') !== null");
        assert.match(
          await text('[aria-labelledby=differs] .note'),
          /^This project was changed in the meantime\. Your text from before is not saved\.$/,
        );
      },
    ],
    [
      'S11-6: while a project is being restored, the buttons of the comparison do nothing, also when the answer is lost',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, inDialog, confirm, said, read, until, has, typedIn, loseAnswer } = site;
        await ready();
        for (const isLost of [false, true]) {
          await type('description', 'Typed before.');
          await click(ARCHIVE);
          await inDialog(QUESTION);
          await confirm();
          await said('Shop Orders archived.');
          if (isLost) await loseAnswer('POST');
          await read(
            "{ const real = window.fetch; window.fetch = async (url, more) => { if (String(url).endsWith('/restore')) { window.fetch = real; await new Promise((go) => { window.release = go; }); } return real(url, more); }; window.release = undefined; }",
          );
          await click(RESTORE);
          await until('window.release !== undefined');
          await click('[data-use-saved]');
          assert.equal(await has('[data-use-saved]'), true);
          await read('window.release()');
          if (isLost) {
            await until("document.querySelector('[data-step-problem] .note') !== null");
            await click('[data-use-saved]'); // it works again
            await until("document.querySelector('[data-use-saved]') === null");
            continue;
          }
          await until("document.querySelector('.save') !== null");
          assert.equal(await typedIn('description'), 'Typed before.');
          await type('description', 'A web shop.');
          await ready();
        }
      },
    ],
    [
      'S11-6: two tabs: the question is true, and a tab whose text was replaced in the store asks before it is left',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, inDialog, confirm, said, stored, read, goTo, press, noDialog, text } = site;
        await ready();
        await type('description', 'First tab.');
        const other = await site.openTab();
        await other.open(await read('location.href'));
        await other.until("document.querySelector('.save') !== null");
        await other.type('description', 'Second tab.');
        await other.until("localStorage.getItem('texts').includes('Second tab.')");
        await click(ARCHIVE);
        await inDialog('What you typed and did not save stays in this browser for 7 days.');
        await confirm();
        await said('Shop Orders archived.');
        const isAsked = "!window.dispatchEvent(new Event('beforeunload', { cancelable: true }))";
        assert.equal(await read(isAsked), false);
        await other.type('description', 'Second tab again.');
        await other.until("localStorage.getItem('texts').includes('Second tab again.')");
        assert.equal(await read(isAsked), true);
        await goTo('#/setup');
        await inDialog('Leave without saving?');
        await press('Escape');
        await noDialog();
        assert.match(await text('[data-differs]'), /First tab\./);
        assert.equal((await stored()).length, 1);
      },
    ],
    [
      'a text that only looks different is no reason for a promise, and the message says that the project is archived',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, click, inDialog, confirm, said, read, texts, stored, has } = site;
        await ready();
        await type('description', 'A web  shop. ');
        await click(ARCHIVE);
        await inDialog(QUESTION);
        assert.equal((await texts('dialog p')).length, 1);
        await confirm();
        await said('Shop Orders archived.');
        assert.match(await read("document.querySelector('#message').textContent"), /archived/);
        assert.deepEqual([await stored(), await has('[data-differs]')], [[], false]);
      },
    ],
    [
      'S11-4: whoever may not change the project any more gets no promise about saving',
      async (t) => {
        const site = await onShop(t);
        const { ready, type, change, open, read, until, text } = site;
        await ready();
        await type('description', 'Typed before.');
        change((transaction) =>
          transaction.run(
            "UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = 'project.update')",
          ),
        );
        await open(await read('location.href'));
        await until("document.querySelector('[data-differs]') !== null");
        assert.equal(await text('[aria-labelledby=differs] .note'), 'Your text is not saved.');
      },
    ],
    [
      'S03-7: the list of revisions shows the newest 500, and says that there are more',
      async (t) => {
        const site = await onShop(t, {
          before: ({ change }) =>
            change((transaction) => {
              const { id } = transaction.get("SELECT id FROM project WHERE code = 'SHO'");
              transaction.run(
                `INSERT INTO project_revision (org_id, project_id, number, title, created_at, changed_at, changed_by)
                 WITH RECURSIVE n (i) AS (SELECT 2 UNION ALL SELECT i + 1 FROM n WHERE i < 501)
                 SELECT 2, ?, i, 'Shop Orders', 'x', '2026-12-27T10:00:00Z', 1 FROM n`,
                [id],
              );
              transaction.run('UPDATE project SET revision = 501 WHERE id = ?', [id]);
            }),
          path: '/revisions',
          title: 'Revisions of Shop Orders',
        });
        const { read, text, click, titled, size } = site;
        assert.equal(await read("document.querySelectorAll('tbody tr').length"), 500);
        assert.equal(await text('tbody tr:last-child td'), 'r0.2');
        assert.equal(
          await text('.note'),
          'There are more revisions than this page can show. The newest 500 are here. An older one opens with its address, for example r0.1.',
        );
        await size(320);
        assert.equal(await read(FITS), true);
        await click('.note a');
        await titled('Shop Orders, r0.1');
      },
    ],
    [
      'S09-6, S11-7: contrast and width of archiving, wide and on a phone, light and dark',
      async (t) => {
        const title = 'W'.repeat(80);
        const site = await onShop(t, { id: meera, before: approve, given: { title }, title });
        const { size, read, ready, click, inDialog, press, noDialog, type, confirm, said, until, loseAnswer } = site;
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
        await ready();
        await look('with the button');
        await type('description', 'D'.repeat(500));
        await click(ARCHIVE);
        await inDialog('Archive W');
        await look('question');
        await press('Escape');
        await noDialog();
        await click(ARCHIVE);
        await inDialog('Archive W');
        await confirm();
        await said('archived.');
        await look('archived, with typed text');
        await loseAnswer('POST');
        await click(RESTORE);
        await until("document.querySelector('[data-step-problem] .note') !== null");
        await look('not restored');
        assert.ok(await read(`document.querySelector('${RESTORE}').getBoundingClientRect().height >= 44`));
      },
    ],
  ];
};
