// Writes what a server needs from an approved contract into a contract.json next to its code, and copies the schemas of
// exchanged files (ADR-009).
// Usage: npm run contracts
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { follow, operationsOf } from './check/contracts.mjs';

/**
 * One line for each contract and application that has code. Without app the same file is used in both.
 * A schema of an exchanged file is copied as it is.
 */
const CONTRACTS = [
  {
    source: '02_design/00_foundation/05_contracts/health.yaml',
    target: '00_foundation/02_code/packages/contract.json',
  },
  {
    source: '02_design/01_project/02_contracts/api.yaml',
    app: 'sia',
    target: '01_project/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/01_project/02_contracts/project-list.schema.json',
    target: '01_project/02_code/sia/server/project-list.schema.json',
  },
  {
    source: '02_design/02_run/02_contracts/api.yaml',
    app: 'sia',
    target: '02_run/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/02_run/02_contracts/published-run.schema.json',
    target: '02_run/02_code/sia/server/published-run.schema.json',
  },
  {
    source: '02_design/02_run/02_contracts/questions.yaml',
    app: 'sia',
    target: '02_run/02_code/sia/server/questions-contract.json',
  },
  {
    source: '02_design/02_run/02_contracts/open-questions.schema.json',
    target: '02_run/02_code/sia/server/open-questions.schema.json',
  },
  {
    source: '02_design/04_user-access/02_contracts/api.yaml',
    app: 'sia',
    target: '04_user-access/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/04_user-access/02_contracts/api.yaml',
    app: 'ram',
    target: '04_user-access/02_code/ram/server/contract.json',
  },
  {
    source: '02_design/05_vision/02_contracts/api.yaml',
    app: 'sia',
    target: '05_vision/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/08_configuration/02_contracts/api-models.yaml',
    app: 'sia',
    target: '08_configuration/02_code/sia/server/models-contract.json',
  },
  {
    source: '02_design/08_configuration/02_contracts/api-library.yaml',
    app: 'sia',
    target: '08_configuration/02_code/sia/server/library-contract.json',
  },
  {
    source: '02_design/06_usage/02_contracts/api-sia.yaml',
    app: 'sia',
    target: '06_usage/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/06_usage/02_contracts/published-usage.schema.json',
    target: '06_usage/02_code/sia/server/published-usage.schema.json',
  },
  {
    source: '02_design/06_usage/02_contracts/api-ram.yaml',
    app: 'ram',
    target: '06_usage/02_code/ram/server/contract.json',
  },
  {
    source: '02_design/06_usage/02_contracts/published-usage.schema.json',
    target: '06_usage/02_code/ram/server/published-usage.schema.json',
  },
  {
    source: '02_design/07_dashboard/02_contracts/api.yaml',
    app: 'ram',
    target: '07_dashboard/02_code/ram/server/contract.json',
  },
  {
    source: '02_design/09_discovery/02_contracts/api-expectations.yaml',
    app: 'sia',
    target: '09_discovery/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/09_discovery/02_contracts/api-journeys.yaml',
    app: 'sia',
    target: '09_discovery/02_code/sia/server/journeys-contract.json',
  },
  {
    source: '02_design/09_discovery/02_contracts/requirements.schema.json',
    target: '09_discovery/02_code/sia/server/requirements.schema.json',
  },
  {
    source: '02_design/09_discovery/02_contracts/translation-answer.schema.json',
    target: '09_discovery/02_code/sia/server/translation-answer.schema.json',
  },
  {
    source: '02_design/10_review/02_contracts/api.yaml',
    app: 'sia',
    target: '10_review/02_code/sia/server/contract.json',
  },
  {
    source: '02_design/10_review/02_contracts/reviews.schema.json',
    target: '10_review/02_code/sia/server/reviews.schema.json',
  },
  // What RAM reads. SIA has its own copy of both (AD-1).
  {
    source: '02_design/01_project/02_contracts/project-list.schema.json',
    target: '07_dashboard/02_code/ram/server/project-list.schema.json',
  },
  {
    source: '02_design/02_run/02_contracts/published-run.schema.json',
    target: '07_dashboard/02_code/ram/server/published-run.schema.json',
  },
];

/** All contracts by their path. They refer to each other. */
export function readContracts(root) {
  const files = globSync('02_design/*/0?_contracts/*.yaml', { cwd: root }).map((file) => file.replaceAll('\\', '/'));
  return new Map(files.sort().map((file) => [file, readContract(root, file)]));
}

function readContract(root, file) {
  try {
    return parse(readFileSync(join(root, file), 'utf8'));
  } catch (error) {
    throw new Error(`${file} cannot be read: ${error.message}`);
  }
}

