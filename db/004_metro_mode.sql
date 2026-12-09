-- 2026-12-09：交通方式新增「捷運」（metro），已套用到 Supabase
alter table public.transports drop constraint transports_mode_check;
alter table public.transports add constraint transports_mode_check
  check (mode = any (array['hsr','train','metro','bus','flight','car','shuttle','other']));
