// Reads and writes the rows of documents, chunks and texts, and decides nothing. A chunk that left its document is switched off,
// and only the functions for the list of chunks see it.

/** Of every given run that has a document: { run_id, documents, chunks, validated }. One query for a whole list. */
export const countChunks = (database, runs) =>
  database.all(
    `SELECT d.run_id, count(DISTINCT d.id) AS documents, count(*) AS chunks,
       count(*) FILTER (WHERE c.status = 'validated') AS validated
     FROM document d JOIN document_chunk c ON c.document_id = d.id AND c.is_active = 1
     WHERE d.run_id IN (SELECT value FROM json_each(?)) GROUP BY d.run_id`,
    [JSON.stringify(runs)],
  );

/** In the order of the stages. */
export const listDocuments = (database, run) =>
  database.all(
    'SELECT id, code, type, title, stage, revision FROM document WHERE run_id = ? ORDER BY stage, position, id',
    [run],
  );

export const listChunks = (database, run) =>
  database.all(
    `SELECT c.document_id, c.code, c.title, c.status, c.status_reason, c.version FROM document_chunk c
     JOIN document d ON d.id = c.document_id WHERE d.run_id = ? AND c.is_active = 1 ORDER BY c.document_id, c.position`,
    [run],
  );

/** The chunks of one document without their texts, which can be long (S07-3). */
export const chunkStates = (database, run, document) =>
  database.all(
    `SELECT c.code, c.status, c.status_reason, c.version, d.revision FROM document d
     JOIN document_chunk c ON c.document_id = d.id WHERE d.run_id = ? AND d.code = ? AND c.is_active = 1
     ORDER BY c.position`,
    [run, document],
  );

/** One document of a run: { id, code, title, stage, revision }, or undefined. */
export const findDocument = (database, run, code) =>
  database.get('SELECT id, code, title, stage, revision FROM document WHERE run_id = ? AND code = ?', [run, code]);

export const hasDocument = (database, run, code) =>
  database.get('SELECT 1 AS found FROM document WHERE run_id = ? AND code = ?', [run, code]) !== undefined;

/** One chunk with its document and its newest text, or undefined. Without a text, the columns text_... are null. */
export const findChunk = (database, { run, document, chunk }) =>
  database.get(
    `SELECT c.id, c.code, c.title, c.status, c.status_reason, c.version, c.changed_at, c.changed_by,
       d.id AS document_id, d.code AS document_code, d.type AS document_type, d.title AS document_title, d.stage, d.revision,
       d.created_at AS document_created_at, d.created_by AS document_created_by,
       d.changed_at AS document_changed_at, d.changed_by AS document_changed_by,
       t.id AS text_id, t.revision AS text_revision, t.text, t.built_with, t.is_locked,
       t.changed_at AS saved_at, t.changed_by AS saved_by
     FROM document d JOIN document_chunk c ON c.document_id = d.id
     LEFT JOIN chunk_text t ON t.chunk_id = c.id
       AND t.revision = (SELECT max(revision) FROM chunk_text WHERE chunk_id = c.id)
     WHERE d.run_id = ? AND d.code = ? AND c.code = ? AND c.is_active = 1`,
    [run, document, chunk],
  );

