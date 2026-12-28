-- Student onboarding completion timestamp (nullable so both existing and new students see onboarding once)
alter table public.students
  add column if not exists onboarding_completed_at timestamptz;
