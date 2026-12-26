export const addEntry = (transaction, row) =>
  transaction.run(
    `INSERT INTO activity_entry (
       at, person_id, person_name, role, action, text, reason, area, project_id, project_code, run_number,
       item_kind, item_code, about_person_id, changed, ram_type, ram_text, ram_item_kind, ram_item_code, search
     ) VALUES (
       :at, :person_id, :person_name, :role, :action, :text, :reason, :area, :project_id, :project_code, :run_number,
       :item_kind, :item_code, :about_person_id, :changed, :ram_type, :ram_text, :ram_item_kind, :ram_item_code, :search
     )`,
    [row],
  );
