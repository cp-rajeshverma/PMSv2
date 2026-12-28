import { statfsSync } from 'node:fs';
import { dirname } from 'node:path';
import { lastBackup, removeOldBackups } from './backups.mjs';
import { removeOldJobs } from './jobs.mjs';
import { removeOldKeys } from './request-key.mjs';

const MINUTES_FOR_BACKUP = 30;

/**
 * The nightly job: removes what is too old, makes the backup, and says how things are (S06-8).
 * removeOld(transaction): what the modules remove. lostRows(): their rows that point to nothing (S04-2),
 * [{ table, column, rows }]. They only get into the log, because nobody knows what they should point to.
 */
export function nightlyBackup({
  app,
  database,
  databaseFile,
  backupFolder,
  now,
  log,
  removeOld = () => {},
  lostRows = () => [],
}) {
  /** A mistake in a module must not cost the backup. */
  const attempt = (work) => {
    try {
      return work();
    } catch (error) {
      log.error('jobs', 'module_failed', { error: error.message });
      return undefined;
    }
  };
  const report = (level) => {
    for (const { table, column, rows } of attempt(lostRows) ?? [])
      log.warn('jobs', 'rows_point_to_nothing', { table, column, rows });
    log[level]('jobs', 'nightly_state', {
      last_backup: lastBackup({ folder: backupFolder, app, now }),
      failed_jobs: database.get("SELECT count(*) AS failed FROM job WHERE status = 'failed'").failed,
      free_mb_database: freeSpace(dirname(databaseFile)),
      free_mb_backup: freeSpace(backupFolder),
    });
  };
  return {
    kind: 'foundation_backup',
    hour: 2,
    waits: [1, 5, 25, 125],
    async run({ signal, lastAttempt }) {
      // Before the backup, so that it does not hold them for 30 more days.
      database.housekeeping((transaction) => {
        removeOldKeys(transaction, now());
        removeOldJobs(transaction, now());
      });
      attempt(() => database.housekeeping(removeOld));
      try {
        await withTimeLimit(signal, (stop) => database.backup('nightly', { signal: stop }));
      } catch (error) {
        if (lastAttempt) report('warn');
        throw error;
      }
      removeOldBackups({ folder: backupFolder, app, now, log });
      report('info');
    },
  };
}

/** SQLite starts the copy again when a change is taken back. So a copy to a slow folder could go on without an end. */
async function withTimeLimit(signal, work) {
  const tooLong = new AbortController();
  const error = new Error(`The backup took longer than ${MINUTES_FOR_BACKUP} minutes`);
  const limit = setTimeout(() => tooLong.abort(error), MINUTES_FOR_BACKUP * 60_000);
  try {
    return await work(AbortSignal.any([signal, tooLong.signal]));
  } finally {
    clearTimeout(limit);
  }
}

/** In whole megabytes, or null when the folder cannot be reached. */
function freeSpace(folder) {
  try {
    const { bavail, bsize } = statfsSync(folder);
    return Math.floor((bavail * bsize) / 1_000_000);
  } catch {
    return null;
  }
}
