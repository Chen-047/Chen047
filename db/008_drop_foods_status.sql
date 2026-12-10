-- 2026-12-10：美食不需要「想吃／吃過」狀態（網站合併後才套用，避免舊版頁面寫入失敗）
alter table public.foods drop column if exists status;
