// npm run check: everything that has to be right before a merge (S10-2). The slow parts run side by side (S10-3).
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { outdatedContracts } from '../contract-files.mjs';
import { outdatedTheme } from '../theme-files.mjs';
import { borders, buildOrder } from './borders.mjs';
import { browserCode } from './browser.mjs';
import { contracts } from './contracts.mjs';
import { earlierApplications, links } from './documents.mjs';
import { fileAccess } from './files.mjs';
import { requirements } from './requirements.mjs';
import { secrets } from './secrets.mjs';
import { housekeepingUses, tables } from './tables.mjs';
import { versions } from './versions.mjs';

const coding = resolve(import.meta.dirname, '../../..');
const root = resolve(coding, '..');
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 100_000_000,
})
  .split('\0')
  .filter((file) => file && existsSync(join(root, file)));
const read = (file) => readFileSync(join(root, file), 'utf8');

/** Runs a Node.js program. Its output is a problem only when it fails. */
const program = (...args) =>
  new Promise((done) => {
    execFile(process.execPath, args, { cwd: coding, maxBuffer: 100_000_000 }, (error, out, err) =>
      done(error ? [`${out}${err}`.trim() || error.message] : []),
    );
  });

const tests = program('--test', '--test-timeout=30000', '*/01_tests/**/*.test.mjs');
const parts = {
  'Versions of Node.js and packages': () => versions({ root, running: process.version }),
  'Format and lint': () =>
    program('node_modules/@biomejs/biome/bin/biome', 'ci', '--error-on-warnings', '--colors=off', '.'),
  'Module borders': () =>
    borders({
      root,
      files,
      order: buildOrder(read('docs/feature-list.md')),
      packages: JSON.parse(read('03_coding/package.json')),
    }),
  'Access to files': () => fileAccess({ root, files }),
  'Tables and SQL': () => tables({ root, files }),
  'Browser code and theme': () => [...browserCode({ root, files }), ...outdatedTheme(root)],
  Tests: () => tests,
  // After the others: a browser that gets little of the computer is too slow for what a page has to do in time.
  'Tests in Edge and Chrome': async () => {
    await tests;
    return program('--test', '--test-timeout=300000', '--test-concurrency=2', '*/01_tests/**/*.browser-test.mjs');
  },
  'Contracts and examples': () => {
    const problems = contracts({ root, files });
    return problems.length > 0 ? problems : outdatedContracts(root); // which needs contracts that can be read
  },
  // A program of its own: the foundation uses no other module (S01-4).
  Library: () => program('08_configuration/02_code/library-file.mjs', '--check'),
  'Requirements and tests': () => requirements({ root, files }),
  'Links in documents': () => links({ root, files }),
  'Words in documents': () => earlierApplications({ root, files }),
  'Search for keys': () => secrets({ root, files }),
};

const results = await Promise.all(
  Object.entries(parts).map(async ([name, run]) => {
    try {
      return { name, problems: await run() };
    } catch (error) {
      return { name, problems: [`this part could not run: ${error.stack}`] };
    }
  }),
);
for (const { name, problems } of results) {
  console.log(`${problems.length === 0 ? 'ok    ' : 'FAILED'}  ${name}`);
  for (const problem of problems) {
    const lines = problem.split('\n').filter((line) => !line.startsWith('✔')); // the tests that passed
    console.log(lines.map((line) => `          ${line}`).join('\n'));
  }
}
const uses = housekeepingUses({ root, files });
console.log(`\nChanges without an activity entry (only jobs, sessions, imports): ${uses.join(', ') || 'none'}`);
const failed = results.filter(({ problems }) => problems.length > 0).length;
console.log(failed === 0 ? '\nEverything is right.' : `\n${failed} of ${results.length} parts failed.`);
process.exitCode = failed === 0 ? 0 : 1;
