-- 0011 delivery code, lateness alert and "not received" report (2026-12). Only ADD COLUMN: no existing data is changed or removed.
-- delivery_code / delivery_code_tries: 4 digits the customer tells the courier at hand-over, and the wrong tries.
-- courier_taken_at / late_alerted_at: when the order went to 'delivering' and when the lateness alert was sent.
-- delivery_confirmed_by: 'code' | 'admin' | NULL (pickup and older orders). delivered_at: time of completion.
-- not_received_at: the customer reported that nothing arrived (once per order, never cleared).
-- Apply BEFORE deploying the Worker. The Worker (ensureOrderColumns, PRAGMA-checked) adds the same columns if they
-- are missing; if it already did, skip this file on that database (ALTER ADD COLUMN can't be made idempotent).
ALTER TABLE orders ADD COLUMN delivery_code TEXT;
ALTER TABLE orders ADD COLUMN delivery_code_tries INTEGER DEFAULT 0;
ALTER TABLE orders ADD COLUMN courier_taken_at INTEGER;
ALTER TABLE orders ADD COLUMN late_alerted_at INTEGER;
ALTER TABLE orders ADD COLUMN delivery_confirmed_by TEXT;
ALTER TABLE orders ADD COLUMN delivered_at INTEGER;
ALTER TABLE orders ADD COLUMN not_received_at INTEGER;
