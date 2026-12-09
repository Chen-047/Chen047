-- 2026-12-09：活動類型選「其他」時的自訂名稱（已套用到 Supabase）
alter table public.festivals add column if not exists category_other text;
