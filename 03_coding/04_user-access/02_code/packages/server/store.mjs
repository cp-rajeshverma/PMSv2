/** The session of an active user who has signed up. Both times are the latest at which it would have ended. */
export const findSession = (database, { hash, endsAfter, usedAfter }) =>
  database.get(
    `SELECT s.id AS session, s.last_used_at, u.id, u.name, u.org_id
     FROM user_session s JOIN user u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.is_active = 1 AND s.expires_at > ? AND s.last_used_at > ?
       AND u.is_active = 1 AND u.password_hash IS NOT NULL`,
    [hash, endsAfter, usedAfter],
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

export const rolesWith = (database, feature) =>
  database.all(
    `SELECT r.code, r.name, r.scope FROM feature f
     JOIN role_feature_map a ON a.feature_id = f.id JOIN role r ON r.id = a.role_id
     WHERE f.code = ? AND f.is_active = 1 AND a.is_active = 1 AND r.is_active = 1
     ORDER BY r.sort_order`,
    [feature],
  );

/** The roles that a feature has in the map, also while the feature or a role is switched off. */
export const rolesInMap = (database, feature) =>
  database
    .all(
      `SELECT r.code FROM role_feature_map a JOIN feature f ON f.id = a.feature_id JOIN role r ON r.id = a.role_id
       WHERE f.code = ? AND a.is_active = 1`,
      [feature],
    )
    .map(({ code }) => code);

export const findOwner = (database) =>
  database.get('SELECT id, name FROM organization WHERE is_platform_owner = 1 AND is_active = 1');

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

/** The own organization belongs to itself, and has no onboarding. */
export const addOwner = (transaction, { name, code, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO organization (
         id, org_id, code, name, is_platform_owner, onboarded_at, created_at, created_by, changed_at, changed_by
       ) SELECT n, n, :code, :name, 1, :at, :at, :by, :at, :by FROM (SELECT coalesce(max(id), 0) + 1 AS n FROM organization)`,
      [{ name, code, at, by }],
    ).lastInsertRowid,
  );

export const findUserByEmail = (database, email) =>
  database.get('SELECT id, org_id, name, password_hash, is_active FROM user WHERE email = ?', [email]);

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

/** A role that counts everywhere. One row for each pair, so an earlier one is switched on again. */
export const givePlatformRole = (transaction, { org, user, role, at, by }) =>
  transaction.run(
    `INSERT INTO user_role_map (org_id, user_id, role_id, created_at, created_by, changed_at, changed_by)
     SELECT :org, :user, id, :at, :by, :at, :by FROM role WHERE code = :role
     ON CONFLICT (user_id, role_id, coalesce(project_id, 0)) DO UPDATE SET is_active = 1, changed_at = :at, changed_by = :by`,
    [{ org, user, role, at, by }],
  );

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
