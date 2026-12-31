// Models and calls with the real modules of SIA and requests through the API. Stored answers take the place of a model
// (S09-7), and jobs run as in a server. Everything is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { quiet, until } from '../../00_foundation/01_tests/installation.mjs';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { usageOf } from '../../06_usage/01_tests/place.mjs';

export { elena, HAIKU, meera, OPUS, paul, rajesh, tom } from '../../06_usage/01_tests/place.mjs';

import { meera, rajesh } from '../../06_usage/01_tests/place.mjs';

const MARK = 'k7Qm2VxR9tLw4ZcB';
const ROOT = resolve(import.meta.dirname, '../../..');
const CONTRACTS = {
  common: '02_design/00_foundation/05_contracts/common.yaml',
  run: '02_design/02_run/02_contracts/api.yaml',
  shared: '02_design/06_usage/02_contracts/common.yaml',
  usage: '02_design/06_usage/02_contracts/api-sia.yaml',
  models: '02_design/08_configuration/02_contracts/api-models.yaml',
};
const documents = readContracts(ROOT);
const ajv = new Ajv({ strict: false });
for (const [id, file] of Object.entries(CONTRACTS)) {
  const whole = Object.entries(CONTRACTS).reduce(
    (all, [name, path]) => all.replaceAll(`../../${path.slice('02_design/'.length)}`, `https://x/${name}`),
    JSON.stringify(documents.get(file)),
  );
  const text = id === 'usage' ? whole.replaceAll('"common.yaml#', '"https://x/shared#') : whole;
  ajv.addSchema({ $id: `https://x/${id}`, ...JSON.parse(text) });
}
const schemaOf = (name, contract = 'models') =>
  ajv.compile({ $ref: `https://x/${contract}#/components/schemas/${name}` });
const FITS = {
  configuration: schemaOf('ConfigurationAnswer'),
  tried: schemaOf('TriedAnswer'),
  key: schemaOf('CheckedKey'),
  project: schemaOf('ProjectAnswer'),
  projects: schemaOf('ProjectsAnswer'),
  choice: schemaOf('ChoiceAnswer'),
  call: schemaOf('CallAnswer'),
  error: schemaOf('Error', 'common'),
};

/** An example of the contract, for example readCallChoice-off. */
export const example = (name) =>
  JSON.parse(readFileSync(join(ROOT, '02_design/08_configuration/02_contracts/examples', `${name}.json`), 'utf8'));

export const TABLES = ['model_configuration', 'model_configuration_revision', 'project_call_setting', 'model_call'];
export const SONNET = 'claude-sonnet-5-6';
export const KEY = 'SIA_KEY_ANTHROPIC';
export const DOLLAR = 1_000_000;
/** What the provider reports in the examples of the BRD, together $0.14 with Opus 5.6. */
export const USED = { input: 3480, cache_write: 0, cache_read: 0, output: 6250 };

/** What "send" gives. */
export const said = (text = 'Answer', more = {}) => ({
  ...{ end: 'complete', text, tokens: USED, isReported: true, status: undefined, request: 'req_1' },
  ...more,
});
export const failed = (end, more = {}) => ({
  ...{ end, text: '', tokens: null, isReported: false, status: undefined, request: 'req_1' },
  ...more,
});
/** The example of the BRD: the tokens of the prompt were reported, and 2,700 characters had arrived. */
export const BROKEN = failed('broken', {
  ...{ why: 'connection', text: 'x'.repeat(2700) },
  tokens: { input: 3480, cache_write: 0, cache_read: 0, output: 1 },
});

/**
 * Stored answers instead of a model. keys: the names that are set. plan(...next): what comes next, results of said and failed,
 * or functions that get what was sent and give one. The last one counts for all others.
 */
