// The library in a real SIA: started from a build in a folder of its own, with the command as people use it.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Database } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { build } from '../../00_foundation/02_code/build.mjs';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';

const CODING = resolve(import.meta.dirname, '../..');
const REASON = 'Decided by the platform admin';
const real = JSON.parse(readFileSync(join(CODING, '08_configuration/02_code/sia/server/library.json'), 'utf8'));

let sia;
let packages;
let place;
// The real code and the real build. Only the installed packages are linked instead of copied: that takes 40 seconds on
// a computer that checks every new file, and build.test.mjs tests the copying.
before(() => {
  place = mkdtempSync(join(tmpdir(), 'sdlcpipe-test-'));
  const list = ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*/02_code/*', 'package.json'];
  const files = execFileSync('git', list, { cwd: CODING, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file && existsSync(join(CODING, file)));
  for (const file of files) cpSync(join(CODING, file), join(place, file));
  writeFileSync(join(place, 'package-lock.json'), JSON.stringify({ packages: { '': {} } }));
  packages = join(place, 'node_modules');
  symlinkSync(join(CODING, 'node_modules'), packages, 'junction');
  build({ coding: place, app: 'sia', number: 'test', files });
  sia = join(place, 'dist/sia');
});
after(() => {
  // The link first and alone. If that fails, the folder stays, and the installed packages are safe.
  if (packages && existsSync(packages)) unlinkSync(packages);
  rmSync(place, { recursive: true, force: true, maxRetries: 10 });
});

/** The build brings another library, as a later or an earlier build would. */
function deliver(edit = () => {}) {
  const library = structuredClone(real);
  library.version = 1; // whatever the real one has by now
  edit(library);
  writeFileSync(join(sia, '08_configuration/02_code/sia/server/library.json'), JSON.stringify(library));
}
const version =
  (number, edit = () => {}) =>
  (library) => {
    library.version = number;
    edit(library);
  };
const otherName = (library) => {
  library.regions[0].name = 'Bharat';
};

const scriptOf = (name) => {
  const { scripts } = JSON.parse(readFileSync(join(sia, 'package.json'), 'utf8'));
  return join(sia, scripts[name].replace(/^node /, ''));
};
/** One of the scripts of the build that end by themselves. */
const run = (env, name, ...args) =>
  new Promise((done) => {
    const options = { env: { SystemRoot: process.env.SystemRoot, ...env } };
    execFile(process.execPath, [scriptOf(name), ...args], options, (error, stdout, stderr) =>
      done({ code: error?.code ?? 0, stdout, stderr }),
    );
  });
const firstPerson = (env) => run(env, 'first-person', '--email', 'ana@softsmith.example', '--name', 'Ana Ruiz');

/** Starts SIA and stops it when it is up. Gives what the log says about the library. */
async function startOnce(env) {
  const server = start('sia', env, [], scriptOf('start'));
  await server.line('started');
  server.child.send('stop');
  assert.equal(await server.ended, 0);
  return server.lines.filter(({ module }) => module === 'library');
}

/** Rows of the library, and the entries about it. */
function stored(env) {
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  try {
    const all = (sql) =>
      database
        .prepare(sql)
        .all()
        .map((row) => ({ ...row }));
    return {
      items: all('SELECT kind, count(*) AS rows FROM library_item GROUP BY kind ORDER BY kind'),
      revisions: all('SELECT item_id, number, content FROM library_item_revision ORDER BY id'),
      versions: all('SELECT version FROM library_import ORDER BY id').map((row) => row.version),
      entries: all("SELECT action, user_name, reason FROM activity WHERE action LIKE 'library_%' ORDER BY id"),
    };
  } finally {
    database.close();
  }
}

test('BR-CFG-01, RULE-CFG-08: a new installation has the real library after the first person', async (t) => {
  deliver();
  const env = settings(t, 'sia');
  const early = await run(env, 'library');
  assert.equal(early.code, 1);
  assert.match(early.stderr, /There is no database yet: .*First make the first person/);
  assert.equal(existsSync(env.DATABASE_FILE), false);

  assert.deepEqual(await startOnce(env), []); // before the first person
  assert.deepEqual(stored(env).versions, []);
  const second = await run(env, 'library');
  assert.deepEqual([second.code, second.stdout], [1, '']);
  assert.match(second.stderr, /First make the first person/);

  assert.equal((await firstPerson(env)).code, 0);
  assert.deepEqual(await startOnce(env), []);
  const { items, versions, entries } = stored(env);
  const rows = Object.fromEntries(items.map((row) => [row.kind, row.rows]));
  assert.deepEqual(rows, {
    data_type: real.data_types.length,
    domain: real.domains.length,
    not_covered: real.not_covered.length,
    pack: real.packs.length,
    question_set: real.question_sets.length,
    region: real.regions.length,
    sub_domain: real.domains.flatMap(({ sub_domains }) => sub_domains).length,
    template: real.templates.length,
  });
  assert.deepEqual(versions, [1]);
  assert.deepEqual(entries, [
    { action: 'library_load', user_name: 'SIA', reason: 'The library of a new installation' },
  ]);
});

test('BR-CFG-03, RULE-CFG-14: a later build waits until somebody imports, with a preview and a reason', async (t) => {
  deliver();
  const env = settings(t, 'sia');
  await firstPerson(env);
  await startOnce(env);
  const same = await run(env, 'library');
  assert.deepEqual([same.code, same.stdout.trim()], [0, 'Nothing to import. Version 1 is loaded already.']);

  deliver(version(2, otherName));
  const loaded = stored(env);
  const [line, ...others] = await startOnce(env);
  assert.deepEqual(others, []);
  assert.deepEqual([line.level, line.event, line.loaded, line.delivered], ['warn', 'library_waiting', 1, 2]);
  const preview = await run(env, 'library');
  assert.equal(preview.code, 0, preview.stderr);
  assert.match(preview.stdout, /Nothing was changed\. To import it, add --import/);
  assert.ok(preview.stdout.includes(`name: ${real.regions[0].name} -> Bharat`), preview.stdout);
  const noReason = await run(env, 'library', '--import');
  assert.equal(noReason.code, 1);
  assert.match(noReason.stderr, /needs a reason/);
  assert.equal((await run(env, 'library', '--imports')).code, 1);
  assert.deepEqual(stored(env), loaded);

  const done = await run(env, 'library', '--import', '--reason', REASON);
  assert.equal(done.code, 0, done.stderr);
  assert.match(done.stdout, /Version 2 is imported/);
  const { versions, entries, revisions } = stored(env);
  assert.deepEqual(versions, [1, 2]);
  assert.deepEqual(entries.at(-1), { action: 'library_import', user_name: 'SIA', reason: REASON });
  assert.equal(revisions.length, loaded.revisions.length + 1);
  assert.deepEqual(await startOnce(env), []);
});

test('RULE-CFG-10, RULE-CFG-09: with an earlier, a different or a wrong library SIA goes on, and the command refuses', async (t) => {
  deliver(version(2));
  const env = settings(t, 'sia');
  await firstPerson(env);
  await startOnce(env);
  const loaded = stored(env);
  const wrong = version(3, (library) => {
    library.regions[0].name = '';
    library.not_covered[0].regions = ['nowhere'];
  });
  for (const [edit, level, event, said] of [
    [version(1), 'warn', 'library_older', /lower than version 2/],
    [version(2, otherName), 'warn', 'library_differs', /Raise the version/],
    [wrong, 'error', 'library_wrong', /name: is empty.*"nowhere" does not exist/s],
  ]) {
    deliver(edit);
    const [line] = await startOnce(env);
    assert.deepEqual([line.level, line.event], [level, event]);
    const refused = await run(env, 'library', '--import', '--reason', REASON);
    assert.deepEqual([refused.code, refused.stdout], [1, ''], event);
    assert.match(refused.stderr, said);
    assert.doesNotMatch(refused.stderr, /\n\s+at /); // no stack
  }
  assert.deepEqual(stored(env), loaded);
});

test('RULE-CFG-08: an existing installation loads once with this build, and not at all when its library is wrong', async (t) => {
  const env = settings(t, 'sia');
  const now = () => new Date();
  const earlier = await openDatabase({
    app: 'sia',
    file: env.DATABASE_FILE,
    backupFolder: env.BACKUP_DIR,
    scripts: findScripts({ root: CODING, app: 'sia' }).filter(({ module }) => module !== '08_configuration'),
    now,
    log: { info() {}, warn() {}, error() {} },
  });
  earlier.housekeeping((transaction) =>
    transaction.run(
      `INSERT INTO organization (id, org_id, code, name, is_platform_owner, created_at, changed_at)
       VALUES (1, 1, 'softsmith', 'SOFTSMITH', 1, 'x', 'x')`,
    ),
  );
  earlier.close();

  deliver((library) => {
    library.regions[0].name = '';
  });
  const refused = start('sia', env, [], scriptOf('start'));
  assert.equal(await refused.ended, 1);
  assert.deepEqual(refused.lines.find(({ event }) => event === 'library_wrong').problems, [
    'Region in, name: is empty',
  ]);
  assert.equal(refused.lines.at(-1).event, 'start_failed');
  // So the loading is before the server accepts requests.
  assert.ok(!refused.lines.some(({ event }) => event === 'started'));
  assert.deepEqual(stored(env).versions, []);

  deliver();
  for (let time = 0; time < 2; time++) assert.deepEqual(await startOnce(env), []);
  const { versions, entries } = stored(env);
  assert.deepEqual([versions, entries.length], [[1], 1]);
});

test('AD-4: while SIA runs the command does nothing and says why', async (t) => {
  deliver();
  const env = settings(t, 'sia');
  await firstPerson(env);
  const server = start('sia', env, [], scriptOf('start'));
  await server.line('started');
  const { code, stdout, stderr } = await run(env, 'library');
  assert.deepEqual([code, stdout], [1, '']);
  assert.match(stderr, /in use by another program.*Stop SIA/s);
  server.child.send('stop');
  assert.equal(await server.ended, 0);
});
