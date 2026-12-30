// Reads and writes the rows of published runs, and decides nothing. A row stays when its run is deleted.

/** The one with the highest number, in every state, or undefined. Without its content, which can be large. */
export const newestPublish = (database, project) =>
  database.get(
    `SELECT p.id, p.run_id, r.number, p.sequence, p.changes, p.state, p.created_at, p.created_by
     FROM run_publish p JOIN run r ON r.id = p.run_id
     WHERE p.project_id = ? AND p.is_active = 1 ORDER BY p.sequence DESC LIMIT 1`,
    [project],
  );

/** What RAM shows as far as SIA knows: the newest one that was written, or undefined. */
export const shownPublish = (database, project) =>
  database.get(
    `SELECT p.id, p.run_id, r.number, p.sequence, p.changes, p.parts_missing, p.created_at, p.created_by
     FROM run_publish p JOIN run r ON r.id = p.run_id
     WHERE p.project_id = ? AND p.state = 'written' AND p.is_active = 1 ORDER BY p.sequence DESC LIMIT 1`,
    [project],
  );

/** Every one that was written, the earliest first: { run: its number, sequence }. */
export const writtenPublishes = (database, project) =>
  database.all(
    `SELECT r.number AS run, p.sequence FROM run_publish p JOIN run r ON r.id = p.run_id
     WHERE p.project_id = ? AND p.state = 'written' AND p.is_active = 1 ORDER BY p.sequence`,
    [project],
  );

/** Every row counts, because no number is used again. 0 when there is none. */
export const highestSequence = (database, project) =>
  database.get('SELECT coalesce(max(sequence), 0) AS sequence FROM run_publish WHERE project_id = ?', [project])
    .sequence;

/** One with its content, for the job that writes it, or undefined. number: of the run. */
export const findPublish = (database, id) =>
  database.get('SELECT p.*, r.number FROM run_publish p JOIN run r ON r.id = p.run_id WHERE p.id = ?', [id]);

export const waitingPublishes = (database) =>
  database.all(
    `SELECT p.id, p.project_id, p.job_id, r.number FROM run_publish p JOIN run r ON r.id = p.run_id
     WHERE p.state = 'waiting' AND p.is_active = 1 ORDER BY p.id`,
  );

/** Gives the id. The content and the job follow in the same change. */
export const addPublish = (transaction, { org, project, run, sequence, changes, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO run_publish (org_id, project_id, run_id, sequence, changes, state, created_at, created_by, changed_at, changed_by)
       VALUES (:org, :project, :run, :sequence, :changes, 'waiting', :at, :by, :at, :by)`,
      [{ org, project, run, sequence, changes, at, by }],
    ).lastInsertRowid,
  );

/**
 * missing: the names of the parts without their second step, as JSON, or null while these steps have not run. The job is
 * saved in the same statement, because each one that changes this row writes the whole content again.
 */
export const setContent = (transaction, { id, content, missing, job }) =>
  transaction.run('UPDATE run_publish SET content = :content, parts_missing = :missing, job_id = :job WHERE id = :id', [
    { id, content, missing, job },
  ]);

/** SIA does this by itself, so nobody is named. The content is in the file now. */
export const setWritten = (transaction, { id, at }) =>
  transaction.run(
    `UPDATE run_publish SET state = 'written', content = NULL, written_at = :at, changed_at = :at, changed_by = NULL
     WHERE id = :id`,
    [{ id, at }],
  );

export const setFailed = (transaction, { id, at }) =>
  transaction.run(
    "UPDATE run_publish SET state = 'failed', content = NULL, changed_at = :at, changed_by = NULL WHERE id = :id",
    [{ id, at }],
  );

export const hasDocument = (database, run) =>
  database.get('SELECT id FROM document WHERE run_id = ? LIMIT 1', [run]) !== undefined;

/** Every chunk of a run with its newest text. Without a text, revision, saved_at and text are null. */
export const chunksWithText = (database, run) =>
  database.all(
    `SELECT d.id AS document_id, c.code, c.title, c.status, c.status_reason, t.revision, t.changed_at AS saved_at, t.text
     FROM document d JOIN document_chunk c ON c.document_id = d.id
     LEFT JOIN chunk_text t ON t.chunk_id = c.id
       AND t.revision = (SELECT max(revision) FROM chunk_text WHERE chunk_id = c.id)
     WHERE d.run_id = ? ORDER BY c.document_id, c.position`,
    [run],
  );

/**
 * The last change of a chunk in a run: { changed_at, changed_by }, or undefined. SIA can mark other chunks in the same change
 * as a save, and times have whole seconds: then the person counts.
 */
export const lastChunkChange = (database, run) =>
  database.get(
    `SELECT c.changed_at, c.changed_by FROM document_chunk c JOIN document d ON d.id = c.document_id
     WHERE d.run_id = ? AND c.status <> 'not_started' ORDER BY c.changed_at DESC, c.changed_by IS NULL, c.id DESC LIMIT 1`,
    [run],
  );

/**
 * The publishes of deleted runs, with the numbers of their files, which can still be in the exchange folder:
 * [{ project_id, run_id, run: its number, sequence }].
 */
export const publishesOfDeleted = (database) =>
  database.all(
    `SELECT r.project_id, r.id AS run_id, r.number AS run, p.sequence FROM run_publish p JOIN run r ON r.id = p.run_id
     WHERE r.deleted_at IS NOT NULL ORDER BY p.id`,
  );
