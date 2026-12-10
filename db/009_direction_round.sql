-- 2026-12-10：交通方向拿掉「當地移動」，新增「去回程」（round）
-- 步驟 1（已套用，網站合併前）：允許 round
alter table public.transports drop constraint transports_direction_check;
alter table public.transports add constraint transports_direction_check check (direction = any (array['go','back','round','local']));
-- 步驟 2（網站合併後才套用）：拿掉 local
-- alter table public.transports drop constraint transports_direction_check;
-- alter table public.transports add constraint transports_direction_check check (direction = any (array['go','back','round']));
