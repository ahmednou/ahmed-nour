-- Short memorable exam codes for clean student URLs (?c=3s)

alter table public.exams
  add column if not exists short_code text;

create unique index if not exists idx_exams_short_code
  on public.exams (lower(short_code))
  where short_code is not null and short_code <> '';

update public.exams set short_code = '1s'
  where id = 'd6449d1a-97e0-4696-aaac-57898a7a739b' and (short_code is null or short_code = '');

update public.exams set short_code = '3s'
  where id = '9910aeb9-3151-4a8f-bc92-0b46b5760836' and (short_code is null or short_code = '');
