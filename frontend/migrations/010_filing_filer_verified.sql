-- 010: Per-filing "filer verified" override.
-- The public verified badge normally comes from the filer's ACCOUNT
-- (filings.filer_user_id -> users.verified). Admin-uploaded filings have no
-- account link (filer_user_id IS NULL) and so could never show verified — even
-- for a filer that is verified, or a filer (e.g. John Chevedden) with no account
-- at all. This column lets a POE admin mark an individual filing's filer as
-- verified directly. The public badge becomes: this flag OR the account verified.

ALTER TABLE filings ADD COLUMN IF NOT EXISTS filer_verified boolean NOT NULL DEFAULT false;
