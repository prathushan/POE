-- Reversible account suspension for filer accounts. A suspended filer can't
-- log in; their published proposals stay public (only the login is disabled).
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended boolean NOT NULL DEFAULT false;
