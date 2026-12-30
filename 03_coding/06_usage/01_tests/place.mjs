// Usage with the real modules of SIA and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { draftsOf } from '../../05_vision/01_tests/drafting.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
export const ROOT = resolve(import.meta.dirname, '../../..');
const CONTRACTS = {
  common: '02_design/00_foundation/05_contracts/common.yaml',
  run: '02_design/02_run/02_contracts/api.yaml',
  shared: '02_design/06_usage/02_contracts/common.yaml',
  usage: '02_design/06_usage/02_contracts/api-sia.yaml',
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
const schemaOf = (name, contract = 'usage') =>
  ajv.compile({ $ref: `https://x/${contract}#/components/schemas/${name}` });
const FITS = {
  usage: schemaOf('UsageAnswer'),
  projects: schemaOf('ProjectsAnswer'),
  models: schemaOf('ModelsAnswer'),
  error: schemaOf('Error', 'common'),
};

/** An example of the contract, for example listUsage-empty. */
export const example = (name) =>
  JSON.parse(readFileSync(join(ROOT, '02_design/06_usage/02_contracts/examples', `${name}.json`), 'utf8'));

export const TABLES = ['language_model', 'model_price', 'usage'];
export const OPUS = 'claude-opus-5-6';
export const HAIKU = 'claude-haiku-5-5';
export const ONLY_OWN = 'Tokens and cost are shown only to people of the company that runs this platform.';
/** What the page sends to change a model of the first list, with these changes. */
export const formOf = ({ version, offered, characters_per_token, price }, more = {}) => ({
  ...{ version, offered, characters_per_token },
  price: { rates: price.rates, long_prompt: price.long_prompt },
  ...more,
});
export const NEW_MODEL = {
  ...{ model: 'model-a', provider: 'Example provider', name: 'Model A', model_version: '', characters_per_token: '4' },
  price: {
    rates: { input: '2.5', output: '10', cache_read: null, cache_write_5m: null, cache_write_1h: null },
    long_prompt: null,
  },
};
export const asRows = (rows) => rows.map((row) => ({ ...row }));
/** What a run did, for "count". */
export const CHUNK = (chunk) => ({ type: 'Draft', subtype: `Chunk ${chunk}`, text: `Vision chunk ${chunk} drafted` });
export const MISSING = {
  ...{ type: 'Questions', subtype: 'What is missing', text: 'Asked what is missing in the vision' },
};

/**
 * SDC of the customer AISMITH with the active run RUN-001 and its answers. Rajesh is project admin and Tom team member, both of
 * the own company. Meera is platform admin. Paul of the customer is architect, and Elena of the customer has no role.
 * drafted: chunks that have a text.
 */
export async function usageOf(t, given = {}) {
  let marks = 0;
  const newMark = () => {
    marks += 1;
    return String(marks).padStart(16, 'm');
  };
  const place = await draftsOf(t, { newMark, ...given });
  const { send, cookies, database, usage, person, change, later, now, visionRows: _rows } = place;
  let keys = 0;
  const go = async (method, path, { by = rajesh, body, key } = {}) => {
    keys += 1;
    return send(method, path, {
      ...{ cookie: cookies[by], body },
      ...(method === 'POST' ? { key: key ?? `key-of-a-usage-form-${keys}` } : {}),
    });
  };
  const checked = (kind, wanted) => async (answer) => {
    const { status, body } = await answer;
    const fits = status === wanted ? FITS[kind] : FITS.error;
    assert.ok(fits(body), JSON.stringify([status, body, fits.errors]));
    return { status, body };
  };
  const queryOf = (query) => {
    const text = new URLSearchParams(query).toString();
    return text ? `?${text}` : '';
  };
  const list = (query = {}, { code = 'SDC', ...more } = {}) =>
    checked('usage', 200)(go('GET', `/projects/${code}/usage${queryOf(query)}`, more));
  const listAll = (given = {}) => checked('projects', 200)(go('GET', '/usage/projects', { by: meera, ...given }));
  const listModels = (given = {}) => checked('models', 200)(go('GET', '/usage/models', { by: meera, ...given }));
  const addModel = (body, given = {}) =>
    checked('models', 201)(go('POST', '/usage/models', { by: meera, body, ...given }));
  const putModel = (model, body, given = {}) =>
    checked('models', 200)(go('PUT', `/usage/models/${model}`, { by: meera, body, ...given }));
  const modelOf = async (code) => (await listModels()).body.data.find(({ model }) => model === code);
  /** Changes a model as it is now. Has to work. */
  const changeModel = async (code, more, given) => {
    const { status, body } = await putModel(code, formOf(await modelOf(code), more), given);
    assert.equal(status, 200, JSON.stringify(body));
    return body.data.find(({ model }) => model === code);
  };

  /** It is this moment now, and everybody is still signed in. */
  const at = (time) => {
    later((Date.parse(time) - now().getTime()) / 60_000);
    change((transaction) =>
      transaction.run('UPDATE user_session SET created_at = :at, last_used_at = :at', [{ at: timeText(now()) }]),
    );
  };
  /** Minutes pass, and everybody is still signed in. */
  const wait = (minutes) => at(timeText(new Date(now().getTime() + minutes * 60_000)));
  let answers = 0;
  /** An answer that a stage has read, by its lengths. content: the same one counts once. */
  const count = (more = {}) => {
    const { by = rajesh, prompt = 3424, answer = 2700, from, name = 'A', content, ...given } = more;
    answers += 1;
    usage.countAnswer(person(by), {
      ...{ code: 'SDC', run: 'RUN-001', stage: 0, use_case: 'Vision', ...CHUNK('A'), model: OPUS, made_at: from },
      ...{
        prompt: { name, characters: prompt },
        answer: { content: content ?? `Answer ${answers}`, characters: answer },
      },
      ...given,
    });
  };
  const rows = (table = 'usage') => {
    assert.ok(TABLES.includes(table));
    return asRows(database.all(`SELECT * FROM ${table} ORDER BY id`));
  };
  const everything = () => [...place.everything(), ...TABLES.map(rows)];
  /** A refused request changes nothing. Gives [status, code, message, fields]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.ok(status >= 400, `accepted with ${status}`);
    assert.deepEqual(everything(), before);
    return [status, body.code, body.message, body.fields];
  };
  /** Entries of the activity log about models and usage. */
  const modelEntries = () =>
    asRows(database.all('SELECT * FROM activity ORDER BY id')).filter(({ action }) => /^(model|usage)_/.test(action));
  const own = {
    go,
    list,
    listAll,
    listModels,
    addModel,
    putModel,
    modelOf,
    changeModel,
    at,
    wait,
    count,
    modelEntries,
  };
  return { ...place, ...own, runRows: place.rows, rows, everything, refused };
}

/** The day of the examples in the BRD: Rajesh works on RUN-003 of SIARAM. RUN-001 and RUN-002 have one entry each. */
export async function dayOf(t) {
  const place = await usageOf(t);
  const { create, approve, giveRole, projectId, started, person, at, count, send, cookies } = place;
  const title = 'AI SDLC Pipe Platform';
  create({ code: 'SIARAM', title, customer: 'SOFTSMITH' }, person(meera, 'Platform admin'));
  approve('SIARAM');
  giveRole(rajesh, 'project_admin', projectId('SIARAM'));
  const start = (number) =>
    started(`Attempt ${number}`, number === 1 ? null : `RUN-00${number - 1}`, { code: 'SIARAM' });
  const add = (run, from, to, more) => {
    at(`2026-12-${to}:00Z`);
    count({ code: 'SIARAM', run, from: `2026-12-${from}:00Z`, ...more });
  };
  await start(1);
  add('RUN-001', '02T08:40', '02T08:46');
  await start(2);
  add('RUN-002', '10T05:01', '10T05:09');
  await start(3);
  const { version } = place.database.get('SELECT version FROM run WHERE number = 2');
  /** RUN-002 is deleted, by the rules of the run service. */
  const deleteSecond = async () => {
    const path = `/projects/SIARAM/runs/RUN-002?version=${version}`;
    const { status, body } = await send('DELETE', path, { cookie: cookies[rajesh] });
    assert.equal(status, 200, JSON.stringify(body));
  };
  const work = () => {
    add('RUN-003', '19T09:05', '19T09:12', { name: 'missing', ...MISSING, prompt: 4774, answer: 600 });
    add('RUN-003', '19T10:10', '19T10:15', { model: null });
    add('RUN-003', '19T11:20', '19T11:25', { name: 'B', ...CHUNK('B'), answer: 5400 });
  };
  return { ...place, add, deleteSecond, work };
}
export { elena, meera, paul, rajesh, tom };
