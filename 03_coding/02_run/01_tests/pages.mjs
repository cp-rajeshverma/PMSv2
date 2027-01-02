// The pages of runs and the project selector in a real browser, with the real modules of SIA. One file for each browser uses
// it. The page of one run and reading a document are in run-pages.mjs, comparing in compare-pages.mjs, and deleting in
// delete-pages.mjs.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { browserTests, CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE, siaOf } from '../../01_project/01_tests/place.mjs';
import { toolsOf } from '../../01_project/01_tests/project-pages.mjs';
import { freePort } from '../../04_user-access/01_tests/pages.mjs';
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { comparePageTests } from './compare-pages.mjs';
import { deletePageTests } from './delete-pages.mjs';
import { treeOf } from './filing.mjs';
import { runPageTests } from './run-pages.mjs';
import { stageOf } from './stage.mjs';

const { meera, rajesh, elena, tom } = PEOPLE;
const HASH = cheapHash(PASSWORD);
const EMAILS = new Map([
  [meera, 'meera-shah@x.example'],
  [rajesh, 'rajesh-v@x.example'],
  [elena, 'elena-rossi@x.example'],
  [tom, 'tom-berg@x.example'],
]);
const SDC = 'Software Development Center';
const OCP = 'Open Capability Platform';
const RUNS = '#/projects/SDC/runs';
const RUNS_OF_OCP = '#/projects/OCP/runs';
const NONE_ACTIVE = 'No run is active.';
const COLUMNS = ['Run', 'Purpose', 'Status', 'Started', 'Documents', 'Chunks validated'];
let browser;
let pages;

/**
 * SDC and OCP are approved, NEW is a draft. Rajesh is project admin in all of them, Tom is team member in SDC, Elena is
 * reviewer in SDC. Everybody can sign in. runs: how many SDC has, a minute apart, the last one active.
 */