/** Gives the id. Its first revision is 1. */
export const addDocument = (transaction, { org, run, code, stage, type, title, position, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO document (org_id, run_id, code, stage, type, title, position, created_at, created_by, changed_at, changed_by)
       VALUES (:org, :run, :code, :stage, :type, :title, :position, :at, :by, :at, :by)`,
      [{ org, run, code, stage, type, title, position, at, by }],
    ).lastInsertRowid,
  );

export const addChunk = (transaction, { org, document, code, title, position, at, by }) =>
  transaction.run(
    `INSERT INTO document_chunk (org_id, document_id, code, title, position, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :document, :code, :title, :position, :at, :by, :at, :by)`,
    [{ org, document, code, title, position, at, by }],
  );

export const startRevision = (transaction, { document, revision, at, by }) =>
  transaction.run(
    `UPDATE document SET revision = :revision, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :document`,
    [{ document, revision, at, by }],
  );

export const addText = (transaction, { org, chunk, revision, text, sameMark, builtWith, at, by }) =>
  transaction.run(
    `INSERT INTO chunk_text (org_id, chunk_id, revision, text, same_mark, built_with, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :chunk, :revision, :text, :sameMark, :builtWith, :at, :by, :at, :by)`,
    [{ org, chunk, revision, text, sameMark, builtWith, at, by }],
  );

export const updateText = (transaction, { id, text, sameMark, builtWith, at, by }) =>
  transaction.run(
    `UPDATE chunk_text SET text = :text, same_mark = :sameMark, built_with = :builtWith, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, text, sameMark, builtWith, at, by }],
  );

/** changed_at stays the time at which the text was saved, because RAM shows it. Who validated it is in the chunk. */
export const lockText = (transaction, id) =>
  transaction.run('UPDATE chunk_text SET is_locked = 1, version = version + 1 WHERE id = ?', [id]);

export const setChunk = (transaction, { id, status, reason, at, by }) =>
  transaction.run(
    `UPDATE document_chunk SET status = :status, status_reason = :reason, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, status, reason, at, by }],
  );

/** Only this counter: the version of a run, and who changed it, are about switching it on and off. */
export const countChange = (transaction, run) =>
  transaction.run('UPDATE run SET changes = changes + 1 WHERE id = ?', [run]);

/* ---- The list of chunks of a document, when it can change (RULE-DIS-26) ---- */
/** Every chunk of a document, also those that left it. document: its id. */
export const allChunks = (database, document) =>
  database.all(
    'SELECT id, code, title, position, status, is_active FROM document_chunk WHERE document_id = ? ORDER BY position, id',
    [document],
  );

/** Whether the current revision has a text that never changes any more. */
export const hasLocked = (database, document) =>
  database.get(
    `SELECT 1 AS found FROM document_chunk c JOIN chunk_text t ON t.chunk_id = c.id
       AND t.revision = (SELECT max(revision) FROM chunk_text WHERE chunk_id = c.id)
     WHERE c.document_id = ? AND c.is_active = 1 AND t.is_locked = 1 LIMIT 1`,
    [document],
  ) !== undefined;

/**
 * Only where it stands. Its version and who changed it last stay, so nobody who works on it is disturbed, and a repeat is still known.
 * Who changed the list is in document_outline.
 */
export const placeChunk = (transaction, { id, title, position }) =>
  transaction.run('UPDATE document_chunk SET title = :title, position = :position WHERE id = :id', [
    { id, title, position },
  ]);

/** isActive: 0 when it leaves the document, 1 when it comes back. */
export const switchChunk = (transaction, { id, title, position, isActive, at, by }) =>
  transaction.run(
    `UPDATE document_chunk SET title = :title, position = :position, is_active = :isActive, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, title, position, isActive, at, by }],
  );

export const hasOutline = (database, document) =>
  database.get('SELECT 1 AS found FROM document_outline WHERE document_id = ? LIMIT 1', [document]) !== undefined;

/** chunks: JSON. */
export const addOutline = (transaction, { org, document, revision, chunks, at, by }) =>
  transaction.run(
    `INSERT INTO document_outline (org_id, document_id, revision, chunks, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :document, :revision, :chunks, :at, :by, :at, :by)`,
    [{ org, document, revision, chunks, at, by }],
  );

export const updateOutline = (transaction, { document, revision, chunks, at, by }) =>
  transaction.run(
    `UPDATE document_outline SET chunks = :chunks, changed_at = :at, changed_by = :by
     WHERE document_id = :document AND revision = :revision`,
    [{ document, revision, chunks, at, by }],
  );
