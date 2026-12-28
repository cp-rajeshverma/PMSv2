import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  closeSync,
  existsSync,
  linkSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readWhole, removeFile, tryWriting, writeWhole } from '../02_code/packages/files.mjs';
import { folderWith } from './folder.mjs';

const onWindows = process.platform === 'win32';
const place = (t, files) => realpathSync.native(folderWith(t, files));

test('S08-3: a file appears complete, and nothing else is left', async (t) => {
  const root = place(t, { 'a.md': 'old' });
  await writeWhole(join(root, 'a.md'), 'new', {
    replace: true,
    before: () => {
      assert.equal(readFileSync(join(root, 'a.md'), 'utf8'), 'old');
      assert.equal(readFileSync(join(root, 'a.md.unfinished'), 'utf8'), 'new');
      return true;
    },
  });
  assert.deepEqual(readdirSync(root), ['a.md']);
  assert.equal(readFileSync(join(root, 'a.md'), 'utf8'), 'new');
});

test('S08-3: what an earlier attempt left does not matter, also when it is a link to another file', async (t) => {
  const root = place(t, { 'out/a.md.unfinished': 'half', 'secret.txt': 'secret' });
  await writeWhole(join(root, 'out', 'a.md'), 'new');
  linkSync(join(root, 'secret.txt'), join(root, 'out', 'b.md.unfinished'));
  await writeWhole(join(root, 'out', 'b.md'), 'new');
  assert.equal(readFileSync(join(root, 'secret.txt'), 'utf8'), 'secret');
  assert.deepEqual(readdirSync(join(root, 'out')), ['a.md', 'b.md']);
});

test('AD-6: without "replace" an existing file stays as it is', async (t) => {
  const root = place(t, { 'a.json': 'first' });
  await assert.rejects(writeWhole(join(root, 'a.json'), 'second'), { code: 'EEXIST' });
  assert.equal(readFileSync(join(root, 'a.json'), 'utf8'), 'first');
  assert.deepEqual(readdirSync(root), ['a.json']);
});

test('When "before" says no, or fails, the earlier file stays and nothing is left', async (t) => {
  const root = place(t, { 'a.md': 'old' });
  const target = join(root, 'a.md');
  assert.equal(await writeWhole(target, 'new', { replace: true, before: () => false }), false);
  const failing = () => Promise.reject(new Error('broken'));
  await assert.rejects(writeWhole(target, 'new', { replace: true, before: failing }), /broken/);
  assert.equal(readFileSync(target, 'utf8'), 'old');
  assert.deepEqual(readdirSync(root), ['a.md']);
});

test('AD-11: a folder that is a link is noticed by every access, and nothing outside changes', async (t) => {
  const root = place(t, { 'outside/a.md': 'secret', 'out/.keep': '' });
  symlinkSync(join(root, 'outside'), join(root, 'out', 'runs'), 'junction');
  const file = join(root, 'out', 'runs', 'a.md');
  await assert.rejects(readWhole(file), { reason: 'link' });
  await assert.rejects(removeFile(file), { reason: 'link' });
  await assert.rejects(writeWhole(file, 'new', { replace: true }), { reason: 'link' });
  assert.deepEqual(readdirSync(join(root, 'outside')), ['a.md']);
  assert.equal(readFileSync(join(root, 'outside', 'a.md'), 'utf8'), 'secret');
});

test('AD-11: while a file is written, its folder cannot be replaced by a link', { skip: !onWindows }, async (t) => {
  const root = place(t, { 'out/runs/.keep': '' });
  const swap = () => renameSync(join(root, 'out', 'runs'), join(root, 'out', 'other'));
  await writeWhole(join(root, 'out', 'runs', 'a.md'), 'new', {
    before: () => {
      assert.throws(swap, { code: 'EPERM' });
      return true;
    },
  });
  assert.equal(readFileSync(join(root, 'out', 'runs', 'a.md'), 'utf8'), 'new');
});

test('S08-3: two that write the same file do it one after the other', async (t) => {
  const root = place(t, {});
  const target = join(root, 'a.md');
  const texts = ['1', '2', '3'].map((sign) => sign.repeat(300_000));
  await Promise.all(texts.map((text) => writeWhole(target, text, { replace: true })));
  assert.equal(readFileSync(target, 'utf8'), texts[2]);
  assert.deepEqual(readdirSync(root), ['a.md']);
});

