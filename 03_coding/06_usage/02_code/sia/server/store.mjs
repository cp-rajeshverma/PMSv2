// Reads and writes the rows of 06_usage, and decides nothing. In all of these project is an id, and run a number.

/* ---- Models and prices ---- */
export const allModels = (database) => database.all('SELECT * FROM language_model ORDER BY id');
export const findModel = (database, code) => database.get('SELECT * FROM language_model WHERE code = ?', [code]);

/** Every price of every model, or only those with this id: the newest first, and of one price the normal row first. */
export const allPrices = (database, model = null) =>
  database.all(
    `SELECT * FROM model_price WHERE (:model IS NULL OR model_id = :model)
     ORDER BY model_id, number DESC, prompt_over`,
    [{ model }],
  );

export const addModel = (transaction, { org, code, provider, name, modelVersion, perTen, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO language_model (
         org_id, code, provider, name, model_version, characters_per_ten, created_at, created_by, changed_at, changed_by
       ) VALUES (:org, :code, :provider, :name, :modelVersion, :perTen, :at, :by, :at, :by)`,
      [{ org, code, provider, name, modelVersion, perTen, at, by }],
    ).lastInsertRowid,
  );

/** isActive: 1 or 0. */
export const updateModel = (transaction, { id, perTen, isActive, at, by }) =>
  transaction.run(
    `UPDATE language_model SET characters_per_ten = :perTen, is_active = :isActive, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, perTen, isActive, at, by }],
  );

/** One row of a price. row: { prompt_over, input, output, cache_read, cache_write_5m, cache_write_1h }. */
export const addPrice = (transaction, { org, model, number, row, at, by }) =>
  transaction.run(
    `INSERT INTO model_price (
       org_id, model_id, number, prompt_over, input, output, cache_read, cache_write_5m, cache_write_1h,
       created_at, created_by, changed_at, changed_by
     ) VALUES (
       :org, :model, :number, :prompt_over, :input, :output, :cache_read, :cache_write_5m, :cache_write_1h,
       :at, :by, :at, :by)`,
    [{ org, model, number, ...row, at, by }],
  );

/* ---- Entries ---- */
/** The only statement that makes an entry. Nothing changes one afterwards, except its organization (RULE-USE-07). */
export const addUsage = (transaction, row) =>
  transaction.run(
    `INSERT INTO usage (
       org_id, project_id, run_number, stage, activity_type, activity_subtype, activity_text, use_case,
       started_at, ended_at, provider, model, model_version, source, requests, input, cache_write, cache_read, output,
       prompt_characters, answer_characters, characters_per_ten, cost, price_id, session, mark, note, is_call,
       created_at, created_by, changed_at, changed_by
     ) VALUES (
       :org, :project, :run, :stage, :type, :subtype, :text, :use_case,
       :from, :to, :provider, :model, :model_version, :source, :requests, :input, :cache_write, :cache_read, :output,
       :prompt_characters, :answer_characters, :per_ten, :cost, :price, :session, :mark, :note, :is_call,
       :at, :by, :at, :by)`,
    [{ is_call: 0, ...row }],
  );

/** What the calls of a project cost that ended from the first time on and before the second one, in millionths of a dollar. */
export const spentIn = (database, { project, from, to }) =>
  database.get(
    `SELECT coalesce(sum(cost), 0) AS spent FROM usage
     WHERE project_id = ? AND ended_at >= ? AND ended_at < ? AND is_call = 1`,
    [project, from, to],
  ).spent;

export const hasMark = (database, project, mark) =>
  database.get('SELECT 1 FROM usage WHERE project_id = ? AND mark = ?', [project, mark]) !== undefined;

/** The newest entry of a person for one outcome of a run, or undefined. */
export const lastOfPerson = (database, { project, person, run, outcome }) =>
  database.get(
    `SELECT ended_at, session FROM usage
     WHERE project_id = ? AND created_by = ? AND run_number = ? AND use_case = ?
     ORDER BY ended_at DESC, id DESC LIMIT 1`,
    [project, person, run, outcome],
  );

/** What the token log brought: every entry that no person caused and that is not from a run. */
export const loadedEntries = (database, project) =>
  database.all('SELECT * FROM usage WHERE project_id = ? AND created_by IS NULL AND run_number IS NULL', [project]);

/** Every row of a project. Only org_id: the other columns say who caused what. */
export const changeOrganization = (transaction, { project, org }) =>
  transaction.run('UPDATE usage SET org_id = :org WHERE project_id = :project', [{ project, org }]);

