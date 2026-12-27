-- The one table of the capability 04_user-access that only SIA has. It comes after tables.sql.

-- A new customer until its people are in. The own company has no row
CREATE TABLE access_onboarding (
  id            INTEGER PRIMARY KEY REFERENCES access_company (id),  -- the id of the company
  initiator_id  INTEGER UNIQUE REFERENCES access_person (id),        -- one for each company, RULE-ACC-24
  finished_at   TEXT,
  version       INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  created_by    INTEGER REFERENCES access_person (id),
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER REFERENCES access_person (id),
  CHECK (finished_at IS NULL OR initiator_id IS NULL)                -- RULE-ACC-27
) STRICT;

-- RULE-ACC-24: active, and from this company
CREATE TRIGGER access_initiator_fits BEFORE UPDATE OF initiator_id ON access_onboarding
WHEN new.initiator_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM access_person WHERE id = new.initiator_id AND company_id = new.id AND status = 'active')
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-24'); END;
CREATE TRIGGER access_onboarding_new BEFORE INSERT ON access_onboarding
WHEN new.initiator_id IS NOT NULL OR (SELECT own FROM access_company WHERE id = new.id) = 1
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-24'); END;
-- RULE-ACC-27
CREATE TRIGGER access_onboarding_finished BEFORE UPDATE ON access_onboarding WHEN old.finished_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-27'); END;
-- RULE-ACC-27: only a company with an initiator can be finished
CREATE TRIGGER access_onboarding_needs_initiator BEFORE UPDATE OF finished_at ON access_onboarding
WHEN new.finished_at IS NOT NULL AND old.initiator_id IS NULL
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-27'); END;
