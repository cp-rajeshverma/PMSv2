// Reads and writes the rows of 01_project, and decides nothing.
export const findByCode = (database, code) => database.get('SELECT id, org_id FROM project WHERE code = ?', [code]);

/** Its code, and the title of the current revision. */
export const findById = (database, id) =>
  database.get(
    `SELECT p.code, r.title FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     WHERE p.id = ?`,
    [id],
  );

/** With its current revision. */
export const findProject = (database, code) =>
  database.get(
    `SELECT p.id, p.org_id, p.code, p.status, p.revision, p.version, r.title, r.description, r.customer_id,
       r.primary_domain, r.other_domain, r.secondary_domain, r.other_sub_domains, r.compliance_owner,
       r.repository_folder, r.output_folder, r.folders_passed_at, r.approved_at, r.changed_at, r.changed_by
     FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     WHERE p.code = ?`,
    [code],
  );

export const hasTitle = (database, key) =>
  database.get('SELECT 1 FROM project WHERE title_key = ?', [key]) !== undefined;

export const addProject = (transaction, { org, code, titleKey, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO project (org_id, code, title_key, status, created_at, created_by, changed_at, changed_by)
       VALUES (:org, :code, :titleKey, 'draft', :at, :by, :at, :by)`,
      [{ org, code, titleKey, at, by }],
    ).lastInsertRowid,
  );

export const addRevision = (transaction, values) =>
  transaction.run(
    `INSERT INTO project_revision (
       org_id, project_id, number, title, description, customer_id, compliance_owner,
       created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :project, :number, :title, :description, :customer, :owner, :at, :by, :at, :by)`,
    [values],
  );

/** Every id in active rows that leads to another module: [{ table, column, id, rows }]. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS (
       SELECT 'project' AS name, org_id, created_by, changed_by FROM project
       UNION ALL SELECT 'project_revision', org_id, created_by, changed_by FROM project_revision WHERE is_active = 1
       UNION ALL SELECT 'project_choice', org_id, created_by, changed_by FROM project_choice WHERE is_active = 1
       UNION ALL SELECT 'project_approval', org_id, created_by, changed_by FROM project_approval WHERE is_active = 1
     ), ids AS (
       SELECT name, 'org_id' AS part, org_id AS id FROM used
       UNION ALL SELECT name, 'created_by', created_by FROM used
       UNION ALL SELECT name, 'changed_by', changed_by FROM used
       UNION ALL SELECT 'project_revision', 'customer_id', customer_id FROM project_revision WHERE is_active = 1
     )
     SELECT name AS "table", part AS "column", id, count(*) AS rows FROM ids WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/** Active rows whose project or revision does not exist, and projects without their current revision (S04-2). */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'project' AS name, 'revision' AS part FROM project p
         WHERE NOT EXISTS (SELECT 1 FROM project_revision r WHERE r.project_id = p.id AND r.number = p.revision)
       UNION ALL SELECT 'project_revision', 'project_id' FROM project_revision
         WHERE is_active = 1 AND project_id NOT IN (SELECT id FROM project)
       UNION ALL SELECT 'project_choice', 'revision_id' FROM project_choice
         WHERE is_active = 1 AND revision_id NOT IN (SELECT id FROM project_revision)
       UNION ALL SELECT 'project_approval', 'project_id' FROM project_approval
         WHERE is_active = 1 AND project_id NOT IN (SELECT id FROM project)
       UNION ALL SELECT 'project_approval', 'revision_id' FROM project_approval
         WHERE is_active = 1 AND revision_id NOT IN (SELECT id FROM project_revision)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );
