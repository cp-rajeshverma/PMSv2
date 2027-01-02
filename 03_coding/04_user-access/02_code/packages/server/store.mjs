/** The session of an active user who has signed up. */
export const findSession = (database, { hash, endsAfter, usedAfter, usedBefore }) =>
  database.get(
    `SELECT s.id AS session, s.last_used_at, u.id, u.code, u.name, u.org_id
     FROM user_session s JOIN user u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.is_active = 1 AND s.expires_at > ? AND s.last_used_at > ? AND s.last_used_at <= ?
       AND u.is_active = 1 AND u.password_hash IS NOT NULL`,
    [hash, endsAfter, usedAfter, usedBefore],
  );

export const noteUse = (transaction, { session, at, by }) =>
  transaction.run(
    'UPDATE user_session SET last_used_at = :at, changed_at = :at, changed_by = :by WHERE id = :session',
    [{ session, at, by }],
  );

/**
 * The roles of a user that count, in their order, each with "allowed": it may use this feature.
 * project: { id, org_id }, or undefined for the roles in all projects. A role counts only where its scope says.
 */
export const rolesThatCount = (database, { user, feature, project }) =>
  database.all(
    `SELECT r.code, r.name, EXISTS (
       SELECT 1 FROM role_feature_map a JOIN feature f ON f.id = a.feature_id
       WHERE a.role_id = r.id AND a.is_active = 1 AND f.is_active = 1 AND f.code = :feature
     ) AS allowed
     FROM user_role_map m JOIN role r ON r.id = m.role_id
     WHERE m.user_id = :user AND m.is_active = 1 AND r.is_active = 1 AND (
       (r.scope = 'platform' AND m.project_id IS NULL)
       OR (r.scope = 'organization' AND m.project_id IS NULL AND (:everywhere = 1 OR :customer = :employer))
       OR (r.scope = 'project' AND (m.project_id = :project OR (:everywhere = 1 AND m.project_id IS NOT NULL)))
     )
     ORDER BY r.sort_order`,
    [
      {
        user: user.id,
        everywhere: project ? 0 : 1,
        employer: user.org_id,
        feature,
        project: project?.id ?? null,
        customer: project?.org_id ?? null,
      },
    ],
  );

/** Where a user has a role with this feature, once for each place: [{ scope, project_id: null for everywhere }]. */
export const placesWith = (database, { user, feature }) =>
  database.all(
    `SELECT DISTINCT r.scope, m.project_id FROM user_role_map m JOIN role r ON r.id = m.role_id
     JOIN role_feature_map a ON a.role_id = r.id JOIN feature f ON f.id = a.feature_id
     WHERE m.user_id = ? AND f.code = ? AND m.is_active = 1 AND r.is_active = 1 AND a.is_active = 1 AND f.is_active = 1
       AND (r.scope = 'project') = (m.project_id IS NOT NULL)`,
    [user, feature],
  );

export const rolesWith = (database, feature) =>
  database.all(
    `SELECT r.code, r.name, r.scope FROM feature f
     JOIN role_feature_map a ON a.feature_id = f.id JOIN role r ON r.id = a.role_id
     WHERE f.code = ? AND f.is_active = 1 AND a.is_active = 1 AND r.is_active = 1
     ORDER BY r.sort_order`,
    [feature],
  );

export const addSession = (transaction, { org, user, hash, expires, at }) =>
  Number(
    transaction.run(
      `INSERT INTO user_session (
         org_id, user_id, token_hash, last_used_at, expires_at, created_at, created_by, changed_at, changed_by
       ) VALUES (:org, :user, :hash, :at, :expires, :at, :user, :at, :user)`,
      [{ org, user, hash, expires, at }],
    ).lastInsertRowid,
  );

export const endSession = (transaction, { hash, at }) =>
  transaction.run(
    `UPDATE user_session SET is_active = 0, changed_at = :at, changed_by = user_id
     WHERE token_hash = :hash AND is_active = 1`,
    [{ hash, at }],
  );

/** All of a user. except: the one that goes on, or null. */
export const endSessions = (transaction, { user, except, at, by }) =>
  transaction.run(
    `UPDATE user_session SET is_active = 0, changed_at = :at, changed_by = :by
     WHERE user_id = :user AND is_active = 1 AND id IS NOT :except`,
    [{ user, except, at, by }],
  );

