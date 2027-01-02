// Project setup in a real browser, with the real modules of SIA. Two files for each browser use it.
import assert from 'node:assert/strict';
import { browserTests, CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { freePort } from '../../04_user-access/01_tests/pages.mjs';
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { approvalPageTests } from './approval-pages.mjs';
import { archivePageTests } from './archive-pages.mjs';
import { choicePageTests } from './choice-pages.mjs';
import { folderPageTests } from './folder-pages.mjs';
import { PEOPLE, siaOf } from './place.mjs';
import { projectPageTests } from './project-pages.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const EMAILS = new Map([
  [meera, 'meera-shah@x.example'],
  [rajesh, 'rajesh-v@x.example'],
  [elena, 'elena-rossi@x.example'],
  [paul, 'paul-weber@x.example'],
  [tom, 'tom-berg@x.example'],
]);
const HASH = cheapHash(PASSWORD);
const SETUP = 'Project setup';
const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
let browser;
let pages;

/** SIA with four projects: SDC in review, OCP approved, OWN a draft without a customer, OLD archived. */
async function siteOf(t, { isEmpty = false, files } = {}) {
  const port = await freePort();
  const address = `http://sia.localhost:${port}`; // browsers accept the cookie there without HTTPS
  const sia = await siaOf(t, { address, pages, files });
  const { create, setProject, change, server, later } = sia;
  change((transaction) => transaction.run('UPDATE user SET password_hash = ?', [HASH]));
  later((Date.now() - sia.now().getTime()) / 60_000); // the clock of this computer, as the browser has it
  if (!isEmpty) {
    create({ code: 'OLD', title: 'An archived project' });
    create({ customer: 'AISMITH' });
    create({ code: 'OCP', title: 'Open Capability Platform', customer: 'RV Tech' });
    create({ code: 'OWN', title: 'Own' });
    setProject('is_active = 0', 'OLD');
    setProject("status = 'in_review'", 'SDC');
    setProject("status = 'approved'", 'OCP');
    change((transaction) => transaction.run("UPDATE project_revision SET changed_at = '2026-12-22T11:04:00Z'"));
  }
  await server.listen({ port, host: '127.0.0.1' });
  const page = await browser.newPage(t);
  const { read, until, type, press, open } = page;
  const titled = (title) => until(`document.querySelector('h1')?.textContent === '${title}'`);
  const text = (selector) => read(`document.querySelector('${selector}')?.textContent.replace(/\\s+/g, ' ').trim()`);
  const texts = (selector) =>
    read(`[...document.querySelectorAll('${selector}')].map((one) => one.textContent.trim())`);
  /** Signs in on the page that is open, and waits for the title of the next one. */
  const enter = async (id, title) => {
    await type('email', EMAILS.get(id));
    await type('password', PASSWORD);
    await press('Enter');
    await titled(title);
  };
  const signedIn = async (id, title = SETUP, part = title === SETUP ? '#/setup' : '') => {
    await open(`${address}/${part}`);
    await enter(id, title);
    if (title === SETUP) await until("document.querySelector('.skel') === null");
  };
  const codes = () => texts('tbody .mono');
  const choose = (status) =>
    read(
      `{ const one = document.querySelector('#status'); one.focus(); one.value = '${status}'; one.dispatchEvent(new Event('change')); }`,
    );
  const listed = (...wanted) =>
    until(
      `[...document.querySelectorAll('tbody .mono')].map((one) => one.textContent).join() === '${wanted.join()}' && !document.querySelector('[aria-busy]')`,
    );
  const goTo = async (hash) => read(`location.hash = '${hash}'`);
  const menu = () => texts('.side a .t');
  return { ...sia, ...page, address, titled, text, texts, enter, signedIn, codes, choose, listed, goTo, menu };
}

