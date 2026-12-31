// Which browser tests npm run check:changed runs. The repository in here is invented.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { browserChoice, changedFiles } from '../../02_code/check/changed.mjs';
import { folderWith } from '../folder.mjs';

const at = (capability, rest) => `03_coding/${capability}/${rest}`;
const pair = (capability, name, text) =>
  ['edge', 'chrome'].map((browser) => [at(capability, `01_tests/${name}-${browser}.browser-test.mjs`), text]);
const service = (name) => `export const ${name} = () => {};`;
const importService = (name, capability, app = 'sia') =>
  `import { ${name} } from '../../../${capability}/02_code/${app}/server/service.mjs';`;

/**
 * 05_vision and 06_usage use the pages of 02_run, 05_vision gets the library of 08_configuration at the start, and the tests of
 * 06_usage use a helper of 05_vision. The tests of all of them put the whole of SIA together with place.mjs of 01_project.
 */
const FILES = {
  'README.md': '# x',
  'docs/usage/token-log.csv': 'a',
  'library/domains.yaml': 'a: 1',
  'library/templates/vision/draft.md': 'a prompt',
  '01_mockup/00_foundation/theme/tokens.css': 'a {}',
  '01_mockup/02_run/01_ux/runs.html': '<p>',
  '02_design/00_foundation/05_contracts/common.yaml': 'a: 1',
  '02_design/02_run/01_solution/solution.md': '# x',
  '02_design/02_run/02_contracts/api.yaml': 'a: 1',
  '02_design/06_usage/02_contracts/examples/readUsage.json': '{}',
  '03_coding/package.json': '{}',
  '03_coding/README.md': '# x',
  [at('00_foundation', '02_code/check/run.mjs')]: '',
  [at('00_foundation', '02_code/packages/browser/first.mjs')]: '',
  [at('00_foundation', '02_code/packages/browser/frame.mjs')]: '',
  [at('00_foundation', '02_code/packages/browser/tokens.css')]: '',
  [at('00_foundation', '02_code/packages/browser/theme.css')]: "@import './tokens.css';",
  [at('00_foundation', '02_code/sia/browser/application.mjs')]: [
    "import '../../packages/browser/frame.mjs';",
    "import '../../../../04_user-access/02_code/packages/browser/pages.mjs';",
    ...['01_project', '02_run', '05_vision', '06_usage'].map(
      (one) => `import '../../../../${one}/02_code/sia/browser/pages.mjs';`,
    ),
  ].join('\n'),
  [at('00_foundation', '02_code/sia/modules.mjs')]: [
    importService('projectService', '01_project'),
    importService('runService', '02_run'),
    importService('visionService', '05_vision'),
    importService('usageService', '06_usage'),
    importService('libraryService', '08_configuration'),
    'export function modulesOf({ database }) {',
    '  let projects;',
    '  const library = libraryService({ database });',
    '  projects = projectService({ database });',
    '  const runs = runService({ database, projects });',
    '  const usage = usageService({ database, runs });',
    '  const { questionSet, template } = library;',
    '  const vision = visionService({ ...{ database, runs }, library: { questionSet, rules: (id) => [template(id)] } });',
    '  return { usage, vision };',
    '}',
  ].join('\n'),
  [at('00_foundation', '02_code/sia/start.mjs')]: "import { modulesOf } from './modules.mjs';",
  [at('00_foundation', '01_tests/browser.mjs')]: '',
  [at('00_foundation', '01_tests/check.test.mjs')]: '',
  [at('01_project', '01_tests/place.mjs')]: [
    ...['02_run', '05_vision', '06_usage', '08_configuration'].map(
      (one) => `import '../../${one}/02_code/sia/server/service.mjs';`,
    ),
    "import { modulesOf } from '../../00_foundation/02_code/sia/modules.mjs';",
    '// 05_vision is only named here',
  ].join('\n'),
  [at('01_project', '01_tests/save.test.mjs')]: "import './only-server.mjs';",
  [at('01_project', '01_tests/only-server.mjs')]: '',
  [at('01_project', '02_code/sia/server/service.mjs')]: service('projectService'),
  [at('01_project', '02_code/sia/browser/pages.mjs')]: '',
  [at('02_run', '02_code/sia/server/service.mjs')]: service('runService'),
  [at('02_run', '02_code/sia/server/database/001_tables.sql')]: '',
  [at('02_run', '02_code/sia/browser/pages.mjs')]: '',
  [at('02_run', '02_code/tool.mjs')]: '',
  [at('04_user-access', '01_tests/site.mjs')]: '',
  [at('04_user-access', '02_code/packages/browser/pages.mjs')]: '',
  [at('05_vision', '01_tests/site.mjs')]: "import '../../01_project/01_tests/place.mjs';",
  [at('05_vision', '01_tests/chunk-pages.mjs')]: "import './site.mjs';",
  [at('05_vision', '02_code/sia/server/service.mjs')]: service('visionService'),
  [at('05_vision', '02_code/sia/browser/pages.mjs')]:
    "import '../../../../02_run/02_code/sia/browser/pages.mjs';\nimport './chunk.mjs';",
  [at('05_vision', '02_code/sia/browser/chunk.mjs')]: '',
  [at('06_usage', '02_code/sia/server/service.mjs')]: service('usageService'),
  [at('06_usage', '02_code/sia/browser/pages.mjs')]: "import '../../../../02_run/02_code/sia/browser/pages.mjs';",
  [at('08_configuration', '02_code/sia/server/service.mjs')]: service('libraryService'),
  [at('08_configuration', '02_code/sia/server/library.json')]: '{}',
  ...Object.fromEntries([
    ...pair('00_foundation', 'frame', "import './browser.mjs';"),
    ...pair('01_project', 'pages', "import '../../00_foundation/01_tests/browser.mjs';\nimport './place.mjs';"),
    ...pair(
      '02_run',
      'pages',
      "import '../../01_project/01_tests/place.mjs';\nimport '../../04_user-access/01_tests/site.mjs';",
    ),
    ...pair('04_user-access', 'pages', "import './site.mjs';"),
    ...pair('05_vision', 'chunks', "import './chunk-pages.mjs';"),
    ...pair('05_vision', 'pages', "import './site.mjs';\nimport '../../04_user-access/01_tests/site.mjs';"),
    ...pair('06_usage', 'pages', "import '../../05_vision/01_tests/site.mjs';"),
  ]),
};
const ALL = Object.keys(FILES).filter((file) => file.endsWith('.browser-test.mjs'));

