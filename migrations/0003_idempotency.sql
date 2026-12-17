-- Double-tap / retry protection (2026-12-17).
-- Apply with: npx wrangler d1 migrations apply jangoo-db --remote

-- One checkout attempt in the Mini App = one client_request_id. A repeated POST /api/orders
-- with the same id returns the order that already exists instead of creating a second one.
ALTER TABLE orders ADD COLUMN client_request_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_client_request_id ON orders(client_request_id) WHERE client_request_id IS NOT NULL;

-- Telegram re-sends an update when the webhook answers slowly or fails.
-- Each (bot, update_id) is processed once; rows older than 2 days are pruned by the Worker.
CREATE TABLE IF NOT EXISTS telegram_updates (
  bot TEXT NOT NULL,
  update_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (bot, update_id)
);
CREATE INDEX IF NOT EXISTS idx_telegram_updates_created ON telegram_updates(created_at);
