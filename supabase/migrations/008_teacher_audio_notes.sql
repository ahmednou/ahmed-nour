-- Add teacher voice note storage path to attempt_answers and allow signed-in teachers to upload/update voice notes in exam-uploads

alter table public.attempt_answers
  add column if not exists teacher_audio_path text;

drop policy if exists teacher_storage_insert on storage.objects;
create policy teacher_storage_insert on storage.objects
  for insert with check (bucket_id = 'exam-uploads' and public.is_teacher());

drop policy if exists teacher_storage_update on storage.objects;
create policy teacher_storage_update on storage.objects
  for update
  using (bucket_id = 'exam-uploads' and public.is_teacher())
  with check (bucket_id = 'exam-uploads' and public.is_teacher());
