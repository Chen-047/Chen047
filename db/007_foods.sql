-- 2026-12-10：行前規劃「美食」清單（已套用到 Supabase）
-- 權限與住房／交通相同：已登入只能讀寫自己的資料；登入保護暫停時 anon 可讀寫，新資料歸網站主人
create table public.foods (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  festival_id  uuid not null references public.festivals(id) on delete cascade,
  name         text not null,
  kind         text not null default 'snack' check (kind in ('snack','restaurant','cafe','brunch','late_night','bar','other')),
  address      text,
  budget       numeric(10,0),   -- 每人預算
  status       text not null default 'want' check (status in ('want','ate')),
  rating       smallint check (rating between 1 and 5),
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.foods (festival_id);
create trigger trg_foods_updated before update on public.foods for each row execute function public.set_updated_at();
alter table public.foods enable row level security;
create policy "foods_owner_rw" on public.foods for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "foods_anon_when_open" on public.foods for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.foods from anon, authenticated;
grant select, insert, update, delete on public.foods to anon, authenticated;
