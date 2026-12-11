-- 2026-12-11：主活動底下的「小活動」（簽名會、周邊販售、After Party…）（已套用到 Supabase；只新增）
-- 類型已於 013_sub_event_kinds.sql 改成通用分類
-- 權限與住房／交通／美食相同：已登入只能讀寫自己的資料；登入保護暫停時 anon 可讀寫，新資料歸網站主人
create table public.sub_events (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  festival_id  uuid not null references public.festivals(id) on delete cascade,
  name         text not null,
  kind         text not null default 'signing' check (kind in ('signing','merch','after_party','fan_meeting','other')),
  kind_other   text,            -- 類型選「其他」時的自訂名稱
  start_at     timestamp,       -- 和交通出發時間一樣用當地時間
  place        text,            -- 留空＝在主活動場地
  price        numeric(10,0),   -- 每人費用
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.sub_events (festival_id);
create trigger trg_sub_events_updated before update on public.sub_events for each row execute function public.set_updated_at();
alter table public.sub_events enable row level security;
create policy "sub_events_owner_rw" on public.sub_events for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "sub_events_anon_when_open" on public.sub_events for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.sub_events from anon, authenticated;
grant select, insert, update, delete on public.sub_events to anon, authenticated;
