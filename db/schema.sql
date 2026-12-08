-- PMP-001 人生音樂 · 資料庫結構（Supabase / PostgreSQL）
-- 已於 2026-12-07 套用至 Supabase 專案 personlife-music（migration: create_pmp001_schema）
-- 欄位與 js/schema.js 保持一致；標註 [P2] 者為 Phase 2 預留欄位


-- 共用：自動更新 updated_at
create or replace function set_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;

-- ========== 音樂祭 ==========
create table festivals (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  name             text not null,
  scale            text not null default 'large' check (scale in ('large','medium')), -- [P2] 中型活動擴充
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
  note             text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ========== 目標藝人 ==========
create table artists (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  name         text not null,
  priority     text not null default 'mid' check (priority in ('high','mid','low')),
  official_url text,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ========== 音樂祭 × 藝人（陣容，多對多）==========
create table festival_artists (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid default auth.uid() references auth.users(id), -- 預留：加登入時使用
  festival_id uuid not null references festivals(id) on delete cascade,
  artist_id   uuid not null references artists(id) on delete cascade,
  performance_date date,        -- 預留：演出日
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (festival_id, artist_id)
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
  direction         text not null default 'go' check (direction in ('go','back','local')),
  mode              text not null default 'hsr' check (mode in ('hsr','train','bus','flight','car','shuttle','other')),
  depart_at         timestamp,
  from_place        text,
  to_place          text,
  price             numeric(10,0),   -- 開車時為油錢
  parking_fee       numeric(10,0),   -- 開車：停車費
  etc_fee           numeric(10,0),   -- 開車：ETC 過路費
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
-- ⚠ 目前「不做登入」：政策允許任何持有網址與 publishable key 的人讀寫。
--   之後要加登入時，把下方 policy 換成：
--   using (owner_id = auth.uid()) with check (owner_id = auth.uid())，並只授權給 authenticated。
do $$
declare t text;
begin
  foreach t in array array['festivals','artists','festival_artists','attendances','lodgings','transports'] loop
    execute format('create trigger trg_%1$s_updated before update on %1$s for each row execute function set_updated_at()', t);
    execute format('alter table %1$s enable row level security', t);
    execute format('create policy "%1$s_public_rw" on %1$s for all to anon, authenticated using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %1$s to anon, authenticated', t);
  end loop;
end $$;

create index on festival_artists (festival_id);
create index on festival_artists (artist_id);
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
