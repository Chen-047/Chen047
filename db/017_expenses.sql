-- 2026-12-29：實際花費與分帳（已套用到 Supabase；只新增）
-- 權限與其他資料表相同：已登入只能讀寫自己的資料；登入保護暫停時 anon 可讀寫，新資料歸網站主人

-- 活動的同行朋友名字（逗號或頓號分隔），分帳時選誰付錢、誰要分
alter table public.festivals add column if not exists companions text check (companions is null or length(companions) <= 500);

-- ========== 實際花費：活動中隨手記誰付了什麼，活動後算出誰該給誰多少 ==========
create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid default coalesce(auth.uid(), private.site_owner()) references auth.users(id),
  festival_id  uuid not null references public.festivals(id) on delete cascade,
  title        text not null check (length(title) between 1 and 100),
  category     text not null default 'other' check (category in ('lodging', 'transport', 'food', 'ticket', 'shopping', 'other')),
  amount       numeric(10, 0) not null check (amount >= 0 and amount <= 10000000),
  payer        text not null default '我' check (length(payer) between 1 and 40),
  split_among  text[] not null default '{}',   -- 空的代表全部人平分
  spent_on     date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.expenses (festival_id);
create index on public.expenses (owner_id);
create trigger trg_expenses_updated before update on public.expenses for each row execute function public.set_updated_at();
alter table public.expenses enable row level security;
create policy "expenses_owner_rw" on public.expenses for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "expenses_anon_when_open" on public.expenses for all to anon
  using ((select private.login_open()))
  with check ((select private.login_open()) and owner_id = (select private.site_owner()));
revoke all on public.expenses from anon, authenticated;
grant select, insert, update, delete on public.expenses to anon, authenticated;
