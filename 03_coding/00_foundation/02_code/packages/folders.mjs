// The one door to project folders (AD-11). Only SIA has it. The rules about projects belong to 01_project:
// this module says where a folder is and what is in it. It writes files only in an output folder, and makes the folders of a project.
import { createHash } from 'node:crypto';
import { mkdir, readdir, rmdir } from 'node:fs/promises';
import { dirname, join, parse } from 'node:path';
import { readWhole, removeFile, removeUnfinished, tryWriting, writeWhole } from './files.mjs';
import { withLimit } from './limit.mjs';
import {
  FolderProblem,
  isComplete,
  isSame,
  nameProblem,
  namesBelow,
  realPlace,
  realWay,
  relation,
  shareOf,
  withoutPaths,
} from './paths.mjs';

// For the module that compares the folders of its projects. The inside of this module stays closed (AD-11).
export { FolderProblem, isComplete, isSame, nameProblem, pathKey, relation } from './paths.mjs';

const TIME_FOR_PLACE = 1000; // milliseconds
const PAUSE_AFTER_PROBLEM = 60_000;
const STANDARD = ['01_mockup', '02_design', '03_coding', 'docs'];

/**
 * The hash of a text as "read" and "write" give it. Git can change the line endings of a file in the repository. That is
 * no change by a person.
 */
export const hashOf = (text) => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex');

/**
 * Where a folder of the platform is. It can be on a computer that is switched off, and project folders have to work then
 * too (S08-6). So it is compared as it was last seen, or as it is written in the settings. After a problem it is left alone
 * for a minute: each question that is not answered blocks one of the few places for work with files.
 */
function placeOf(path) {
  const ask = withLimit(() => realPlace(path), TIME_FOR_PLACE);
  let last = path;
  let askAgainAt = 0;
  return async () => {
    if (Date.now() < askAgainAt) return last;
    try {
      ({ path: last } = await ask());
    } catch {
      askAgainAt = Date.now() + PAUSE_AFTER_PROBLEM; // /health and the log say that it cannot be reached
    }
    return last;
  };
}

/** RULE-PRJ-10: the names of the settings whose folder is the workspace, inside it or above it. */
export async function overlaps(workspace, others) {
  const [real, ...places] = await Promise.all([workspace, ...Object.values(others)].map((path) => placeOf(path)()));
  return Object.keys(others).filter((_, index) => relation(places[index], real));
}

/**
 * workspace: the folder with all project folders. platform: the folders in which the platform itself runs.
 * Every function throws a FolderProblem with a reason: incomplete, name, outside, platform, link, unreachable, or
 * unreadable for a file that is too large.
 */
