-- 0004 order tracking (2026-12). Idempotent only.
-- orders.delivery_lat / delivery_lng are added by the Worker (ensureOrderColumns, PRAGMA-checked);
-- ALTER ADD COLUMN can't be made idempotent and the Worker may add them first.
-- Fresh local DB: execute schema.sql, then `npx wrangler d1 migrations apply jangoo-db --local`, then wrangler dev.
CREATE TABLE IF NOT EXISTS order_status_events (
  order_id TEXT NOT NULL,
  status   TEXT NOT NULL,
  at       INTEGER NOT NULL,
  PRIMARY KEY (order_id, status)
);
INSERT OR IGNORE INTO order_status_events (order_id, status, at)
  SELECT id, 'received', created_at FROM orders;
