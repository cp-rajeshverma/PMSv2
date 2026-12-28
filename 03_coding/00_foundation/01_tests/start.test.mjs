// Starts SIA and RAM as they are started on a server: as a process of their own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { folderWith } from './folder.mjs';

const code = resolve(import.meta.dirname, '../02_code');

const running = new Set(); // the tests of this file run one after the other

/** The settings of an installation of its own, in a temporary folder. */
function settings(t, app, changes = {}) {
  // Before the folder is removed: Windows keeps an open file, and a process that stays would keep this test open.
  t.after(() =>
    Promise.all(
      [...running].map(({ child, ended }) => {
        child.kill();
        return ended;
      }),
    ),
  );
  const root = folderWith(t, { 'data/.keep': '', 'backup/.keep': '', 'exchange/.keep': '', 'workspace/.keep': '' });
  return {
    PORT: '0',
    ADDRESS: 'https://sia.example.com',
    DATABASE_FILE: join(root, 'data', `${app}.db`),
    BACKUP_DIR: join(root, 'backup'),
    EXCHANGE_DIR: join(root, 'exchange'),
    ...(app === 'sia' ? { WORKSPACE_DIR: join(root, 'workspace'), OWN_COMPANY: 'SOFTSMITH' } : {}),
    ...changes,
  };
}

function start(app, env, execArgv = []) {
  const child = fork(`${code}/${app}/start.mjs`, {
    env: { SystemRoot: process.env.SystemRoot, ...env },
    silent: true,
    execArgv,
  });
  const lines = [];
  const waiting = [];
  let rest = '';
  child.stdout.on('data', (data) => {
    const parts = (rest + data).split('\n');
    rest = parts.pop();
    lines.push(...parts.map((line) => JSON.parse(line)));
    for (const { event, found } of waiting) {
      const line = lines.find((one) => one.event === event);
      if (line) found(line);
    }
  });
  const ended = new Promise((done) => child.on('close', done));
  const started = { child, ended };
  running.add(started);
  ended.then(() => running.delete(started));
  const line = (event) =>
    Promise.race([
      new Promise((found) => {
        const known = lines.find((one) => one.event === event);
        if (known) found(known);
        waiting.push({ event, found });
      }),
      ended.then(() => assert.fail(`${app} ended without "${event}": ${JSON.stringify(lines)}`)),
    ]);
  return { child, lines, line, ended };
}