/** The routes of a contract with what the server checks (S03-2). Answers are checked in tests, so they are not in it. */
export function serverContract(documents, source, app) {
  const document = documents.get(source);
  if (document['x-only'] && document['x-only'] !== app) throw new Error(`${source} is only for ${document['x-only']}`);
  const operations = operationsOf(document)
    .filter(({ operation }) => !operation['x-only'] || operation['x-only'] === app)
    .map(({ path, method, operation }) => {
      const whole = (value) => withoutReferences(documents, source, value);
      try {
        const parameters = whole([...(document.paths[path].parameters ?? []), ...(operation.parameters ?? [])]);
        return [
          operation.operationId,
          {
            method: method.toUpperCase(),
            address: `${document.servers?.[0].url ?? ''}${path.replace(/\{(\w+)\}/g, ':$1')}`,
            feature: operation['x-feature'],
            status: goodStatus(operation),
            ...inputOf(path, parameters),
            ...browserOf(operation, parameters),
            ...pageOf(operation, method),
            ...mostBytesOf(operation),
            ...(method === 'get' ? {} : { body: bodyOf(whole(operation.requestBody)) }),
          },
        ];
      } catch (error) {
        throw new Error(`${source} ${operation.operationId}: ${error.message}`);
      }
    });
  return { source, operations: Object.fromEntries(operations) };
}

/** Puts the place that a reference leads to in its place. A server then needs only one file. */
function withoutReferences(documents, file, value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((one) => withoutReferences(documents, file, one));
  if (typeof value.$ref === 'string') {
    const { $ref, ...more } = value;
    const other = Object.keys(more).find((name) => !['description', 'x-text'].includes(name));
    if (other) throw new Error(`"${other}" next to the reference ${$ref} is not possible`);
    const target = follow(documents, file, $ref);
    return { ...withoutReferences(documents, target.file, target.value), ...more };
  }
  return Object.fromEntries(
    Object.entries(value).map(([name, part]) => [name, withoutReferences(documents, file, part)]),
  );
}

function goodStatus(operation) {
  const good = Object.keys(operation.responses).filter((status) => status.startsWith('2'));
  if (good.length !== 1) throw new Error(`one good answer is needed, not ${good.join(' and ') || 'none'}`);
  return Number(good[0]);
}

function inputOf(path, parameters) {
  const inside = (place) => parameters.filter((one) => one.in === place);
  const other = parameters.find((one) => !['path', 'query'].includes(one.in) && one.name !== 'Request-Key');
  if (other) throw new Error(`the ${other.in} "${other.name}" is not known to the API frame`);
  const names = [...path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
  const missing = names.find((name) => !inside('path').some((one) => one.name === name));
  if (missing) throw new Error(`"${missing}" in the address has no schema`);
  const [requestKey] = inside('header');
  return {
    path: closed(inside('path')),
    query: closed(inside('query')),
    ...(requestKey ? { requestKey: requestKey.schema } : {}),
  };
}

/** Marks what gets the cookie and may set one. A repeat with a request key would get its answer without the cookie. */
function browserOf({ 'x-browser': browser }, parameters) {
  if (browser === undefined) return {};
  if (browser !== true) throw new Error('"x-browser" can only be true');
  if (parameters.some((one) => one.name === 'Request-Key'))
    throw new Error('"x-browser" is not possible with a request key');
  return { browser };
}

/** Marks the answer that is an HTML page and no JSON. Which operation may have it: see check/contracts.mjs. */
function pageOf({ 'x-page': page }, method) {
  if (page === undefined) return {};
  if (page !== true) throw new Error('"x-page" can only be true');
  if (method !== 'get') throw new Error('"x-page" is only possible with GET');
  return { page };
}

/** How large a request may be, where the 1 MB of all others is not enough. */
function mostBytesOf({ 'x-most-bytes': mostBytes }) {
  if (mostBytes === undefined) return {};
  if (!Number.isInteger(mostBytes) || mostBytes < 1)
    throw new Error('"x-most-bytes" has to be a whole number of bytes');
  return { mostBytes };
}

const closed = (parameters) => ({
  type: 'object',
  additionalProperties: false,
  required: parameters.filter((one) => one.required).map((one) => one.name),
  properties: Object.fromEntries(parameters.map((one) => [one.name, one.schema])),
});

/** A route without content refuses content: the frame reads a missing one as null. */
const bodyOf = (requestBody) => requestBody?.content['application/json'].schema ?? { type: 'null' };

function wantedFiles(root, list) {
  const documents = readContracts(root);
  const contentOf = (source, app) =>
    source.endsWith('.schema.json')
      ? JSON.parse(readFileSync(join(root, source), 'utf8'))
      : serverContract(documents, source, app);
  return list.map(({ source, app, target }) => ({
    file: join(root, '03_coding', target),
    name: `03_coding/${target}`,
    source,
    text: `${JSON.stringify(contentOf(source, app), null, 2)}\n`,
  }));
}

/** For the check command: files that somebody edited, or that are older than their contract. */
export function outdatedContracts(root, list = CONTRACTS) {
  const textOf = (file) => {
    try {
      return readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
  };
  return wantedFiles(root, list)
    .filter(({ file, text }) => textOf(file) !== text)
    .map(({ name, source }) => `ADR-009 ${name} differs from ${source}. Run "npm run contracts"`);
}

export function writeContracts(root, list = CONTRACTS) {
  for (const { file, text } of wantedFiles(root, list)) writeFileSync(file, text);
}

if (import.meta.main) writeContracts(resolve(import.meta.dirname, '../../..'));
