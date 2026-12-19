-- Student grade_level + per-student exam retake grants (post-deadline support)

alter table public.students
  add column if not exists grade_level text not null default '';

create table if not exists public.exam_retake_grants (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (exam_id, student_id)
);

create index if not exists idx_exam_retake_grants_student on public.exam_retake_grants(student_id);

alter table public.exam_retake_grants enable row level security;

create policy teacher_all_retake_grants on public.exam_retake_grants
  for all using (public.is_teacher()) with check (public.is_teacher());

grant select, insert, update, delete on public.exam_retake_grants to authenticated;
grant all on public.exam_retake_grants to service_role;
revoke all on all tables in schema public from anon;
