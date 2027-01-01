// Reads and writes the rows of 05_vision, and decides nothing. In all of these run and project are ids.

/** The answers of a run in their current revision: the row of vision_input with "content", or undefined. */
export const findInput = (database, run) =>
  database.get(
    `SELECT i.*, r.content FROM vision_input i
     JOIN vision_input_revision r ON r.input_id = i.id AND r.number = i.revision
     WHERE i.run_id = ?`,
    [run],
  );

/** The newest run before this number that has an answer, in the same form, or undefined. Volumes alone are no answer. */
export const earlierInput = (database, { project, number }) =>
  database.get(
    `SELECT i.*, r.content FROM vision_input i
     JOIN vision_input_revision r ON r.input_id = i.id AND r.number = i.revision
     WHERE i.project_id = ? AND i.run_number < ? AND json_extract(r.content, '$.answers') <> '{}'
     ORDER BY i.run_number DESC LIMIT 1`,
    [project, number],
  );

/** The first save of a run. Gives the id. */
export const addInput = (transaction, { org, project, run, number, lastVolume, lastLater, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO vision_input (
         org_id, project_id, run_id, run_number, last_volume, last_later, created_at, created_by, changed_at, changed_by
       ) VALUES (:org, :project, :run, :number, :lastVolume, :lastLater, :at, :by, :at, :by)`,
      [{ org, project, run, number, lastVolume, lastLater, at, by }],
    ).lastInsertRowid,
  );

/** revision: the number of the one that is the current one from now on. */
export const updateInput = (transaction, { input, revision, lastVolume, lastLater, at, by }) =>
  transaction.run(
    `UPDATE vision_input SET revision = :revision, last_volume = :lastVolume, last_later = :lastLater,
       version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :input`,
    [{ input, revision, lastVolume, lastLater, at, by }],
  );

export const addRevision = (transaction, { org, input, revision, content, at, by }) =>
  transaction.run(
    `INSERT INTO vision_input_revision (
       org_id, input_id, number, content, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :input, :revision, :content, :at, :by, :at, :by)`,
    [{ org, input, revision, content, at, by }],
  );

export const updateRevision = (transaction, { input, revision, content, at, by }) =>
  transaction.run(
    `UPDATE vision_input_revision SET content = :content, changed_at = :at, changed_by = :by
     WHERE input_id = :input AND number = :revision`,
    [{ input, revision, content, at, by }],
  );

/** Everything that this module keeps for a run. */
export function removeRun(transaction, run) {
  transaction.run(
    'DELETE FROM vision_input_revision WHERE input_id IN (SELECT id FROM vision_input WHERE run_id = ?)',
    [run],
  );
  transaction.run('DELETE FROM vision_input WHERE run_id = ?', [run]);
  transaction.run('DELETE FROM vision_draft WHERE run_id = ?', [run]);
}

/** Every row of a project. Only org_id: the other columns say who entered what. */
export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE vision_input SET org_id = :org WHERE project_id = :project', values);
  transaction.run(
    `UPDATE vision_input_revision SET org_id = :org
     WHERE input_id IN (SELECT id FROM vision_input WHERE project_id = :project)`,
    values,
  );
  transaction.run('UPDATE vision_draft SET org_id = :org WHERE project_id = :project', values);
}

/** Every id that leads to another module, of active rows: [{ table, column, id, rows }]. Each table is read only once. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS MATERIALIZED (
       SELECT 'vision_input' AS name, org_id, project_id, run_id, created_by, changed_by FROM vision_input
         WHERE is_active = 1
       UNION ALL SELECT 'vision_input_revision', org_id, NULL, NULL, created_by, changed_by FROM vision_input_revision
         WHERE is_active = 1
       UNION ALL SELECT 'vision_draft', org_id, project_id, run_id, created_by, changed_by FROM vision_draft
         WHERE is_active = 1
     ), ids AS (
       SELECT name, 'org_id' AS part, org_id AS id FROM used
       UNION ALL SELECT name, 'project_id', project_id FROM used
       UNION ALL SELECT name, 'run_id', run_id FROM used
       UNION ALL SELECT name, 'created_by', created_by FROM used
       UNION ALL SELECT name, 'changed_by', changed_by FROM used
     )
     SELECT name AS "table", part AS "column", id, count(*) AS rows FROM ids WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/** Active rows whose input or current revision does not exist. */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'vision_input' AS name, 'revision' AS part FROM vision_input i
         WHERE i.is_active = 1
           AND NOT EXISTS (SELECT 1 FROM vision_input_revision r WHERE r.input_id = i.id AND r.number = i.revision)
       UNION ALL SELECT 'vision_input_revision', 'input_id' FROM vision_input_revision
         WHERE is_active = 1 AND input_id NOT IN (SELECT id FROM vision_input)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );

/** What the newest text of a chunk was built with: { input_version, input_marks: as JSON, template_revision, template_of }, or undefined. */
export const findDraft = (database, run, chunk) =>
  database.get('SELECT * FROM vision_draft WHERE run_id = ? AND chunk = ?', [run, chunk]);

export const addDraft = (transaction, { org, project, run, chunk, version, marks, template, of, at, by }) =>
  transaction.run(
    `INSERT INTO vision_draft (
       org_id, project_id, run_id, chunk, input_version, input_marks, template_revision, template_of,
       created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :project, :run, :chunk, :version, :marks, :template, :of, :at, :by, :at, :by)`,
    [{ org, project, run, chunk, version, marks, template, of, at, by }],
  );

export const updateDraft = (transaction, { id, version, marks, template, of, at, by }) =>
  transaction.run(
    `UPDATE vision_draft SET input_version = :version, input_marks = :marks, template_revision = :template,
       template_of = :of, changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, version, marks, template, of, at, by }],
  );
