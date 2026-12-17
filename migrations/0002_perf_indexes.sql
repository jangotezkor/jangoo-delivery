-- Indexes for queries that run on every poll / bot message (2026-12-17 load review).
CREATE INDEX IF NOT EXISTS idx_orders_phone_created ON orders(phone, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_created ON orders(customer_phone, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_branch_created ON orders(branch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);