export const openSessions = (database, { user, endsAfter, usedAfter, usedBefore }) =>
  database.all(
    `SELECT id, created_at, expires_at FROM user_session
     WHERE user_id = ? AND is_active = 1 AND expires_at > ? AND last_used_at > ? AND last_used_at <= ?
     ORDER BY created_at DESC, id DESC`,
    [user, endsAfter, usedAfter, usedBefore],
  );

export const removeSessions = (transaction, { endsAfter, usedAfter }) =>
  transaction.run('DELETE FROM user_session WHERE is_active = 0 OR expires_at <= ? OR last_used_at <= ?', [
    endsAfter,
    usedAfter,
  ]);

/** after: older ones do not count any more. */
export const findAttempts = (database, { hash, after }) =>
  database.get('SELECT failed_count, locked_until FROM sign_in_attempt WHERE email_hash = ? AND changed_at > ?', [
    hash,
    after,
  ]);

export const saveAttempts = (transaction, { org, hash, count, until, at }) =>
  transaction.run(
    `INSERT INTO sign_in_attempt (org_id, email_hash, failed_count, locked_until, created_at, changed_at)
     VALUES (:org, :hash, :count, :until, :at, :at)
     ON CONFLICT (email_hash) DO UPDATE SET failed_count = :count, locked_until = :until, changed_at = :at, changed_by = NULL`,
    [{ org, hash, count, until, at }],
  );

export const forgetAttempts = (transaction, { hash, at, by }) =>
  transaction.run(
    `UPDATE sign_in_attempt SET failed_count = 0, locked_until = NULL, changed_at = :at, changed_by = :by
     WHERE email_hash = :hash`,
    [{ hash, at, by }],
  );

export const removeAttempts = (transaction, until) =>
  transaction.run('DELETE FROM sign_in_attempt WHERE changed_at <= ?', [until]);

/** Without a new version: a page that shows this user is not out of date. */
export const noteSignIn = (transaction, { user, at }) =>
  transaction.run('UPDATE user SET last_sign_in_at = :at, changed_at = :at, changed_by = :user WHERE id = :user', [
    { user, at },
  ]);

export const findAccount = (database, id) =>
  database.get(
    `SELECT u.id, u.org_id, u.code, u.name, u.email, o.code AS org_code, o.name AS org_name, o.is_platform_owner
     FROM user u JOIN organization o ON o.id = u.org_id WHERE u.id = ?`,
    [id],
  );

export const rolesOfUser = (database, user) =>
  database.all(
    `SELECT m.project_id, r.code, r.name, r.scope FROM user_role_map m JOIN role r ON r.id = m.role_id
     WHERE m.user_id = ? AND m.is_active = 1 AND r.is_active = 1 ORDER BY r.sort_order`,
    [user],
  );

