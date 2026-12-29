// The whole text of one document, to read (RULE-RUN-07). Also of an inactive run and in an archived project.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import * as store from './document-store.mjs';
import { revisionText } from './documents.mjs';
import { textsIn } from './file-store.mjs';
import { runOf } from './switch.mjs';

export const documentReading = ({ database, projects }) => ({
  /**
   * The current revision of a document, chunk by chunk with status. text: null when a chunk has none yet. The check of
   * the route has found the project, and whether this person may read it. run, document: their codes.
   */
  readDocument(code, run, document) {
    const { id: runId } = runOf(database, projects.findProject(code), run);
    const found = store.findDocument(database, runId, document);
    if (!found) throw new Refusal(404, 'not_found', 'This document does not exist, or you cannot open it.');
    const chunks = store.listChunks(database, runId).filter((chunk) => chunk.document_id === found.id);
    const status = new Map(chunks.map((chunk) => [chunk.code, chunk.status]));
    return {
      data: {
        ...{ run, code: found.code, title: found.title, revision: revisionText(found.revision) },
        chunks: textsIn(database, found.id, found.revision).map((chunk) => ({
          ...{ code: chunk.code, title: chunk.title, status: status.get(chunk.code), text: chunk.text },
        })),
      },
    };
  },
});
