export const addEntry = (transaction, row) =>
  transaction.run(
    `INSERT INTO activity (
       created_at, created_by, user_name, role, action, text, reason, area, project_id, project_code, run_number,
       item_kind, item_code, about_user_id, changed, ram_type, ram_text, ram_item_kind, ram_item_code, search
     ) VALUES (
       :created_at, :created_by, :user_name, :role, :action, :text, :reason, :area, :project_id, :project_code, :run_number,
       :item_kind, :item_code, :about_user_id, :changed, :ram_type, :ram_text, :ram_item_kind, :ram_item_code, :search
     )`,
    [row],
  );

/** The newest ones first. Their order is the id: two can have the same time (RULE-ACT-16). */
export const latestOfRun = (database, { project, run, count }) =>
  database.all(
    `SELECT created_at, user_name, role, text FROM activity WHERE project_id = ? AND run_number = ?
     ORDER BY id DESC LIMIT ?`,
    [project, run, count],
  );

export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE activity_publish SET org_id = :org WHERE project_id = :project', values);
  transaction.run('UPDATE repository_commit SET org_id = :org WHERE project_id = :project', values);
}
