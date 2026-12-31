// Reads and writes the rows about models and calls, and decides nothing. In all of these project and person are ids.

/* ---- Models with their use, and rules ---- */
export const findConfiguration = (database) => database.get('SELECT * FROM model_configuration ORDER BY id LIMIT 1');

/** One revision, or undefined. */
export const findRevision = (database, configuration, number) =>
  database.get('SELECT * FROM model_configuration_revision WHERE configuration_id = ? AND number = ?', [
    configuration,
    number,
  ]);
export const findRevisionById = (database, id) =>
  database.get('SELECT * FROM model_configuration_revision WHERE id = ?', [id]);

/** Every revision without its content, the newest first. */
export const allRevisions = (database, configuration) =>
  database.all(
    `SELECT number, changed_at, changed_by FROM model_configuration_revision
     WHERE configuration_id = ? ORDER BY number DESC`,
    [configuration],
  );

export const addConfiguration = (transaction, { org, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO model_configuration (org_id, created_at, created_by, changed_at, changed_by)
       VALUES (:org, :at, :by, :at, :by)`,
      [{ org, at, by }],
    ).lastInsertRowid,
  );
/** revision: the number of the current one from now on. */
export const updateConfiguration = (transaction, { id, revision, at, by }) =>
  transaction.run(
    `UPDATE model_configuration SET revision = :revision, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, revision, at, by }],
  );
export const addRevision = (transaction, { org, configuration, number, content, at, by }) =>
  transaction.run(
    `INSERT INTO model_configuration_revision (
       org_id, configuration_id, number, content, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :configuration, :number, :content, :at, :by, :at, :by)`,
    [{ org, configuration, number, content, at, by }],
  );
export const updateRevision = (transaction, { id, content, at, by }) =>
  transaction.run(
    `UPDATE model_configuration_revision SET content = :content, changed_at = :at, changed_by = :by WHERE id = :id`,
    [{ id, content, at, by }],
  );
/** Its first call. From then on it never changes. */
export const useRevision = (transaction, { id, at }) =>
  transaction.run('UPDATE model_configuration_revision SET first_used_at = ? WHERE id = ? AND first_used_at IS NULL', [
    at,
    id,
  ]);

/* ---- What a project decided ---- */
export const findSetting = (database, project) =>
  database.get('SELECT * FROM project_call_setting WHERE project_id = ?', [project]);

export const addSetting = (transaction, { org, project, at, by }) =>
  transaction.run(
    `INSERT INTO project_call_setting (org_id, project_id, version, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :project, 0, :at, :by, :at, :by)`,
    [{ org, project, at, by }],
  );
/** limit: in whole dollars, or null. */
export const setLimit = (transaction, { project, limit, at, by }) =>
  transaction.run(
    `UPDATE project_call_setting SET monthly_limit = :limit, limit_set_at = :at, limit_set_by = :by,
       version = version + 1, changed_at = :at, changed_by = :by
     WHERE project_id = :project`,
    [{ project, limit, at, by }],
  );
/** excluded: codes of models. */
export const setExcluded = (transaction, { project, excluded, at, by }) =>
  transaction.run(
    `UPDATE project_call_setting SET excluded_models = :excluded, version = version + 1, changed_at = :at,
       changed_by = :by
     WHERE project_id = :project`,
    [{ project, excluded: JSON.stringify(excluded), at, by }],
  );
/** The number of the next call. It never comes back. */
export const takeNumber = (transaction, project) =>
  transaction.get(
    'UPDATE project_call_setting SET last_call = last_call + 1 WHERE project_id = ? RETURNING last_call AS number',
    [project],
  ).number;

/* ---- Calls ---- */
export const findCallById = (database, id) => database.get('SELECT * FROM model_call WHERE id = ?', [id]);
export const findCall = (database, project, number) =>
  database.get('SELECT * FROM model_call WHERE project_id = ? AND number = ?', [project, number]);

/** The calls of a person that wait or run, in every project, the oldest first. */
export const openCalls = (database, person) =>
  database.all("SELECT * FROM model_call WHERE created_by = ? AND status IN ('waiting', 'running') ORDER BY id", [
    person,
  ]);
/** The newest call of a person for one prompt that is still needed, or undefined. */
export const callForPrompt = (database, { person, run, prompt }) =>
  database.get(
    `SELECT * FROM model_call WHERE created_by = ? AND run_id = ? AND prompt_name = ? AND is_active = 1
     ORDER BY id DESC LIMIT 1`,
    [person, run, prompt],
  );
