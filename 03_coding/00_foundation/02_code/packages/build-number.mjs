import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The number of the installed build, or "development" when started from the source. */
export function buildNumber() {
  const file = resolve(import.meta.dirname, '../../../build.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).number : 'development';
}
