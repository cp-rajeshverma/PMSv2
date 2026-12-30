// The vision of a run, with the real modules of SIA and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from '../../02_run/01_tests/place.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const CONTRACTS = {
  common: '02_design/00_foundation/05_contracts/common.yaml',
  run: '02_design/02_run/02_contracts/api.yaml',
  vision: '02_design/05_vision/02_contracts/api.yaml',
  usage: '02_design/06_usage/02_contracts/api-sia.yaml',
};
const documents = readContracts(ROOT);
const ajv = new Ajv({ strict: false });
for (const [id, file] of Object.entries(CONTRACTS)) {
  const text = Object.entries(CONTRACTS).reduce(
    (all, [name, path]) => all.replaceAll(`../../${path.slice('02_design/'.length)}`, `https://x/${name}`),
    JSON.stringify(documents.get(file)),
  );
  ajv.addSchema({ $id: `https://x/${id}`, ...JSON.parse(text) });
}
const schemaOf = (name, contract = 'vision') =>
  ajv.compile({ $ref: `https://x/${contract}#/components/schemas/${name}` });
const FITS = {
  vision: schemaOf('VisionAnswer'),
  years: schemaOf('FiveYearsAnswer'),
  prompt: schemaOf('PromptAnswer'),
  check: schemaOf('CheckedAnswer'),
  chunk: schemaOf('ChunkAnswer'),
  context: schemaOf('ContextAnswer'),
  error: schemaOf('Error', 'common'),
};

/** An example of the contract, for example readVision-empty. */
export const example = (name) =>
  JSON.parse(readFileSync(join(ROOT, '02_design/05_vision/02_contracts/examples', `${name}.json`), 'utf8'));

/** Every table of this capability. */
export const TABLES = ['vision_input', 'vision_input_revision', 'vision_draft'];
export const MARK = 'k7Qm2VxR9tLw4ZcB';
export const NOTHING = { answers: [], growth: 15, later: [] };

/** What the page sends for these: { Q01: 'text', Q07: null }. Null: does not apply. */
export const answersOf = (texts) =>
  Object.entries(texts).map(([id, text]) => ({ id, text: text ?? '', does_not_apply: text === null }));
export const row = (id, what, more = {}) => ({ id, what, who: '', normal: null, busiest: null, when: '', ...more });
/** What the page sends when somebody saves what it shows. body: the answer of readVision. */
export const formOf = ({ data }, more = {}) => ({
  seen: data.revision && { revision: data.revision, version: data.version },
  as: 'update',
  answers: data.steps
    .flatMap(({ questions }) => questions)
    .filter(({ answer, does_not_apply }) => answer || does_not_apply)
    .map(({ id, answer, does_not_apply }) => ({ id, text: answer, does_not_apply })),
  volumes: data.volumes.map(({ five_years: _, ...one }) => one),
  growth: data.growth,
  later: data.later.map(({ id, answer }) => ({ id, answer })),
  ...more,
});

/** The invented answers of the examples in the contract: 14 of 20 count, and all that the draft needs are there. */
export const STAFFDESK = formOf(example('readVision'), { seen: null });

/**
 * SDC is approved, with RUN-001 as its active run, and nobody has answered anything. Rajesh is project admin, Tom team
 * member, Meera platform admin. Paul only reads, as an architect, and Elena has no role in it. given: as for siaOf.
 */
export async function visionOf(t, { isStarted = true, ...given } = {}) {
  const place = await runsOf(t, { newMark: () => MARK, ...given });
  const { send, cookies, giveRole, projectId, started, database, everything: all, setProject } = place;
  giveRole(PEOPLE.paul, 'architect', projectId('SDC'));
  if (isStarted) await started('Attempt 1');
  let forms = 0;
  const newKey = () => {
    forms += 1;
    return `key-of-a-vision-form-${forms}`;
  };
  /** One request to the vision of a run. */
  const ask = (method, path, { by = PEOPLE.tom, run = 'RUN-001', code = 'SDC', ...more } = {}) =>
    send(method, `/projects/${code}/runs/${run}/vision${path}`, {
      cookie: cookies[by],
      ...(method === 'POST' ? { key: newKey() } : {}),
      ...more,
    });
  const checked = (kind, wanted) => async (answer) => {
    const { status, body } = await answer;
    const fits = status === wanted ? FITS[kind] : FITS.error;
    assert.ok(fits(body), JSON.stringify([status, body, fits.errors]));
    return { status, body };
  };
  const vision = checked('vision', 200);
  const read = (given) => vision(ask('GET', '', given));
  /** What somebody sees who opens the page. */
  const open = async (given) => {
    const { status, body } = await read(given);
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const put = (body, given) => vision(ask('PUT', '/answers', { ...given, body }));
  const takeOver = (from, given) =>
    checked('vision', 201)(ask('POST', '/answers/take-over', { ...given, body: { from } }));
  const addLater = (version, answers, given) =>
    checked('vision', 201)(ask('POST', '/later-answers', { ...given, body: { version, answers } }));
  const years = (growth, figures, given) =>
    checked('years', 200)(ask('POST', '/five-years', { ...given, body: { growth, figures } }));
  const prompt = (given, name = 'missing') => checked('prompt', 200)(ask('GET', `/prompts/${name}`, given));
  const check = (content, { kind = 'answer', made_from = MADE_FROM, name = 'missing', ...given } = {}) =>
    checked('check', 200)(ask('POST', `/prompts/${name}/check`, { ...given, body: { kind, content, made_from } }));

  const readChunk = (chunk, given) => checked('chunk', 200)(ask('GET', `/chunks/${chunk}`, given));
  const putChunk = (chunk, body, given) => checked('chunk', 200)(ask('PUT', `/chunks/${chunk}`, { ...given, body }));
  const context = (given) => checked('context', 200)(ask('GET', '/context', given));

  /** Saves what the page shows, with these changes. Has to work. Gives the answer. */
  const save = async (change = {}, given = {}) => {
    const page = await open(given);
    const { status, body } = await put(formOf(page, change), given);
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const rows = (table) => {
    assert.ok(TABLES.includes(table));
    return database.all(`SELECT * FROM ${table} ORDER BY id`).map((one) => ({ ...one }));
  };
  const everything = () => [...all(), ...TABLES.map(rows)];
  /** A refused request changes nothing. Gives [status, code, message, fields]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.ok(status >= 400, `accepted with ${status}`);
    assert.deepEqual(everything(), before);
    return [status, body.code, body.message, body.fields];
  };
  /** What is stored for a run, in its current revision. */
  const stored = (run = 1) => {
    const found = rows('vision_input').find((one) => one.run_number === run);
    const { content } = rows('vision_input_revision').find(
      (one) => one.input_id === found.id && one.number === found.revision,
    );
    return JSON.parse(content);
  };
  /** Entries of the activity log about the vision. */
  const visionEntries = () => place.entries().filter(({ action }) => action.startsWith('vision_'));
  const archive = () => setProject('is_active = 0');
  const own = {
    saveProject: place.save,
    ask,
    read,
    open,
    put,
    takeOver,
    addLater,
    years,
    prompt,
    check,
    readChunk,
    putChunk,
    context,
    save,
    stored,
    archive,
  };
  return { ...place, ...own, visionRows: rows, visionEntries, everything, refused };
}

/** Marks that fit the contract, for tests that do not look at them. */
const MADE_FROM = { answers: 1, inputs: {}, template: 'r0.1', configuration: { profile: '0'.repeat(64) } };
