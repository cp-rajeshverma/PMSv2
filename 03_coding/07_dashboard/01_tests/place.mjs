// RAM with its real modules, a folder in which the test publishes as SIA does, and requests through the API. All invented.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { folderWith } from '../../00_foundation/01_tests/folder.mjs';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { findScripts, timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { createExchange } from '../../00_foundation/02_code/packages/exchange.mjs';
import { createServer } from '../../00_foundation/02_code/packages/server.mjs';
import { modulesOf } from '../../00_foundation/02_code/ram/modules.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';
import { hashOf } from '../../04_user-access/01_tests/site.mjs';
import { accessApi } from '../../04_user-access/02_code/ram/server/service.mjs';
import { usageApi } from '../../06_usage/02_code/ram/server/service.mjs';
import { dashboardApi } from '../02_code/ram/server/service.mjs';

const CODING = resolve(import.meta.dirname, '../..');
export const ROOT = resolve(CODING, '..');
const design = (name) => JSON.parse(readFileSync(join(ROOT, '02_design', name), 'utf8'));
/** An example of a contract, for example example('07_dashboard', 'readOverview'). */
export const example = (capability, name) => design(`${capability}/02_contracts/examples/${name}.json`);
/** As the design has them, and not the copies next to the code. */
const LIST = { 1: design('01_project/02_contracts/project-list.schema.json') };
const RUN = { 1: design('02_run/02_contracts/published-run.schema.json') };
export const scriptsOf = () => findScripts({ root: CODING, app: 'ram' });

/* ---- The contracts: every answer has to fit ---- */
const CONTRACTS = {
  common: '02_design/00_foundation/05_contracts/common.yaml',
  run: '02_design/02_run/02_contracts/api.yaml',
  dashboard: '02_design/07_dashboard/02_contracts/api.yaml',
  shared: '02_design/06_usage/02_contracts/common.yaml',
  usage: '02_design/06_usage/02_contracts/api-ram.yaml',
};
const documents = readContracts(ROOT);
const ajv = new Ajv({ strict: false });
for (const [id, file] of Object.entries(CONTRACTS)) {
  const text = Object.entries(CONTRACTS)
    .reduce(
      (all, [name, path]) => all.replaceAll(`../../${path.slice('02_design/'.length)}`, `https://x/${name}`),
      JSON.stringify(documents.get(file)),
    )
    .replaceAll('"common.yaml#', '"https://x/shared#');
  ajv.addSchema({ $id: `https://x/${id}`, ...JSON.parse(text) });
}
const schemaOf = (contract, name) => ajv.compile({ $ref: `https://x/${contract}#/components/schemas/${name}` });
const FITS_ERROR = schemaOf('common', 'Error');
const ANSWERS = [
  [/^\/projects$/, schemaOf('dashboard', 'ProjectsAnswer')],
  [/\/overview$/, schemaOf('dashboard', 'OverviewAnswer')],
  [/\/usage$/, schemaOf('usage', 'PublishedUsageAnswer')],
  [/\/usage\/sessions(\?.*)?$/, schemaOf('usage', 'SessionsAnswer')],
];

/* ---- What SIA publishes ---- */
/** A line of the project list. */
export const line = (code, more = {}) => ({
  code,
  title: `Project ${code}`,
  customer: '',
  status: 'approved',
  ...more,
});
export const SIARAM = line('SIARAM', { title: 'AI SDLC Pipe Platform', customer: 'SOFTSMITH' });
export const SDC = line('SDC', { title: 'Software Development Center', customer: 'AISMITH' });
/** A published run. usage: its part, for example that of the contract. */
export const runFile = (project, sequence, { run = 'RUN-003', usage, parts = {}, ...more } = {}) => {
  const whole = example('02_run', 'published-run');
  return {
    ...whole,
    ...{ project, sequence, run: { ...whole.run, code: run }, parts: { ...(usage ? { usage } : {}), ...parts } },
    ...more,
  };
};
export const USAGE = example('06_usage', 'published-usage');
/** An entry of a published usage. */
export const entry = (more = {}) => ({ ...USAGE.entries[1], ...more });

/** The invented people. Meera is platform admin, by the command. Elena belongs to the customer AISMITH. */
export const PEOPLE = { meera: 1, rajesh: 2, tom: 3, elena: 4 };
const { meera, rajesh, tom, elena } = PEOPLE;
const asRows = (rows) => rows.map((row) => ({ ...row }));

/**
 * RAM after the command for the first person. isNew: before it. Nothing is published yet.
 * It never looks by itself: "look" is one round.
 */
