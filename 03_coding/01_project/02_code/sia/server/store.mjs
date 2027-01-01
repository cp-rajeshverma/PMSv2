// Reads and writes the rows of 01_project, and decides nothing.

/** Which kind of tick each list of the profile is. */
const KINDS = {
  sub_domains: 'sub_domain',
  regions: 'region',
  data_types: 'data_type',
  packs: 'pack',
  packs_removed: 'pack_removed',
};
export const findByCode = (database, code) => database.get('SELECT id, org_id FROM project WHERE code = ?', [code]);

/** Its code, and the title of the current revision. */
export const findById = (database, id) =>
  database.get(
    `SELECT p.code, r.title FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     WHERE p.id = ?`,
    [id],
  );

/** The same for several, with their customer and whether they are active. */
export const overviews = (database, ids) =>
  database.all(
    `SELECT p.id, p.code, p.is_active, r.title, r.customer_id
     FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     WHERE p.id IN (SELECT value FROM json_each(?)) ORDER BY p.id`,
    [JSON.stringify(ids)],
  );

export const idsOfCustomer = (database, org) =>
  database.all('SELECT id FROM project WHERE org_id = ?', [org]).map(({ id }) => id);

/**
 * The first projects in the order in which they were created, archived ones last. ids: 'all', or only these.
 * status: also "archived", or undefined for every one.
 */
export const listProjects = (database, { ids, status, limit }) =>
  database.all(
    `SELECT p.id, p.code, p.status, p.is_active, p.revision, r.title, r.customer_id, r.primary_domain, r.changed_at,
       r.changed_by
     FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     WHERE (:ids IS NULL OR p.id IN (SELECT value FROM json_each(:ids)))
       AND (:status IS NULL OR CASE p.is_active WHEN 0 THEN 'archived' ELSE p.status END = :status)
     ORDER BY p.is_active DESC, p.id LIMIT :limit`,
    [{ ids: asList(ids), status: status ?? null, limit }],
  );

export const countInReview = (database, ids) =>
  database.get(
    `SELECT count(*) AS n FROM project WHERE is_active = 1 AND status = 'in_review'
       AND (:ids IS NULL OR id IN (SELECT value FROM json_each(:ids)))`,
    [{ ids: asList(ids) }],
  ).n;

const asList = (ids) => (ids === 'all' ? null : JSON.stringify(ids));

/**
 * With one revision and the ticks of it, in the order of their ids. number: of the revision, the current one without it.
 * changed_at and changed_by are of the revision. Undefined when there is none.
 */
export function findProject(database, code, number = null) {
  const row = database.get(
    `SELECT p.id, p.org_id, p.code, p.status, p.is_active, p.revision, p.version,
       p.created_by AS project_created_by, r.number, p.changed_at AS project_changed_at, p.changed_by AS project_changed_by, r.created_at, r.title, r.description, r.customer_id,
       r.primary_domain, r.other_domain, r.secondary_domain, r.other_sub_domains, r.compliance_owner,
       r.repository_folder, r.output_folder, r.folders_passed_at, r.repository_problem, r.output_problem,
       r.approved_at, r.changed_at, r.changed_by, r.id AS revision_id
     FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = coalesce(:number, p.revision)
     WHERE p.code = :code`,
    [{ code, number }],
  );
  if (!row) return undefined;
  const ticks = database.all(
    'SELECT kind, value FROM project_choice WHERE revision_id = ? AND is_active = 1 ORDER BY value',
    [row.revision_id],
  );
  const lists = Object.entries(KINDS).map(([name, wanted]) => [
    name,
    ticks.filter(({ kind }) => kind === wanted).map(({ value }) => value),
  ]);
  return { ...row, ...Object.fromEntries(lists) };
}

/** The newest ones first: [{ number, changed_at, changed_by, approved_at }]. */
export const listRevisions = (database, code, limit) =>
  database.all(
    `SELECT r.number, r.changed_at, r.changed_by, r.approved_at
     FROM project_revision r JOIN project p ON p.id = r.project_id WHERE p.code = ? ORDER BY r.number DESC LIMIT ?`,
    [code, limit],
  );

/** The newest step of the approval, of the whole project or of one revision, or undefined. */
export const lastStep = (database, project, revision = null) =>
  database.get(
    `SELECT a.step, a.comment, a.created_at, a.created_by, r.number
     FROM project_approval a JOIN project_revision r ON r.id = a.revision_id
     WHERE a.project_id = :project AND a.is_active = 1 AND (:revision IS NULL OR a.revision_id = :revision)
     ORDER BY a.id DESC LIMIT 1`,
    [{ project, revision }],
  );

export const setStatus = (transaction, { project, status, at, by }) =>
  transaction.run(
    'UPDATE project SET status = :status, version = version + 1, changed_at = :at, changed_by = :by WHERE id = :project',
    [{ project, status, at, by }],
  );

