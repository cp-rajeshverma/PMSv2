// Reads and writes the rows of 09_discovery, and decides nothing. In all of these run, project and expectation are ids.

/* ---- Reading ---- */
export const findList = (database, run) => database.get('SELECT * FROM expectation_list WHERE run_id = ?', [run]);

/** Of a run, each with its newest words: the row of expectation with text and raised_by. Without removed ones. */
export const expectationsOf = (database, run) =>
  database.all(
    `SELECT e.*, t.text, t.raised_by FROM expectation e
     JOIN expectation_text t ON t.expectation_id = e.id
       AND t.revision = (SELECT max(revision) FROM expectation_text WHERE expectation_id = e.id)
     WHERE e.run_id = ? AND e.is_active = 1 ORDER BY e.number`,
    [run],
  );

/** One of them by its number, also when it was removed, or undefined. */
export const findExpectation = (database, run, number) =>
  database.get(
    `SELECT e.*, t.text, t.raised_by FROM expectation e
     JOIN expectation_text t ON t.expectation_id = e.id
       AND t.revision = (SELECT max(revision) FROM expectation_text WHERE expectation_id = e.id)
     WHERE e.run_id = ? AND e.number = ?`,
    [run, number],
  );

/** The answers that count, of every expectation of a run, the earliest first. */
export const answersOf = (database, run) =>
  database.all(
    `SELECT a.* FROM expectation e JOIN expectation_answer a ON a.expectation_id = e.id
     WHERE e.run_id = ? AND e.is_active = 1 AND a.is_active = 1 ORDER BY a.id`,
    [run],
  );

/** In every state except dropped. */
export const requirementsOf = (database, run) =>
  database.all("SELECT * FROM requirement WHERE run_id = ? AND state <> 'dropped' ORDER BY kind, number", [run]);

/** Why expectations and requirements of a run belong together, as far as it counts. */
export const mapsOf = (database, run) =>
  database.all(
    `SELECT m.* FROM expectation e JOIN expectation_requirement_map m ON m.expectation_id = e.id
     WHERE e.run_id = ? AND e.is_active = 1 AND m.is_active = 1 ORDER BY m.id`,
    [run],
  );

/**
 * The newest run before this number that has an expectation: { run_id, run_number, expectations, requirements }, or undefined
 * (RULE-DIS-06).
 */
export const earlierList = (database, { project, number }) =>
  database.get(
    `SELECT l.run_id, l.run_number,
       (SELECT count(*) FROM expectation WHERE run_id = l.run_id AND is_active = 1) AS expectations,
       (SELECT count(*) FROM requirement WHERE run_id = l.run_id AND state <> 'dropped') AS requirements
     FROM expectation_list l
     WHERE l.project_id = ? AND l.run_number < ?
       AND EXISTS (SELECT 1 FROM expectation WHERE run_id = l.run_id AND is_active = 1)
     ORDER BY l.run_number DESC LIMIT 1`,
    [project, number],
  );

/** The last requirement of a run that somebody changed: { changed_at, changed_by }, or undefined. */
export const lastRequirementChange = (database, run) =>
  database.get(
    'SELECT changed_at, changed_by FROM requirement WHERE run_id = ? ORDER BY changed_at DESC, id DESC LIMIT 1',
    [run],
  );

/* ---- Writing. stamp: { org, at, by } ---- */
const idOf = ({ lastInsertRowid }) => Number(lastInsertRowid);

export const addList = (transaction, { org, project, run, number, at, by }) =>
  transaction.run(
    `INSERT INTO expectation_list (org_id, project_id, run_id, run_number, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :project, :run, :number, :at, :by, :at, :by)`,
    [{ org, project, run, number, at, by }],
  );

