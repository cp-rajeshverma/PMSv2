// Starts SIA and RAM as they are started on a server: as a process of their own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';

const code = resolve(import.meta.dirname, '../02_code');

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
  const apps = ['sia', 'ram'].map((app) => start(t, app, { PORT: '0' }));
  const [sia, ram] = apps;
  const [siaUp, ramUp] = await Promise.all(apps.map((app) => app.line('started')));
  assert.equal(siaUp.app, 'sia');
  assert.equal(ramUp.app, 'ram');
  assert.equal(siaUp.build, 'development');
  assert.equal((await fetch(`${siaUp.address}/health`)).status, 200);

  ram.child.send('stop');
  assert.equal(await ram.ended, 0);
  assert.equal(ram.lines.at(-1).event, 'stopped');
  assert.equal((await fetch(`${siaUp.address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('S08-5: without a needed setting it does not start, and names it', async (t) => {
  const sia = start(t, 'sia', {});
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.length, 1);
  assert.equal(sia.lines[0].level, 'error');
  assert.equal(sia.lines[0].event, 'settings_wrong');
  assert.match(sia.lines[0].problems.join(), /PORT is missing/);
});

test('S08-5: when the port is taken it does not start, and says so', async (t) => {
  const other = createServer();
  t.after(() => other.close());
  await new Promise((done) => other.listen(0, '127.0.0.1', done));
  const sia = start(t, 'sia', { PORT: String(other.address().port) });
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.at(-1).event, 'start_failed');
  assert.match(sia.lines.at(-1).error, /EADDRINUSE/);
});

test('S06-2: an error that nobody expected is in the log, and the server ends', async (t) => {
  const later = "process.on('message', (m) => m === 'crash' && setTimeout(() => { throw new Error('unexpected') }))";
  const sia = start(t, 'sia', { PORT: '0' }, ['--import', `data:text/javascript,${encodeURIComponent(later)}`]);
  await sia.line('started');
  sia.child.send('crash');
  assert.equal(await sia.ended, 1);
  const crashed = sia.lines.find((line) => line.event === 'crashed');
  assert.equal(crashed.level, 'error');
  assert.match(crashed.error, /unexpected/);
  assert.equal(sia.lines.at(-1).event, 'stopped');
});
