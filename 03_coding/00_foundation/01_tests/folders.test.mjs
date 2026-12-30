import assert from 'node:assert/strict';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { createFolders, overlaps } from '../02_code/packages/folders.mjs';
import { folderWith, move } from './folder.mjs';

const onWindows = process.platform === 'win32';

/** A workspace with one project, and the folder of the platform beside it. */
function setup(t, files = {}) {
  const root = realpathSync.native(
    folderWith(t, { 'workspace/aismith/shop/sia/.keep': '', 'platform/sia.db': 'data', ...files }),
  );
  const at = (...names) => join(root, ...names);
  const workspace = at('workspace');
  const folders = createFolders({ workspace, platform: [at('platform')] });
  return { at, workspace, folders, output: at('workspace', 'aismith', 'shop', 'sia') };
}
const refused = (work, reason) => assert.rejects(work, { reason });

test('RULE-PRJ-11: only folders inside the workspace can be used', async (t) => {
  const { at, workspace, folders, output } = setup(t, { 'workspace-2/a.md': '' });
  assert.deepEqual(await folders.inspect(output), { path: output, exists: true });
  const missing = join(workspace, 'aismith', 'new', 'deep');
  assert.deepEqual(await folders.inspect(missing), { path: missing, exists: false });
  await refused(folders.inspect(at('workspace-2')), 'outside');
  await refused(folders.inspect(at('gone')), 'outside');
  await refused(folders.inspect(workspace), 'outside'); // inside it, not the workspace itself
  await refused(folders.inspect('aismith\\shop'), 'incomplete');
  await refused(folders.inspect(`${workspace}\\aismith\\..\\..\\platform`), 'name');
  await refused(folders.inspect(`${workspace}/aismith/../shop`), 'name');
  for (const name of ['nul', 'shop.', 'shop ', 'shop:hidden'])
    await refused(folders.inspect(`${workspace}/aismith/${name}`), 'name');
  await refused(folders.inspect(join(output, '.keep')), 'unreachable'); // a file
});

test('RULE-PRJ-11: a network address of the same computer does not lead out', { skip: !onWindows }, async (t) => {
  const { folders, at } = setup(t);
  await refused(folders.inspect(`\\\\localhost\\${at()[0]}$${at('platform').slice(2)}`), 'outside');
  await refused(folders.inspect(`\\\\?\\${at('platform')}`), 'incomplete');
});

test('AD-11: a link is followed, and what counts is where it leads', async (t) => {
  const { at, workspace, folders, output } = setup(t);
  symlinkSync(at('platform'), join(workspace, 'out'), 'junction');
  symlinkSync(join(workspace, 'aismith'), join(workspace, 'short'), 'junction');
  await refused(folders.inspect(join(workspace, 'out')), 'outside');
  await refused(folders.inspect(join(workspace, 'out', 'new')), 'outside');
  assert.equal((await folders.inspect(join(workspace, 'short', 'shop', 'sia'))).path, output);
});

test('AD-11: the workspace itself may be a link', async (t) => {
  const { at, workspace, output } = setup(t);
  symlinkSync(workspace, at('drive'), 'junction');
  const folders = createFolders({ workspace: at('drive'), platform: [] });
  assert.equal((await folders.inspect(at('drive', 'aismith', 'shop', 'sia'))).path, output);
  await folders.write(output, 'a.md', 'text');
  assert.equal(readFileSync(join(output, 'a.md'), 'utf8'), 'text');
});

test('RULE-PRJ-10: a folder of the platform is never used, also when it is inside the workspace', async (t) => {
  const { workspace } = setup(t);
  const folders = createFolders({ workspace, platform: [join(workspace, 'aismith', 'platform')] });
  mkdirSync(join(workspace, 'aismith', 'platform'));
  await refused(folders.inspect(join(workspace, 'aismith', 'platform', 'data')), 'platform');
  await refused(folders.inspect(join(workspace, 'aismith')), 'platform');
  await folders.inspect(join(workspace, 'aismith', 'shop'));
});

