// The server of RAM with invented people and its real pages. What SIA published is given by the test, as the contracts say
// it: each answer is checked against its schema. Signing in, rights and routes are the real ones.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { findScripts } from '../../00_foundation/02_code/packages/database.mjs';
import { createLog } from '../../00_foundation/02_code/packages/log.mjs';
import { createServer } from '../../00_foundation/02_code/packages/server.mjs';
import { modulesOf } from '../../00_foundation/02_code/ram/modules.mjs';
import { freePort } from '../../04_user-access/01_tests/pages.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { accessApi } from '../../04_user-access/02_code/ram/server/service.mjs';
import { costCheck } from '../../06_usage/02_code/packages/server/rights.mjs';
import { usageApi } from '../../06_usage/02_code/ram/server/service.mjs';
import { dashboardApi } from '../02_code/ram/server/service.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const CODING = join(ROOT, '03_coding');
const HASH = cheapHash(PASSWORD);

export { PASSWORD };
/** What nobody of a customer may read anywhere: an amount, or a word about it. */
export const TRACE = /\$\s?\d|\btokens?\b|\bcosts?\b|\busage\b|no price|estimated|not measured/i;
export const SCRIPT = '<img src=x onerror="document.title=1">';

/* ---- What the contracts allow ---- */
const CONTRACTS = {
  common: '02_design/00_foundation/05_contracts/common.yaml',
  run: '02_design/02_run/02_contracts/api.yaml',
  shared: '02_design/06_usage/02_contracts/common.yaml',
  usage: '02_design/06_usage/02_contracts/api-ram.yaml',
  dashboard: '02_design/07_dashboard/02_contracts/api.yaml',
};
const documents = readContracts(ROOT);
const ajv = new Ajv({ strict: false });
for (const [id, file] of Object.entries(CONTRACTS)) {
  const whole = Object.entries(CONTRACTS).reduce(
    (all, [name, path]) => all.replaceAll(`../../${path.slice('02_design/'.length)}`, `https://x/${name}`),
    JSON.stringify(documents.get(file)),
  );
  ajv.addSchema({ $id: `https://x/${id}`, ...JSON.parse(whole.replaceAll('"common.yaml#', '"https://x/shared#')) });
}
const schemaOf = (id, name) => ajv.compile({ $ref: `https://x/${id}#/components/schemas/${name}` });
const FITTING = {
  projects: schemaOf('dashboard', 'ProjectsAnswer'),
  overview: schemaOf('dashboard', 'OverviewAnswer'),
  usage: schemaOf('usage', 'PublishedUsageAnswer'),
  sessions: schemaOf('usage', 'SessionsAnswer'),
};
const fitting = (kind, answer) => {
  assert.ok(FITTING[kind](answer), `${kind}: ${JSON.stringify(FITTING[kind].errors)}`);
  return structuredClone(answer);
};

/** An example of a contract: example('07_dashboard', 'readOverview'). */
export const example = (capability, name) =>
  JSON.parse(readFileSync(join(ROOT, `02_design/${capability}/02_contracts/examples/${name}.json`), 'utf8'));

/* ---- Projects and people ---- */
export const PIPE = 'AI SDLC Pipe Platform';
export const CENTER = 'Software Development Center';
const PROJECTS = [
  { id: 1, org_id: 1, code: 'SIARAM', title: PIPE },
  { id: 2, org_id: 2, code: 'SDC', title: CENTER },
];
const AT = '2026-12-27T09:00:00Z';
const AUDIT = { created_at: AT, changed_at: AT };
/** Meera is platform admin. Rajesh of the own company has a role in both projects, Elena of the customer in SDC, Nina in none. */
export const PEOPLE = { meera: 11, rajesh: 12, elena: 13, nina: 14 };
const USERS = [
  [PEOPLE.meera, 1, 'meera-shah', 'Meera Shah'],
  [PEOPLE.rajesh, 1, 'rajesh-v', 'Rajesh V'],
  [PEOPLE.elena, 2, 'elena-rossi', 'Elena Rossi'],
  [PEOPLE.nina, 1, 'nina-park', 'Nina Park'],
];
const ROLES = [
  [PEOPLE.meera, 1, 'platform_admin', null],
  [PEOPLE.rajesh, 1, 'project_admin', 1],
  [PEOPLE.rajesh, 1, 'project_admin', 2],
  [PEOPLE.elena, 2, 'stakeholder', 2],
];
const emailOf = (id) => `${USERS.find(([one]) => one === id)[2]}@softsmith.example`;

