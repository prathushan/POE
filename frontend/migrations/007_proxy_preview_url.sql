-- Admin-set "Proxy Preview" article link shown in the Written Materials section
-- (to the right of No-Action) on a proposal. Set by an administrator; displayed
-- publicly on the proposal detail. Additive + idempotent.
ALTER TABLE filings ADD COLUMN IF NOT EXISTS proxy_preview_url TEXT;
