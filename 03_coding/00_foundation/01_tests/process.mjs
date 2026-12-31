// Runs SIA and RAM as they are run on a server: as a process of their own, with settings of their own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { join, resolve } from 'node:path';
import { folderWith } from './folder.mjs';

export const code = resolve(import.meta.dirname, '../02_code');

const running = new Set(); // every process that a test has started

/** The settings of an installation of its own, in a temporary folder. */
export function settings(t, app, changes = {}) {
  let root;
  // Before the folder is removed: Windows keeps an open file, and a process that stays would keep this test open.
  t.after(() =>
    Promise.all(
      [...running]
        .filter(({ env }) => Object.values(env).some((value) => value.startsWith(root)) || !env.DATABASE_FILE) // others run beside this test
        .map(({ child, ended }) => {
          child.kill();
          return ended;
        }),
    ),
  );
  root = folderWith(t, { 'data/.keep': '', 'backup/.keep': '', 'exchange/.keep': '', 'workspace/.keep': '' });
  return {
    PORT: '0',
    ADDRESS: 'https://sia.example.com',
    DATABASE_FILE: join(root, 'data', `${app}.db`),
    BACKUP_DIR: join(root, 'backup'),
    EXCHANGE_DIR: join(root, 'exchange'),
    OWN_COMPANY: 'SOFTSMITH',
    ...(app === 'sia' ? { WORKSPACE_DIR: join(root, 'workspace') } : {}),
    ...changes,
  };
}

/** Starts one application, or another program with this environment. line(event, about): waits for a line in its log, with these details. */
export function start(app, env, execArgv = [], file = `${code}/${app}/start.mjs`) {
  const child = fork(file, {
    env: { SystemRoot: process.env.SystemRoot, ...env },
    silent: true,
    execArgv,
  });
  const lines = [];
  const waiting = [];
  const find = (event, about) =>
    lines.find((one) => one.event === event && Object.entries(about).every(([name, value]) => one[name] === value));
  let rest = '';
  child.stdout.on('data', (data) => {
    const parts = (rest + data).split('\n');
    rest = parts.pop();
    lines.push(...parts.map((line) => JSON.parse(line)));
    for (const { event, about, found } of waiting) {
      const line = find(event, about);
      if (line) found(line);
    }
  });
  const ended = new Promise((done) => child.on('close', done));
  const started = { child, ended, env };
  running.add(started);
  ended.then(() => running.delete(started));
  const line = (event, about = {}) =>
    Promise.race([
      new Promise((found) => {
        const known = find(event, about);
        if (known) found(known);
        waiting.push({ event, about, found });
      }),
      ended.then(() => assert.fail(`${app} ended without "${event}": ${JSON.stringify(lines)}`)),
    ]);
  return { child, lines, line, ended };
}
