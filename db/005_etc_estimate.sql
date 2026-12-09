-- 2026-12-09：開車 ETC 試算用欄位（已套用到 Supabase）
alter table public.transports add column if not exists freeway_km numeric(6,1);
alter table public.transports add column if not exists holiday boolean not null default false;
