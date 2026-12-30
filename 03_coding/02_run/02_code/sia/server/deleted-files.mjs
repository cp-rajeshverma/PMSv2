// What a deleted run leaves in the output folder and in the exchange folder (AD-5, RULE-RUN-19). SIA removes only what it
// wrote itself: a file that a person changed stays.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { runCode } from './codes.mjs';
import * as store from './file-store.mjs';
import { KIND } from './published.mjs';
import { deletedRuns, findRunById } from './store.mjs';

const REMOVE = 'run_file_removal';
const CHECK = 'run_file_removal_check';
const HOUR = 4;
const TIME = 4000; // milliseconds. A person waits for it, after the look into the exchange folder
const CHANGED = 'changed_by_hand';
const FAILED = 'failed';

/** What SIA wrote there: the last text, and one that it was writing when the server ended. */
const knownOf = ({ hash, next_hash: next }) => [hash, next].filter((one) => one !== null);
const byFolder = (files) => Map.groupBy(files, ({ output_folder: folder }) => folder);

/**
 * inTurn: of document-files.mjs. folders, exchange, jobs, log: of the server. A command has none of them and deletes
 * nothing.
 */
export function deletedFiles({ database, now, projects, folders, exchange, jobs, log, inTurn }) {
  const setProblem = (id, problem) =>
    database.housekeeping((transaction) => store.setProblem(transaction, { id, problem, at: timeText(now()) }));

  /**
   * Before a deletion, for the answer: which files a person changed, as { changed, clean }, the ids of their rows. What
   * cannot be looked at in time is in neither. The job looks at each one again.
   */
  const compare = async (run) => {
    const found = { changed: [], clean: [] };
    let isOver = false;
    const look = async () => {
      for (const [output, files] of byFolder(store.filesOfRun(database, run))) {
        // A folder with a problem does not hide what is in the others.
        const place = await folders.kept(output).catch(() => undefined);
        if (isOver || !place?.exists) continue;
        for (const { id } of files) {
          if (isOver) return;
          // In turn, and with the row of that moment: otherwise a text that SIA is writing now looks like a change by hand.
          await inTurn(async () => {
            const row = store.findFile(database, id);
            const file = row && (await folders.read(output, row.path));
            const isChanged = file !== undefined && !knownOf(row).includes(file.hash);
            found[isChanged ? 'changed' : 'clean'].push(id);
          }).catch(() => {}); // this one stays unknown
        }
      }
    };
    let limit;
    const tooLong = new Promise((over) => {
      limit = setTimeout(over, TIME);
    });
    await Promise.race([look(), tooLong]);
    clearTimeout(limit);
    isOver = true;
    return { changed: [...found.changed], clean: [...found.clean] };
  };

  /**
   * One that was named as changed by hand stays, also when somebody has put it back since. Without a file its row goes.
   * Gives true when a file stays that nobody was told about.
   */
  const removeOne = async (id) => {
    const row = store.findFile(database, id);
    if (!row) return false;
    const isNamed = row.problem === CHANGED;
    const known = isNamed ? [] : knownOf(row);
    const result = await folders.remove(row.output_folder, row.path, { known });
    if (result !== CHANGED) {
      database.housekeeping((transaction) => store.removeRow(transaction, id));
      return false;
    }
    if (!isNamed) setProblem(id, CHANGED);
    return !isNamed;
  };

  /**
   * Every file gets its attempt, also after another one failed. Gives the first problem, or undefined. What stays without a
   * problem is only in the log: the run has no page any more.
   */
  const removeFiles = async (rows, signal) => {
    let problem;
    const count = { changed: 0, unreachable: 0 };
    const stillThere = (files) => {
      for (const { id } of files.filter((file) => file.problem === null)) setProblem(id, FAILED);
    };
    const failed = (files) => (error) => {
      if (signal.aborted) throw error;
      problem ??= error;
      stillThere(files);
    };
    for (const [output, files] of byFolder(rows)) {
      // A folder that was moved away or taken off can come back with its files, so their rows stay for the next night.
      const place = await folders.kept(output).catch(failed(files));
      if (place && !place.exists) {
        stillThere(files);
        count.unreachable += files.length;
      }
      if (!place?.exists) continue;
      for (const file of files) {
        if (signal.aborted) throw signal.reason;
        if (await inTurn(() => removeOne(file.id)).catch(failed([file]))) count.changed += 1;
      }
    }
    if (count.changed + count.unreachable > 0) log.warn('runs', 'files_of_deleted_run_stay', count);
    return problem;
  };

  /**
   * runs: numbers of deleted runs. Every earlier file is read, because after a restore SIA does not know the numbers of all.
   * The newest file of the project stays.
   */
  const removePublished = (project, runs) => {
    const codes = runs.map(runCode);
    const isOfRun = (content) => codes.includes(content?.run?.code);
    return exchange.removeEarlier(KIND, projects.projectWithId(project).code, isOfRun);
  };

  /** After a deletion. */
  const remove = async ({ input, signal }) => {
    let problem = await removeFiles(store.releasedFiles(database, input.run), signal);
    const { project_id: project, number } = findRunById(database, input.run);
    if (signal.aborted) throw signal.reason;
    await removePublished(project, [number]).catch((error) => {
      problem ??= error;
    });
    if (problem) throw problem;
  };

  /** Every night: what the jobs could not remove. */
  const check = async ({ signal }) => {
    let problem = await removeFiles(store.releasedFiles(database), signal);
    for (const [project, runs] of Map.groupBy(deletedRuns(database), (row) => row.project_id)) {
      if (signal.aborted) throw signal.reason;
      const numbers = runs.map(({ number }) => number);
      await removePublished(project, numbers).catch((error) => {
        problem ??= error;
      });
    }
    if (problem) throw problem;
  };
  jobs?.declare({ kind: REMOVE, run: remove });
  jobs?.declare({ kind: CHECK, run: check, hour: HOUR });

  return {
    compare,

    /** Inside the change that deletes a run. compared: of "compare". */
    release(transaction, { run, compared, at, by }) {
      store.releaseFiles(transaction, { run, ...compared, at, by });
      jobs.start(transaction, REMOVE, { run });
    },

    /** For the answer: { files_kept, files_not_checked }, as the rows say it. So a repeat gets the same. */
    left(run) {
      const files = store.releasedFiles(database, run);
      return {
        files_kept: [...new Set(files.filter(({ problem }) => problem === CHANGED).map(({ path }) => path))],
        files_not_checked: files.some(({ problem }) => problem === FAILED),
      };
    },
  };
}