/** isActive: 0 archives, 1 restores. The status stays, so nothing else has to be kept (RULE-PRJ-20). */
export const setActive = (transaction, { project, isActive, at, by }) =>
  transaction.run(
    `UPDATE project SET is_active = :isActive, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :project`,
    [{ project, isActive, at, by }],
  );

/** Every project that was approved once, also archived ones. A project keeps this status for good. */
export const approvedProjects = (database) =>
  database.all(
    `SELECT p.code, p.status, p.is_active, r.title, r.customer_id
     FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     WHERE p.status = 'approved' ORDER BY p.id`,
  );

/** The packs that each project has now, without archived projects: [{ id, title, pack }], a row for each pack. */
export const packsInUse = (database) =>
  database.all(
    `SELECT p.id, r.title, c.value AS pack
     FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision
     JOIN project_choice c ON c.revision_id = r.id AND c.kind = 'pack' AND c.is_active = 1
     WHERE p.is_active = 1 ORDER BY p.id`,
  );

/** Nobody entered anything, so changed_at and changed_by stay. Who approved it is in the step. */
export const approveRevision = (transaction, { revision, at }) =>
  transaction.run('UPDATE project_revision SET approved_at = ? WHERE id = ?', [at, revision]);

export const addStep = (transaction, { org, project, revision, step, comment, at, by }) =>
  transaction.run(
    `INSERT INTO project_approval (
       org_id, project_id, revision_id, step, comment, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :project, :revision, :step, :comment, :at, :by, :at, :by)`,
    [{ org, project, revision, step, comment, at, by }],
  );

/** except: the id of a project that does not count, or null. */
export const hasTitle = (database, key, except = null) =>
  database.get('SELECT 1 FROM project WHERE title_key = ? AND id IS NOT ?', [key, except]) !== undefined;

/**
 * The folders of all projects except one, also of archived ones: { id, org_id, repository_folder, output_folder }. After the first
 * approval SIA may have written in the folders of every revision, so earlier ones count too then.
 */
export const foldersInUse = (database, except = null) =>
  database.all(
    `SELECT DISTINCT p.id, p.org_id, r.repository_folder, r.output_folder
     FROM project p JOIN project_revision r ON r.project_id = p.id
     WHERE p.id IS NOT ? AND (r.repository_folder <> '' OR r.output_folder <> '')
       AND (r.number = p.revision OR r.number >= (
         SELECT min(a.number) FROM project_revision a WHERE a.project_id = p.id AND a.approved_at IS NOT NULL))`,
    [except],
  );

