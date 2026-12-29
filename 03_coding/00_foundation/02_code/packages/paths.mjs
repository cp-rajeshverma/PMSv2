// Names and places of files: what may be used, and where a path really leads (AD-11).
import { lstat, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { hasHidden } from './text.mjs';

const onWindows = process.platform === 'win32';
// Windows gives these to devices, also with an ending like .txt. Windows 11 creates them, but other programs fail on them.
const DEVICE = /^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[0-9¹²³]) *(\.|$)/i;
const NOT_IN_NAMES = /[<>:"/\\|?*]/; // ":" would write into a hidden part of another file
const LONGEST_NAME = 255;

/**
 * reason: a short fixed word for the module that asked. The message never holds a path, which can name a person (S06-4).
 * way: the real places on the way to the folder, the deepest first. Only to compare them, never for a text or the log.
 */
export class FolderProblem extends Error {
  #way;
  constructor(reason, message, way = []) {
    super(message);
    this.reason = reason;
    this.#way = way;
  }
  get way() {
    return this.#way;
  }
}

/** Errors of the file system hold the whole path, so only their code is passed on. */
export async function withoutPaths(work) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof FolderProblem || !error.syscall) throw error;
    throw new FolderProblem('unreachable', `The file or folder cannot be used: ${error.code}`);
  }
}

/** What is wrong with the name of one file or folder, or nothing. The same rules on Linux, so that a project can move. */
export function nameProblem(name) {
  if (name === '' || name === '.' || name === '..') return 'is empty or leads to another folder';
  if (name.length > LONGEST_NAME) return 'is too long';
  if (NOT_IN_NAMES.test(name) || [...name].some((sign) => sign < ' '))
    return 'has a sign that is not possible in a name';
  if (hasHidden(name)) return 'has a sign that nobody can see'; // two folders would look the same
  if (/[. ]$/.test(name)) return 'ends with a dot or a space';
  if (DEVICE.test(name)) return 'is reserved by Windows';
  return undefined;
}

/** Not \folder or D:folder, which depend on where the server started, and not \\?\, which switches off the rules for names. */
export function isComplete(path) {
  if (typeof path !== 'string') return false;
  if (!onWindows) return isAbsolute(path);
  return /^[a-z]:[\\/]/i.test(path) || /^[\\/]{2}(?![?.][\\/])[^\\/]+[\\/]+[^\\/]+/.test(path);
}

/** The computer and its share in a network address, or nothing for a path on a disk. */
export const shareOf = (path) => /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)/.exec(path)?.slice(1).join('/').toLowerCase();

/** The same for two paths of one folder. */
export const pathKey = (path) => (onWindows ? path.toLowerCase() : path);
export const isSame = (one, other) => pathKey(one) === pathKey(other);

/** How the first of two real places lies to the second: "same", "inside", "above", or nothing. */
export function relation(one, other) {
  if (isSame(one, other)) return 'same';
  const within = (inner, outer) => pathKey(inner).startsWith(pathKey(outer.endsWith(sep) ? outer : outer + sep));
  if (within(one, other)) return 'inside';
  return within(other, one) ? 'above' : undefined;
}

/** The names below a folder that lead to a place inside it. */
export const namesBelow = (folder, path) => relative(folder, path).split(sep).filter(Boolean);

/** Where a path leads when all links are followed. What does not exist yet is added to the nearest folder that does. */
export async function realPlace(path) {
  const missing = [];
  for (let at = path; ; at = dirname(at)) {
    try {
      const real = await realpath(at);
      if (missing.length === 0) return { path: real, exists: true };
      if (!(await stat(real)).isDirectory()) throw new FolderProblem('unreachable', 'A part of the path is a file');
      return { path: join(real, ...missing), exists: false };
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    }
    if (await isThere(at)) {
      // Somebody else can have made it in between, for example another job that writes there for the first time.
      const isMade = await realpath(at).then(
        () => true,
        () => false,
      );
      if (isMade) return realPlace(path);
      throw new FolderProblem('link', 'A part of the path is a link that leads nowhere');
    }
    if (dirname(at) === at) throw new FolderProblem('unreachable', 'The disk or computer cannot be reached');
    missing.unshift(basename(at));
  }
}

/** Where each part of a path really is, the deepest first. Parts that are not there or cannot be read are left out. */
export async function realWay(path) {
  const parts = [path];
  while (dirname(parts.at(-1)) !== parts.at(-1)) parts.push(dirname(parts.at(-1)));
  const places = await Promise.all(parts.map((part) => realpath(part).catch(() => undefined)));
  return places.filter((place) => place !== undefined);
}

async function isThere(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}
