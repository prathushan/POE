-- 009: Phase 2.2 approved updates
--   (a) Mailchimp "POE Weekly" newsletter opt-in on account sign-up (Add-on 1)
--   (b) Admin-editable CIKs with an audit trail (Add-on 3)
--
-- Idempotent: safe to re-run. Apply on local (poe_dev), then staging, then prod.

-- (a) Newsletter opt-in / Mailchimp sync state on the user record.
ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_opt_in       BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_opt_in_at    TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_signup_ip    VARCHAR(64);
-- true while a Mailchimp sync is owed (API call failed at sign-up); retried later.
ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_sync_pending BOOLEAN NOT NULL DEFAULT false;

-- (b) Who last changed a CIK, and when — shown inline in the admin portal.
ALTER TABLE users   ADD COLUMN IF NOT EXISTS cik_updated_by VARCHAR(255);
ALTER TABLE users   ADD COLUMN IF NOT EXISTS cik_updated_at TIMESTAMP;
ALTER TABLE filings ADD COLUMN IF NOT EXISTS cik_updated_by VARCHAR(255);
ALTER TABLE filings ADD COLUMN IF NOT EXISTS cik_updated_at TIMESTAMP;

-- (b) Full change log — keeps the previous value for every CIK edit.
--   entity_type: 'user'  -> entity_id is users.id   (organization CIK, users.cik)
--                'filing'-> entity_id is filings.id (registrant CIK, filings.company_cik)
CREATE TABLE IF NOT EXISTS cik_change_log (
  id          SERIAL PRIMARY KEY,
  entity_type VARCHAR(16)  NOT NULL,
  entity_id   INTEGER      NOT NULL,
  old_cik     VARCHAR(10),
  new_cik     VARCHAR(10),
  changed_by  VARCHAR(255),
  changed_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cik_change_log_entity
  ON cik_change_log (entity_type, entity_id);
