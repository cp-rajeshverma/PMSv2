import assert from 'node:assert/strict';
import { closeSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createJobs } from '../02_code/packages/jobs.mjs';
import { nightlyBackup } from '../02_code/packages/nightly.mjs';
import { fill, installation, quiet, until } from './installation.mjs';

const addKey = (database, key, created) =>
  database.housekeeping((transaction) =>
    transaction.run(
      `INSERT INTO request_key (user_id, request_key, route, content_hash, status, answer, created_at)
       VALUES (1, ?, 'invite', ?, 201, '{"email":"asha@example.com"}', ?)`,
      [key, 'a'.repeat(64), created],
    ),
  );
const keys = (database) => database.all('SELECT request_key FROM request_key').map((row) => row.request_key);

/** An installation with the nightly job. "night" runs it as at a start after a missed night. */
async function place(t, changes = {}, modules = {}) {
  const at = installation(t);
  const database = await at.open();
  const jobs = createJobs({ database, now: at.now, log: at.log });
  const { backupFolder, now, log } = at;
  const databaseFile = join(at.root, 'sia.db');
  jobs.declare(
    nightlyBackup({
      app: 'sia',
      database: { ...database, ...changes },
      databaseFile,
      backupFolder,
      now,
      log,
      ...modules,
    }),
  );
  const night = async () => {
    jobs.open();
    await until(() => at.lines.some((line) => /^job_(done|repeats|failed)$/.test(line.event)));
    await jobs.close({ seconds: 10 });
  };
  return { ...at, database, jobs, night };
}

test('Backup: every night a copy of the database, and it can be opened and has the data', async (t) => {
  const { backupFolder, database, night, open, backups } = await place(t);
  addKey(database, 'yesterday', '2026-12-27T09:00:00Z');
  await night();
  assert.deepEqual(backups(), ['sia-20261227-100000-nightly.db']);
  const copy = await open({ file: join(backupFolder, backups()[0]) });
  assert.deepEqual(keys(copy), ['yesterday']);
  assert.equal(copy.get('SELECT status FROM job').status, 'running');
});

test('Backup: what is saved while the copy is made does not stop it', async (t) => {
  const { database, backups, open, backupFolder } = await place(t);
  fill(database);
  const made = database.backup('nightly');
  addKey(database, 'meanwhile', '2026-12-27T10:00:00Z');
  await made;
  const copy = await open({ file: join(backupFolder, backups()[0]) });
  assert.deepEqual(keys(copy), ['meanwhile']);
});

test('Backup: files older than 30 days are removed, and only own ones', async (t) => {
  const { backupFolder, night, backups, events } = await place(t);
  const old = ['sia-20261127-095959-nightly.db', 'sia-20261001-100000-before-update.db'];
  const left = ['sia-20261225-100000-nightly.db.unfinished', 'sia-20261225-100000-nightly.db.unfinished-journal'];
  const kept = [
    'sia-20261127-100001-nightly.db', // not yet 30 days
    'ram-20260101-100000-nightly.db',
    'sia-20260101-100000-before-golive.db', // named by a person
    'sia-20260101-100000-nightly - Copy.db',
    'my-sia-20260101-100000-nightly.db',
    'sia-20269999-100000-nightly.db', // no date
    'notes.txt',
  ];
  for (const name of [...old, ...left, ...kept]) writeFileSync(join(backupFolder, name), 'x');
  await night();
  assert.deepEqual(backups().sort(), [...kept, 'sia-20261227-100000-nightly.db'].sort());
  assert.deepEqual(
    events('backup_removed')
      .map((line) => line.file)
      .sort(),
    [...old, ...left].sort(),
  );
});

test('Backup: when it fails nothing is removed, the reason is known and the next attempt is planned', async (t) => {
  const { backupFolder, database, night, backups } = await place(t);
  const old = 'sia-20260101-100000-nightly.db';
  writeFileSync(join(backupFolder, old), 'x');
  const taken = 'sia-20261227-100000-nightly.db';
  mkdirSync(join(backupFolder, taken, 'x'), { recursive: true }); // a folder has the name, so the copy cannot get it
  await night();
  assert.deepEqual(backups().sort(), [old, taken]);
  const job = database.get('SELECT * FROM job');
  assert.equal(job.status, 'waiting');
  assert.equal(job.most_attempts, 5);
  assert.equal(job.next_attempt_at, '2026-12-27T10:01:00Z');
  assert.match(job.last_error, /backup/i);
});

test('S03-5: request keys older than 24 hours are gone, also from the backup, with their text', async (t) => {
  const { database, night, backupFolder, backups } = await place(t);
  addKey(database, 'old', '2026-12-26T10:00:00Z');
  await night();
  assert.deepEqual(keys(database), []);
  assert.equal(readFileSync(join(backupFolder, backups()[0])).includes('asha@example.com'), false);
});

test('jobs are removed 30 days after they ended. Open ones stay', async (t) => {
  const { database, night } = await place(t);
  const add = (kind, status, ended) =>
    database.housekeeping((transaction) =>
      transaction.run(
        `INSERT INTO job (kind, status, attempts, most_attempts, repeatable, next_attempt_at, last_error, created_at, ended_at)
         VALUES (?, ?, 1, 3, 1, ?, 'x', '2026-10-01T10:00:00Z', ?)`,
        [kind, status, status === 'waiting' ? '2027-01-01T00:00:00Z' : null, ended],
      ),
    );
  // Kinds that exist, so that they are not failed at the start.
  add('foundation_backup', 'done', '2026-11-27T10:00:00Z');
  add('foundation_backup', 'failed', '2026-11-27T10:00:00Z');
  add('foundation_backup', 'done', '2026-11-27T10:00:01Z');
  await night();
  const ended = database.all('SELECT ended_at FROM job ORDER BY id').map((row) => row.ended_at);
  assert.deepEqual(ended, ['2026-11-27T10:00:01Z', '2026-12-27T10:00:00Z']);
});

