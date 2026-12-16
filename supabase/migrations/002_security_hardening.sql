-- Security hardening: PIN brute-force rate limit + device_switch / rapid_exits events

alter table public.students
  add column if not exists pin_failed_attempts int not null default 0,
  add column if not exists pin_locked_until timestamptz;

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
    'rapid_exits'
  ));