test('RULE-PRJ-10: settings that overlap are named', async (t) => {
  const { at, workspace } = setup(t);
  symlinkSync(workspace, at('linked'), 'junction');
  const others = { DATABASE_FILE: at('linked', 'data'), BACKUP_DIR: at('backup'), EXCHANGE_DIR: at('workspace-2') };
  assert.deepEqual(await overlaps(workspace, others), ['DATABASE_FILE']);
  assert.deepEqual(await overlaps(at(), others), ['DATABASE_FILE', 'BACKUP_DIR', 'EXCHANGE_DIR']);
});

test('PRJ-15: the list shows real folders that can be used, and starts at the nearest one', async (t) => {
  const { at, workspace, folders, output } = setup(t, {
    'workspace/aismith/.git/x': '',
    'workspace/aismith/a.md': '',
    'workspace/aismith/con/x': '',
    'workspace/Zeta/x': '',
  });
  symlinkSync(at('platform'), join(workspace, 'aismith', 'link'), 'junction');
  const customer = join(workspace, 'aismith');
  const shown = { path: customer, up: workspace, folders: [{ name: 'shop', path: join(customer, 'shop') }] };
  assert.deepEqual(await folders.list(customer), shown);
  assert.deepEqual(await folders.list(join(customer, 'gone', 'deeper')), shown);
  assert.deepEqual(await folders.list(join(customer, 'a.md')), shown);
  const top = await folders.list();
  assert.equal(top.up, null);
  assert.deepEqual(
    top.folders.map(({ name }) => name),
    ['aismith', 'Zeta'],
  );
  for (const near of [at('platform'), join(customer, 'link'), 'nonsense', `${customer}\\..\\..`, dirname(workspace)]) {
    assert.deepEqual(await folders.list(near), top, near);
  }
  assert.equal((await folders.list(output)).up, dirname(output));
});

test('RULE-PRJ-22: a new repository gets the standard folders and the output folder', async (t) => {
  const { workspace, folders } = setup(t);
  const repository = join(workspace, 'rv-tech', 'orders');
  const output = join(repository, 'sia');
  await folders.create({ repository, output });
  assert.deepEqual(readdirSync(repository), ['01_mockup', '02_design', '03_coding', 'docs', 'sia']);
});

test('RULE-PRJ-22: an empty or half-made repository is completed, one with content stays as it is', async (t) => {
  const { workspace, folders } = setup(t, { 'workspace/a/full/code.js': '', 'workspace/a/started/docs/x.md': '' });
  const at = (name) => join(workspace, 'a', name);
  mkdirSync(at('empty'));
  mkdirSync(join(at('half'), '01_mockup'), { recursive: true });
  for (const name of ['empty', 'half', 'full', 'started']) {
    await folders.create({ repository: at(name), output: join(workspace, 'a', 'out', name) });
  }
  const standard = ['01_mockup', '02_design', '03_coding', 'docs'];
  assert.deepEqual(readdirSync(at('empty')), standard);
  assert.deepEqual(readdirSync(at('half')), standard);
  assert.deepEqual(readdirSync(at('full')), ['code.js']);
  assert.deepEqual(readdirSync(at('started')), ['docs']);
});

test('AD-11: nothing is created outside', async (t) => {
  const { at, workspace, folders, output } = setup(t);
  await refused(folders.create({ repository: at('new'), output }), 'outside');
  await refused(folders.create({ repository: join(workspace, 'new'), output: at('new') }), 'outside');
  assert.ok(!existsSync(at('new')));
  assert.ok(!existsSync(join(workspace, 'new')));
});

test('RULE-PRJ-13: the check says whether SIA can write in the output folder', async (t) => {
  const { folders, output, at } = setup(t);
  await folders.tryOutput(output);
  assert.deepEqual(readdirSync(output), ['.keep']);
  await refused(folders.tryOutput(at('platform')), 'outside');
});

