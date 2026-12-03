-- Account Settings (Phase 1): columns the /account page needs.
-- Notification preferences (default ON), pending org-review values (name/CIK
-- changes wait for admin approval), and contact-email-change verification.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS notify_approval            boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_proxy_reminder      boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_attachment_removed  boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pending_org_name           varchar,
  ADD COLUMN IF NOT EXISTS pending_cik                varchar,
  ADD COLUMN IF NOT EXISTS pending_email              varchar,
  ADD COLUMN IF NOT EXISTS email_change_token         varchar,
  ADD COLUMN IF NOT EXISTS email_change_expires       timestamp;
