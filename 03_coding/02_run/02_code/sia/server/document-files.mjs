// The files of documents in the output folder of their project (AD-5, RULE-PRJ-13). The database stays the truth: a file
// is a copy for people, written by a job after each save (AD-10).
import { setImmediate as pause } from 'node:timers/promises';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { hashOf } from '../../../../00_foundation/02_code/packages/folders.mjs';
import { runCode } from './codes.mjs';
import { fileIn, fileState, revisionText } from './documents.mjs';
import * as store from './file-store.mjs';
import { questionsOfDocument } from './question-store.mjs';
import { questionsText } from './questions-text.mjs';

const WRITE = 'run_file_write';
const CHECK = 'run_file_check';
const HOUR = 4;
const CHANGED = 'changed_by_hand';
const NO_TEXT = '*This part has no text yet.*';
const AGAIN = Symbol('The project has another output folder by now');

/**
 * What a file contains. The text of each chunk is exactly the saved one. Without a status, which can change alone.
 * questions: rows of the store. Only the file of the current revision has them, because they belong to no revision.
 */
const contentOf = ({ code, title, number }, revision, chunks, questions) =>
  [
    `# ${title}`,
    `${code}, ${revisionText(revision)}, ${runCode(number)}`,
    ...chunks.flatMap((chunk) => [`## ${chunk.code}: ${chunk.title}`, chunk.text ?? NO_TEXT]),
    ...questionsText(questions),
  ]
    .join('\n\n')
    .concat('\n');

