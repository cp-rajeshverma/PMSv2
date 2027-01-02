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
      x-feature: project.read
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

const withText = (word) => ({
  [COMMON]: good[COMMON].replace('code: { type: string }', `code: { type: string, ${word} }`),
});
test('a field can have a text for the person', (t) => {
  assert.deepEqual(check(t, withText('x-text: Enter a code.')), []);
  assert.match(check(t, withText('x-txt: Enter a code.')).join(), /x-txt/);
  assert.match(check(t, withText('x-text: 7')).join(), /x-text/);
});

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
    'S05-1: an operation without a feature',
    { [API]: good[API].replace('      x-feature: project.read\n', '') },
    /S05-1.*getProject/,
  ],
  [
    'S05-1: an operation that names a role instead of a feature',
    { [API]: good[API].replace('x-feature: project.read', 'x-feature: project_admin') },
    /S05-1.*getProject/,
  ],
  [
    'S05-6: an answer that is a page, which only the mockup may have',
    { [API]: good[API].replace('x-feature: project.read', 'x-feature: project.read\n      x-page: true') },
    /S05-6.*getProject.*x-page/,
  ],
  ['a misspelled word in a schema', { [COMMON]: good[COMMON].replace('required:', 'requierd:') }, /requierd/],
  ['a file that cannot be read', { [API]: 'a: [' }, /api\.yaml/],
];
for (const [name, change, expected] of refused) {
  test(`${name} is reported`, (t) => assert.match(check(t, change).join('\n'), expected));
}

test('an exchanged file may use the common parts, and other examples are left alone', (t) => {
  const found = check(t, {
    '02_design/01_project/02_contracts/list.schema.json': {
      $id: 'sdlcpipe/list/1',
      properties: { code: { $ref: '../../00_foundation/05_contracts/common.yaml#/components/schemas/Code' } },
    },
    [`${EXAMPLES}/list.json`]: { code: 'SIARAM' },
    'library/templates/examples/any.json': {},
  });
  assert.deepEqual(found, []);
});

test('S03-1: a mistake in a request, a parameter or an error without an example is reported', (t) => {
  const operation = '      operationId: getProject\n';
  const body = (schema) => `requestBody: { content: { application/json: { schema: ${schema} } } }`;
  const mistakes = [
    good[API].replace(operation, `${operation}      ${body('{ type: strng }')}\n`),
    good[API].replace(operation, `${operation}      parameters: [{ name: a, in: query, schema: { minimun: 1 } }]\n`),
    good[API].replace(
      "        '404'",
      "        '409': { content: { application/json: { schema: { requierd: [a] } } } }\n        '404'",
    ),
  ];
  for (const text of mistakes) {
    const found = check(t, { [API]: text });
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], /getProject.*(strng|type|minimun|requierd)/);
  }
});
