// Writes dist/sia and dist/ram. Each can be copied to a server as it is: it needs only Node.js.
// The folders stay as they are in the source, so every import works in both places.
// Usage: npm run build            both applications
//        npm run build -- sia     only one
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const APPS = ['sia', 'ram'];
const START = (app) => `00_foundation/02_code/${app}/start.mjs`;

/** For example 20261227-090507-2dd07d0. "changed": files were not committed, so nobody can build it again. */
export function buildNumberFor({ time, commit, changed }) {
  const [day, clock] = time
    .toISOString()
    .replace(/[-:]|\.\d+Z/g, '')
    .split('T');
  return [day, clock, commit, ...(changed ? ['changed'] : [])].join('-');
}

/** Builds one application. The earlier build is replaced only when the new one is complete. */
export function build({ coding, app, number, dist = join(coding, 'dist') }) {
  if (!APPS.includes(app)) throw new Error(`"${app}" is not an application. Choose sia or ram`);
  const target = join(dist, app);
  const unfinished = join(dist, `.${app}-unfinished`);
  rmSync(unfinished, { recursive: true, force: true });
  mkdirSync(unfinished, { recursive: true });

  copyCode(coding, app, unfinished);
  copyPackages(coding, unfinished);
  const { version, engines } = readJson(join(coding, 'package.json'));
  const description = {
    name: `sdlcpipe-${app}`,
    version,
    private: true,
    type: 'module',
    engines,
    scripts: { start: `node ${START(app)}` },
  };
  writeJson(join(unfinished, 'package.json'), description);
  writeJson(join(unfinished, 'build.json'), { app, number });

  rmSync(target, { recursive: true, force: true });
  renameSync(unfinished, target);
}

/** From every capability: the part of this application and the shared packages (S01-5). */
function copyCode(coding, app, target) {
  for (const capability of readdirSync(coding).filter((name) => /^\d\d_/.test(name))) {
    for (const part of [app, 'packages']) {
      const folder = join(capability, '02_code', part);
      if (existsSync(join(coding, folder))) cpSync(join(coding, folder), join(target, folder), { recursive: true });
    }
  }
}

/** The packages needed at run time, as installed. So a server installs nothing from the network. */
function copyPackages(coding, target) {
  const { packages } = readJson(join(coding, 'package-lock.json'));
  for (const [folder, entry] of Object.entries(packages)) {
    if (folder === '' || entry.dev || entry.devOptional) continue;
    if (existsSync(join(coding, folder))) cpSync(join(coding, folder), join(target, folder), { recursive: true });
    else if (!entry.optional) throw new Error(`${folder} is not installed. Run "npm ci" first`);
  }
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, content) => writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`);

if (import.meta.main) {
  const coding = resolve(import.meta.dirname, '../..');
  const git = (...args) => execFileSync('git', args, { cwd: coding, encoding: 'utf8' }).trim();
  const apps = process.argv.length > 2 ? process.argv.slice(2) : APPS;
  for (const app of apps) {
    const number = buildNumberFor({
      time: new Date(),
      commit: git('rev-parse', '--short', 'HEAD'),
      changed: git('status', '--porcelain', '--', '.') !== '',
    });
    build({ coding, app, number });
    console.log(`dist/${app}  build ${number}`);
  }
}
