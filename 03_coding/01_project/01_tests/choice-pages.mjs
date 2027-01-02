// Domains, regions, data types and packs on the project page, in a real browser and with the real library.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from './place.mjs';
import { toolsOf } from './project-pages.mjs';

const { meera, rajesh } = PEOPLE;
const SHOP = {
  title: 'Own',
  description: 'A web shop.',
  customer: 'AISMITH',
  primary_domain: 'retail',
  sub_domains: ['online-store'],
  regions: ['in'],
  data_types: ['personal'],
  packs: ['dpdp', 'wcag'],
};
const text = (value) => JSON.stringify(value);

export const choicePageTests = (siteOf) => {
  const place = async (t, more) => {
    const site = await siteOf(t, more);
    const tools = toolsOf(site);
    const { read, until, texts, projects, person } = site;
    const pick = (name, value) =>
      read(
        `{ const one = document.querySelector('#${name}'); one.focus(); one.value = '${value}'; one.dispatchEvent(new Event('input', { bubbles: true })); }`,
      );
    const tick = (name, id) => tools.click(`#${name}-${id}`);
    const ticked = (name) =>
      read(`[...document.querySelectorAll('input[name=${name}]:checked')].map(({ value }) => value).sort().join()`);
    /** Waits until exactly these packs are ticked. */
    const packs = (...wanted) =>
      until(
        `[...document.querySelectorAll('input[name=packs]:checked')].map(({ value }) => value).sort().join() === '${wanted.sort().join()}'`,
      );
    /** The suggestions are there, and not only the packs that are saved. */
    const ready = () => until("document.querySelector('[data-packs] h3') !== null");
    const tagsOf = (id) =>
      read(
        `[...document.querySelector('#packs-${id}').closest('label').querySelectorAll('.tag')].map((one) => one.textContent).join()`,
      );
    const groups = () => texts('[data-packs] h3');
    const profileOf = (code = 'OWN') => projects.getProject(person(meera), code).data.profile;
    const withdraw = (kind, code) =>
      site.change((transaction) =>
        transaction.run('UPDATE library_item SET is_offered = 0 WHERE kind = ? AND code = ?', [kind, code]),
      );
    return { ...site, ...tools, pick, tick, ticked, packs, ready, tagsOf, groups, profileOf, withdraw };
  };
  const onNew = async (t) => {
    const site = await place(t, { isEmpty: true });
    await site.signedIn(meera, 'New project', '#/setup/new');
    await site.ready();
    return site;
  };
  const onOwn = async (t, { before = () => {}, given = SHOP, id = meera } = {}) => {
    const site = await place(t);
    if (id !== meera) site.giveRole(id, 'project_admin', site.projectId('OWN'));
    site.save(given, { code: 'OWN' });
    before(site);
    await site.signedIn(id, given.title, '#/setup/OWN');
    await site.ready();
    return site;
  };

  return [
    [
      'BR-PRJ-05, BR-PRJ-06, RULE-PRJ-08: a new project takes the suggested domain, gets its packs with reasons, and is saved',
      async (t) => {
        const site = await onNew(t);
        const { type, until, text: textIn, texts, click, tick, packs, typedIn, tagsOf, groups, titled, ready } = site;
        assert.equal(await textIn('[data-domains]'), 'Enter a title and a description to get a suggestion.');
        assert.deepEqual(await groups(), ['Suggested for this project', 'For any project']);
        await type('title', 'Shop Orders');
        await type('description', 'Customers of the shop put things into a cart.');
        // The title alone already gives a suggestion, a moment before.
        await until("document.querySelector('[data-domains]').textContent.includes('cart')");
        assert.equal(
          await textIn('[data-domains]'),
          'Suggested: Retail and e-commerce (primary). The text mentions "shop", "cart".Use suggestion',
        );
        assert.equal(await typedIn('primary_domain'), ''); // RULE-PRJ-05: nothing changes before a person accepts it
        await click('[data-use]');
        assert.equal(await typedIn('primary_domain'), 'retail');
        assert.equal(await site.read('document.activeElement.id'), 'primary_domain');
        await packs('wcag');
        await until("document.querySelector('[data-domains]').textContent.includes('In use')");
        await tick('data_types', 'personal');
        await packs('wcag', 'dpdp', 'gdpr');
        assert.equal(await tagsOf('dpdp'), 'Starter,check the region');
        await tick('regions', 'in');
        await packs('wcag', 'dpdp');
        assert.equal(await tagsOf('dpdp'), 'Starter');
        assert.match(await textIn('[data-packs]'), /Personal data of people in India\./);
        assert.match(
          await textIn('[data-packs] .note.warn'),
          /^Not covered by a pack\. .*e-commerce rules\. Ask the compliance owner\.$/,
        );
        assert.match(await textIn('fieldset:has([data-packs])'), /The packs are checklists, not legal advice\./);
        assert.equal(await textIn('[data-packs-said]'), 'Suggested packs: DPDP Act (India), WCAG 2.2 (accessibility).');
        await tick('sub_domains', 'online-store');
        await tick('packs', 'iso-27001');
        await tick('packs', 'wcag');
        await tick('regions', 'eu'); // the next suggestion does not tick it again (RULE-PRJ-07)
        await packs('dpdp', 'gdpr', 'iso-27001');
        await until("document.querySelector('#code').value !== ''");
        await click('.save button');
        await titled('Shop Orders');
        await ready();
        const saved = site.profileOf('SOR');
        assert.deepEqual(
          [saved.primary_domain, saved.sub_domains, saved.regions, saved.data_types, saved.packs, saved.packs_removed],
          ['retail', ['online-store'], ['eu', 'in'], ['personal'], ['dpdp', 'gdpr', 'iso-27001'], ['wcag']],
        );
        await packs('dpdp', 'gdpr', 'iso-27001');
        assert.deepEqual(await texts('main .list li'), ['The customer', 'A passed folder check']);
        assert.equal(
          await textIn('[data-in-force]'),
          `Project profiler0.1, saved ${(await textIn('.head p')).split('saved ')[1]} Compliance packsDPDP r0.1, GDPR r0.1, ISO 27001 r0.1 Compliance ownerNot named`,
        );
        assert.deepEqual(await site.stored(), []);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'PRJ-03, PRJ-04: sub-domains follow the domains, the second domain differs, and "Other" asks for a description',
      async (t) => {
        const site = await onOwn(t, {
          given: { ...SHOP, secondary_domain: 'travel', sub_domains: ['retail-loyalty'] },
        });
        const { pick, texts, typedIn, ticked, tick, read, click, said, profileOf } = site;
        const legends = () => texts('[data-sub-domains] legend');
        assert.deepEqual(await legends(), [
          'Sub-domains of Retail and e-commerce',
          'Sub-domains of Travel and hospitality',
        ]);
        await tick('sub_domains', 'travel-loyalty'); // the same name in another domain
        assert.equal(await ticked('sub_domains'), 'retail-loyalty,travel-loyalty');
        await pick('primary_domain', 'travel');
        assert.equal(await typedIn('secondary_domain'), '');
        assert.deepEqual(await legends(), ['Sub-domains of Travel and hospitality']);
        assert.equal(await ticked('sub_domains'), 'travel-loyalty');
        const isShown = () => read("document.querySelector('#other_domain').checkVisibility()");
        assert.equal(await isShown(), false);
        await pick('secondary_domain', 'other');
        assert.equal(await isShown(), true);
        await site.type('other_domain', 'Space travel');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual([profileOf().other_domain, profileOf().sub_domains], ['Space travel', ['travel-loyalty']]);
        await pick('secondary_domain', '');
        await click('[data-save=revision]'); // what nobody sees is not saved
        await said('Saved as r0.2.');
        assert.deepEqual([profileOf().other_domain, profileOf().secondary_domain], ['', null]);
      },
    ],
    [
      '"None of these" clears the other data types, and they clear it, with the keyboard',
      async (t) => {
        const { tick, ticked, read, press, packs } = await onOwn(t);
        await tick('data_types', 'none');
        assert.equal(await ticked('data_types'), 'none');
        await read("document.querySelector('#data_types-health').focus()");
        await press(' ');
        await tick('data_types', 'cards');
        assert.equal(await ticked('data_types'), 'cards,health');
        await packs('dpdp', 'pci-dss', 'wcag');
        assert.equal(await read('document.activeElement.id'), 'data_types-health');
      },
    ],
    [
      'RULE-CFG-16: what is no longer offered stays for the project that has it, with its name, and for nobody else',
      async (t) => {
        const site = await onOwn(t, {
          given: { ...SHOP, packs: ['dpdp', 'iso-27001', 'wcag'] },
          before({ withdraw }) {
            withdraw('domain', 'retail');
            withdraw('region', 'in');
            withdraw('pack', 'iso-27001');
            withdraw('pack', 'togaf');
          },
        });
        const { read, tagsOf, groups, packs, tick, click, said, has, goTo, titled, formThere, texts, ready, until } =
          site;
        const chosen = () => read("document.querySelector('#primary_domain').selectedOptions[0].textContent");
        assert.equal(await chosen(), 'Retail and e-commerce (no longer offered)');
        assert.equal(
          await read("document.querySelector('#regions-in').closest('label').textContent"),
          'India No longer offered',
        );
        assert.equal(await tagsOf('iso-27001'), 'No longer offered,Starter');
        assert.deepEqual(await groups(), [
          'Suggested for this project',
          'Chosen earlier, no longer suggested',
          'Only this project', // none yet, and the link to them
          'For any project',
        ]);
        assert.equal(await has('#packs-togaf'), false);
        await tick('packs', 'iso-27001');
        await packs('dpdp', 'wcag');
        assert.equal(await has('#packs-iso-27001'), true); // not saved yet, so it can be taken back
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        await until(
          "document.querySelector('[data-packs] h3') !== null && !document.querySelector('#packs-iso-27001')",
        );
        assert.equal(await chosen(), 'Retail and e-commerce (no longer offered)');
        await goTo('#/setup/new');
        await titled('New project');
        await formThere();
        await ready();
        assert.ok(!(await texts('#primary_domain option')).some((name) => name.startsWith('Retail')));
        assert.equal(await has('#regions-in, #packs-iso-27001'), false);
      },
    ],
    [
      'a pack that only SIA ticked says "not saved yet", is no unsaved text, and is saved with "Save"',
      async (t) => {
        const site = await onOwn(t, { given: { ...SHOP, packs: ['dpdp'] } }); // as after an import with a new pack
        const { packs, tagsOf, stored, click, said, titled, goTo, noDialog, profileOf, until, tick } = site;
        await packs('dpdp', 'wcag');
        assert.deepEqual([await tagsOf('wcag'), await tagsOf('dpdp')], ['Starter,not saved yet', 'Starter']);
        assert.deepEqual(await stored(), []);
        await goTo('#/setup');
        await titled('Project setup');
        await noDialog();
        await goTo('#/setup/OWN');
        await titled('Own');
        await packs('dpdp', 'wcag');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual(profileOf().packs, ['dpdp', 'wcag']);
        await until(
          "document.querySelector('[data-packs] h3') && !document.body.textContent.includes('not saved yet')",
        );
        await tick('packs', 'wcag'); // but a tick of the person is
        assert.equal((await stored()).length, 1);
      },
    ],
    [
      'S11-6: choices come back after a reload, and "Discard" takes them back',
      async (t) => {
        const site = await onOwn(t);
        const { tick, pick, packs, open, read, until, ticked, typedIn, click, ready, stored } = site;
        await pick('primary_domain', 'banking');
        await tick('sub_domains', 'payments');
        await tick('regions', 'uk');
        await packs('aml-kyc', 'dpdp', 'gdpr', 'wcag');
        await tick('packs', 'gdpr');
        await packs('aml-kyc', 'dpdp', 'wcag');
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        await ready();
        assert.deepEqual(
          [await typedIn('primary_domain'), await ticked('sub_domains'), await ticked('regions')],
          ['banking', 'payments', 'in,uk'],
        );
        await packs('aml-kyc', 'dpdp', 'wcag');
        await click('[data-discard]');
        await ready();
        assert.deepEqual([await typedIn('primary_domain'), await ticked('regions')], ['retail', 'in']);
        await packs('dpdp', 'wcag');
        assert.deepEqual(await stored(), []);
        await tick('regions', 'uk'); // and the same back again: nothing is unsaved
        await tick('regions', 'uk');
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'AD-9: a conflict names the choices of both, and "Keep my text" keeps what others chose elsewhere',
      async (t) => {
        const site = await onOwn(t, { id: rajesh });
        const { tick, pick, click, until, cells, save, said, profileOf, ready, packs } = site;
        await tick('regions', 'uk');
        await pick('secondary_domain', 'it');
        await packs('dpdp', 'gdpr', 'wcag');
        save({ ...SHOP, regions: ['in', 'us'], data_types: ['none'] }, { code: 'OWN' });
        await click('[data-save=update]');
        await until("document.querySelector('[data-keep-mine]') !== null");
        assert.deepEqual(await cells(), [
          ...['Secondary domain', 'Empty', 'Information Technology'],
          ...['Regions', 'India, United States', 'India, United Kingdom'],
        ]);
        await click('[data-keep-mine]');
        await ready();
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        const { regions, data_types, secondary_domain } = profileOf();
        assert.deepEqual([regions, data_types, secondary_domain], [['in', 'uk'], ['none'], 'it']);
      },
    ],
    [
      'a mistake in a choice is said at its question, and goes away with the next change of it',
      async (t) => {
        const site = await onOwn(t);
        const { tick, click, withdraw, until, hint, read, said, change, text: textIn } = site;
        await tick('regions', 'uk');
        withdraw('region', 'uk'); // the page is from before an update
        await click('[data-save=update]');
        await until("document.querySelector('#regions-hint').className === 'fail'");
        assert.equal(await hint('regions'), 'No longer offered: United Kingdom.');
        assert.equal(await textIn('[data-notice]'), '');
        assert.equal(await read('document.activeElement.name'), 'regions');
        assert.equal(await read("document.querySelectorAll('[name=regions]:not([aria-invalid])').length"), 0);
        await tick('regions', 'uk');
        assert.equal(await hint('regions'), '');
        assert.equal(await read("document.querySelectorAll('[aria-invalid]').length"), 0);
        // While it is sent, no tick and no list can change.
        change((transaction) => transaction.run('UPDATE library_item SET is_offered = 1'));
        await tick('regions', 'uk');
        await read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.method === 'PUT') await new Promise((done) => { window.late = done; }); return answer; }; }",
        );
        await click('[data-save=update]');
        await until('window.late !== undefined');
        await tick('regions', 'eu');
        assert.deepEqual(
          [await site.ticked('regions'), await read("document.querySelector('#primary_domain').disabled")],
          ['in,uk', true],
        );
        await read('window.late()');
        await said('Saved in r0.1.');
      },
    ],
    [
      'S11-5: without suggestions the chosen packs are there, and "Try again" gets them',
      async (t) => {
        const site = await place(t);
        site.save({ ...SHOP, packs: ['dpdp', 'togaf'], packs_removed: ['wcag'] }, { code: 'OWN' });
        const { signedIn, goTo, titled, read, until, ticked, click, ready, packs, tick, said, profileOf } = site;
        await signedIn(meera);
        await read(
          "{ window.real = window.fetch; window.fetch = (url, more) => (url.includes('suggest') ? Promise.reject(new TypeError('gone')) : window.real(url, more)); }",
        );
        await goTo('#/setup/OWN');
        await titled('Own');
        await until("document.querySelector('[data-more]') !== null");
        assert.equal(await ticked('packs'), 'dpdp,togaf');
        await tick('packs', 'togaf');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual([profileOf().packs, profileOf().packs_removed], [['dpdp'], ['togaf', 'wcag']]);
        await until("document.querySelector('[data-more]') !== null");
        await read('window.fetch = window.real');
        await click('[data-more]');
        await ready();
        await packs('dpdp');
      },
    ],
    [
      'S03-4: a repeat after a lost answer is the same request, also when a suggestion comes in between',
      async (t) => {
        const site = await onOwn(t);
        const { tick, packs, loseAnswer, read, noticed, ticked, click, said, profileOf, open, until, ready } = site;
        const pause = () => read('new Promise((done) => setTimeout(done, 900))'); // longer than SIA waits to ask
        await tick('packs', 'iso-27001');
        await loseAnswer('PUT');
        await read(
          "document.querySelector('#regions-uk').click(); document.querySelector('[data-save=update]').click()",
        );
        await noticed('still on this page');
        await pause();
        assert.equal(await ticked('packs'), 'dpdp,iso-27001,wcag'); // GDPR fits now, but it was not sent
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual(profileOf().packs, ['dpdp', 'iso-27001', 'wcag']);
        await packs('dpdp', 'gdpr', 'iso-27001', 'wcag'); // it is saved, so SIA suggests again
        // The same with a reload, when the server never got it. A change lets SIA suggest again.
        await read(
          "{ const real = window.fetch; window.fetch = (url, more) => (more?.method === 'PUT' ? Promise.reject(new TypeError('gone')) : real(url, more)); }",
        );
        await read(
          "document.querySelector('#data_types-cards').click(); document.querySelector('[data-save=update]').click()",
        );
        await noticed('still on this page');
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        await ready();
        await pause();
        assert.equal(await ticked('packs'), 'dpdp,gdpr,iso-27001,wcag');
        await tick('regions', 'us');
        await until("document.querySelector('#packs-pci-dss').checked");
      },
    ],
    [
      'S11-7: the arrow keys reach every domain, and passing over one loses nothing',
      async (t) => {
        const site = await onOwn(t, { given: { ...SHOP, secondary_domain: 'banking' } });
        const { read, press, typedIn, ticked, pick, stored } = site;
        const ids = await read("[...document.querySelector('#primary_domain').options].map(({ value }) => value)");
        const walk = async (name, key) => {
          const passed = [];
          await read(`document.querySelector('#${name}').focus()`);
          for (const _ of ids) {
            await press(key);
            passed.push(await typedIn(name));
          }
          return passed;
        };
        const others = ids.filter((id) => id !== 'retail');
        assert.equal((await walk('secondary_domain', 'ArrowUp')).at(-1), '');
        assert.deepEqual([...new Set(await walk('secondary_domain', 'ArrowDown'))], others.slice(1));
        await pick('secondary_domain', 'banking');
        await walk('primary_domain', 'ArrowUp');
        assert.equal(await ticked('sub_domains'), '');
        const passed = await walk('primary_domain', 'ArrowDown');
        assert.ok(passed.includes('banking') && passed.includes('retail'));
        await pick('primary_domain', 'retail');
        assert.deepEqual([await typedIn('secondary_domain'), await ticked('sub_domains')], ['banking', 'online-store']);
        assert.deepEqual(await stored(), []); // everything is as it was
      },
    ],
    [
      'S11-5: when a later suggestion fails, the list stays and the page says so, and nothing loses the focus',
      async (t) => {
        const site = await onOwn(t);
        const { read, tick, until, has, press, ticked, packs, text: textIn, goTo, titled, stored } = site;
        const active = () => read('document.activeElement.id');
        const fail = () =>
          read(
            "{ window.real = window.fetch; window.fetch = (url, more) => (url.includes('suggest') ? (window.asked = (window.asked ?? 0) + 1, Promise.reject(new TypeError('gone'))) : window.real(url, more)); }",
          );
        await fail();
        await tick('data_types', 'cards');
        await until("document.querySelector('[role=status] [data-more]') !== null");
        assert.match(await textIn('[data-packs-failed]'), /could not be loaded/);
        assert.equal(await has('#packs-pci-dss'), false);
        assert.equal(await has('[data-packs] h3'), true);
        await read("window.fetch = window.real; document.querySelector('[data-more]').focus()");
        await press('Enter');
        await packs('dpdp', 'pci-dss', 'wcag');
        assert.equal(await has('[data-more]'), false);
        assert.equal(await read("document.activeElement.matches('[data-packs]')"), true);
        await tick('data_types', 'cards');
        await packs('dpdp', 'wcag');
        assert.deepEqual(await stored(), []);
        // And from the beginning: a pack whose tick was taken away is still there.
        await fail();
        await goTo('#/setup');
        await titled('Project setup');
        await goTo('#/setup/OWN');
        await until("document.querySelector('[data-more]') !== null");
        await read("window.asked = 0; document.querySelector('#packs-wcag').focus()");
        await press(' ');
        await until('window.asked === 1');
        await read('new Promise((done) => setTimeout(done, 100))');
        assert.deepEqual([await active(), await ticked('packs')], ['packs-wcag', 'dpdp']);
        await read("document.querySelector('[data-more]').focus()");
        await press('Enter');
        await until('window.asked === 2');
        await read('new Promise((done) => setTimeout(done, 100))');
        assert.equal(await active(), 'packs-again');
      },
    ],
    [
      'S11-6: a decision about a pack is still one of the person after a reload, and taken back it is no unsaved text',
      async (t) => {
        const site = await onOwn(t, { given: { ...SHOP, packs: ['dpdp'], packs_removed: ['togaf'] } });
        const { tick, tagsOf, packs, open, read, until, ready, stored } = site;
        await packs('dpdp', 'wcag'); // SIA ticked WCAG
        await tick('packs', 'iso-27001');
        await tick('packs', 'togaf');
        assert.equal((await stored()).length, 1);
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        await ready();
        await packs('dpdp', 'iso-27001', 'togaf', 'wcag');
        assert.deepEqual([await tagsOf('iso-27001'), await tagsOf('wcag')], ['Starter', 'Starter,not saved yet']);
        await tick('packs', 'iso-27001');
        await tick('packs', 'togaf');
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'a suggestion of one domain leaves the chosen second one, and "Keep my text" keeps a sub-domain with its domain',
      async (t) => {
        const site = await onOwn(t, { given: { ...SHOP, primary_domain: 'banking', sub_domains: [] }, id: rajesh });
        const { type, until, click, typedIn, pick, tick, save, cells, ready, ticked } = site;
        await pick('secondary_domain', 'it');
        await type('description', 'Customers of the shop put things into a cart.');
        await until("document.querySelector('[data-use]') !== null");
        await click('[data-use]');
        assert.deepEqual([await typedIn('primary_domain'), await typedIn('secondary_domain')], ['retail', 'it']);
        await until("document.querySelector('[data-domains]').textContent.includes('In use')");
        await pick('primary_domain', 'banking');
        await tick('sub_domains', 'payments');
        save({ ...SHOP, primary_domain: 'travel', sub_domains: [] }, { code: 'OWN' });
        await click('[data-save=update]');
        await until("document.querySelector('[data-keep-mine]') !== null");
        const shown = (await cells()).join('|');
        assert.match(shown, /Primary domain\|Travel and hospitality\|Banking/);
        await click('[data-keep-mine]');
        await ready();
        assert.deepEqual([await typedIn('primary_domain'), await ticked('sub_domains')], ['banking', 'payments']);
      },
    ],
    [
      'RULE-CFG-15: a pack that came with an update while the page was open is there with its name after the save',
      async (t) => {
        const site = await place(t);
        site.save(SHOP, { code: 'OWN' });
        const { signedIn, read, goTo, titled, ready, tick, packs, click, said, text: textIn } = site;
        await signedIn(meera);
        await read(
          "{ const real = window.fetch; window.lists = 0; window.fetch = async (url, more) => { const answer = await real(url, more); if (!url.includes('project-options')) return answer; window.lists += 1; if (window.lists > 1) return answer; const { data } = await answer.json(); data.packs = data.packs.filter(({ id }) => id !== 'gdpr'); return Response.json({ data }); }; }",
        );
        await goTo('#/setup/OWN');
        await titled('Own');
        await ready();
        await site.type('compliance_owner', 'Priya Das');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.equal(await read('window.lists'), 1); // nothing new, so nobody waits for the lists
        await ready();
        await tick('regions', 'uk');
        await packs('dpdp', 'gdpr', 'wcag');
        await click('[data-save=revision]');
        await said('Saved as r0.2.');
        assert.match(await textIn('[data-in-force]'), /DPDP r0\.1, GDPR r0\.1/);
      },
    ],
    [
      'a late suggestion for earlier choices changes nothing',
      async (t) => {
        const { tick, read, until, packs, ticked } = await onOwn(t);
        await read(
          `{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (more?.body?.includes(${text('"uk"')})) await new Promise((done) => { window.late = done; }); return answer; }; }`,
        );
        await tick('regions', 'uk');
        await until('window.late !== undefined');
        await tick('regions', 'uk');
        await tick('data_types', 'cards');
        await packs('dpdp', 'pci-dss', 'wcag');
        await read('window.late(); new Promise((done) => setTimeout(done, 100))');
        assert.equal(await ticked('packs'), 'dpdp,pci-dss,wcag');
      },
    ],
    [
      'RULE-PRJ-15: in review the choices can only be read, with the saved ticks, the reasons and what is not covered',
      async (t) => {
        const site = await onOwn(t, {
          given: { ...SHOP, packs: ['dpdp'], secondary_domain: 'hr' },
          before: ({ setProject }) => setProject("status = 'in_review'", 'OWN'),
        });
        const { ticked, read, has, typedIn, text: textIn, tagsOf, click } = site;
        assert.equal(await ticked('packs'), 'dpdp'); // WCAG fits too, and nobody has saved it
        assert.equal(await tagsOf('wcag'), 'Starter');
        assert.match(await textIn('[data-packs] .note.warn'), /labour, payroll tax/);
        assert.deepEqual(
          [await typedIn('primary_domain'), await typedIn('secondary_domain')],
          ['Retail and e-commerce', 'HR and payroll'],
        );
        assert.equal(await read("document.querySelectorAll('#view input[type=checkbox]:not(:disabled)').length"), 0);
        await click('#regions-uk');
        assert.equal(await ticked('regions'), 'in');
        assert.equal(await has('[data-domains], [data-use]'), false);
      },
    ],
    [
      'PRJ-06: the page names the workspace, and an emptied repository stays empty while something else changes',
      async (t) => {
        const site = await onNew(t);
        const { text: textIn, inside, type, until, tick, packs, typedIn } = site;
        assert.equal(await textIn('[data-workspace]'), inside().replaceAll('  ', ' '));
        await type('title', 'Shop Orders');
        await type('customer', 'AISMITH');
        await until("document.querySelector('#repository_folder').value !== ''");
        await type('repository_folder', '');
        await tick('data_types', 'cards');
        await packs('dpdp', 'gdpr', 'pci-dss');
        assert.equal(await typedIn('repository_folder'), '');
        await type('title', 'Shop');
        await until("document.querySelector('#repository_folder').value.endsWith('shop')");
      },
    ],
    [
      'a mistake in the code of a new project stays marked until it is corrected, also when a suggestion comes',
      async (t) => {
        const { click, until, read } = await onNew(t);
        await click('.save button');
        await until("document.querySelector('#code-hint').className === 'fail'");
        await read('new Promise((done) => setTimeout(done, 900))');
        assert.equal(await read("document.querySelector('#code-hint').className"), 'fail');
      },
    ],
    [
      'S09-6, S11-7: contrast, width and labels of the choices, wide and on a phone, light and dark',
      async (t) => {
        const site = await onOwn(t, {
          given: { ...SHOP, secondary_domain: 'healthcare', packs: ['dpdp', 'iso-27001'] },
          before({ withdraw, change }) {
            withdraw('pack', 'iso-27001');
            withdraw('region', 'in');
            const confirmed = `json_object('by', '${'W'.repeat(80)}', 'on', '2026-12-01')`;
            change((transaction) =>
              transaction.run(
                `UPDATE library_item_revision SET content = json_set(content, '$.confirmed', json(${confirmed}))
                 WHERE item_id = (SELECT id FROM library_item WHERE kind = 'pack' AND code = 'dpdp')`,
              ),
            );
          },
        });
        const { size, read, setProject, open, ready, withdraw, tick, click, until, text: textIn } = site;
        const look = async (what) => {
          for (const mode of ['light', 'dark'])
            for (const palette of ['blue', 'teal', 'plum', 'slate']) {
              await read(
                `Object.assign(document.documentElement.dataset, { theme: '${mode}', palette: '${palette}' })`,
              );
              const contrast = await read(CONTRAST);
              assert.ok(contrast >= 4.5, `${what} ${mode} ${palette}: ${contrast}`);
            }
          assert.equal(await read(FITS), true, what);
          const nameless =
            "[...document.querySelectorAll('input, select, textarea')].filter((one) => !one.labels.length).length";
          assert.equal(await read(nameless), 0, what);
        };
        assert.match(await textIn('[data-packs]'), /Confirmed by: W{80}, 1 Dec 2026\./);
        await tick('regions', 'uk');
        withdraw('region', 'uk');
        await click('[data-save=update]');
        await until("document.querySelector('#regions-hint').className === 'fail'");
        for (const width of [1280, 390, 320]) {
          await size(width);
          await look(`form ${width}`);
          if (width < 900)
            for (const one of ['#primary_domain', 'label:has(#packs-dpdp)', 'label:has(#regions-in)'])
              assert.ok(await read(`document.querySelector('${one}').getBoundingClientRect().height >= 44`), one);
        }
        setProject("status = 'in_review'", 'OWN');
        await tick('regions', 'uk'); // so that nothing is unsaved
        await open(await read('location.href'));
        await ready();
        for (const width of [320, 1280]) {
          await size(width);
          await look(`in review ${width}`);
        }
      },
    ],
  ];
};