/* ---- Sums. In all of these cost is null when no entry has a price, and priced says how many have one ---- */
/** The entries of a project in groups: [{ run_number, stage, source, entries, tokens, cost, priced }]. */
export const groupsOfProject = (database, project) =>
  database.all(
    `SELECT run_number, stage, source, count(*) AS entries, sum(input + cache_write + cache_read + output) AS tokens,
       sum(cost) AS cost, count(cost) AS priced
     FROM usage WHERE project_id = ? GROUP BY run_number, stage, source ORDER BY run_number DESC, stage`,
    [project],
  );

export const groupsOfRun = (database, project, run) =>
  database.all(
    `SELECT source, count(*) AS entries, sum(input + cache_write + cache_read + output) AS tokens,
       sum(cost) AS cost, count(cost) AS priced
     FROM usage WHERE project_id = ? AND run_number = ? GROUP BY source`,
    [project, run],
  );

/** The "+" keeps SQLite from an index: it would look up every row of the table one by one, which takes four times as long. */
export const groupsOfAll = (database) =>
  database.all(
    `SELECT project_id, source, count(*) AS entries, sum(input + cache_write + cache_read + output) AS tokens,
       sum(cost) AS cost, count(cost) AS priced
     FROM usage GROUP BY +project_id, source`,
  );

/**
 * One page, the newest first, with the prices that the cost was calculated with. run: a number, null for "not from a run", or
 * undefined for all. stage, source: undefined for all.
 */
export const listEntries = (database, { project, run, stage, source, limit, offset }) =>
  database.all(
    `SELECT u.*, p.input AS price_input, p.output AS price_output
     FROM usage u LEFT JOIN model_price p ON p.id = u.price_id
     WHERE u.project_id = :project AND (:anyRun = 1 OR u.run_number IS :run) AND (:stage IS NULL OR u.stage = :stage)
       AND (:source IS NULL OR u.source = :source)
     ORDER BY u.ended_at DESC, u.id DESC LIMIT :limit OFFSET :offset`,
    [
      {
        ...{ project, anyRun: run === undefined ? 1 : 0, run: run ?? null },
        ...{ stage: stage ?? null, source: source ?? null, limit, offset },
      },
    ],
  );

/** For a publish: the entries of these runs and those without a run, by their end. runs: numbers. */
export const entriesOfRuns = (database, project, runs) =>
  database.all(
    `SELECT * FROM usage
     WHERE project_id = ? AND (run_number IS NULL OR run_number IN (SELECT value FROM json_each(?)))
     ORDER BY ended_at, id`,
    [project, JSON.stringify(runs)],
  );

/* ---- The nightly look ---- */
/** Every id that leads to another module, of active rows: [{ table, column, id, rows }]. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS MATERIALIZED (
       SELECT 'usage' AS name, org_id, project_id, created_by, changed_by, count(*) AS rows FROM usage
         WHERE is_active = 1 GROUP BY org_id, project_id, created_by, changed_by
       UNION ALL SELECT 'language_model', org_id, NULL, created_by, changed_by, count(*) FROM language_model
         GROUP BY org_id, created_by, changed_by
       UNION ALL SELECT 'model_price', org_id, NULL, created_by, changed_by, count(*) FROM model_price
         WHERE is_active = 1 GROUP BY org_id, created_by, changed_by
     ), ids AS (
       SELECT name, 'org_id' AS part, org_id AS id, rows FROM used
       UNION ALL SELECT name, 'project_id', project_id, rows FROM used
       UNION ALL SELECT name, 'created_by', created_by, rows FROM used
       UNION ALL SELECT name, 'changed_by', changed_by, rows FROM used
     )
     SELECT name AS "table", part AS "column", id, sum(rows) AS rows FROM ids WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/** The runs that entries name: [{ project_id, run_number, rows }]. */
export const runsNamed = (database) =>
  database.all(
    `SELECT project_id, run_number, count(*) AS rows FROM usage WHERE is_active = 1 AND run_number IS NOT NULL
     GROUP BY project_id, run_number`,
  );

/** Active rows whose price or model does not exist. */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'model_price' AS name, 'model_id' AS part FROM model_price
         WHERE is_active = 1 AND model_id NOT IN (SELECT id FROM language_model)
       UNION ALL SELECT 'usage', 'price_id' FROM usage
         WHERE is_active = 1 AND price_id NOT IN (SELECT id FROM model_price)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );
