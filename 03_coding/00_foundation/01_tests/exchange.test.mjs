import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createExchange } from '../02_code/packages/exchange.mjs';
import { folderWith, move } from './folder.mjs';

const design = resolve(import.meta.dirname, '../../../02_design');
const json = (...names) => JSON.parse(readFileSync(join(design, ...names), 'utf8'));
const run = json('02_run/02_contracts/examples/published-run.json');
const list = json('01_project/02_contracts/examples/project-list.json');
const RUN = { 1: json('02_run/02_contracts/published-run.schema.json') };
const LIST = { 1: json('01_project/02_contracts/project-list.schema.json') };

/** The two halves as SIA and RAM see them, with what they write into the log. */
function setup(t, files = {}) {
  const folder = realpathSync.native(folderWith(t, { 'x/.keep': '', ...files }));
  const root = join(folder, 'x');
  const lines = [];
  const note = (level) => (_module, event, details) => lines.push({ level, event, ...details });
  const log = { info: note('info'), warn: note('warn'), error: note('error') };
  const open = (app) => createExchange({ folder: root, app, log });
  const names = (half = 'from-sia') => readdirSync(join(root, half));
  return { folder, root, lines, names, sia: open('sia'), ram: open('ram') };
}
const publish = (sia, sequence, changes = {}) => sia.write({ ...run, sequence, ...changes }, RUN);
const put = (root, name, content) => {
  mkdirSync(join(root, 'from-sia'), { recursive: true });
  writeFileSync(join(root, 'from-sia', name), typeof content === 'string' ? content : JSON.stringify(content));
};

test('AD-6: SIA writes a numbered file, RAM finds and reads it', async (t) => {
  const { sia, ram, names } = setup(t);
  assert.deepEqual(await ram.newest('run'), []);
  assert.equal(await sia.highest('run', 'SIARAM'), 0);
  await publish(sia, 7);
  await sia.write(list, LIST);
  assert.deepEqual(names(), ['project-list-00000012.json', 'run-SIARAM-00000007.json']);
  assert.equal(await sia.highest('run', 'SIARAM'), 7);
  assert.equal(await sia.highest('project-list', null), 12);
  const [found, ...more] = await ram.newest('run');
  assert.deepEqual(more, []);
  assert.deepEqual([found.project, found.number], ['SIARAM', 7]);
  assert.deepEqual(await ram.read(found, RUN), run);
  const [projects] = await ram.newest('project-list');
  assert.equal(projects.project, null);
  assert.deepEqual(await ram.read(projects, LIST), list);
});

test('AD-6: the newest file of each project is found by its number', async (t) => {
  const { sia, ram, root } = setup(t);
  for (const sequence of [9, 10]) await publish(sia, sequence);
  await publish(sia, 3, { project: 'SDC' });
  for (const name of [
    'run-SIARAM-00000011.json.unfinished',
    'run-SIARAM-99.json',
    'run-siaram-00000012.json',
    'x.json',
  ])
    put(root, name, '{}');
  const found = (await ram.newest('run')).map(({ project, number }) => [project, number]);
  assert.deepEqual(found, [
    ['SDC', 3],
    ['SIARAM', 10],
  ]);
});

test('AD-6: the highest number of each project is found with one look, only in the own half', async (t) => {
  const { sia, ram, root } = setup(t);
  assert.deepEqual([...(await sia.highestOfEach('run'))], []);
  for (const sequence of [9, 10]) await publish(sia, sequence);
  await publish(sia, 3, { project: 'SDC' });
  await sia.write(list, LIST);
  await ram.write({ ...run, sequence: 50 }, RUN);
  put(root, 'run-SIARAM-00000011.json.unfinished', '{}');
  assert.deepEqual([...(await sia.highestOfEach('run'))].sort(), [
    ['SDC', 3],
    ['SIARAM', 10],
  ]);
  assert.deepEqual([...(await sia.highestOfEach('project-list'))], [[null, 12]]);
});

test('AD-6: a published file never changes, and a repeated job is done', async (t) => {
  const { sia, names, root } = setup(t);
  await publish(sia, 7);
  await publish(sia, 7); // the server ended before it could save that the file was written
  await assert.rejects(publish(sia, 7, { published_by: 'Meera Shah' }), { reason: 'number_taken' });
  assert.equal(
    JSON.parse(readFileSync(join(root, 'from-sia', 'run-SIARAM-00000007.json'), 'utf8')).published_by,
    'Rajesh V',
  );
  await publish(sia, 9);
  await publish(sia, 7); // after a restore
  await assert.rejects(publish(sia, 8), { reason: 'number_taken' });
  assert.deepEqual(names(), ['run-SIARAM-00000007.json', 'run-SIARAM-00000009.json']);
});

test('AD-6: two that write the same number: exactly one gets it, also at the very first time', async (t) => {
  const { sia, root } = setup(t);
  const people = ['Rajesh V', 'Meera Shah'];
  const results = await Promise.allSettled(people.map((published_by) => publish(sia, 2, { published_by })));
  const winner = results.findIndex(({ status }) => status === 'fulfilled');
  assert.equal(results[1 - winner].reason?.reason, 'number_taken');
  const written = JSON.parse(readFileSync(join(root, 'from-sia', 'run-SIARAM-00000002.json'), 'utf8'));
  assert.equal(written.published_by, people[winner]);
  await Promise.all([publish(sia, 3), publish(sia, 3)]); // the same content is no conflict
});

test('ADR-003: the last 20 of each project stay, and the project list counts on its own', async (t) => {
  const { sia, names, root } = setup(t);
  await sia.write({ ...list, sequence: 1 }, LIST);
  await publish(sia, 1, { project: 'SDC' });
  put(root, 'run-SIARAM-00000001.json.unfinished', 'half');
  put(root, 'note.txt', 'of a person');
  for (let sequence = 1; sequence <= 23; sequence++) await publish(sia, sequence);
  const left = names();
  assert.deepEqual(left.slice(0, 3), ['note.txt', 'project-list-00000001.json', 'run-SDC-00000001.json']);
  assert.equal(left.length, 23);
  assert.equal(left[3], 'run-SIARAM-00000004.json');
  assert.equal(left.at(-1), 'run-SIARAM-00000023.json');
});

test('S03-9: unknown fields are ignored, an unknown format is refused', async (t) => {
  const { ram, root } = setup(t);
  const read = async () => ram.read((await ram.newest('run'))[0], RUN);
  put(root, 'run-SIARAM-00000001.json', { ...run, sequence: 1, later: { a: 1 } });
  assert.deepEqual((await read()).later, { a: 1 });
  put(root, 'run-SIARAM-00000002.json', { ...run, sequence: 2, format: 2 });
  await assert.rejects(read(), { reason: 'unreadable', message: /format 2/ });
});

test('AD-6: a file that cannot be read is reported once, without its content', async (t) => {
  const { ram, root, lines } = setup(t);
  const wrong = {
    'no JSON': 'secret text',
    'cut off': JSON.stringify(run).slice(0, 500),
    'not an object': '[]',
    'nothing in it': 'null',
    'another number': { ...run, sequence: 8 },
    'another project': { ...run, project: 'SDC' },
    'another kind': { ...run, kind: 'project-list' },
    'a time that does not exist': { ...run, time: '2026-13-45T10:00:00Z' },
    'a missing part': { ...run, documents: undefined },
    'a wrong value': { ...run, documents: 'secret text' },
  };
  for (const [name, content] of Object.entries(wrong)) {
    rmSync(join(root, 'from-sia'), { recursive: true, force: true });
    put(root, 'run-SIARAM-00000007.json', content);
    lines.length = 0;
    const [found] = await ram.newest('run');
    for (let look = 0; look < 3; look++) await assert.rejects(ram.read(found, RUN), { reason: 'unreadable' }, name);
    assert.equal(lines.length, 1, name);
    assert.deepEqual(
      [lines[0].level, lines[0].event, lines[0].file],
      ['error', 'exchange_unreadable', 'run-SIARAM-00000007.json'],
    );
    assert.ok(!JSON.stringify(lines).includes('secret'), name);
  }
});

test('AD-6: a file that does not fit its contract is not written', async (t) => {
  const { sia, root } = setup(t);
  await assert.rejects(publish(sia, 1, { documents: [] }), { reason: 'unreadable' });
  await assert.rejects(publish(sia, 0), { reason: 'unreadable' });
  await assert.rejects(publish(sia, 100_000_000), { reason: 'unreadable' });
  await assert.rejects(publish(sia, 1, { project: '../a' }), { reason: 'unreadable' });
  await assert.rejects(publish(sia, 1, { format: 2 }), { reason: 'unreadable' });
  assert.ok(!readdirSync(root).includes('from-sia') || readdirSync(join(root, 'from-sia')).length === 0);
});

