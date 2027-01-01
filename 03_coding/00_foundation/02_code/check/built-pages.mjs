// The pages of SIA and RAM for the browser tests of one check with "--faster" (S10-3). The check builds them once, fresh at
// its start, and removes them at its end. No check uses those of another one. Otherwise each test file builds its own.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPages } from '../pages.mjs';

/** Tells the test files where the pages of this check are. Empty: each builds its own. */
const PLACE = 'SDLCPIPE_PAGES_OF_THIS_CHECK';
export const OWN_PAGES = { [PLACE]: '' };

/** Builds the pages of both applications in a new folder. env: for the program that runs the tests. remove: at the end. */
export function pagesOfThisCheck(coding) {
  const folder = mkdtempSync(join(tmpdir(), 'sdlcpipe-check-'));
  const remove = () => {
    process.off('exit', remove);
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
    } catch {} // a test that was ended can hold a file a little longer. It is in the folder for temporary files
  };
  process.on('exit', remove); // also when the check fails before its end
  for (const app of ['sia', 'ram']) buildPages({ coding, app, target: join(folder, app) });
  return { env: { [PLACE]: folder }, remove };
}

/**
 * For a test file: the folder with the pages of an application that this check has built, or undefined when the file has to
 * build its own. Pages that should be there and are not are a mistake: nobody would notice what was tested instead.
 */
export function builtPages(app, env = process.env) {
  if (!env[PLACE]) return undefined;
  const folder = join(env[PLACE], app);
  if (!existsSync(join(folder, 'application.html'))) throw new Error(`The pages of this check are gone: ${folder}`);
  return folder;
}
