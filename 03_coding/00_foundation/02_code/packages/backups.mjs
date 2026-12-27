// The files in the folder for backups: their names, and which of them may be removed.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { daysBefore } from './database.mjs';

const DAYS_KEPT = 30;
// Only what this application has written. SIA and RAM can share the folder, and a person can keep a backup by renaming it.
const NAME = /^(sia|ram)-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)-(?:nightly|before-update)\.db(\.unfinished.*)?$/;

/** The backups of one application, the oldest first. The time comes from the name: copying a file can change its date. */
function backupsOf(folder, app) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .sort()
    .flatMap((name) => {
      const [, owner, year, month, day, hour, minute, second, unfinished] = NAME.exec(name) ?? [];
      if (owner !== app) return [];
      const made = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
      return [{ name, made, unfinished: unfinished !== undefined }];
    });
}

/** One with a time in the future is from a time when the clock was wrong. */
export const lastBackup = ({ folder, app, now }) =>
  backupsOf(folder, app).findLast(({ made, unfinished }) => !unfinished && made <= now())?.name ?? null;

/** Called only after a new backup was made, so there is always one, and an unfinished one is from an earlier time. */
export function removeOldBackups({ folder, app, now, log }) {
  const oldest = daysBefore(now(), DAYS_KEPT);
  for (const { name } of backupsOf(folder, app).filter(({ made, unfinished }) => unfinished || made < oldest)) {
    try {
      rmSync(join(folder, name));
      log.info('database', 'backup_removed', { file: name });
    } catch (error) {
      log.warn('database', 'backup_not_removed', { file: name, error: error.message });
    }
  }
}
