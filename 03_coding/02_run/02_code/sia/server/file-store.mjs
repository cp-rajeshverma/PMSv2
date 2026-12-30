// Reads and writes the rows about the files of documents, and decides nothing.

/** One document of a run that is not deleted, or undefined. number: of the run. */
export const findDocument = (database, id) =>
  database.get(
    `SELECT d.id, d.org_id, d.code, d.title, d.revision, d.run_id, r.number, r.project_id
     FROM document d JOIN run r ON r.id = d.run_id WHERE d.id = ? AND r.deleted_at IS NULL`,
    [id],
  );

/** Every document of every run that is not deleted: { id, revision, project_id }. */
export const listDocuments = (database) =>
  database.all(
    `SELECT d.id, d.revision, r.project_id FROM document d JOIN run r ON r.id = d.run_id
     WHERE r.deleted_at IS NULL ORDER BY r.project_id, d.id`,
  );

/** The chunks as they are in one revision: { code, title, text }. text: null when there was none yet. */
export const textsIn = (database, document, revision) =>
  database.all(
    `SELECT c.code, c.title, t.text FROM document_chunk c
     LEFT JOIN chunk_text t ON t.chunk_id = c.id
       AND t.revision = (SELECT max(revision) FROM chunk_text WHERE chunk_id = c.id AND revision <= ?)
     WHERE c.document_id = ? ORDER BY c.position`,
    [revision, document],
  );

/** The files of one document, of all its revisions and in every folder, the newest row first. */
export const filesOfDocument = (database, document) =>
  database.all('SELECT * FROM document_file WHERE document_id = ? AND is_active = 1 ORDER BY id DESC', [document]);

/** The same for all documents of a run. */
export const filesOfRun = (database, run) =>
  database.all('SELECT * FROM document_file WHERE run_id = ? AND is_active = 1 ORDER BY id DESC', [run]);

/** Gives the id. SIA writes files by itself, so nobody is named. */
export const addFile = (transaction, { org, run, document, revision, output, path, at }) =>
  Number(
    transaction.run(
      `INSERT INTO document_file (org_id, run_id, document_id, revision, output_folder, path, created_at, changed_at)
       VALUES (:org, :run, :document, :revision, :output, :path, :at, :at)`,
      [{ org, run, document, revision, output, path, at }],
    ).lastInsertRowid,
  );

export const setFile = (transaction, { id, hash, nextHash, problem, writtenAt, at }) =>
  transaction.run(
    `UPDATE document_file SET hash = :hash, next_hash = :nextHash, problem = :problem, written_at = :writtenAt,
       changed_at = :at
     WHERE id = :id`,
    [{ id, hash, nextHash, problem, writtenAt, at }],
  );

/** A revision has another text now, so no file has it yet. What SIA wrote there stays known. */
export const setOutdated = (transaction, { document, revision, at }) =>
  transaction.run(
    `UPDATE document_file SET problem = NULL, written_at = NULL, changed_at = :at
     WHERE document_id = :document AND revision = :revision AND is_active = 1`,
    [{ document, revision, at }],
  );

/* ---- Files of a deleted run ---- */
/** One row in every state, or undefined. */
export const findFile = (database, id) => database.get('SELECT * FROM document_file WHERE id = ?', [id]);

/**
 * Switches the files of a run off, for the job that removes them. changed, clean: the ids of those that were looked at. The
 * others keep "changed_by_hand", or get "failed": nobody knows what is there.
 */
export const releaseFiles = (transaction, { run, changed, clean, at, by }) =>
  transaction.run(
    `UPDATE document_file SET is_active = 0, document_id = NULL, changed_at = :at, changed_by = :by,
       problem = CASE WHEN id IN (SELECT value FROM json_each(:changed)) THEN 'changed_by_hand'
         WHEN id IN (SELECT value FROM json_each(:clean)) THEN NULL
         WHEN problem = 'changed_by_hand' THEN problem ELSE 'failed' END
     WHERE run_id = :run AND is_active = 1`,
    [{ run, changed: JSON.stringify(changed), clean: JSON.stringify(clean), at, by }],
  );

/** Of one deleted run, or of all when none is given. */
export const releasedFiles = (database, run = null) =>
  run === null
    ? database.all('SELECT * FROM document_file WHERE is_active = 0 ORDER BY id')
    : database.all('SELECT * FROM document_file WHERE run_id = ? AND is_active = 0 ORDER BY path, id', [run]);

export const setProblem = (transaction, { id, problem, at }) =>
  transaction.run('UPDATE document_file SET problem = :problem, changed_at = :at WHERE id = :id', [
    { id, problem, at },
  ]);

export const removeRow = (transaction, id) => transaction.run('DELETE FROM document_file WHERE id = ?', [id]);
