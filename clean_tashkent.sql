-- Purge Tashkent and Chilonzor remnants completely from D1

-- 1. Remove Tashkent branches
DELETE FROM branches WHERE id IN ('b-chil', 'b-amir', 'b-yunus');

-- 2. Ensure authentic Buvayda branches exist
INSERT OR REPLACE INTO branches (id, name_uz, name_ru, address_uz, address_ru, phone, is_open, status, rating, manager_name, work_hours)
VALUES 
('b-buv-markaz', 'Jangoo - Buvayda Markaz (Yangiqo''rg''on)', 'Jangoo - Бувайда Центр', 'Buvayda tumani, Yangiqo''rg''on shaharchasi, Mustaqillik shoh ko''chasi, 1-uy', 'Бувайдинский район, городок Янгикурган, ул. Мустакиллик, 1', '+998 (71) 200-88-00', 1, 'active', 4.9, 'Akmal Rahimov', '09:00 - 02:00'),
('b-jaloyir', 'Jangoo - Jaloyir Filiali', 'Jangoo - Жалоир', 'Buvayda tumani, Jaloyir MFY, Farg''ona yo''li, 15-uy', 'Бувайдинский район, с/с Джалаир, Ферганская дорога, 15', '+998 (71) 200-88-00', 1, 'active', 4.8, 'Nodirbek Yusupov', '09:00 - 01:00'),
('b-bachqir', 'Jangoo - Bachqir Filiali', 'Jangoo - Бачкир', 'Buvayda tumani, Bachqir MFY, 42-uy', 'Бувайдинский район, МСГ Бачкир, дом 42', '+998 (71) 200-88-00', 1, 'active', 4.7, 'Dilshod Soliyev', '09:00 - 00:00'),
('b-qum', 'Jangoo - Qumtepa Filiali', 'Jangoo - Кумтепа', 'Buvayda tumani, Qum MFY, Dehqonobod ko''chasi, 8-uy', 'Бувайдинский район, МСГ Кум, ул. Дехконабад, 8', '+998 (71) 200-88-00', 1, 'active', 4.8, 'Sardorbek Karimov', '09:00 - 01:00');

-- 3. Delete Tashkent staff accounts
DELETE FROM staff_accounts WHERE id IN ('staff-1', 'staff-2', 'staff-1795437922244') OR login IN ('rest_chilonzor', 'rest_amir', 'rest_chil');

-- 4. Ensure Buvayda staff accounts exist.
--    Passwords are NOT seeded: 'pbkdf2_sha256$disabled' can never match, so the
--    admin must set each password in the admin panel (Xodimlar -> parolni yangilash).
INSERT OR REPLACE INTO staff_accounts (id, name, phone, login, pass, role, branch_id, branch_name, is_active, created_at)
VALUES
('staff-buv-1', 'Buvayda Markaz Oshxonasi', '+998901234501', 'rest_buvayda', 'pbkdf2_sha256$disabled', 'restaurant', 'b-buv-markaz', 'Jangoo - Buvayda Markaz (Yangiqo''rg''on)', 1, '1700000000000'),
('staff-jal-1', 'Jaloyir Filiali Oshxonasi', '+998901234502', 'rest_jaloyir', 'pbkdf2_sha256$disabled', 'restaurant', 'b-jaloyir', 'Jangoo - Jaloyir Filiali', 1, '1700000000000'),
('staff-bac-1', 'Bachqir Filiali Oshxonasi', '+998901234503', 'rest_bachqir', 'pbkdf2_sha256$disabled', 'restaurant', 'b-bachqir', 'Jangoo - Bachqir Filiali', 1, '1700000000000'),
('staff-qum-1', 'Qum Filiali Oshxonasi', '+998901234504', 'rest_qum', 'pbkdf2_sha256$disabled', 'restaurant', 'b-qum', 'Jangoo - Qumtepa Filiali', 1, '1700000000000'),
('staff-k-704', 'Rustam Ergashov (Kuryer #K-704)', '+998901234505', 'kuryer_rustam', 'pbkdf2_sha256$disabled', 'courier', NULL, NULL, 1, '1700000000000'),
('staff-k-705', 'Jasur Bekzodov (Kuryer #K-705)', '+998901234506', 'kuryer_jasur', 'pbkdf2_sha256$disabled', 'courier', NULL, NULL, 1, '1700000000000');

-- 5. Update any orders that reference b-chil or Tashkent addresses
UPDATE orders 
SET branch_id = 'b-buv-markaz', 
    address = CASE 
      WHEN address LIKE '%Chilonzor%' THEN 'Buvayda tumani, Yangiqo''rg''on shaharchasi, Mustaqillik shoh ko''chasi, 24-uy'
      WHEN address LIKE '%Novza%' THEN 'Buvayda markaz, Paxtakor MFY, 14-uy'
      WHEN address LIKE '%Amir Temur%' THEN 'Buvayda tumani, Jaloyir MFY, Farg''ona yo''li, 60-uy'
      ELSE address 
    END
WHERE branch_id IN ('b-chil', 'b-amir', 'b-yunus') OR address LIKE '%Chilonzor%' OR address LIKE '%Novza%' OR address LIKE '%Amir Temur%';
