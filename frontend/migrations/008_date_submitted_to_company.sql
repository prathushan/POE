-- Optional "Date submitted to company" captured on the resolution submission
-- form (below "Included on Proxy?"). Additive + idempotent.
ALTER TABLE filings ADD COLUMN IF NOT EXISTS date_submitted_to_company DATE;
