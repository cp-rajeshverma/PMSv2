import assert from 'node:assert/strict';
import { test } from 'node:test';
import { program } from '../../02_code/check/program.mjs';
import { folderWith } from '../folder.mjs';

test('a program that is right gives nothing, and one that fails its output', async (t) => {
  const cwd = folderWith(t, {
    'right.mjs': 'console.log(1);',
    'wrong.mjs': "console.log('why'); process.exitCode = 1;",
  });
  assert.deepEqual(await program(['right.mjs'], { cwd, minutes: 1 }), []);
  assert.deepEqual(await program(['wrong.mjs'], { cwd, minutes: 1 }), ['why']);
});

test('S10-2: a program that never ends is ended, and that is a problem', async (t) => {
  const cwd = folderWith(t, { 'never.mjs': 'setInterval(() => {}, 1000);' });
  const ended = [];
  const end = (child) => {
    ended.push(child);
    child.kill(); // the real one starts a program, which can take longer than a test may on a busy computer
  };
  assert.match((await program(['never.mjs'], { cwd, minutes: 0.01, end })).join(), /ended after 0\.01 minutes/);
  const [child] = ended;
  if (child.exitCode === null && child.signalCode === null) await new Promise((done) => child.once('exit', done));
  assert.equal(ended.length, 1);
});
