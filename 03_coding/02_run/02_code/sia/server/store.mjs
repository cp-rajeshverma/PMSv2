// Reads and writes the rows of 02_run, and decides nothing.

/** One run that is not deleted, or undefined. project: its id, so a number never leads to another project. */
export const findRun = (database, project, number) =>
  database.get('SELECT * FROM run WHERE project_id = ? AND number = ? AND deleted_at IS NULL', [project, number]);

/** The same, also when it was deleted. */
export const findAnyRun = (database, project, number) =>
  database.get('SELECT * FROM run WHERE project_id = ? AND number = ?', [project, number]);

/** Every run of a project, also deleted ones: [{ number, is_active, deleted_at }]. */
export const allNumbers = (database, project) =>
  database.all('SELECT number, is_active, deleted_at FROM run WHERE project_id = ? ORDER BY number', [project]);

/** The ids of every run of a project, also of deleted ones. */
export const idsOfRuns = (database, project) =>
  database.all('SELECT id FROM run WHERE project_id = ?', [project]).map(({ id }) => id);

export const findRunById = (database, id) => database.get('SELECT * FROM run WHERE id = ?', [id]);

export const activeRun = (database, project) =>
  database.get('SELECT * FROM run WHERE project_id = ? AND is_active = 1', [project]);

/** The newest ones first. */
export const listRuns = (database, project, limit) =>
  database.all('SELECT * FROM run WHERE project_id = ? AND deleted_at IS NULL ORDER BY number DESC LIMIT ?', [
    project,
    limit,
  ]);

/** Deleted runs count, because their row stays (RULE-RUN-03). 0 when there was none. */
export const highestNumber = (database, project) =>
  database.get('SELECT coalesce(max(number), 0) AS number FROM run WHERE project_id = ?', [project]).number;

