-- 2026-12-26：活動加預算、同行人數、門票（預算進度條與匯出行程預設值；只新增）
alter table public.festivals add column if not exists budget numeric check (budget is null or budget >= 0);
alter table public.festivals add column if not exists friends integer check (friends is null or friends between 0 and 50);
alter table public.festivals add column if not exists ticket_price numeric check (ticket_price is null or ticket_price >= 0);
