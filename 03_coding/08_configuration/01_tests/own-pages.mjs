// The pages of packs and templates that belong to one project (BR-CFG-23), in a real browser with the real modules of SIA. One
// file for each browser uses it. Stored answers take the place of a model (S09-7).
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answerWith, TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { ANSWERED } from '../../05_vision/01_tests/site.mjs';
import { said } from './models-site.mjs';
import { PACKS, PACKS_TITLE, siteOf, TEMPLATES, VISION_TEMPLATE, VISION_TITLE } from './packs-site.mjs';

const { rajesh, paul, meera } = PEOPLE;
const PROJECT = '#/projects/SDC';
const OWN_PACKS = `${PROJECT}/packs`;
const OWN_TEMPLATES = `${PROJECT}/templates`;
const OWN_VISION = `${OWN_TEMPLATES}/vision`;
const SDC = 'Software Development Center';
let browser;
let pages;
/** Rajesh, project admin of SDC and no platform admin, unless somebody else is named. */
const site = (t, given) => siteOf(t, { browser, pages, id: rajesh, part: OWN_PACKS, title: PACKS_TITLE, ...given });
const onVision = (t, given) => site(t, { part: OWN_VISION, title: VISION_TITLE, ...given });
const chunkOf = (content, code = 'B') => content.chunks.find((one) => one.code === code);
const brief = (words) => (content) => {
  chunkOf(content).instructions = words;
};
/** Opens one text of the template, types, and saves. */
const change = async (place, words) => {
  await place.forget();
  await place.press('[data-part="chunk B"]');
  await place.inDialog('Chunk B');
  await place.type('instructions', words);
  await place.confirm();
  await place.said('Draft saved. Nobody uses it yet.');
  await place.noDialog();
};
const use = async (place, title) => {
  await place.press('[data-use]');
  await place.inDialog(title);
  await place.type('reason', 'Agreed with the customer');
  await place.takeOver();
};

