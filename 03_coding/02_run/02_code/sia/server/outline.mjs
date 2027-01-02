// Documents whose list of chunks can change (RULE-DIS-26): the list of the journeys follows from their plan. A chunk that leaves
// is switched off and keeps its text. An earlier revision keeps its parts, because each list is kept with its revision.
import * as store from './document-store.mjs';

/** Of a chunk that comes back with its text. What it was made from belongs to its stage, and nobody followed it meanwhile. */
export const CAME_BACK =
  'This part was not in the document for a while, so what it was made from can have changed. Draft it again.';

/**
 * What another list does to a document: { rows: every chunk, also switched off, changes: [{ chunk, change: new, comes_back or
 * leaves, hasText }], isOther: anything differs, also a title or a place, startsRevision: what is validated stays as it was
 * validated, so such a list belongs to the next revision }. source: the database or a transaction. document: its id.
 */
export function lookAtList(source, document, chunks) {
  const rows = new Map(store.allChunks(source, document).map((row) => [row.code, row]));
  const wanted = new Set(chunks.map(({ code }) => code));
  const hasText = (row) => row !== undefined && row.status !== 'not_started';
  const come = chunks
    .filter(({ code }) => rows.get(code)?.is_active !== 1)
    .map(({ code }) => {
      const isBack = hasText(rows.get(code)); // one that never had a text is as good as new
      return { chunk: code, change: isBack ? 'comes_back' : 'new', hasText: isBack };
    });
  const leave = [...rows.values()]
    .filter((row) => row.is_active === 1 && !wanted.has(row.code))
    .map((row) => ({ chunk: row.code, change: 'leaves', hasText: hasText(row) }));
  const isMoved = chunks.some(({ code, title }, index) => {
    const row = rows.get(code);
    return row?.is_active === 1 && (row.title !== title || row.position !== index + 1);
  });
  const isOther = come.length > 0 || leave.length > 0 || isMoved;
  return { rows, changes: [...come, ...leave], isOther, startsRevision: isOther && store.hasLocked(source, document) };
}

/** Keeps the list of one revision. */
export function keepList(transaction, { document, revision, chunks, ...stamp }) {
  const values = {
    ...stamp,
    document,
    revision,
    chunks: JSON.stringify(chunks.map(({ code, title }) => ({ code, title }))),
  };
  if (store.updateOutline(transaction, values).changes === 0) store.addOutline(transaction, values);
}

/** Brings the chunks of a document to this list. look: of lookAtList. revision: the one that has it from now on. */
export function writeList(transaction, { document, revision, chunks, look, ...stamp }) {
  for (const [index, { code, title }] of chunks.entries()) {
    const row = look.rows.get(code);
    const values = { ...stamp, title, position: index + 1 };
    if (!row) store.addChunk(transaction, { ...values, document, code });
    else if (row.is_active !== 1) store.switchChunk(transaction, { ...values, id: row.id, isActive: 1 });
    else if (row.title !== title || row.position !== index + 1)
      store.placeChunk(transaction, { ...values, id: row.id });
  }
  for (const { chunk } of look.changes.filter(({ change }) => change === 'leaves')) {
    const { id, title, position } = look.rows.get(chunk);
    store.switchChunk(transaction, { ...stamp, id, title, position, isActive: 0 });
  }
  keepList(transaction, { ...stamp, document, revision, chunks });
}