/** more: files with another text, or without one when they are gone. Gives short names: "05_vision chunks-edge". */
function choose(t, changed, { more = {}, one = 'Edge' } = {}) {
  const present = Object.fromEntries(Object.entries({ ...FILES, ...more }).filter(([, text]) => text !== undefined));
  const root = folderWith(t, present);
  const { run, left, reasons } = browserChoice({ root, files: Object.keys(present), changed, one });
  const short = (file) => file.replace(/^03_coding\/([^/]+)\/01_tests\/(.*)\.browser-test\.mjs$/, '$1 $2');
  assert.deepEqual(
    [...run, ...left.map(({ file }) => file)].sort(),
    Object.keys(present)
      .filter((file) => ALL.includes(file))
      .sort(),
  );
  assert.ok(
    left.every(({ why }) => why),
    'What is left out has a reason',
  );
  return { run: run.map(short).sort(), left: left.map(({ file, why }) => [short(file), why]), reasons };
}
const both = (...names) => names.flatMap((name) => [`${name}-chrome`, `${name}-edge`]).sort();
const edge = (...names) => names.map((name) => `${name}-edge`).sort();
const EVERY = ['00_foundation frame', '01_project pages', '02_run pages', '04_user-access pages', '05_vision chunks'];
const EVERYTHING = both(...EVERY, '05_vision pages', '06_usage pages');

test('S10-2: a change in one capability runs its browser tests and those of whoever uses it, in both browsers', (t) => {
  const { run, left } = choose(t, [at('02_run', '02_code/sia/browser/pages.mjs')]);
  assert.deepEqual(run, both('02_run pages', '05_vision chunks', '05_vision pages', '06_usage pages'));
  assert.deepEqual(
    new Set(left.map(([, why]) => why)),
    new Set(['it does not use what was changed, or only through another capability']),
  );
  // Not 01_project, although its place.mjs puts the whole of SIA together.
  assert.deepEqual(choose(t, [at('06_usage', '02_code/sia/server/service.mjs')]).run, both('06_usage pages'));
  assert.deepEqual(choose(t, [at('02_run', '02_code/sia/server/database/001_tables.sql')]).run, run);
});

