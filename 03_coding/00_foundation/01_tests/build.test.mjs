import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { build as buildFiles, buildNumberFor } from '../02_code/build.mjs';
import { folderWith } from './folder.mjs';

const START = "import { name } from '../packages/shared.mjs';\nimport 'used';\nconsole.log(name);\n";
const source = {
  'package.json': { version: '0.1.0', type: 'module', engines: { node: '26.15.1' } },
  'package-lock.json': {
    packages: {
      '': {
        dependencies: { used: '1.0.0', '@anthropic-ai/sdk': '1.0.0' },
        optionalDependencies: { 'other-system': '1.0.0' },
      },
      'node_modules/used': { version: '1.0.0', dependencies: { behind: '1.0.0' } },
      'node_modules/behind': { version: '1.0.0' },
      'node_modules/@anthropic-ai/sdk': { version: '1.0.0', dependencies: { behind: '2.0.0', 'only-sia': '1.0.0' } },
      'node_modules/@anthropic-ai/sdk/node_modules/behind': { version: '2.0.0' },
      'node_modules/only-sia': { version: '1.0.0' },
      'node_modules/tool': { version: '1.0.0', dev: true },
      'node_modules/other-system': { version: '1.0.0', optional: true },
    },
  },
  'node_modules/used/package.json': { name: 'used', version: '1.0.0', main: 'index.js' },
  'node_modules/used/index.js': '',
  'node_modules/used/index.js.map': '{}',
  'node_modules/used/index.d.ts': '',
  'node_modules/used/LICENSE': 'licence of used',
  'node_modules/behind/package.json': { name: 'behind', version: '1.0.0' },
  'node_modules/@anthropic-ai/sdk/package.json': { name: '@anthropic-ai/sdk', version: '1.0.0' },
  'node_modules/@anthropic-ai/sdk/node_modules/behind/package.json': { name: 'behind', version: '2.0.0' },
  'node_modules/only-sia/package.json': { name: 'only-sia', version: '1.0.0' },
  'node_modules/tool/package.json': { name: 'tool' },
  '00_foundation/01_tests/a.test.mjs': '',
  '00_foundation/02_code/build.mjs': '',
  '00_foundation/02_code/packages/shared.mjs': "export const name = 'shared part';\n",
  '00_foundation/02_code/sia/start.mjs': START,
  '00_foundation/02_code/ram/start.mjs': START,
  '01_project/02_code/sia/server/service.mjs': '// project',
};
// The list of files is what Git knows. Here that is everything in the source.
const build = (options) => buildFiles({ files: Object.keys(source), ...options });
const json = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'));

test('S10-6: each application is built alone, without the code of the other', (t) => {
  const coding = folderWith(t, source);
  build({ coding, app: 'sia', number: 'one' });
  assert.equal(existsSync(join(coding, 'dist/ram')), false);
  build({ coding, app: 'ram', number: 'two' });

  const files = (app) =>
    readdirSync(join(coding, 'dist', app), { recursive: true }).map((file) => file.replaceAll('\\', '/'));
  assert.ok(files('sia').includes('01_project/02_code/sia/server/service.mjs'));
  assert.ok(!files('sia').some((file) => file.split('/').includes('ram')));
  assert.ok(!files('ram').some((file) => file.split('/').includes('sia') || file.startsWith('01_project')));
  assert.equal(json(coding, 'dist/sia/build.json').number, 'one');
  assert.equal(json(coding, 'dist/ram/build.json').number, 'two');
});

test('AD-1: both applications get the same copy of the shared packages', (t) => {
  const coding = folderWith(t, source);
  for (const app of ['sia', 'ram']) build({ coding, app, number: '1' });
  const shared = (app) => readFileSync(join(coding, 'dist', app, '00_foundation/02_code/packages/shared.mjs'), 'utf8');
  assert.equal(shared('sia'), "export const name = 'shared part';\n");
  assert.equal(shared('ram'), shared('sia'));
});

