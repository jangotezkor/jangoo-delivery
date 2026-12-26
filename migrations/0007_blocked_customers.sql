-- Customers blocked from placing new orders. Kept in its own table because the
-- Telegram bot can clear users.telegram_id and a user row can be recreated.
CREATE TABLE IF NOT EXISTS blocked_customers (
  phone TEXT PRIMARY KEY,
  user_id TEXT,
  telegram_id INTEGER,
  blocked_at INTEGER NOT NULL,
  blocked_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_blocked_customers_user ON blocked_customers(user_id);
CREATE INDEX IF NOT EXISTS idx_blocked_customers_tg ON blocked_customers(telegram_id);
