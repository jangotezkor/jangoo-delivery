-- 0010 customer clears the order history (2026-12). Only ADD COLUMN: no existing data is changed or removed.
-- customer_hidden_at: when the customer removed this finished order from their OWN list (NULL = shown).
-- Staff, reports, ratings and audit ignore it. Any later status change sets it back to NULL.
-- Apply BEFORE deploying the Worker. The Worker (ensureOrderColumns, PRAGMA-checked) adds the same column if it
-- is missing; if it already did, skip this file on that database (ALTER ADD COLUMN can't be made idempotent).
ALTER TABLE orders ADD COLUMN customer_hidden_at INTEGER;
