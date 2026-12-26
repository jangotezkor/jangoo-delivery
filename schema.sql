-- D1 Schema for Jangoo Delivery

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_uz TEXT NOT NULL,
  name_ru TEXT NOT NULL,
  icon TEXT NOT NULL,
  badge TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  title_uz TEXT NOT NULL,
  title_ru TEXT NOT NULL,
  description_uz TEXT,
  description_ru TEXT,
  price INTEGER NOT NULL,
  old_price INTEGER,
  image TEXT NOT NULL,
  badge TEXT,
  in_stock INTEGER DEFAULT 1,
  branch_id TEXT
);

CREATE TABLE IF NOT EXISTS staff_accounts (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  login TEXT UNIQUE NOT NULL,
  pass TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  branch_id TEXT,
  branch_name TEXT,
  created_at TEXT NOT NULL,
  is_active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  items_json TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  discount INTEGER DEFAULT 0,
  total INTEGER NOT NULL,
  status TEXT NOT NULL,
  delivery_type TEXT NOT NULL,
  address TEXT NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  branch_id TEXT,
  payment_method TEXT NOT NULL,
  phone TEXT NOT NULL,
  eta TEXT,
  created_at INTEGER NOT NULL
);
-- Later columns (note, cancel_reason, courier_id, courier_name, courier_phone, courier_payout, ...) are NOT listed
-- here on purpose: they come from migrations/*.sql and the Worker's ensureOrderColumns, and a column that is
-- both here and in a migration would make "migrations apply" fail with "duplicate column name".

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  name_uz TEXT NOT NULL,
  name_ru TEXT NOT NULL,
  address_uz TEXT NOT NULL,
  address_ru TEXT NOT NULL,
  phone TEXT,
  manager_name TEXT,
  work_hours TEXT NOT NULL,
  is_open INTEGER DEFAULT 1,
  status TEXT DEFAULT 'active',
  rating REAL DEFAULT 4.9
);

-- Seed Categories
INSERT OR REPLACE INTO categories (id, name_uz, name_ru, icon, badge, sort_order) VALUES
('chizzi', 'Chizzi C..', 'Чиззи Ч..', '🧀', 'Hit', 1),
('aksiyalar', 'Aksiyala..', 'Акции..', '🏷️', '%', 2),
('yangiliklar', 'Novinki', 'Новинки', '✨', 'New!', 3),
('lavash', 'Lavash', 'Лаваш', '🌯', NULL, 4),
('shaurma', 'Shaurma', 'Шаурма', '🥙', NULL, 5),
('burger', 'Trindwic..', 'Триндвич..', '🍔', NULL, 6),
('taomlar', 'Taom', 'Блюда', '🍱', NULL, 7),
('gazaklar', 'Gazaklar', 'Снеки', '🍟', NULL, 8),
('ichimliklar', 'Ichimlik', 'Напитки', '🥤', NULL, 9),
('shirinliklar', 'Shirinlik', 'Десерты', '🍩', NULL, 10);

-- Seed Staff Accounts (no usable passwords: the admin sets them in the admin panel)
INSERT OR REPLACE INTO staff_accounts (id, role, login, pass, name, phone, branch_id, branch_name, created_at, is_active) VALUES
('staff-1', 'restaurant', 'rest_chilonzor', 'pbkdf2_sha256$disabled', 'Jangoo Chilonzor Oshxonasi', '+998 (71) 277-10-20', 'b-chil', 'Jangoo - Chilonzor', '2026-11-01', 1),
('staff-2', 'restaurant', 'rest_amir', 'pbkdf2_sha256$disabled', 'Jangoo Amir Temur Filiali', '+998 (71) 200-88-01', 'b-amir', 'Jangoo - Amir Temur (Markaz)', '2026-11-05', 1),
('staff-3', 'courier', 'kuryer_rustam', 'pbkdf2_sha256$disabled', 'Rustam Ergashov (Kuryer #K-704)', '+998 (90) 888-77-66', NULL, NULL, '2026-11-10', 1),
('staff-4', 'courier', 'kuryer_jasur', 'pbkdf2_sha256$disabled', 'Jasur Bekzodov (Kuryer #K-705)', '+998 (93) 111-22-33', NULL, NULL, '2026-11-15', 1);

-- Seed Branches
INSERT OR REPLACE INTO branches (id, name_uz, name_ru, address_uz, address_ru, phone, manager_name, work_hours, is_open, status, rating) VALUES
('b-chil', 'Jangoo - Chilonzor', 'Джангоо - Чиланзар', 'Chilonzor 9-mavze, 24-uy', 'Чиланзар 9-квартал, 24', '+998 (71) 277-10-20', 'Alisher Qodirov', '09:00 - 02:00', 1, 'active', 4.9),
('b-amir', 'Jangoo - Amir Temur (Markaz)', 'Джанgo - Амир Темур', 'Amir Temur shoh ko''chasi, 60', 'пр-т Амира Темура, 60', '+998 (71) 200-88-01', 'Bobur Mirzayev', '10:00 - 03:00', 1, 'active', 4.8),
('b-yunus', 'Jangoo - Yunusobod', 'Джангоо - Юнусабад', 'Yunusobod 11-mavze, 12-uy', 'Юнусабад 11-квартал, 12', '+998 (71) 222-33-44', 'Sardor Rahim', '09:00 - 01:00', 1, 'active', 4.7);

-- Seed Sample Products
INSERT OR REPLACE INTO products (id, category_id, title_uz, title_ru, description_uz, description_ru, price, old_price, image, badge, in_stock, branch_id) VALUES
('chizzi-1', 'chizzi', 'Chizzi Lavash Katta', 'Чиззи Лаваш Большой', 'Maxsus eritilgan pishloqli qoplama, mol go''shti, bodring, pomidor, maxsus sous', 'Хрустящий сырный лаваш, говядина, огурцы, томаты, фирменный соус', 42000, 48000, 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80', 'hit', 1, 'b-chil'),
('chizzi-2', 'chizzi', 'Chizzi Burger', 'Чиззи Бургер', 'Qo''shaloq go''shtli kotlet, erib turuvchi cheddar pishlog''i, marinovka bodring', 'Двойная котлета, тающий сыр Чеддер, соленые огурчики, булочка бриошь', 38000, NULL, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80', 'new', 1, 'b-chil'),
('lavash-1', 'lavash', 'Lavash Standart (Mol go''shti)', 'Лаваш Стандарт (Говядина)', 'Tandirda pishgan xamir, qovurilgan mol go''shti, pomidor, kartoshka chipslari, sous', 'Традиционный лаваш из отборной говядины с томатами и хрустящими чипсами', 36000, NULL, 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=600&auto=format&fit=crop&q=80', 'hit', 1, 'b-chil'),
('lavash-2', 'lavash', 'Lavash Tovuqli (Pishloqli)', 'Лаваш Куриный с сыром', 'Shirin tovuq filesi, mayin pishloq, yangi pomidor va yengil sous', 'Сочное куриное филе, нежный сыр, свежие томаты', 34000, NULL, 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=600&auto=format&fit=crop&q=80', NULL, 1, 'b-chil'),
('burger-1', 'burger', 'Jangoo Trindwich', 'Джангоо Триндвич', 'Uchburchak shakldagi tosterda qovurilgan issiq non, go''sht va pishloq', 'Хрустящий треугольный сэндвич с мясом и расплавленным сыром', 28000, NULL, 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&auto=format&fit=crop&q=80', 'new', 1, 'b-chil'),
('gazaklar-1', 'gazaklar', 'Kartoshka Fri', 'Картофель Фри', 'Oltinrang qarsildoq kartoshka somonchalari', 'Золотистые хрустящие ломтики картофеля фри', 16000, NULL, 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600&auto=format&fit=crop&q=80', NULL, 1, 'b-chil'),
('ichimlik-1', 'ichimliklar', 'Coca-Cola 0.5L', 'Coca-Cola 0.5L', 'Muzdek tetiklashtiruvchi klassik gazli ichimlik', 'Освежающий прохладный классический напиток', 9000, NULL, 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80', NULL, 1, 'b-chil');

-- Seed Sample Orders
INSERT OR REPLACE INTO orders (id, date, items_json, subtotal, delivery_fee, discount, total, status, delivery_type, address, customer_name, customer_phone, branch_id, payment_method, phone, eta, created_at) VALUES
('JG-8942', 'Bugun, 09:15', '[{"cartItemId":"item-1","product":{"id":"chizzi-1","titleUz":"Chizzi Lavash Katta","price":42000,"image":"https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80"},"quantity":2,"totalItemPrice":84000},{"cartItemId":"item-2","product":{"id":"ichimlik-1","titleUz":"Coca-Cola 0.5L","price":9000,"image":"https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80"},"quantity":1,"totalItemPrice":9000}]', 93000, 12000, 0, 105000, 'cooking', 'delivery', 'Chilonzor 9-mavze, 24-uy', 'Azizbek Rahimov', '+998 (90) 123-45-67', 'b-chil', 'click', '+998 (90) 123-45-67', '20 daqiqa', 1732356900000),
('JG-8939', 'Bugun, 08:45', '[{"cartItemId":"item-3","product":{"id":"lavash-1","titleUz":"Lavash Standart","price":36000,"image":"https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=600&auto=format&fit=crop&q=80"},"quantity":1,"totalItemPrice":36000}]', 36000, 12000, 0, 48000, 'delivering', 'delivery', 'Novza metrosi, 14-uy', 'Madina Umarova', '+998 (97) 777-88-99', 'b-chil', 'payme', '+998 (97) 777-88-99', '10 daqiqa', 1732355100000);