export function storedSender() {
  let plan = [said()];
  const sent = [];
  const keys = new Set([KEY]);
  const checks = [];
  return {
    keys,
    sent,
    checks,
    result: 'works', // of checkKey
    plan(...next) {
      plan = next;
    },
    isSet: (name) => keys.has(name),
    async send(message) {
      sent.push(message);
      const next = plan.length > 1 ? plan.shift() : plan[0];
      return typeof next === 'function' ? next(message) : next;
    },
    async checkKey(name, model) {
      checks.push([name, model]);
      return keys.has(name) ? this.result : 'not_set';
    },
  };
}
/** An answer that comes only when somebody says so, or when the call is stopped. */
export function held() {
  const { promise, resolve: give } = Promise.withResolvers();
  const isAsked = Promise.withResolvers();
  const step = ({ signal }) => {
    isAsked.resolve();
    signal.addEventListener('abort', () => give(failed('broken', { why: 'stopped', text: 'Half' })));
    return promise;
  };
  return Object.assign(step, { give, asked: isAsked.promise });
}

/**
 * SDC of the customer AISMITH with the active run RUN-001 and its answers. Rajesh is project admin and Tom team member, both of
 * the own company. Paul of the customer only reads, Elena has no role, Meera is platform admin.
 * limit: of SDC in dollars. Null: calls are off.
 */
