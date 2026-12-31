// The exchange folder: SIA and RAM give each other complete, numbered files (AD-6, ADR-003).
import { mkdir, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { LARGEST, oneAtATime, readWhole, removeFile, tryWriting, writeWhole } from './files.mjs';
import { FolderProblem, isSame, realPlace, withoutPaths } from './paths.mjs';

const FILES_KEPT = 20;
const LARGEST_NUMBER = 99_999_999; // 8 digits
// run-SIARAM-00000007.json, or project-list-00000012.json for a file about all projects
const NAME = /^([a-z]+(?:-[a-z]+)*)(?:-([A-Z]{3,6}))?-(\d{8})\.json(\.unfinished)?$/;

const nameOf = ({ kind, project, number }) =>
  `${[kind, ...(project ? [project] : []), String(number).padStart(8, '0')].join('-')}.json`;

const unreadable = (message) => new FolderProblem('unreadable', message);

const checks = new WeakMap(); // schema: the function that checks it
function misfit(schema, content) {
  if (!checks.has(schema)) checks.set(schema, new Ajv({ strict: false }).compile(schema));
  const check = checks.get(schema);
  if (check(content)) return undefined;
  const [{ instancePath, message }] = check.errors;
  return `${instancePath || '/'} ${message}`; // the place and the rule, never the value
}

/** What every exchanged file starts with, and then its schema. schemas: one for each format that can be read (S03-9). */
function checkContent(content, schemas) {
  const { format, kind, sequence, time, project } = content ?? {};
  if (!Object.hasOwn(schemas, String(format)))
    throw Object.assign(unreadable(`It has the format ${Number(format)}, which is not known`), { format });
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > LARGEST_NUMBER) throw unreadable('It has no number');
  const [, namedKind, namedProject = null] = NAME.exec(nameOf({ kind, project, number: sequence })) ?? [];
  if (namedKind !== kind || namedProject !== project) throw unreadable('Its kind or project is wrong');
  const at = new Date(time);
  if (Number.isNaN(at.getTime()) || `${at.toISOString().slice(0, 19)}Z` !== time) throw unreadable('Its time is wrong');
  const problem = misfit(schemas[format], content);
  if (problem) throw unreadable(`It does not fit its contract: ${problem}`);
}

/** The error of JSON.parse holds a part of the text, so it is not passed on (S06-4). */
function parse(bytes) {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw unreadable('It is not complete JSON');
  }
}

/**
 * folder: with the two halves from-sia and from-ram. The application writes only in its own one.
 * Every function throws a FolderProblem with a reason: unreachable, link, unreadable, missing or number_taken.
 * For a format that is not known the problem also has { format }, as it stands in the file.
 */
