// Contracts: every reference leads somewhere, every operation names its feature (S05-1),
// and every good answer and exchanged file has an example that fits (S03-10). Examples of errors are checked, not demanded.
import { readFileSync } from 'node:fs';
import { basename, join, posix } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { isFeature } from '../packages/api.mjs';

const METHODS = ['get', 'put', 'post', 'delete', 'patch'];
// An unknown word or format in a schema is a mistake in the contract, not something to skip.
const STRICT = { strictSchema: true, strictTypes: false, strictTuples: false, strictRequired: false };
const OPENAPI = ['openapi', 'x-only', 'info', 'servers', 'security', 'paths', 'components'];
/** Every other answer is JSON. HTML from a person or a model could run as if it were a page of the application (S05-6). */
const MAY_ANSWER_A_PAGE = ['readMockupPage'];
const idOf = (file) => `contract:///${file}`;

export function contracts({ root, files }) {
  const problems = [];
  const documents = new Map();
  for (const file of files.filter((name) => /\/0\d_contracts\/[^/]+\.(yaml|schema\.json)$/.test(name))) {
    try {
      documents.set(file, parse(readFileSync(join(root, file), 'utf8')));
    } catch (error) {
      problems.push(`${file} cannot be read: ${error.message.split('\n')[0]}`);
    }
  }
  problems.push(...brokenReferences(documents));
  if (problems.length > 0) return problems; // the examples cannot be judged before this is corrected

  const ajv = new Ajv({ ...STRICT, allErrors: true });
  ajv.addVocabulary(OPENAPI); // the schemas are inside such a document
  ajv.addKeyword({ keyword: 'x-text', schemaType: 'string' }); // what a person reads at this field, see input.mjs
  for (const [file, document] of documents) {
    ajv.addSchema({ ...document, $id: idOf(file) }, undefined, undefined, false);
  }
  problems.push(...wrongSchemas(ajv, documents));
  if (problems.length > 0) return problems;

  const expected = [...documents].flatMap(([file, document]) => expectedExamples(file, document, documents, problems));
  const examples = files.filter((file) => /\/0\d_contracts\/examples\/[^/]+\.json$/.test(file));
  for (const { folder, name, required } of expected) {
    const fitting = examples.filter((file) => posix.dirname(file) === `${folder}/examples` && belongsTo(file, name));
    if (required && fitting.length === 0) problems.push(`S03-10 ${folder}: no example for ${name}`);
  }
  for (const file of examples) {
    const folder = posix.dirname(posix.dirname(file));
    const schemas = expected.filter((one) => one.folder === folder && belongsTo(file, one.name));
    if (schemas.length === 0) problems.push(`${file} belongs to no operation and no exchanged file`);
    else problems.push(...misfits(ajv, root, file, schemas));
  }
  return problems;
}

/** getProject.json and getProject-empty.json are both examples of getProject. */
const belongsTo = (file, name) => basename(file, '.json') === name || basename(file).startsWith(`${name}-`);

function brokenReferences(documents) {
  const problems = [];
  const walk = (file, value) => {
    if (value === null || typeof value !== 'object') return;
    if (typeof value.$ref === 'string' && !follow(documents, file, value.$ref)) {
      problems.push(`${file}: the reference ${value.$ref} leads nowhere`);
    }
    for (const part of Object.values(value)) walk(file, part);
  };
  for (const [file, document] of documents) walk(file, document);
  return problems;
}

/** Follows references until something else is found. Gives the place and what is there. */
export function follow(documents, file, reference) {
  const [target, pointer = ''] = reference.split('#');
  const place = target ? posix.join(posix.dirname(file), target) : file;
  let value = documents.get(place);
  for (const step of pointer.split('/').slice(1)) {
    value = value?.[decodeURIComponent(step).replaceAll('~1', '/').replaceAll('~0', '~')];
  }
  if (value === undefined) return undefined;
  return typeof value?.$ref === 'string' ? follow(documents, place, value.$ref) : { file: place, pointer, value };
}

/** Every schema that an operation uses, also of requests, parameters and errors, has to be understood (S03-1). */
function wrongSchemas(ajv, documents) {
  const problems = new Set();
  const compile = (where, schema) => {
    try {
      ajv.compile(schema);
    } catch (error) {
      problems.add(`S03-1 ${where}: ${error.message}`);
    }
  };
  for (const [file, document] of documents) {
    if (file.endsWith('.schema.json')) compile(file, { $ref: idOf(file) });
    for (const { path, method, operation } of operationsOf(document)) {
      const at = (...steps) => follow(documents, file, `#/${steps.map(escapeStep).join('/')}`);
      const own = ['paths', path, method];
      const bodies = Object.keys(operation.responses).map((status) => at(...own, 'responses', status));
      if (operation.requestBody) bodies.push(at(...own, 'requestBody'));
      const parameters = [
        ...(document.paths[path].parameters ?? []).map((_, index) => at('paths', path, 'parameters', String(index))),
        ...(operation.parameters ?? []).map((_, index) => at(...own, 'parameters', String(index))),
      ];
      const where = `${file} ${operation.operationId}`;
      for (const body of bodies.filter(({ value }) => value.content)) compile(where, schemaIn(body));
      for (const parameter of parameters) compile(where, schemaIn(parameter, 'schema'));
    }
  }
  return [...problems];
}

export function operationsOf(document) {
  return Object.entries(document.paths ?? {}).flatMap(([path, item]) =>
    METHODS.filter((method) => item[method]).map((method) => ({ path, method, operation: item[method] })),
  );
}

const schemaIn = ({ file, pointer }, inside = 'content/application~1json/schema') => ({
  $ref: `${idOf(file)}#${encodeURI(pointer)}/${inside}`,
});

function expectedExamples(file, document, documents, problems) {
  const folder = posix.dirname(file);
  if (file.endsWith('.schema.json')) {
    return [{ folder, name: basename(file, '.schema.json'), schema: { $ref: idOf(file) }, required: true }];
  }
  const expected = [];
  for (const { path, method, operation } of operationsOf(document)) {
    if (!isFeature(operation['x-feature'])) {
      problems.push(`S05-1 ${file}: ${operation.operationId ?? `${method} ${path}`} names no feature`);
    }
    if (operation['x-page'] && !MAY_ANSWER_A_PAGE.includes(operation.operationId)) {
      problems.push(`S05-6 ${file}: ${operation.operationId} may not have x-page. Only a mockup is shown as a page`);
    }
    for (const status of Object.keys(operation.responses)) {
      const pointer = ['paths', path, method, 'responses', status].map(escapeStep).join('/');
      const answer = follow(documents, file, `#/${pointer}`);
      if (!answer.value.content) continue;
      const good = status.startsWith('2');
      const name = good ? operation.operationId : `error-${status}`;
      expected.push({ folder, name, schema: schemaIn(answer), required: good });
    }
  }
  return expected;
}

const escapeStep = (step) => step.replaceAll('~', '~0').replaceAll('/', '~1');

/** An example fits when one of the schemas with its name accepts it: SIA and RAM can share a folder. */
function misfits(ajv, root, file, schemas) {
  const example = JSON.parse(readFileSync(join(root, file), 'utf8'));
  const failures = [];
  for (const { schema } of schemas) {
    const validate = ajv.compile(schema);
    if (validate(example)) return [];
    failures.push(validate.errors);
  }
  return failures[0].slice(0, 5).map((error) => `${file} ${error.instancePath || '/'} ${error.message}`);
}
