-- Schema v3: Promos, App Settings, Audit Logs, Banners, Stories & High-Concurrency Performance Indexes

-- 1. Promo Codes Table
CREATE TABLE IF NOT EXISTS promo_codes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL,
  discount_value INTEGER NOT NULL,
  min_order_amount INTEGER DEFAULT 0,
  max_uses INTEGER DEFAULT 500,
  used_count INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 1,
  description_uz TEXT,
  created_at TEXT NOT NULL
);

-- 2. App Settings Table (Key-Value Store for Business Rules)
CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  default_delivery_fee INTEGER NOT NULL DEFAULT 15000,
  free_delivery_threshold INTEGER NOT NULL DEFAULT 120000,
  min_order_amount INTEGER NOT NULL DEFAULT 35000,
  cashback_percent INTEGER NOT NULL DEFAULT 5,
  platform_commission_rate INTEGER NOT NULL DEFAULT 15,
  courier_payout_per_order INTEGER NOT NULL DEFAULT 15000,
  estimated_delivery_minutes INTEGER NOT NULL DEFAULT 30,
  maintenance_mode INTEGER NOT NULL DEFAULT 0,
  telegram_notifications_enabled INTEGER NOT NULL DEFAULT 1,
  announcement_banner_uz TEXT,
  updated_at INTEGER NOT NULL
);

-- 3. Audit Logs Table (Enterprise Activity Stream)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  role TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  level TEXT DEFAULT 'info',
  created_at INTEGER NOT NULL
);

-- 4. Banners Table
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  image TEXT NOT NULL,
  title_uz TEXT NOT NULL,
  title_ru TEXT NOT NULL,
  subtitle_uz TEXT,
  subtitle_ru TEXT,
  badge_uz TEXT,
  badge_ru TEXT,
  target_category_id TEXT,
  sort_order INTEGER DEFAULT 0
);

-- 5. Stories Table
CREATE TABLE IF NOT EXISTS stories (
  id TEXT PRIMARY KEY,
  title_uz TEXT NOT NULL,
  title_ru TEXT NOT NULL,
  thumbnail TEXT NOT NULL,
  slides_json TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0
);

-- 6. High-Performance Indexes for 100,000+ Concurrent Traffic
CREATE INDEX IF NOT EXISTS idx_promo_codes_code ON promo_codes(code);
CREATE INDEX IF NOT EXISTS idx_promo_codes_active ON promo_codes(is_active);
CREATE INDEX IF NOT EXISTS idx_audit_logs_role ON audit_logs(role);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_banners_sort ON banners(sort_order);
CREATE INDEX IF NOT EXISTS idx_stories_sort ON stories(sort_order);

-- 7. Seed Initial Promo Codes
INSERT OR REPLACE INTO promo_codes (id, code, discount_type, discount_value, min_order_amount, max_uses, used_count, is_active, description_uz, created_at) VALUES
('pr-1', 'WELCOME2026', 'percentage', 15, 40000, 1000, 24, 1, 'Yangi mijozlar uchun 15% chegirma', '2026-11-20'),
('pr-2', 'TEZKOR10', 'percentage', 10, 30000, 500, 68, 1, 'Barcha buyurtmalarga 10% chegirma', '2026-11-21'),
('pr-3', 'OMAD20', 'percentage', 20, 60000, 300, 12, 1, 'Super aksiyada 20% chegirma', '2026-11-22'),
('pr-4', 'JANGOO15K', 'fixed', 15000, 50000, 500, 45, 1, '15,000 so''m qat''iy chegirma vaucheri', '2026-11-23');

-- 8. Seed Initial App Settings
INSERT OR REPLACE INTO app_settings (id, default_delivery_fee, free_delivery_threshold, min_order_amount, cashback_percent, platform_commission_rate, courier_payout_per_order, estimated_delivery_minutes, maintenance_mode, telegram_notifications_enabled, announcement_banner_uz, updated_at) VALUES
('global', 15000, 120000, 35000, 5, 15, 15000, 30, 0, 1, '⚡️ Tezkor yetkazish 30 daqiqada!', 1795400000000);

-- 9. Seed Initial Banners
INSERT OR REPLACE INTO banners (id, image, title_uz, title_ru, subtitle_uz, subtitle_ru, badge_uz, badge_ru, target_category_id, sort_order) VALUES
('b1', 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?auto=format&fit=crop&w=1200&q=80', 'Yangi Cheddar Chizzi Burger', 'Новый Чиззи Бургер', 'Haqiqiy erigan pishloq bilan yangi lazzat!', 'Новый вкус с настоящим расплавленным сыром!', 'YANGI', 'НОВИНКА', 'chizzi', 1),
('b2', 'https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=1200&q=80', 'Maxsus Jangoo Lavash', 'Фирменный Джанго Лаваш', 'Shirali mol go''shti va yangi pomidorlar', 'Сочная говядина и свежие томаты', 'XIT', 'ХИТ', 'lavash', 2),
('b3', 'https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=1200&q=80', 'Combo Menyu: 20% Chegirma', 'Комбо Меню: Скидка 20%', 'Lavash + Kartoshka Fri + Cola 0.5L', 'Лаваш + Картофель фри + Кола 0.5л', 'AKSIYA', 'АКЦИЯ', 'aksiyalar', 3);

-- 10. Seed Initial Stories
INSERT OR REPLACE INTO stories (id, title_uz, title_ru, thumbnail, slides_json, sort_order) VALUES
('s1', 'Yangi Chizzi', 'Новый Чиззи', 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?auto=format&fit=crop&w=400&q=80', '[{"id":"sl1","image":"https://images.unsplash.com/photo-1561758033-d89a9ad46330?auto=format&fit=crop&w=800&q=80","titleUz":"Haqiqiy Chizzi Burger","subtitleUz":"Yangi Cheddar pishlog''i va maxsus sous","actionTextUz":"Buyurtma berish"}]', 1),
('s2', 'Fast Food', 'Фаст Фуд', 'https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=400&q=80', '[{"id":"sl2","image":"https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=800&q=80","titleUz":"Jangoo Lavash","subtitleUz":"Issiq non va mayin mol go''shti","actionTextUz":"Ko''rish"}]', 2),
('s3', 'Aksiyalar', 'Акции', 'https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=400&q=80', '[{"id":"sl3","image":"https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=800&q=80","titleUz":"10% Keshbek!","subtitleUz":"Har bir buyurtmada J-Coins to''plang","actionTextUz":"Batafsil"}]', 3),
('s4', 'Sehrli Quti', 'Мэджик Бокс', 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=400&q=80', '[{"id":"sl4","image":"https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80","titleUz":"Magic Box Sovg''asi","subtitleUz":"Ichida yapon figurasi bor!","actionTextUz":"Tanlash"}]', 4),
('s5', 'Keshbek', 'Кэшбэк', 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=80', '[{"id":"sl5","image":"https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80","titleUz":"J-Coins Tizimi","subtitleUz":"To''plang va tekin taom oling","actionTextUz":"Boshlash"}]', 5);