/** Active rows whose id of another table exists nowhere (S04-2). */
export const lostRows = (database) =>
  database.all(
    `WITH used AS (
       SELECT 'organization' AS name, org_id, created_by, changed_by FROM organization WHERE is_active = 1
       UNION ALL SELECT 'user', org_id, created_by, changed_by FROM user WHERE is_active = 1
       UNION ALL SELECT 'role', org_id, created_by, changed_by FROM role WHERE is_active = 1
       UNION ALL SELECT 'feature', org_id, created_by, changed_by FROM feature WHERE is_active = 1
       UNION ALL SELECT 'role_feature_map', org_id, created_by, changed_by FROM role_feature_map WHERE is_active = 1
       UNION ALL SELECT 'user_role_map', org_id, created_by, changed_by FROM user_role_map WHERE is_active = 1
       UNION ALL SELECT 'user_session', org_id, created_by, changed_by FROM user_session WHERE is_active = 1
       UNION ALL SELECT 'user_token', org_id, created_by, changed_by FROM user_token WHERE is_active = 1
       UNION ALL SELECT 'sign_in_attempt', org_id, created_by, changed_by FROM sign_in_attempt WHERE is_active = 1
     ), lost AS (
       SELECT name, 'org_id' AS part FROM used WHERE org_id NOT IN (SELECT id FROM organization)
       UNION ALL SELECT name, 'created_by' FROM used WHERE created_by NOT IN (SELECT id FROM user)
       UNION ALL SELECT name, 'changed_by' FROM used WHERE changed_by NOT IN (SELECT id FROM user)
       UNION ALL SELECT 'user_role_map', 'user_id' FROM user_role_map
         WHERE is_active = 1 AND user_id NOT IN (SELECT id FROM user)
       UNION ALL SELECT 'user_role_map', 'role_id' FROM user_role_map
         WHERE is_active = 1 AND role_id NOT IN (SELECT id FROM role)
       UNION ALL SELECT 'role_feature_map', 'role_id' FROM role_feature_map
         WHERE is_active = 1 AND role_id NOT IN (SELECT id FROM role)
       UNION ALL SELECT 'role_feature_map', 'feature_id' FROM role_feature_map
         WHERE is_active = 1 AND feature_id NOT IN (SELECT id FROM feature)
       UNION ALL SELECT 'user_session', 'user_id' FROM user_session
         WHERE is_active = 1 AND user_id NOT IN (SELECT id FROM user)
       UNION ALL SELECT 'user_token', 'user_id' FROM user_token
         WHERE is_active = 1 AND user_id NOT IN (SELECT id FROM user)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );

/** The same for projects, which another module has. exists(id): whether it has this one. */
export const lostProjects = (database, exists) => {
  const used = database.all(
    `SELECT project_id, count(*) AS rows FROM user_role_map
     WHERE is_active = 1 AND project_id IS NOT NULL GROUP BY project_id`,
  );
  const rows = used.filter(({ project_id }) => !exists(project_id)).reduce((sum, one) => sum + one.rows, 0);
  return rows === 0 ? [] : [{ table: 'user_role_map', column: 'project_id', rows }];
};

/** The roles that a feature has in the map, also while the feature or a role is switched off. */
export const rolesInMap = (database, feature) =>
  database
    .all(
      `SELECT r.code FROM role_feature_map a JOIN feature f ON f.id = a.feature_id JOIN role r ON r.id = a.role_id
       WHERE f.code = ? AND a.is_active = 1`,
      [feature],
    )
    .map(({ code }) => code);

export const findOwner = (database) => database.get('SELECT id, name FROM organization WHERE is_platform_owner = 1');

export const allOrganizations = (database) => database.all('SELECT id, code, name FROM organization ORDER BY id');

export const findOrganization = (database, id) =>
  database.get('SELECT id, name, is_platform_owner FROM organization WHERE id = ?', [id]);

export const allRoles = (database) => database.all('SELECT code, name, scope, is_reviewer, sort_order FROM role');

export const addRole = (transaction, { code, name, scope, isReviewer, order, org, at, by }) =>
  transaction.run(
    `INSERT INTO role (org_id, code, name, scope, is_reviewer, sort_order, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :code, :name, :scope, :reviewer, :order, :at, :by, :at, :by)`,
    [{ code, name, scope, reviewer: isReviewer ? 1 : 0, order, org, at, by }],
  );

export const updateRole = (transaction, { code, name, scope, isReviewer, order, at, by }) =>
  transaction.run(
    `UPDATE role SET name = :name, scope = :scope, is_reviewer = :reviewer, sort_order = :order, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE code = :code`,
    [{ code, name, scope, reviewer: isReviewer ? 1 : 0, order, at, by }],
  );

export const allFeatures = (database) =>
  database.all('SELECT code, name, module, is_locked, is_active FROM feature ORDER BY id');

export const addFeature = (transaction, { code, name, module, locked, org, at, by }) =>
  transaction.run(
    `INSERT INTO feature (org_id, code, name, module, is_locked, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :code, :name, :module, :locked, :at, :by, :at, :by)`,
    [{ code, name, module, locked: locked ? 1 : 0, org, at, by }],
  );

/** Also switches it on again, if this build has it again. */
export const updateFeature = (transaction, { code, name, module, locked, at, by }) =>
  transaction.run(
    `UPDATE feature SET name = :name, module = :module, is_locked = :locked, is_active = 1, changed_at = :at, changed_by = :by
     WHERE code = :code`,
    [{ code, name, module, locked: locked ? 1 : 0, at, by }],
  );

export const switchFeatureOff = (transaction, { code, at, by }) =>
  transaction.run('UPDATE feature SET is_active = 0, changed_at = :at, changed_by = :by WHERE code = :code', [
    { code, at, by },
  ]);

/** One row for each pair. A row that was switched off is switched on again. */
export const allow = (transaction, { feature, role, org, at, by }) =>
  transaction.run(
    `INSERT INTO role_feature_map (org_id, role_id, feature_id, created_at, created_by, changed_at, changed_by)
     SELECT :org, r.id, f.id, :at, :by, :at, :by FROM role r CROSS JOIN feature f WHERE r.code = :role AND f.code = :feature
     ON CONFLICT (role_id, feature_id) DO UPDATE SET is_active = 1, changed_at = :at, changed_by = :by`,
    [{ feature, role, org, at, by }],
  );

export const disallow = (transaction, { feature, role, at, by }) =>
  transaction.run(
    `UPDATE role_feature_map SET is_active = 0, changed_at = :at, changed_by = :by
     WHERE role_id = (SELECT id FROM role WHERE code = :role) AND feature_id = (SELECT id FROM feature WHERE code = :feature)`,
    [{ feature, role, at, by }],
  );

/** An organization belongs to itself. The own one has no onboarding. */
export const addOrganization = (transaction, { name, code, isOwner, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO organization (
         id, org_id, code, name, is_platform_owner, onboarded_at, created_at, created_by, changed_at, changed_by
       ) SELECT n, n, :code, :name, :owner, :onboarded, :at, :by, :at, :by FROM (SELECT coalesce(max(id), 0) + 1 AS n FROM organization)`,
      [{ name, code, owner: isOwner ? 1 : 0, onboarded: isOwner ? at : null, at, by }],
    ).lastInsertRowid,
  );