test('S10-2: what the start hands to a module counts as used, also through another name', (t) => {
  const wanted = both('05_vision chunks', '05_vision pages', '06_usage pages');
  // 05_vision gets the library. Its site is what the tests of 06_usage start with.
  const run = choose(t, [at('08_configuration', '02_code/sia/server/service.mjs')]).run;
  assert.deepEqual(run, both('05_vision chunks', '05_vision pages'));
  assert.deepEqual(choose(t, ['library/domains.yaml']).run, run);
  assert.deepEqual(choose(t, ['library/templates/vision/draft.md']).run, run); // a prompt, and no document
  // A page is not handed over at the start, only imported.
  assert.deepEqual(choose(t, [at('05_vision', '02_code/sia/browser/chunk.mjs')]).run, wanted);
  assert.deepEqual(
    choose(t, [at('01_project', '02_code/sia/browser/pages.mjs')]).run.includes('02_run pages-edge'),
    true,
  );
});

test('S10-2: shared code runs both browsers of the foundation, and one for all others', (t) => {
  for (const file of [
    '02_code/packages/browser/frame.mjs',
    '02_code/sia/modules.mjs',
    '02_code/packages/browser/tokens.css',
  ]) {
    const { run, left } = choose(t, [at('00_foundation', file)]);
    const others = EVERYTHING.filter((name) => name.endsWith('-edge'));
    assert.deepEqual(run, [...new Set([...both('00_foundation frame'), ...others])].sort(), file);
    assert.match(left[0][1], /only shared code.*Edge is enough/);
  }
  const chrome = choose(t, [at('00_foundation', '02_code/packages/browser/frame.mjs')], { one: 'Chrome' }).run;
  assert.equal(chrome.filter((name) => name.endsWith('-edge')).length, 1);
});

test('S10-2: signing in is shared code', (t) => {
  const { run } = choose(t, [at('04_user-access', '02_code/packages/browser/pages.mjs')]);
  const others = EVERYTHING.filter((name) => name.endsWith('-edge'));
  assert.deepEqual(run, [...new Set([...both('04_user-access pages'), ...others])].sort());
});

test('S10-2: the theme of the mockup is shared code, and its other pages are documents', (t) => {
  assert.equal(choose(t, ['01_mockup/00_foundation/theme/tokens.css']).run.length, 8);
  assert.deepEqual(choose(t, ['01_mockup/02_run/01_ux/runs.html']).run, []);
});

test('S10-2: a test helper runs what imports it, elsewhere in one browser', (t) => {
  assert.deepEqual(
    choose(t, [at('00_foundation', '01_tests/browser.mjs')]).run,
    [...both('00_foundation frame'), ...edge('01_project pages')].sort(),
  );
  assert.deepEqual(choose(t, [at('05_vision', '01_tests/chunk-pages.mjs')]).run, both('05_vision chunks'));
  assert.deepEqual(
    choose(t, [at('05_vision', '01_tests/site.mjs')]).run,
    [...both('05_vision chunks', '05_vision pages'), ...edge('06_usage pages')].sort(),
  );
  assert.deepEqual(choose(t, [at('01_project', '01_tests/only-server.mjs')]).run, []);
  assert.deepEqual(choose(t, [at('01_project', '01_tests/save.test.mjs')]).run, []);
  assert.deepEqual(choose(t, [at('05_vision', '01_tests/chunks-chrome.browser-test.mjs')]).run, [
    '05_vision chunks-chrome',
  ]);
});

test('S10-2: a contract runs its capability and whoever uses it or names it. The common one is shared', (t) => {
  const run = both('02_run pages', '05_vision chunks', '05_vision pages', '06_usage pages');
  assert.deepEqual(choose(t, ['02_design/02_run/02_contracts/api.yaml']).run, run);
  const named = {
    [at('01_project', '01_tests/place.mjs')]: 'export const example = (name) => read(`02_design/06_usage/${name}`);',
  };
  const example = '02_design/06_usage/02_contracts/examples/readUsage.json';
  assert.deepEqual(choose(t, [example]).run, both('06_usage pages'));
  assert.ok(choose(t, [example], { more: named }).run.includes('01_project pages-chrome'));
  assert.equal(choose(t, ['02_design/00_foundation/05_contracts/common.yaml']).run.length, 8);
});