export function createExchange({ folder, app, log }) {
  const own = `from-${app}`;
  const other = app === 'sia' ? 'from-ram' : 'from-sia';
  const reported = new Map(); // file: its mark and problem, so that it is reported once and not every ten seconds

  /** The real path of a half, or nothing when it does not exist yet. The exchange folder may be a link, its halves not. */
  const halfNow = async (half) => {
    const root = await realPlace(folder);
    if (!root.exists) throw new FolderProblem('unreachable', 'The exchange folder does not exist or cannot be reached');
    const path = join(root.path, half);
    const place = await realPlace(path);
    if (!isSame(place.path, path)) throw new FolderProblem('link', `The folder ${half} is a link`);
    return place.exists ? path : undefined;
  };
  const ownHalf = async () => {
    const path = await halfNow(own);
    if (path) return path;
    await mkdir(join((await realPlace(folder)).path, own)).catch((error) => {
      if (error.code !== 'EEXIST') throw error; // two can write at the same time
    });
    return halfNow(own);
  };

  const filesIn = async (path, wantedKind) => {
    const names = path ? await readdir(path) : [];
    return names.flatMap((name) => {
      const [, kind, project = null, digits, unfinished] = NAME.exec(name) ?? [];
      return kind === wantedKind
        ? [{ name, kind, project, number: Number(digits), unfinished: Boolean(unfinished) }]
        : [];
    });
  };
  /** The files of one project, the highest number first. */
  const seriesIn = async (path, kind, project) =>
    (await filesIn(path, kind)).filter((file) => file.project === project).sort((a, b) => b.number - a.number);

  /** Older files are removed by the side that wrote them. The new one is there already, so a problem is only a warning. */
  const removeOld = async (path, series) => {
    const old = series.filter(({ unfinished }) => !unfinished).slice(FILES_KEPT);
    for (const { name } of [...old, ...series.filter(({ unfinished }) => unfinished)]) {
      // Without waiting: the next publish tries again.
      await removeFile(join(path, name), { patience: 0 }).catch((error) =>
        log.warn('exchange', 'exchange_file_not_removed', { file: name, error: error.code ?? error.message }),
      );
    }
  };

  /** Two that change the files of one project come one after the other. */
  const inSeries = (kind, project, change) => oneAtATime(join(folder, own, `${kind} ${project}`), change);

  const work = {
    /** At start: makes the own half and tries to write there. The exchange folder itself is never created. */
    async open() {
      await tryWriting(await ownHalf());
    },

    /** Can both halves be read? One that does not exist yet is no problem: nothing was written there. */
    async check() {
      for (const half of [own, other]) {
        const path = await halfNow(half);
        if (path) await readdir(path);
      }
    },

    /** The highest number that this application has written for a project, or 0. project: null when it is about all. */
    async highest(kind, project) {
      const [last] = (await seriesIn(await halfNow(own), kind, project)).filter(({ unfinished }) => !unfinished);
      return last?.number ?? 0;
    },

    /** The same for every project at once, as a Map from its code: the folder is read only one time. */
    async highestOfEach(kind) {
      const highest = new Map();
      for (const { project, number, unfinished } of await filesIn(await halfNow(own), kind))
        if (!unfinished && number > (highest.get(project) ?? 0)) highest.set(project, number);
      return highest;
    },

    /**
     * Writes one complete file. Its number is content.sequence, and has to be higher than all before.
     * The same content under the same number is done already: a job can be repeated after a crash or a restore.
     */
    async write(content, schemas) {
      checkContent(content, schemas);
      const { kind, project, sequence: number } = content;
      const name = nameOf({ kind, project, number });
      const text = JSON.stringify(content);
      if (Buffer.byteLength(text) > LARGEST) throw unreadable(`${name} is larger than ${LARGEST} bytes`);
      // One after the other: the second one would take the unfinished file of the first for a remainder.
      await inSeries(kind, project, async () => {
        const path = await ownHalf();
        const taken = () => new FolderProblem('number_taken', `The number of ${name} was used before`);
        const isThere = async () => {
          const earlier = await readWhole(join(path, name));
          if (earlier !== undefined && earlier.toString('utf8') !== text) throw taken();
          return earlier !== undefined;
        };
        if (!(await isThere())) {
          const [last] = (await seriesIn(path, kind, project)).filter(({ unfinished }) => !unfinished);
          if (last && last.number > number) throw taken();
          await writeWhole(join(path, name), text).catch(async (error) => {
            if (error.code !== 'EEXIST' || !(await isThere())) throw error;
          });
          log.info('exchange', 'exchange_written', { file: name });
        }
        await removeOld(path, await seriesIn(path, kind, project));
      });
    },

    /**
     * Removes earlier files of a project that nobody needs any more, before 20 newer ones are there. isUnwanted(content):
     * whether this one goes. The newest one always stays, because the other application reads it. What an attempt to write
     * left goes too. One file that cannot be removed does not stop the others.
     */
    async removeEarlier(kind, project, isUnwanted) {
      await inSeries(kind, project, async () => {
        const path = await halfNow(own);
        const series = path ? await seriesIn(path, kind, project) : [];
        const earlier = series.filter(({ unfinished }) => !unfinished).slice(1);
        const isUnwantedFile = (name) => (bytes) => {
          try {
            return isUnwanted(parse(bytes));
          } catch (error) {
            log.warn('exchange', 'exchange_file_not_removed', { file: name, error: error.message }); // nobody knows whose it is
            return false;
          }
        };
        let problem;
        const remove = (name, given) =>
          removeFile(join(path, name), given).catch((error) => {
            problem ??= error;
          });
        for (const { name } of series.filter(({ unfinished }) => unfinished)) await remove(name);
        for (const { name } of earlier) await remove(name, { when: isUnwantedFile(name) });
        if (problem) throw problem;
      });
    },

    /**
     * The newest file of each project from the other application: [{ kind, project, number, mark }].
     * The mark changes when the file is another one, also when the numbers started again after a loss of the folder.
     */
    async newest(kind) {
      const path = await halfNow(other);
      const last = new Map();
      for (const file of await filesIn(path, kind)) {
        if (!file.unfinished && file.number > (last.get(file.project)?.number ?? 0)) last.set(file.project, file);
      }
      return Promise.all(
        [...last.values()].map(async ({ name, project, number }) => {
          const { size, mtimeMs } = await stat(join(path, name));
          return { kind, project, number, mark: `${number}-${size}-${mtimeMs}` };
        }),
      );
    },

    /**
     * Reads and checks a file that "newest" gave. The reader keeps the data it has when this fails. The reason is in the
     * log once, except "missing": the other application has removed the file, and the next look finds a newer one.
     */
    async read({ kind, project, number, mark }, schemas) {
      const name = nameOf({ kind, project, number });
      try {
        const content = await withoutPaths(async () => {
          const path = await halfNow(other);
          const bytes = path && (await readWhole(join(path, name)));
          if (!bytes) throw new FolderProblem('missing', `${name} is not there any more`);
          return parse(bytes);
        });
        checkContent(content, schemas);
        if (nameOf({ ...content, number: content.sequence }) !== name) throw unreadable('It does not fit its name');
        reported.delete(name);
        return content;
      } catch (error) {
        const problem = `${mark} ${error.message}`;
        if (error.reason !== 'missing' && reported.get(name) !== problem) {
          reported.set(name, problem);
          log.error('exchange', 'exchange_unreadable', { file: name, error: error.message });
        }
        throw error;
      }
    },
  };
  return Object.fromEntries(
    Object.entries(work).map(([name, action]) => [name, (...given) => withoutPaths(() => action(...given))]),
  );
}
