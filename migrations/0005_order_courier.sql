-- 0005 order courier (2026-12). Only ADD COLUMN: no existing data is changed or removed.
-- Who took an order and what they earn for it. All NULL on existing orders.
-- The Worker (ensureOrderColumns, PRAGMA-checked) adds the same columns by itself if they are missing,
-- so if the Worker already did, skip this file on that database (ALTER ADD COLUMN can't be made idempotent).
ALTER TABLE orders ADD COLUMN courier_id TEXT;
ALTER TABLE orders ADD COLUMN courier_name TEXT;
ALTER TABLE orders ADD COLUMN courier_phone TEXT;
ALTER TABLE orders ADD COLUMN courier_payout INTEGER;
CREATE INDEX IF NOT EXISTS idx_orders_courier_status ON orders(courier_id, status);