test('S10-2: documents, checks and tools need no browser', (t) => {
  const documents = [
    'README.md',
    '03_coding/README.md',
    '02_design/02_run/01_solution/solution.md',
    'docs/usage/token-log.csv',
  ];
  const { run, left, reasons } = choose(t, documents);
  assert.deepEqual(run, []);
  assert.equal(left.length, ALL.length);
  assert.match(reasons.join('\n'), /README\.md.*document/);
  assert.deepEqual(choose(t, [at('00_foundation', '02_code/check/run.mjs'), at('02_run', '02_code/tool.mjs')]).run, []);
  assert.deepEqual(choose(t, []).run, []);
});

test('S10-2: several changes add up, and a capability that was changed itself gets both browsers', (t) => {
  const { run } = choose(t, [
    'README.md',
    at('00_foundation', '02_code/packages/browser/frame.mjs'),
    at('06_usage', '02_code/sia/browser/pages.mjs'),
  ]);
  assert.equal(run.length, 9);
  assert.ok(run.includes('06_usage pages-chrome'));
});

test('S10-2: when it cannot tell, everything runs', (t) => {
  const unknown = [
    '03_coding/package.json',
    'something.new',
    at('01_project', '01_tests/data.csv'),
    '02_design/02_run/other.yaml',
    '02_design/09_new/02_contracts/api.yaml', // nobody knows yet who uses it
  ];
  for (const file of unknown) {
    const { run, reasons } = choose(t, [file]);
    assert.deepEqual(run, EVERYTHING, file);
    assert.match(reasons.join('\n'), /cannot tell/, file);
  }
  const gone = at('05_vision', '01_tests/chunk-pages.mjs');
  assert.deepEqual(choose(t, [gone], { more: { [gone]: undefined } }).run, EVERYTHING);
  // A module that is made in another way than the others: nobody sees what it gets.
  const start = at('00_foundation', '02_code/sia/modules.mjs');
  const more = { [start]: FILES[start].replace('usageService({ database, runs })', 'make(usageService)') };
  assert.deepEqual(choose(t, [at('01_project', '02_code/sia/server/service.mjs')], { more }).run, EVERYTHING);
});

test('S10-2: the start of SIA and RAM can be read, so a change in one capability does not run everything', () => {
  const root = resolve(import.meta.dirname, '../../../..');
  const list = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 100_000_000 });
  const files = list.split('\0').filter((file) => file && existsSync(join(root, file)));
  const changed = [at('07_dashboard', '02_code/ram/server/service.mjs')];
  const { reasons } = browserChoice({ root, files, changed, one: 'Edge' });
  assert.doesNotMatch(reasons.join('\n'), /cannot tell/);
});

test('S10-2: what differs from main is found, also when it is not committed, new or gone', (t) => {
  const root = folderWith(t, { 'a.md': 'a', 'b.md': 'b', 'c.md': 'c', 'd.md': 'd', '.gitignore': 'secret' });
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@y.example', ...args], { cwd: root });
  git('init', '--quiet', '--initial-branch=main');
  const nothing = changedFiles(root);
  assert.equal(nothing.files, undefined); // no commit, so nobody can tell
  assert.match(nothing.problem, /main/);
  git('add', '.');
  git('commit', '--quiet', '-m', 'one');
  assert.deepEqual(changedFiles(root).files, []);
  git('switch', '--quiet', '-c', 'work');
  writeFileSync(join(root, 'a.md'), 'committed');
  git('commit', '--quiet', '-a', '-m', 'two');
  writeFileSync(join(root, 'b.md'), 'staged');
  git('add', '.');
  writeFileSync(join(root, 'c.md'), 'only on disk');
  rmSync(join(root, 'd.md'));
  writeFileSync(join(root, 'ä new.md'), 'new');
  writeFileSync(join(root, 'secret'), 'ignored');
  assert.deepEqual(changedFiles(root).files, ['a.md', 'b.md', 'c.md', 'd.md', 'ä new.md']);
  // What came into main later is not a change of this branch.
  git('stash', '--quiet', '--include-untracked');
  git('switch', '--quiet', 'main');
  writeFileSync(join(root, 'c.md'), 'later');
  git('commit', '--quiet', '-a', '-m', 'three');
  git('switch', '--quiet', 'work');
  assert.deepEqual(changedFiles(root).files, ['a.md']);
});
