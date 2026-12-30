-- 2026-12-30 健檢（pstack）：子資料只能掛在自己的活動底下
-- 原本 RLS 只檢查新資料的 owner_id 是自己，沒檢查 festival_id 是誰的活動；
-- 外鍵檢查不受 RLS 限制，所以別的帳號可以替你的活動建分享連結、塞住房等資料。
-- 這個觸發器在新增／修改時要求：活動的擁有者 = 這筆資料的擁有者。
create or replace function private.check_festival_owner()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.festival_id is not null and not exists (
    select 1 from public.festivals f where f.id = new.festival_id and f.owner_id = new.owner_id
  ) then
    raise exception '只能在自己的活動底下新增資料' using errcode = '42501';
  end if;
  return new;
end;
$function$;

revoke all on function private.check_festival_owner() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['attendances','checklist_items','expenses','foods','lodgings','shares','sub_events','transports'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_festival_owner', t);
    execute format('create trigger %I before insert or update of festival_id, owner_id on public.%I for each row execute function private.check_festival_owner()', t || '_festival_owner', t);
  end loop;
end $$;
