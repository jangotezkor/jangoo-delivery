-- Schema v4: Support / branding columns for app_settings
-- These columns are read and written by /api/settings but were never added by
-- the earlier schema files, so they are added here with ADD COLUMN.

ALTER TABLE app_settings ADD COLUMN font_family TEXT DEFAULT 'Inter';
ALTER TABLE app_settings ADD COLUMN support_phone TEXT DEFAULT '+998 90 000 00 00';
ALTER TABLE app_settings ADD COLUMN support_telegram TEXT DEFAULT '@jangoo_support';
ALTER TABLE app_settings ADD COLUMN support_address_uz TEXT DEFAULT 'Buvayda tumani, Yangiqo''rg''on shaharchasi';
ALTER TABLE app_settings ADD COLUMN support_working_hours TEXT DEFAULT '09:00 - 23:00';
ALTER TABLE app_settings ADD COLUMN accent_color TEXT DEFAULT '#FF6B00';