async function siteOf(t, { runs: count = 2 } = {}) {
  const port = await freePort();
  const address = `http://sia.localhost:${port}`; // browsers accept the cookie there without HTTPS
  const sia = await siaOf(t, { address, pages });
  const { create, approve, giveRole, projectId, change, later, runs, person, database, projects, server } = sia;
  change((transaction) => transaction.run('UPDATE user SET password_hash = ?', [HASH]));
  later((Date.now() - sia.now().getTime()) / 60_000 - count); // the clock of this computer, once the runs are there
  create({ customer: 'AISMITH' });
  create({ code: 'OCP', title: OCP });
  create({ code: 'NEW', title: 'Not yet' });
  for (const code of ['SDC', 'OCP']) approve(code);
  for (const code of ['SDC', 'OCP', 'NEW']) giveRole(rajesh, 'project_admin', projectId(code));
  giveRole(tom, 'team_member', projectId('SDC'));
  giveRole(elena, 'sponsor', projectId('SDC'));

  /** What a colleague does meanwhile, by the rules of the service. */
  const activeOf = (code = 'SDC') => runs.listRuns(person(meera), code, { limit: 1 }).active;
  const startRun = (purpose, { by = rajesh, code = 'SDC' } = {}) =>
    runs.startRun(person(by), code, { purpose, replaces: activeOf(code) }, database.change).data.run;
  const versionOf = (run) => runs.getRun(person(meera), 'SDC', run).data.version;
  const activateRun = (run, by = meera) =>
    runs.activateRun(person(by), 'SDC', run, { version: versionOf(run), replaces: activeOf() });
  const deactivateRun = (run, by = meera) => runs.deactivateRun(person(by), 'SDC', run, { version: versionOf(run) });
  const step = (name, by = meera) => {
    const { version } = projects.getProject(person(by), 'SDC').data;
    return projects[`${name}Project`](person(by, 'Platform admin'), 'SDC', { version });
  };
  for (let number = 1; number <= count; number += 1) {
    startRun(`Attempt ${number}`);
    later(1);
  }

  await server.listen({ port, host: '127.0.0.1' });
  const page = await browser.newPage(t);
  /** The same tools for each tab. */
  const toolsFor = (tab) => {
    const { read, until, type, press, open } = tab;
    const titled = (title) => until(`document.querySelector('h1')?.textContent === '${title}'`);
    const text = (selector) => read(`document.querySelector('${selector}')?.textContent.replace(/\\s+/g, ' ').trim()`);
    const texts = (selector) =>
      read(`[...document.querySelectorAll('${selector}')].map((one) => one.textContent.replace(/\\s+/g, ' ').trim())`);
    const ready = () => until("document.querySelector('.skel') === null");
    const signIn = async (id, title = 'Runs') => {
      await type('email', EMAILS.get(id));
      await type('password', PASSWORD);
      await press('Enter');
      await titled(title);
      await ready();
    };
    const signedIn = async (id, { title, part = '' } = {}) => {
      await open(`${address}/${part}`);
      await signIn(id, title);
    };
    const goTo = async (hash) => {
      await read(`location.hash = '${hash}'`);
      if (hash !== '#/') await until(`location.hash === '${hash}'`); // that one becomes the first page at once
    };
    /** The cells of a row, without the box for comparing. */
    const cellsOf = (row) => texts(`tbody tr:nth-child(${row}) td:not(:has([data-pick]))`);
    /** The rows once they are these: run, purpose, status. */
    const listed = (...wanted) =>
      until(
        `JSON.stringify([...document.querySelectorAll('tbody tr')].map((row) => [...row.cells].filter((one) => !one.querySelector('[data-pick]')).slice(0, 3).map((one) => one.textContent.trim()))) === ${JSON.stringify(JSON.stringify(wanted))}`,
      );
    const choose = (title) =>
      read(
        `{ const one = document.querySelector('#project'); one.focus(); one.value = [...one.options].find((option) => option.text === '${title}').value; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
      );
    /** The name of the project that the selector shows. */
    const chosen = () => read("document.querySelector('#project').selectedOptions[0].text");
    const isChosen = (title) => until(`document.querySelector('#project')?.selectedOptions[0].text === '${title}'`);
    const options = () => texts('#project option');
    const menu = () => texts('.side a .t');
    const pressSwitch = (name, run) => read(`document.querySelector('[data-switch=${name}][data-run=${run}]').click()`);
    const confirm = () => read("document.querySelector('dialog form .row button:not([data-cancel])').click()");
    const more = {
      titled,
      text,
      texts,
      ready,
      signIn,
      signedIn,
      goTo,
      cellsOf,
      listed,
      choose,
      chosen,
      isChosen,
      options,
    };
    const tools = toolsOf({ ...tab, texts });
    return { ...tab, ...tools, ...more, menu, pressSwitch, confirm };
  };
  const doing = { startRun, activateRun, deactivateRun, step, activeOf };
  const openTab = async () => toolsFor(await page.openTab());
  return { ...sia, ...toolsFor(page), ...doing, openTab, address };
}

const ACTIVE = '●Active';
const INACTIVE = '○Inactive';
const TWO = [
  ['RUN-002', 'Attempt 2', ACTIVE],
  ['RUN-001', 'Attempt 1', INACTIVE],
];
/** The runs of a project in the database: [number, purpose, is_active]. */
const inDatabase = ({ database, projectId }, code = 'SDC') =>
  database
    .all('SELECT number, purpose, is_active FROM run WHERE project_id = ? ORDER BY number', [projectId(code)])
    .map((row) => Object.values(row));

const tests = [
  [
    'RUN-02, BR-RUN-01, BR-RUN-02: Runs is the first page, with every run of the project, the newest first',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, texts, text, read, menu, chosen, change, projectId, open, address, ready } = site;
      await signedIn(rajesh);
      assert.equal(await read('location.hash'), RUNS);
      await listed(...TWO);
      assert.deepEqual(await texts('th'), ['Select to compare', ...COLUMNS, 'Actions']);
      assert.deepEqual(await texts('.crumb li'), ['Work', SDC, 'Runs']);
      assert.deepEqual(await menu(), [
        'Runs',
        'Section review',
        'Usage',
        'Vision canvas',
        'Expectations',
        'Journeys and screens',
        'Project setup',
        'Calls by SIA',
        'Model prices',
        'Templates',
        'Compliance packs',
        'Your account',
      ]);
      assert.equal(await text('.side [aria-current] .t'), 'Runs');
      assert.equal(await chosen(), SDC);
      const [started, documents, validated] = (await site.cellsOf(1)).slice(3);
      assert.match(started, /^(today|yesterday), \d\d:\d\d$/);
      assert.deepEqual([documents, validated], ['0', 'None yet']);
      const links = "[...document.querySelectorAll('tbody a')].map((one) => one.getAttribute('href'))";
      assert.deepEqual(await read(links), [`${RUNS}/RUN-002`, `${RUNS}/RUN-001`]);
      assert.deepEqual(await texts('#view button'), [
        'Compare',
        'New run',
        'Deactivate RUN-002',
        'Activate RUN-001',
        'Delete RUN-001',
      ]);
      assert.equal(await text('[data-notices]'), undefined);
      assert.equal(await text('[data-why]'), 'An active run cannot be deleted.');

      // Documents and chunks are counted by the server.
      change((transaction) => {
        const org = "(SELECT org_id FROM project WHERE code = 'SDC')";
        transaction.run(
          `INSERT INTO document (org_id, run_id, code, stage, type, title, position, created_at, changed_at)
           SELECT ${org}, id, 'SDC-VISION-001', 0, 'vision', 'Vision', 1, 'x', 'x' FROM run WHERE number = 2 AND project_id = ?`,
          [projectId('SDC')],
        );
        for (const [index, status] of ['validated', 'validated', 'draft'].entries())
          transaction.run(
            `INSERT INTO document_chunk (org_id, document_id, code, title, position, status, created_at, changed_at)
             VALUES (${org}, 1, ?, 'Part', ?, ?, 'x', 'x')`,
            ['ABC'[index], index + 1, status],
          );
      });
      await open(`${address}/`);
      await ready();
      assert.deepEqual((await site.cellsOf(1)).slice(4, 6), ['1', '2 of 3']);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'BR-RUN-01, BR-RUN-06, BR-PRJ-10: the page counts what was saved, and starting and activating a run leaves the files of the others alone',
    async (t) => {
      const site = await siteOf(t, { runs: 1 });
      const { signedIn, listed, click, type, confirm, said, pressSwitch, inside, change, runJobs, projectId } = site;
      const { save, set } = stageOf(site);
      const output = inside('sdc', 'sia');
      mkdirSync(output, { recursive: true });
      change((transaction) =>
        transaction.run('UPDATE project_revision SET output_folder = ? WHERE project_id = ?', [
          output,
          projectId('SDC'),
        ]),
      );
      const numbers = async (row) => (await site.cellsOf(row)).slice(4, 6);
      save('A', 'First');
      save('B', 'Second');
      set('A', 'validated');
      await runJobs();
      const first = treeOf(output);
      assert.ok(first['runs/RUN-001/SDC-VISION-001-r0.1.md'].includes('First'));
      await signedIn(rajesh);
      assert.deepEqual(await numbers(1), ['1', '1 of 3']);

      await click('[data-new]');
      await type('purpose', 'Another approach');
      await confirm();
      await said('RUN-002 started.');
      await listed(['RUN-002', 'Another approach', ACTIVE], ['RUN-001', 'Attempt 1', INACTIVE]);
      assert.deepEqual(
        [await numbers(1), await numbers(2)],
        [
          ['0', 'None yet'],
          ['1', '1 of 3'],
        ],
      ); // RULE-RUN-04
      save('A', 'Elsewhere', { run: 'RUN-002' });
      await runJobs();
      const both = treeOf(output);
      assert.ok(both['runs/RUN-002/SDC-VISION-001-r0.1.md'].includes('Elsewhere'));
      for (const [path, content] of Object.entries(first)) assert.equal(both[path], content, path);

      await pressSwitch('activate', 'RUN-001');
      await confirm();
      await listed(['RUN-002', 'Another approach', INACTIVE], ['RUN-001', 'Attempt 1', ACTIVE]);
      assert.deepEqual(
        [await numbers(1), await numbers(2)],
        [
          ['1', '0 of 3'],
          ['1', '1 of 3'],
        ],
      );
      await runJobs();
      assert.deepEqual(treeOf(output), both);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'RUN-01, BR-RUN-03, RULE-RUN-06: a new run takes the place of the active one, with the keyboard, and Esc starts nothing',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, read, press, inDialog, noDialog, type, said, text } = site;
      await signedIn(rajesh);
      await read("document.querySelector('[data-new]').focus()");
      await press('Enter');
      await inDialog('RUN-002 is active and will be deactivated. Nothing in it is lost.');
      assert.equal(await read('document.activeElement.name'), 'purpose');
      await type('purpose', 'With shorter journeys');
      await press('Escape');
      await noDialog();
      assert.equal(inDatabase(site).length, 2);
      await press('Enter');
      await inDialog('What is this run for?');
      assert.equal(await site.typedIn('purpose'), 'With shorter journeys'); // it is there again
      await read("document.querySelector('[name=purpose]').focus()");
      await press('Enter');
      await said('RUN-003 started.');
      await listed(['RUN-003', 'With shorter journeys', ACTIVE], ['RUN-002', 'Attempt 2', INACTIVE], TWO[1]);
      assert.deepEqual(
        inDatabase(site).map(([, , isActive]) => isActive),
        [0, 0, 1],
      );
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      await read("document.querySelector('[data-new]').click()");
      await inDialog('RUN-003 is active');
      assert.equal(await site.typedIn('purpose'), '');
      assert.equal(await text('[data-problem]'), undefined);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'BR-RUN-02, RULE-RUN-02: a run without a purpose is refused at its field, and longer than 200 characters cannot be typed',
    async (t) => {
      const site = await siteOf(t, { runs: 0 });
      const { signedIn, read, inDialog, until, type, confirm, said, text, listed } = site;
      await signedIn(rajesh);
      assert.equal(await text('.state h2'), 'No runs yet');
      assert.equal(
        await text('.state p'),
        'Start a run and say what it is for. Its documents, reviews and activity are kept together.',
      );
      assert.equal(await read("document.querySelectorAll('[data-new]').length"), 1);
      await read("document.querySelector('[data-new]').click()");
      await inDialog('The run starts empty, with the configuration of now.');
      assert.equal(await read("document.querySelector('dialog').textContent.includes('is active')"), false);
      for (const wrong of ['', '   ']) {
        await type('purpose', wrong);
        await confirm();
        await until("document.querySelector('#purpose-hint').textContent === 'Say what the run is for.'");
        assert.equal(await read("document.querySelector('#purpose').getAttribute('aria-invalid')"), 'true');
      }
      assert.equal(await read("document.querySelector('#purpose').maxLength"), 200);
      assert.deepEqual(inDatabase(site), []);
      await type('purpose', 'x'.repeat(200));
      await confirm();
      await said('RUN-001 started.');
      await listed(['RUN-001', 'x'.repeat(200), ACTIVE]);
    },
  ],
  [
    'RUN-08, RUN-09, BR-RUN-04, BR-RUN-05, RULE-RUN-06: a run is deactivated and activated after a question',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, pressSwitch, inDialog, confirm, said, text, texts, noDialog, click, activeOf } = site;
      await signedIn(rajesh);
      await pressSwitch('activate', 'RUN-001');
      await inDialog('Activate RUN-001?');
      assert.equal(
        await text('dialog p'),
        'RUN-002 is active and will be deactivated. Nothing in it is lost. The team then saves into RUN-001.',
      );
      await click('[data-cancel]');
      await noDialog();
      assert.equal(activeOf(), 'RUN-002');
      await pressSwitch('activate', 'RUN-001');
      await confirm();
      await said('RUN-001 activated.');
      await listed(['RUN-002', 'Attempt 2', INACTIVE], ['RUN-001', 'Attempt 1', ACTIVE]);
      assert.equal(activeOf(), 'RUN-001');

      await pressSwitch('deactivate', 'RUN-001');
      await inDialog('Deactivate RUN-001?');
      await inDialog('nothing can be saved until a run is active again');
      await confirm();
      await said('RUN-001 deactivated.');
      await listed(['RUN-002', 'Attempt 2', INACTIVE], ['RUN-001', 'Attempt 1', INACTIVE]);
      assert.equal(activeOf(), null);
      assert.ok((await text('[data-notices]')).startsWith(NONE_ACTIVE));
      assert.deepEqual(await texts('#view button'), [
        ...['Compare', 'New run', 'Activate RUN-002', 'Delete RUN-002', 'Activate RUN-001', 'Delete RUN-001'],
      ]);

      await pressSwitch('activate', 'RUN-002');
      await inDialog('Activate RUN-002?');
      assert.equal(await text('dialog p'), 'The team then saves into RUN-002.');
      await confirm();
      await listed(...TWO);
      assert.equal(await text('[data-notices]'), undefined);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'RULE-RUN-09, BR-RUN-03: when somebody else was faster, nothing is done, and the page says who, what and when',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, pressSwitch, confirm, until, text, activateRun, deactivateRun, noDialog, read } = site;
      await signedIn(rajesh);
      activateRun('RUN-001');
      await pressSwitch('deactivate', 'RUN-002');
      await confirm();
      const now = [
        ['RUN-002', 'Attempt 2', INACTIVE],
        ['RUN-001', 'Attempt 1', ACTIVE],
      ];
      await listed(...now);
      await noDialog();
      const problem =
        /^Meera Shah deactivated RUN-002 in the meantime, so nothing was done\. That was (today|yesterday), \d\d:\d\d\.$/;
      assert.match(await text('[role=alert][data-problem]'), problem);
      assert.equal(await text('#message'), '');
      assert.deepEqual(
        site.entries().filter(({ action, user_name: name }) => action.startsWith('run_') && name === 'Meera Shah')
          .length,
        2,
      );

      // The question named RUN-001 as the one to replace, and it is not active any more.
      deactivateRun('RUN-001');
      await pressSwitch('activate', 'RUN-002');
      await confirm();
      await until("document.querySelector('[data-problem]')?.textContent.includes('deactivated RUN-001')");
      await listed(now[0], ['RUN-001', 'Attempt 1', INACTIVE]);
      assert.deepEqual(
        inDatabase(site).map(([, , isActive]) => isActive),
        [0, 0],
      );
      assert.equal(await read("document.querySelector('[data-notices]') !== null"), true);
    },
  ],
  [
    'RULE-RUN-09: after a conflict the purpose stays in "New run", and it says what is replaced now',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, inDialog, type, confirm, startRun, typedIn, said, click, text, read } = site;
      await signedIn(rajesh);
      await click('[data-new]');
      await type('purpose', 'Mine');
      startRun('Faster', { by: meera });
      await confirm();
      await inDialog('Meera Shah started RUN-003 in the meantime, so nothing was done. That was');
      await inDialog('RUN-003 is active and will be deactivated.');
      assert.equal(
        await text('dialog [data-about]'),
        'The run starts empty, with the configuration of now. RUN-003 is active and will be deactivated. Nothing in it is lost.',
      );
      assert.equal(await typedIn('purpose'), 'Mine');
      assert.equal(inDatabase(site).length, 3);
      const faster = ['RUN-003', 'Faster', ACTIVE];
      await listed(faster, ['RUN-002', 'Attempt 2', INACTIVE], TWO[1]); // behind the question
      assert.equal(await read("document.querySelector('dialog').contains(document.activeElement)"), true);
      await confirm();
      await said('RUN-004 started.');
      await listed(
        ['RUN-004', 'Mine', ACTIVE],
        ['RUN-003', 'Faster', INACTIVE],
        ['RUN-002', 'Attempt 2', INACTIVE],
        TWO[1],
      );
    },
  ],
  [
    'S03-5, S11-6: when an answer is lost, the same again starts no second run, and closing shows what is there',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, inDialog, type, confirm, loseAnswer, said, click, pressSwitch, activeOf } = site;
      const { read, until } = site;
      await signedIn(rajesh);
      await click('[data-new]');
      await type('purpose', 'Once');
      await loseAnswer('POST');
      await confirm();
      await inDialog('The server did not answer.');
      await confirm();
      await said('RUN-003 started.');
      const three = [['RUN-003', 'Once', ACTIVE], ['RUN-002', 'Attempt 2', INACTIVE], TWO[1]];
      await listed(...three);
      assert.equal(inDatabase(site).length, 3);

      // With another purpose it is another run, and the person is told that the first one is there.
      await click('[data-new]');
      await type('purpose', 'First');
      await loseAnswer('POST');
      await confirm();
      await inDialog('The server did not answer.');
      await type('purpose', 'Second');
      await confirm();
      await inDialog('This run was started already, before you changed its purpose.');
      await inDialog('RUN-004 is active and will be deactivated.');
      // The runs of now are behind the question already, so closing it loads nothing and no button goes away.
      const loads = () =>
        read("performance.getEntriesByType('resource').filter(({ name }) => name.includes('/runs?limit=')).length");
      const before = await loads();
      await click('[data-cancel]');
      await until("document.activeElement.tagName === 'H1'");
      assert.equal(await loads(), before);
      await listed(['RUN-004', 'First', ACTIVE], ['RUN-003', 'Once', INACTIVE], ...three.slice(1));

      await pressSwitch('deactivate', 'RUN-004');
      await loseAnswer('POST');
      await confirm();
      await inDialog('The server did not answer.');
      await click('[data-cancel]');
      await listed(['RUN-004', 'First', INACTIVE], ['RUN-003', 'Once', INACTIVE], ...three.slice(1));
      assert.equal(activeOf(), null);
    },
  ],
  [
    'BR-RUN-13: a team member and a reviewer see the runs without actions, and read who can act',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, texts, text, menu, read, deactivateRun, open, address, ready, step } = site;
      await signedIn(tom);
      await listed(...TWO);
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
      assert.deepEqual(await texts('th'), ['Select to compare', ...COLUMNS]);
      assert.deepEqual(await texts('#view button'), ['Compare']);
      const why = ['start', 'activate or deactivate', 'delete'].map((what) => `Ask a project admin to ${what} a run.`);
      assert.equal(await text('[data-why]'), why.join(' '));
      deactivateRun('RUN-002');
      await open(`${address}/`);
      await ready();
      assert.ok((await text('[data-notices]')).startsWith(NONE_ACTIVE));
      // While the project is archived a project admin could not help either.
      step('archive');
      await open(`${address}/${RUNS}`);
      await ready();
      assert.equal(await text('[data-why]'), 'The project is archived. Restore it first.');

      await read("fetch('/api/v1/session', { method: 'DELETE' })");
      step('restore');
      await open(`${address}/`);
      await site.signIn(elena);
      assert.equal(await read('location.hash'), RUNS);
      assert.deepEqual(await texts('#view button'), ['Compare']);
    },
  ],
  [
    'RULE-RUN-01: a role or an approval that is gone meanwhile stops the action, and the page says why',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, listed, pressSwitch, confirm, text, until, click, type, inDialog, step, change } = site;
      await signedIn(rajesh);
      await click('[data-new]');
      await type('purpose', 'Too late');
      step('archive');
      await confirm();
      await inDialog('The project is archived. Restore it first.');
      assert.equal(inDatabase(site).length, 2);
      await click('[data-cancel]');
      await until("document.querySelector('[data-notices]')?.textContent.startsWith('This project is archived.')");
      await until("document.querySelector('[data-new], [data-switch]') === null");
      step('restore');
      await site.open(`${site.address}/${RUNS}`);
      await listed(['RUN-002', 'Attempt 2', INACTIVE], TWO[1]);
      await pressSwitch('activate', 'RUN-002');
      change((transaction) => {
        transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id = ?', [
          rajesh,
          site.projectId('SDC'),
        ]);
        transaction.run('UPDATE user_role_map SET project_id = ? WHERE user_id = ? AND project_id = ?', [
          site.projectId('SDC'),
          tom,
          site.projectId('SDC'),
        ]);
      });
      await confirm();
      await site.titled('Project not found');
      assert.equal(await text('.state a'), 'Go to the first page');
    },
  ],
  [
    'BR-PRJ-11, RULE-RUN-01: only approved projects can be selected, the choice follows the address and is remembered',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, options, choose, chosen, isChosen, goTo, read, titled, ready, text, open, address } = site;
      site.startRun('In OCP', { code: 'OCP' });
      await signedIn(rajesh);
      assert.deepEqual(await options(), [SDC, OCP]);
      await choose(OCP);
      await site.listed(['RUN-001', 'In OCP', ACTIVE]);
      assert.deepEqual([await read('location.hash'), await chosen()], [RUNS_OF_OCP, OCP]);
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      await goTo('#/setup/NEW'); // a page that belongs to no run keeps the choice
      await titled('Not yet');
      assert.equal(await chosen(), OCP);
      await read('history.back()');
      await titled('Runs');
      await goTo(RUNS);
      await isChosen(SDC);
      await site.listed(...TWO);
      await read('history.back()');
      await isChosen(OCP);
      await open(`${address}/`);
      await ready();
      assert.deepEqual([await read('location.hash'), await chosen()], [RUNS_OF_OCP, OCP]);
      assert.equal(await text('.crumb li:nth-child(2)'), OCP);

      // A project that exists and is not approved, and one that does not exist.
      await goTo('#/projects/NEW/runs');
      await site.until("document.querySelector('.state p')?.textContent === 'The project is not approved yet.'");
      assert.equal(await chosen(), 'Choose a project');
      assert.equal(await read("document.querySelector('[data-new]') === null"), true);
      await goTo('#/projects/NOPE/runs');
      await titled('Project not found');
      await goTo('#/');
      await titled('Runs');
      assert.equal(await chosen(), OCP);
    },
  ],
  [
    'AD-12: the choice belongs to one person, and one that is not approved any more is replaced',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, choose, isChosen, read, open, address, giveRole, projectId, signIn, step, titled, chosen } =
        site;
      giveRole(tom, 'team_member', projectId('OCP'));
      await signedIn(rajesh);
      await choose(OCP);
      await isChosen(OCP);
      await read("fetch('/api/v1/session', { method: 'DELETE' })");
      await open(`${address}/`);
      await signIn(tom);
      assert.equal(await chosen(), SDC); // not the one of Rajesh
      await choose(OCP);
      await isChosen(OCP);
      await choose(SDC);
      await isChosen(SDC);
      step('archive');
      await open(`${address}/`);
      await titled('Runs');
      assert.deepEqual([await read('location.hash'), await site.options()], [RUNS_OF_OCP, [OCP]]);
      // Something else in the store stops nothing.
      for (const wrong of ['7', '{"person":"tom-berg","code":["x"]}', 'null']) {
        await read(`localStorage.setItem('settings', '{"project":${wrong}}')`);
        await open(`${address}/`);
        await titled('Runs');
        assert.equal(await chosen(), OCP);
      }
    },
  ],
  [
    'BR-PRJ-11: the list of projects changes when one is approved or archived, and when the tab is looked at again',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, goTo, options, until, step, click, inDialog, confirm, said, titled, chosen, approve } = site;
      const look = () => site.read("document.dispatchEvent(new Event('visibilitychange'))");
      await site.size(1280); // otherwise the selector is in the drawer
      await signedIn(rajesh, { title: SDC, part: '#/setup/SDC' });
      await site.formThere();
      await click('[data-step=archive]');
      await inDialog('Archive Software');
      await confirm();
      await said(`${SDC} archived.`);
      await until("document.querySelector('[data-step=restore]') !== null");
      await until("document.querySelectorAll('#project option').length === 1");
      assert.deepEqual([await options(), await chosen()], [[OCP], OCP]);
      approve('NEW');
      await site.read("document.querySelector('#project').focus()");
      await look();
      await until("document.querySelectorAll('#project option').length === 2");
      assert.equal(await site.read('document.activeElement.id'), 'project'); // the keyboard keeps its place
      step('restore');
      await goTo('#/projects/NEW/runs'); // opening Runs asks too
      await titled('Runs');
      await until("document.querySelectorAll('#project option').length === 3");
      assert.deepEqual([await options(), await chosen()], [[SDC, OCP, 'Not yet'], 'Not yet']);
    },
  ],
  [
    'S11-6: choosing another project asks when something is not saved, and the selector stays until it is answered',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, choose, chosen, inDialog, click, noDialog, type, read, typedIn, titled } = site;
      await signedIn(rajesh, { title: 'Not yet', part: '#/setup/NEW' });
      await site.formThere();
      await type('title', 'Changed');
      await choose(OCP);
      await inDialog('Leave without saving?');
      assert.equal(await chosen(), SDC);
      await click('[data-cancel]');
      await noDialog();
      assert.deepEqual([await read('location.hash'), await typedIn('title')], ['#/setup/NEW', 'Changed']);
      await choose(OCP);
      await inDialog('Leave without saving?');
      await click('dialog .danger');
      await titled('Runs');
      assert.equal(await chosen(), OCP);
    },
  ],
  [
    'BR-RUN-05, BR-PRJ-11: the runs of an archived project open from its page, only to read, with a notice',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, step, until, click, titled, listed, text, texts, chosen, read, options, approve, setProject } =
        site;
      step('archive');
      await signedIn(rajesh, { title: SDC, part: '#/setup/SDC' });
      await site.formThere();
      // Approved by the helper of the tests, so there is no step, and no link.
      assert.equal(await read(`document.querySelector('a[href="${RUNS}"]') === null`), true);
      site.add('project_approval', {
        ...{ org_id: 2, project_id: site.projectId('SDC'), step: 'approved', created_by: meera },
        revision_id: site.database.get('SELECT id FROM project_revision WHERE project_id = ?', [site.projectId('SDC')])
          .id,
      });
      await site.open(await read('location.href'));
      await until(`document.querySelector('a[href="${RUNS}"]') !== null`);
      assert.equal(await text(`a[href="${RUNS}"]`), 'See its runs');
      await click(`a[href="${RUNS}"]`);
      await titled('Runs');
      await listed(['RUN-002', 'Attempt 2', INACTIVE], TWO[1]);
      assert.equal(
        await text('[data-notices]'),
        'This project is archived. Its runs can be read, and nothing about them changes.',
      );
      assert.deepEqual(await texts('#view button'), ['Compare']);
      assert.deepEqual([await options(), await chosen()], [['Choose a project', OCP], 'Choose a project']);
      assert.deepEqual(await texts('.crumb li'), ['Work', 'SDC', 'Runs']);
      approve('NEW');
      setProject('is_active = 1');
      await site.goTo('#/');
      await titled('Runs');
      assert.equal(await read('location.hash'), RUNS_OF_OCP);
    },
  ],
  [
    'without an approved project an admin gets Project setup, others read that none is approved, and the selector is off',
    async (t) => {
      const site = await siteOf(t, { runs: 0 });
      const { signedIn, setProject, read, menu, text, open, address, signIn, chosen, until, listed, goTo, titled } =
        site;
      for (const code of ['SDC', 'OCP']) setProject("status = 'draft'", code);
      await signedIn(rajesh, { title: 'Project setup' });
      assert.equal(await read('location.hash'), '#/setup');
      const isOff = () => read("document.querySelector('#project').disabled");
      assert.deepEqual([await chosen(), await isOff()], ['No approved project', true]);
      assert.deepEqual(await menu(), [
        'Project setup',
        'Model prices',
        'Templates',
        'Compliance packs',
        'Your account',
      ]);
      await read("fetch('/api/v1/session', { method: 'DELETE' })");
      await open(`${address}/`);
      await signIn(tom, 'No approved project');
      assert.equal(await text('.state h2'), 'No project is approved yet');
      assert.deepEqual([await isOff(), await menu()], [true, ['Model prices', 'Compliance packs', 'Your account']]);
      // As soon as one is approved, Runs is the first page, without a reload, in the same place of the history.
      const { place } = await read('history.state');
      setProject("status = 'approved'", 'SDC');
      await read("document.dispatchEvent(new Event('visibilitychange'))");
      await titled('Runs');
      await until("document.querySelector('.state h2')?.textContent === 'No runs yet'");
      assert.equal(await text('.state p'), 'Ask a project admin to start a run.');
      assert.equal(await isOff(), false);
      assert.deepEqual(
        [await read('history.state.place'), await read('document.activeElement.tagName')],
        [place, 'H1'],
      );
      await listed();
      await goTo('#/no-project');
      await titled('Page not found');
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'S11-7: with the arrow keys the selector goes through all projects, and opens one only with Enter',
    async (t) => {
      const site = await siteOf(t, { runs: 0 });
      const { signedIn, approve, read, press, chosen, until, text, isChosen } = site;
      approve('NEW');
      await signedIn(rajesh);
      const names = [SDC, OCP, 'Not yet'];
      assert.deepEqual(await site.options(), names);
      await site.size(1280); // on a narrow one the selector is in the closed drawer
      const focus = () => read("document.querySelector('#project').focus()");
      await focus();
      for (const name of names.slice(1)) {
        await press('ArrowDown');
        await isChosen(name);
        assert.deepEqual([await read('location.hash'), await text('[data-enter]')], [RUNS, 'Press Enter to open it.']);
      }
      // Going on without Enter opens nothing, and the list says again where the person is.
      await press('Tab');
      await isChosen(SDC);
      assert.deepEqual([await read('location.hash'), await text('[data-enter]')], [RUNS, '']);
      await focus();
      await press('ArrowDown');
      await press('ArrowDown');
      await press('Enter');
      await until("location.hash === '#/projects/NEW/runs'");
      await isChosen('Not yet');
      assert.equal(await chosen(), 'Not yet');
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'S11-5: loading, load error and trying again, and SIA says so when the projects cannot be loaded',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, goTo, titled, read, until, listed, open, address, server } = site;
      await signedIn(rajesh);
      await goTo('#/account');
      await titled('Your account');
      await until("document.querySelector('.kv') !== null");
      await read(
        '{ window.real = window.fetch; window.fails = []; window.fetch = () => new Promise((_done, failed) => { window.fails.push(failed); }); }',
      );
      await goTo(RUNS);
      await titled('Runs');
      assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
      await read("for (const fail of window.fails) fail(new TypeError('gone'))");
      await until(
        "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
      );
      await read('{ window.fetch = window.real; document.querySelector("[data-again]").click(); }');
      await listed(...TWO);
      let isBroken = true;
      const { listProjects } = site.projects;
      site.projects.listProjects = (...given) => {
        if (isBroken) throw new Error('broken');
        return listProjects(...given);
      };
      await open(`${address}/`);
      await titled('SIA could not be loaded');
      isBroken = false;
      await read("document.querySelector('.note a').click()");
      await listed(...TWO);
      assert.ok(server);
    },
  ],
  [
    'S03-7: with more runs than the page can show it says so',
    async (t) => {
      const site = await siteOf(t, { runs: 1 });
      const { signedIn, change, text, read } = site;
      change((transaction) =>
        transaction.run(
          `WITH RECURSIVE n (i) AS (SELECT 2 UNION ALL SELECT i + 1 FROM n WHERE i < 501)
           INSERT INTO run (org_id, project_id, number, purpose, is_active, created_at, changed_at)
           SELECT 1, ?, i, 'Attempt', 0, '2026-12-27T10:00:00Z', 'x' FROM n`,
          [site.projectId('SDC')],
        ),
      );
      await signedIn(rajesh);
      assert.equal(await read("document.querySelectorAll('tbody tr').length"), 500);
      assert.equal(await text('#view .note'), 'There are more runs than this page can show. The newest 500 are here.');
      assert.equal((await site.cellsOf(1))[0], 'RUN-501');
      await read("document.querySelector('[data-new]').click()");
      await site.inDialog('RUN-001 is active'); // also when its row is not shown
    },
  ],
  [
    'S05-6: script text in a purpose and a title is shown as text',
    async (t) => {
      const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
      const site = await siteOf(t, { runs: 0 });
      site.change((transaction) =>
        transaction.run('UPDATE project_revision SET title = ? WHERE project_id = ?', [SCRIPT, site.projectId('SDC')]),
      );
      site.startRun(SCRIPT);
      await site.signedIn(rajesh);
      await site.listed(['RUN-001', SCRIPT, ACTIVE]);
      assert.equal(await site.chosen(), SCRIPT);
      assert.equal(await site.read("document.querySelector('img') === null"), true);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'S11-6, AD-12: when the session ended the purpose is sent after signing in again, and another person covers the page',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, click, type, confirm, inDialog, press, said, later, until, titled } = site;
      await signedIn(rajesh);
      await click('[data-new]');
      await type('purpose', 'After the break');
      later(61);
      await confirm();
      await inDialog('What is this run for?');
      const asksAgain = "document.querySelector('dialog [name=password]') !== null";
      await until(asksAgain);
      await press('Escape');
      await inDialog('Sign in to continue.');
      await click('[data-cancel]');
      await site.noDialog(); // nothing was done, so nothing is asked again
      await click('[data-new]');
      await confirm();
      await until(asksAgain);
      await type('password', PASSWORD);
      await press('Enter');
      await said('RUN-003 started.');
      await site.signInElsewhere(EMAILS.get(tom));
      await site.read("document.querySelector('[data-new]').click()");
      await type('purpose', 'Of somebody else');
      await confirm();
      await titled('Somebody else is signed in');
      assert.equal(inDatabase(site).length, 3);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and labels of the page and the questions, wide and on a phone, light and dark',
    async (t) => {
      const site = await siteOf(t);
      const { signedIn, read, size, click, inDialog, press, noDialog, startRun, pressSwitch, deactivateRun } = site;
      startRun('W'.repeat(200));
      site.change((transaction) =>
        transaction.run('UPDATE project_revision SET title = ? WHERE project_id = ?', [
          'M'.repeat(80),
          site.projectId('OCP'),
        ]),
      );
      await signedIn(rajesh);
      const look = async (what) => {
        for (const mode of ['light', 'dark']) {
          await read(`document.documentElement.dataset.theme = '${mode}'`);
          const contrast = await read(CONTRAST);
          assert.ok(contrast >= 4.5, `${what} ${mode}: ${contrast}`);
        }
        assert.equal(await read(FITS), true, what);
        const nameless = "[...document.querySelectorAll('input, select')].filter((one) => !one.labels.length)";
        assert.equal(await read(`${nameless}.length`), 0, what);
      };
      for (const width of [1280, 390]) {
        await size(width);
        await look(`page ${width}`);
        await click('[data-new]');
        await inDialog('RUN-003 is active');
        await look(`new run ${width}`);
        await press('Escape');
        await noDialog();
        await pressSwitch('activate', 'RUN-001');
        await inDialog('Activate RUN-001?');
        await look(`activate ${width}`);
        await press('Escape');
        await noDialog();
      }
      // On a phone the selector is in the drawer, which closes with a choice.
      const isOpen = "document.querySelector('#side').checkVisibility()";
      await click('#navbtn');
      assert.equal(await read(isOpen), true);
      await look('the drawer');
      await site.choose('M'.repeat(80));
      await site.until(`location.hash === '${RUNS_OF_OCP}'`);
      await site.ready();
      assert.equal(await read(isOpen), false);
      deactivateRun('RUN-003');
      await site.goTo(RUNS);
      await site.until("document.querySelector('[data-notices]') !== null");
      await look('no active run');
    },
  ],
];

/** name: Edge or Chrome. */
const given = { siteOf, people: { meera, rajesh, tom } };
export const runTests = (name) =>
  browserTests(
    name,
    [...tests, ...runPageTests(given), ...comparePageTests(given), ...deletePageTests(given)],
    (parts) => {
      ({ browser, pages } = parts);
    },
  );
