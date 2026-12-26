// Contracts: every reference leads somewhere, every operation names its roles (S05-1),
// and every answer and exchanged file has an example that fits (S03-10).
import { readFileSync } from 'node:fs';
import { basename, join, posix } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { parse } from 'yaml';

const METHODS = ['get', 'put', 'post', 'delete', 'patch'];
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

  const ajv = new Ajv({ strict: false, allErrors: true });
  for (const [file, document] of documents) {
    if (file.endsWith('.yaml')) ajv.addSchema(document, idOf(file), undefined, false);
  }
  const expected = [...documents].flatMap(([file, document]) => expectedExamples(file, document, documents, problems));
  const examples = files.filter((file) => /\/examples\/[^/]+\.json$/.test(file));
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
function follow(documents, file, reference) {
  const [target, pointer = ''] = reference.split('#');
  const place = target ? posix.join(posix.dirname(file), target) : file;
  let value = documents.get(place);
  for (const step of pointer.split('/').slice(1)) {
    value = value?.[decodeURIComponent(step).replaceAll('~1', '/').replaceAll('~0', '~')];
  }
  if (value === undefined) return undefined;
  return typeof value?.$ref === 'string' ? follow(documents, place, value.$ref) : { file: place, pointer, value };
}

function expectedExamples(file, document, documents, problems) {
  const folder = posix.dirname(file);
  if (file.endsWith('.schema.json')) {
    return [{ folder, name: basename(file, '.schema.json'), schema: document, required: true }];
  }
  const expected = [];
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS.filter((one) => item[one])) {
      const operation = item[method];
      if (!Array.isArray(operation['x-roles']) || operation['x-roles'].length === 0) {
        problems.push(`S05-1 ${file}: ${operation.operationId ?? `${method} ${path}`} names no roles`);
      }
      for (const status of Object.keys(operation.responses)) {
        const pointer = ['paths', path, method, 'responses', status].map(escapeStep).join('/');
        const answer = follow(documents, file, `#/${pointer}`);
        if (!answer.value.content) continue;
        const schema = { $ref: `${idOf(answer.file)}#${encodeURI(answer.pointer)}/content/application~1json/schema` };
        const good = status.startsWith('2');
        expected.push({ folder, name: good ? operation.operationId : `error-${status}`, schema, required: good });
      }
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