test('S10-6: SIA and RAM run side by side, and one stops without the other', async (t) => {
  const apps = ['sia', 'ram'].map((app) => start(app, settings(t, app)));
  const [sia, ram] = apps;
  const [siaUp, ramUp] = await Promise.all(apps.map((app) => app.line('started')));
  assert.equal(siaUp.app, 'sia');
  assert.equal(ramUp.app, 'ram');
  assert.equal(siaUp.build, 'development');
  const health = async ({ address }) => (await (await fetch(`${address}/health`)).json()).data;
  assert.deepEqual(await health(siaUp), { ok: true, parts: { database: true, exchange: true, folders: true } });
  assert.deepEqual(await health(ramUp), { ok: true, parts: { database: true, exchange: true } });

  ram.child.send('stop');
  assert.equal(await ram.ended, 0);
  assert.equal(ram.lines.at(-1).event, 'stopped');
  assert.equal((await fetch(`${siaUp.address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('Backup: after the start each application makes the backup it has missed, in the same folder', async (t) => {
  const env = settings(t, 'sia');
  const apps = [start('sia', env), start('ram', { ...settings(t, 'ram'), BACKUP_DIR: env.BACKUP_DIR })];
  for (const app of apps) assert.equal((await app.line('job_done')).kind, 'foundation_backup');
  const names = readdirSync(env.BACKUP_DIR).filter((name) => name !== '.keep');
  assert.deepEqual(names.map((name) => name.replace(/\d+-\d+/, 'time')).sort(), [
    'ram-time-nightly.db',
    'sia-time-nightly.db',
  ]);
  for (const app of apps) {
    app.child.send('stop');
    assert.equal(await app.ended, 0);
  }
});

test('S08-5: a missing folder for backups is a warning, and the server works', async (t) => {
  const env = settings(t, 'sia');
  const sia = start('sia', { ...env, BACKUP_DIR: join(env.BACKUP_DIR, 'gone') });
  assert.equal((await sia.line('folder_missing')).level, 'warn');
  assert.match((await sia.line('job_repeats')).error, /gone.*does not exist/);
  assert.equal((await fetch(`${(await sia.line('started')).address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('S08-5, S08-6: without its folders the server works, warns, and uses them when they are back', async (t) => {
  const env = settings(t, 'sia');
  for (const name of ['WORKSPACE_DIR', 'EXCHANGE_DIR']) rmSync(env[name], { recursive: true });
  const sia = start('sia', env);
  const { address } = await sia.line('started');
  const missing = sia.lines.filter(({ event }) => event === 'folder_missing');
  assert.deepEqual(missing.map(({ level, setting }) => `${level} ${setting}`).sort(), [
    'warn EXCHANGE_DIR',
    'warn WORKSPACE_DIR',
  ]);
  const answer = await fetch(`${address}/health`);
  assert.equal(answer.status, 503);
  assert.deepEqual((await answer.json()).data.parts, { database: true, exchange: false, folders: false });
  for (const name of ['WORKSPACE_DIR', 'EXCHANGE_DIR']) mkdirSync(env[name]);
  assert.equal((await fetch(`${address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('RULE-PRJ-10: SIA does not start when the workspace and the platform are not apart', async (t) => {
  const env = settings(t, 'sia');
  const code = resolve(import.meta.dirname, '../..');
  const wrong = {
    [dirname(env.BACKUP_DIR)]: 'BACKUP_DIR',
    [dirname(env.DATABASE_FILE)]: 'DATABASE_FILE',
    [join(env.EXCHANGE_DIR, 'a')]: 'EXCHANGE_DIR',
    [code]: 'the code',
  };
  await Promise.all(
    Object.entries(wrong).map(async ([WORKSPACE_DIR, named]) => {
      const sia = start('sia', { ...env, WORKSPACE_DIR });
      const started = sia.line('started').then(
        () => 'started',
        () => sia.ended,
      );
      assert.equal(await started, 1, named);
      const { event, problems } = sia.lines.at(-1);
      assert.equal(event, 'settings_wrong');
      assert.ok(
        problems.some((problem) => problem.includes(`apart from ${named}`)),
        problems.join(),
      );
    }),
  );
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)), ['.keep']);
});

test('S08-5: without a needed setting it does not start, and names it', async () => {
  const sia = start('sia', {});
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.length, 1);
  assert.equal(sia.lines[0].level, 'error');
  assert.equal(sia.lines[0].event, 'settings_wrong');
  for (const name of ['PORT', 'ADDRESS', 'DATABASE_FILE', 'BACKUP_DIR', 'EXCHANGE_DIR', 'WORKSPACE_DIR', 'OWN_COMPANY'])
    assert.ok(sia.lines[0].problems.includes(`${name} is missing`));
});

test('S08-5: when the port is taken it does not start, and says so', async (t) => {
  const other = createServer();
  t.after(() => other.close());
  await new Promise((done) => other.listen(0, '127.0.0.1', done));
  const sia = start('sia', settings(t, 'sia', { PORT: String(other.address().port) }));
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.at(-1).event, 'start_failed');
  assert.match(sia.lines.at(-1).error, /EADDRINUSE/);
});

test('S06-2: an error that nobody expected is in the log, and the server ends', async (t) => {
  const later = "process.on('message', (m) => m === 'crash' && setTimeout(() => { throw new Error('unexpected') }))";
  const sia = start('sia', settings(t, 'sia'), ['--import', `data:text/javascript,${encodeURIComponent(later)}`]);
  await sia.line('started');
  sia.child.send('crash');
  assert.equal(await sia.ended, 1);
  const crashed = sia.lines.find((line) => line.event === 'crashed');
  assert.equal(crashed.level, 'error');
  assert.match(crashed.error, /unexpected/);
  assert.equal(sia.lines.at(-1).event, 'stopped');
});

test('S08-4, S08-5: the database is closed at the end. A second server on it does not start', async (t) => {
  const env = settings(t, 'sia');
  const first = start('sia', env);
  await first.line('started');
  const second = start('sia', env);
  assert.equal(await second.ended, 1);
  assert.match((await second.line('start_failed')).error, /in use by another/);
  first.child.send('stop');
  assert.equal(await first.ended, 0);
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)).sort(), ['.keep', 'sia.db']);
  const third = start('sia', env);
  await third.line('started');
  third.child.send('stop');
  assert.equal(await third.ended, 0);
});