/** With every change of anything in it. revision: the one that is the current one from now on. */
export const updateList = (transaction, { id, revision, at, by }) =>
  transaction.run(
    `UPDATE expectation_list SET revision = :revision, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, revision, at, by }],
  );

/** isToTranslate: 1 or 0. Gives the id. */
export const addExpectation = (
  transaction,
  { org, run, number, understood = '', isToTranslate = 1, text, raisedBy, revision, at, by },
) => {
  const id = idOf(
    transaction.run(
      `INSERT INTO expectation (
         org_id, run_id, number, understood, is_to_translate, created_at, created_by, changed_at, changed_by
       ) VALUES (:org, :run, :number, :understood, :isToTranslate, :at, :by, :at, :by)`,
      [{ org, run, number, understood, isToTranslate, at, by }],
    ),
  );
  addText(transaction, { org, expectation: id, revision, text, raisedBy, at, by });
  return id;
};

const addText = (transaction, { org, expectation, revision, text, raisedBy, at, by }) =>
  transaction.run(
    `INSERT INTO expectation_text (
       org_id, expectation_id, revision, text, raised_by, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :expectation, :revision, :text, :raisedBy, :at, :by, :at, :by)`,
    [{ org, expectation, revision, text, raisedBy, at, by }],
  );

/** The words in this revision: the row of an earlier one stays as it is. */
export function setText(transaction, given) {
  const { expectation, revision, text, raisedBy, at, by } = given;
  const { changes } = transaction.run(
    `UPDATE expectation_text SET text = :text, raised_by = :raisedBy, changed_at = :at, changed_by = :by
     WHERE expectation_id = :expectation AND revision = :revision`,
    [{ expectation, revision, text, raisedBy, at, by }],
  );
  if (changes === 0) addText(transaction, given);
}

/** understood, isToTranslate: as they are from now on. */
export const updateExpectation = (transaction, { id, understood, isToTranslate, at, by }) =>
  transaction.run(
    `UPDATE expectation SET understood = :understood, is_to_translate = :isToTranslate, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, understood, isToTranslate, at, by }],
  );

export const removeExpectation = (transaction, { id, at, by }) =>
  transaction.run(
    'UPDATE expectation SET is_active = 0, version = version + 1, changed_at = :at, changed_by = :by WHERE id = :id',
    [{ id, at, by }],
  );

export const addAnswer = (transaction, { org, expectation, question, answer, at, by }) =>
  transaction.run(
    `INSERT INTO expectation_answer (
       org_id, expectation_id, question, answer, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :expectation, :question, :answer, :at, :by, :at, :by)`,
    [{ org, expectation, question, answer, at, by }],
  );

export const setAnswer = (transaction, { id, answer, at, by }) =>
  transaction.run('UPDATE expectation_answer SET answer = :answer, changed_at = :at, changed_by = :by WHERE id = :id', [
    { id, answer, at, by },
  ]);

/** Whoever explains in own words has answered what was open. */
export const removeOpenQuestions = (transaction, { expectation, at, by }) =>
  transaction.run(
    `UPDATE expectation_answer SET is_active = 0, changed_at = :at, changed_by = :by
     WHERE expectation_id = :expectation AND answer = '' AND is_active = 1`,
    [{ expectation, at, by }],
  );

/** one: as a row of requirement, without its stamp. Gives the id. */
export const addRequirement = (transaction, one, { org, at, by }) =>
  idOf(
    transaction.run(
      `INSERT INTO requirement (
         org_id, run_id, kind, number, text, place, feature_code, feature_name, user_code, user_name, replaces_id, state,
         state_reason, confirmed_at, confirmed_by, confirmed_role, confirmed_for, created_at, created_by, changed_at, changed_by
       ) VALUES (
         :org, :run_id, :kind, :number, :text, :place, :feature_code, :feature_name, :user_code, :user_name, :replaces_id,
         :state, :state_reason, :confirmed_at, :confirmed_by, :confirmed_role, :confirmed_for, :at, :by, :at, :by
       )`,
      [
        {
          ...{ run_id: one.run_id, kind: one.kind, number: one.number, text: one.text, place: one.place },
          ...{ feature_code: one.feature_code, feature_name: one.feature_name },
          ...{ user_code: one.user_code, user_name: one.user_name, replaces_id: one.replaces_id },
          ...{ state: one.state ?? 'to_confirm', state_reason: one.state_reason ?? '' },
          ...{ confirmed_at: one.confirmed_at ?? null, confirmed_by: one.confirmed_by ?? null },
          ...{ confirmed_role: one.confirmed_role ?? '', confirmed_for: one.confirmed_for ?? '' },
          ...{ org, at, by },
        },
      ],
    ),
  );

export const setWording = (transaction, { id, text, at, by }) =>
  transaction.run(
    'UPDATE requirement SET text = :text, version = version + 1, changed_at = :at, changed_by = :by WHERE id = :id',
    [{ id, text, at, by }],
  );

/** reason: only for a declined one. */
export const setState = (transaction, { id, state, reason = '', at, by }) =>
  transaction.run(
    `UPDATE requirement SET state = :state, state_reason = :reason, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, state, reason, at, by }],
  );

/** role, behalf: see the columns confirmed_role and confirmed_for. */
export const confirmRequirement = (transaction, { id, role, behalf, at, by }) =>
  transaction.run(
    `UPDATE requirement SET state = 'confirmed', confirmed_at = :at, confirmed_by = :by, confirmed_role = :role,
       confirmed_for = :behalf, version = version + 1, changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, role, behalf, at, by }],
  );

