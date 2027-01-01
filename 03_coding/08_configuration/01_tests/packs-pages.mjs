// The pages of compliance packs in a real browser, with the real modules of SIA. One file for each browser uses it. Those of
// templates are in templates-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { COLLEAGUE, DPDP, PACKS, PACKS_TITLE, siteOf } from './packs-site.mjs';

const { rajesh, elena } = PEOPLE;
const SCRIPT = '<img src=x onerror=alert(1)>';
const CHANGE = 'Change DPDP';
let browser;
let pages;
const site = (t, given) => siteOf(t, { browser, pages, ...given });
const onPack = (t, given) => site(t, { part: `${PACKS}/dpdp`, title: DPDP, ...given });
const onEdit = (t, given) => site(t, { part: `${PACKS}/dpdp/edit`, title: CHANGE, ...given });
const PDF = '%PDF-1.7 invented';
const READY = "document.querySelector('.skel') === null";

/** The ways of a person on the page that changes a pack. */
const editing = (place) => {
  const { press, inDialog, fill, takeOver, tick, confirm, noDialog, type, forget, said, text, until } = place;
  return {
    async addRule(id, { title = 'A title', stages = ['2'], artifacts = ['brd'] } = {}) {
      await press('[data-add-rule]');
      await inDialog('Add a rule');
      await fill({ 'rule-id': id, 'rule-title': title, 'rule-text': 'What is true' });
      for (const stage of stages) await tick('rule-stages', stage);
      for (const one of artifacts) await tick('rule-artifacts', one);
      await takeOver();
    },
    async saveDraft() {
      await forget();
      await press('[data-save]');
      await said('Draft saved. Nobody uses it yet.');
    },
    async use(reason = 'Decided by the compliance owner') {
      await press('[data-use]');
      await inDialog('into use?');
      await type('reason', reason);
      await confirm();
      await noDialog();
    },
    why: () => text('#why'),
    waitForNotice: () => until("document.querySelector('[data-saving] [data-notice] .note') !== null"),
  };
};
/** Chooses a file in the page, as a person does it in the window of the computer. size: filled with the same letter. */
const chooseFile = (place, name, { size, text = PDF } = {}) =>
  place.read(
    `{ const all = new DataTransfer(); all.items.add(new File([${size ? `'%PDF-' + 'a'.repeat(${size - 5})` : JSON.stringify(text)}], ${JSON.stringify(name)}, { type: 'application/pdf' })); const one = document.querySelector('#pdf'); one.files = all.files; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
  );

const tests = [
  [
    'BR-CFG-18, S11-4: everybody with a role reads all packs and each of them, and sees no button and no draft',
    async (t) => {
      const place = await site(t, {
        id: elena,
        part: PACKS,
        title: PACKS_TITLE,
        before: ({ savePack }) =>
          savePack((content) => {
            content.scope = 'A text that nobody uses yet';
          }),
      });
      const { texts, lines, text, has, goOn, menu, problems, read, until, packNow } = place;
      assert.ok((await menu()).includes(PACKS_TITLE));
      assert.ok(!(await menu()).includes('Templates'));
      assert.equal(await text('.side [aria-current] .t'), PACKS_TITLE);
      assert.deepEqual(await texts('th'), ['Pack', 'State', 'Rules', 'Certified PDF', 'Revision', 'Projects']);
      const line = (await texts('[data-pack=dpdp]'))[0];
      assert.match(line, /^DPDP ?DPDP Act \(India\) ?Starter ?\d+ ?None ?r0\.1 ?\d+$/);
      assert.equal(await has('[data-add]'), false);
      await goOn(`${PACKS}/dpdp`, DPDP);
      assert.equal(await text('.side [aria-current] .t'), PACKS_TITLE);
      const { content } = await packNow();
      assert.equal((await texts('[data-card=rules] tbody tr')).length, content.rules.length);
      assert.match((await texts('[data-card=rules] tbody tr'))[0], /^DPDP-01 ?.+2, 3 ?BRD, Design$/);
      assert.match(await text('dl'), /Suggested for.*Personal data.*Region India.*Confirmed by.*Nobody yet/);
      assert.doesNotMatch(
        await read("document.querySelector('#view').innerText"),
        /nobody uses yet|change is waiting/i,
      );
      for (const button of ['[data-confirm]', '[data-offer]', '#pdf', '[href$="/edit"]'])
        assert.equal(await has(button), false, button);
      await goOn(`${PACKS}/dpdp/edit`, CHANGE);
      assert.match(await text('.state'), /^This area is for platform admins/);
      assert.equal(await has('[data-save]'), false);
      await place.choose('Back to the pack');
      await until(`document.querySelector('h1').textContent === '${DPDP}' && ${READY}`);
      await goOn(`${PACKS}/not-there`, 'This pack does not exist');
      assert.deepEqual(
        problems.filter((one) => !one.includes('404')),
        [],
      );
      assert.equal((await lines('rules')).length, 0);
    },
  ],
  [
    'BR-CFG-18, BR-CFG-21, RULE-CFG-44, RULE-CFG-45: with the keyboard: a pack is added, its mistakes are named, and it is put into use',
    async (t) => {
      const place = await site(t);
      const { press, inDialog, fill, type, key, wrongInDialog, until, titled, ready, mistakes, isOff, said } = place;
      const { text, texts, tick, packNow, goOn, noDialog, confirm, isFocused, problems } = place;
      const { addRule, saveDraft, use, why } = editing(place);
      await press('[data-add]');
      await inDialog('Add a pack');
      await fill({ id: 'EU Act', short_name: ' ' });
      await key('Enter');
      await until("document.querySelector('dialog [aria-invalid=true]') !== null");
      assert.deepEqual(await wrongInDialog(), [
        ['id', 'Enter small letters, digits and hyphens, for example eu-ai-act.'],
        ['short_name', 'Enter a short name with up to 20 characters.'],
      ]);
      await fill({ id: 'dpdp', short_name: 'EU AI Act' });
      await key('Enter');
      await until("document.querySelector('#id-hint').className === 'fail'");
      assert.deepEqual(await wrongInDialog(), [['id', 'This id is not free. Take another one.']]);
      await type('id', 'eu-ai-act');
      await key('Enter');
      await titled('Change EU AI Act');
      await ready();
      assert.ok((await mistakes()).includes('Name: Enter a name.'));
      assert.equal(await isOff('[data-use]'), true);
      assert.match(await why(), /^Correct \d+ mistakes first\.$/);
      await type('name', SCRIPT);
      assert.equal(await why(), 'Save the draft before you put it into use.');
      await fill({
        standard: 'Regulation (EU) 2024/1689',
        scope: 'Solutions that use models',
        suggestion: 'Uses a model',
      });
      await tick('data_types', 'personal');
      await addRule('EUAI-01', { stages: [] });
      await isFocused('[data-add-rule]');
      await saveDraft();
      await isFocused('[data-card=mistakes] h2');
      assert.deepEqual(await mistakes(), ['Rule EUAI-01: It names no stage.']);
      assert.equal(await why(), 'Correct 1 mistake first.');
      await press('[data-rule="0"]');
      await inDialog('Change EUAI-01');
      await tick('rule-stages', '2');
      await tick('rule-stages', '3');
      await confirm();
      await noDialog();
      await isFocused('[data-rule="0"]');
      await saveDraft();
      assert.deepEqual(await mistakes(), []);
      await isFocused('[data-use]');
      assert.equal(await why(), 'The draft is saved. Nobody uses it yet.');
      await press('[data-use]');
      await inDialog('Put EU AI Act r0.1 into use?');
      await confirm();
      await until("document.querySelector('#reason-hint').className === 'fail'");
      await key('Escape');
      await noDialog();
      await use();
      await said('EU AI Act r0.1 is in use.');
      await titled(SCRIPT);
      await ready();
      assert.equal(await text('.head .mono'), 'r0.1');
      assert.match((await texts('[data-card=rules] tbody tr'))[0], /^EUAI-01 ?A title ?What is true ?2, 3 ?BRD$/);
      const { content, draft } = await packNow('eu-ai-act');
      assert.deepEqual([content.data_types, content.rules[0].stages, draft], [['personal'], [2, 3], null]);
      await goOn(PACKS, PACKS_TITLE);
      assert.match((await texts('[data-pack=eu-ai-act]'))[0], /Starter/);
      assert.deepEqual(
        problems.filter((one) => !one.includes('status of 422')),
        [],
      );
    },
  ],
  [
    'RULE-CFG-44: a draft is discarded, and a pack that was never in use goes with it',
    async (t) => {
      const place = await onEdit(t, {
        async before({ call, savePack }) {
          await call('POST', '/packs', { id: 'house', short_name: 'House' });
          await savePack((content) => content.rules.pop());
        },
      });
      const { press, inDialog, takeOver, said, titled, ready, has, goOn, text, packNow, problems, texts } = place;
      const before = await packNow();
      await press('[data-discard]');
      await inDialog('DPDP r0.1 stays as it is.');
      await takeOver();
      await said('The draft is discarded.');
      await titled(DPDP);
      await ready();
      assert.equal(await has('[data-waiting]'), false);
      assert.deepEqual((await packNow()).content, before.content);
      await goOn(`${PACKS}/house`, 'House');
      assert.match(await text('[data-waiting]'), /^This pack was never in use\./);
      assert.deepEqual([await has('[data-confirm]'), await has('#pdf')], [false, false]);
      await goOn(`${PACKS}/house/edit`, 'Change House');
      await press('[data-discard]');
      await inDialog('The pack was never in use, so it goes too.');
      await takeOver();
      await titled(PACKS_TITLE);
      await ready();
      assert.equal((await texts('[data-pack=house]')).length, 0);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S11-6: what is not saved stays after a failed save and a reload, is saved then, or is discarded',
    async (t) => {
      const place = await onEdit(t);
      const { type, rule, press, text, reload, read, has, packNow, isOff, goTo, inDialog, takeOver, titled } = place;
      const { saveDraft, waitForNotice, why } = editing(place);
      assert.deepEqual([await isOff('[data-use]'), await why()], [true, 'Nothing has changed.']);
      await type('scope', 'Everybody in India');
      await rule('fail', 'PUT', '/packs/dpdp/draft');
      await press('[data-save]');
      await waitForNotice();
      assert.match(await text('[data-saving] .note'), /Your changes are still on this page\.$/);
      assert.equal((await packNow()).draft, null);
      await reload(CHANGE);
      assert.match(await text('[data-back]'), /^What you changed today, \d\d:\d\d is back\. It is not saved yet\./);
      assert.equal(await read("document.querySelector('[name=scope]').value"), 'Everybody in India');
      await saveDraft();
      assert.equal((await packNow()).draft.content.scope, 'Everybody in India');
      assert.equal(await read("localStorage.getItem('texts')"), '[]');
      await press('[data-remove-rule="0"]');
      await reload(CHANGE);
      await press('[data-undo]');
      assert.equal(await has('[data-back]'), false);
      assert.match((await place.lines('rules'))[0], /^DPDP-01/);
      await type('scope', 'Something else');
      await goTo(PACKS); // leaving asks
      await inDialog('Leave without saving?');
      await takeOver();
      await titled(PACKS_TITLE);
      assert.deepEqual(place.problems, []);
    },
  ],
  [
    'RULE-CFG-44, AD-9: two people change the same draft, and nobody overwrites the other without knowing it',
    async (t) => {
      const place = await onEdit(t);
      const { type, savePack, press, until, text, texts, inDialog, isOff, packNow, takeOver, read, mistakes } = place;
      const { saveDraft, why } = editing(place);
      await type('scope', 'Mine');
      await savePack((content) => {
        content.scope = 'Of the colleague';
        content.name = 'Another name';
      });
      await press('[data-save]');
      await until("document.querySelector('[data-conflict]') !== null");
      assert.match(
        await text('[data-conflict]'),
        new RegExp(`^${COLLEAGUE} saved this today, \\d\\d:\\d\\d\\. Nothing of yours was saved\\.`),
      );
      assert.deepEqual(
        [await isOff('[data-save]'), await isOff('[data-use]'), await why()],
        [true, true, 'See what differs first.'],
      );
      await press('[data-differs]');
      await inDialog('What differs');
      assert.deepEqual(await texts('[data-differs] tbody tr'), ['For whomMineOf the colleague']);
      await takeOver();
      assert.equal(await read("document.querySelector('[name=name]').value"), 'Another name');
      assert.equal(await read("document.querySelector('[name=scope]').value"), 'Mine');
      await saveDraft();
      const { draft } = await packNow();
      assert.deepEqual([draft.content.scope, draft.content.name, await mistakes()], ['Mine', 'Another name', []]);
      await place.usePack(); // the colleague puts it into use, while this page is open
      await type('scope', 'Mine again');
      await press('[data-save]');
      await until("document.querySelector('[data-conflict]') !== null");
      assert.match(await text('[data-conflict]'), new RegExp(`^${COLLEAGUE} saved this`));
      assert.deepEqual(place.others(409), []);
    },
  ],
  [
    'RULE-CFG-45, RULE-CFG-49: when something newer is in use, the page shows both texts, and going on from it is a decision',
    async (t) => {
      const place = await onEdit(t, {
        async before({ savePack, importNext }) {
          await savePack((content) => {
            content.scope = 'Of the draft';
          });
          importNext(({ packs }) => {
            packs.find(({ id }) => id === 'dpdp').reason = 'Of the import';
          });
        },
      });
      const { text, texts, press, inDialog, takeOver, isOff, has, packNow, read, reload, noDialog, key } = place;
      const { saveDraft, use } = editing(place);
      assert.match(await text('[data-newer]'), /^r0\.2 is in use now, and this draft began with r0\.1\./);
      assert.equal(await isOff('[data-use]'), true);
      await press('[data-both]');
      await inDialog('Both texts');
      assert.equal((await texts('[data-differs] tbody th')).join(), 'For whom,Reason of a suggestion');
      await key('Escape');
      await noDialog();
      assert.equal((await packNow()).draft.begun_from, 'r0.1'); // closing decides nothing
      await press('[data-both]');
      await inDialog('Both texts');
      await takeOver();
      const typed = () => read("['scope', 'suggestion'].map((name) => document.querySelector(`[name=${name}]`).value)");
      assert.deepEqual(await typed(), ['Of the draft', 'Of the import']);
      await reload(CHANGE);
      assert.deepEqual([await typed(), await has('[data-back]')], [['Of the draft', 'Of the import'], true]);
      await saveDraft();
      assert.equal(await has('[data-newer]'), false);
      await use();
      await place.said('DPDP r0.3 is in use.');
      const { content } = await packNow();
      assert.deepEqual([content.scope, content.reason], ['Of the draft', 'Of the import']);
      assert.deepEqual(place.problems, []);
    },
  ],
  [
    'RULE-CFG-46: a confirmation names position and day, starts the next revision, and ends with a changed text',
    async (t) => {
      const place = await onPack(t);
      const { press, inDialog, confirm, until, wrongInDialog, type, said, text, goOn, has, packNow, noDialog } = place;
      const { isFocused, call } = place;
      const { saveDraft, use } = editing(place);
      await press('[data-confirm]');
      await inDialog('Confirm DPDP r0.1');
      await confirm();
      await until("document.querySelector('dialog [aria-invalid=true]') !== null");
      assert.deepEqual(await wrongInDialog(), [['by', 'Enter the position of the expert.']]);
      await type('by', 'Data protection officer');
      await confirm();
      await said('DPDP is confirmed, r0.2.');
      await noDialog();
      await isFocused('[data-confirm]');
      assert.match(await text('.head'), /r0\.2.*Confirmed/);
      assert.match(await text('dl'), /Data protection officer, \d+ [A-Z][a-z]{2} \d{4}/);
      await goOn(`${PACKS}/dpdp/edit`, CHANGE);
      assert.match(await text('[data-confirmation]'), /given by the Data protection officer\. After that/);
      await type('scope', 'Another text');
      await saveDraft();
      await press('[data-use]');
      await inDialog('The confirmation ends.');
      await place.key('Escape');
      await noDialog();
      await use();
      await until(`document.querySelector('h1').textContent === '${DPDP}' && ${READY}`);
      assert.match(await text('.head'), /r0\.3.*Starter/);
      assert.equal((await packNow()).confirmed, null);
      // Somebody else was faster, so this page is read again.
      const { version } = await packNow();
      await call('PUT', '/packs/dpdp/offered', { version, offered: false, reason: 'Decided' });
      await press('[data-confirm]');
      await type('by', 'Data protection officer');
      await confirm();
      await until("document.querySelector('[data-problem]') !== null");
      assert.match(await text('[data-problem]'), new RegExp(`^${COLLEAGUE} changed this in the meantime`));
      assert.equal(await has('[data-not-offered]'), true);
      assert.deepEqual(place.others(409), []);
    },
  ],
  [
    'BR-CFG-18, RULE-CFG-16: a pack is no longer offered and offered again, each time with a reason',
    async (t) => {
      const place = await onPack(t);
      const { press, inDialog, confirm, until, type, said, text, has, packNow, noDialog, isFocused, problems } = place;
      await press('[data-offer]');
      await inDialog('No longer offer DPDP?');
      await confirm();
      await until("document.querySelector('#reason-hint').className === 'fail'");
      await type('reason', 'Replaced by another one');
      await confirm();
      await said('DPDP is no longer offered.');
      await noDialog();
      await isFocused('[data-offer]');
      assert.match(await text('[data-not-offered]'), /^This pack is no longer offered\./);
      assert.deepEqual([(await packNow()).offered, await text('.head .mono')], [false, 'r0.1']);
      await press('[data-offer]');
      await inDialog('Offer DPDP again?');
      await type('reason', 'Needed again');
      await confirm();
      await said('DPDP is offered again.');
      assert.deepEqual([await has('[data-not-offered]'), (await packNow()).offered], [false, true]);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-CFG-19, RULE-CFG-48: a certified PDF is added once for a revision, comes back unchanged, and a file that is too large is never sent',
    async (t) => {
      const place = await onPack(t);
      const { until, text, inDialog, confirm, said, noDialog, has, read, press, sentTo, savePack, usePack } = place;
      const { goOn, isFocused, problems } = place;
      const wrong = async (name, given) => {
        await chooseFile(place, name, given);
        await until("document.querySelector('[data-file-notice] .note') !== null");
        return text('[data-file-notice]');
      };
      assert.equal(
        await wrong('large.pdf', { size: 14_200_000 }),
        'The file was not added. It has 14.2 MB. At most 10 MB are possible.',
      );
      assert.match(await wrong('program.exe'), /^The file was not added\. Choose a PDF\./);
      assert.deepEqual(await sentTo('/pdf', 'POST'), []);
      await chooseFile(place, 'fake.pdf', { text: 'This is only a text' });
      await inDialog('Add this file to DPDP r0.1?');
      await confirm();
      await until("document.querySelector('dialog .note') !== null"); // what SIA says about its content
      await place.key('Escape');
      await noDialog();
      await chooseFile(place, 'dpdp-checklist.pdf');
      await inDialog('It stays with r0.1 and cannot be exchanged.');
      await confirm();
      await said('The file was added.');
      await noDialog();
      await isFocused('[data-load]');
      assert.match(
        await text('[data-card=file]'),
        /dpdp-checklist\.pdf ?17 bytes, belongs to r0\.1\. Added by Meera Shah, today/,
      );
      assert.equal(await has('#pdf'), false);
      // The browser gets a file to save, with its name and every byte, and opens nothing.
      await read(
        '{ const make = URL.createObjectURL; URL.createObjectURL = (blob) => { window.saved = blob; return make(blob); }; HTMLAnchorElement.prototype.click = function () { window.savedAs = this.download; }; }',
      );
      await press('[data-load]');
      await said('The file is saved in your downloads.');
      assert.deepEqual(await read('window.saved.text().then((text) => [window.savedAs, text])'), [
        'dpdp-checklist.pdf',
        PDF,
      ]);
      await savePack((content) => {
        content.scope = 'The next text';
      });
      await usePack();
      await goOn(PACKS, PACKS_TITLE);
      assert.match((await place.texts('[data-pack=dpdp]'))[0], /Yes, of r0\.1/);
      await goOn(`${PACKS}/dpdp`, DPDP);
      assert.match(await text('[data-card=file]'), /belongs to r0\.1\. The pack is r0\.2 now/);
      assert.equal(await has('#pdf'), true);
      assert.deepEqual(
        problems.filter((one) => !one.includes('status of 422')),
        [],
      );
    },
  ],
  [
    'BR-CFG-04, BR-CFG-18: an earlier revision can be read, without any button that changes something',
    async (t) => {
      const place = await onPack(t, {
        async before({ savePack, usePack }) {
          await savePack((content) => {
            content.scope = 'The second text';
          });
          await usePack();
        },
      });
      const { text, press, until, has, choose, read, problems } = place;
      assert.match(await text('dl'), /The second text/);
      await read("document.querySelector('[data-card=revisions] details').open = true");
      assert.match(await text('[data-card=revisions] li'), /^r0\.1, came with the library, /);
      await press('[data-revision="r0.1"]');
      await until("document.querySelector('[data-earlier]') !== null");
      assert.match(await text('[data-earlier]'), /^This is r0\.1\./);
      assert.doesNotMatch(await text('dl'), /The second text/);
      assert.deepEqual(
        [await has('[data-confirm]'), await has('#pdf'), await has('[href$="/edit"]')],
        [...[false, false, false]],
      );
      await choose('Show the one in use');
      await until("document.querySelector('[data-earlier]') === null");
      assert.match(await text('dl'), /The second text/);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-03: a pack for any project names no kinds of data, and its ticks are not shown',
    async (t) => {
      const place = await onEdit(t);
      const { read, packNow, mistakes, problems } = place;
      const { saveDraft } = editing(place);
      const isHidden = () => read("document.querySelector('[data-conditions]').hidden");
      assert.equal(await isHidden(), false);
      await read("document.querySelector('[name=for_any_project]').click()");
      assert.equal(await isHidden(), true);
      await saveDraft();
      const { content } = (await packNow()).draft;
      assert.deepEqual([content.for_any_project, content.data_types, content.regions], [true, [], []]);
      assert.deepEqual([await mistakes(), await isHidden(), problems], [[], true, []]);
    },
  ],
  [
    'RULE-CFG-01: the id of a rule in use cannot be changed, and a new rule cannot take it',
    async (t) => {
      const place = await onEdit(t);
      const { press, inDialog, read, key, noDialog, fill, confirm, until, wrongInDialog, lines, problems } = place;
      const isFixed = () => read("document.querySelector('[name=rule-id]').readOnly");
      await press('[data-rule="0"]');
      await inDialog('Change DPDP-01');
      assert.equal(await isFixed(), true);
      await key('Escape');
      await noDialog();
      await press('[data-add-rule]');
      await inDialog('Add a rule');
      assert.equal(await isFixed(), false);
      await fill({ 'rule-id': 'DPDP-01' });
      await confirm();
      await until("document.querySelector('dialog [aria-invalid=true]') !== null");
      assert.deepEqual(await wrongInDialog(), [['rule-id', 'There is a rule with this id already.']]);
      await key('Escape');
      await noDialog();
      const before = (await lines('rules')).length;
      await press('[data-remove-rule="1"]');
      assert.equal((await lines('rules')).length, before - 1);
      await until("document.activeElement.hasAttribute('data-add-rule')");
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-CFG-18, S11-4: a project admin reads packs without changing them, and a list that could not be loaded is asked for again',
    async (t) => {
      const place = await site(t, {
        id: rajesh,
        part: `${PACKS}/iso-27001`,
        title: 'ISO/IEC 27001 (information security)',
      });
      assert.ok((await place.menu()).includes('Templates'));
      assert.equal(await place.has('[data-confirm]'), false);
      await place.rule('fail', 'GET', '/packs');
      await place.goTo(PACKS);
      await place.until("document.querySelector('[data-again]') !== null");
      await place.choose('Try again');
      await place.until("document.querySelector('[data-pack]') !== null");
      assert.deepEqual(place.problems, []);
    },
  ],
  [
    'S09-6: contrast, width and names of the fields, wide and on a phone, in light and dark',
    async (t) => {
      const place = await site(t, {
        async before({ savePack }) {
          await savePack((content) => {
            content.rules[0].stages = [];
          });
        },
      });
      const { lookAt, goOn, press, inDialog, key, noDialog, problems } = place;
      await lookAt('list');
      await goOn(`${PACKS}/dpdp`, DPDP);
      await lookAt('pack');
      await press('[data-offer]');
      await inDialog('No longer offer');
      await lookAt('reason');
      await key('Escape');
      await noDialog();
      await goOn(`${PACKS}/dpdp/edit`, CHANGE);
      await lookAt('edit');
      await press('[data-rule="0"]');
      await inDialog('Change DPDP-01');
      await lookAt('rule');
      await key('Escape');
      await noDialog();
      assert.deepEqual(problems, []);
    },
  ],
];

export const runTests = (name) =>
  browserTests(name, tests, (tools) => {
    ({ browser, pages } = tools);
  });
