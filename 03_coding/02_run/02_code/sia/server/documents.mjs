// The documents of a run as the pages get them, and how far they are (BR-RUN-06). Without their texts.
import * as store from './document-store.mjs';

export const revisionText = (number) => `r0.${number}`;

/** SIA writes no file yet. Until it does, every file is still to be written. */
const FILE = 'waiting';

/** runs: their rows. Gives a Map from each id to { documents, chunks, validated }. */
export function progressOf(database, runs) {
  const ids = runs.map(({ id }) => id);
  const progress = new Map(ids.map((id) => [id, { documents: 0, chunks: 0, validated: 0 }]));
  for (const { run_id, ...counts } of store.countChunks(database, ids)) progress.set(run_id, counts);
  return progress;
}

/** run: its id. */
export function documentsOf(database, run) {
  const chunks = Map.groupBy(store.listChunks(database, run), (chunk) => chunk.document_id);
  return store.listDocuments(database, run).map(({ id, code, type, title, stage, revision }) => ({
    ...{ code, type, title, stage, revision: revisionText(revision), file: FILE },
    chunks: (chunks.get(id) ?? []).map((chunk) => ({
      ...{ code: chunk.code, title: chunk.title, status: chunk.status, reason: chunk.status_reason },
    })),
  }));
}

/** Chunks with a text that are not validated. Only one that was never saved has no text. documents: of documentsOf. */
export const notValidated = (documents) =>
  documents.flatMap(({ chunks }) => chunks).filter(({ status }) => !['not_started', 'validated'].includes(status))
    .length;
