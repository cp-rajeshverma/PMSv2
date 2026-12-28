export const addEntry = (transaction, row) =>
  transaction.run(
    `INSERT INTO activity (
       created_at, created_by, user_name, role, action, text, reason, type, project_id, project_code,
       item_kind, item_code, about_user_id, changed, search
     ) VALUES (
       :created_at, :created_by, :user_name, :role, :action, :text, :reason, :type, :project_id, :project_code,
       :item_kind, :item_code, :about_user_id, :changed, :search
     )`,
    [row],
  );
