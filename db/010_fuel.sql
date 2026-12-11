-- 2026-12-11：開車油錢自動試算（已套用到 Supabase；只新增，不影響舊資料）
-- 我的車：在「設定」填一次油耗和油品
create table public.vehicles (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  name          text not null default '我的車',
  fuel_economy  numeric(4,1) check (fuel_economy > 0),       -- 平均油耗（公里／公升）
  fuel_type     text not null default '95' check (fuel_type in ('92','95','98','diesel')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_vehicles_updated before update on public.vehicles for each row execute function public.set_updated_at();
alter table public.vehicles enable row level security;
create policy "vehicles_owner_rw" on public.vehicles for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "vehicles_anon_when_open" on public.vehicles for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.vehicles from anon, authenticated;
grant select, insert, update, delete on public.vehicles to anon, authenticated;

-- 交通：借別人的車時，這趟另外填油耗（蓋過「我的車」）
alter table public.transports add column fuel_economy numeric(4,1) check (fuel_economy > 0);
