// What the key flows of the capabilities share: SIA as it is started on a server, as a process of its own, and people who
// use it only with the keyboard.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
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
export const MEERA = 'meera@softsmith.example';
export const RAJESH = 'rajesh@softsmith.example';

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
export async function firstPerson(folder, env) {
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
export function addRajesh(env) {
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

/** A page of its own, used only with the keyboard. browser: of flowTests. */
export async function personOn(t, browser, { width, mode }) {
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

/** An installation of its own. folder: with the start of SIA. Gives its settings, and what starts and stops SIA. */
export async function installationOf(t, folder) {
  const port = await freePort();
  const address = `http://sia.localhost:${port}`; // browsers accept the cookie there without HTTPS
  const env = settings(t, 'sia', { ADDRESS: address, PORT: String(port) });
  const run = () => start('sia', env, [], join(folder, 'start.mjs'));
  const stop = async (sia) => {
    sia.child.send('stop');
    assert.equal(await sia.ended, 0);
  };
  return { address, env, run, stop };
}

/**
 * One key flow on a wide screen in light and on a phone in dark. name: Edge or Chrome. titles: of the two tests.
 * keyFlow(t, { browser, folder, look }): folder: with the start of SIA. look: for personOn.
 */
export function flowTests(name, titles, keyFlow) {
  let folder;
  let browser;
  after(() => folder && remove(folder)); // of this file: both flows use the folder, and one ends first
  const flow = (look) => (t) => {
    folder ??= delivered(); // the same for both
    return keyFlow(t, { browser, folder: join(folder, CODE), look });
  };
  const looks = [
    { width: 1280, mode: 'light' },
    { width: 390, mode: 'dark' },
  ];
  const tests = titles.map((title, index) => [title, flow(looks[index])]);
  return browserTests(name, tests, (parts) => {
    ({ browser } = parts);
  });
}