export async function modelsOf(t, { limit = 20, ...given } = {}) {
  const sender = given.sender ?? storedSender();
  const pause = () => new Promise((done) => setTimeout(done, 5)); // instead of seconds
  const place = await usageOf(t, { newMark: () => MARK, sender, pause, ...given });
  const { go, database, jobs, change, models, projectId, now } = place;
  /** It is this moment now, and everybody is still signed in, also in the next year. */
  const at = (time) => {
    place.at(time);
    change((transaction) => transaction.run("UPDATE user_session SET expires_at = '2099-01-01T00:00:00Z'"));
  };
  const wait = (minutes) => at(timeText(new Date(now().getTime() + minutes * 60_000)));
  const checked = (kind, wanted) => async (answer) => {
    const { status, body } = await answer;
    const fits = status === wanted ? FITS[kind] : FITS.error;
    assert.ok(fits(body), JSON.stringify([status, body, fits.errors]));
    return { status, body };
  };
  const good = async (answer) => {
    const { status, body } = await answer;
    assert.ok(status < 300, JSON.stringify(body));
    return body;
  };
  const inRun = (run = 'RUN-001', code = 'SDC') => `/projects/${code}/runs/${run}/calls`;
  const readConfiguration = (query = '', given = {}) =>
    checked('configuration', 200)(go('GET', `/model-configuration${query}`, { by: meera, ...given }));
  const saveConfiguration = (body, given = {}) =>
    checked('configuration', 200)(go('PUT', '/model-configuration', { by: meera, body, ...given }));
  const tryPrompt = (body, given = {}) =>
    checked('tried', 200)(go('POST', '/model-configuration/try', { by: meera, body, ...given }));
  const checkKey = (body, given = {}) =>
    checked('key', 200)(go('POST', '/model-configuration/check-key', { by: meera, body, ...given }));
  const readProject = ({ code = 'SDC', ...more } = {}) =>
    checked('project', 200)(go('GET', `/projects/${code}/calls`, more));
  const saveLimit = (body, { code = 'SDC', ...more } = {}) =>
    checked('project', 200)(go('PUT', `/projects/${code}/calls/limit`, { by: meera, body, ...more }));
  const saveAllowed = (body, { code = 'SDC', ...more } = {}) =>
    checked('project', 200)(go('PUT', `/projects/${code}/calls/models`, { body, ...more }));
  const listProjects = (more = {}) => checked('projects', 200)(go('GET', '/calls', { by: meera, ...more }));
  const choice = (prompt = 'vision/A', { run, code, ...more } = {}) =>
    checked('choice', 200)(go('GET', `${inRun(run, code)}?prompt=${encodeURIComponent(prompt)}`, more));
  const start = (prompt = 'vision/A', { run, code, model = 'claude-opus-5-6', trial = null, ...more } = {}) =>
    checked('call', 201)(go('POST', inRun(run, code), { body: { prompt, model, trial }, ...more }));
  const read = (call, { code = 'SDC', ...more } = {}) =>
    checked('call', 200)(go('GET', `/projects/${code}/calls/${call}`, more));
  const discard = (call, { code = 'SDC', ...more } = {}) => go('DELETE', `/projects/${code}/calls/${call}`, more);

  /** The limit as it is, changed to this. Has to work. */
  const setLimit = async (dollars, given = {}) => {
    const { version } = (await good(readProject(given))).data;
    return good(saveLimit({ version, limit: dollars }, given));
  };
  const exclude = async (...excluded) => {
    const { version } = (await good(readProject())).data;
    return good(saveAllowed({ version, excluded }));
  };
  if (limit !== null) await setLimit(limit);

  /** Changes the configuration as it is now. Has to work. work(content). */
  const configure = async (work, more = {}) => {
    const { data } = await good(readConfiguration());
    work(data.content);
    return good(saveConfiguration({ version: data.version, as_revision: false, content: data.content, ...more }));
  };

  const rows = (table = 'model_call') => {
    assert.ok(TABLES.includes(table));
    return database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row }));
  };
  const jobsOfCalls = () => database.all("SELECT id, input FROM job WHERE kind = 'model_call' ORDER BY id");
  /** What a request about models and calls can change. Other jobs go on meanwhile. */
  const everything = () => [
    ...TABLES.map(rows),
    ...[place.rows(), place.modelEntries(), callEntries(), place.visionEntries()],
    jobsOfCalls().map((row) => ({ ...row })),
  ];
  const isOver = () => rows().every(({ status }) => ['done', 'failed'].includes(status));
  /** Until no call waits or runs any more. The jobs have to be open. */
  const settled = async () => {
    await until(isOver);
    await quiet();
  };
  /** Asks a model, and gives the call once it is over. */
  const asked = async (prompt, given) => {
    const { data } = await good(start(prompt, given));
    await settled();
    return (await good(read(data.call, given))).data;
  };
  /** Adds what calls of this month cost already, in millionths of a dollar. */
  let spentRows = 0;
  const spend = (cost, { at = now().toISOString().slice(0, 19).concat('Z'), code = 'SDC' } = {}) => {
    spentRows += 1;
    const { org_id } = place.projects.findProject(code);
    place.add('usage', {
      ...{
        org_id,
        project_id: projectId(code),
        run_number: 1,
        stage: 0,
        activity_type: 'Draft',
        activity_subtype: 'x',
      },
      ...{ activity_text: 'x', use_case: 'Other', started_at: at, ended_at: at, source: 'measured', requests: 1 },
      ...{ input: 1, cache_write: 0, cache_read: 0, output: 1, cost, session: 'x', mark: `spent ${spentRows}` },
      ...{ is_call: 1, created_by: rajesh },
    });
  };
  /** A refused request changes nothing. Gives [status, code, message, fields]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.ok(status >= 400, `accepted with ${status}: ${JSON.stringify(body)}`);
    assert.deepEqual(everything(), before);
    return [status, body.code, body.message, body.fields];
  };
  /** The night. */
  const night = () => database.housekeeping(models.removeOld);
  const amounts = () => {
    const [{ held_running, held_broken }] = rows().slice(-1);
    return { held_running, held_broken };
  };
  const callEntries = () =>
    database
      .all('SELECT * FROM activity ORDER BY id')
      .filter(({ action }) => /^(routing|call|model_ask)/.test(action))
      .map((row) => ({ ...row }));
  const own = {
    ...{ readConfiguration, saveConfiguration, tryPrompt, checkKey, readProject, saveLimit, saveAllowed, listProjects },
    ...{
      choice,
      start,
      read,
      discard,
      setLimit,
      exclude,
      configure,
      settled,
      asked,
      spend,
      night,
      amounts,
      callEntries,
    },
    ...{ rows, usageRows: () => place.rows(), everything, refused, good, sender, change, at, wait },
  };
  return { ...place, ...own, open: () => jobs.open() };
}
