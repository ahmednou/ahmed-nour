-- Gamification profiles, 3-layer avatar personalization, and fair teacher overrides

alter table public.students
  add column if not exists gender text not null default 'male'
    check (gender in ('male', 'female')),
  add column if not exists dream_id text not null default 'doctor',
  add column if not exists avatar_mode text not null default 'initials'
    check (avatar_mode in ('initials', 'icon')),
  add column if not exists avatar_icon text not null default '🩺',
  add column if not exists avatar_bg_id text not null default 'navy',
  add column if not exists hide_from_honor_board boolean not null default false;

alter table public.exam_attempts
  add column if not exists teacher_star boolean not null default false,
  add column if not exists excused_cheat boolean not null default false,
  add column if not exists honor_revoked boolean not null default false;

alter table public.exams
  add column if not exists honor_board_enabled boolean not null default true;
