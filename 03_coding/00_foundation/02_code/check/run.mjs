// npm run check: everything, when a capability is complete and before a release (S10-2). The slow parts run side by side (S10-3).
// npm run check:changed: the same before every push, with only the browser tests that the change needs. See changed.mjs.
// Both with "-- --faster": the browser tests get pages that are built once, and three files run at a time (story 51, on trial).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { outdatedContracts } from '../contract-files.mjs';
import { outdatedTheme } from '../theme-files.mjs';
import { borders, buildOrder } from './borders.mjs';
import { browserCode } from './browser.mjs';
import { OWN_PAGES, pagesOfThisCheck } from './built-pages.mjs';
import { changedFiles, chosenTests } from './changed.mjs';
import { contracts } from './contracts.mjs';
import { earlierApplications, links } from './documents.mjs';
import { fileAccess, networkAccess } from './files.mjs';
import { BROWSERS } from './installed.mjs';
import { program } from './program.mjs';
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

/** Far more than each needs, so only something that never ends reaches it. */
const MINUTES = 15;
const MINUTES_IN_BROWSERS = 60;
const run = (...args) => program(args, { cwd: coding, minutes: MINUTES });

const isFaster = process.argv.includes('--faster');
/** How many browser test files run at a time. */
const FILES = isFaster ? 3 : 2;

const BROWSER_PART = 'Tests in Edge and Chrome';
const isInstalled = ([, file]) => file !== undefined;
const installed = [...BROWSERS].filter(isInstalled).map(([name]) => name);
const missing = [...BROWSERS.keys()].filter((name) => !installed.includes(name));
const chosen = process.argv.includes('--changed')
  ? chosenTests({ root, files, installed, changes: changedFiles(root) })
  : { run: ['*/01_tests/**/*.browser-test.mjs'], lines: [] };
console.log(chosen.lines.join('\n'));

/**
 * Only for a test that hangs. Some tests start SIA several times: alone that takes 5 seconds, and beside all the others up to 34.
 */
const tests = run('--test', '--test-timeout=90000', '*/01_tests/**/*.test.mjs');
const parts = {
  'Versions of Node.js and packages': () => versions({ root, running: process.version }),
  'Format and lint': () =>
    run('node_modules/@biomejs/biome/bin/biome', 'ci', '--error-on-warnings', '--colors=off', '.'),
  'Module borders': () =>
    borders({
      root,
      files,
      order: buildOrder(read('docs/feature-list.md')),
      packages: JSON.parse(read('03_coding/package.json')),
    }),
  'Access to files and the network': () => [...fileAccess({ root, files }), ...networkAccess({ root, files })],
  'Tables and SQL': () => tables({ root, files }),
  'Browser code and theme': () => [...browserCode({ root, files }), ...outdatedTheme(root)],
  Tests: () => tests,
  // After the others: a browser that gets little of the computer is too slow for what a page has to do in time.
  [BROWSER_PART]: async () => {
    if (chosen.run.length === 0) return []; // without a name the runner would look for tests by itself
    if (installed.length === 0) return ['Neither Edge nor Chrome is installed, so no page was tested'];
    const pages = isFaster ? pagesOfThisCheck(coding) : { env: OWN_PAGES, remove() {} };
    try {
      await tests;
      return await program(['--test', '--test-timeout=300000', `--test-concurrency=${FILES}`, ...chosen.run], {
        cwd: coding,
        minutes: MINUTES_IN_BROWSERS,
        env: pages.env,
      });
    } finally {
      pages.remove();
    }
  },
  'Contracts and examples': () => {
    const problems = contracts({ root, files });
    return problems.length > 0 ? problems : outdatedContracts(root); // which needs contracts that can be read
  },
  // A program of its own: the foundation uses no other module (S01-4).
  Library: () => run('08_configuration/02_code/library-file.mjs', '--check'),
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
  const part = name === BROWSER_PART && chosen.run.length === 0 ? `${name}: none needed` : name;
  console.log(`${problems.length === 0 ? 'ok    ' : 'FAILED'}  ${part}`);
  for (const problem of problems) {
    const lines = problem.split('\n').filter((line) => !line.startsWith('✔')); // the tests that passed
    console.log(lines.map((line) => `          ${line}`).join('\n'));
  }
}
if (missing.length > 0 && chosen.run.length > 0)
  console.log(`\nNot tested in ${missing.join(' and ')}, which is not installed. Its tests above did nothing.`);
const uses = housekeepingUses({ root, files });
console.log(`\nChanges without an activity entry (only jobs, sessions, imports): ${uses.join(', ') || 'none'}`);
const failed = results.filter(({ problems }) => problems.length > 0).length;
console.log(failed === 0 ? '\nEverything is right.' : `\n${failed} of ${results.length} parts failed.`);
process.exitCode = failed === 0 ? 0 : 1;
