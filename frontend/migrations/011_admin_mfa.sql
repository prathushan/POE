-- Point 2.4: admin MFA (TOTP / authenticator app).
-- mfa_secret holds the base32 TOTP secret; mfa_enabled is true only after the
-- admin has scanned the QR and confirmed a code.
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS mfa_secret  varchar(64);
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS mfa_enabled boolean NOT NULL DEFAULT false;
