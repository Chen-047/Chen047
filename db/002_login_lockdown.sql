-- PMP-001 加上登入後的權限收緊（網站登入版上線、確認能登入後才執行）
-- ✅ 已於 2026-12-08 套用（migration login_lockdown），既有資料已歸給網站主人帳號
-- 1. 既有資料（owner_id 為空）歸給網站主人的帳號
-- 2. 每張表只允許「已登入且 owner_id = 自己」讀寫；未登入（anon）完全無法存取
-- 使用前把 :owner 換成自己帳號的 uuid（Supabase → Authentication → Users）

do $$
declare
  t text;
  owner uuid := ':owner';
begin
  foreach t in array array['festivals','artists','festival_artists','attendances','lodgings','transports'] loop
    execute format('update %1$I set owner_id = %2$L where owner_id is null', t, owner);
    execute format('alter table %1$I alter column owner_id set not null', t);
    execute format('drop policy if exists "%1$s_public_rw" on %1$I', t);
    execute format('create policy "%1$s_owner_rw" on %1$I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('revoke all on %1$I from anon', t);
    execute format('create index if not exists %1$s_owner_idx on %1$I (owner_id)', t);
  end loop;
end $$;

revoke all on upcoming_reminders from anon;
