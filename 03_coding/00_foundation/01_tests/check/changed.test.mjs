// Which browser tests npm run check:changed runs. The repository in here is invented.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { browserChoice, changedFiles, chosenTests } from '../../02_code/check/changed.mjs';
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

test('S10-2: a contract of a capability without code is a document, until a browser test reads it', (t) => {
  const files = ['02_design/09_new/02_contracts/api.yaml', '02_design/09_new/02_contracts/examples/readNew.json'];
  const { run, left, reasons } = choose(t, files);
  assert.deepEqual(run, []);
  assert.equal(left.length, ALL.length);
  assert.match(reasons.join('\n'), /api\.yaml: a contract of a capability without code.*no browser/);
  const named = {
    [at('05_vision', '01_tests/chunk-pages.mjs')]: 'export const example = (name) => read(`02_design/09_new/${name}`);',
  };
  assert.deepEqual(choose(t, files, { more: named }).run, both('05_vision chunks'));
  // With its first code it is judged like all others.
  const begun = { [at('09_new', '02_code/sia/server/service.mjs')]: '' };
  assert.match(choose(t, files, { more: begun }).reasons.join('\n'), /api\.yaml: 09_new/);
});

test('S10-2: documents, checks and tools need no browser', (t) => {
  const documents = [
    'README.md',
    '03_coding/README.md',
    '02_design/02_run/01_solution/solution.md',
    '02_design/02_run/01_solution/tables.sql',
    '02_design/02_run/01_solution/tables-models.sql',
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
    at('09_new', '02_code/sia/server/service.mjs'), // its code is gone, and nobody knows who used it
  ];
  for (const file of unknown) {
    const { run, reasons } = choose(t, [file]);
    assert.deepEqual(run, EVERYTHING, file);
    assert.match(reasons.join('\n'), /cannot tell/, file);
  }
  const gone = at('05_vision', '01_tests/chunk-pages.mjs');
  assert.deepEqual(choose(t, [gone], { more: { [gone]: undefined } }).run, EVERYTHING);
});

test('S10-2: a start that hands something over in a way nobody can read runs everything', (t) => {
  const start = at('00_foundation', '02_code/sia/modules.mjs');
  const changes = [
    ['usageService({ database, runs })', 'make(usageService)'],
    ['import { libraryService }', 'import * as libraryService'],
    ['  let projects;', '  let projects;\n  const list = () => library.current();'],
    ['  return { usage', '  projects.useLibrary(library.current);\n  return { usage'],
    ['  return { usage', '  const other = usageService({});\n  return { usage'],
  ];
  for (const [from, to] of changes) {
    assert.ok(FILES[start].includes(from), from);
    const more = { [start]: FILES[start].replace(from, to) };
    const { run, reasons } = choose(t, [at('08_configuration', '02_code/sia/server/service.mjs')], { more });
    assert.deepEqual(run, EVERYTHING, to);
    assert.match(reasons.join(), /cannot read/);
  }
});

test('S10-2: what runs and what does not is said, and only an installed browser is enough alone', (t) => {
  const root = folderWith(t, FILES);
  const files = Object.keys(FILES);
  const frame = { files: [at('00_foundation', '02_code/packages/browser/frame.mjs')] };
  const { run, lines } = chosenTests({ root, files, installed: ['Edge', 'Chrome'], changes: frame });
  assert.equal(run.length, 8);
  assert.ok(run.includes('01_project/01_tests/pages-edge.browser-test.mjs'));
  const text = lines.join('\n');
  for (const part of ['Changed since main (1)', 'that run (8 of 14)', 'Left out (6)', 'Edge is enough'])
    assert.ok(text.includes(part), part);
  const chrome = chosenTests({ root, files, installed: ['Chrome'], changes: frame });
  assert.ok(chrome.run.includes('01_project/01_tests/pages-chrome.browser-test.mjs'));
  const unknown = chosenTests({ root, files, installed: ['Edge'], changes: { problem: 'no main' } });
  assert.equal(unknown.run.length, ALL.length);
  assert.match(unknown.lines.join(), /All browser tests run.*no main/);
  assert.deepEqual(chosenTests({ root, files, installed: ['Edge'], changes: { files: [] } }).run, []);
});

test('S10-2: the start of SIA and RAM can be read, so a change in one capability does not run everything', () => {
  const root = resolve(import.meta.dirname, '../../../..');
  const list = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 100_000_000 });
  const files = list.split('\0').filter((file) => file && existsSync(join(root, file)));
  const changed = [at('07_dashboard', '02_code/ram/server/service.mjs')];
  const { reasons } = browserChoice({ root, files, changed, one: 'Edge' });
  assert.doesNotMatch(reasons.join('\n'), /cannot tell/);
});

/** A repository with these files committed on main. Few calls, because each starts a program. */
function repository(t, files) {
  const root = folderWith(t, files);
  const settings = ['-c', 'user.name=x', '-c', 'user.email=x@y.example', '-c', 'core.autocrlf=false'];
  const git = (...args) => execFileSync('git', [...settings, ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  const write = (name, text) => writeFileSync(join(root, name), text);
  git('init', '--quiet', '--initial-branch=main');
  git('add', '.');
  git('commit', '--quiet', '-m', 'one');
  return { root, git, write, changed: () => changedFiles(root) };
}

test('S10-2: what differs from main is found, also when it is not committed, new, gone or undone', (t) => {
  const files = { 'a.md': 'a', 'b.md': 'b', 'c.md': 'c', 'd.md': 'd', 'e.md': 'e', '.gitignore': 'secret' };
  const { root, git, write, changed } = repository(t, files);
  git('switch', '--quiet', '-c', 'work');
  assert.deepEqual(changed().files, []);
  write('a.md', 'committed');
  write('e.md', 'committed');
  git('commit', '--quiet', '-a', '-m', 'two');
  write('b.md', 'staged');
  git('add', '.');
  write('c.md', 'only on disk');
  rmSync(join(root, 'd.md'));
  write('e.md', 'e'); // undone on disk, but the commit is what is pushed
  write('ä new.md', 'new');
  write('secret', 'ignored');
  assert.deepEqual(changed().files, ['a.md', 'b.md', 'c.md', 'd.md', 'e.md', 'ä new.md']);
});

test('S10-2: origin/main counts before the own main, and what came into it later is no change', (t) => {
  const { git, write, changed } = repository(t, { 'a.md': 'a', 'b.md': 'b' });
  write('b.md', 'later');
  git('commit', '--quiet', '-a', '-m', 'of somebody else');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('switch', '--quiet', '-c', 'work', 'HEAD~1');
  write('a.md', 'mine');
  git('commit', '--quiet', '-a', '-m', 'two');
  git('branch', '--quiet', '--force', 'main', 'work'); // holds the work already
  assert.deepEqual(changed().files, ['a.md']);
});

test('S10-2: when main cannot be compared with, nobody claims that nothing was changed', (t) => {
  const { git, changed } = repository(t, { 'a.md': 'a' });
  assert.match(changed().problem, /this is the branch main/); // the work could be in it already
  git('update-ref', 'refs/remotes/origin/main', git('commit-tree', 'HEAD^{tree}', '-m', 'alone').trim());
  assert.match(changed().problem, /no common commit/);
  assert.match(changedFiles(folderWith(t, { 'a.md': 'a' })).problem, /main is not here/);
});
