-- 2026-12-18：行前清單（每個活動的待辦／打包清單，可勾選）（已套用到 Supabase；只新增）
-- 權限與住房／交通／小活動相同：已登入只能讀寫自己的資料；登入保護暫停時 anon 可讀寫，新資料歸網站主人
-- 建議清單（範本）寫在前端 js/checklist.js，不存資料庫
create table public.checklist_items (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  festival_id  uuid not null references public.festivals(id) on delete cascade,
  text         text not null check (length(text) between 1 and 200),
  done         boolean not null default false,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.checklist_items (festival_id);
create index on public.checklist_items (owner_id);
create trigger trg_checklist_items_updated before update on public.checklist_items for each row execute function public.set_updated_at();
alter table public.checklist_items enable row level security;
create policy "checklist_items_owner_rw" on public.checklist_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "checklist_items_anon_when_open" on public.checklist_items for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.checklist_items from anon, authenticated;
grant select, insert, update, delete on public.checklist_items to anon, authenticated;
