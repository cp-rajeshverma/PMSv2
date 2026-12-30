// The part "Folders" of the project page, in a real browser and with real folders in a temporary workspace.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { form, PEOPLE } from './place.mjs';
import { toolsOf } from './project-pages.mjs';

const { meera, rajesh, elena } = PEOPLE;
const [REPOSITORY, OUTPUT] = ['repository_folder', 'output_folder'];
const FOUND = [
  '✓PassedApplication repository: found. SIA may only read it.',
  '✓PassedSIA output folder: SIA can write here, and nowhere else.',
];
const text = (value) => JSON.stringify(value);

export const folderPageTests = (siteOf) => {
  /** Somebody with the tools of these pages. */
  const place = async (t, more) => {
    const site = await siteOf(t, more);
    const tools = toolsOf(site);
    const { read, until, texts, inside, person, projects, database } = site;
    const paths = async () => [await tools.typedIn(REPOSITORY), await tools.typedIn(OUTPUT)];
    const filled = (...names) =>
      until(
        `document.querySelector('[name=repository_folder]').value === ${text(names.length ? inside(...names) : '')} && document.querySelector('[name=output_folder]').value === ${text(names.length ? inside(...names, 'sia') : '')}`,
      );
    const lines = () => texts('[data-folders] li');
    const told = (part) => until(`document.querySelector('[data-folders]')?.textContent.includes(${text(part)})`);
    const checked = async () => {
      await tools.click('[data-check]');
      await until(
        "document.querySelector('[data-folders] li, [data-folders] .bad') !== null && !document.querySelector('[data-folders][aria-busy]')",
      );
      return lines();
    };
    const names = () => texts('dialog .folders button');
    const here = (...parts) =>
      until(`document.querySelector('dialog [data-here]')?.textContent === ${text(inside(...parts))}`);
    const openFolder = (name) =>
      read(
        `[...document.querySelectorAll('dialog .folders button')].find((one) => one.textContent === ${text(name)}).click()`,
      );
    const pair = (...parts) => ({ repository_folder: inside(...parts), output_folder: inside(...parts, 'sia') });
    const saveFolders = async (given, { code = 'OWN', by = meera } = {}) => {
      const { version } = database.get('SELECT version FROM project WHERE code = ?', [code]);
      const { profile } = form({ title: 'Own', ...given });
      return projects.saveWithFolders(person(by), code, { version, save: 'update', profile });
    };
    const projectIn = (code) => projects.getProject(person(meera), code).data;
    const more2 = { paths, filled, lines, told, checked, names, here, openFolder, pair, saveFolders, projectIn };
    return { ...site, ...tools, ...more2 };
  };
  const onNew = async (t, more) => {
    const site = await place(t, more);
    await site.signedIn(meera, 'New project', '#/setup/new');
    await site.formThere();
    return site;
  };
  const onOwn = async (t, { before = async () => {}, id = meera, ...more } = {}) => {
    const site = await place(t, more);
    if (id !== meera) site.giveRole(id, 'project_admin', site.projectId('OWN'));
    await before(site);
    await site.signedIn(id, 'Own', '#/setup/OWN');
    await site.formThere();
    return site;
  };

  return [
    [
      'BR-PRJ-07, PRJ-16: a new project gets its folders from customer and title, and is saved with a passed check',
      async (t) => {
        const site = await onNew(t, { isEmpty: true });
        const {
          type,
          filled,
          checked,
          click,
          titled,
          lines,
          inside,
          texts,
          told,
          open,
          read,
          formThere,
          text: textIn,
        } = site;
        await type('title', 'Shop Orders');
        await type('customer', 'AISMITH');
        await filled('aismith', 'shop-orders');
        assert.deepEqual(await checked(), [
          '✓PassedApplication repository: not there yet. SIA creates it with the standard folders when you save.',
          '✓PassedSIA output folder: not there yet. SIA creates it when you save.',
        ]);
        assert.match(await textIn('[data-folders]'), /The result counts for the approval once the project is saved\.$/);
        await type('title', 'Shop Order'); // the folders follow, and the result was about others
        await told('Not checked yet.');
        await filled('aismith', 'shop-order');
        await click('.save button');
        await titled('Shop Order');
        await formThere();
        assert.deepEqual(await lines(), FOUND);
        assert.match(await textIn('[data-folders]'), /Checked when the project was saved\.$/);
        assert.ok(!(await texts('main .list li')).includes('A passed folder check'));
        assert.ok(existsSync(inside('aismith', 'shop-order', '02_design')));
        assert.ok(!existsSync(inside('aismith', 'shop-orders')));
        // BR-PRJ-09: still there after a reload, and they follow no more.
        await open(await read('location.href'));
        await formThere();
        await type('title', 'Another title');
        await read('new Promise((done) => setTimeout(done, 700))');
        assert.deepEqual(await site.paths(), [inside('aismith', 'shop-order'), inside('aismith', 'shop-order', 'sia')]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'an own folder stays with another title, the output folder follows it, and an emptied field stays empty',
      async (t) => {
        const site = await onNew(t, { isEmpty: true });
        const { type, filled, inside, paths, until, read, typedIn } = site;
        await type('title', 'Shop Orders');
        await type('customer', 'AISMITH');
        await filled('aismith', 'shop-orders');
        await type(REPOSITORY, inside('mine'));
        await filled('mine');
        await type('title', 'Billing');
        await until("document.querySelector('#code').value === 'BLL'");
        await filled('mine');
        await type(OUTPUT, inside('papers'));
        await type('title', 'Bills');
        await until("document.querySelector('#code').value === 'BLL'");
        assert.deepEqual(await paths(), [inside('mine'), inside('papers')]);
        await type(REPOSITORY, inside('m')); // as with the last keys of Backspace
        await type(REPOSITORY, '');
        await read('new Promise((done) => setTimeout(done, 700))');
        assert.equal(await typedIn(REPOSITORY), '');
        await type('title', 'Bill');
        await until(`document.querySelector('[name=repository_folder]').value === ${text(inside('aismith', 'bill'))}`);
        assert.equal(await typedIn(OUTPUT), inside('papers'));
      },
    ],
    [
      'a default that nobody typed is no unsaved text, and a saved project without folders gets one too',
      async (t) => {
        const site = await onOwn(t, {
          before: ({ save }) => save({ title: 'Own', customer: 'AISMITH' }, { code: 'OWN' }),
        });
        const { filled, stored, goTo, titled, has, formThere, type, click, said, lines, open, read, until, typedIn } =
          site;
        await filled('aismith', 'own');
        assert.deepEqual(await stored(), []);
        await goTo('#/setup/OCP');
        await titled('Open Capability Platform');
        assert.equal(await has('dialog'), false);
        await goTo('#/setup/OWN');
        await titled('Own');
        await formThere();
        await type('description', 'Typed');
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        assert.equal(await typedIn('description'), 'Typed');
        await filled('aismith', 'own');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual(await lines(), FOUND);
      },
    ],
    [
      'PRJ-15: a folder is chosen from the list with the keyboard, and the list cannot leave the workspace',
      async (t) => {
        const files = { 'workspace/aismith/shop/x.js': '', 'workspace/aismith/billing/x.js': '' };
        const site = await onOwn(t, { files });
        const {
          click,
          here,
          names,
          press,
          read,
          noDialog,
          typedIn,
          inside,
          inDialog,
          openFolder,
          checked,
          until,
          stored,
        } = site;
        const isOff = () => read("document.querySelector('dialog .primary').disabled");
        await click('[data-choose=repository_folder]');
        await inDialog('Choose the application repository');
        await here();
        assert.deepEqual([await names(), await isOff()], [['aismith'], true]);
        await press('Tab'); // from the path to the first folder
        await press('Enter');
        await here('aismith');
        assert.equal(await read("document.activeElement.hasAttribute('data-here')"), true);
        assert.deepEqual([await names(), await isOff()], [['Up one level', 'billing', 'shop'], false]);
        await press('Tab');
        await press('Enter');
        await here();
        await openFolder('aismith');
        await here('aismith');
        await openFolder('shop');
        await here('aismith', 'shop');
        await inDialog('No folders inside this one.');
        await click('dialog .primary');
        await noDialog();
        assert.equal(await read('document.activeElement.dataset.choose'), REPOSITORY);
        await site.filled('aismith', 'shop');
        assert.equal((await stored()).length, 1); // the person has chosen it
        assert.match((await checked())[0], /found\. SIA may only read it\.$/);
        // The other list opens near its own path, and closing it changes nothing.
        await click('[data-choose=output_folder]');
        await here('aismith', 'shop');
        await press('Escape');
        await noDialog();
        assert.equal(await typedIn(OUTPUT), inside('aismith', 'shop', 'sia'));
        assert.equal(await read('document.activeElement.dataset.choose'), OUTPUT);
        await until("document.querySelectorAll('[data-folders] li').length === 2"); // the result is still about these
      },
    ],
    [
      'the list shows a customer only their folders, and names of folders as text',
      async (t) => {
        const files = { "workspace/aismith/&lt;b&gt; & 'x' ${1}/a": '', 'workspace/rv-tech/ocp/a': '' };
        const site = await onOwn(t, {
          files,
          id: rajesh,
          before: async (at) => {
            await at
              .saveFolders(
                { title: 'Open Capability Platform', customer: 'RV Tech', ...at.pair('rv-tech', 'ocp') },
                { code: 'SDC' },
              )
              .catch(() => {});
            at.setProject("status = 'draft'", 'SDC');
            await at.saveFolders(
              { title: 'Of others', customer: 'RV Tech', ...at.pair('rv-tech', 'ocp') },
              { code: 'SDC' },
            );
          },
        });
        const { click, here, names, openFolder, has, inDialog, noDialog, read, problems, inside } = site;
        await click('[data-choose=repository_folder]');
        await here();
        assert.deepEqual(await names(), ['aismith']);
        await openFolder('aismith');
        await here('aismith');
        const [, strange] = await names();
        assert.equal(strange, "&lt;b&gt; & 'x' ${1}");
        await openFolder(strange);
        await here('aismith', strange);
        await inDialog(strange);
        assert.equal(await has('dialog b'), false);
        await click('dialog .primary');
        await noDialog();
        assert.equal(
          await read('document.querySelector("[name=repository_folder]").value'),
          inside('aismith', strange),
        );
        assert.deepEqual(problems, []);
      },
    ],
    [
      'the check says what is wrong, a changed path clears the result, and a late result counts no more',
      async (t) => {
        const site = await onOwn(t, {
          before: (at) => at.saveFolders({ title: 'Of others', ...at.pair('shop') }, { code: 'OCP' }).catch(() => {}),
        });
        const { type, checked, inside, outside, told, read, until, click, lines, offline } = site;
        const cases = {
          shop: 'enter the full path of a folder inside the workspace.',
          [outside('platform')]: `choose a folder inside the workspace, ${inside()}.`,
          [inside('nul')]: 'choose another folder. A name in the path is reserved by Windows.',
        };
        await type(OUTPUT, inside('papers'));
        for (const [path, wanted] of Object.entries(cases)) {
          await type(REPOSITORY, path);
          await told('Not checked yet.');
          assert.equal((await checked())[0], `✕BlockingApplication repository: ${wanted}`);
        }
        await type(REPOSITORY, inside('papers', 'a'));
        assert.equal(
          (await checked())[1],
          '✕BlockingSIA output folder: choose a folder of its own, for example a sia folder inside the repository.',
        );
        await read(
          "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (url.includes('checks')) await new Promise((done) => { window.late = done; }); return answer; }; }",
        );
        await click('[data-check]');
        await until('window.late !== undefined');
        await type(REPOSITORY, inside('other'));
        await read('window.late(); new Promise((done) => setTimeout(done, 100))');
        assert.deepEqual(await lines(), []);
        await told('Not checked yet.');
        await offline(true);
        await click('[data-check]');
        await told('The server did not answer.');
        await offline(false);
      },
    ],
    [
      'RULE-PRJ-10: a folder of another project is refused at its field, for a new project and for a saved one',
      async (t) => {
        const site = await onOwn(t, {
          before: async (at) => {
            at.create({ code: 'TAKEN', title: 'Taken' });
            await at.saveFolders({ title: 'Taken', ...at.pair('shop') }, { code: 'TAKEN' });
          },
        });
        const { type, click, until, hint, inside, read, goTo, titled, formThere, typedIn, inDialog } = site;
        const used = 'Another project already uses this folder, or one inside or above it.';
        const refused = async () => {
          await until("document.querySelector('#repository_folder-hint').className === 'fail'");
          assert.equal(await hint(REPOSITORY), used);
          assert.equal(await read('document.activeElement.name'), REPOSITORY);
          assert.equal(await typedIn(REPOSITORY), inside('shop'));
        };
        await type(REPOSITORY, inside('shop'));
        await click('[data-save=update]');
        await refused();
        await type(REPOSITORY, inside('shop-2')); // typing takes the error away
        assert.match(await hint(REPOSITORY), /^Each application has its own repository\./);
        await click('.crumb a');
        await inDialog('Leave without saving?');
        await click('dialog .danger');
        await titled('Project setup');
        await goTo('#/setup/new');
        await titled('New project');
        await formThere();
        await type('title', 'Billing');
        await until("document.querySelector('#code').value === 'BLL'");
        await type(REPOSITORY, inside('shop'));
        await click('.save button');
        await refused();
      },
    ],
    [
      'when a folder cannot be made the project is saved, the line says why, and saving again repairs it',
      async (t) => {
        const site = await onNew(t, { isEmpty: true, files: { 'workspace/shop/x.js': '' } });
        const { type, click, titled, lines, inside, formThere, texts, said, filled, until } = site;
        writeFileSync(inside('shop', 'sia'), 'a file');
        await type('title', 'Shop');
        await until("document.querySelector('#code').value !== ''");
        await type(REPOSITORY, inside('shop'));
        await filled('shop');
        await click('.save button');
        await titled('Shop');
        await formThere();
        assert.equal(
          (await lines())[1],
          '✕BlockingSIA output folder: the SIA server cannot reach this folder. Check that it is a folder and that the server may read it.',
        );
        assert.ok((await texts('main .list li')).includes('A passed folder check'));
        rmSync(inside('shop', 'sia'));
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        assert.deepEqual(await lines(), FOUND);
        assert.ok(!(await texts('main .list li')).includes('A passed folder check'));
      },
    ],
    [
      'S08-6: without the workspace the page says so everywhere, and the project is saved without folders',
      async (t) => {
        const site = await onNew(t, { isEmpty: true });
        const { type, told, click, inDialog, press, noDialog, titled, inside, outside, checked, paths, until, read } =
          site;
        await move(inside(), outside('away'));
        await type('title', 'Shop Orders');
        await type('customer', 'AISMITH');
        await told('There is no default now:');
        assert.deepEqual(await paths(), ['', '']);
        await click('[data-choose=repository_folder]');
        await inDialog('The folders could not be listed. Try again later.');
        await inDialog('You can also close this and enter the full path.');
        assert.equal(await read("document.querySelector('dialog .primary').disabled"), true);
        mkdirSync(inside());
        await click('dialog [data-open]');
        await site.here();
        await press('Escape');
        await noDialog();
        rmSync(inside(), { recursive: true });
        await type(REPOSITORY, inside('shop'));
        await until(`document.querySelector('[name=output_folder]').value === ${text(inside('shop', 'sia'))}`);
        for (const line of await checked()) assert.match(line, /cannot reach the workspace at the moment/);
        await click('.save button');
        await until("document.querySelector('#repository_folder-hint').className === 'fail'");
        await type(OUTPUT, '');
        await type(REPOSITORY, '');
        await click('.save button');
        await titled('Shop Orders');
      },
    ],
    [
      'S03-5: a lost answer, also after a reload, makes one project, and the page shows its folders',
      async (t) => {
        const site = await onNew(t, { isEmpty: true });
        const { type, filled, loseAnswer, click, noticed, open, read, until, titled, formThere, lines, database } =
          site;
        await type('title', 'Shop Orders');
        await type('customer', 'AISMITH');
        await filled('aismith', 'shop-orders');
        await loseAnswer('POST');
        await read("for (let i = 0; i < 2; i++) document.querySelector('.save button').click()");
        await noticed('The server did not answer.');
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        await filled('aismith', 'shop-orders'); // the same as it was sent, although it is taken now
        await click('.save button');
        await titled('Shop Orders');
        await formThere();
        assert.deepEqual(await lines(), FOUND);
        assert.equal(database.get('SELECT count(*) AS n FROM project').n, 1);
      },
    ],
    [
      'S03-5: after a lost answer SIA fills in nothing by itself, so that the repeat is the same',
      async (t) => {
        const site = await onNew(t, { isEmpty: true });
        const { type, typeAnd, loseAnswer, click, noticed, open, read, until, titled, paths, typedIn, database } = site;
        const wait = () => read('new Promise((done) => setTimeout(done, 700))');
        await type('title', 'Shop Orders');
        await until("document.querySelector('#code').value === 'SOR'");
        await wait();
        await loseAnswer('POST');
        await typeAnd('customer', 'AISMITH', "document.querySelector('.save button').click()"); // before the default folders are there
        await noticed('The server did not answer.');
        for (const isAgain of [false, true]) {
          if (isAgain) await open(await read('location.href'));
          await until("document.querySelector('#code') !== null");
          await wait();
          assert.deepEqual([await typedIn('code'), ...(await paths())], ['SOR', '', '']);
        }
        await click('.save button');
        await titled('Shop Orders');
        assert.equal(database.get('SELECT count(*) AS n FROM project').n, 1);
      },
    ],
    [
      'after a repeat the page has the project as it is now, not as it was first saved',
      async (t) => {
        const site = await onNew(t, { isEmpty: true });
        const { type, click, noticed, loseAnswer, until, titled, formThere, save, typedIn, said } = site;
        await type('title', 'Shop Orders');
        await until("document.querySelector('#code').value === 'SOR'");
        await loseAnswer('POST');
        await click('.save button');
        await noticed('The server did not answer.');
        save({ title: 'Shop Orders', description: 'Of somebody else' }, { code: 'SOR' });
        await click('.save button');
        await titled('Shop Orders');
        await formThere();
        assert.equal(await typedIn('description'), 'Of somebody else');
        await type('compliance_owner', 'Priya Das');
        await click('[data-save=update]');
        await said('Saved in r0.1.'); // no conflict with an old version
      },
    ],
    [
      'a lost answer to a save with the default folders is no conflict',
      async (t) => {
        const site = await onOwn(t);
        const { type, filled, loseAnswer, click, noticed, open, read, formThere, has, stored, lines } = site;
        await type('customer', 'AISMITH');
        await filled('aismith', 'own');
        await loseAnswer('PUT');
        await click('[data-save=update]');
        await noticed('The server did not answer.');
        await open(await read('location.href'));
        await formThere();
        assert.equal(await has('[data-use-saved], [data-discard]'), false);
        assert.deepEqual(await stored(), []);
        assert.deepEqual(await lines(), FOUND);
      },
    ],
    [
      'AD-9: after a conflict the folders are compared too, and only those that the person chose',
      async (t) => {
        const site = await onOwn(t, { id: rajesh });
        const { type, filled, saveFolders, click, until, cells, inside, pair, said, projectIn, has, lines, told } =
          site;
        await type('customer', 'AISMITH');
        await filled('aismith', 'own');
        await saveFolders({ customer: 'AISMITH', description: 'x', ...pair('of-meera') });
        await click('[data-save=update]');
        await said('Your text is saved already.'); // the default was not typed
        assert.deepEqual(await lines(), FOUND);
        await type(REPOSITORY, inside('of-rajesh'));
        await saveFolders({ customer: 'AISMITH', description: 'y', ...pair('of-meera') });
        await click('[data-save=update]');
        await until("document.querySelector('[data-use-saved]') !== null");
        assert.deepEqual(await cells(), ['Application repository', inside('of-meera'), inside('of-rajesh')]);
        assert.equal(await has('[data-choose], [data-check]'), false); // first the choice
        assert.deepEqual(await lines(), FOUND); // of the saved ones
        await click('[data-keep-mine]');
        await told('Not checked yet.');
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        const { profile } = projectIn('OWN');
        assert.deepEqual(
          [profile.repository_folder, profile.output_folder, profile.description],
          [inside('of-rajesh'), inside('of-meera', 'sia'), 'y'],
        );
      },
    ],
    [
      'two tabs: the folders of one do not take back those of the other',
      async (t) => {
        const site = await onOwn(t, { before: (at) => at.saveFolders(at.pair('first')) });
        const { openTab, read, type, click, said, inside, projectIn } = site;
        const other = await openTab();
        await other.open(await read('location.href'));
        await other.until("document.querySelector('#title') !== null");
        await type(REPOSITORY, inside('second'));
        await click('[data-save=update]');
        await said('Saved in r0.1.');
        await other.type('description', 'Second tab');
        await other.read("document.querySelector('[data-save=update]').click()");
        await other.until("document.querySelector('[data-use-saved]') !== null");
        await other.read("document.querySelector('[data-keep-mine]').click()");
        await other.read("document.querySelector('[data-save=update]').click()");
        await other.until("document.querySelector('#message').textContent.includes('Saved in r0.1.')");
        const { profile } = projectIn('OWN');
        assert.deepEqual([profile.repository_folder, profile.description], [inside('second'), 'Second tab']);
      },
    ],
    [
      'RULE-PRJ-14, RULE-PRJ-15: an approved project keeps its folders, and in review they can only be read',
      async (t) => {
        const full = { customer: 'AISMITH', description: 'x' };
        const site = await onOwn(t, {
          before: async (at) => {
            await at.saveFolders({ ...full, ...at.pair('shop') });
            at.approve('OWN');
          },
        });
        const {
          type,
          click,
          until,
          hint,
          setProject,
          open,
          read,
          formThere,
          has,
          lines,
          press,
          typedIn,
          inside,
          text: textIn,
        } = site;
        await type(OUTPUT, '');
        await click('[data-save=update]');
        await until("document.querySelector('#output_folder-hint').className === 'fail'");
        assert.equal(await hint(OUTPUT), 'An approved project needs its folder: SIA output folder.');
        await type(OUTPUT, inside('shop', 'sia'));
        setProject("status = 'in_review'", 'OWN');
        await open(await read('location.href'));
        await formThere();
        assert.equal(await has('[data-choose], [data-check]'), false);
        assert.deepEqual(await lines(), FOUND);
        assert.match(await textIn('[data-folders]'), /Checked when the project was saved\.$/);
        await read("document.querySelector('#compliance_owner').focus()");
        await press('Tab');
        assert.equal(await read('document.activeElement.name'), REPOSITORY); // it can be read with the keyboard
        await type(REPOSITORY, 'x');
        assert.equal(await typedIn(REPOSITORY), inside('shop'));
      },
    ],
    [
      'text of an earlier version of the page, without folders, still comes back',
      async (t) => {
        const site = await onOwn(t);
        const { type, read, open, until, typedIn } = site;
        await type('description', 'Typed before the update');
        await read(
          "{ const list = JSON.parse(localStorage.getItem('texts')); const { value } = list[0]; for (const part of [value.values, value.base]) { delete part.repository_folder; delete part.output_folder; } delete value.own; localStorage.setItem('texts', JSON.stringify(list)); }",
        );
        await open(await read('location.href'));
        await until("document.querySelector('[data-discard]') !== null");
        assert.equal(await typedIn('description'), 'Typed before the update');
      },
    ],
    [
      'S11-6: when the session ended, the folders are checked after signing in again',
      async (t) => {
        const site = await onOwn(t);
        const { click, later, inDialog, type, press, told, inside } = site;
        await type(REPOSITORY, inside('shop'));
        await site.filled('shop');
        later(61);
        await click('[data-check]');
        await inDialog('Sign in again');
        await type('password', 'correct horse battery');
        await press('Enter');
        await told('Application repository: not there yet.');
      },
    ],
    [
      'S09-6, S11-7: the folders and their list, wide and on a phone, light and dark',
      async (t) => {
        const long = 'w'.repeat(120);
        const site = await onOwn(t, { files: { [`workspace/${long}/x`]: '' } });
        const { size, read, type, checked, click, here, openFolder, press, noDialog, inside } = site;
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
          const isWide =
            "(document.querySelector('dialog') ?? document.body).scrollWidth > (document.querySelector('dialog') ?? document.body).clientWidth";
          assert.equal(await read(isWide), false, what);
        };
        await type(REPOSITORY, inside(long));
        await site.filled(long);
        await type(OUTPUT, inside(long, 'nul'));
        for (const width of [1280, 390, 320]) {
          await size(width);
          await checked();
          await look(`checked ${width}`);
          await click('[data-choose=repository_folder]');
          await here(long);
          await read("document.querySelector('dialog [data-open]').click()");
          await here();
          await look(`list ${width}`);
          if (width < 900)
            assert.ok(await read("document.querySelector('.folders button').getBoundingClientRect().height >= 44"));
          await openFolder(long);
          await here(long);
          await press('Escape');
          await noDialog();
        }
        assert.ok(readdirSync(inside()).includes(long));
      },
    ],
    [
      'elena sees no path of another customer anywhere on the page',
      async (t) => {
        const site = await place(t);
        const { giveRole, projectId, setProject, saveFolders, pair, signedIn, formThere, click, here, read } = site;
        giveRole(elena, 'project_admin', projectId('SDC'));
        setProject("status = 'draft'", 'SDC');
        await saveFolders({ title: 'Own', ...pair('softsmith', 'own') });
        await signedIn(elena, 'Software Development Center', '#/setup/SDC');
        await formThere();
        await site.filled('aismith', 'software-development-center');
        await click('[data-choose=repository_folder]');
        await here();
        assert.equal(await read("document.body.textContent.includes('softsmith')"), false);
      },
    ],
  ];
};