const overviewOf = ({ code, title }) => {
  const { data, notices } = example('07_dashboard', 'readOverview');
  return { data: { ...data, project: code, title }, notices };
};

/** What RAM knows at first: both projects, each with the publish of the examples. */
const atFirst = () => ({
  projects: PROJECTS.map(({ code }) => code),
  notices: [], // of the list of projects
  overview: Object.fromEntries(PROJECTS.map((one) => [one.code, overviewOf(one)])),
  usage: Object.fromEntries(PROJECTS.map(({ code }) => [code, example('06_usage', 'readPublishedUsage')])),
  sessions: () => example('06_usage', 'listUsageSessions'), // (code, page)
});

/** Puts what a test gives in the place of what the services find. Who may see it is still asked of the real access service. */
function answerWith({ access, dashboard, usage }, now) {
  const requireCost = costCheck(access);
  const isThere = (code) => now().projects.includes(code);
  const projectOf = (code) => PROJECTS.find((one) => one.code === code);
  Object.assign(dashboard, {
    findProject: (code) => (isThere(code) ? projectOf(code) : undefined),
    projectWithId: (id) => PROJECTS.find((one) => one.id === id),
    projectsOfCustomer: (org) => PROJECTS.filter((one) => one.org_id === org).map(({ id }) => id),
    listShownProjects(person) {
      const ids = access.projectsOf(person.id, 'overview.read');
      const mine = PROJECTS.filter(({ id, code }) => isThere(code) && (ids === 'all' || ids.includes(id)));
      const data = mine.map(({ code }) => ({ project: code, title: now().overview[code].data.title }));
      return fitting('projects', { data, notices: now().notices });
    },
    readOverview: (code) => fitting('overview', now().overview[code]),
  });
  Object.assign(usage, {
    readPublishedUsage(person, code) {
      requireCost(person, projectOf(code));
      return fitting('usage', now().usage[code]);
    },
    listUsageSessions(person, code, { page }) {
      requireCost(person, projectOf(code));
      return fitting('sessions', now().sessions(code, page));
    },
  });
}

/**
 * The server, and a page of the browser. tools: { browser, pages }, of browserTests. shown: what differs from atFirst.
 * isEmpty: an installation in which nobody is yet.
 */
