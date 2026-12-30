-- Point 5: security monitoring / audit log.
-- One row per security-relevant event: admin logins (success/fail/lockout),
-- admin actions (who changed what), and filer login failures.
CREATE TABLE IF NOT EXISTS security_events (
  id         serial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  event_type varchar(64)  NOT NULL,   -- e.g. admin_login_success, admin_login_failed, admin_login_locked, admin_action, filer_login_failed
  actor      varchar(160),            -- username / email / 'anonymous'
  actor_id   integer,                 -- admin or user id when known
  ip         varchar(64),
  path       varchar(255),            -- request path for admin_action
  detail     text                     -- human-readable description
);

CREATE INDEX IF NOT EXISTS idx_security_events_created ON security_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_type    ON security_events (event_type);
