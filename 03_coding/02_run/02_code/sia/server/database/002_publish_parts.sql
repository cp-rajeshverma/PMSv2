-- Which parts of later modules a published file does not have completely, because their second step failed. A list of
-- names as JSON. The content is removed when the file was written, and a notice names them as long as RAM shows it.
-- Null: the second steps have not run yet. So an attempt that is repeated writes the same content again.
ALTER TABLE run_publish ADD COLUMN parts_missing TEXT;