export function createFolders({ workspace, platform }) {
  const platformPlaces = platform.map(placeOf);
  const workspaceNow = async () => {
    const { path, exists } = await realPlace(workspace);
    if (!exists) throw new FolderProblem('unreachable', 'The workspace does not exist or cannot be reached');
    return path;
  };

  /** Where a path of a person really leads. The workspace itself is only for the list. */
  const placeInWorkspace = async (path, root) => {
    if (!isComplete(path)) throw new FolderProblem('incomplete', 'The path is not complete');
    const problem = path
      .replace(/^[a-z]:/i, '')
      .split(/[\\/]+/)
      .filter(Boolean)
      .map(nameProblem)
      .find(Boolean);
    if (problem) throw new FolderProblem('name', `A name in the path ${problem}`);
    // Before it is touched: looking there would already contact the computer that a person has named.
    const share = shareOf(path);
    if (share && ![shareOf(workspace), shareOf(root)].includes(share)) {
      throw new FolderProblem('outside', 'The folder is on another computer');
    }
    // Neither another disk, which can be one of another computer.
    if (![workspace, root].some((one) => isSame(parse(path).root[0], one[0]))) {
      throw new FolderProblem('outside', 'The folder is on another disk');
    }
    const way = await realWay(path);
    const isInside = (one) => ['same', 'inside'].includes(relation(one, root));
    const outside = () => new FolderProblem('outside', 'The folder is outside the workspace', way);
    let place;
    try {
      place = await withoutPaths(() => realPlace(path));
    } catch (error) {
      // Outside the workspace nobody learns what is there.
      if (!isInside(way[0] ?? '')) throw outside();
      throw new FolderProblem(error.reason, error.message, way);
    }
    if (!isInside(place.path)) throw outside();
    const wrong = namesBelow(root, place.path).map(nameProblem).find(Boolean); // a link can lead to one
    if (wrong) throw new FolderProblem('name', `A name in the path ${wrong}`, way);
    return { ...place, way };
  };

  /** Where a path of a person leads, whether SIA can read it or not. Reads nothing in it. */
  const locate = async (path) => {
    const root = await workspaceNow();
    const place = await placeInWorkspace(path, root);
    if (isSame(place.path, root)) throw new FolderProblem('outside', 'This is the workspace itself');
    const places = await Promise.all(platformPlaces.map((placeNow) => placeNow()));
    if (places.some((folder) => relation(place.path, folder))) {
      throw new FolderProblem('platform', 'The platform itself runs in this folder');
    }
    return place;
  };

  const inspect = async (path) => {
    const { path: real, exists } = await locate(path);
    const place = { path: real, exists };
    if (place.exists) await readdir(place.path); // it can be a file, or closed for this server
    return place;
  };

  /** A project keeps the real path. When it leads somewhere else later, somebody has put a link there. */
  const kept = async (path) => {
    const place = await inspect(path);
    if (!isSame(place.path, path)) throw new FolderProblem('link', 'The folder has become a link');
    return place;
  };
  const outputNow = async (output) => (await kept(output)).path;

  /** Makes the missing folders one by one, and looks after each where it is. */
  const makeFolders = async (from, names) => {
    let folder = from;
    for (const name of names) {
      folder = join(folder, name);
      await mkdir(folder).catch((error) => {
        if (error.code !== 'EEXIST') throw error;
      });
      if (!isSame((await realPlace(folder)).path, folder)) {
        throw new FolderProblem('link', 'A folder below the output folder is a link');
      }
    }
  };

  /** Where a file of an output folder is. The name has "/" between its parts, on every system. */
  const fileIn = async (output, file) => {
    const names = file.split('/');
    const problem = names.map(nameProblem).find(Boolean);
    if (problem) throw new FolderProblem('name', `The name of the file ${problem}`);
    const folder = await outputNow(output);
    const wanted = join(folder, ...names.slice(0, -1));
    if (!isSame((await realPlace(wanted)).path, wanted)) {
      throw new FolderProblem('link', 'A folder below the output folder is a link');
    }
    return { folder, names };
  };

  /** Only empty standard folders: then an earlier attempt ended halfway. */
  const isUnfinished = async (repository) => {
    const content = await readdir(repository, { withFileTypes: true });
    if (content.some((entry) => !entry.isDirectory() || !STANDARD.includes(entry.name))) return false;
    const inside = await Promise.all(content.map(({ name }) => readdir(join(repository, name))));
    return inside.every((names) => names.length === 0);
  };

  const work = {
    /** Can the workspace be used? */
    async check() {
      await readdir(await workspaceNow());
    },

    /** The real path of the workspace. */
    root: workspaceNow,

    /** The real path of a folder that a person names, which the project keeps, whether it exists, and the real places on the way. */
    locate,

    /** The same, and fails when SIA cannot read the folder. Creates nothing. */
    inspect,

    /** For a real path that a project keeps: fails too when it leads somewhere else by now. */
    kept,

    /** Whether "create" would add standard folders to this repository (RULE-PRJ-22). */
    async isIncomplete(repository) {
      const { path, exists } = await kept(repository);
      if (!exists) return true;
      const names = await readdir(path);
      return STANDARD.some((name) => !names.includes(name)) && (await isUnfinished(path));
    },

    /**
     * The folders inside one folder, for choosing (PRJ-15). Starts at the nearest folder that exists, or at the
     * workspace. Links are left out, and so are hidden folders and names that cannot be used.
     */
    async list(near) {
      const root = await workspaceNow();
      let path = root;
      try {
        if (near !== undefined) ({ path } = await placeInWorkspace(near, root));
      } catch (error) {
        if (!(error instanceof FolderProblem)) throw error;
        const [nearest] = error.way; // a file on the way, or a link that leads nowhere
        if (nearest && relation(nearest, root) === 'inside') path = nearest;
      }
      for (;;) {
        try {
          const entries = await readdir(path, { withFileTypes: true });
          const folders = entries
            .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !nameProblem(entry.name))
            .map(({ name }) => ({ name, path: join(path, name) }))
            .sort((a, b) => a.name.localeCompare(b.name, 'en'));
          return { path, up: isSame(path, root) ? null : dirname(path), folders };
        } catch (error) {
          if (!['ENOENT', 'ENOTDIR'].includes(error.code) || isSame(path, root)) throw error;
          path = dirname(path);
        }
      }
    },

    /** Creates the missing folders of a project (RULE-PRJ-13, RULE-PRJ-22). Both are the real paths that it keeps. */
    async create({ repository, output }) {
      const root = await workspaceNow();
      const places = [await kept(repository), await kept(output)]; // both, before anything is created
      const [{ path: repositoryPath, exists }, { path: outputPath }] = places;
      await makeFolders(root, namesBelow(root, repositoryPath));
      if (!exists || (await isUnfinished(repositoryPath))) {
        for (const name of STANDARD) await makeFolders(repositoryPath, [name]);
      }
      await makeFolders(root, namesBelow(root, outputPath));
    },

    /** Writes an empty file into an existing output folder and removes it at once. */
    async tryOutput(output) {
      await tryWriting(await outputNow(output));
    },

    /** Gives { text, hash }, or nothing when there is no file. */
    async read(output, file) {
      const { folder, names } = await fileIn(output, file);
      const content = await readWhole(join(folder, ...names));
      if (content === undefined) return undefined;
      const text = content.toString('utf8');
      return { text, hash: hashOf(text) };
    },

    /**
     * Writes a document (AD-5). known: the hashes of what SIA wrote there. A file with another content was changed by a
     * person and stays: { result: 'changed_by_hand' }. Otherwise { result: 'written', hash }.
     */
    async write(output, file, text, { known = [] } = {}) {
      const { folder, names } = await fileIn(output, file);
      const path = join(folder, ...names);
      const hash = hashOf(text);
      const mayReplace = async () => {
        const content = await readWhole(path);
        return content === undefined || [...known, hash].includes(hashOf(content.toString('utf8')));
      };
      // The folder above has to be there. A project that was moved away is not built up again at the old place.
      const parent = dirname(folder);
      await makeFolders(parent, [...namesBelow(parent, folder), ...names.slice(0, -1)]);
      const written = (await mayReplace()) && (await writeWhole(path, text, { replace: true, before: mayReplace }));
      return written ? { result: 'written', hash } : { result: 'changed_by_hand' };
    },

    /**
     * Removes one document that SIA wrote, with what an attempt to write it left, and its folder when that is empty then.
     * Never a folder with content. Not while the same document is written. Gives "removed", "missing" or "changed_by_hand".
     */
    async remove(output, file, { known }) {
      const { folder, names } = await fileIn(output, file);
      const path = join(folder, ...names);
      const result = await removeFile(path, { when: (content) => known.includes(hashOf(content.toString('utf8'))) });
      await removeUnfinished(path);
      if (result === 'kept') return 'changed_by_hand';
      if (names.length > 1) {
        await rmdir(dirname(path)).catch((error) => {
          if (!['ENOTEMPTY', 'EEXIST', 'ENOENT', 'EPERM', 'EBUSY'].includes(error.code)) throw error;
        });
      }
      return result;
    },
  };
  return Object.fromEntries(
    Object.entries(work).map(([name, action]) => [name, (...given) => withoutPaths(() => action(...given))]),
  );
}
