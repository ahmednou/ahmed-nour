-- Prevent duplicate student names regardless of spaces, diacritics, or Arabic letter variants (أ/إ/آ/ٱ -> ا, ة -> ه, ى -> ي)

create or replace function public.normalize_arabic_name(raw text)
returns text
language sql
immutable
as $$
  select lower(
    trim(
      regexp_replace(
        translate(
          regexp_replace(coalesce(raw, ''), E'[\u064B-\u065F\u0670\u0640]', '', 'g'),
          'أإآٱةى',
          'ااااهي'
        ),
        '\s+',
        ' ',
        'g'
      )
    )
  );
$$;

create unique index if not exists idx_students_unique_norm_name
  on public.students (public.normalize_arabic_name(full_name));
