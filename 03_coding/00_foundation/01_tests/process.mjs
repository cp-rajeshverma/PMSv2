// Runs SIA and RAM as they are run on a server: as a process of their own, with settings of their own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { join, resolve } from 'node:path';
import { folderWith } from './folder.mjs';

export const code = resolve(import.meta.dirname, '../02_code');

const running = new Set(); // the tests of this file run one after the other

/** The settings of an installation of its own, in a temporary folder. */
export function settings(t, app, changes = {}) {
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

/** Starts one application, or another program with this environment. line(event): waits for a line in its log. */
export function start(app, env, execArgv = [], file = `${code}/${app}/start.mjs`) {
  const child = fork(file, {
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