export async function ramOf(t, { isNew = false, address = 'https://ram.example.com', pages } = {}) {
  const at = installation(t);
  const folder = join(realpathSync.native(folderWith(t, { 'exchange/.keep': '' })), 'exchange');
  const database = await at.open({ app: 'ram', scripts: scriptsOf() });
  const exchangeOf = (app) => createExchange({ folder, app, log: at.log });
  const settings = { ADDRESS: address, OWN_COMPANY: 'SOFTSMITH' };
  const { now, log } = at;
  const servers = [];
  t.after(() => Promise.all(servers.map((server) => server.close())));

  let modules;
  let server;
  /** The modules of a new process, on the same database. exchange: instead of the real one. */
  const restart = ({ exchange = exchangeOf('ram') } = {}) => {
    modules = modulesOf({ database, now, settings, exchange, log });
    const { access, dashboard, usage } = modules;
    server = createServer({
      ...{ log, health: {}, address, database, now, pages, check: access.check, features: access.saveFeatures() },
      apis: [accessApi(access), dashboardApi(dashboard), usageApi(usage)],
    });
    servers.push(server);
    return modules;
  };
  /** As the command does it, while RAM is stopped. */
  const firstPerson = () =>
    modulesOf({ database, now, settings }).access.firstPerson({ email: 'meera@x.example', name: 'Meera Shah' });
  if (!isNew) firstPerson();
  restart();

  const change = (work) => database.housekeeping(work);
  const TIMES = { created_at: timeText(now()), changed_at: timeText(now()) };
  const add = (table, row) => change((transaction) => insert(transaction, table, { ...TIMES, ...row }));
  const rows = (table) => asRows(database.all(`SELECT * FROM ${table} ORDER BY id`));
  const customerId = (name) => database.get('SELECT id FROM organization WHERE name = ?', [name])?.id;

  /* ---- SIA ---- */
  const sia = exchangeOf('sia');
  let lists = 0;
  const publishList = (...projects) => {
    lists += 1;
    const about = { format: 1, kind: 'project-list', sequence: lists, time: timeText(now()), project: null };
    return sia.write({ ...about, projects }, LIST);
  };
  const publishRun = (project, sequence, more) => sia.write(runFile(project, sequence, more), RUN);
  /** A file that SIA would never write. */
  const put = (name, content) => {
    mkdirSync(join(folder, 'from-sia'), { recursive: true });
    writeFileSync(join(folder, 'from-sia', name), typeof content === 'string' ? content : JSON.stringify(content));
  };
  const look = () => modules.dashboard.look();
  /** The folder is lost, with everything in it, and there is an empty one again. */
  const loseFolder = () => {
    rmSync(join(folder, 'from-sia'), { recursive: true });
    lists = 0;
  };

  /* ---- People ---- */
  const idOf = (code) => database.get('SELECT id FROM project WHERE code = ?', [code]).id;
  /** Nobody can be invited yet, so they get account and role here. Elena needs a project of her company first. */
  const addPeople = () => {
    const user = (id, org_id, code, name) =>
      add('user', { id, org_id, code, name, email: `${code}@x.example`, password_hash: 'hash' });
    user(rajesh, 1, 'rajesh-v', 'Rajesh V');
    user(tom, 1, 'tom-berg', 'Tom Berg');
    if (customerId('AISMITH')) user(elena, customerId('AISMITH'), 'elena-rossi', 'Elena Rossi');
  };
  const giveRole = (user_id, role, project) => {
    const { id: role_id } = database.get('SELECT id FROM role WHERE code = ?', [role]);
    const { org_id } = database.get('SELECT org_id FROM user WHERE id = ?', [user_id]);
    add('user_role_map', { org_id, user_id, role_id, project_id: idOf(project) });
  };
  const cookies = {};
  const cookieOf = (user_id) => {
    if (!cookies[user_id]) {
      const secret = String(user_id).repeat(43);
      const { org_id } = database.get('SELECT org_id FROM user WHERE id = ?', [user_id]);
      // Meera has only her link so far.
      change((transaction) => transaction.run("UPDATE user SET password_hash = 'hash' WHERE id = ?", [user_id]));
      const times = { last_used_at: timeText(now()), expires_at: '2099-01-01T00:00:00Z' };
      add('user_session', { org_id, user_id, token_hash: hashOf(secret), ...times });
      cookies[user_id] = `__Host-ram_session=${secret}`;
    }
    return cookies[user_id];
  };

  /** Gives { status, body }. Both a good answer and a refusal have to fit the contract. by: null for nobody. */
  const get = async (path, { by = meera } = {}) => {
    const headers = by === null ? {} : { cookie: cookieOf(by) };
    const answer = await server.inject({ method: 'GET', url: `/api/v1${path}`, headers });
    const { statusCode: status } = answer;
    const body = answer.json();
    const fits = status === 200 ? ANSWERS.find(([address]) => address.test(path))[1] : FITS_ERROR;
    assert.ok(fits(body), JSON.stringify([status, body, fits.errors]));
    return { status, body };
  };
  const good = async (path, given) => {
    const { status, body } = await get(path, given);
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const overview = (code, given) => good(`/projects/${code}/overview`, given);
  /** What everybody sees first: the run that is shown, and the notices. */
  const shown = async (code) => {
    const { data, notices } = await overview(code);
    return [data.published?.run ?? null, ...notices.map(({ text }) => text)];
  };
  const codes = async (given) => (await good('/projects', given)).data.map(({ project }) => project);

  return {
    ...{ database, change, add, rows, now, later: at.later, lines: at.lines, events: at.events, folder, settings },
    ...{ modules: () => modules, server: () => server, restart, firstPerson, exchangeOf },
    ...{ publishList, publishRun, put, look, loseFolder },
    ...{ idOf, customerId, addPeople, giveRole, cookieOf, get, good, overview, shown, codes },
  };
}