test('S06-8: each night one line has the last backup, the failed jobs and the free space', async (t) => {
  const { night, events } = await place(t);
  await night();
  const [line] = events('nightly_state');
  assert.equal(events('nightly_state').length, 1);
  assert.equal(line.level, 'info');
  assert.equal(line.last_backup, 'sia-20261227-100000-nightly.db');
  assert.equal(line.failed_jobs, 0);
  for (const free of [line.free_mb_database, line.free_mb_backup]) assert.equal(Number.isInteger(free), true);
});

test('S06-8: when the backup failed all night, one line says which one is the last', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { backupFolder, database, jobs, later, events } = await place(t, {
    backup: () => Promise.reject(new Error('the disk is full')),
  });
  const last = 'sia-20261226-203000-nightly.db';
  writeFileSync(join(backupFolder, last), 'x');
  writeFileSync(join(backupFolder, 'sia-20270601-203000-nightly.db'), 'x'); // from a time when the clock was wrong
  jobs.open();
  await quiet();
  for (const minutes of [1, 5, 25, 125]) {
    later(minutes);
    t.mock.timers.tick(minutes * 60_000);
    await quiet();
  }
  assert.equal(database.get('SELECT status FROM job').status, 'failed');
  assert.equal(events('nightly_state').length, 1);
  assert.equal(events('nightly_state')[0].level, 'warn');
  assert.equal(events('nightly_state')[0].last_backup, last);
});

/** Writes rubbish into the middle of a file, as a broken disk does. */
function damageFile(file) {
  const open = openSync(file, 'r+');
  writeSync(open, Buffer.alloc(200_000, 0xff), 0, 200_000, Math.floor(statSync(file).size / 2));
  closeSync(open);
}

test('Backup: a damaged copy is not kept', async (t) => {
  const { root, database, backups } = await place(t);
  fill(database);
  addKey(database, 'one', '2026-12-27T10:00:00Z');
  damageFile(join(root, 'sia.db'));
  await assert.rejects(database.backup('nightly'), /copy is damaged/);
  assert.deepEqual(backups(), []);
});

test('Backup: when a failed update leaves a damaged database, its backup stays', async (t) => {
  const { root, database, open, backups, log } = await place(t);
  fill(database);
  database.close();
  const broken = { module: '01_project', number: 1, name: '001_broken.sql', sql: 'INSERT INTO nowhere VALUES (1);' };
  const damaging = (_module, event) => event === 'backup_made' && damageFile(join(root, 'sia.db'));
  await assert.rejects(open({ more: [broken], log: { ...log, info: damaging } }), /nowhere/);
  assert.equal(backups().length, 1);
});

test('Backup: one that takes too long is given up, so it does not hold up the next nights', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const backup = (_reason, { signal }) =>
    new Promise((_done, failed) => signal.addEventListener('abort', () => failed(signal.reason)));
  const { jobs, database } = await place(t, { backup });
  jobs.open();
  await quiet();
  const state = () => ({ ...database.get('SELECT status, last_error FROM job') });
  t.mock.timers.tick(29 * 60_000);
  await quiet();
  assert.equal(state().status, 'running');
  t.mock.timers.tick(60_000);
  await quiet();
  assert.deepEqual(state(), { status: 'waiting', last_error: 'The backup took longer than 30 minutes' });
});

test('S08-4: a backup that is stopped in the middle leaves no file', async (t) => {
  const { database, backups } = await place(t);
  fill(database);
  const stop = new AbortController();
  const made = assert.rejects(database.backup('nightly', { signal: stop.signal }), /stopped/);
  await until(() => backups().length > 0);
  stop.abort(new Error('The server was stopped'));
  await made;
  assert.deepEqual(backups(), []);
});

test('S08-4: a backup that is stopped leaves no file that looks complete', async (t) => {
  const { database, backups } = await place(t);
  const stop = new AbortController();
  stop.abort(new Error('The server was stopped'));
  await assert.rejects(database.backup('nightly', { signal: stop.signal }), /stopped/);
  await quiet();
  assert.deepEqual(backups(), []);
});

test('S04-2, S04-9: every night modules remove what is old before the backup, and name rows that point to nothing', async (t) => {
  const removeOld = (transaction) => transaction.run("DELETE FROM request_key WHERE request_key = 'of a module'");
  const lost = { table: 'user_role_map', column: 'role_id', rows: 2 };
  const modules = { removeOld, lostRows: () => [{ ...lost, name: 'Ana' }] };
  const { database, night, open, backups, backupFolder, events } = await place(t, {}, modules);
  addKey(database, 'of a module', '2026-12-27T09:00:00Z');
  await night();
  assert.deepEqual(keys(database), []);
  assert.deepEqual(keys(await open({ file: join(backupFolder, backups()[0]) })), []);
  assert.deepEqual(events('rows_point_to_nothing'), [{ level: 'warn', event: 'rows_point_to_nothing', ...lost }]);
});

test('Backup: a mistake in a module is in the log, and the backup is made all the same', async (t) => {
  const fail = (text) => () => {
    throw new Error(text);
  };
  const { night, backups, events } = await place(t, {}, { removeOld: fail('one'), lostRows: fail('two') });
  await night();
  assert.equal(backups().length, 1);
  assert.deepEqual(
    events('module_failed').map(({ error }) => error),
    ['one', 'two'],
  );
  assert.equal(events('nightly_state').length, 1);
  assert.equal(events('job_done').length, 1);
});