export const addProject = (transaction, { org, code, titleKey, repositoryKey, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO project (
         org_id, code, title_key, repository_key, status, created_at, created_by, changed_at, changed_by
       ) VALUES (:org, :code, :titleKey, :repositoryKey, 'draft', :at, :by, :at, :by)`,
      [{ org, code, titleKey, repositoryKey, at, by }],
    ).lastInsertRowid,
  );

export const addRevision = (transaction, values) =>
  transaction.run(
    `INSERT INTO project_revision (
       org_id, project_id, number, title, description, customer_id, primary_domain, other_domain, secondary_domain,
       other_sub_domains, compliance_owner, repository_folder, output_folder, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :project, :number, :title, :description, :customer, :primary, :otherDomain, :secondary,
       :otherSubDomains, :owner, :repository, :output, :at, :by, :at, :by)`,
    [values],
  );

/** The next revision with every column of an earlier one, except that it is not approved. Ticks are rows of their own, see saveTicks. */
export const copyRevision = (transaction, { project, from, to, at, by }) =>
  transaction.run(
    `INSERT INTO project_revision (
       org_id, project_id, number, title, description, customer_id, primary_domain, other_domain, secondary_domain,
       other_sub_domains, compliance_owner, repository_folder, output_folder, folders_passed_at, repository_problem,
       output_problem, created_at, created_by, changed_at, changed_by
     ) SELECT org_id, project_id, :to, title, description, customer_id, primary_domain, other_domain, secondary_domain,
         other_sub_domains, compliance_owner, repository_folder, output_folder, folders_passed_at, repository_problem,
         output_problem, :at, :by, :at, :by
       FROM project_revision WHERE project_id = :project AND number = :from`,
    [{ project, from, to, at, by }],
  );

export const updateRevision = (transaction, values) =>
  transaction.run(
    `UPDATE project_revision SET title = :title, description = :description, customer_id = :customer,
       primary_domain = :primary, other_domain = :otherDomain, secondary_domain = :secondary,
       other_sub_domains = :otherSubDomains, compliance_owner = :owner, changed_at = :at, changed_by = :by
     WHERE project_id = :project AND number = :number`,
    [values],
  );

/**
 * Makes these the ticks of one revision. lists: { regions: ids, ... }, as in the profile. Only rows that differ change: a
 * tick that is taken away stays as a row that does not count. A new revision has none yet, so it gets rows of its own.
 */
export function saveTicks(transaction, { project, number, lists, at, by }) {
  const { id: revision, org_id: org } = transaction.get(
    'SELECT id, org_id FROM project_revision WHERE project_id = ? AND number = ?',
    [project, number],
  );
  const rows = transaction.all('SELECT id, kind, value, is_active FROM project_choice WHERE revision_id = ?', [
    revision,
  ]);
  for (const [name, kind] of Object.entries(KINDS)) {
    const known = new Map(rows.filter((row) => row.kind === kind).map((row) => [row.value, row]));
    for (const value of lists[name].filter((one) => !known.has(one)))
      transaction.run(
        `INSERT INTO project_choice (org_id, revision_id, kind, value, created_at, created_by, changed_at, changed_by)
         VALUES (:org, :revision, :kind, :value, :at, :by, :at, :by)`,
        [{ org, revision, kind, value, at, by }],
      );
    for (const { id, value, is_active } of known.values()) {
      const wanted = Number(lists[name].includes(value));
      if (wanted !== is_active)
        transaction.run('UPDATE project_choice SET is_active = ?, changed_at = ?, changed_by = ? WHERE id = ?', [
          wanted,
          at,
          by,
          id,
        ]);
    }
  }
}

/** Other folders. passedAt: when they passed the check already, otherwise null. */
export const updateFolders = (transaction, { project, number, repository, output, repositoryKey, passedAt }) => {
  transaction.run(
    `UPDATE project_revision SET repository_folder = :repository, output_folder = :output, folders_passed_at = :passedAt,
       repository_problem = NULL, output_problem = NULL
     WHERE project_id = :project AND number = :number`,
    [{ project, number, repository, output, passedAt }],
  );
  transaction.run('UPDATE project SET repository_key = ? WHERE id = ?', [repositoryKey, project]);
};

/**
 * How the check ended after a save. Gives false when the project has other folders by now, or when they are approved.
 * Nobody entered this, so changed_at, changed_by and the version stay: a page that is open can still save.
 */
export const setFolderCheck = (transaction, { project, number, repository, output, passedAt, problems }) =>
  transaction.run(
    `UPDATE project_revision SET folders_passed_at = :passedAt, repository_problem = :ofRepository, output_problem = :ofOutput
     WHERE project_id = :project AND number = :number AND approved_at IS NULL
       AND repository_folder = :repository AND output_folder = :output`,
    [
      {
        ...{ project, number, repository, output, passedAt },
        ...{ ofRepository: problems.repository, ofOutput: problems.output },
      },
    ],
  ).changes > 0;

export const updateProject = (transaction, { project, titleKey, number, at, by }) =>
  transaction.run(
    `UPDATE project SET title_key = :titleKey, revision = :number, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :project`,
    [{ project, titleKey, number, at, by }],
  );

/**
 * Gives a project, and everything in it, to another organization. Only org_id: the other columns say who entered what,
 * and an approved revision keeps them, also the customer of that time (RULE-PRJ-17).
 */
export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE project SET org_id = :org WHERE id = :project', values);
  transaction.run('UPDATE project_revision SET org_id = :org WHERE project_id = :project', values);
  transaction.run('UPDATE project_approval SET org_id = :org WHERE project_id = :project', values);
  transaction.run(
    `UPDATE project_choice SET org_id = :org
     WHERE revision_id IN (SELECT id FROM project_revision WHERE project_id = :project)`,
    values,
  );
}

/** Every id of the library in active rows: [{ table, column, field: as in the profile, id, rows }]. */
export function idsOfLibrary(database) {
  const fields = Object.fromEntries(Object.entries(KINDS).map(([name, kind]) => [kind, name]));
  const rows = database.all(
    `WITH used AS (
       SELECT 'project_revision' AS name, 'primary_domain' AS part, 'primary_domain' AS kind, primary_domain AS id,
         project_id AS project FROM project_revision WHERE is_active = 1
       UNION ALL SELECT 'project_revision', 'secondary_domain', 'secondary_domain', secondary_domain, project_id
         FROM project_revision WHERE is_active = 1
       UNION ALL SELECT 'project_choice', 'value', c.kind, c.value, r.project_id
         FROM project_choice c LEFT JOIN project_revision r ON r.id = c.revision_id WHERE c.is_active = 1
     )
     SELECT name AS "table", part AS "column", kind, id, project, count(*) AS rows FROM used WHERE id IS NOT NULL
     GROUP BY name, part, kind, id, project ORDER BY name DESC, part, kind, id, project`,
  );
  return rows.map(({ kind, ...row }) => ({ ...row, field: fields[kind] ?? kind }));
}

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
