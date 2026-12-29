import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { isComplete, nameProblem, realPlace, relation } from '../02_code/packages/paths.mjs';
import { folderWith } from './folder.mjs';

const onWindows = process.platform === 'win32';

test('AD-11: names that Windows treats in a special way are refused, also on Linux', () => {
  const special = ['con', 'NUL', 'aux.md', 'com1', 'LPT9.txt', 'com¹', 'CONIN$', 'nul .md', 'prn'];
  const misleading = [
    '..',
    '.',
    '',
    'a.',
    'a ',
    'a.md:hidden',
    'a\u0000b',
    'a\nb',
    'a/b',
    'a\\b',
    'a*',
    'a?',
    '"a"',
    'a|b',
  ];
  for (const name of [...special, ...misleading, 'x'.repeat(256)]) assert.ok(nameProblem(name), JSON.stringify(name));
  for (const name of [
    'shop-orders',
    'console',
    'com10',
    'SIARAM-BRD-PROJECT-r0.3.md',
    'Grüße',
    '.git',
    'LONGFO~1',
    'nullable',
  ]) {
    assert.equal(nameProblem(name), undefined, name);
  }
});

test('AD-11: only a path with its disk or computer is complete', { skip: !onWindows }, () => {
  for (const path of ['D:\\a\\b', 'd:/a/b', 'D:\\', '\\\\server\\share\\a']) assert.ok(isComplete(path), path);
  const wrong = [
    'a',
    '.\\a',
    '\\a',
    '/a',
    'D:a',
    'D:',
    '\\\\?\\D:\\a',
    '\\\\.\\D:\\a',
    '//?/D:/a',
    '\\\\server',
    '',
    7,
  ];
  for (const path of wrong) assert.ok(!isComplete(path), String(path));
});

test('AD-11: two folders are the same, one inside the other, or apart', () => {
  const at = (...names) => join(sep, ...names);
  assert.equal(relation(at('a', 'b'), at('a', 'b')), 'same');
  assert.equal(relation(at('a', 'b', 'c'), at('a', 'b')), 'inside');
  assert.equal(relation(at('a'), at('a', 'b')), 'above');
  assert.equal(relation(at('a', 'bc'), at('a', 'b')), undefined);
  assert.equal(relation(at('a', 'b'), sep), 'inside');
  if (onWindows) assert.equal(relation('D:\\A\\B', 'd:\\a'), 'inside');
});

test('AD-11: the real place is found through links, short names and other spellings', async (t) => {
  const root = realpathSync.native(folderWith(t, { 'real folder name/inside/a.md': 'x' }));
  symlinkSync(join(root, 'real folder name'), join(root, 'link'), 'junction');
  const inside = join(root, 'real folder name', 'inside');
  assert.deepEqual(await realPlace(join(root, 'link', 'inside')), { path: inside, exists: true });
  assert.deepEqual(await realPlace(join(root, 'link', 'new', 'deep')), {
    path: join(root, 'real folder name', 'new', 'deep'),
    exists: false,
  });
  if (!onWindows) return;
  assert.equal((await realPlace(join(root.toUpperCase(), 'LINK', 'INSIDE'))).path, inside);
  const command = `for %I in ("${join(root, 'real folder name')}") do @echo %~sI`;
  const short = execFileSync('cmd.exe', ['/d', '/s', '/c', `"${command}"`], { windowsVerbatimArguments: true });
  assert.equal((await realPlace(short.toString().trim())).path, join(root, 'real folder name'));
});

test('AD-11: a link that leads nowhere is not a folder that can be created', async (t) => {
  const root = folderWith(t, {});
  mkdirSync(join(root, 'gone'));
  symlinkSync(join(root, 'nothing'), join(root, 'link'), 'junction');
  await assert.rejects(realPlace(join(root, 'link', 'a')), { reason: 'link' });
  writeFileSync(join(root, 'file'), '');
  await assert.rejects(realPlace(join(root, 'file', 'a')), { reason: 'unreachable' });
});

test('AD-11: a folder that is made just while somebody looks for it is no link that leads nowhere', async (t) => {
  const root = realpathSync.native(folderWith(t, { 'x/.keep': '' }));
  for (let time = 0; time < 10; time += 1) {
    const path = join(root, `made-${time}`);
    // Many, so that some have not found it yet, and ask what is there only after it was made.
    const looks = Array.from({ length: 60 }, () => realPlace(path));
    await new Promise((done) => setImmediate(done));
    mkdirSync(path);
    for (const place of await Promise.all(looks)) assert.equal(place.path, path);
  }
});