export async function siteOf(t, { browser, pages }, { shown = {}, isEmpty = false } = {}) {
  let known = { ...atFirst(), ...shown };
  let ahead = 0; // minutes
  // The clock of this computer, because the pages say "today" by it.
  const now = () => new Date(Date.now() + ahead * 60_000);
  const at = installation(t, now().toISOString());
  const database = await at.open({ app: 'ram', file: join(at.root, 'ram.db'), scripts: scriptsOfRam });
  const port = await freePort();
  const address = `http://ram.localhost:${port}`; // browsers accept the cookie there without HTTPS
  const settings = { ADDRESS: address, OWN_COMPANY: 'SOFTSMITH' };
  const lines = [];
  const log = createLog({ write: (line) => lines.push(line), now });
  const modules = modulesOf({ database, now, settings, log });
  const { access, dashboard, usage } = modules;
  answerWith(modules, () => known);
  if (!isEmpty)
    database.housekeeping((transaction) => {
      const organizations = [
        { id: 1, org_id: 1, code: 'softsmith', name: 'SOFTSMITH', is_platform_owner: 1 },
        { id: 2, org_id: 2, code: 'aismith', name: 'AISMITH' },
      ];
      for (const row of organizations) insert(transaction, 'organization', { ...row, ...AUDIT });
    });
  const features = access.saveFeatures();
  if (!isEmpty)
    database.housekeeping((transaction) => {
      for (const [id, org_id, code, name] of USERS)
        insert(transaction, 'user', {
          ...{ id, org_id, code, name, email: emailOf(id), password_hash: HASH },
          ...AUDIT,
        });
      for (const [user_id, org_id, role, project_id] of ROLES) {
        const { id: role_id } = transaction.get('SELECT id FROM role WHERE code = ?', [role]);
        insert(transaction, 'user_role_map', { user_id, org_id, role_id, project_id, ...AUDIT });
      }
    });
  const server = createServer({
    ...{ log, health: {}, address, pages, check: access.check, features, database, now },
    apis: [accessApi(access), dashboardApi(dashboard), usageApi(usage)],
  });
  t.after(() => server.close());
  await server.listen({ port, host: '127.0.0.1' });
  const page = await browser.newPage(t);
  await page.size(1280); // on a narrow one the menu and the selector are in a closed drawer
  const show = (more) => {
    known = { ...known, ...more };
  };
  const later = (minutes) => {
    ahead += minutes;
  };
  const tools = toolsFor(page, address);
  const openTab = async () => toolsFor(await page.openTab(), address);
  return { ...tools, openTab, address, access, database, server, lines, show, later, known: () => known };
}
const scriptsOfRam = findScripts({ root: CODING, app: 'ram' });

/** What a test does on a page. */
function toolsFor(page, address) {
  const { read, until, type, press, open, size } = page;
  const flat = "replace(/\\s+/g, ' ').trim()";
  const text = (selector) => read(`document.querySelector('${selector}')?.textContent.${flat}`);
  const texts = (selector) =>
    read(`[...document.querySelectorAll('${selector}')].map((one) => one.textContent.${flat})`);
  const has = (selector) => read(`document.querySelector('${selector}') !== null`);
  const titled = (title) => until(`document.querySelector('h1')?.textContent === '${title}'`);
  const ready = () => until("document.querySelector('.skel') === null");
  const click = (selector, index = 0) => read(`document.querySelectorAll('${selector}')[${index}].click()`);
  const goTo = (hash) => read(`location.hash = '${hash}'`);
  const goOn = async (hash, title) => {
    await goTo(hash);
    await titled(title);
    await ready();
  };
  const signIn = async (id, title) => {
    await type('email', emailOf(id));
    await type('password', PASSWORD);
    await press('Enter');
    await titled(title);
    await ready();
  };
  /** From the beginning. part: the part of the address after "#". */
  const signedIn = async (id, title, part = '') => {
    await open(`${address}/${part}`);
    await signIn(id, title);
  };
  /** Somebody comes back to this tab. */
  const comeBack = () => read("document.dispatchEvent(new Event('visibilitychange'))");
  const focus = () => read('document.activeElement.id || document.activeElement.tagName');
  /** Contrast, width and names of the fields, wide and on a phone, light and dark (S09-6). */
  const lookAt = async (what) => {
    for (const width of [1280, 390]) {
      await size(width);
      for (const mode of ['light', 'dark']) {
        await read(`document.documentElement.dataset.theme = '${mode}'`);
        const contrast = await read(CONTRAST);
        assert.ok(contrast >= 4.5, `${what} ${width} ${mode}: ${contrast}`);
      }
      assert.equal(await read(FITS), true, `${what} ${width}`);
      const nameless =
        "[...document.querySelectorAll('input:not([aria-hidden]), select, textarea')].filter((one) => !one.labels?.length && !one.getAttribute('aria-label')).length";
      assert.equal(await read(nameless), 0, `${what} ${width}`);
      const broken =
        "[...document.querySelectorAll('td.oneline')].filter((one) => getComputedStyle(one).whiteSpace !== 'nowrap').length";
      assert.equal(await read(broken), 0, `${what} ${width}`);
    }
    await size(1280);
  };
  const tools = { text, texts, has, titled, ready, click, goTo, goOn, signIn, signedIn, comeBack, focus, lookAt };
  return { ...page, ...tools };
}