test('AD-5: a document is written, read, replaced and removed with its folder', async (t) => {
  const { folders, output } = setup(t);
  const file = 'runs/RUN-003/SIARAM-BRD-PROJECT-r0.1.md';
  assert.equal(await folders.read(output, file), undefined);
  const first = await folders.write(output, file, 'one\ntwo\n');
  assert.equal(first.result, 'written');
  assert.deepEqual(await folders.read(output, file), { text: 'one\ntwo\n', hash: first.hash });
  const second = await folders.write(output, file, 'three', { known: [first.hash] });
  assert.equal(second.result, 'written');
  await folders.write(output, 'runs/RUN-003/other.md', 'x');
  assert.equal(await folders.remove(output, file, { known: [second.hash] }), 'removed');
  assert.deepEqual(readdirSync(join(output, 'runs', 'RUN-003')), ['other.md']);
  const { hash } = await folders.read(output, 'runs/RUN-003/other.md');
  await folders.remove(output, 'runs/RUN-003/other.md', { known: [hash] });
  assert.deepEqual(readdirSync(join(output, 'runs')), []);
  assert.equal(await folders.remove(output, file, { known: [] }), 'missing');
});

test('AD-5: a file that a person changed is neither overwritten nor removed', async (t) => {
  const { folders, output } = setup(t);
  const { hash } = await folders.write(output, 'a.md', 'one\n');
  writeFileSync(join(output, 'a.md'), 'mine\n');
  assert.deepEqual(await folders.write(output, 'a.md', 'two\n', { known: [hash] }), { result: 'changed_by_hand' });
  assert.equal(await folders.remove(output, 'a.md', { known: [hash] }), 'changed_by_hand');
  assert.equal(readFileSync(join(output, 'a.md'), 'utf8'), 'mine\n');
  writeFileSync(join(output, 'b.md'), 'was here before SIA');
  assert.deepEqual(await folders.write(output, 'b.md', 'two'), { result: 'changed_by_hand' });
  assert.deepEqual(readdirSync(output), ['.keep', 'a.md', 'b.md']);
});

test('AD-5: what an attempt to write a document left goes with it, also when the document stays', async (t) => {
  const { folders, output } = setup(t);
  const { hash } = await folders.write(output, 'runs/a.md', 'one\n');
  writeFileSync(join(output, 'runs', 'a.md.unfinished'), 'on');
  assert.equal(await folders.remove(output, 'runs/a.md', { known: [] }), 'changed_by_hand');
  assert.deepEqual(readdirSync(join(output, 'runs')), ['a.md']);
  writeFileSync(join(output, 'runs', 'a.md.unfinished'), 'on');
  assert.equal(await folders.remove(output, 'runs/a.md', { known: [hash] }), 'removed');
  assert.equal(readdirSync(output).includes('runs'), false);
});

test('AD-5: other line endings, a repeated job and a missing file are not a change by a person', async (t) => {
  const { folders, output } = setup(t);
  const { hash } = await folders.write(output, 'a.md', 'one\ntwo\n');
  writeFileSync(join(output, 'a.md'), 'one\r\ntwo\r\n'); // as Git can write it
  assert.equal((await folders.write(output, 'a.md', 'new\n', { known: [hash] })).result, 'written');
  // The server ended after writing and before saving the hash.
  assert.equal((await folders.write(output, 'a.md', 'new\n', { known: [hash] })).result, 'written');
  rmSync(output, { recursive: true });
  assert.equal((await folders.write(output, 'runs/a.md', 'new\n', { known: [hash] })).result, 'written');
});

test('AD-11: a folder that becomes a link after the check is refused', async (t) => {
  const { at, workspace, folders, output } = setup(t, { 'workspace/other/shop/sia/a.md': 'of another customer' });
  await folders.write(output, 'runs/a.md', 'text');
  const { hash } = await folders.read(output, 'runs/a.md');
  const attempts = () => [
    () => folders.read(output, 'runs/a.md'),
    () => folders.write(output, 'runs/a.md', 'new', { known: [hash] }),
    () => folders.remove(output, 'runs/a.md', { known: [hash] }),
  ];
  for (const [folder, target] of [
    [join(output, 'runs'), at('platform')],
    [output, join(workspace, 'other', 'shop', 'sia')], // inside the workspace, but of another project
    [dirname(output), join(workspace, 'other', 'shop')],
  ]) {
    await move(folder, `${folder}-moved`);
    symlinkSync(target, folder, 'junction');
    for (const attempt of attempts()) await refused(attempt(), 'link');
    rmSync(folder);
    await move(`${folder}-moved`, folder);
  }
  assert.deepEqual(readdirSync(at('platform')), ['sia.db']);
  assert.deepEqual(readdirSync(join(workspace, 'other', 'shop', 'sia')), ['a.md']);
});

test('AD-11: a file name cannot lead out of the output folder', async (t) => {
  const { folders, output, at } = setup(t);
  const names = ['../a.md', 'runs/../../a.md', '/a.md', 'C:/a.md', 'runs\\..\\a.md', 'a.md:x', 'nul', 'runs//a.md', ''];
  for (const name of [...names, at('platform', 'sia.db')]) {
    await refused(folders.write(output, name, 'x'), 'name');
    await refused(folders.read(output, name), 'name');
    await refused(folders.remove(output, name, { known: [] }), 'name');
  }
});

test('S06-4: a problem names no folder, because a path can hold the name of a person', async (t) => {
  const { folders, output, workspace } = setup(t);
  mkdirSync(join(output, 'a.md'));
  rmSync(join(workspace, 'aismith', 'shop', 'sia', '.keep'));
  for (const work of [
    () => folders.write(output, 'a.md', 'x'),
    () => folders.read(output, 'a.md'),
    () => folders.inspect('x'),
  ]) {
    await assert.rejects(work, (error) => !error.message.includes('aismith') && Boolean(error.reason));
  }
});

test('AD-11: a project is only created and tried where it keeps its folders, not where a link leads by now', async (t) => {
  const { at, workspace, folders, output } = setup(t, { 'workspace/other/shop/a.md': 'of another customer' });
  const repository = dirname(output);
  assert.deepEqual(await folders.kept(repository), { path: repository, exists: true });
  await move(repository, at('moved'));
  symlinkSync(join(workspace, 'other', 'shop'), repository, 'junction');
  await refused(folders.create({ repository, output }), 'link');
  await refused(folders.kept(repository), 'link');
  await refused(folders.tryOutput(output), 'link');
  assert.deepEqual(readdirSync(join(workspace, 'other', 'shop')), ['a.md']);
});

test('locating reads nothing in a folder, and gives the way to it only for comparing', async (t) => {
  const { folders, output, workspace } = setup(t);
  assert.equal(await folders.root(), workspace);
  const file = join(output, '.keep');
  const { path, exists, way } = await folders.locate(file); // a check says that it is a file
  assert.deepEqual([path, exists, way.slice(0, 2)], [file, true, [file, output]]);
  await assert.rejects(folders.locate(join(file, 'deeper')), (error) => {
    assert.deepEqual([error.reason, error.way[0]], ['unreachable', file]);
    return !JSON.stringify({ ...error }).includes('.keep') && !error.stack.includes('.keep');
  });
});

test('AD-11: outside the workspace nobody learns what is there', async (t) => {
  const { folders, at, workspace } = setup(t, { 'beside/a.md': '' });
  symlinkSync(at('nowhere'), at('dead'), 'junction');
  symlinkSync(at('beside'), join(workspace, 'out'), 'junction');
  const paths = [
    at('beside', 'a.md', 'x'),
    at('beside', 'b.md', 'x'),
    at('dead', 'x'),
    join(workspace, 'out', 'a.md', 'x'),
  ];
  if (onWindows) paths.push('Q:\\a', 'C:\\Windows\\win.ini\\x', 'C:\\Windows\\System32\\config\\x\\y');
  for (const path of paths) await refused(folders.locate(path), 'outside');
});

test('the names of the real path count, not only those that a person typed', async (t) => {
  const { folders, workspace } = setup(t);
  mkdirSync(join(workspace, 'sh\u200bop'));
  symlinkSync(join(workspace, 'sh\u200bop'), join(workspace, 'alias'), 'junction');
  await refused(folders.locate(join(workspace, 'alias', 'x')), 'name');
});

test('RULE-PRJ-22: says before whether standard folders will be added', async (t) => {
  const { workspace, folders } = setup(t, { 'workspace/a/full/x.js': '' });
  const at = (name) => join(workspace, 'a', name);
  mkdirSync(join(at('half'), 'docs'), { recursive: true });
  for (const [name, wanted] of Object.entries({ gone: true, half: true, full: false }))
    assert.equal(await folders.isIncomplete(at(name)), wanted, name);
  await folders.create({ repository: at('half'), output: at('out') });
  assert.equal(await folders.isIncomplete(at('half')), false);
});

