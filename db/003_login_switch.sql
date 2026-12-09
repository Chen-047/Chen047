-- PMP-001 登入保護開關（✅ 已於 2026-12-09 套用：drop_scale_add_login_switch、tighten_app_settings_grants、app_settings_anon_column_only）
-- 網站「設定」頁可暫停／開啟登入保護（只有網站主人帳號能切換）
-- 暫停時：未登入（anon）也可讀寫；新資料一律歸網站主人，重新開啟後不會遺失
-- 同一批也刪除了已不使用的 festivals.scale（改用 category）

alter table public.festivals drop column if exists scale;

create table public.app_settings (
  id             int primary key default 1 check (id = 1),
  login_required boolean not null default true,
  owner_id       uuid not null references auth.users(id),
  updated_at     timestamptz not null default now()
);
-- insert into public.app_settings (id, login_required, owner_id) values (1, true, '<網站主人 uuid>');
alter table public.app_settings enable row level security;
create policy "app_settings_read" on public.app_settings for select to anon, authenticated using (true);
create policy "app_settings_owner_update" on public.app_settings for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.app_settings from anon, authenticated;
grant select (login_required) on public.app_settings to anon;
grant select on public.app_settings to authenticated;
grant update (login_required, updated_at) on public.app_settings to authenticated;
create trigger trg_app_settings_updated before update on public.app_settings for each row execute function public.set_updated_at();

-- 輔助函式放在不對外公開的 schema（不會出現在 REST API）
create schema if not exists private;
grant usage on schema private to anon, authenticated;
create or replace function private.login_open() returns boolean
  language sql stable security definer set search_path = '' as
  $$ select coalesce((select not login_required from public.app_settings where id = 1), false) $$;
create or replace function private.site_owner() returns uuid
  language sql stable security definer set search_path = '' as
  $$ select owner_id from public.app_settings where id = 1 $$;
revoke all on function private.login_open(), private.site_owner() from public;
grant execute on function private.login_open(), private.site_owner() to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['festivals','attendances','lodgings','transports'] loop
    execute format('alter table public.%1$I alter column owner_id set default coalesce(auth.uid(), private.site_owner())', t);
    execute format('create policy "%1$s_anon_when_open" on public.%1$I for all to anon using ((select private.login_open())) with check ((select private.login_open()) and owner_id = (select private.site_owner()))', t);
    execute format('grant select, insert, update, delete on public.%1$I to anon', t);
  end loop;
end $$;
grant select on public.upcoming_reminders to anon;