/** confirmed: of an earlier run, the columns of its row, or nothing. */
export const addMap = (transaction, { org, expectation, requirement, relation, confirmed = {}, at, by }) =>
  transaction.run(
    `INSERT INTO expectation_requirement_map (
       org_id, expectation_id, requirement_id, relation, is_confirmed, confirmed_at, confirmed_by, confirmed_role,
       confirmed_for, created_at, created_by, changed_at, changed_by
     ) VALUES (
       :org, :expectation, :requirement, :relation, :is_confirmed, :confirmed_at, :confirmed_by, :confirmed_role,
       :confirmed_for, :at, :by, :at, :by
     )`,
    [
      {
        ...{ org, expectation, requirement, relation, at, by },
        ...{ is_confirmed: confirmed.is_confirmed ?? 0, confirmed_at: confirmed.confirmed_at ?? null },
        ...{ confirmed_by: confirmed.confirmed_by ?? null, confirmed_role: confirmed.confirmed_role ?? '' },
        confirmed_for: confirmed.confirmed_for ?? '',
      },
    ],
  );

export const confirmMap = (transaction, { id, role, behalf, at, by }) =>
  transaction.run(
    `UPDATE expectation_requirement_map SET is_confirmed = 1, confirmed_at = :at, confirmed_by = :by,
       confirmed_role = :role, confirmed_for = :behalf, changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, role, behalf, at, by }],
  );

export const dropMap = (transaction, { id, at, by }) =>
  transaction.run(
    'UPDATE expectation_requirement_map SET is_active = 0, changed_at = :at, changed_by = :by WHERE id = :id',
    [{ id, at, by }],
  );

/* ---- Numbers (RULE-DIS-04) ---- */
/** The highest that a project ever used: { last_expectation, last_business, last_technical }, or undefined. */
export const findNumbers = (database, project) =>
  database.get('SELECT * FROM requirement_number WHERE project_id = ?', [project]);

export const addNumbers = (transaction, { org, project, at, by }) =>
  transaction.run(
    `INSERT INTO requirement_number (org_id, project_id, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :project, :at, :by, :at, :by)`,
    [{ org, project, at, by }],
  );

export const setNumbers = (transaction, { project, expectation, business, technical, at, by }) =>
  transaction.run(
    `UPDATE requirement_number SET last_expectation = :expectation, last_business = :business,
       last_technical = :technical, changed_at = :at, changed_by = :by
     WHERE project_id = :project`,
    [{ project, expectation, business, technical, at, by }],
  );

/* ---- What the plan, a journey or a mockup was made with, and answers about it ---- */
export const draftsOf = (database, run) =>
  database.all('SELECT * FROM discovery_draft WHERE run_id = ? ORDER BY chunk', [run]);
export const findDraft = (database, run, chunk) =>
  database.get('SELECT * FROM discovery_draft WHERE run_id = ? AND chunk = ?', [run, chunk]);

/** Before anything was answered or saved. Its answers have version 0, as a page sees them that saw none. */
export const addDraft = (transaction, { org, project, run, chunk, at, by }) =>
  transaction.run(
    `INSERT INTO discovery_draft (org_id, project_id, run_id, chunk, version, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :project, :run, :chunk, 0, :at, :by, :at, :by)`,
    [{ org, project, run, chunk, at, by }],
  );

/**
 * marks: JSON. of: whose template it was. The answers and their version stay. Once there are answers, who changed the row and when is about
 * them: who saved the text is known by the run module.
 */
export const setDraft = (transaction, { run, chunk, marks, template, of, at, by }) =>
  transaction.run(
    `UPDATE discovery_draft SET input_marks = :marks, template_revision = :template, template_of = :of,
       changed_at = iif(version = 0, :at, changed_at), changed_by = iif(version = 0, :by, changed_by)
     WHERE run_id = :run AND chunk = :chunk`,
    [{ run, chunk, marks, template, of, at, by }],
  );

/** answers: JSON, all of them. */
export const setAnswers = (transaction, { run, chunk, answers, at, by }) =>
  transaction.run(
    `UPDATE discovery_draft SET answers = :answers, version = version + 1, changed_at = :at, changed_by = :by
     WHERE run_id = :run AND chunk = :chunk`,
    [{ run, chunk, answers, at, by }],
  );

/* ---- All rows of a run or of a project ---- */
/** Everything that this module keeps for a run. The numbers stay (RULE-DIS-04). */
export function removeRun(transaction, run) {
  const ofRun = [run];
  transaction.run(
    'DELETE FROM expectation_requirement_map WHERE expectation_id IN (SELECT id FROM expectation WHERE run_id = ?)',
    ofRun,
  );
  transaction.run(
    'DELETE FROM expectation_answer WHERE expectation_id IN (SELECT id FROM expectation WHERE run_id = ?)',
    ofRun,
  );
  transaction.run(
    'DELETE FROM expectation_text WHERE expectation_id IN (SELECT id FROM expectation WHERE run_id = ?)',
    ofRun,
  );
  transaction.run('DELETE FROM requirement WHERE run_id = ?', ofRun);
  transaction.run('DELETE FROM expectation WHERE run_id = ?', ofRun);
  transaction.run('DELETE FROM expectation_list WHERE run_id = ?', ofRun);
  transaction.run('DELETE FROM discovery_draft WHERE run_id = ?', ofRun);
}

/** Every row of a project. Only org_id: the other columns say who entered what. */
export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE expectation_list SET org_id = :org WHERE project_id = :project', values);
  transaction.run('UPDATE requirement_number SET org_id = :org WHERE project_id = :project', values);
  transaction.run('UPDATE discovery_draft SET org_id = :org WHERE project_id = :project', values);
  transaction.run(
    `UPDATE expectation SET org_id = :org
     WHERE run_id IN (SELECT run_id FROM expectation_list WHERE project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE requirement SET org_id = :org
     WHERE run_id IN (SELECT run_id FROM expectation_list WHERE project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE expectation_text SET org_id = :org WHERE expectation_id IN (
       SELECT e.id FROM expectation e JOIN expectation_list l ON l.run_id = e.run_id WHERE l.project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE expectation_answer SET org_id = :org WHERE expectation_id IN (
       SELECT e.id FROM expectation e JOIN expectation_list l ON l.run_id = e.run_id WHERE l.project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE expectation_requirement_map SET org_id = :org WHERE expectation_id IN (
       SELECT e.id FROM expectation e JOIN expectation_list l ON l.run_id = e.run_id WHERE l.project_id = :project)`,
    values,
  );
}

/** Every id that leads to another module, of active rows: [{ table, column, id, rows }]. Each table is read only once. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS MATERIALIZED (
       SELECT 'expectation_list' AS name, org_id, project_id, run_id, NULL AS confirmed_by, created_by, changed_by
         FROM expectation_list WHERE is_active = 1
       UNION ALL SELECT 'expectation', org_id, NULL, run_id, NULL, created_by, changed_by FROM expectation
         WHERE is_active = 1
       UNION ALL SELECT 'expectation_text', org_id, NULL, NULL, NULL, created_by, changed_by FROM expectation_text
         WHERE is_active = 1
       UNION ALL SELECT 'expectation_answer', org_id, NULL, NULL, NULL, created_by, changed_by FROM expectation_answer
         WHERE is_active = 1
       UNION ALL SELECT 'requirement', org_id, NULL, run_id, confirmed_by, created_by, changed_by FROM requirement
         WHERE is_active = 1
       UNION ALL SELECT 'expectation_requirement_map', org_id, NULL, NULL, confirmed_by, created_by, changed_by
         FROM expectation_requirement_map WHERE is_active = 1
       UNION ALL SELECT 'requirement_number', org_id, project_id, NULL, NULL, created_by, changed_by
         FROM requirement_number WHERE is_active = 1
       UNION ALL SELECT 'discovery_draft', org_id, project_id, run_id, NULL, created_by, changed_by FROM discovery_draft
         WHERE is_active = 1
     ), ids AS (
       SELECT name, 'org_id' AS part, org_id AS id FROM used
       UNION ALL SELECT name, 'project_id', project_id FROM used
       UNION ALL SELECT name, 'run_id', run_id FROM used
       UNION ALL SELECT name, 'confirmed_by', confirmed_by FROM used
       UNION ALL SELECT name, 'created_by', created_by FROM used
       UNION ALL SELECT name, 'changed_by', changed_by FROM used
     )
     SELECT name AS "table", part AS "column", id, count(*) AS rows FROM ids WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/** Active rows that point to a row of this module that does not exist. */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'expectation_text' AS name, 'expectation_id' AS part FROM expectation_text
         WHERE is_active = 1 AND expectation_id NOT IN (SELECT id FROM expectation)
       UNION ALL SELECT 'expectation_answer', 'expectation_id' FROM expectation_answer
         WHERE is_active = 1 AND expectation_id NOT IN (SELECT id FROM expectation)
       UNION ALL SELECT 'expectation_requirement_map', 'expectation_id' FROM expectation_requirement_map
         WHERE is_active = 1 AND expectation_id NOT IN (SELECT id FROM expectation)
       UNION ALL SELECT 'expectation_requirement_map', 'requirement_id' FROM expectation_requirement_map
         WHERE is_active = 1 AND requirement_id NOT IN (SELECT id FROM requirement)
       UNION ALL SELECT 'requirement', 'replaces_id' FROM requirement
         WHERE is_active = 1 AND replaces_id IS NOT NULL AND replaces_id NOT IN (SELECT id FROM requirement)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );
