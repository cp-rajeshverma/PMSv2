// The command for the first person, as it is started on a server: as a process of its own.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Database } from 'node:sqlite';
import { test } from 'node:test';
import { findScripts, openDatabase } from '../02_code/packages/database.mjs';
import { folderWith } from './folder.mjs';

const CODE = resolve(import.meta.dirname, '../02_code');
const ANA = ['--email', 'ana.ruiz@softsmith.example', '--name', 'Ana Ruiz'];

function installation(t) {
  const root = folderWith(t, { 'data/.keep': '', 'backup/.keep': '', 'exchange/.keep': '', 'workspace/.keep': '' });
  const env = {
    PORT: '0',
    ADDRESS: 'https://sia.example.com',
    DATABASE_FILE: join(root, 'data', 'sia.db'),
    BACKUP_DIR: join(root, 'backup'),
    EXCHANGE_DIR: join(root, 'exchange'),
    WORKSPACE_DIR: join(root, 'workspace'),
    OWN_COMPANY: 'SOFTSMITH',
  };
  const run = (script, args, changes = {}) =>
    new Promise((done) => {
      const options = { env: { SystemRoot: process.env.SystemRoot, ...env, ...changes } };
      execFile(process.execPath, [join(CODE, 'sia', script), ...args], options, (error, stdout, stderr) =>
        done({ code: error?.code ?? 0, stdout, stderr }),
      );
    });
  return { env, run };
}

test('RULE-ACC-28: the command prints the link once, and nothing else holds it', async (t) => {
  const { env, run } = installation(t);
  const { code, stdout, stderr } = await run('first-person.mjs', ANA);
  assert.equal(code, 0, stderr);
  const links = stdout.match(/https:\/\/sia\.example\.com\/link#\/welcome\/[\w-]{43}/g);
  assert.equal(links.length, 1);
  assert.equal(stderr, 'There was no database yet, so a new one was made.\n');
  for (const text of ['New account', 'Ana Ruiz', 'ana.ruiz@softsmith.example', 'SOFTSMITH', env.DATABASE_FILE])
    assert.ok(stdout.includes(text), text);
  const secret = links[0].split('/').at(-1);
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  t.after(() => database.isOpen && database.close());
  const tables = database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all();
  const rows = tables.map(({ name }) => database.prepare(`SELECT * FROM "${name}"`).all());
  database.close();
  assert.ok(JSON.stringify(rows).includes('ana.ruiz@softsmith.example'));
  assert.ok(!JSON.stringify(rows).includes(secret));
});

test('what is wrong is said in words, with the code 1, and no database is made', async (t) => {
  const { env, run } = installation(t);
  const [noEmail, unknown, noName, noSetting, wrongEmail] = await Promise.all([
    run('first-person.mjs', ['--name', 'Ana']),
    run('first-person.mjs', [...ANA, '--mail', 'x']),
    run('first-person.mjs', ['--email', 'ana@x.example', 'Ana', 'Ruiz']),
    run('first-person.mjs', ANA, { OWN_COMPANY: '' }),
    run('first-person.mjs', ['--email', 'ana', '--name', 'Ana Ruiz']),
  ]);
  for (const one of [noEmail, unknown, noName, noSetting, wrongEmail]) {
    assert.equal(one.code, 1);
    assert.equal(one.stdout, '');
    assert.doesNotMatch(one.stderr, /\n\s+at /); // no stack
  }
  for (const one of [noEmail, unknown, noName]) assert.match(one.stderr, /--email.*--name/s);
  assert.match(wrongEmail.stderr, /not one email address/);
  assert.equal(noSetting.stderr.trim(), 'OWN_COMPANY is missing');
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)), ['.keep']);
});

test('AD-4: while SIA runs the command does nothing and says why', async (t) => {
  const { env, run } = installation(t);
  await run('first-person.mjs', ANA);
  const running = new Database(env.DATABASE_FILE); // as SIA holds it
  t.after(() => running.isOpen && running.close());
  running.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN IMMEDIATE; COMMIT;');
  const { code, stdout, stderr } = await run('first-person.mjs', ANA);
  assert.equal(code, 1);
  assert.equal(stdout, '');
  assert.match(stderr, /in use by another program.*Stop SIA/s);
  running.close();
});

test('SIA does not start when OWN_COMPANY names another organization than the database', async (t) => {
  const { run } = installation(t);
  await run('first-person.mjs', ANA);
  const { code, stdout } = await run('start.mjs', [], { OWN_COMPANY: 'AISMITH' });
  assert.equal(code, 1);
  assert.match(stdout, /start_failed.*OWN_COMPANY/);
});

test('AD-4: when the command updates the database it says so, and names the backup', async (t) => {
  const { env, run } = installation(t);
  const database = await openDatabase({
    app: 'sia',
    file: env.DATABASE_FILE,
    backupFolder: env.BACKUP_DIR,
    scripts: findScripts({ root: resolve(CODE, '../..'), app: 'sia' }).slice(0, -1), // of an earlier version
    now: () => new Date(),
    log: { info() {}, warn() {}, error() {} },
  });
  database.close();
  const { code, stderr } = await run('first-person.mjs', ANA);
  assert.equal(code, 0, stderr);
  assert.match(stderr, /^The database was updated\. Backup before it: sia-\d+-\d+-before-update\.db\n$/);
});
