// The key flow of project setup in a real browser, with SIA as it is started on a server: as a process of its own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Database } from 'node:sqlite';
import { after } from 'node:test';
import { browserTests, CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { buildPages } from '../../00_foundation/02_code/pages.mjs';
import { freePort } from '../../04_user-access/01_tests/pages.mjs';
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { toolsOf } from './project-pages.mjs';

const CODING = resolve(import.meta.dirname, '../..');
const CODE = '00_foundation/02_code/sia';
const MEERA = 'meera@softsmith.example';
const RAJESH = 'rajesh@softsmith.example';
const COMMENT = 'Name who orders.';
let browser;

/**
 * The code and the pages of SIA in a temporary folder, as a build has them. Only the packages are the installed ones: to copy
 * them takes a minute on a computer that checks every new file.
 */
function delivered() {
  const target = mkdtempSync(join(tmpdir(), 'sdlcpipe-flow-'));
  symlinkSync(join(CODING, 'node_modules'), join(target, 'node_modules'), 'junction');
  for (const capability of readdirSync(CODING).filter((name) => /^\d\d_/.test(name)))
    for (const part of ['sia', 'packages']) {
      const from = join(CODING, capability, '02_code', part);
      // Neither the source of the pages, nor pages that somebody has built for a start from the source.
      const filter = (file) => ![join(from, 'browser'), join(from, 'pages')].includes(file);
      if (existsSync(from)) cpSync(from, join(target, capability, '02_code', part), { recursive: true, filter });
    }
  buildPages({ coding: CODING, app: 'sia', target: join(target, CODE, 'pages') });
  return target;
}
function remove(target) {
  unlinkSync(join(target, 'node_modules')); // first, and only the link
  rmSync(target, { recursive: true, force: true, maxRetries: 10 });
}

/** The command that makes the first person. Gives the link, which it shows once. */
async function firstPerson(folder, env) {
  const child = fork(join(folder, 'first-person.mjs'), ['--email', MEERA, '--name', 'Meera Shah'], {
    env: { SystemRoot: process.env.SystemRoot, ...env },
    silent: true,
  });
  let said = '';
  child.stdout.on('data', (data) => {
    said += data;
  });
  assert.equal(await new Promise((done) => child.on('close', done)), 0);
  return /\S+\/link#\/welcome\/\S+/.exec(said)[0];
}

/** Nobody can be invited yet: that comes with 04_user-access. So Rajesh gets account and role here, while SIA is stopped. */
function addRajesh(env) {
  const database = new Database(env.DATABASE_FILE);
  const at = new Date().toISOString().replace(/\.\d+/, '');
  database
    .prepare(`INSERT INTO user (id, org_id, code, name, email, password_hash, created_at, changed_at)
      VALUES (2, 1, 'rajesh-v', 'Rajesh V', ?, ?, ?3, ?3)`)
    .run(RAJESH, cheapHash(PASSWORD), at);
  database
    .prepare(`INSERT INTO user_role_map (org_id, user_id, role_id, project_id, created_at, changed_at)
      SELECT 1, 2, role.id, project.id, ?1, ?1 FROM role, project WHERE role.code = 'project_admin'`)
    .run(at);
  database.close();
}

/** A page of a browser of its own, used only with the keyboard. */
async function personOn(t, { width, mode }) {
  const page = await browser.newPage(t);
  const { read, until, press, type, size, prefers } = page;
  await size(width);
  await prefers(mode);
  const texts = (selector) =>
    read(`[...document.querySelectorAll('${selector}')].map((one) => one.textContent.trim())`);
  const text = (selector) => read(`document.querySelector('${selector}')?.textContent.replace(/\\s+/g, ' ').trim()`);
  const titled = (title) => until(`document.querySelector('h1')?.textContent === '${title}'`);
  const tools = toolsOf({ ...page, texts });
  /** Goes there with Tab, as somebody without a mouse. */
  const reach = async (selector) => {
    await until(`document.querySelector('${selector}') !== null`);
    for (let steps = 0; steps < 150; steps += 1) {
      if (await read(`document.activeElement.matches('${selector}')`)) return;
      await press('Tab');
    }
    assert.fail(`The keyboard does not reach ${selector}`);
  };
  const use = async (selector, key = 'Enter') => {
    await reach(selector);
    await press(key);
  };
  const fill = async (name, value) => {
    await reach(`[name="${name}"]`);
    await type(name, value);
  };
  /** A step with its question, and what the page says afterwards. */
  const step = async (name, question, said) => {
    await until(`document.querySelector('[data-step=${name}]')?.disabled === false`);
    await use(`[data-step=${name}]`);
    await tools.inDialog(question);
    await use('dialog .primary');
    await tools.said(said);
  };
  /** What a person sees on this page: readable, not wider than the window, and light or dark as wanted. */
  const look = async (what) => {
    assert.equal(await read('document.documentElement.dataset.theme'), mode, what);
    const contrast = await read(CONTRAST);
    assert.ok(contrast >= 4.5, `${what}: ${contrast}`);
    assert.equal(await read(FITS), true, what);
  };
  /** On the page that is open, also when it still has to come by itself after signing out. */
  const signIn = async (email, title) => {
    await titled('Sign in to SIA');
    await fill('email', email);
    await fill('password', PASSWORD);
    await press('Enter');
    await titled(title);
  };
  return { ...page, ...tools, texts, text, titled, reach, use, fill, step, look, signIn };
}

async function keyFlow(t, folder, look) {
  const port = await freePort();
  const address = `http://sia.localhost:${port}`; // browsers accept the cookie there without HTTPS
  const env = settings(t, 'sia', { ADDRESS: address, PORT: String(port) });
  const run = () => start('sia', env, [], join(folder, 'start.mjs'));
  const stop = async (sia) => {
    sia.child.send('stop');
    assert.equal(await sia.ended, 0);
  };
  const link = await firstPerson(folder, env);

  // Meera, the first platform admin, chooses a password and keeps an idea with only a title and a code.
  const first = run();
  await first.line('started');
  const meera = await personOn(t, look);
  await meera.open(link);
  await meera.titled('Welcome to SIA');
  await meera.fill('password', PASSWORD);
  await meera.fill('repeated', PASSWORD);
  await meera.press('Enter');
  await meera.titled('Project setup');
  await meera.look('the empty list');
  await meera.use('a[href="#/setup/new"]');
  await meera.titled('New project');
  await meera.fill('title', 'Travel Costs');
  await meera.until("document.querySelector('#code').value === 'TCS'");
  await meera.use('.save button');
  await meera.titled('Travel Costs');
  await meera.formThere();
  assert.deepEqual(meera.problems, []);
  await meera.goTo('about:blank'); // an open page would ask while SIA is stopped
  await stop(first);
  addRajesh(env);

  // Rajesh describes a new application, and SIA suggests code, domain, packs and folders.
  const sia = run();
  await sia.line('started');
  const rajesh = await personOn(t, look);
  await rajesh.open(address);
  await rajesh.signIn(RAJESH, 'Project setup');
  await rajesh.use('a[href="#/setup/new"]');
  await rajesh.titled('New project');
  assert.equal(await rajesh.has('input[type=file]'), false); // RULE-PRJ-12: no folder of the own computer
  await rajesh.fill('title', 'Shop Orders');
  await rajesh.fill('description', 'Customers of the shop put things into a cart.');
  await rajesh.until("document.querySelector('#code').value === 'SOR'");
  await rajesh.use('[data-use]');
  assert.equal(await rajesh.typedIn('primary_domain'), 'retail');
  await rajesh.use('#regions-in', ' ');
  await rajesh.use('#data_types-personal', ' ');
  await rajesh.until("document.querySelector('#packs-dpdp')?.checked && document.querySelector('#packs-wcag').checked");
  await rajesh.fill('customer', 'AISMITH');
  const workspace = realpathSync.native(env.WORKSPACE_DIR);
  const repository = join(workspace, 'aismith', 'shop-orders');
  await rajesh.until(`document.querySelector('[name=repository_folder]').value === ${JSON.stringify(repository)}`);
  await rajesh.use('[data-check]');
  await rajesh.until("document.querySelectorAll('[data-folders] li').length === 2");
  assert.deepEqual(readdirSync(workspace), ['.keep']); // checking creates nothing
  await rajesh.look('the new project');
  await rajesh.use('.save button');
  await rajesh.titled('Shop Orders');
  await rajesh.formThere();
  assert.deepEqual(readdirSync(repository), ['01_mockup', '02_design', '03_coding', 'docs', 'sia']);
  await rajesh.step('send', 'Send Shop Orders for approval?', 'Shop Orders sent for approval.');
  await rajesh.look('in review');

  // Meera is still signed in after the new start. She sends the project back.
  const WAITS = 'document.querySelector(\'.side a[href="#/setup"] .count\')?.textContent';
  await meera.open(`${address}/#/setup`);
  await meera.titled('Project setup');
  await meera.until(`${WAITS} === '1 project waiting for approval'`);
  await meera.look('the list');
  await meera.use('tbody a[href="#/setup/SOR"]');
  await meera.titled('Shop Orders');
  await meera.use('[data-step=send-back]');
  await meera.inDialog('What has to change?');
  await meera.fill('comment', COMMENT);
  await meera.look('the question');
  await meera.use('dialog form .row button:not([data-cancel])');
  await meera.said('Shop Orders sent back.');

  // Rajesh reads why, corrects the project and sends it again.
  await rajesh.open(`${address}/#/setup/SOR`);
  await rajesh.titled('Shop Orders');
  await rajesh.until("document.querySelector('[data-approval]') !== null");
  assert.match(
    await rajesh.text('[data-approval]'),
    /^Sent back by Meera Shah, (today|yesterday), \d\d:\d\d\. Name who orders\.$/,
  );
  await rajesh.look('sent back');
  await rajesh.fill('description', 'Customers of the shop order things.');
  await rajesh.use('[data-save=update]');
  await rajesh.said('Saved in r0.1.');
  await rajesh.step('send', 'Send Shop Orders for approval?', 'Shop Orders sent for approval.');

  // Meera approves, and RAM gets the list.
  const listed = async (number) => {
    const file = `project-list-0000000${number}.json`;
    await sia.line('exchange_written', { file });
    const { projects } = JSON.parse(readFileSync(join(env.EXCHANGE_DIR, 'from-sia', file), 'utf8'));
    return projects.map(({ code, title, status }) => [code, title, status]);
  };
  await meera.open(`${address}/#/setup/SOR`);
  await meera.step('approve', 'r0.1 is locked', 'Shop Orders approved.');
  await meera.until(`${WAITS} === undefined`);
  assert.deepEqual(await listed(1), [['SOR', 'Shop Orders', 'approved']]);
  await meera.look('approved');

  // Rajesh signs out and in again. The folders are still there, and nobody has to choose them again.
  await rajesh.use('.who');
  await rajesh.use('[data-sign-out]');
  await rajesh.signIn(RAJESH, 'Runs'); // the first page, now that a project is approved
  await rajesh.open(`${address}/#/setup`);
  await rajesh.titled('Project setup');
  await rajesh.use('tbody a[href="#/setup/SOR"]');
  await rajesh.titled('Shop Orders');
  await rajesh.formThere();
  assert.equal(await rajesh.typedIn('repository_folder'), repository);

  // A change starts the next revision without another approval, and the approved one can still be read.
  await rajesh.until("document.querySelector('#why')?.textContent.includes('Saving starts r0.2.')");
  await rajesh.fill('title', 'Shop Orders two');
  await rajesh.use('[data-save=update]');
  await rajesh.titled('Shop Orders two');
  await rajesh.said('Saved as r0.2');
  assert.match(await rajesh.text('.head p'), /Approved\s*SOR r0\.2/);
  assert.deepEqual(await listed(2), [['SOR', 'Shop Orders two', 'approved']]);
  await rajesh.use('a[href="#/setup/SOR/revisions"]');
  await rajesh.titled('Revisions of Shop Orders two');
  await rajesh.look('the revisions');
  await rajesh.use('a[href="#/setup/SOR/r0.1"]');
  await rajesh.titled('Shop Orders, r0.1');
  assert.equal(await rajesh.has('.save, [data-step]'), false);
  await rajesh.look('the earlier revision');

  // Archived and restored: the project leaves daily work and comes back as it was.
  await rajesh.use('main a[href="#/setup/SOR"]');
  await rajesh.titled('Shop Orders two');
  await rajesh.step('archive', 'Archive Shop Orders two?', 'Shop Orders two archived.');
  assert.deepEqual(await listed(3), [['SOR', 'Shop Orders two', 'archived']]);
  assert.equal(await rajesh.has('.save'), false);
  await rajesh.look('archived');
  await rajesh.use('[data-step=restore]');
  await rajesh.said('Shop Orders two restored.');
  assert.deepEqual(await listed(4), [['SOR', 'Shop Orders two', 'approved']]);
  assert.deepEqual([rajesh.problems, meera.problems], [[], []]);
  await stop(sia);
  check(t, env, { repository, workspace, link, lines: [...first.lines, ...sia.lines] });
}

/** What is left behind: in the database, in the folders and in the log. */
function check(t, env, { repository, workspace, link, lines }) {
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  t.after(() => database.isOpen && database.close());
  const rows = (sql) =>
    database
      .prepare(sql)
      .all()
      .map((row) => Object.values(row));
  assert.deepEqual(rows('SELECT code, status, is_active, revision FROM project ORDER BY id'), [
    ['TCS', 'draft', 1, 1],
    ['SOR', 'approved', 1, 2],
  ]);
  const ofShop = "project_id = (SELECT id FROM project WHERE code = 'SOR')";
  assert.deepEqual(
    rows(`SELECT number, title, approved_at IS NOT NULL, folders_passed_at IS NOT NULL, repository_folder, output_folder
      FROM project_revision WHERE ${ofShop} ORDER BY number`),
    [
      [1, 'Shop Orders', 1, 1, repository, join(repository, 'sia')],
      [2, 'Shop Orders two', 0, 1, repository, join(repository, 'sia')],
    ],
  );
  assert.deepEqual(rows(`SELECT step, created_by, comment FROM project_approval WHERE ${ofShop} ORDER BY id`), [
    ['sent', 2, ''],
    ['sent_back', 1, COMMENT],
    ['sent', 2, ''],
    ['approved', 1, ''],
  ]);
  const [byRajesh, byMeera] = [
    ['Rajesh V', 'Project admin'],
    ['Meera Shah', 'Platform admin'],
  ];
  assert.deepEqual(rows("SELECT action, user_name, role FROM activity WHERE project_code = 'SOR' ORDER BY id"), [
    ['project_create', ...byRajesh],
    ['user_become_project_admin', ...byRajesh],
    ['project_prepare_folders', ...byRajesh],
    ['project_send', ...byRajesh],
    ['project_send_back', ...byMeera],
    ['project_save', ...byRajesh],
    ['project_send', ...byRajesh],
    ['project_approve', ...byMeera],
    ['project_save', ...byRajesh],
    ['project_archive', ...byRajesh],
    ['project_restore', ...byRajesh],
  ]);
  database.close();
  // SIA has written nothing but the folders themselves.
  assert.deepEqual(
    readdirSync(workspace, { recursive: true, withFileTypes: true })
      .filter((entry) => !entry.isDirectory())
      .map(({ name }) => name),
    ['.keep'],
  );
  const log = JSON.stringify(lines);
  for (const secret of [PASSWORD, link.split('/').at(-1), MEERA, RAJESH, COMMENT, 'aismith', 'Shop Orders'])
    assert.ok(!log.includes(secret), `The log has something that it must not have, ${secret.length} characters long`);
  assert.deepEqual(
    lines.filter(({ level }) => ['warn', 'error'].includes(level)),
    [],
  );
}

/** name: Edge or Chrome. */
export function keyFlowTests(name) {
  let folder;
  after(() => folder && remove(folder)); // of this file: both flows use the folder, and one ends first
  const flow = (look) => (t) => {
    folder ??= delivered(); // the same for both
    return keyFlow(t, join(folder, CODE), look);
  };
  const tests = [
    [
      'S09-3, BR-PRJ-09, BR-PRJ-11, BR-PRJ-13, BR-PRJ-14: the key flow with the keyboard, on a wide screen, light',
      flow({ width: 1280, mode: 'light' }),
    ],
    ['S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark', flow({ width: 390, mode: 'dark' })],
  ];
  return browserTests(name, tests, (parts) => {
    ({ browser } = parts);
  });
}
