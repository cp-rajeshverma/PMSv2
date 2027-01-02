import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { outdatedContracts, readContracts, serverContract, writeContracts } from '../02_code/contract-files.mjs';
import { folderWith } from './folder.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const API = '02_design/01_project/02_contracts/api.yaml';
const COMMON = '02_design/00_foundation/05_contracts/common.yaml';
const good = {
  [COMMON]: `components:
  schemas:
    Code: { type: string, pattern: '^[A-Z]{3,6}$' }`,
  [API]: `openapi: 3.1.0
servers: [{ url: /api/v1 }]
paths:
  /projects/{code}/runs:
    parameters:
      - { name: code, in: path, required: true, schema: { $ref: '../../00_foundation/05_contracts/common.yaml#/components/schemas/Code' } }
    get:
      operationId: listRuns
      x-feature: run.read
      parameters:
        - { name: limit, in: query, schema: { type: integer, default: 100 } }
      responses: { '200': { description: ok }, '404': { description: no } }
    post:
      operationId: startRun
      x-only: sia
      x-feature: run.start
      parameters: [{ $ref: '#/components/parameters/Key' }]
      requestBody: { $ref: '#/components/requestBodies/Run' }
      responses: { '201': { description: ok } }
components:
  parameters:
    Key: { name: Request-Key, in: header, required: true, schema: { type: string, minLength: 16 } }
  requestBodies:
    Run: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/Run' } } } }
  schemas:
    Run: { type: object, additionalProperties: false, required: [code], properties: { code: { $ref: '../../00_foundation/05_contracts/common.yaml#/components/schemas/Code', description: which } } }`,
};
const convert = (t, app = 'sia', api = good[API]) =>
  serverContract(readContracts(folderWith(t, { ...good, [API]: api })), API, app);

test('ADR-009: a contract becomes routes with a feature, status and closed schemas without references', (t) => {
  const code = { type: 'string', pattern: '^[A-Z]{3,6}$' };
  const path = { type: 'object', additionalProperties: false, required: ['code'], properties: { code } };
  assert.deepEqual(convert(t), {
    source: API,
    operations: {
      listRuns: {
        method: 'GET',
        address: '/api/v1/projects/:code/runs',
        feature: 'run.read',
        status: 200,
        path,
        query: {
          type: 'object',
          additionalProperties: false,
          required: [],
          properties: { limit: { type: 'integer', default: 100 } },
        },
      },
      startRun: {
        method: 'POST',
        address: '/api/v1/projects/:code/runs',
        feature: 'run.start',
        status: 201,
        path,
        query: { type: 'object', additionalProperties: false, required: [], properties: {} },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['code'],
          properties: { code: { ...code, description: 'which' } },
        },
        requestKey: { type: 'string', minLength: 16 },
      },
    },
  });
});

test('a contract that cannot be read is named', (t) => {
  assert.throws(() => convert(t, 'sia', 'openapi: [3.1.0'), new RegExp(`${API}.*cannot be read`));
});

test('AD-1: an application gets only its own operations', (t) => {
  assert.deepEqual(Object.keys(convert(t, 'ram').operations), ['listRuns']);
  const siaOnly = good[API].replace('openapi: 3.1.0', 'openapi: 3.1.0\nx-only: sia');
  assert.throws(() => convert(t, 'ram', siaOnly), /only for sia/);
});

test('only an operation that says so gets the cookie', (t) => {
  const api = good[API].replace('x-feature: run.read', 'x-feature: run.read\n      x-browser: true');
  const { listRuns, startRun } = convert(t, 'sia', api).operations;
  assert.equal(listRuns.browser, true);
  assert.ok(!('browser' in startRun));
});

test('only an operation that says so answers with a page', (t) => {
  const api = good[API].replace('x-feature: run.read', 'x-feature: run.read\n      x-page: true');
  const { listRuns, startRun } = convert(t, 'sia', api).operations;
  assert.equal(listRuns.page, true);
  assert.ok(!('page' in startRun));
});

const refused = [
  ['a part of the address without a schema', ['name: code, in: path', 'name: other, in: path'], /code/],
  ['an unknown header', ['name: Request-Key', 'name: Other'], /Other/],
  ['a cookie as input', ['in: query', 'in: cookie'], /cookie/],
  ['two good answers', ["'404'", "'202'"], /200.*202/],
  [
    'the cookie together with a request key',
    ['x-feature: run.start', 'x-feature: run.start\n      x-browser: true'],
    /request key/,
  ],
  [
    'a mark for the cookie that is no yes',
    ['x-feature: run.read', "x-feature: run.read\n      x-browser: 'false'"],
    /x-browser/,
  ],
  ['a mark for a page that is no yes', ['x-feature: run.read', "x-feature: run.read\n      x-page: 'false'"], /x-page/],
  [
    'a page as the answer to a change',
    ['x-feature: run.start', 'x-feature: run.start\n      x-page: true'],
    /x-page.*GET/,
  ],
  ['a reference with changes to it', ['description: which', 'maxLength: 3'], /maxLength/],
];
for (const [name, [from, to], expected] of refused) {
  test(`${name} is refused`, (t) => {
    assert.ok(good[API].includes(from));
    assert.throws(() => convert(t, 'sia', good[API].replace(from, to)), expected);
  });
}

test('only an operation that says so takes more than 1 MB', (t) => {
  const withBytes = (value) =>
    good[API].replace('x-feature: run.start', `x-feature: run.start\n      x-most-bytes: ${value}`);
  const { listRuns, startRun } = convert(t, 'sia', withBytes(14_000_000)).operations;
  assert.equal(startRun.mostBytes, 14_000_000);
  assert.ok(!('mostBytes' in listRuns));
  for (const wrong of ['0', '1.5', 'many']) assert.throws(() => convert(t, 'sia', withBytes(wrong)), /x-most-bytes/);
});
test('every approved contract can be used by a server', () => {
  const documents = readContracts(ROOT);
  const apis = [...documents].filter(([, document]) => document.openapi);
  assert.ok(apis.length >= 6);
  for (const [file, document] of apis) {
    const { operations } = serverContract(documents, file, document['x-only'] ?? 'sia');
    assert.ok(Object.keys(operations).length > 0, file);
  }
});

test('ADR-009: the schema of an exchanged file is copied as it is, and reported when it differs', (t) => {
  const source = '02_design/01_project/02_contracts/project-list.schema.json';
  const target = '01_project/02_code/sia/server/project-list.schema.json';
  const schema = { $id: 'list/1', type: 'object', properties: { format: { const: 1 } } };
  const root = folderWith(t, { ...good, [source]: schema, [`03_coding/${target}`]: '{}' });
  const list = [{ source, target }];
  assert.match(outdatedContracts(root, list).join(), /project-list\.schema\.json.*npm run contracts/);
  writeContracts(root, list);
  assert.deepEqual(outdatedContracts(root, list), []);
  assert.deepEqual(JSON.parse(readFileSync(join(root, '03_coding', target), 'utf8')), schema);
});

test('ADR-009: a file that differs from its contract, or is missing, is reported until it is written again', (t) => {
  const list = [{ source: API, app: 'sia', target: '01_project/02_code/sia/server/contract.json' }];
  const root = folderWith(t, { ...good, '03_coding/01_project/02_code/sia/server/contract.json': '{}' });
  assert.match(outdatedContracts(root, list).join(), /contract\.json.*npm run contracts/);
  writeContracts(root, list);
  assert.deepEqual(outdatedContracts(root, list), []);
  const missing = [{ ...list[0], target: '01_project/02_code/sia/contract.json' }];
  assert.equal(outdatedContracts(root, missing).length, 1);
});