export const findUserByEmail = (database, email) =>
  database.get('SELECT id, org_id, name, password_hash, is_active FROM user WHERE email = ?', [email]);

export const findUser = (database, id) =>
  database.get('SELECT id, org_id, name, email, password_hash, is_active FROM user WHERE id = ?', [id]);

/** The status and the name of the user can change, so a page that shows them is out of date (AD-9).
 * name: null keeps it. */
export const savePassword = (transaction, { user, hash, name, at, by }) =>
  transaction.run(
    `UPDATE user SET password_hash = :hash, name = coalesce(:name, name), version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :user`,
    [{ user, hash, name, at, by }],
  );

export const hasUserCode = (transaction, code) =>
  transaction.get('SELECT 1 FROM user WHERE code = ?', [code]) !== undefined;

export const addUser = (transaction, { org, code, name, email, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO user (org_id, code, name, email, created_at, created_by, changed_at, changed_by)
       VALUES (:org, :code, :name, :email, :at, :by, :at, :by)`,
      [{ org, code, name, email, at, by }],
    ).lastInsertRowid,
  );

/** After a change of roles, so that a page which is open does not save over it (AD-9). */
export const raiseVersion = (transaction, { user, at, by }) =>
  transaction.run('UPDATE user SET version = version + 1, changed_at = :at, changed_by = :by WHERE id = :user', [
    { user, at, by },
  ]);

/** Also those who have not signed up yet. */
export const activeAdmins = (database) =>
  database
    .all(
      `SELECT u.id FROM user u JOIN user_role_map m ON m.user_id = u.id JOIN role r ON r.id = m.role_id
       WHERE r.code = 'platform_admin' AND m.project_id IS NULL AND m.is_active = 1 AND u.is_active = 1`,
    )
    .map(({ id }) => id);

/**
 * project: its id, or null for a role that counts everywhere. One row for each combination, so an earlier one is
 * switched on again. Throws when no such role is in use, because nobody would notice that it is missing.
 */
export function giveRole(transaction, { org, user, role, project, at, by }) {
  const { changes } = transaction.run(
    `INSERT INTO user_role_map (org_id, user_id, role_id, project_id, created_at, created_by, changed_at, changed_by)
     SELECT :org, :user, id, :project, :at, :by, :at, :by FROM role WHERE code = :role AND is_active = 1
     ON CONFLICT (user_id, role_id, coalesce(project_id, 0)) DO UPDATE SET is_active = 1, changed_at = :at, changed_by = :by`,
    [{ org, user, role, project, at, by }],
  );
  if (changes !== 1) throw new Error(`The role ${role} is not in use`);
}

/** Also of people who were invited or are inactive. */
export const hasPeople = (database, project) =>
  database.get('SELECT 1 FROM user_role_map WHERE project_id = ? AND is_active = 1', [project]) !== undefined;

/** The names of everybody who can use a feature because of a role in this project, in alphabetical order. */
export const namesWith = (database, { project, feature }) =>
  database
    .all(
      `SELECT DISTINCT u.id, u.name FROM user_role_map m JOIN user u ON u.id = m.user_id JOIN role r ON r.id = m.role_id
       JOIN role_feature_map a ON a.role_id = r.id JOIN feature f ON f.id = a.feature_id
       WHERE m.project_id = ? AND f.code = ? AND m.is_active = 1 AND u.is_active = 1 AND r.is_active = 1
         AND a.is_active = 1 AND f.is_active = 1
       ORDER BY u.name, u.id`,
      [project, feature],
    )
    .map(({ name }) => name);

/** The reviewer roles of an active user in one project, in their order: [{ role: the code, name }]. */
export const reviewRolesOf = (database, { user, project }) =>
  database.all(
    `SELECT r.code AS role, r.name FROM user_role_map m JOIN role r ON r.id = m.role_id JOIN user u ON u.id = m.user_id
     WHERE m.user_id = ? AND m.project_id = ? AND r.is_reviewer = 1 AND m.is_active = 1 AND r.is_active = 1
       AND u.is_active = 1
     ORDER BY r.sort_order`,
    [user, project],
  );

/** The names of everybody who has one role in this project, in alphabetical order. role: its code. */
export const namesWithRole = (database, { project, role }) =>
  database
    .all(
      `SELECT DISTINCT u.id, u.name FROM user_role_map m JOIN user u ON u.id = m.user_id JOIN role r ON r.id = m.role_id
       WHERE m.project_id = ? AND r.code = ? AND m.is_active = 1 AND u.is_active = 1 AND r.is_active = 1
       ORDER BY u.name, u.id`,
      [project, role],
    )
    .map(({ name }) => name);

/** How many people of other customers have a role in a project. organization: its id, or null: then all customers. */
export const countOtherCustomers = (database, { project, organization }) =>
  database.get(
    `SELECT count(DISTINCT u.id) AS people FROM user_role_map m
     JOIN user u ON u.id = m.user_id JOIN organization o ON o.id = u.org_id
     WHERE m.project_id = :project AND m.is_active = 1 AND o.is_platform_owner = 0 AND u.org_id IS NOT :organization`,
    [{ project, organization }],
  ).people;

/** Ends every open link of a user. */
export const endTokens = (transaction, { user, at, by }) =>
  transaction.run(
    'UPDATE user_token SET is_active = 0, changed_at = :at, changed_by = :by WHERE user_id = :user AND is_active = 1',
    [{ user, at, by }],
  );

/** A link that is shown at once, so nothing has to be sent. */
export const addToken = (transaction, { org, user, purpose, hash, expires, at, by }) =>
  transaction.run(
    `INSERT INTO user_token (
       org_id, user_id, purpose, token_hash, delivery, expires_at, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :user, :purpose, :hash, 'copied', :expires, :at, :by, :at, :by)`,
    [{ org, user, purpose, hash, expires, at, by }],
  );

/** With its user, and the name of who invited them, if that person is active. */
export const findToken = (database, hash) =>
  database.get(
    `SELECT t.id, t.purpose, t.expires_at, t.is_active, u.id AS user_id, u.org_id, u.name, u.email,
       u.is_active AS user_is_active, u.password_hash IS NOT NULL AS has_password, i.name AS invited_by
     FROM user_token t JOIN user u ON u.id = t.user_id
     LEFT JOIN user i ON i.id = u.created_by AND i.is_active = 1
     WHERE t.token_hash = ?`,
    [hash],
  );

export const useToken = (transaction, { token, at, by }) =>
  transaction.run(
    'UPDATE user_token SET is_active = 0, used_at = :at, changed_at = :at, changed_by = :by WHERE id = :token',
    [{ token, at, by }],
  );

/** Links that were used, or have ended, before this time. */
export const removeTokens = (transaction, until) =>
  transaction.run('DELETE FROM user_token WHERE (is_active = 0 AND changed_at <= :until) OR expires_at <= :until', [
    { until },
  ]);