/** folders, jobs: of the server. A command has neither, and saves no document. */
export function documentFiles({ database, now, projects, folders, jobs }) {
  /**
   * One revision of a document: { document, output, path, here: its row in the output folder of now, state }, or undefined
   * when there is nothing to write. from: the database or a transaction.
   */
  const lookAt = (from, id, revision) => {
    const document = store.findDocument(from, id);
    if (!document) return undefined; // its run was deleted
    const output = projects.outputFolder(projects.projectWithId(document.project_id).code);
    if (!output) return undefined;
    const files = store.filesOfDocument(from, id).filter((file) => file.revision === revision);
    const path = `runs/${runCode(document.number)}/${document.code}-${revisionText(revision)}.md`;
    return { document, output, path, here: fileIn(files, output), state: fileState(files, output) };
  };
  const textOf = (from, { document }, revision) => {
    const questions = revision === document.revision ? questionsOfDocument(from, document.id) : [];
    return contentOf(document, revision, store.textsIn(from, document.id, revision), questions);
  };

  /** The row in the output folder, made when it is missing. */
  const rowIn = (transaction, { document, output, path, here }, revision, at) => {
    if (here) return here;
    const values = { org: document.org_id, run: document.run_id, document: document.id, revision, output, path, at };
    return { id: store.addFile(transaction, values), hash: null, next_hash: null };
  };

  /**
   * Before writing: keeps what the file has and what it will get, because the server can end in between. Then the next
   * attempt knows both texts, and none of them is taken for a change by a person. Gives { id, text, hash, known } when
   * there is something to write. seen: of lookAt, before the file was read. found: the file, or undefined.
   */
  const prepare = (seen, revision, found) =>
    database.housekeeping((transaction) => {
      const at = timeText(now());
      const current = lookAt(transaction, seen.document.id, revision);
      if (!current) return undefined;
      if (current.output !== seen.output) return AGAIN;
      const text = textOf(transaction, current, revision);
      const next = hashOf(text);
      const row = rowIn(transaction, current, revision, at);
      const set = (values) => store.setFile(transaction, { id: row.id, at, writtenAt: null, problem: null, ...values });
      if (found?.hash === next) {
        set({ hash: next, nextHash: null, writtenAt: at });
        return undefined;
      }
      if (found && ![row.hash, row.next_hash].includes(found.hash)) {
        // Both stay known: a person can put the earlier file back.
        if (row.problem !== CHANGED) set({ hash: row.hash, nextHash: row.next_hash, problem: CHANGED });
        return undefined;
      }
      const hash = found?.hash ?? row.hash;
      set({ hash, nextHash: next });
      return { id: row.id, text, hash, next, known: found ? [found.hash] : [] };
    });

  /** After writing. When somebody saved meanwhile, the file has an earlier text, and the job of that save writes again. */
  const finish = (id, revision, { id: row, text, hash, next }, result) =>
    database.housekeeping((transaction) => {
      const at = timeText(now());
      if (result === CHANGED) {
        store.setFile(transaction, { id: row, hash, nextHash: next, problem: CHANGED, writtenAt: null, at });
        return;
      }
      const current = lookAt(transaction, id, revision);
      const isLatest = current !== undefined && textOf(transaction, current, revision) === text;
      const writtenAt = isLatest ? at : null;
      store.setFile(transaction, { id: row, hash: next, nextHash: null, problem: null, writtenAt, at });
    });

  /** Brings one file to the text of its revision, unless a person changed it. Work with files is never inside a change. */
  const bring = async (id, revision) => {
    for (;;) {
      const seen = lookAt(database, id, revision);
      if (!seen) return;
      const { output, path, here, state } = seen;
      if (state === 'written' && !here) return; // it is in an earlier output folder, and stays there
      const found = await folders.read(output, path);
      if (state === 'written' && found?.hash === here.hash) return;
      const plan = prepare(seen, revision, found);
      if (plan === undefined) return;
      if (plan === AGAIN) continue;
      const { result } = await folders.write(output, path, plan.text, { known: plan.known });
      finish(id, revision, plan, result);
      return;
    }
  };

  /** After the last attempt. What was written stays so, and a change by hand is no failure of SIA. */
  const setFailed = (id, revision) =>
    database.housekeeping((transaction) => {
      const seen = lookAt(transaction, id, revision);
      if (!seen || ['written', CHANGED].includes(seen.state)) return;
      const at = timeText(now());
      const { id: row, hash, next_hash: nextHash } = rowIn(transaction, seen, revision, at);
      store.setFile(transaction, { id: row, hash, nextHash, problem: 'failed', writtenAt: null, at });
    });

  let last = Promise.resolve();
  /** Several kinds of job can come to the same file at the same time. One waits only for one file of the others. */
  const inTurn = (work) => {
    const mine = last.then(work);
    last = mine.catch(() => {});
    return mine;
  };

  /**
   * Every file gets its attempt, also after another one failed. files: [{ id: of the document, revision }]. usable: fails
   * when none of them can be written.
   */
  const bringAll = async (files, { signal, lastAttempt }, usable) => {
    let problem;
    const failed = (error) => {
      if (signal.aborted) throw error;
      problem ??= error;
      return true;
    };
    const isClosed = await usable().then(() => false, failed);
    for (const { id, revision } of files) {
      if (signal.aborted) throw signal.reason;
      const hasFailed = isClosed || (await inTurn(() => bring(id, revision)).then(() => false, failed));
      if (!hasFailed || !lastAttempt) continue;
      await pause(); // a whole project can fail at once, and the server has other work too
      setFailed(id, revision);
    }
    return problem;
  };
  const revisionsOf = ({ id, revision }) =>
    Array.from({ length: revision }, (_, index) => ({ id, revision: index + 1 })).reverse(); // the current one first

  /** After a save: this document, with earlier revisions whose file is still missing. */
  const writeDocument = async ({ input, ...attempt }) => {
    const document = store.findDocument(database, input.document);
    if (!document) return;
    const output = projects.outputFolder(projects.projectWithId(document.project_id).code);
    if (!output) return;
    // Read once for all revisions, because there can be hundreds.
    const files = Map.groupBy(store.filesOfDocument(database, document.id), (file) => file.revision);
    const isOpen = ({ revision }) => fileState(files.get(revision) ?? [], output) !== 'written';
    const problem = await bringAll(revisionsOf(document).filter(isOpen), attempt, async () => {});
    if (problem) throw problem;
  };

  /** Every night: what is not written, and what is missing. Also in archived projects, because it was saved before. */
  const checkAll = async (attempt) => {
    let problem;
    for (const [project, documents] of Map.groupBy(store.listDocuments(database), (row) => row.project_id)) {
      const output = projects.outputFolder(projects.projectWithId(project).code);
      if (!output) continue;
      // Once for each project: a folder that does not answer would hold up every file.
      const found = await bringAll(documents.flatMap(revisionsOf), attempt, () => folders.kept(output));
      problem ??= found;
    }
    if (problem) throw problem;
  };
  jobs?.declare({ kind: WRITE, run: writeDocument });
  jobs?.declare({ kind: CHECK, run: checkAll, hour: HOUR });

  return {
    inTurn, // for removing files of a deleted run

    /** Inside the change of a save or of a question. document: its id. revision: the number of the one that is new now. */
    saved(transaction, { document, revision, at }) {
      store.setOutdated(transaction, { document, revision, at });
      jobs.start(transaction, WRITE, { document });
    },
  };
}
