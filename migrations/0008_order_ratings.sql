-- 0008 order ratings (2026-12). Idempotent only: the Worker (ensureOrderColumns) creates the same tables.

-- One rating per order: stars for the food, stars for the courier, an optional comment.
CREATE TABLE IF NOT EXISTS order_ratings (
  order_id      TEXT PRIMARY KEY,
  user_id       TEXT,
  phone         TEXT,
  branch_id     TEXT,
  courier_id    TEXT,              -- who delivered, stored together with the courier star
  food_stars    INTEGER NOT NULL CHECK (food_stars BETWEEN 1 AND 5),
  courier_stars INTEGER CHECK (courier_stars BETWEEN 1 AND 5),
  comment       TEXT,
  source        TEXT,              -- 'bot' | 'app'
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_ratings_courier ON order_ratings(courier_id);
CREATE INDEX IF NOT EXISTS idx_order_ratings_branch ON order_ratings(branch_id);

-- The bot asks for a rating at most once per order.
CREATE TABLE IF NOT EXISTS rating_surveys (
  order_id TEXT PRIMARY KEY,
  sent_at  INTEGER NOT NULL
);
