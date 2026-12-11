-- 2026-12-11：交通方式、美食類型選「其他」時的自訂名稱（已套用到 Supabase；只新增）
alter table public.transports add column if not exists mode_other text;
alter table public.foods add column if not exists kind_other text;