test('ADR-013: only SIA gets the package of the model provider, with those behind it', (t) => {
  const coding = folderWith(t, source);
  const has = (app, name) => existsSync(join(coding, 'dist', app, 'node_modules', name));
  const names = ['used', 'behind', '@anthropic-ai/sdk', '@anthropic-ai/sdk/node_modules/behind', 'only-sia', 'tool'];
  for (const app of ['sia', 'ram']) build({ coding, app, number: '1' });
  assert.deepEqual(
    ['sia', 'ram'].map((app) => names.filter((name) => has(app, name))),
    [names.slice(0, 5), ['used', 'behind']],
  );
});

test('a build starts without the source, and has the needed packages but no tools or tests', (t) => {
  const coding = folderWith(t, source);
  const elsewhere = folderWith(t, {});
  build({ coding, app: 'sia', number: '1', dist: elsewhere });
  const sia = join(elsewhere, 'sia');
  const entry = json(sia, 'package.json').scripts.start.replace(/^node /, '');
  assert.equal(execFileSync(process.execPath, [entry], { cwd: sia, encoding: 'utf8' }).trim(), 'shared part');
  assert.deepEqual(readdirSync(join(sia, 'node_modules')), ['@anthropic-ai', 'behind', 'only-sia', 'used']);
  assert.deepEqual(readdirSync(join(sia, '00_foundation')), ['02_code']);
  assert.deepEqual(readdirSync(join(sia, '00_foundation/02_code')).sort(), ['packages', 'sia']);
});

test('a package is delivered with its licence, and without what Node.js never loads', (t) => {
  const coding = folderWith(t, source);
  build({ coding, app: 'ram', number: '1' });
  const files = readdirSync(join(coding, 'dist/ram/node_modules/used')).sort();
  assert.deepEqual(files, ['LICENSE', 'index.js', 'package.json']);
});

test('a new build leaves nothing of the earlier one', (t) => {
  const coding = folderWith(t, source);
  build({ coding, app: 'sia', number: '1' });
  writeFileSync(join(coding, 'dist/sia/left-over.txt'), 'x');
  build({ coding, app: 'sia', number: '2' });
  assert.equal(existsSync(join(coding, 'dist/sia/left-over.txt')), false);
});

test('a failed build keeps the earlier one and names the missing package', (t) => {
  const coding = folderWith(t, source);
  build({ coding, app: 'sia', number: '1' });
  const lock = json(coding, 'package-lock.json');
  lock.packages['node_modules/not-installed'] = { version: '1.0.0' };
  lock.packages[''].dependencies['not-installed'] = '1.0.0';
  writeFileSync(join(coding, 'package-lock.json'), JSON.stringify(lock));
  assert.throws(() => build({ coding, app: 'sia', number: '2' }), /not-installed/);
  assert.equal(json(coding, 'dist/sia/build.json').number, '1');
});

test('an unknown application is refused', (t) => {
  assert.throws(() => build({ coding: folderWith(t, source), app: '../x', number: '1' }), /sia or ram/);
});

test('S10-5: the build number holds time and commit, and says when files were not committed', () => {
  const time = new Date('2026-12-27T09:05:07Z');
  assert.equal(buildNumberFor({ time, commit: '2dd07d0', changed: false }), '20261227-090507-2dd07d0');
  assert.equal(buildNumberFor({ time, commit: '2dd07d0', changed: true }), '20261227-090507-2dd07d0-changed');
});

test('S05-8: a file that Git ignores is not delivered', (t) => {
  const ignored = '00_foundation/02_code/sia/.env';
  const coding = folderWith(t, { ...source, [ignored]: 'MAIL=1' });
  build({ coding, app: 'sia', number: '1' });
  assert.equal(existsSync(join(coding, 'dist/sia', ignored)), false);
});