const tests = [
  [
    'BR-CFG-23, CFG-05, RULE-CFG-51: from Project setup, with the keyboard: a project admin adds a pack for the project, puts it into use, and chooses it',
    async (t) => {
      const place = await site(t, { part: '#/setup/SDC', title: SDC });
      const { press, until, titled, ready, text, texts, inDialog, fill, confirm, has, tick, takeOver, goOn } = place;
      const { mistakes, said: heard, forget, read, call, problems, lines } = place;
      await until("document.querySelector('#own-packs') !== null");
      assert.ok((await texts('[data-packs] h3')).includes('Only this project'));
      await press('#own-packs');
      await titled(PACKS_TITLE);
      await ready();
      assert.equal(await text('.side [aria-current] .t'), PACKS_TITLE);
      assert.match(await text('.state'), /^This project has no pack of its own/);
      await press('[data-add]');
      await inDialog('Add a pack for this project');
      await fill({ id: 'dpdp', short_name: 'House rules' });
      await confirm();
      await until("document.querySelector('#id-hint').className === 'fail'");
      assert.equal(await text('#id-hint'), 'This id is not free. Take another one.');
      await fill({ id: 'house-rules' });
      await confirm();
      await titled('Change House rules');
      await ready();
      // It is never suggested, so nobody is asked for whom.
      assert.deepEqual([await has('[name=for_any_project]'), await has('[name=domains]')], [false, false]);
      assert.ok((await mistakes()).includes('Reason: Enter why the project has this pack.'));
      await fill({ name: 'Hosting rules', standard: 'Internal, 2026', scope: 'This project', suggestion: 'Agreed' });
      await press('[data-add-rule]');
      await inDialog('Add a rule');
      await fill({ 'rule-id': 'HOST-01', 'rule-title': 'Place', 'rule-text': 'The country is named.' });
      await tick('rule-stages', '0');
      await tick('rule-artifacts', 'vision');
      await takeOver();
      await forget();
      await press('[data-save]');
      await heard('Draft saved. Nobody uses it yet.');
      assert.deepEqual(await mistakes(), []);
      await use(place, 'This project can choose it then, in Project setup.');
      await heard('House rules r0.1 is in use.');
      await titled('Hosting rules');
      await ready();
      assert.equal(await read('location.hash'), `${OWN_PACKS}/house-rules`);
      assert.match(await text('.head'), /Only this project/);
      assert.match(await text('dl'), /Suggested for ?Never\. It is chosen in Project setup.*Chosen ?Not yet/);
      assert.equal((await lines('rules')).length, 1);

      await goOn('#/setup/SDC', SDC);
      await until("document.querySelector('#packs-house-rules') !== null");
      assert.equal(await read("document.querySelector('#packs-house-rules').checked"), false);
      await read("document.querySelector('#packs-house-rules').click()");
      await press('[data-save=update]');
      await until("document.querySelector('.head')?.textContent.includes('r0.2')");
      const { profile } = (await call('GET', '/projects/SDC')).data;
      assert.ok(profile.packs.includes('house-rules'));
      assert.match(await read("document.querySelector('#view').innerText"), /House rules r0\.1/);
      await goOn(OWN_PACKS, PACKS_TITLE);
      assert.match(
        (await texts('[data-pack=house-rules]'))[0],
        /^House rules ?Hosting rules ?Starter ?1 ?None ?r0\.1 ?Yes$/,
      );
      assert.deepEqual(place.others(422), []);
      assert.equal(problems.length, 1);
    },
  ],
  [
    'BR-CFG-23, RULE-CFG-46, RULE-CFG-48, RULE-CFG-16: an own pack is confirmed, gets its file, is no longer offered and offered again',
    async (t) => {
      const place = await site(t, {
        part: `${OWN_PACKS}/house-rules`,
        title: 'Hosting rules',
        before: ({ ownPack }) => ownPack('house-rules'),
      });
      const { press, inDialog, fill, takeOver, text, until, said: heard, read, type, has, problems, choose } = place;
      await press('[data-confirm]');
      await inDialog('Confirm House rules r0.1');
      await fill({ by: 'Security officer' });
      await takeOver();
      await heard('House rules is confirmed, r0.2.');
      assert.match(await text('dl'), /Confirmed by ?Security officer/);
      await read(
        "{ const all = new DataTransfer(); all.items.add(new File(['%PDF-1.7 invented'], 'rules.pdf', { type: 'application/pdf' })); const one = document.querySelector('#pdf'); one.files = all.files; one.dispatchEvent(new Event('change', { bubbles: true })); }",
      );
      await inDialog('Everybody with a role in this project can save it');
      await takeOver();
      await heard('The file was added.');
      assert.match(await text('[data-card=file]'), /rules\.pdf/);
      await press('[data-load]');
      await heard('The file is saved in your downloads.');
      for (const [title, name, words] of [
        ['No longer offer House rules?', 'No longer offer', 'no longer offered'],
        ['Offer House rules again?', 'Offer again', 'offered again'],
      ]) {
        await press('[data-offer]');
        await inDialog(title);
        await type('reason', 'Decided');
        await takeOver();
        await heard(`House rules is ${words}.`);
        assert.equal(await has('[data-not-offered]'), name === 'No longer offer');
      }
      // An earlier revision is read, and the one in use comes back.
      await read("document.querySelector('[data-card=revisions] details').open = true");
      await press('[data-revision="r0.1"]');
      await until("document.querySelector('[data-earlier]') !== null");
      await choose('Show the one in use');
      await until("document.querySelector('[data-earlier]') === null");
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-CFG-23, S11-4: who only reads sees the packs of the project without a button, and somebody without a role in it nothing',
    async (t) => {
      const given = { before: ({ ownPack }) => ownPack('house-rules') };
      const reader = await site(t, { ...given, id: paul });
      assert.equal(await reader.has('[data-add]'), false);
      await reader.goOn(`${OWN_PACKS}/house-rules`, 'Hosting rules');
      for (const one of ['[data-confirm]', '[data-offer]', '#pdf', '[href$="/edit"]'])
        assert.equal(await reader.has(one), false, one);
      await reader.goOn(`${OWN_PACKS}/house-rules/edit`, 'Change House rules');
      assert.match(await reader.text('.state'), /^You cannot change this pack now.*Only a project admin/);
      // The switch leads to those of all projects, where it is not, and back.
      await reader.goOn(OWN_PACKS, PACKS_TITLE);
      await reader.press('[data-scope=all]');
      await reader.until("document.querySelector('[data-pack=dpdp]') !== null");
      assert.equal(await reader.has('[data-pack=house-rules]'), false);
      await reader.press('[data-scope=one]');
      await reader.until("document.querySelector('[data-pack=house-rules]') !== null");
      await reader.goOn(OWN_TEMPLATES, 'Templates');
      assert.match(await reader.text('.state'), /^This area is for project admins/);
      await reader.goOn('#/projects/OCP/packs', 'Project not found');
      assert.deepEqual(
        reader.others(403).filter((one) => !one.includes('404')),
        [],
      );
    },
  ],
  [
    'BR-CFG-23, CFG-02, RULE-CFG-52: with the keyboard: an own template is begun, changed, put into use and ended, and the next prompt follows each time',
    async (t) => {
      const place = await site(t, {
        ...{ part: OWN_TEMPLATES, title: 'Templates' },
        before: ({ saveAs }) => saveAs(rajesh, ANSWERED),
      });
      const {
        texts,
        text,
        press,
        titled,
        ready,
        has,
        until,
        isOff,
        said: heard,
        inDialog,
        takeOver,
        promptNow,
      } = place;
      const { call, problems, isFocused, read } = place;
      assert.deepEqual((await texts('th')).at(-1), 'This project uses');
      assert.match((await texts('[data-template=vision]'))[0], /That of the platform$/);
      await read("document.querySelector('[data-template=vision] a').click()");
      await titled(VISION_TITLE);
      await ready();
      assert.match(await text('[data-whose]'), /^This project uses the template of the platform\./);
      assert.equal(await has('[data-use]'), false);
      assert.match(await text('[data-part="chunk B"]'), /^Read/);
      await press('[data-own]');
      await heard('The project has its own template now, as a draft.');
      await until("document.querySelector('[data-use]') !== null");
      assert.match(
        await text('[data-whose]'),
        /It began with r0\.1 of the platform\. The platform still has this one\.$/,
      );
      assert.deepEqual([await isOff('[data-use]'), await text('#why')], [true, 'Nothing has changed.']);
      assert.match(await text('.head'), /No revision in use.*Only this project/);
      await change(place, 'Only for this project.');
      assert.ok(!(await promptNow('B')).text.includes('Only for this project.'));
      await use(place, 'Put Vision r0.1 into use?');
      await heard('Vision r0.1 is in use.');
      assert.ok((await promptNow('B')).text.includes('Only for this project.'));
      assert.equal(
        chunkOf((await call('GET', '/templates/vision')).data.content).instructions.includes('Only for'),
        false,
      );
      // Another draft, and then the end of the own one, which discards it.
      await change(place, 'Waits.');
      await press('[data-end]');
      await inDialog('The change that waits is discarded.');
      await takeOver();
      await heard('This project uses the template of the platform again.');
      await isFocused('[data-own]');
      assert.ok(!(await promptNow('B')).text.includes('Only for this project.'));
      // Begun once more, and discarded before its first use.
      await press('[data-own]');
      await until("document.querySelector('[data-discard]') !== null");
      await press('[data-discard]');
      await inDialog('The project goes on with the template of the platform.');
      await takeOver();
      await until("document.querySelector('[data-own]') !== null");
      await press('[data-own]');
      await until("document.querySelector('[data-use]') !== null");
      // The revision from before is not in use, and the page says so.
      await read("document.querySelector('[data-card=revisions] details').open = true");
      await press('[data-revision="r0.1"]');
      await until("document.querySelector('[data-earlier]') !== null");
      await press('[data-current]');
      await until("document.querySelector('[data-earlier]') === null && document.querySelector('[data-use]') !== null");
      await change(place, 'Once more.');
      await use(place, 'Put Vision r0.2 into use?'); // the history goes on
      await heard('Vision r0.2 is in use.');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-53: the page says that the platform has a later template, and mixes nothing',
    async (t) => {
      const place = await onVision(t, {
        async before({ ownTemplate, saveTemplate, useTemplate }) {
          await ownTemplate(brief('Of the project.'));
          await saveTemplate(brief('Of the platform.'));
          await useTemplate();
        },
      });
      const { text, has, goOn, problems, read, until, titled } = place;
      assert.match(
        await text('[data-whose]'),
        /It began with r0\.1 of the platform\. The platform has r0\.2 now\. Nothing of it comes here by itself\./,
      );
      assert.match(await text('[data-card=chunks]'), /Of the project\./);
      assert.equal(await has('[data-newer]'), false);
      // The page of the platform leads to the one of the project.
      await goOn(VISION_TEMPLATE, VISION_TITLE);
      assert.match(await text('[data-whose]'), /^This is the template of the platform\./);
      await read("document.querySelector('[data-whose] a').click()");
      await until("document.querySelector('[data-end]') !== null");
      await titled(VISION_TITLE);
      assert.equal(await read('location.hash'), OWN_VISION);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-50, RULE-CFG-54: the draft of an own template is tried with the answers of this project of a customer, by a call of SIA',
    async (t) => {
      const place = await onVision(t, {
        async before({ saveAs, call, savedDraft }) {
          await saveAs(rajesh, ANSWERED);
          await call('POST', '/projects/SDC/templates/vision/own');
          await savedDraft('/projects/SDC/templates/vision', brief('Tried here.'));
        },
      });
      const { has, until, select, choose, read, text, texts, byModel, press, sender, problems, chunkNow } = place;
      assert.equal(await has('#trial-project'), false); // only this project
      await until("document.querySelector('#trial-run option[value=RUN-002]') !== null");
      await select('trial-run', 'RUN-002');
      await select('trial-prompt', 'B');
      await choose('Make the prompt');
      await until("document.querySelector('[data-trial] h3') === document.activeElement");
      assert.ok((await read("document.querySelector('#trial-text').value")).includes('Tried here.'));
      sender.plan(said(answerWith(TEXTS.B)));
      await byModel();
      await press('[data-send]');
      await until("document.activeElement.id === 'trial-check'");
      assert.ok((await texts('[data-checked] li')).some((one) => one.includes('Passed')));
      assert.equal(await text('#why'), 'The draft was tried. Nobody uses it yet.');
      assert.ok(sender.sent.at(-1).prompt.includes('Tried here.'));
      assert.equal((await chunkNow('B')).data.text, null);
      await use(place, 'Put Vision r0.1 into use?');
      assert.equal(await has('[data-not-tried]'), false);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-44, AD-9: two admins change the same own pack and template, and nothing of either is lost',
    async (t) => {
      const place = await site(t, {
        part: `${OWN_PACKS}/house-rules/edit`,
        title: 'Change House rules',
        async before({ ownPack, ownTemplate }) {
          await ownPack('house-rules');
          await ownTemplate(brief('Of the project.'));
        },
      });
      const { fill, savedDraft, press, until, inDialog, takeOver, read, reload, goOn, type, confirm, noDialog } = place;
      const { text, texts, call, problems, said: heard, forget } = place;
      await fill({ scope: 'Typed by Rajesh' });
      await reload('Change House rules');
      assert.match(await text('[data-back]'), /is back\./);
      await savedDraft('/projects/SDC/packs/house-rules', (content) => {
        content.name = 'By Tom';
      });
      await press('[data-save]');
      await until("document.querySelector('[data-conflict]') !== null");
      await press('[data-differs]');
      await inDialog('What differs');
      await takeOver();
      await forget();
      await press('[data-save]');
      await heard('Draft saved.');
      const { content } = (await call('GET', '/projects/SDC/packs/house-rules')).data.draft;
      assert.deepEqual([content.name, content.scope], ['By Tom', 'Typed by Rajesh']);

      await goOn(OWN_VISION, VISION_TITLE);
      await press('[data-part="chunk B"]');
      await inDialog('Chunk B');
      await type('instructions', 'Mine');
      await savedDraft('/projects/SDC/templates/vision', (one) => {
        chunkOf(one, 'A').instructions = 'By Tom';
      });
      await confirm();
      await until("document.querySelector('dialog .note') !== null");
      assert.equal(await read("document.querySelector('dialog [name=instructions]').value"), 'Mine');
      await confirm();
      await noDialog();
      assert.match((await texts('[data-card=chunks]'))[0], /By Tom.*Mine/);
      assert.equal(problems.filter((one) => !one.includes('409')).length, 0);
    },
  ],
  [
    'RULE-CFG-44, RULE-CFG-45: rules of an own pack are changed and removed, typed text is taken back, and the draft is discarded',
    async (t) => {
      const place = await site(t, {
        part: `${OWN_PACKS}/house-rules/edit`,
        title: 'Change House rules',
        before: ({ ownPack }) => ownPack('house-rules'),
      });
      const { press, inDialog, type, takeOver, lines, reload, has, forget, said: heard, call, titled, ready } = place;
      const { problems, mistakes, until } = place;
      await press('[data-rule="0"]');
      await inDialog('Change HOST-01');
      await type('rule-title', 'Country of the data');
      await takeOver();
      assert.match((await lines('rules'))[0], /Country of the data/);
      await reload('Change House rules');
      await press('[data-undo]');
      assert.equal(await has('[data-back]'), false);
      assert.doesNotMatch((await lines('rules'))[0], /Country of the data/);
      await press('[data-remove-rule="0"]');
      assert.deepEqual(await lines('rules'), []);
      await forget();
      await press('[data-save]');
      await heard('Draft saved.');
      await until("document.querySelector('[data-card=mistakes]') !== null");
      assert.deepEqual(await mistakes(), ['Rules: A pack needs at least one rule.']);
      await press('[data-discard]');
      await inDialog('House rules r0.1 stays as it is.');
      await takeOver();
      await titled('Hosting rules');
      await ready();
      assert.equal((await call('GET', '/projects/SDC/packs/house-rules')).data.draft, null);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-CFG-23, RULE-PRJ-20: in an archived project what belongs to it is only read',
    async (t) => {
      const place = await site(t, {
        part: `${OWN_PACKS}/house-rules`,
        title: 'Hosting rules',
        async before({ ownPack, ownTemplate, step }) {
          await ownPack('house-rules');
          await ownTemplate(brief('Of the project.'));
          step('archive');
        },
      });
      const { has, goOn, text, problems } = place;
      for (const one of ['[data-confirm]', '[data-offer]', '#pdf', '[href$="/edit"]'])
        assert.equal(await has(one), false, one);
      await goOn(`${OWN_PACKS}/house-rules/edit`, 'Change House rules');
      assert.match(await text('.state'), /The project is archived\. Restore it first\./);
      await goOn(OWN_VISION, VISION_TITLE);
      for (const one of ['[data-end]', '[data-use]', '[data-card=trial]']) assert.equal(await has(one), false, one);
      assert.match(await text('[data-part="chunk B"]'), /^Read/);
      await goOn(OWN_PACKS, PACKS_TITLE);
      assert.equal(await has('[data-add]'), false);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-51, S05-6: a platform admin changes what belongs to a project too, and a text with a script is only shown',
    async (t) => {
      const SCRIPT = '<img src=x onerror=alert(1)>';
      const place = await site(t, {
        id: meera,
        part: `${OWN_PACKS}/house-rules`,
        title: SCRIPT,
        before: ({ ownPack }) => ownPack('house-rules', { name: SCRIPT }),
      });
      assert.equal(await place.has('[data-confirm]'), true);
      await place.goOn(PACKS, PACKS_TITLE);
      assert.equal(await place.has('[data-pack=house-rules]'), false);
      await place.goOn(TEMPLATES, 'Templates');
      await place.press('[data-scope=one]');
      await place.until(
        "location.hash.startsWith('#/projects/') && document.querySelector('[data-template]') !== null",
      );
      assert.deepEqual(place.problems, []);
    },
  ],
  [
    'S09-6: contrast, width and names of the fields, wide and on a phone, in light and dark',
    async (t) => {
      const place = await site(t, {
        async before({ ownPack, ownTemplate, savedDraft }) {
          await ownPack('house-rules');
          await ownTemplate(brief('Of the project.'));
          await savedDraft('/projects/SDC/templates/vision', brief('Waits.'));
        },
      });
      const { lookAt, goOn, press, inDialog, key, noDialog, problems, until } = place;
      await lookAt('list');
      await press('[data-add]');
      await inDialog('Add a pack for this project');
      await lookAt('add');
      await key('Escape');
      await noDialog();
      await goOn(`${OWN_PACKS}/house-rules`, 'Hosting rules');
      await lookAt('pack');
      await goOn(`${OWN_PACKS}/house-rules/edit`, 'Change House rules');
      await lookAt('edit');
      await goOn(OWN_TEMPLATES, 'Templates');
      await lookAt('templates');
      await goOn(OWN_VISION, VISION_TITLE);
      await lookAt('template');
      await press('[data-end]');
      await inDialog('Use the template of the platform again?');
      await lookAt('end');
      await key('Escape');
      await noDialog();
      await goOn('#/projects/OCP/packs', PACKS_TITLE);
      await lookAt('none');
      await goOn('#/setup/SDC', SDC);
      await until("document.querySelector('#packs-house-rules') !== null");
      await lookAt('setup');
      assert.deepEqual(problems, []);
    },
  ],
];

export const runTests = (name) =>
  browserTests(name, tests, (tools) => {
    ({ browser, pages } = tools);
  });
