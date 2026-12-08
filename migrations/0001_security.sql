-- Security tables (also created automatically by the Worker on first request).
-- Apply with: npx wrangler d1 migrations apply jangoo-db --remote

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,   -- SHA-256 of the bearer token (tokens are never stored)
  kind TEXT NOT NULL,            -- 'staff' | 'user'
  subject_id TEXT NOT NULL,      -- staff_accounts.id or users.id
  role TEXT NOT NULL,            -- 'admin' | 'restaurant' | 'courier' | 'customer'
  branch_id TEXT,
  name TEXT,
  phone TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_subject ON auth_sessions(subject_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

-- Telegram staff bot: chats linked to a staff account by a verified phone number
CREATE TABLE IF NOT EXISTS staff_bot_links (
  chat_id INTEGER PRIMARY KEY,
  staff_id TEXT NOT NULL,
  role TEXT NOT NULL,
  branch_id TEXT,
  linked_at INTEGER NOT NULL
);

-- Payme Merchant API transaction state
CREATE TABLE IF NOT EXISTS payme_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  state INTEGER NOT NULL,
  create_time INTEGER NOT NULL,
  perform_time INTEGER DEFAULT 0,
  cancel_time INTEGER DEFAULT 0,
  reason INTEGER
);

-- Live courier GPS (shared by all Worker instances)
CREATE TABLE IF NOT EXISTS courier_locations (
  courier_id TEXT PRIMARY KEY,
  name TEXT,
  phone TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  speed REAL,
  accuracy REAL,
  status TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Columns the API has always written but the production table never had
-- (every order insert failed with "no such column: note").
ALTER TABLE orders ADD COLUMN note TEXT;
ALTER TABLE orders ADD COLUMN cancel_reason TEXT;
ALTER TABLE orders ADD COLUMN cancelled_by TEXT;

-- The old staff bot table let anyone subscribe to order notifications.
DROP TABLE IF EXISTS staff_bot_chats;

-- Old customer tokens were stored in plaintext and some were predictable
-- (usr_tg_<chatId>). Sessions now live in auth_sessions, so invalidate them.
UPDATE users SET token = 'revoked_' || id;

-- Telegram-registered users created with an empty phone are useless now
-- (phone linking happens through the bot's "share contact" button).
DELETE FROM users WHERE phone = '' OR phone IS NULL;
