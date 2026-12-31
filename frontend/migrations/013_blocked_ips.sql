-- Point 5: manual IP blocking. An admin can block an attacking IP from the
-- activity log; blocked IPs are rejected at admin login.
CREATE TABLE IF NOT EXISTS blocked_ips (
  ip         varchar(64) PRIMARY KEY,
  reason     text,
  blocked_by varchar(160),
  created_at timestamptz NOT NULL DEFAULT now()
);
