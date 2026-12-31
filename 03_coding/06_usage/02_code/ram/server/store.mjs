/** The only statements that change usage in RAM: everything of a project goes, and comes again (RULE-DSH-03). */
export const removeAll = (transaction, project) =>
  transaction.run('DELETE FROM published_usage WHERE project_id = ?', [project]);

/** In the order of the statement and not by name, which takes three times as long: a project can have thousands of entries. */
export const add = (transaction, row) =>
  transaction.run(
    `INSERT INTO published_usage (
       org_id, project_id, position, other_runs, entries, without_price, run_number, stage, activity_text, use_case,
       started_at, ended_at, model, source, tokens, cost, session, created_at, changed_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ...[row.org, row.project, row.position, row.other_runs, row.entries, row.without_price, row.run_number],
      ...[row.stage, row.text, row.use_case, row.from, row.to, row.model, row.source, row.tokens, row.cost],
      ...[row.session, row.at, row.at],
    ],
  );

export const changeOrganization = (transaction, { project, org, at }) =>
  transaction.run('UPDATE published_usage SET org_id = :org, changed_at = :at WHERE project_id = :project', [
    { project, org, at },
  ]);

/** The usage of a project in groups: [{ stage, use_case, other_runs, source, entries, tokens, cost, priced }]. */
export const groupsOf = (database, project) =>
  database.all(
    `SELECT stage, use_case, other_runs, source, sum(entries) AS entries, sum(tokens) AS tokens, sum(cost) AS cost,
       sum(entries - without_price) AS priced
     FROM published_usage WHERE project_id = ? GROUP BY stage, use_case, other_runs, source ORDER BY stage`,
    [project],
  );

export const countSessions = (database, project) =>
  database.get('SELECT count(DISTINCT session) AS sessions FROM published_usage WHERE project_id = ?', [project])
    .sessions;

/** One page, the newest first: [{ session, started_at, ended_at, run_number }]. */
export const listSessions = (database, { project, limit, offset }) =>
  database.all(
    `SELECT session, min(started_at) AS started_at, max(ended_at) AS ended_at, min(run_number) AS run_number
     FROM published_usage WHERE project_id = ? AND session IS NOT NULL
     GROUP BY session ORDER BY ended_at DESC, session DESC LIMIT ? OFFSET ?`,
    [project, limit, offset],
  );

/** The entries of these sessions, in the order of the file. */
export const entriesOf = (database, project, sessions) =>
  database.all(
    `SELECT session, use_case, activity_text, model, source, entries, tokens, cost, without_price
     FROM published_usage WHERE project_id = ? AND session IN (SELECT value FROM json_each(?)) ORDER BY position`,
    [project, JSON.stringify(sessions)],
  );

/** For the nightly look: [{ org_id, project_id, rows }]. */
export const places = (database) =>
  database.all(
    `SELECT org_id, project_id, count(*) AS rows FROM published_usage WHERE is_active = 1 GROUP BY org_id, project_id`,
  );