test('AD-6: numbers that start again are noticed, because the mark is another one', async (t) => {
  const { sia, ram, root } = setup(t);
  await publish(sia, 7);
  const [before] = await ram.newest('run');
  assert.equal((await ram.newest('run'))[0].mark, before.mark);
  rmSync(join(root, 'from-sia'), { recursive: true });
  await publish(sia, 7, { published_by: 'Meera Shah' });
  assert.notEqual((await ram.newest('run'))[0].mark, before.mark);
});

test('AD-11: each side writes only in its own half, and a half that is a link is refused', async (t) => {
  const { sia, ram, folder, root, names } = setup(t, { 'elsewhere/run-SIARAM-00000001.json': run });
  await ram.write({ ...run, sequence: 1 }, RUN);
  assert.deepEqual(names('from-ram'), ['run-SIARAM-00000001.json']);
  assert.ok(!readdirSync(root).includes('from-sia'));
  symlinkSync(join(folder, 'elsewhere'), join(root, 'from-sia'), 'junction');
  await assert.rejects(publish(sia, 2), { reason: 'link' });
  await assert.rejects(ram.newest('run'), { reason: 'link' });
  await assert.rejects(sia.check(), { reason: 'link' });
  assert.deepEqual(readdirSync(join(folder, 'elsewhere')), ['run-SIARAM-00000001.json']);
});

test('S08-5, S08-6: the own half is made at start, the exchange folder never', async (t) => {
  const { sia, ram, root } = setup(t);
  await sia.open();
  await sia.check();
  await ram.check(); // nothing was published yet, which is not an error
  assert.deepEqual(readdirSync(root).sort(), ['.keep', 'from-sia']);
  assert.deepEqual(readdirSync(join(root, 'from-sia')), []);
  rmSync(root, { recursive: true });
  for (const work of [
    () => sia.open(),
    () => sia.check(),
    () => ram.newest('run'),
    () => publish(sia, 1),
    () => sia.highest('run', 'SIARAM'),
    () => sia.highestOfEach('run'),
  ])
    await assert.rejects(work, { reason: 'unreachable' });
});

const ofRun = (code) => (content) => content.run.code === code;
const numbersOf = (names) => names.map((name) => Number(/(\d{8})\.json/.exec(name)[1]));

test('ADR-003: earlier files that nobody needs go, never the newest one, and only of this project', async (t) => {
  const { sia, names, root, lines } = setup(t);
  await sia.removeEarlier('run', 'SIARAM', () => true); // nothing was written yet
  const other = { run: { ...run.run, code: 'RUN-009' } };
  for (const sequence of [1, 2, 4]) await publish(sia, sequence);
  await publish(sia, 3, { project: 'SDC' });
  await publish(sia, 9, { project: 'SDC' });
  await publish(sia, 5, other);
  await publish(sia, 6);
  await sia.write(list, LIST);
  put(root, 'run-SIARAM-00000003.json', '{ "half": '); // nobody knows whose it is
  put(root, 'run-SIARAM-00000007.json.unfinished', '{}');
  await sia.removeEarlier('run', 'SIARAM', ofRun(run.run.code), { numbers: [2, 5, 6] });
  assert.deepEqual(numbersOf(names()), [12, 3, 9, 1, 3, 4, 5, 6]);
  await sia.removeEarlier('run', 'SIARAM', ofRun(run.run.code));
  assert.deepEqual(numbersOf(names()), [12, 3, 9, 3, 5, 6]);
  const { event, file, error } = lines.at(-1);
  assert.deepEqual(
    [event, file, error],
    ['exchange_file_not_removed', 'run-SIARAM-00000003.json', 'It is not complete JSON'],
  );
});

test('ADR-003: one earlier file that cannot be removed does not stop the others, and the caller is told', async (t) => {
  const { sia, names, root } = setup(t);
  for (const sequence of [2, 3]) await publish(sia, sequence);
  mkdirSync(join(root, 'from-sia', 'run-SIARAM-00000001.json')); // something else in its place
  await publish(sia, 4, { run: { ...run.run, code: 'RUN-009' } });
  await assert.rejects(sia.removeEarlier('run', 'SIARAM', ofRun(run.run.code)));
  assert.deepEqual(numbersOf(names()), [1, 4]);
});

test('S08-6: without the folder the caller of a removal is told', async (t) => {
  const { sia, folder, root } = setup(t);
  await publish(sia, 1);
  await move(root, join(folder, 'away'));
  await assert.rejects(
    sia.removeEarlier('run', 'SIARAM', () => true),
    { reason: 'unreachable' },
  );
});

test('ADR-003: an old file that cannot be removed is only a warning', async (t) => {
  const { sia, names, lines, root } = setup(t);
  mkdirSync(join(root, 'from-sia', 'run-SIARAM-00000001.json'), { recursive: true });
  for (let sequence = 2; sequence <= 21; sequence++) await publish(sia, sequence);
  assert.equal(names().length, 21);
  const { level, event, file } = lines.at(-1);
  assert.deepEqual([level, event, file], ['warn', 'exchange_file_not_removed', 'run-SIARAM-00000001.json']);
});

test('AD-6: what is too large to be read is not written', async (t) => {
  const { sia, ram, root, names } = setup(t);
  await publish(sia, 1);
  await assert.rejects(publish(sia, 2, { published_by: 'x'.repeat(100_000_000) }), { reason: 'unreadable' });
  assert.deepEqual(names(), ['run-SIARAM-00000001.json']);
  truncateSync(join(root, 'from-sia', 'run-SIARAM-00000001.json'), 100_000_001);
  await assert.rejects(ram.read((await ram.newest('run'))[0], RUN), { reason: 'unreadable', message: /larger/ });
});

test('AD-6: something else in the place of a file is reported too, a file that was removed is not', async (t) => {
  const { ram, root, lines } = setup(t);
  mkdirSync(join(root, 'from-sia', 'run-SIARAM-00000001.json'), { recursive: true });
  const [found] = await ram.newest('run');
  for (let look = 0; look < 2; look++) await assert.rejects(ram.read(found, RUN), { reason: 'unreachable' });
  assert.equal(lines.length, 1);
  assert.ok(!lines[0].error.includes(root));
  await assert.rejects(ram.read({ ...found, number: 5, mark: 'x' }, RUN), { reason: 'missing' });
  assert.equal(lines.length, 1);
});

test('S08-5: the start tries to write in the own half', { skip: process.platform !== 'win32' }, async (t) => {
  const { sia, root } = setup(t);
  await sia.open();
  const half = join(root, 'from-sia');
  execFileSync('icacls', [half, '/deny', '*S-1-1-0:(WD)']);
  try {
    await assert.rejects(sia.open(), { reason: 'unreachable' });
    await sia.check(); // it can still be read
  } finally {
    execFileSync('icacls', [half, '/remove:d', '*S-1-1-0']);
  }
});

test('AD-6: two servers on the same half by mistake: no file is replaced', async (t) => {
  const { folder, root, sia, names } = setup(t);
  await publish(sia, 1);
  symlinkSync(root, join(folder, 'second'), 'junction'); // another name, so the two know nothing of each other
  const second = createExchange({ folder: join(folder, 'second'), app: 'sia', log: { info() {}, warn() {} } });
  const results = await Promise.allSettled([publish(sia, 2), publish(second, 2, { published_by: 'Meera Shah' })]);
  const winners = results.flatMap(({ status }, index) =>
    status === 'fulfilled' ? [['Rajesh V', 'Meera Shah'][index]] : [],
  );
  assert.equal(winners.length, 1);
  assert.ok(names().includes('run-SIARAM-00000002.json'));
  const written = JSON.parse(readFileSync(join(root, 'from-sia', 'run-SIARAM-00000002.json'), 'utf8'));
  assert.equal(written.published_by, winners[0]);
});

test('AD-6: another problem of the same file is reported too', async (t) => {
  const { ram, root, lines } = setup(t);
  const file = join(root, 'from-sia', 'run-SIARAM-00000001.json');
  mkdirSync(file, { recursive: true });
  const [found] = await ram.newest('run');
  await assert.rejects(ram.read(found, RUN), { reason: 'unreachable' });
  rmSync(file, { recursive: true });
  writeFileSync(file, '{}');
  for (let look = 0; look < 2; look++) await assert.rejects(ram.read(found, RUN), { reason: 'unreadable' });
  assert.equal(lines.length, 2);
});

test('ADR-003: old files that cannot be opened do not hold up a publish', {
  skip: process.platform !== 'win32',
}, async (t) => {
  const { sia, root, lines } = setup(t);
  for (let sequence = 1; sequence <= 20; sequence++) await publish(sia, sequence);
  const old = join(root, 'from-sia', 'run-SIARAM-00000001.json');
  execFileSync('icacls', [old, '/deny', '*S-1-1-0:(RD)']);
  try {
    const began = Date.now();
    await publish(sia, 21);
    assert.ok(Date.now() - began < 1500);
    assert.equal(lines.at(-1).event, 'exchange_file_not_removed');
  } finally {
    execFileSync('icacls', [old, '/remove:d', '*S-1-1-0']);
  }
});
