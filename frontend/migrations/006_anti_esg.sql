-- Admin flag: lets an administrator mark a proposal as an "Anti-ESG Resolution"
-- (surfaced via a checkbox below Admin Notes on the review screen) so anti-ESG
-- proposals can be identified for Proxy Preview. Additive + idempotent.
ALTER TABLE filings ADD COLUMN IF NOT EXISTS anti_esg BOOLEAN NOT NULL DEFAULT false;
