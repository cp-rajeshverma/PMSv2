// The two folders of a project: where they really are, which project uses them, the default, the list and the check.
// Only the folders module touches files (AD-11). Nothing here is saved.
import { dirname, join, normalize } from 'node:path';
import {
  FolderProblem,
  isComplete,
  isSame,
  nameProblem,
  relation,
} from '../../../../00_foundation/02_code/packages/folders.mjs';
import { withLimit } from '../../../../00_foundation/02_code/packages/limit.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { FOLDERS, KINDS, lineOf, problemText } from './folder-texts.mjs';

const TIME = 5000; // milliseconds. A page waits 15 seconds
const LONGEST_PATH = 400; // as in the contract
const LONGEST_NAME = 60;
const MOST = 500; // folders in one list
const OUTPUT = 'sia';

const foldersOf = (row) => KINDS.map((kind) => row[FOLDERS[kind].field]).filter(Boolean);
/** Whether a folder is one of these projects, or inside or above it. rows: of foldersInUse in the store. */
export const isUsed = (path, rows) => rows.some((row) => foldersOf(row).some((folder) => relation(path, folder)));

/** Whether it is one of them or inside. The way to a folder is always above others. */
const isWithin = (path, rows) =>
  rows.some((row) => foldersOf(row).some((folder) => ['same', 'inside'].includes(relation(path, folder))));

/** A text as the name of a folder: "Shop Orders" is shop-orders (RULE-PRJ-09). ending: comes after it, also when it is cut. */
function folderName(text, ending = '') {
  const name = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, LONGEST_NAME - ending.length)
    .replace(/-$/, '');
  if (!name) return '';
  return `${nameProblem(name) ? `${name}-project` : name}${ending}`; // Windows reserves some, for example con
}

/** folders: the folders module. Commands have none, and need none. */
export function projectFolders(folders) {
  // One question for all: a workspace that does not answer blocks the few places for work with files (S08-6).
  const workspace = withLimit(() => folders.check(), TIME);
  const problemOf = (error) => {
    if (error.isLate) return { reason: 'unreachable' };
    if (!(error instanceof FolderProblem)) throw error; // a mistake of the server
    return { reason: error.reason, ...(error.reason === 'name' ? { detail: error.message } : {}) };
  };
  /** Gives { value }, or { problem: { reason, detail }, way }. */
  const ask = async (work) => {
    try {
      await workspace();
    } catch (error) {
      problemOf(error);
      return { problem: { reason: 'workspace' } };
    }
    try {
      return { value: await withLimit(work, TIME)() };
    } catch (error) {
      return { problem: problemOf(error), way: error.way };
    }
  };

  /** Where a path leads: { path, exists } or { problem }. inUse: the folders of other projects. */
  const locate = async (text, inUse) => {
    const used = { problem: { reason: 'used' } };
    // First, and also for a file on the way: nobody learns what is inside the folder of another project.
    if (isComplete(text) && isUsed(normalize(text), inUse)) return used;
    const { value, problem, way = value?.way ?? [] } = await ask(() => folders.locate(text));
    if (way.some((place) => isWithin(place, inUse)) || (value && isUsed(value.path, inUse))) return used;
    if (problem?.reason === 'outside') {
      const { value: root } = await ask(() => folders.root());
      return { problem: { ...problem, detail: root } };
    }
    if (problem) return { problem };
    return value.path.length > LONGEST_PATH ? { problem: { reason: 'long' } } : value;
  };

  /**
   * Both folders. texts: { repository, output }. saved: { repository, output }, the real paths that the project has, which
   * need no question. inUse(): asked only for other folders. Gives for each { text, path } or { text, problem }. An empty text has the path "".
   */
  const find = async (texts, { inUse, saved = {} }) => {
    const isKnown = (kind) => texts[kind] === '' || texts[kind] === saved[kind];
    const rows = KINDS.every(isKnown) ? [] : await inUse();
    const [repository, output] = await Promise.all(
      KINDS.map(async (kind) => {
        const text = texts[kind];
        return isKnown(kind) ? { text, path: text } : { text, ...(await locate(text, rows)) };
      }),
    );
    const lies = repository.path && output.path && relation(output.path, repository.path);
    if (lies !== 'same' && lies !== 'above') return { repository, output };
    return { repository, output: { text: output.text, problem: { reason: 'own' } } }; // RULE-PRJ-13
  };

  const lookAt = {
    async repository({ path, exists }) {
      if (!exists) return { state: 'missing' };
      const { value: isIncomplete, problem } = await ask(() => folders.isIncomplete(path));
      return problem ? { problem } : { state: isIncomplete ? 'empty' : 'found' };
    },
    async output({ path, exists }) {
      if (!exists) return { state: 'missing' };
      const { problem } = await ask(() => folders.kept(path));
      if (problem) return { problem };
      const tried = await ask(() => folders.tryOutput(path));
      return tried.problem ? { problem: unwritable(tried.problem) } : { state: 'found' };
    },
  };
  const unwritable = (problem) => (problem.reason === 'unreachable' ? { reason: 'unwritable' } : problem);

  return {
    find,

    /** Its path for people, or '' while SIA cannot reach it. */
    async workspace() {
      const { value = '' } = await ask(() => folders.root());
      return value.length > LONGEST_PATH ? '' : value;
    },

    /**
     * The folders that a project cannot have: those of all others, and each customer folder that holds only projects of
     * companies for which this person may not work. Otherwise a project in it would open the names in there.
     * rows: of foldersInUse. except: the id of the project itself. isForeign(id of an organization).
     */
    async closedFor(rows, { except, isForeign }) {
      const others = rows.filter(({ id }) => id !== except);
      if (!others.some(({ org_id }) => isForeign(org_id))) return others;
      const { value: root } = await ask(() => folders.root());
      if (!root) return others;
      const customerFolders = new Map(); // path: whether all projects in it are foreign
      for (const row of rows) {
        for (const folder of foldersOf(row)) {
          if (relation(folder, root) !== 'inside') continue; // the setting names another workspace now
          let top = folder;
          while (!isSame(dirname(top), root)) top = dirname(top);
          customerFolders.set(top, (customerFolders.get(top) ?? true) && isForeign(row.org_id));
        }
      }
      const closed = [...customerFolders].filter(([, areForeign]) => areForeign);
      return [...others, ...closed.map(([path]) => ({ repository_folder: path, output_folder: '' }))];
    },

    /** One line for each folder. Creates nothing. */
    async check(texts, inUse) {
      const found = await find(texts, { inUse });
      const lines = await Promise.all(
        KINDS.map(async (kind) => {
          const { text, problem } = found[kind];
          if (text === '') return lineOf(kind, { problem: { reason: 'incomplete' } });
          return lineOf(kind, problem ? { problem } : await lookAt[kind](found[kind]));
        }),
      );
      return { passed: lines.every(({ result }) => result === 'passed'), lines };
    },

    /**
     * Creates what is missing and tries both. paths: the real paths that the project keeps. Gives the reason of a problem
     * for each, or null.
     */
    async prepare(paths) {
      const created = await ask(() => folders.create(paths));
      const [repository, output] = await Promise.all(
        KINDS.map(async (kind) => {
          const { value, problem } = await ask(() => folders.kept(paths[kind]));
          // It was inside the workspace when it was saved, so somebody has put a link there.
          if (problem) return problem.reason === 'outside' ? 'link' : problem.reason;
          if (!value.exists) return created.problem?.reason === 'workspace' ? 'workspace' : 'not_created';
          return (await lookAt[kind](value)).problem?.reason ?? null;
        }),
      );
      // Both are there, but not everything in them.
      if (created.problem && !repository && !output) return { repository: 'not_created', output };
      return { repository, output };
    },

    /**
     * The default folders (RULE-PRJ-09). chosen: the repository of the person, then only the output folder is wanted.
     * Gives { repository_folder, output_folder, folders_problem }.
     */
    async suggest({ title, customer, code, chosen }, inUse) {
      const none = { repository_folder: '', output_folder: '', folders_problem: null };
      const both = (repository) => {
        const output = join(repository, OUTPUT);
        return output.length > LONGEST_PATH ? none : { ...none, repository_folder: repository, output_folder: output };
      };
      if (chosen) return isComplete(chosen) ? both(chosen) : none;
      const place = folderName(customer);
      const name = folderName(title) || folderName(code ?? '');
      if (!place || !name) return none;
      const { value: root, problem } = await ask(() => folders.root());
      if (problem) return { ...none, folders_problem: `There is no default now: ${lowerText(problem)}` };
      const ending = code ? `-${code.toLowerCase()}` : '';
      const rows = await inUse();
      for (const one of new Set([name, folderName(title, ending) || name])) {
        const found = await locate(join(root, place, one), rows);
        if (!found.problem) return both(found.path);
        if (found.problem.reason !== 'used') break;
      }
      return none;
    },

    /** For choosing (PRJ-15). hidden, open: folders of projects that this person may not open, and of those they may. */
    async list(near, { hidden, open }) {
      const isHidden = (path) => isWithin(path, hidden) || (isUsed(path, hidden) && !isUsed(path, open));
      const { value, problem } = await ask(async () => {
        const root = await folders.root();
        // The highest one that is hidden decides: what is inside it is not shown either.
        const outOfHidden = (path) => {
          let start = path;
          for (let at = path; relation(at, root) === 'inside'; at = dirname(at)) if (isHidden(at)) start = dirname(at);
          return start;
        };
        // Before anything in it is looked at, and again for the real path.
        const found = await folders.list(near && isComplete(near) ? outOfHidden(normalize(near)) : near);
        const start = outOfHidden(found.path);
        return isSame(start, found.path) ? found : folders.list(start);
      });
      if (problem) throw new Refusal(503, 'not_available', 'The folders could not be listed. Try again later.');
      const shown = value.folders.filter(({ path }) => path.length <= LONGEST_PATH && !isHidden(path));
      return {
        path: value.path,
        up: value.up,
        usable: value.up !== null, // not the workspace itself
        folders: shown.slice(0, MOST),
        more: shown.length > MOST,
      };
    },
  };
}

const lowerText = (problem) => {
  const text = problemText(problem);
  return `${text[0].toLowerCase()}${text.slice(1)}`;
};
