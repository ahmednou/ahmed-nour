-- Multi-teacher Gemini API key storage + Pacific-day quota tracking (service_role only)

create table if not exists public.teacher_api_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  api_key text not null,
  key_hint text not null,
  added_by_email text not null,
  daily_limit int not null default 20 check (daily_limit > 0),
  used_today int not null default 0 check (used_today >= 0),
  usage_day text not null default '',
  is_active boolean not null default false,
  last_error text not null default '',
  created_at timestamptz not null default now()
);

alter table public.teacher_api_keys enable row level security;

revoke all on public.teacher_api_keys from anon, authenticated;
grant all on public.teacher_api_keys to service_role;
