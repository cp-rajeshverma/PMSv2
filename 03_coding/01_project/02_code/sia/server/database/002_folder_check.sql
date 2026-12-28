-- How the check of the saved folders ended. Both empty and no folders_passed_at: they were not checked yet.
ALTER TABLE project_revision ADD COLUMN repository_problem TEXT; -- a short fixed word, never a path
ALTER TABLE project_revision ADD COLUMN output_problem TEXT;
