-- 0006 order reopen (2026-12). Only ADD COLUMN: no existing data is changed or removed.
-- promo_id:         the promo code this order used (NULL on older orders)
-- promo_released:   1 while the order is cancelled and its one-per-customer code was given back
-- transition_token: a one-shot value that ties the statements of one cancel / reopen batch together (NULL at rest)
-- The Worker (ensureOrderColumns, PRAGMA-checked) adds the same columns by itself if they are missing,
-- so if the Worker already did, skip this file on that database (ALTER ADD COLUMN can't be made idempotent).
ALTER TABLE orders ADD COLUMN promo_id TEXT;
ALTER TABLE orders ADD COLUMN promo_released INTEGER DEFAULT 0;
ALTER TABLE orders ADD COLUMN transition_token TEXT;