export const callsOfRun = (database, run) => database.all('SELECT * FROM model_call WHERE run_id = ?', [run]);
export const callsWith = (database, status) =>
  database.all('SELECT * FROM model_call WHERE status = ? ORDER BY id', [status]);

export const addCall = (transaction, row) =>
  Number(
    transaction.run(
      `INSERT INTO model_call (
         org_id, project_id, run_id, number, revision_id, prompt_name, about, made_from, prompt, status, models,
         created_at, created_by, changed_at, changed_by
       ) VALUES (
         :org, :project, :run, :number, :revision, :prompt_name, :about, :made_from, :prompt, 'waiting', :models,
         :at, :by, :at, :by)`,
      [row],
    ).lastInsertRowid,
  );

/** Everything of a call that changes while it goes on. call: as calls.mjs keeps it. */
export const updateCall = (transaction, { id, ...call }, at) =>
  transaction.run(
    `UPDATE model_call SET prompt = :prompt, answer = :answer, status = :status, models = :models, sending = :sending,
       held_running = :held_running, held_broken = :held_broken, started_at = :started_at, ended_at = :ended_at,
       is_active = :is_active, changed_at = :at
     WHERE id = :id`,
    [{ id, ...call, at }],
  );

/** What is set aside for a project now. Of calls that ended before the month nothing counts any more (RULE-CFG-40). */
export const heldOf = (database, { project, from }) =>
  database.get(
    `SELECT coalesce(sum(held_running), 0) + coalesce(sum(held_broken), 0) AS held FROM model_call
     WHERE project_id = ? AND (ended_at IS NULL OR ended_at >= ?)`,
    [project, from],
  ).held;

/** RULE-CFG-34: the answers of calls that ended until this time. */
export const expireCalls = (transaction, { until, at }) =>
  transaction.run(
    `UPDATE model_call SET answer = NULL, prompt = NULL, is_active = 0, changed_at = :at
     WHERE is_active = 1 AND ended_at <= :until`,
    [{ until, at }],
  );
/** Those that nobody needs any more, and for which nothing is set aside in this month. */
export const removeCalls = (transaction, month) =>
  transaction.run(
    `DELETE FROM model_call WHERE is_active = 0 AND ended_at IS NOT NULL
       AND (held_running + held_broken = 0 OR ended_at < ?)`,
    [month],
  );
/** With their run. What is still set aside stays as an amount without anything else. */
export function removeOfRun(transaction, { run, at }) {
  transaction.run('DELETE FROM model_call WHERE run_id = ? AND held_running + held_broken = 0', [run]);
  transaction.run(
    `UPDATE model_call SET run_id = NULL, prompt = NULL, answer = NULL, about = '{}', made_from = '{}', models = '[]',
       is_active = 0, changed_at = ?
     WHERE run_id = ?`,
    [at, run],
  );
}

export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE project_call_setting SET org_id = :org WHERE project_id = :project', values);
  transaction.run('UPDATE model_call SET org_id = :org WHERE project_id = :project', values);
}

/* ---- The nightly look ---- */
/** Every id that leads to another module, of active rows: [{ table, column, id, rows }]. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS (
       SELECT 'model_configuration' AS name, org_id, NULL AS project_id, NULL AS run_id, created_by, changed_by
         FROM model_configuration WHERE is_active = 1
       UNION ALL SELECT 'model_configuration_revision', org_id, NULL, NULL, created_by, changed_by
         FROM model_configuration_revision WHERE is_active = 1
       UNION ALL SELECT 'project_call_setting', org_id, project_id, NULL, created_by, changed_by
         FROM project_call_setting WHERE is_active = 1
       UNION ALL SELECT 'model_call', org_id, project_id, run_id, created_by, changed_by
         FROM model_call WHERE is_active = 1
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
/** Active rows whose configuration or revision does not exist. */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'model_configuration' AS name, 'revision' AS part FROM model_configuration c
         WHERE c.is_active = 1 AND NOT EXISTS (
           SELECT 1 FROM model_configuration_revision r WHERE r.configuration_id = c.id AND r.number = c.revision)
       UNION ALL SELECT 'model_configuration_revision', 'configuration_id' FROM model_configuration_revision
         WHERE is_active = 1 AND configuration_id NOT IN (SELECT id FROM model_configuration)
       UNION ALL SELECT 'model_call', 'revision_id' FROM model_call
         WHERE is_active = 1 AND revision_id NOT IN (SELECT id FROM model_configuration_revision)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );
