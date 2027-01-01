-- Which entries count for the limit of a project: only those of calls that SIA made itself. Pasted answers and the token log do
-- not (RULE-CFG-37 of 08_configuration)
ALTER TABLE usage ADD COLUMN is_call INTEGER NOT NULL DEFAULT 0 CHECK (is_call IN (0, 1));
CREATE INDEX usage_call ON usage (project_id, ended_at) WHERE is_call = 1;
