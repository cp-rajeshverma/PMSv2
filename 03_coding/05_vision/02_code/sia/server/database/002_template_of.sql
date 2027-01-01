-- A project can have its own template (RULE-CFG-52 of 08_configuration). Both can have the same revision, so a draft says whose
-- template its prompt was made with. Everything that is there was made with that of the platform
ALTER TABLE vision_draft ADD COLUMN template_of TEXT NOT NULL DEFAULT 'platform' CHECK (template_of IN ('platform', 'project'));
