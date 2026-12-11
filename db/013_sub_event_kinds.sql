-- 2026-12-11：小活動類型改成通用分類（表演、見面、聚餐、購物、參觀、體驗、其他）
-- 步驟 1（已套用，網站合併前）：新舊類型都允許，預設改成 show
alter table public.sub_events drop constraint sub_events_kind_check;
alter table public.sub_events add constraint sub_events_kind_check check (kind in ('show','meet','dining','shopping','sightseeing','workshop','other','signing','merch','after_party','fan_meeting'));
alter table public.sub_events alter column kind set default 'show';
-- 步驟 2（網站合併後再套用）：拿掉舊類型
-- alter table public.sub_events drop constraint sub_events_kind_check;
-- alter table public.sub_events add constraint sub_events_kind_check check (kind in ('show','meet','dining','shopping','sightseeing','workshop','other'));