export const addRun = (transaction, { org, project, number, purpose, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO run (org_id, project_id, number, purpose, created_at, created_by, changed_at, changed_by)
       VALUES (:org, :project, :number, :purpose, :at, :by, :at, :by)`,
      [{ org, project, number, purpose, at, by }],
    ).lastInsertRowid,
  );

export const addConfiguration = (transaction, { org, run, part, shown, mark, at, by }) =>
  transaction.run(
    `INSERT INTO run_configuration (org_id, run_id, part, shown, mark, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :run, :part, :shown, :mark, :at, :by, :at, :by)`,
    [{ org, run, part, shown, mark, at, by }],
  );

export const configurationOf = (database, run) =>
  database.all('SELECT part, shown, mark FROM run_configuration WHERE run_id = ?', [run]);

/** isActive: 1 or 0. */
export const setActive = (transaction, { run, isActive, at, by }) =>
  transaction.run(
    'UPDATE run SET is_active = :isActive, version = version + 1, changed_at = :at, changed_by = :by WHERE id = :run',
    [{ run, isActive, at, by }],
  );

/**
 * The run leaves only its row, without its purpose, so its number is never used again (RULE-RUN-03). Its files keep their
 * rows until the job has removed them, and its publishes keep theirs, because no number of a file is used again either.
 */
export function deleteRun(transaction, { run, at, by }) {
  transaction.run(
    `DELETE FROM chunk_text WHERE chunk_id IN (
       SELECT c.id FROM document_chunk c JOIN document d ON d.id = c.document_id WHERE d.run_id = ?)`,
    [run],
  );
  transaction.run('DELETE FROM document_chunk WHERE document_id IN (SELECT id FROM document WHERE run_id = ?)', [run]);
  transaction.run('DELETE FROM document_outline WHERE document_id IN (SELECT id FROM document WHERE run_id = ?)', [
    run,
  ]);
  transaction.run('DELETE FROM open_question WHERE run_id = ?', [run]);
  transaction.run('DELETE FROM document WHERE run_id = ?', [run]);
  transaction.run('DELETE FROM run_configuration WHERE run_id = ?', [run]);
  transaction.run(
    `UPDATE run SET deleted_at = :at, purpose = '', version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :run`,
    [{ run, at, by }],
  );
}

/** Of every project: [{ project_id, number }]. */
export const deletedRuns = (database) =>
  database.all('SELECT project_id, number FROM run WHERE deleted_at IS NOT NULL ORDER BY id');

/** Every row of the runs of a project, also of deleted ones. Only org_id: the other columns say who entered what. */
export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE run SET org_id = :org WHERE project_id = :project', values);
  transaction.run('UPDATE run_publish SET org_id = :org WHERE project_id = :project', values);
  transaction.run(
    'UPDATE run_configuration SET org_id = :org WHERE run_id IN (SELECT id FROM run WHERE project_id = :project)',
    values,
  );
  transaction.run(
    'UPDATE document SET org_id = :org WHERE run_id IN (SELECT id FROM run WHERE project_id = :project)',
    values,
  );
  transaction.run(
    'UPDATE open_question SET org_id = :org WHERE run_id IN (SELECT id FROM run WHERE project_id = :project)',
    values,
  );
  transaction.run(
    'UPDATE document_file SET org_id = :org WHERE run_id IN (SELECT id FROM run WHERE project_id = :project)',
    values,
  );
  transaction.run(
    `UPDATE document_chunk SET org_id = :org WHERE document_id IN (
       SELECT d.id FROM document d JOIN run r ON r.id = d.run_id WHERE r.project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE document_outline SET org_id = :org WHERE document_id IN (
       SELECT d.id FROM document d JOIN run r ON r.id = d.run_id WHERE r.project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE chunk_text SET org_id = :org WHERE chunk_id IN (
       SELECT c.id FROM document_chunk c JOIN document d ON d.id = c.document_id JOIN run r ON r.id = d.run_id
       WHERE r.project_id = :project)`,
    values,
  );
}

/**
 * Every id that leads to another module: [{ table, column, id, rows }]. A run counts in every state, because an inactive
 * one is in use and the row of a deleted one keeps its number. Of the other tables only active rows count (S04-2).
 * Each table is read only once: the server waits meanwhile, and there can be many long texts.
 */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS MATERIALIZED (
       SELECT 'run' AS name, org_id, created_by, changed_by, count(*) AS rows FROM run
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'run_configuration', org_id, created_by, changed_by, count(*) FROM run_configuration WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'document', org_id, created_by, changed_by, count(*) FROM document WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'document_chunk', org_id, created_by, changed_by, count(*) FROM document_chunk WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'document_outline', org_id, created_by, changed_by, count(*) FROM document_outline WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'chunk_text', org_id, created_by, changed_by, count(*) FROM chunk_text WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'document_file', org_id, created_by, changed_by, count(*) FROM document_file WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'open_question', org_id, created_by, changed_by, count(*) FROM open_question WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'run_publish', org_id, created_by, changed_by, count(*) FROM run_publish WHERE is_active = 1
         GROUP BY org_id, created_by, changed_by
     ), ids AS (
       SELECT name, 'org_id' AS part, org_id AS id, rows FROM used
       UNION ALL SELECT name, 'created_by', created_by, rows FROM used
       UNION ALL SELECT name, 'changed_by', changed_by, rows FROM used
       UNION ALL SELECT 'run', 'project_id', project_id, 1 FROM run
       UNION ALL SELECT 'run_publish', 'project_id', project_id, 1 FROM run_publish WHERE is_active = 1
     )
     SELECT name AS "table", part AS "column", id, sum(rows) AS rows FROM ids WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/**
 * Active rows whose run, document or chunk does not exist. The job of a publish is not looked up: it is removed after
 * 30 days, and the publish stays.
 */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'run_configuration' AS name, 'run_id' AS part FROM run_configuration
         WHERE is_active = 1 AND run_id NOT IN (SELECT id FROM run)
       UNION ALL SELECT 'document', 'run_id' FROM document
         WHERE is_active = 1 AND run_id NOT IN (SELECT id FROM run)
       UNION ALL SELECT 'document_chunk', 'document_id' FROM document_chunk
         WHERE is_active = 1 AND document_id NOT IN (SELECT id FROM document)
       UNION ALL SELECT 'document_outline', 'document_id' FROM document_outline
         WHERE is_active = 1 AND document_id NOT IN (SELECT id FROM document)
       UNION ALL SELECT 'chunk_text', 'chunk_id' FROM chunk_text
         WHERE is_active = 1 AND chunk_id NOT IN (SELECT id FROM document_chunk)
       UNION ALL SELECT 'open_question', 'run_id' FROM open_question
         WHERE is_active = 1 AND run_id NOT IN (SELECT id FROM run)
       UNION ALL SELECT 'open_question', 'document_id' FROM open_question
         WHERE is_active = 1 AND document_id NOT IN (SELECT id FROM document)
       UNION ALL SELECT 'document_file', 'run_id' FROM document_file
         WHERE is_active = 1 AND run_id NOT IN (SELECT id FROM run)
       UNION ALL SELECT 'document_file', 'document_id' FROM document_file
         WHERE is_active = 1 AND document_id NOT IN (SELECT id FROM document)
       UNION ALL SELECT 'run_publish', 'run_id' FROM run_publish
         WHERE is_active = 1 AND run_id NOT IN (SELECT id FROM run)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );
