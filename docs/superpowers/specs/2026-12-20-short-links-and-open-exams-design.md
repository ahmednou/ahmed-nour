# Short Memorable Exam Links & Student Available Exams — Design

## Intent & Why

Exam links currently use 36-character UUIDs (`exam.html?exam=9910aeb9-3151-4a8f-bc92-0b46b5760836`), and dashboard links end in `.html`. Teachers and students need short, memorable URLs (`/my`, `/t`, `/e?c=3s`) and a way for students on `student.html` to launch open exams directly without typing any code.

## Goals & Non-Goals

- **Goals:**
  - Add static folder redirects at repository root: `my/index.html` → `../student.html`, `t/index.html` → `../teacher.html`, and `e/index.html` → `../exam.html` (preserving query params & hash) while keeping all root `.html` files intact.
  - Add `short_code text` (case-insensitive unique when non-empty) on `public.exams` (`006_exam_short_codes.sql`).
  - Let teachers set/edit `short_code` in `teacher.html` (`exams.js`) and copy the short link (`.../e/?c=<code>`).
  - Update `student-auth-start` and `assets/exam/student.js` to accept `?c=<code>` (or non-UUID `?exam=<code>`) as well as `?exam=<uuid>` (including `teacher_preview=1`).
  - Update `student-dashboard` and `assets/exam/student-dash.js` to return and display `available_exams` (currently open published exams for the student's `grade_level` that they haven't started yet) so students bookmarking `/my` can start open exams in one click.
- **Non-Goals:**
  - No breaking changes to existing `?exam=<uuid>` links.
  - No external URL shortener or DNS changes (handled separately if a custom domain is added later).

## Approaches

- **Chosen (In-repo short folders + `exams.short_code`):** Zero external dependencies, works immediately on GitHub Pages (`ahmednou.github.io/teacher-website/my`, `/t`, `/e?c=3s`), and keeps all existing URLs working.
- **Rejected (External shortener like bit.ly):** Adds external dependency and breaks if links expire.

## Left to the Builder

- Exact default backfilled `short_code` values (`1s` and `3s`) for the two existing exams (editable by the teacher anytime).
- Validation regex for `short_code` (`^[a-z0-9][a-z0-9-]{1,23}$`, lowercase ASCII alphanumeric + hyphen).
