import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contracts } from '../../02_code/check/contracts.mjs';
import { folderWith } from '../folder.mjs';

const COMMON = '02_design/00_foundation/05_contracts/common.yaml';
const API = '02_design/01_project/02_contracts/api.yaml';
const EXAMPLES = '02_design/01_project/02_contracts/examples';
const good = {
  [COMMON]: `components:
  schemas:
    Code: { type: string, pattern: '^[A-Z]{3,6}$' }
    Error: { type: object, additionalProperties: false, required: [code], properties: { code: { type: string } } }`,
  [API]: `openapi: 3.1.0
paths:
  /projects/{code}:
    get:
      operationId: getProject
      x-roles: [team_member]
      responses:
        '200': { $ref: '#/components/responses/Project' }
        '404': { description: none, content: { application/json: { schema: { $ref: '../../00_foundation/05_contracts/common.yaml#/components/schemas/Error' } } } }
components:
  responses:
    Project: { description: one, content: { application/json: { schema: { type: object, additionalProperties: false, required: [code], properties: { code: { $ref: '../../00_foundation/05_contracts/common.yaml#/components/schemas/Code' } } } } } }`,
  [`${EXAMPLES}/getProject.json`]: { code: 'SIARAM' },
  [`${EXAMPLES}/error-404.json`]: { code: 'not_found' },
  '02_design/01_project/02_contracts/list.schema.json': { type: 'object', required: ['format'] },
  [`${EXAMPLES}/list.json`]: { format: 1 },
};
const check = (t, change) => {
  const files = Object.fromEntries(Object.entries({ ...good, ...change }).filter(([, content]) => content !== null));
  return contracts({ root: folderWith(t, files), files: Object.keys(files) });
};

test('contracts with fitting examples give no problem', (t) => assert.deepEqual(check(t, {}), []));

const refused = [
  [
    'an answer that does not fit, through two references',
    { [`${EXAMPLES}/getProject.json`]: { code: 'x' } },
    /getProject\.json/,
  ],
  ['an error that does not fit', { [`${EXAMPLES}/error-404.json`]: { code: 'x', more: 1 } }, /error-404\.json/],
  ['an exchanged file that does not fit', { [`${EXAMPLES}/list.json`]: {} }, /list\.json/],
  ['S03-10: an answer without an example', { [`${EXAMPLES}/getProject.json`]: null }, /S03-10.*getProject/],
  ['an example that belongs to nothing', { [`${EXAMPLES}/other.json`]: {} }, /other\.json/],
  ['a reference that leads nowhere', { [API]: good[API].replace('schemas/Code', 'schemas/Kode') }, /Kode/],
  [
    'S05-1: an operation without roles',
    { [API]: good[API].replace('      x-roles: [team_member]\n', '') },
    /S05-1.*getProject/,
  ],
  ['a file that cannot be read', { [API]: 'a: [' }, /api\.yaml/],
];
for (const [name, change, expected] of refused) {
  test(`${name} is reported`, (t) => assert.match(check(t, change).join('\n'), expected));
}
