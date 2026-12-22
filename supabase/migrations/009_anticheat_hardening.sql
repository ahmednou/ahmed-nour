-- Anti-cheat hardening: per-exam max_cheat_exits + expanded attempt_events types + updated strike counter

alter table public.exams
  add column if not exists max_cheat_exits int not null default 0
  check (max_cheat_exits >= 0 and max_cheat_exits <= 20);

alter table public.attempt_events
  drop constraint if exists attempt_events_event_type_check;

alter table public.attempt_events
  add constraint attempt_events_event_type_check
  check (event_type in (
    'tab_hidden',
    'tab_visible',
    'window_blur',
    'warning_shown',
    'camera_fallback_open',
    'device_switch',
    'rapid_exits',
    'session_resume',
    'fullscreen_exit',
    'split_screen',
    'copy_paste',
    'screenshot_key',
    'devtools_key',
    'auto_submit_cheat'
  ));

create or replace function public.sync_attempt_cheat_count(p_attempt_id uuid)
returns int
language sql
security definer
set search_path = public
as $$
  update public.exam_attempts a
  set cheat_exit_count = (
    select count(*)::int
    from public.attempt_events e
    where e.attempt_id = p_attempt_id
      and e.event_type in ('tab_hidden', 'window_blur', 'rapid_exits', 'fullscreen_exit', 'split_screen')
  )
  where a.id = p_attempt_id
  returning a.cheat_exit_count;
$$;

revoke all on function public.sync_attempt_cheat_count(uuid) from public, anon, authenticated;
grant execute on function public.sync_attempt_cheat_count(uuid) to service_role;
