-- 2026-12-27：我的清單範本、分享行程連結（已套用到 Supabase；只新增）
-- 權限與其他資料表相同：已登入只能讀寫自己的資料；登入保護暫停時 anon 可讀寫，新資料歸網站主人

-- ========== 我的清單範本：常帶的東西，新活動一鍵加入行前清單 ==========
create table public.checklist_templates (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  text         text not null check (length(text) between 1 and 200),
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.checklist_templates (owner_id);
create trigger trg_checklist_templates_updated before update on public.checklist_templates for each row execute function public.set_updated_at();
alter table public.checklist_templates enable row level security;
create policy "checklist_templates_owner_rw" on public.checklist_templates for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "checklist_templates_anon_when_open" on public.checklist_templates for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.checklist_templates from anon, authenticated;
grant select, insert, update, delete on public.checklist_templates to anon, authenticated;

-- ========== 分享行程：id 本身就是分享連結的代碼（隨機 UUID，猜不到） ==========
create table public.shares (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  festival_id  uuid not null references public.festivals(id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.shares (festival_id);
create index on public.shares (owner_id);
create trigger trg_shares_updated before update on public.shares for each row execute function public.set_updated_at();
alter table public.shares enable row level security;
create policy "shares_owner_rw" on public.shares for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "shares_anon_when_open" on public.shares for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.shares from anon, authenticated;
grant select, insert, update, delete on public.shares to anon, authenticated;

-- 朋友打開分享連結時讀取的唯讀資料：只回傳這一場活動的行程
-- 不含：擁有者、提醒備註，以及活動／住房／交通的備註（可能有訂位代號）；已取消的住房不列
create or replace function public.get_shared_trip(p_token uuid) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'festival', to_jsonb(f) - 'owner_id' - 'reminder_note' - 'note',
    'lodgings', coalesce((select jsonb_agg(to_jsonb(l) - 'owner_id' - 'reminder_note' - 'note' order by l.check_in nulls last)
                          from public.lodgings l where l.festival_id = f.id and l.status <> 'cancelled'), '[]'::jsonb),
    'transports', coalesce((select jsonb_agg(to_jsonb(t) - 'owner_id' - 'reminder_note' - 'note' order by t.depart_at nulls last)
                            from public.transports t where t.festival_id = f.id), '[]'::jsonb),
    'sub_events', coalesce((select jsonb_agg(to_jsonb(e) - 'owner_id' order by e.start_at nulls last)
                            from public.sub_events e where e.festival_id = f.id), '[]'::jsonb),
    'foods', coalesce((select jsonb_agg(to_jsonb(g) - 'owner_id' order by g.created_at)
                       from public.foods g where g.festival_id = f.id), '[]'::jsonb),
    'shared_at', s.created_at
  )
  from public.shares s join public.festivals f on f.id = s.festival_id
  where s.id = p_token;
$$;
revoke all on function public.get_shared_trip(uuid) from public;
grant execute on function public.get_shared_trip(uuid) to anon, authenticated;