test('a name with a sign that nobody can see is refused, because two folders would look the same', async (t) => {
  const { workspace, folders } = setup(t);
  for (const name of ['shop\u200b', 'sh\u202eop', 'sh\u00adop']) {
    mkdirSync(join(workspace, name));
    await refused(folders.locate(join(workspace, name)), 'name');
  }
  assert.deepEqual(
    (await folders.list()).folders.map(({ name }) => name),
    ['aismith'],
  );
});

test('S08-6: without the workspace everything says so', async (t) => {
  const { folders, workspace, output, at } = setup(t);
  await folders.check();
  await move(workspace, at('away'));
  for (const work of [
    () => folders.check(),
    () => folders.list(),
    () => folders.inspect(output),
    () => folders.write(output, 'a.md', 'x'),
  ]) {
    await assert.rejects(work, { reason: 'unreachable' });
  }
  assert.ok(!existsSync(workspace));
});

test('S08-6: when the folder for backups cannot be reached, project folders still work', async (t) => {
  const { workspace, output } = setup(t);
  const gone = onWindows ? 'Q:\\backup' : '/nowhere/backup';
  const folders = createFolders({ workspace, platform: [gone] });
  assert.equal((await folders.write(output, 'a.md', 'text')).result, 'written');
});

test('AD-11: a computer that a person names is not contacted', { skip: !onWindows }, async (t) => {
  const { folders, workspace } = setup(t);
  const address = '\\\\sdlcpipe-no-such-computer\\share\\a';
  const began = Date.now();
  await refused(folders.inspect(address), 'outside');
  await refused(folders.inspect(address.replaceAll('\\', '/')), 'outside');
  assert.equal((await folders.list(address)).path, workspace);
  assert.ok(Date.now() - began < 1000);
});

test('AD-11: a workspace on another computer works with its network address', { skip: !onWindows }, async (t) => {
  const { at, output } = setup(t);
  const share = (path) => `\\\\localhost\\${path[0]}$${path.slice(2)}`;
  const folders = createFolders({ workspace: share(at('workspace')), platform: [] });
  assert.equal((await folders.inspect(share(output))).path, share(output));
  await folders.write(share(output), 'runs/a.md', 'text');
  assert.equal(readFileSync(join(output, 'runs', 'a.md'), 'utf8'), 'text');
  await refused(folders.inspect(share(at('platform'))), 'outside');
});

test('RULE-PRJ-22: a repository with a file named like a standard folder stays as it is', async (t) => {
  const { workspace, folders } = setup(t, { 'workspace/a/b/docs': 'a file' });
  const repository = join(workspace, 'a', 'b');
  await folders.create({ repository, output: join(repository, 'sia') });
  assert.deepEqual(readdirSync(repository), ['docs', 'sia']);
});

test('AD-5: what a person saves while SIA waits for the file stays', { skip: !onWindows }, async (t) => {
  const { folders, output } = setup(t);
  const { hash } = await folders.write(output, 'a.md', 'one');
  const held = openSync(join(output, 'a.md'), 'r+');
  setTimeout(() => writeSync(held, 'mine', 0), 100);
  setTimeout(() => closeSync(held), 400); // later, so that no attempt can fall between saving and closing
  assert.deepEqual(await folders.write(output, 'a.md', 'two', { known: [hash] }), { result: 'changed_by_hand' });
  assert.equal(readFileSync(join(output, 'a.md'), 'utf8'), 'mine');
});

test('RULE-PRJ-10: a folder of the platform that is away is compared as it was last seen', async (t) => {
  const { at, workspace } = setup(t);
  const real = join(workspace, 'aismith', 'platform');
  mkdirSync(real);
  symlinkSync(real, at('data'), 'junction');
  const folders = createFolders({ workspace, platform: [at('data')] });
  await refused(folders.inspect(real), 'platform');
  rmSync(at('data'));
  symlinkSync(at('nowhere'), at('data'), 'junction');
  await refused(folders.inspect(real), 'platform');
});
