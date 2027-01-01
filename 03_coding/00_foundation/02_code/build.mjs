// Writes dist/sia and dist/ram. Each can be copied to a server as it is: it needs only Node.js.
// The folders stay as they are in the source, so every import works in both places.
// Usage: npm run build            both applications
//        npm run build -- sia     only one
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildPages } from './pages.mjs';

const APPS = ['sia', 'ram'];
const ONLY_SIA = ['@anthropic-ai/sdk']; // RAM asks no model (ADR-013)
const FIRST_PERSON = (app) => `00_foundation/02_code/${app}/first-person.mjs`;
const LIBRARY = '00_foundation/02_code/sia/library.mjs';
const TOKEN_LOG = '00_foundation/02_code/sia/token-log.mjs';
const START = (app) => `00_foundation/02_code/${app}/start.mjs`;

/** For example 20261227-090507-2dd07d0. "changed": files were not committed, so nobody can build it again. */
export function buildNumberFor({ time, commit, changed }) {
  const [day, clock] = time
    .toISOString()
    .replace(/[-:]|\.\d+Z/g, '')
    .split('T');
  return [day, clock, commit, ...(changed ? ['changed'] : [])].join('-');
}

/**
 * Builds one application. The earlier build is replaced only when the new one is complete.
 * files: the files that Git knows. An ignored one, for example with local settings, is never delivered.
 * patience: milliseconds to wait for a folder that another program holds.
 */
export function build({ coding, app, number, files, dist = join(coding, 'dist'), patience = 10_000 }) {
  if (!APPS.includes(app)) throw new Error(`"${app}" is not an application. Choose sia or ram`);
  const unfinished = join(dist, `.${app}-unfinished`);
  rmSync(unfinished, { recursive: true, force: true });
  mkdirSync(unfinished, { recursive: true });

  copyCode(coding, app, files, unfinished);
  buildPages({ coding, app, target: join(unfinished, `00_foundation/02_code/${app}/pages`) });
  copyPackages(coding, app, unfinished);
  const { version, engines } = readJson(join(coding, 'package.json'));
  const description = {
    name: `sdlcpipe-${app}`,
    version,
    private: true,
    type: 'module',
    engines,
    scripts: {
      start: `node ${START(app)}`,
      'first-person': `node ${FIRST_PERSON(app)}`,
      // RAM has no library, and only what SIA published of the usage.
      ...(app === 'sia' ? { library: `node ${LIBRARY}`, 'token-log': `node ${TOKEN_LOG}` } : {}),
    },
  };
  writeJson(join(unfinished, 'package.json'), description);
  writeJson(join(unfinished, 'build.json'), { app, number });
  replace({ target: join(dist, app), by: unfinished, earlier: join(dist, `.${app}-earlier`), patience });
}

/** Moves the earlier build aside before it is deleted, so there is always a complete one. */
function replace({ target, by, earlier, patience }) {
  if (existsSync(target)) {
    rmSync(earlier, { recursive: true, force: true });
    rename(target, earlier, patience);
  }
  try {
    rename(by, target, patience);
  } catch (error) {
    if (existsSync(earlier)) rename(earlier, target, patience);
    throw error;
  }
  rmSync(earlier, { recursive: true, force: true, maxRetries: 10 });
}

/** On Windows a virus scanner can hold a new folder for a moment. So this tries again until the patience ends. */
function rename(from, to, patience) {
  const end = Date.now() + patience;
  for (;;) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      if (Date.now() > end) throw new Error(`${from} is in use by another program. Stop it and build again`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

/** From every capability: the part of this application and the shared packages (S01-5). Browser code is in the pages. */
function copyCode(coding, app, files, target) {
  const delivered = new RegExp(`^\\d\\d_[^/]+/02_code/(${app}|packages)/(?!browser/)`);
  for (const file of files.filter((name) => delivered.test(name))) cpSync(join(coding, file), join(target, file));
}

/** Only for people who develop: source maps, and what describes types. Node.js never loads them. */
const NOT_LOADED = /\.(?:map|[cm]?ts)$/;

/**
 * The packages needed at run time, as installed. So a server installs nothing from the network. Without what Node.js never
 * loads: the package of a model provider has 4,300 files, and 3,300 of them are of that kind.
 */
function copyPackages(coding, app, target) {
  const { packages } = readJson(join(coding, 'package-lock.json'));
  const wanted = packagesOf(app, packages);
  for (const [folder, entry] of Object.entries(packages)) {
    if (folder === '' || entry.dev || entry.devOptional || !wanted.has(folder)) continue;
    if (!existsSync(join(coding, folder))) {
      if (entry.optional) continue;
      throw new Error(`${folder} is not installed. Run "npm ci" first`);
    }
    const { version } = readJson(join(coding, folder, 'package.json'));
    if (version !== entry.version) {
      throw new Error(`${folder} is installed in version ${version}, not ${entry.version}. Run "npm ci" first`);
    }
    const filter = (file) => !NOT_LOADED.test(file);
    cpSync(join(coding, folder), join(target, folder), { recursive: true, filter });
  }
}

/** The folders of the packages that an application needs, with those behind them. */
function packagesOf(app, packages) {
  const found = new Set();
  /** As Node.js looks for it: beside the one that asks, then further up. */
  const folderOf = (name, from) => {
    for (let place = from; ; place = place.slice(0, Math.max(0, place.lastIndexOf('/node_modules/')))) {
      const folder = `${place === '' ? '' : `${place}/`}node_modules/${name}`;
      if (folder in packages) return folder;
      if (place === '') return undefined; // optional, and not for this computer
    }
  };
  const add = (entry, from, without = []) => {
    const names = Object.keys({ ...entry.dependencies, ...entry.optionalDependencies, ...entry.peerDependencies });
    for (const name of names.filter((one) => !without.includes(one))) {
      const folder = folderOf(name, from);
      if (folder === undefined || found.has(folder)) continue;
      found.add(folder);
      add(packages[folder], folder);
    }
  };
  add(packages[''], '', app === 'sia' ? [] : ONLY_SIA);
  return found;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, content) => writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`);

if (import.meta.main) {
  const coding = resolve(import.meta.dirname, '../..');
  const git = (...args) => execFileSync('git', args, { cwd: coding, encoding: 'utf8', maxBuffer: 100_000_000 }).trim();
  const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .split('\0')
    .filter((file) => file && existsSync(join(coding, file)));
  const apps = process.argv.length > 2 ? process.argv.slice(2) : APPS;
  for (const app of apps) {
    const number = buildNumberFor({
      time: new Date(),
      commit: git('rev-parse', '--short', 'HEAD'),
      changed: git('status', '--porcelain', '--', '.') !== '',
    });
    build({ coding, app, number, files });
    console.log(`dist/${app}  build ${number}`);
  }
}
