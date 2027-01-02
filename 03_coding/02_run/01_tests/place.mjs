// An approved project for tests of runs, with the real modules of SIA and requests through the API.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { PEOPLE, siaOf } from '../../01_project/01_tests/place.mjs';

const { meera, rajesh, tom } = PEOPLE;
const documents = readContracts(resolve(import.meta.dirname, '../../..'));
const ajv = new Ajv({ strict: false });
for (const [id, file] of Object.entries({
  common: '02_design/00_foundation/05_contracts/common.yaml',
  run: '02_design/02_run/02_contracts/api.yaml',
  questions: '02_design/02_run/02_contracts/questions.yaml',
})) {
  const text = JSON.stringify(documents.get(file));
  ajv.addSchema({
    $id: `https://x/${id}`,
    ...JSON.parse(
      text
        .replaceAll('../../00_foundation/05_contracts/common.yaml', 'https://x/common')
        .replaceAll('api.yaml#', 'https://x/run#'),
    ),
  });
}
const schemaOf = (name, contract = 'run') => ajv.compile({ $ref: `https://x/${contract}#/components/schemas/${name}` });
const [fitsRun, fitsList] = ['RunAnswer', 'RunListAnswer'].map((name) => schemaOf(name));
const fitsError = ajv.compile({ $ref: 'https://x/common#/components/schemas/Error' });

export const fitsDeleted = schemaOf('DeletedAnswer');
const fitsDocument = schemaOf('DocumentAnswer');
const [fitsQuestions, fitsQuestion] = ['QuestionListAnswer', 'QuestionAnswer'].map((name) =>
  schemaOf(name, 'questions'),
);
const [fitsComparison, fitsChunkPair] = ['ComparisonAnswer', 'ChunkPairAnswer'].map((name) => schemaOf(name));

/** Every table of this capability. */
export const TABLES = [
  ...['run', 'run_configuration', 'document', 'document_chunk', 'document_outline', 'chunk_text', 'open_question'],
  ...['document_file', 'run_publish'],
];

/**
 * SDC of the customer AISMITH is approved, with Rajesh as project admin and Tom as team member. Meera is platform admin.
 * Elena and Paul have no role in it. Everybody is signed in. given: as for siaOf.
 */
export async function runsOf(t, given) {
  const sia = await siaOf(t, given);
  const { create, approve, giveRole, projectId, signIn, send, database, all, person, change } = sia;
  create({ customer: 'AISMITH' }, person(meera, 'Platform admin'));
  // Creating it made Meera project admin too. Without that only the role of the platform counts.
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE project_id IS NOT NULL'));
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  giveRole(tom, 'team_member', projectId('SDC'));
  approve();
  const cookies = Object.fromEntries(Object.values(PEOPLE).map((id) => [id, signIn(id)]));
  let forms = 0;
  /** Sends the form of a new run. key: of the form, another one each time if none is given. */
  const start = (purpose, replaces = null, { by = rajesh, code = 'SDC', key, ...more } = {}) => {
    forms += 1;
    const body = { purpose, replaces, ...more };
    return send('POST', `/projects/${code}/runs`, {
      cookie: cookies[by],
      key: key ?? `key-of-a-new-form-${forms}`,
      body,
    });
  };
  /** Every good answer has to fit the contract. */
  const started = async (...given) => {
    const { status, body } = await start(...given);
    assert.equal(status, 201, JSON.stringify(body));
    assert.ok(fitsRun(body), JSON.stringify(fitsRun.errors));
    return body;
  };
  const get = async (path, { by = rajesh, code = 'SDC' } = {}) => {
    const answer = await send('GET', `/projects/${code}/runs${path}`, { cookie: cookies[by] });
    const fits = answer.status !== 200 ? fitsError : path.startsWith('/') ? fitsRun : fitsList;
    assert.ok(fits(answer.body), JSON.stringify(fits.errors));
    return answer;
  };
  /** The page that reads a document. */
  const read = async (run, document, { by = rajesh, code = 'SDC' } = {}) => {
    const answer = await send('GET', `/projects/${code}/runs/${run}/documents/${document}`, { cookie: cookies[by] });
    const fits = answer.status === 200 ? fitsDocument : fitsError;
    assert.ok(fits(answer.body), JSON.stringify(fits.errors));
    return answer;
  };
  /** Two runs side by side. runs: 'RUN-001/RUN-002'. chunk: 'SDC-VISION-001/A' for both texts of it. */
  const compare = async (runs, { chunk, by = rajesh, code = 'SDC' } = {}) => {
    const part = chunk ? `/documents/${chunk.replace('/', '/chunks/')}` : '';
    const answer = await send('GET', `/projects/${code}/run-comparisons/${runs}${part}`, { cookie: cookies[by] });
    const fits = answer.status !== 200 ? fitsError : chunk ? fitsChunkPair : fitsComparison;
    assert.ok(fits(answer.body), JSON.stringify(fits.errors));
    return answer;
  };
  const listQuestions = async ({ by = rajesh, code = 'SDC', run = 'RUN-001', limit } = {}) => {
    const query = limit === undefined ? '' : `?limit=${limit}`;
    const answer = await send('GET', `/projects/${code}/runs/${run}/questions${query}`, { cookie: cookies[by] });
    const fits = answer.status === 200 ? fitsQuestions : fitsError;
    assert.ok(fits(answer.body), JSON.stringify(fits.errors));
    return answer;
  };
  /** What the dialog of a question sends: everything as it is now, with these changes. */
  const changeQuestion = async (question, { by = rajesh, code = 'SDC', run = 'RUN-001', ...change } = {}) => {
    const { data = [] } = (await listQuestions({ code, run, by })).body;
    const now = data.find((one) => one.question === question) ?? { owner: '', answer: '', blocks: '', state: 'open' };
    const { version = 1, owner, answer: known, blocks, state } = now;
    const answer = await send('PUT', `/projects/${code}/runs/${run}/questions/${question}`, {
      cookie: cookies[by],
      body: { ...{ version, owner, answer: known, blocks, state }, ...change },
    });
    const fits = answer.status === 200 ? fitsQuestion : fitsError;
    assert.ok(fits(answer.body), JSON.stringify([answer.body, fits.errors]));
    return answer;
  };
  const rows = (table) => {
    assert.ok(TABLES.includes(table));
    return database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row }));
  };
  const everything = () => [...all(), ...TABLES.map(rows)];
  /** A refused request changes nothing. Gives [status, code, message, fields]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.deepEqual(everything(), before);
    assert.ok(fitsError(body), JSON.stringify(fitsError.errors));
    return [status, body.code, body.message, body.fields];
  };
  /** The codes of the active runs of a project: never more than one. */
  const activeRuns = (code = 'SDC') =>
    rows('run')
      .filter((row) => row.project_id === projectId(code) && row.is_active === 1)
      .map(({ number }) => number);
  const own = { cookies, start, started, get, readDocument: read, compare, listQuestions, changeQuestion };
  return { ...sia, ...own, rows, everything, refused, activeRuns };
}
