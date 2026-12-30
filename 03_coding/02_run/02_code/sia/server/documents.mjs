// The documents of a run as the pages get them, and how far they are (BR-RUN-06). Without their texts.
import { isSame } from '../../../../00_foundation/02_code/packages/folders.mjs';
import * as store from './document-store.mjs';
import { filesOfRun } from './file-store.mjs';

export const revisionText = (number) => `r0.${number}`;

/** The row about the file in this output folder, or undefined. files: rows of one revision. output: null when there is none. */
export const fileIn = (files, output) =>
  output ? files.find(({ output_folder: folder }) => isSame(folder, output)) : undefined;

/**
 * How writing one revision ended, for people: written, waiting, failed or changed_by_hand. The output folder of now
 * counts. A file that was written into an earlier one stays there, so without a newer text it counts as written.
 */
export function fileState(files, output) {
  const here = fileIn(files, output);
  if (here) return here.problem ?? (here.written_at ? 'written' : 'waiting');
  return files.some(({ problem, written_at }) => !problem && written_at) ? 'written' : 'waiting';
}

/** runs: their rows. Gives a Map from each id to { documents, chunks, validated }. */
export function progressOf(database, runs) {
  const ids = runs.map(({ id }) => id);
  const progress = new Map(ids.map((id) => [id, { documents: 0, chunks: 0, validated: 0 }]));
  for (const { run_id, ...counts } of store.countChunks(database, ids)) progress.set(run_id, counts);
  return progress;
}

/** run: its id. output: the output folder of the project, or null. pageOf(type, chunk): an address, or undefined. */
export function documentsOf(database, run, output, pageOf) {
  const files = Map.groupBy(filesOfRun(database, run), (file) => file.document_id);
  const stateOf = (id, revision) =>
    fileState(
      (files.get(id) ?? []).filter((file) => file.revision === revision),
      output,
    );
  const chunks = Map.groupBy(store.listChunks(database, run), (chunk) => chunk.document_id);
  return store.listDocuments(database, run).map(({ id, code, type, title, stage, revision }) => ({
    ...{ code, type, title, stage, revision: revisionText(revision), file: stateOf(id, revision) },
    chunks: (chunks.get(id) ?? []).map((chunk) => {
      const page = pageOf(type, chunk.code);
      const shown = { code: chunk.code, title: chunk.title, status: chunk.status, reason: chunk.status_reason };
      return page === undefined ? shown : { ...shown, page };
    }),
  }));
}

/** Chunks with a text that are not validated. Only one that was never saved has no text. documents: of documentsOf. */
export const notValidated = (documents) =>
  documents.flatMap(({ chunks }) => chunks).filter(({ status }) => !['not_started', 'validated'].includes(status))
    .length;