test('a build that is in use stays complete when a new one cannot replace it', async (t) => {
  const coding = folderWith(t, source);
  build({ coding, app: 'sia', number: '1' });
  const inside = join(coding, 'dist/sia/node_modules');
  const user = spawn(process.execPath, ['-e', "console.log('up'); setInterval(() => {}, 1000)"], { cwd: inside });
  const ended = new Promise((done) => user.on('close', done));
  await new Promise((up) => user.stdout.once('data', up));
  try {
    // Windows refuses to move a folder that is in use. Elsewhere the new build simply takes its place.
    if (process.platform === 'win32') {
      assert.throws(() => build({ coding, app: 'sia', number: '2', patience: 200 }), /in use/);
      assert.equal(json(coding, 'dist/sia/build.json').number, '1');
    } else {
      build({ coding, app: 'sia', number: '2' });
    }
    assert.ok(existsSync(join(inside, 'used/index.js')));
    assert.ok(existsSync(join(coding, 'dist/sia/package.json')));
  } finally {
    user.kill();
    await ended;
  }
});

test('S10-4: a package that is installed in another version than locked is refused', (t) => {
  const coding = folderWith(t, { ...source, 'node_modules/used/package.json': { name: 'used', version: '0.9.0' } });
  assert.throws(() => build({ coding, app: 'sia', number: '1' }), /used.*0\.9\.0.*1\.0\.0/);
});

test('RULE-ACC-28: each build has its own command for the first person, and the file is there', (t) => {
  const dist = folderWith(t, {});
  const coding = folderWith(t, source);
  for (const app of ['sia', 'ram']) {
    build({ coding, app, number: '1', dist });
    const file = json(join(dist, app), 'package.json').scripts['first-person'].replace(/^node /, '');
    assert.ok(file.includes(`/${app}/`), file);
    assert.ok(existsSync(join(import.meta.dirname, '../..', file)));
  }
});

test('RULE-CFG-13: a build of SIA has the command for the library, and RAM has none', (t) => {
  const dist = folderWith(t, {});
  const coding = folderWith(t, source);
  for (const app of ['sia', 'ram']) build({ coding, app, number: '1', dist });
  const file = json(join(dist, 'sia'), 'package.json').scripts.library.replace(/^node /, '');
  assert.ok(existsSync(join(import.meta.dirname, '../..', file)));
  assert.equal(json(join(dist, 'ram'), 'package.json').scripts.library, undefined);
});

test('RULE-USE-23: a build of SIA has the command for the token log, and RAM has none', (t) => {
  const dist = folderWith(t, {});
  const coding = folderWith(t, source);
  for (const app of ['sia', 'ram']) build({ coding, app, number: '1', dist });
  const file = json(join(dist, 'sia'), 'package.json').scripts['token-log'].replace(/^node /, '');
  assert.ok(existsSync(join(import.meta.dirname, '../..', file)));
  assert.equal(json(join(dist, 'ram'), 'package.json').scripts['token-log'], undefined);
});

test('AD-3: a build has the pages, and no source of browser code', (t) => {
  const code = '00_foundation/02_code/';
  const browser = {
    [`${code}sia/browser/sign-in.mjs`]: '',
    [`${code}sia/browser/application.mjs`]: '',
    [`${code}sia/browser/icon.svg`]: '<svg/>',
    [`${code}packages/browser/first.mjs`]: '',
    [`${code}packages/browser/theme.css`]: '',
  };
  const coding = folderWith(t, { ...source, ...browser });
  const files = [...Object.keys(source), ...Object.keys(browser)];
  for (const app of ['sia', 'ram']) buildFiles({ coding, app, number: '1', files });
  const inside = (app) =>
    readdirSync(join(coding, 'dist', app), { recursive: true }).map((file) => file.replaceAll('\\', '/'));
  assert.ok(inside('sia').includes(`${code}sia/pages/application.html`));
  for (const app of ['sia', 'ram']) assert.ok(!inside(app).some((file) => file.includes('/browser')), app);
  assert.ok(!inside('ram').some((file) => file.includes('pages/')));
});
