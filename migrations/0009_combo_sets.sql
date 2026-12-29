-- 0009 combo sets (2026-12). Safe to run again: existing rows (and edited prices) are left alone.
-- price     = APPROXIMATE discounted price until the contracts with the kitchens are signed.
-- old_price = the separate total of the items in the set.
-- Each set takes the photo and the branch of its main item; an inline (data:) photo is never copied.

INSERT OR IGNORE INTO categories (id, name_uz, name_ru, icon, badge, sort_order) VALUES
('kombo', 'Setlar', 'Сеты', '🍱', NULL, 2);

-- lavash-1 + fri + cola
INSERT OR IGNORE INTO products (id, category_id, title_uz, title_ru, description_uz, description_ru, price, old_price, image, badge, in_stock, branch_id) VALUES
('kombo-lavash', 'kombo', 'Lavash set', 'Лаваш сет',
 'Tarkibi: Lavash Standart (mol go''shti) + Kartoshka Fri + Coca-Cola 0.5L',
 'Состав: Лаваш Стандарт (говядина) + Картофель Фри + Coca-Cola 0.5L',
 55000, 61000,
 COALESCE((SELECT image FROM products WHERE id = 'lavash-1' AND (image LIKE 'https://%' OR image LIKE '/%')), 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80'),
 NULL, 1, (SELECT branch_id FROM products WHERE id = 'lavash-1'));

-- lavash-2 + fri + cola
INSERT OR IGNORE INTO products (id, category_id, title_uz, title_ru, description_uz, description_ru, price, old_price, image, badge, in_stock, branch_id) VALUES
('kombo-tovuq', 'kombo', 'Tovuqli set', 'Куриный сет',
 'Tarkibi: Lavash Tovuqli (pishloqli) + Kartoshka Fri + Coca-Cola 0.5L',
 'Состав: Лаваш Куриный с сыром + Картофель Фри + Coca-Cola 0.5L',
 53000, 59000,
 COALESCE((SELECT image FROM products WHERE id = 'lavash-2' AND (image LIKE 'https://%' OR image LIKE '/%')), 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=600&auto=format&fit=crop&q=80'),
 NULL, 1, (SELECT branch_id FROM products WHERE id = 'lavash-2'));

-- chizzi-2 + fri + cola
INSERT OR IGNORE INTO products (id, category_id, title_uz, title_ru, description_uz, description_ru, price, old_price, image, badge, in_stock, branch_id) VALUES
('kombo-burger', 'kombo', 'Burger set', 'Бургер сет',
 'Tarkibi: Chizzi Burger + Kartoshka Fri + Coca-Cola 0.5L',
 'Состав: Чиззи Бургер + Картофель Фри + Coca-Cola 0.5L',
 57000, 63000,
 COALESCE((SELECT image FROM products WHERE id = 'chizzi-2' AND (image LIKE 'https://%' OR image LIKE '/%')), 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80'),
 NULL, 1, (SELECT branch_id FROM products WHERE id = 'chizzi-2'));

-- 2 x lavash-1 + 2 x lavash-2 + 2 x fri + 2 x cola
INSERT OR IGNORE INTO products (id, category_id, title_uz, title_ru, description_uz, description_ru, price, old_price, image, badge, in_stock, branch_id) VALUES
('kombo-oila', 'kombo', 'Oilaviy set', 'Семейный сет',
 'Tarkibi: 2 x Lavash Standart (mol go''shti) + 2 x Lavash Tovuqli (pishloqli) + 2 x Kartoshka Fri + 2 x Coca-Cola 0.5L',
 'Состав: 2 x Лаваш Стандарт (говядина) + 2 x Лаваш Куриный с сыром + 2 x Картофель Фри + 2 x Coca-Cola 0.5L',
 169000, 190000,
 COALESCE((SELECT image FROM products WHERE id = 'lavash-1' AND (image LIKE 'https://%' OR image LIKE '/%')), 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80'),
 NULL, 1, (SELECT branch_id FROM products WHERE id = 'lavash-1'));
