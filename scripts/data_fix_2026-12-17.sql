-- One-off data fix for the live D1 (jangoo-db), 2026-12-17.
-- Backup of the rows before this change: D:\jango tezkor\backups\d1-before-customer-fix-2026-12-17\jangoo-db-full.sql
-- Run: npx wrangler d1 execute jangoo-db --remote --file scripts/data_fix_2026-12-17.sql

-- Category names were cut off ("Chizzi C..", "Trindwic..") or in the wrong language ("Novinki").
UPDATE categories SET name_uz = 'Chizzi', name_ru = 'Чиззи', badge = 'Xit' WHERE id = 'chizzi';
UPDATE categories SET name_uz = 'Aksiyalar', name_ru = 'Акции' WHERE id = 'aksiyalar';
UPDATE categories SET name_uz = 'Yangiliklar', name_ru = 'Новинки', badge = 'Yangi' WHERE id = 'yangiliklar';
UPDATE categories SET name_uz = 'Trindvich', name_ru = 'Триндвич' WHERE id = 'burger';

-- Banner b3 advertised a "Combo 20%" discount that does not exist (no promo code or product behind it).
DELETE FROM banners WHERE id = 'b3';

-- Stories promised 10% cashback / free food; the real rule is 5% cashback, coins cover up to 30% of an order.
UPDATE stories SET slides_json = '[{"id":"sl3","image":"https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=800&q=80","titleUz":"5% keshbek!","titleRu":"Кэшбэк 5%!","subtitleUz":"Har bir yetkazilgan buyurtmadan J-Coins to''plang","subtitleRu":"Копите J-Coins с каждого доставленного заказа","actionTextUz":"Batafsil","actionTextRu":"Подробнее"}]' WHERE id = 's3';
UPDATE stories SET slides_json = '[{"id":"sl5","image":"https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80","titleUz":"J-Coins tizimi","titleRu":"Система J-Coins","subtitleUz":"To''plang va keyingi buyurtmaning 30% gacha qismini to''lang","subtitleRu":"Копите и оплачивайте до 30% следующего заказа","actionTextUz":"Boshlash","actionTextRu":"Начать"}]' WHERE id = 's5';

-- lavash-1 showed a burger photo.
UPDATE products SET image = 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&auto=format&fit=crop&q=80' WHERE id = 'lavash-1';

-- Support contact: the old @jangoo_support handle is not a working account; point to the bot until a real one exists.
-- Working hours match the latest-closing branch (Buvayda markaz, 09:00-02:00).
UPDATE app_settings SET
  support_telegram = '@Jangoo_Tezkor_bot',
  support_working_hours = 'Har kuni 09:00–02:00',
  announcement_banner_uz = '⚡️ Tezkor yetkazish ~30 daqiqada!'
WHERE id = 'global';
