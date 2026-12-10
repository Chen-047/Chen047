-- 2026-12-10：美食不需要「想吃／吃過」狀態（已於網站合併後套用到 Supabase）
alter table public.foods drop column if exists status;