const tests = [
  [
    'PRJ-10: a platform admin sees the list of all projects, archived ones last',
    async (t) => {
      const { goTo, titled, signedIn, codes, texts, text, menu, read, problems } = await siteOf(t);
      await signedIn(meera);
      assert.deepEqual(await menu(), [
        'Runs',
        'Section review',
        'Usage',
        'Vision canvas',
        'Expectations',
        'Journeys and screens',
        SETUP,
        'Calls by SIA',
        'Model prices',
        'Templates',
        'Compliance packs',
        'Models and routing',
        'Your account',
      ]);
      assert.equal(await text('.side [aria-current] .t'), SETUP);
      assert.deepEqual(await texts('.crumb li'), ['Configuration', SETUP]);
      assert.deepEqual(await codes(), ['SDC', 'OCP', 'OWN', 'OLD']);
      const names = ['Project', 'Code', 'Customer', 'Domain', 'Status', 'Revision', 'Last saved'];
      assert.deepEqual(await texts('th'), names);
      const cells = await texts('tbody tr:first-child td');
      const saved = cells.pop();
      assert.match(saved, /^2[23] Dec 2026, \d\d:\d\d, Meera Shah$/);
      const row = ['Software Development Center', 'SDC', 'AISMITH', 'Not chosen yet', '◔In review', 'r0.1'];
      assert.deepEqual(cells, row);
      assert.deepEqual(await texts('tbody .badge'), ['◔In review', '✓Approved', '✎Draft', '▣Archived']);
      assert.equal(await text('tbody tr:nth-child(3) td:nth-child(3)'), 'Not entered yet');
      assert.equal(await text('[data-count]'), '4 projects');
      const links = await read("[...document.querySelectorAll('#view a')].map((one) => one.getAttribute('href'))");
      assert.deepEqual(links, ['#/setup/new', '#/setup/SDC', '#/setup/OCP', '#/setup/OWN', '#/setup/OLD']);
      await goTo('#/no-project'); // only while no project is approved
      await titled('Page not found');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-PRJ-01: a project admin sees only the own projects, and nothing about approving',
    async (t) => {
      const { signedIn, codes, text, menu, read, giveRole, projectId } = await siteOf(t);
      giveRole(elena, 'project_admin', projectId('SDC'));
      await signedIn(elena);
      assert.deepEqual(await menu(), [SETUP, 'Templates', 'Compliance packs', 'Your account']);
      assert.deepEqual(await codes(), ['SDC']);
      assert.equal(await text('[data-count]'), '1 project');
      assert.equal(await text('[data-waiting]'), '');
      assert.equal(await read("document.body.textContent.includes('RV Tech')"), false);
    },
  ],
  [
    'PRJ-12: whoever may approve sees how many projects wait, whatever the filter',
    async (t) => {
      const { signedIn, text, choose, listed, setProject, until } = await siteOf(t);
      await signedIn(meera);
      assert.equal(await text('[data-waiting]'), '1 project is waiting for your approval.');
      setProject("status = 'in_review'", 'OWN');
      await choose('approved');
      await listed('OCP');
      assert.equal(await text('[data-waiting]'), '2 projects are waiting for your approval.');
      for (const code of ['OWN', 'SDC']) setProject("status = 'draft'", code);
      await choose('');
      await until("document.querySelector('[data-waiting]').textContent === ''");
    },
  ],
  [
    'team members and reviewers get no Project setup, and its address says whom to ask',
    async (t) => {
      const { signedIn, menu, goTo, titled, until, text, giveRole, projectId, read } = await siteOf(t);
      giveRole(tom, 'team_member', projectId('SDC'));
      giveRole(tom, 'architect', projectId('OCP'));
      await signedIn(tom, 'Runs');
      assert.deepEqual(await menu(), [
        'Runs',
        'Section review',
        'Usage',
        'Vision canvas',
        'Expectations',
        'Journeys and screens',
        'Calls by SIA',
        'Model prices',
        'Compliance packs',
        'Your account',
      ]);
      await goTo('#/setup');
      await titled(SETUP);
      await until("document.querySelector('.state') !== null");
      assert.equal(await text('.state h2'), 'This area is for project admins');
      assert.equal(await text('.state p'), 'Ask a project admin to make a change, or to give you access.');
      assert.equal(await read("document.querySelector('#view').textContent.includes('Capability')"), false);
      await read("document.querySelector('.state button').click()");
      await titled('Runs');
    },
  ],
  [
    'without any role the first page says whom to ask, and with the first role it is another one',
    async (t) => {
      const { signedIn, menu, text, goTo, titled, until, open, address, giveRole, projectId, read } = await siteOf(t);
      await signedIn(paul, 'Welcome to SIA');
      assert.equal(await text('.state'), 'You are not in a project yet. Ask a project admin or a platform admin.');
      assert.deepEqual(await menu(), ['Your account']);
      await goTo('#/setup');
      await until("document.querySelector('.state h2')?.textContent === 'This area is for project admins'");
      await goTo('#/');
      await titled('Welcome to SIA');
      const { href } = new URL(await read('location.href'));
      giveRole(paul, 'project_admin', projectId('SDC'));
      await open(href);
      await titled(SETUP);
      assert.equal(await read('location.hash'), '#/setup');
      assert.equal(href.startsWith(address), true);
    },
  ],
  [
    'an initiator without a project reads that none is approved yet',
    async (t) => {
      const { signedIn, menu, giveRole, text } = await siteOf(t);
      giveRole(paul, 'initiator');
      await signedIn(paul, 'No approved project');
      assert.equal(await text('.state h2'), 'No project is approved yet');
      assert.deepEqual(await menu(), ['Your account']);
    },
  ],
  [
    'the filter by status: with the keyboard, in the address, and also after a reload',
    async (t) => {
      const { press, signedIn, choose, listed, read, text, open, address, goTo, titled, texts, until } =
        await siteOf(t);
      await signedIn(meera);
      assert.deepEqual(await texts('#status option'), ['All', 'Draft', 'In review', 'Approved', 'Archived']);
      for (const [status, code] of Object.entries({
        draft: 'OWN',
        in_review: 'SDC',
        approved: 'OCP',
        archived: 'OLD',
      })) {
        await choose(status);
        await listed(code);
        assert.equal(await read('location.hash'), `#/setup/status=${status}`);
        assert.equal(await text('[data-count]'), '1 project');
      }
      assert.equal(await read('document.activeElement.id'), 'status');
      assert.equal(await text('.side [aria-current] .t'), SETUP);
      await press('ArrowUp');
      await listed('OCP');
      await open(`${address}/#/setup/status=draft`);
      await listed('OWN');
      assert.equal(await read("document.querySelector('#status').value"), 'draft');
      assert.equal(await text('.side [aria-current] .t'), SETUP);
      await goTo('#/setup/status=deleted'); // one that does not exist is ignored
      await listed('SDC', 'OCP', 'OWN', 'OLD');
      await goTo('#/setup/sdc');
      await titled('Page not found'); // a code has capital letters
      await goTo('#/setup/status=draft');
      await until("document.querySelector('#status')?.value === 'draft'");
    },
  ],
  [
    'no project with a status: the page says so, and shows all again',
    async (t) => {
      const { signedIn, choose, until, text, setProject, read, listed } = await siteOf(t);
      setProject("status = 'draft'", 'OCP');
      await signedIn(meera);
      await choose('approved');
      await until("document.querySelector('[data-all]') !== null");
      assert.equal(await text('.state h2'), 'No project has the status "Approved"');
      assert.equal(await text('[data-count]'), '0 projects');
      await read("document.querySelector('[data-all]').click()");
      await listed('SDC', 'OCP', 'OWN', 'OLD');
      assert.equal(await read('document.activeElement.id'), 'status');
      assert.equal(await read('location.hash'), '#/setup');
    },
  ],
  [
    'empty: a platform admin without any project is told, without a filter, and can begin',
    async (t) => {
      const { signedIn, text, read } = await siteOf(t, { isEmpty: true });
      await signedIn(meera);
      assert.equal(await text('.state h2'), 'No projects yet');
      assert.equal(await read("document.querySelector('#status, table') === null"), true);
      const links = await read("[...document.querySelectorAll('#view a')].map((one) => one.getAttribute('href'))");
      assert.deepEqual(links, ['#/setup/new']); // once
    },
  ],
  [
    'loading and load error, for the page and for the filter, and trying again',
    async (t) => {
      const { signedIn, goTo, until, offline, read, text, codes, choose, listed, titled } = await siteOf(t);
      await signedIn(meera);
      await goTo('#/account');
      await titled('Your account');
      await until("document.querySelector('.kv') !== null");
      await read(
        '{ window.real = window.fetch; window.fetch = () => new Promise((_done, failed) => { window.fail = failed; }); }',
      );
      await goTo('#/setup');
      await titled(SETUP);
      assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
      await read("window.fail(new TypeError('gone'))");
      await until(
        "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
      );
      await read('{ window.fetch = window.real; document.querySelector("[data-again]").click(); }');
      await listed('SDC', 'OCP', 'OWN', 'OLD');
      assert.equal(await read('document.activeElement.tagName'), 'H1');

      await offline(true);
      await choose('draft');
      await until(
        "document.querySelector('[data-list] [role=alert]')?.textContent.includes('The server did not answer.')",
      );
      assert.deepEqual(await codes(), []); // the rows of another status would be wrong
      assert.equal(await text('[data-count]'), '');
      await offline(false);
      await read("document.querySelector('[data-again]').click()");
      await listed('OWN');
      assert.equal(await read('document.activeElement.id'), 'status');
    },
  ],
  [
    'a late answer to an earlier filter changes nothing',
    async (t) => {
      const { signedIn, choose, listed, read, codes } = await siteOf(t);
      await signedIn(meera);
      await read(
        "{ const real = window.fetch; window.fetch = async (url, more) => { const answer = await real(url, more); if (url.includes('draft')) await new Promise((done) => { window.late = () => { done(); setTimeout(() => { window.isLate = true; }, 50); }; }); return answer; }; }",
      );
      await choose('draft');
      await choose('approved');
      await listed('OCP');
      await read(
        'new Promise((done) => { window.late(); const look = () => (window.isLate ? done() : setTimeout(look, 10)); look(); })',
      );
      assert.deepEqual(await codes(), ['OCP']);
    },
  ],
  [
    'a late error of an earlier filter changes nothing, and while a filter loads the old rows are grey',
    async (t) => {
      const { signedIn, choose, listed, read, codes, text } = await siteOf(t);
      await signedIn(meera);
      await read(
        "{ const real = window.fetch; window.fetch = (url, more) => (url.includes('draft') ? new Promise((_done, failed) => { window.fail = failed; }) : real(url, more)); }",
      );
      await choose('draft');
      assert.equal(await text('[data-count]'), '');
      assert.ok(await read("getComputedStyle(document.querySelector('[data-list]')).opacity < 1"));
      await choose('approved');
      await listed('OCP');
      await read("window.fail(new TypeError('gone')); new Promise((done) => setTimeout(done, 50))");
      assert.deepEqual(await codes(), ['OCP']);
      assert.equal(await text('[data-count]'), '1 project');
    },
  ],
  [
    'RULE-ACC-10: a role that is taken away counts with the next request, and a session that ended asks again',
    async (t) => {
      const {
        read,
        titled,
        menu,
        signedIn,
        choose,
        until,
        giveRole,
        projectId,
        change,
        later,
        type,
        press,
        listed,
        text,
      } = await siteOf(t);
      giveRole(rajesh, 'project_admin', projectId('OWN'));
      giveRole(rajesh, 'team_member', projectId('SDC'));
      await signedIn(rajesh);
      later(61);
      await choose('draft');
      await until("document.querySelector('dialog[open]') !== null");
      await type('password', PASSWORD);
      await press('Enter');
      await listed('OWN');
      change((transaction) =>
        transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id = ?', [
          rajesh,
          projectId('OWN'),
        ]),
      );
      await choose('');
      await until("document.querySelector('.state h2')?.textContent === 'This area is for project admins'");
      assert.equal(await text('table'), undefined);
      await read("document.querySelector('.state button').click()");
      await titled('No approved project'); // still a team member in SDC
      assert.deepEqual(await menu(), ['Model prices', 'Compliance packs', 'Your account']);
    },
  ],
  [
    'S05-6: script text in a title, a customer and a name is shown as text',
    async (t) => {
      const { signedIn, create, change, texts, read, problems } = await siteOf(t, { isEmpty: true });
      create({ title: SCRIPT, customer: SCRIPT });
      change((transaction) => transaction.run('UPDATE user SET name = ? WHERE id = ?', [SCRIPT, meera]));
      await signedIn(meera);
      const cells = await texts('tbody td');
      assert.deepEqual([cells[0], cells[2]], [SCRIPT, SCRIPT]);
      assert.ok(cells[6].endsWith(`, ${SCRIPT}`));
      assert.equal(await read("document.querySelector('img') === null"), true);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S07-1, S03-7: with more projects than the page can show it says so, and is there within a second',
    async (t) => {
      const { signedIn, change, text, read, choose, until } = await siteOf(t, { isEmpty: true });
      change((transaction) => {
        transaction.run(
          `WITH RECURSIVE n (i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 500)
           INSERT INTO project (org_id, code, title_key, status, created_at, changed_at)
           SELECT 1, 'A' || char(65 + i / 26, 65 + i % 26), 't' || i, 'draft', 'x', 'x' FROM n`,
        );
        transaction.run(
          `INSERT INTO project_revision (org_id, project_id, number, title, created_at, changed_at, changed_by)
           SELECT 1, id, 1, title_key, 'x', '2026-12-27T10:00:00Z', 1 FROM project`,
        );
      });
      await signedIn(meera);
      const notice = 'There are more projects than this page can show.';
      assert.equal(await text('[data-list] .note'), `${notice} Choose a status to see others.`);
      assert.equal(await text('[data-count]'), 'The first 500 projects');
      assert.equal(await read("document.querySelectorAll('tbody tr').length"), 500);
      const took = await read(
        "(async () => { const from = performance.now(); await (await fetch('/api/v1/projects?for_setup=true&limit=500')).json(); return performance.now() - from; })()",
      );
      assert.ok(took < 1000, `500 projects took ${Math.round(took)} ms`);
      await choose('draft');
      await until(`document.querySelector('[data-list] .note')?.textContent === '${notice}'`);
    },
  ],
  [
    'S09-6, S11-7: contrast, width, labels and keyboard, wide and on a phone, light and dark',
    async (t) => {
      const { read, signedIn, size, choose, until, listed, create, press } = await siteOf(t);
      create({ code: 'LONG', title: 'W'.repeat(80), customer: 'M'.repeat(80) });
      const look = async (what) => {
        for (const mode of ['light', 'dark']) {
          for (const palette of ['blue', 'teal', 'plum', 'slate']) {
            await read(`Object.assign(document.documentElement.dataset, { theme: '${mode}', palette: '${palette}' })`);
            const contrast = await read(CONTRAST);
            assert.ok(contrast >= 4.5, `${what} ${mode} ${palette}: ${contrast}`);
          }
        }
        assert.equal(await read(FITS), true, what);
      };
      await size(1280);
      await signedIn(meera);
      assert.equal(await read("document.querySelector('#status').labels[0].textContent"), 'Status');
      for (const width of [1280, 390, 320]) {
        await size(width);
        await look(`list ${width}`);
        await choose('approved');
        await listed('OCP');
        await choose('');
        await listed('SDC', 'OCP', 'OWN', 'LONG', 'OLD');
      }
      assert.ok(await read("document.querySelector('#status').getBoundingClientRect().height >= 44"));
      // The table is wider than a phone, and can be moved with the keyboard.
      await press('Tab');
      assert.equal(await read("document.activeElement.getAttribute('aria-label')"), 'Projects');
      assert.ok(await read('document.activeElement.scrollWidth > document.activeElement.clientWidth'));
      assert.notEqual(await read('getComputedStyle(document.activeElement).outlineStyle'), 'none');
      await choose('draft');
      await until("document.querySelector('[aria-busy]') === null");
      await look('filtered');
    },
  ],
];

const run = (name, some) =>
  browserTests(name, some, (parts) => {
    ({ browser, pages } = parts);
  });
/**
 * name: Edge or Chrome. In two files for each browser, because all of them together take longer than one file may.
 * Each test starts programs for its pages, and Windows can take seconds to check each of them.
 */
export const projectTests = (name) => run(name, [...tests, ...projectPageTests(siteOf)]);
export const projectPartTests = (name) =>
  run(name, [
    ...folderPageTests(siteOf),
    ...choicePageTests(siteOf),
    ...approvalPageTests(siteOf),
    ...archivePageTests(siteOf),
  ]);