test('S08-3: a temporary file that is not ours any more is neither published nor removed', {
  skip: !onWindows,
}, async (t) => {
  const root = place(t, { 'a.md': 'old' });
  const unfinished = join(root, 'a.md.unfinished');
  const held = openSync(join(root, 'a.md'), 'r'); // so the first attempt fails, and the second one looks again
  t.after(() => closeSync(held));
  const before = () => {
    unlinkSync(unfinished);
    writeFileSync(unfinished, 'of somebody else');
    return true;
  };
  await assert.rejects(writeWhole(join(root, 'a.md'), 'new', { replace: true, before }), { reason: 'link' });
  assert.equal(readFileSync(join(root, 'a.md'), 'utf8'), 'old');
  assert.equal(readFileSync(unfinished, 'utf8'), 'of somebody else');
});

test('AD-5: "before" is asked again when the file was in use', { skip: !onWindows }, async (t) => {
  const root = place(t, { 'a.md': 'old' });
  const target = join(root, 'a.md');
  const held = openSync(target, 'r+');
  setTimeout(() => writeSync(held, 'mine', 0), 100);
  setTimeout(() => closeSync(held), 400); // later, so that no attempt can fall between saving and closing
  const before = () => readFileSync(target, 'utf8') === 'old';
  assert.equal(await writeWhole(target, 'new', { replace: true, before }), false);
  assert.equal(readFileSync(target, 'utf8'), 'mine');
});

test('a file that another program holds alone is tried again', { skip: !onWindows }, async (t) => {
  const root = place(t, { 'a.md': 'text', 'b.md': 'text' });
  const command = `$h = 'a.md','b.md' | % { [IO.File]::Open((Join-Path '${root}' $_), 'Open', 'ReadWrite', 'None') }
    'held'; [void][Console]::In.ReadLine(); $h | % { $_.Close() }`;
  const other = spawn('powershell.exe', ['-NoProfile', '-Command', command]);
  const ended = new Promise((done) => other.on('close', done));
  await new Promise((done) => other.stdout.once('data', done));
  assert.throws(() => readFileSync(join(root, 'a.md')), { code: 'EBUSY' });
  // On request and not after a time: PowerShell loads its command for waiting only then, which can take seconds.
  setTimeout(() => other.stdin.end('\n'), 300);
  const [content, removed] = await Promise.all([readWhole(join(root, 'a.md')), removeFile(join(root, 'b.md'))]);
  assert.equal(content.toString(), 'text');
  assert.equal(removed, 'removed');
  await ended;
});

test('a file in use by another program: it is tried again, then it fails', { skip: !onWindows }, async (t) => {
  const root = place(t, { 'a.md': 'old' });
  const target = join(root, 'a.md');
  const held = openSync(target, 'r');
  await assert.rejects(writeWhole(target, 'new', { replace: true, patience: 150 }), { code: 'EPERM' });
  setTimeout(() => closeSync(held), 200);
  await writeWhole(target, 'new', { replace: true });
  assert.equal(readFileSync(target, 'utf8'), 'new');
  assert.deepEqual(readdirSync(root), ['a.md']);
});

test('reading has a limit, and a missing file is not an error', async (t) => {
  const root = place(t, { 'a.md': '12345' });
  assert.equal((await readWhole(join(root, 'a.md'), { most: 5 })).toString(), '12345');
  await assert.rejects(readWhole(join(root, 'a.md'), { most: 4 }), /larger/);
  assert.equal(await readWhole(join(root, 'b.md')), undefined);
  assert.equal(await removeFile(join(root, 'b.md')), 'missing');
});

test('removing asks with the content, and keeps the file after a no', async (t) => {
  const root = place(t, { 'a.md': 'text' });
  assert.equal(await removeFile(join(root, 'a.md'), { when: (content) => content.toString() !== 'text' }), 'kept');
  assert.ok(existsSync(join(root, 'a.md')));
  assert.equal(await removeFile(join(root, 'a.md'), { when: (content) => content.toString() === 'text' }), 'removed');
  assert.deepEqual(readdirSync(root), []);
});

test('trying to write leaves nothing behind', async (t) => {
  const root = place(t, {});
  await tryWriting(root);
  assert.deepEqual(readdirSync(root), []);
  writeFileSync(join(root, 'file'), '');
  await assert.rejects(tryWriting(join(root, 'file')));
});

test('S08-3: a write that failed does not stop the next one for the same file', async (t) => {
  const target = join(place(t, {}), 'a.md');
  const failing = () => {
    throw new Error('broken');
  };
  const [first, second] = await Promise.allSettled([
    writeWhole(target, 'one', { before: failing }),
    writeWhole(target, 'two'),
  ]);
  assert.deepEqual([first.status, second.status], ['rejected', 'fulfilled']);
  assert.equal(readFileSync(target, 'utf8'), 'two');
});
