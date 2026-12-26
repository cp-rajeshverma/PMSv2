// Fixed versions of packages and of Node.js (S10-4).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export function versions({ root, running }) {
  const read = (name) => readFileSync(join(root, '03_coding', name), 'utf8');
  const wanted = JSON.parse(read('package.json'));
  const locked = JSON.parse(read('package-lock.json')).packages[''];
  const node = wanted.engines.node;
  const problems = [];

  for (const kind of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(wanted[kind] ?? {})) {
      if (!/^\d+\.\d+\.\d+$/.test(version)) problems.push(`S10-4 ${name}: "${version}" is not one fixed version`);
    }
    if (!isDeepStrictEqual(wanted[kind] ?? {}, locked[kind] ?? {})) {
      problems.push(`S10-4 ${kind}: the lock file does not fit package.json. Run "npm install"`);
    }
  }
  if (read('.nvmrc').trim() !== node) problems.push(`S10-4 .nvmrc and package.json name different versions of Node.js`);
  if (running !== `v${node}`) problems.push(`S10-4 this is Node.js ${running}, but ${node} is needed`);
  return problems;
}
