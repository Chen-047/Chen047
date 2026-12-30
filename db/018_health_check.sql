-- 2026-12-30 健檢
-- 1. 分享連結不再帶出同行朋友名字（companions）；其他內容不變
-- 2. 補上 4 張表 owner_id 外鍵的索引（Supabase 效能建議）
create or replace function public.get_shared_trip(p_token uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'festival', to_jsonb(f) - 'owner_id' - 'reminder_note' - 'note' - 'companions',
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
$function$;

create index if not exists app_settings_owner_idx on public.app_settings (owner_id);
create index if not exists foods_owner_idx on public.foods (owner_id);
create index if not exists sub_events_owner_idx on public.sub_events (owner_id);
create index if not exists vehicles_owner_idx on public.vehicles (owner_id);
