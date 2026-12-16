-- Dedicated Supabase schema for Arabic Math Online Exam System

create extension if not exists pgcrypto;

create table if not exists public.teacher_allowlist (
  email text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  student_phone text not null unique,
  guardian_phone text not null,
  pin_code text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  grade_level text not null default '',
  duration_minutes int not null check (duration_minutes > 0),
  open_at timestamptz not null,
  close_at timestamptz not null,
  is_published boolean not null default false,
  photos_deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.exam_versions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  version_number int not null check (version_number between 1 and 5),
  verified_by_agent_at timestamptz,
  unique (exam_id, version_number)
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_version_id uuid not null references public.exam_versions(id) on delete cascade,
  order_index int not null,
  question_type text not null check (question_type in ('mcq', 'written_steps', 'mcq_with_steps')),
  prompt_text text not null,
  diagram_url text,
  choices jsonb,
  answer_template jsonb,
  require_photo boolean not null default false,
  correct_answer jsonb not null,
  reference_steps text not null default '',
  max_points numeric not null default 1
);

create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  exam_version_id uuid not null references public.exam_versions(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete cascade,
  session_token uuid not null unique default gen_random_uuid(),
  started_at timestamptz not null default now(),
  effective_deadline timestamptz not null,
  submitted_at timestamptz,
  client_ip text,
  status text not null default 'in_progress' check (status in ('in_progress', 'grading', 'awaiting_teacher', 'confirmed')),
  ai_total_score numeric,
  teacher_total_score numeric,
  has_uncertain_flags boolean not null default false,
  cheat_exit_count int not null default 0,
  confirmed_at timestamptz,
  unique (exam_id, student_id)
);

create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_choice text,
  template_values jsonb not null default '{}'::jsonb,
  photo_path text,
  first_opened_at timestamptz,
  last_closed_at timestamptz,
  total_seconds int not null default 0,
  reopen_count int not null default 0,
  ai_score numeric,
  ai_feedback_ar text,
  ai_uncertain boolean not null default false,
  ai_question_for_teacher text,
  teacher_score numeric,
  teacher_note text,
  unique (attempt_id, question_id)
);

create table if not exists public.attempt_events (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid references public.questions(id) on delete set null,
  event_type text not null check (event_type in ('tab_hidden', 'tab_visible', 'window_blur', 'warning_shown', 'camera_fallback_open')),
  occurred_at timestamptz not null default now(),
  duration_away_seconds int
);

create index if not exists idx_exam_attempts_exam on public.exam_attempts(exam_id);
create index if not exists idx_attempt_answers_attempt on public.attempt_answers(attempt_id);
create index if not exists idx_attempt_events_attempt_time on public.attempt_events(attempt_id, occurred_at);

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.teacher_allowlist t
    where lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.teacher_allowlist enable row level security;
alter table public.students enable row level security;
alter table public.exams enable row level security;
alter table public.exam_versions enable row level security;
alter table public.questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.attempt_events enable row level security;

-- Strict RLS: NO public anon policies; students go solely through Edge Functions.
create policy teacher_allowlist_self on public.teacher_allowlist
  for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

create policy teacher_all_students on public.students for all using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all_exams on public.exams for all using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all_versions on public.exam_versions for all using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all_questions on public.questions for all using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all_attempts on public.exam_attempts for all using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all_answers on public.attempt_answers for all using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all_events on public.attempt_events for all using (public.is_teacher()) with check (public.is_teacher());

-- Private storage bucket for cropped handwritten answers
insert into storage.buckets (id, name, public)
values ('exam-uploads', 'exam-uploads', false)
on conflict (id) do nothing;

create policy teacher_storage_read on storage.objects
  for select using (bucket_id = 'exam-uploads' and public.is_teacher());

create policy teacher_storage_delete on storage.objects
  for delete using (bucket_id = 'exam-uploads' and public.is_teacher());

-- Table privileges for signed-in teachers (still gated by RLS + teacher_allowlist)
grant usage on schema public to authenticated;
grant execute on function public.is_teacher() to authenticated;
grant select on public.teacher_allowlist to authenticated;
grant select, insert, update, delete on
  public.students,
  public.exams,
  public.exam_versions,
  public.questions,
  public.exam_attempts,
  public.attempt_answers,
  public.attempt_events
to authenticated;

-- Ensure Edge Functions (service_role) have full access
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
