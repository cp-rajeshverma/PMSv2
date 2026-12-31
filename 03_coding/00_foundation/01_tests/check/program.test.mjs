import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { program } from '../../02_code/check/program.mjs';
import { folderWith } from '../folder.mjs';

const isRunning = (id) => {
  try {
    process.kill(id, 0); // only asks
    return true;
  } catch {
    return false;
  }
};

test('a program that is right gives nothing, and one that fails its output', async (t) => {
  const cwd = folderWith(t, {
    'right.mjs': 'console.log(1);',
    'wrong.mjs': "console.log('why'); process.exitCode = 1;",
  });
  assert.deepEqual(await program(['right.mjs'], { cwd, minutes: 1 }), []);
  assert.deepEqual(await program(['wrong.mjs'], { cwd, minutes: 1 }), ['why']);
});

test('S10-2: a program that never ends is ended with all that it started, and that is a problem', async (t) => {
  const cwd = folderWith(t, {
    'never.mjs': `import { spawn } from 'node:child_process';
      import { writeFileSync } from 'node:fs';
      const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });
      writeFileSync('started.mjs', 'export const id = ' + child.pid + ';');
      setInterval(() => {}, 1000);`,
  });
  const problems = await program(['never.mjs'], { cwd, minutes: 0.1 });
  assert.match(problems.join(), /ended after 0\.1 minutes/);
  const { id } = await import(`file:///${cwd.replaceAll('\\', '/')}/started.mjs`);
  for (let attempt = 0; isRunning(id) && attempt < 100; attempt += 1) await wait(50);
  assert.equal(isRunning(id), false);
});
