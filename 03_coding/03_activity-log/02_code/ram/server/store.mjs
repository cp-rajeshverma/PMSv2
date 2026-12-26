export const addEntry = (transaction, row) =>
  transaction.run(
    `INSERT INTO activity_entry (
       at, person_id, person_name, role, action, text, reason, type, project_id, project_code,
       item_kind, item_code, about_person_id, changed, search
     ) VALUES (
       :at, :person_id, :person_name, :role, :action, :text, :reason, :type, :project_id, :project_code,
       :item_kind, :item_code, :about_person_id, :changed, :search
     )`,
    [row],
  );
