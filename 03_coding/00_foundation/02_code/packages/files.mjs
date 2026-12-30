// The only place that writes, reads and removes files for the folders module (AD-11, S08-3).
// The caller gives a path whose folder it has checked. Each function checks again while it holds the file open, because
// the folder can become a link in between. On Windows nobody can move the folder of an open file. Linux allows it, so
// there a small gap stays.
import { randomBytes } from 'node:crypto';
import { link, lstat, open, realpath, rename, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { FolderProblem, isSame } from './paths.mjs';

const IN_USE = ['EPERM', 'EACCES', 'EBUSY'];
const PATIENCE = 2000; // milliseconds. A virus scanner or an open program holds a file
export const LARGEST = 100_000_000; // bytes

/** Is the open file the one at this path, without any link on the way? */
async function checkPlace(file, path) {
  const [opened, there, real] = await Promise.all([
    file.stat({ bigint: true }),
    lstat(path, { bigint: true }),
    realpath(path),
  ]);
  if (!isSame(real, path) || opened.ino !== there.ino || opened.dev !== there.dev) {
    throw new FolderProblem('link', 'The file is reached through a link, or was replaced meanwhile');
  }
  if (!opened.isFile()) throw new FolderProblem('unreachable', 'There is something else in the place of the file');
  return opened;
}

async function patiently(work, patience = PATIENCE) {
  const end = Date.now() + patience;
  for (;;) {
    try {
      return await work();
    } catch (error) {
      if (!IN_USE.includes(error.code) || Date.now() > end) throw error;
      await wait(50);
    }
  }
}

/** Opens a file for reading, does the work, and closes it. Gives nothing when there is no file. */
const withFile = (path, work, patience) =>
  patiently(async () => {
    let file;
    try {
      file = await open(path, 'r');
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
    try {
      const { size } = await checkPlace(file, path);
      return await work(file, size);
    } finally {
      await file.close();
    }
  }, patience);

/** The content, or nothing when there is no file. */
export const readWhole = (path, { most = LARGEST } = {}) =>
  withFile(path, (file, size) => {
    if (size > most) throw new FolderProblem('unreadable', `The file is larger than ${most} bytes`);
    return file.readFile();
  });

/** Removes one file when "when" agrees with its content. Gives "removed", "kept" or "missing". */
export async function removeFile(path, { when, patience } = {}) {
  const result = await withFile(
    path,
    async (file, size) => {
      if (when && (size > LARGEST || !when(await file.readFile()))) return 'kept';
      await unlink(path);
      return 'removed';
    },
    patience,
  );
  return result ?? 'missing';
}

/** While a file is written it has this name. It stays when the server ends in between, and holds the text too. */
const unfinishedOf = (path) => join(dirname(path), `${basename(path)}.unfinished`);

/** Removes what an earlier attempt to write this file left. Not while somebody writes it. */
export const removeUnfinished = (path) => withFile(unfinishedOf(path), () => unlink(unfinishedOf(path)));

const writing = new Map(); // path: the last work on it

/** For two that write the same file: they would use the same temporary one. */
export async function oneAtATime(path, work) {
  const mine = Promise.allSettled([writing.get(path)]).then(work);
  writing.set(path, mine);
  try {
    return await mine;
  } finally {
    if (writing.get(path) === mine) writing.delete(path);
  }
}

/** Creates a new file, and removes what an earlier attempt left under this name. */
async function openNew(path) {
  try {
    return await open(path, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  await withFile(path, () => unlink(path));
  return open(path, 'wx');
}

/**
 * Writes a file under a temporary name and then gives it its own, so it is complete or not there (S08-3).
 * replace: false means that an existing file stays, and the work fails with EEXIST. Renaming would replace it silently.
 * before: asked when everything is written, and again after each time that the file was in use: a person can have saved
 * it meanwhile. After a no nothing changes, and this gives false.
 */
export const writeWhole = (path, content, { replace = false, before = () => true, patience } = {}) =>
  oneAtATime(path, async () => {
    const unfinished = unfinishedOf(path);
    const file = await openNew(unfinished);
    let isRenamed = false;
    try {
      await checkPlace(file, unfinished);
      await file.writeFile(content);
      await file.sync(); // it is on the disk before anyone says that it was written
      return await patiently(async () => {
        await checkPlace(file, unfinished); // writing took time
        if (!(await before())) return false; // last, so that nearly no time is left for a change by a person
        await (replace ? rename : link)(unfinished, path);
        isRenamed = replace;
        return true;
      }, patience);
    } finally {
      if (!isRenamed) await removeOurs(file, unfinished);
      await file.close();
    }
  });

/** Only the file that is open, because another one can have this name by now. What cannot be removed stays for the next attempt. */
async function removeOurs(file, path) {
  try {
    const [opened, there] = await Promise.all([file.stat({ bigint: true }), lstat(path, { bigint: true })]);
    if (opened.ino === there.ino && opened.dev === there.dev) await unlink(path);
  } catch {}
}

/** Only a real attempt says whether writing is possible: Windows does not answer a question about it. */
export async function tryWriting(folder) {
  const path = join(folder, `sdlcpipe-${randomBytes(6).toString('hex')}.unfinished`);
  const file = await open(path, 'wx');
  try {
    await checkPlace(file, path);
  } finally {
    await removeOurs(file, path);
    await file.close();
  }
}
