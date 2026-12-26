-- Per-exam scientific calculator toggle (defaults to false for mental-math exams)

alter table public.exams
  add column if not exists allow_calculator boolean not null default false;
