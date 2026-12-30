-- PMP-001 人生音樂 · 資料庫結構（Supabase / PostgreSQL）
-- 已於 2026-12-07 套用至 Supabase 專案 personlife-music（migration: create_pmp001_schema）
-- 欄位與 js/schema.js 保持一致；標註 [P2] 者為 Phase 2 預留欄位


-- 共用：自動更新 updated_at
create or replace function set_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;

-- ========== 活動 ==========
create table festivals (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  name             text not null,
  category         text not null default 'music_fest' check (category in ('music_fest','concert','exhibition','sports','travel','other')), -- 活動類型
  category_other   text,            -- 活動類型選「其他」時的自訂名稱
  start_date       date,
  end_date         date,
  city             text,
  venue            text,
  status           text not null default 'watching' check (status in ('watching','going','done','skip')),
  planning         boolean not null default false, -- 📌 待規劃：出現在「規劃中」與行前規劃
  ticket_sale_date date,        -- [P2] 推播提醒：售票日
  official_url     text,        -- [P2] 爬蟲來源
  ticket_url       text,        -- [P2] 爬蟲來源
  reminder_note    text,        -- [P2] 推播提醒備註
  budget           numeric,     -- 每人預算（db/015_budget.sql）
  friends          integer,     -- 同行朋友人數，不含自己（db/015_budget.sql）
  ticket_price     numeric,     -- 門票每人（db/015_budget.sql）
  note             text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ========== 參加紀錄 ==========
create table attendances (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  festival_id   uuid not null references festivals(id) on delete cascade,
  attended_date date,
  rating        smallint check (rating between 1 and 5),
  highlights    text,
  memo          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 美食清單 foods：見 db/007_foods.sql（2026-12-10 新增）；kind_other 見 db/011_other_names.sql
-- 小活動 sub_events（主活動底下的演出、見面、聚餐、購物、參觀、體驗）：見 db/012_sub_events.sql、db/013_sub_event_kinds.sql（2026-12-11 新增）
-- 我的車 vehicles（油耗、油品，給油錢試算）：見 db/010_fuel.sql（2026-12-11 新增）
-- 行前清單 checklist_items（每個活動的待辦／打包清單，可勾選）：見 db/014_checklist.sql（2026-12-18 新增）
-- 我的清單範本 checklist_templates、分享行程 shares 與唯讀函式 get_shared_trip：見 db/016_templates_shares.sql（2026-12-27 新增）
-- 實際花費 expenses 與活動的同行朋友名字 festivals.companions：見 db/017_expenses.sql（2026-12-29 新增）
-- 健檢：分享連結不帶同行朋友名字、補 owner_id 索引：見 db/018_health_check.sql（2026-12-30）
-- pstack 健檢：子資料只能掛在自己的活動底下（防止別的帳號替你的活動建分享、塞資料）：見 db/019_child_owner_check.sql（2026-12-30，已套用）

-- ========== 行前規劃：住房 ==========
create table lodgings (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  festival_id      uuid not null references festivals(id) on delete cascade,
  name             text not null,
  address          text,
  check_in         date,
  check_out        date,
  price            numeric(10,0),
  status           text not null default 'idea' check (status in ('idea','booked','paid','cancelled')),
  booking_deadline date,        -- [P2] 推播提醒：訂房截止日
  cancel_deadline  date,        -- [P2] 推播提醒：免費取消期限
  booking_url      text,
  reminder_note    text,        -- [P2]
  note             text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ========== 行前規劃：交通 ==========
create table transports (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  festival_id       uuid not null references festivals(id) on delete cascade,
  direction         text not null default 'go' check (direction in ('go','back','round')),
  mode              text not null default 'hsr' check (mode in ('hsr','train','metro','bus','flight','car','shuttle','other')),
  mode_other        text,            -- 交通方式選「其他」時的自訂名稱
  depart_at         timestamp,
  from_place        text,
  to_place          text,
  price             numeric(10,0),   -- 開車時為油錢
  parking_fee       numeric(10,0),   -- 開車：停車費
  etc_fee           numeric(10,0),   -- 開車：ETC 過路費
  freeway_km        numeric(6,1),    -- 開車：收費國道里程（留空＝自動估算，用於 ETC 試算）
  holiday           boolean not null default false, -- 開車：連假（單一費率每公里 0.9 元、沒有 20 公里免費）
  fuel_economy      numeric(4,1) check (fuel_economy > 0), -- 開車：這趟的油耗（公里／公升，留空＝用「我的車」）
  parking_place     text,            -- 開車：停車場
  status            text not null default 'idea' check (status in ('idea','booked','paid')),
  booking_open_date date,       -- [P2] 推播提醒：開放訂票日（如高鐵 28 天前）
  booking_url       text,
  reminder_note     text,       -- [P2]
  note              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- updated_at triggers + RLS
-- 下方為建表當時（尚未登入）的開放政策；加上登入後已由 db/002_login_lockdown.sql
-- 改為「只有已登入且 owner_id = 自己」可讀寫，anon 無任何權限。
do $$
declare t text;
begin
  foreach t in array array['festivals','attendances','lodgings','transports'] loop
    execute format('create trigger trg_%1$s_updated before update on %1$s for each row execute function set_updated_at()', t);
    execute format('alter table %1$s enable row level security', t);
    execute format('create policy "%1$s_public_rw" on %1$s for all to anon, authenticated using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %1$s to anon, authenticated', t);
  end loop;
end $$;

create index on attendances (festival_id);
create index on lodgings (festival_id);
create index on transports (festival_id);

-- [P2] 推播用：所有未來的關鍵日期（排程腳本每天查詢此 view 即可）
create view upcoming_reminders with (security_invoker = true) as
  select 'festival' as source, id as source_id, id as festival_id, '售票日' as label, ticket_sale_date as remind_date, reminder_note from festivals where ticket_sale_date >= current_date
  union all select 'festival', id, id, '活動開始', start_date, reminder_note from festivals where start_date >= current_date
  union all select 'lodging', id, festival_id, '訂房截止', booking_deadline, reminder_note from lodgings where booking_deadline >= current_date
  union all select 'lodging', id, festival_id, '免費取消期限', cancel_deadline, reminder_note from lodgings where cancel_deadline >= current_date
  union all select 'transport', id, festival_id, '開放訂票', booking_open_date, reminder_note from transports where booking_open_date >= current_date;

grant select on upcoming_reminders to anon, authenticated;
