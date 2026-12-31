/* ---- Projects ---- */
export const allProjects = (database) =>
  database.all(`SELECT id, org_id, code, title, is_active FROM project ORDER BY id`);
export const findProject = (database, code) =>
  database.get('SELECT id, org_id, code, title, is_active FROM project WHERE code = ?', [code]);
export const findById = (database, id) => database.get('SELECT code, title, is_active FROM project WHERE id = ?', [id]);
export const idsOfCustomer = (database, organization) =>
  database.all('SELECT id FROM project WHERE org_id = ? ORDER BY id', [organization]).map(({ id }) => id);

export const addProject = (transaction, { org, code, title, at }) =>
  transaction.run(
    `INSERT INTO project (org_id, code, title, created_at, changed_at) VALUES (:org, :code, :title, :at, :at)`,
    [{ org, code, title, at }],
  );
export const updateProject = (transaction, { id, org, title, isActive, at }) =>
  transaction.run(
    'UPDATE project SET org_id = :org, title = :title, is_active = :isActive, changed_at = :at WHERE id = :id',
    [{ id, org, title, isActive, at }],
  );

/* ---- The publish that is shown ---- */
export const findPublish = (database, project) =>
  database.get('SELECT * FROM published_run WHERE project_id = ?', [project]);
/** The ids of the projects with something published. */
export const publishedProjects = (database) =>
  database.all('SELECT project_id FROM published_run').map(({ project_id }) => project_id);

/** row: { org, project, sequence, published_at, published_by, run_number, purpose, run_started_at, at }. */
export const savePublish = (transaction, row) =>
  transaction.run(
    `INSERT INTO published_run (
       org_id, project_id, sequence, published_at, published_by, run_number, purpose, run_started_at, created_at, changed_at
     ) VALUES (
       :org, :project, :sequence, :published_at, :published_by, :run_number, :purpose, :run_started_at, :at, :at
     ) ON CONFLICT (project_id) DO UPDATE SET
       org_id = excluded.org_id, sequence = excluded.sequence, published_at = excluded.published_at,
       published_by = excluded.published_by, run_number = excluded.run_number, purpose = excluded.purpose,
       run_started_at = excluded.run_started_at, changed_at = excluded.changed_at`,
    [row],
  );
export const changeOrganization = (transaction, { project, org, at }) =>
  transaction.run('UPDATE published_run SET org_id = :org, changed_at = :at WHERE project_id = :project', [
    { project, org, at },
  ]);

/* ---- The nightly look ---- */
/** The organizations of active rows: [{ table, id, rows }]. */
export const organizations = (database) =>
  database.all(
    `SELECT 'project' AS "table", org_id AS id, count(*) AS rows FROM project WHERE is_active = 1 GROUP BY org_id
     UNION ALL SELECT 'published_run', org_id, count(*) FROM published_run WHERE is_active = 1 GROUP BY org_id`,
  );
/** How many publishes belong to no project. */
export const lostPublishes = (database) =>
  database.get(
    'SELECT count(*) AS rows FROM published_run WHERE is_active = 1 AND project_id NOT IN (SELECT id FROM project)',
  ).rows;
