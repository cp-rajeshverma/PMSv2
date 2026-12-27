// Starts SIA and RAM as they are started on a server: as a process of their own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { folderWith } from './folder.mjs';

const code = resolve(import.meta.dirname, '../02_code');

/** The settings of an installation of its own, in a temporary folder. */
function settings(t, app, changes = {}) {
  const root = folderWith(t, { 'backup/.keep': '' });
  return {
    PORT: '0',
    ADDRESS: 'https://sia.example.com',
    DATABASE_FILE: join(root, `${app}.db`),
    BACKUP_DIR: join(root, 'backup'),
    ...changes,
  };
}

function start(t, app, env, execArgv = []) {
  const child = fork(`${code}/${app}/start.mjs`, {
    env: { SystemRoot: process.env.SystemRoot, ...env },
    silent: true,
    execArgv,
  });
  t.after(() => child.kill());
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
  const apps = ['sia', 'ram'].map((app) => start(t, app, settings(t, app)));
  const [sia, ram] = apps;
  const [siaUp, ramUp] = await Promise.all(apps.map((app) => app.line('started')));
  assert.equal(siaUp.app, 'sia');
  assert.equal(ramUp.app, 'ram');
  assert.equal(siaUp.build, 'development');
  const health = await (await fetch(`${siaUp.address}/health`)).json();
  assert.deepEqual(health, { data: { ok: true, parts: { database: true } } });

  ram.child.send('stop');
  assert.equal(await ram.ended, 0);
  assert.equal(ram.lines.at(-1).event, 'stopped');
  assert.equal((await fetch(`${siaUp.address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('Backup: after the start each application makes the backup it has missed, in the same folder', async (t) => {
  const env = settings(t, 'sia');
  const apps = [start(t, 'sia', env), start(t, 'ram', { ...settings(t, 'ram'), BACKUP_DIR: env.BACKUP_DIR })];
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
  const sia = start(t, 'sia', { ...env, BACKUP_DIR: join(env.BACKUP_DIR, 'gone') });
  assert.equal((await sia.line('folder_missing')).level, 'warn');
  assert.match((await sia.line('job_repeats')).error, /gone.*does not exist/);
  assert.equal((await fetch(`${(await sia.line('started')).address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('S08-5: without a needed setting it does not start, and names it', async (t) => {
  const sia = start(t, 'sia', {});
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.length, 1);
  assert.equal(sia.lines[0].level, 'error');
  assert.equal(sia.lines[0].event, 'settings_wrong');
  for (const name of ['PORT', 'ADDRESS', 'DATABASE_FILE', 'BACKUP_DIR'])
    assert.ok(sia.lines[0].problems.includes(`${name} is missing`));
});

test('S08-5: when the port is taken it does not start, and says so', async (t) => {
  const other = createServer();
  t.after(() => other.close());
  await new Promise((done) => other.listen(0, '127.0.0.1', done));
  const sia = start(t, 'sia', settings(t, 'sia', { PORT: String(other.address().port) }));
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.at(-1).event, 'start_failed');
  assert.match(sia.lines.at(-1).error, /EADDRINUSE/);
});

test('S06-2: an error that nobody expected is in the log, and the server ends', async (t) => {
  const later = "process.on('message', (m) => m === 'crash' && setTimeout(() => { throw new Error('unexpected') }))";
  const sia = start(t, 'sia', settings(t, 'sia'), ['--import', `data:text/javascript,${encodeURIComponent(later)}`]);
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
  const first = start(t, 'sia', env);
  await first.line('started');
  const second = start(t, 'sia', env);
  assert.equal(await second.ended, 1);
  assert.match((await second.line('start_failed')).error, /in use by another/);
  first.child.send('stop');
  assert.equal(await first.ended, 0);
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)).sort(), ['backup', 'sia.db']);
  const third = start(t, 'sia', env);
  await third.line('started');
  third.child.send('stop');
  assert.equal(await third.ended, 0);
});
