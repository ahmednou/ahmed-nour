# Student Personal Dashboard & Teacher Exam Retake — Design

## Intent & Why

Students currently have no way to view their confirmed grades, question-by-question results, or model answers across the exams they have taken. Meanwhile, teachers have no way in `teacher.html` to reset a student's attempt so the student can retake an exam.

This project adds:
1. A **Teacher Retake Button** in `teacher.html` (`review.js`) so the teacher can reset a student's attempt (and allow retaking even after the exam's `close_at` deadline via a per-student grant).
2. A **Student Personal Dashboard** (`student.html` + `student-dashboard` Edge Function) where a student signs in with phone + PIN to see their name, grade level, all exams taken, confirmed scores, right/partial/wrong status per question, and model answers unlocked strictly after `exam.close_at`.

## Goals, Non-Goals & Anti-Goals

- **Goals:**
  - Teacher can reset/allow retake for any student attempt in `#tab-review` (with confirmation), deleting old attempt rows and uploaded photos.
  - Student can open `student.html` (and navigate there from `exam.html` and `index.html`), sign in with phone + PIN, and view their name, grade level (`٤ب`–`٣ث`), and list of exams taken with status and score.
  - Confirmed exams open a question-by-question breakdown showing right (`score === max_points`), partial (`0 < score < max_points`), or wrong (`score === 0`), the student's answer (plus photo if any), question points, and diagram.
  - Model answers (`correct_answer`, `reference_steps`, and `ai_feedback_ar`) are withheld by the server until `server_now >= exam.close_at` so students cannot leak answers before the exam ends.
- **Non-Goals:**
  - No student self-service retake (retakes are strictly teacher-triggered).
  - No passwordless/magic-link student access (phone + PIN with existing 5-try lockout remains mandatory).
  - No changes to the timed anti-cheat exam flow inside `exam.html` beyond adding `grade_level` on registration and a link to `student.html` on `screen-done`.
- **Anti-Goals (Failure even if code works):**
  - **Answer leakage before `close_at`:** Returning `correct_answer`, `reference_steps`, or `ai_feedback_ar` (which for wrong MCQs embeds `(الصحيح: ...)`) in the `student-dashboard` JSON payload before `server_now >= exam.close_at`.
  - **Stale retake block:** Letting the teacher click "Retake" after `close_at` only for the student to be blocked by `isWithinAvailabilityWindow` in `student-auth-start`.

## Constraints

- Arabic RTL (`dir="rtl"`) throughout; math symbols, fractions, intervals, phones, and numbers isolated inside `.math-ltr` (`dir="ltr"; unicode-bidi: isolate`).
- Zero `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in client JS; `anon` keeps zero direct table access (`student-dashboard` uses `service_role` inside Supabase Edge Function).
- Root HTML files stay at repository root (`index.html`, `exam.html`, `teacher.html`, `student.html`).
- All pure helpers tested via `node --test tests/exam-core.test.mjs`, and all edited JS verified with `node --check`.

## Approaches Considered

1. **Approach A — Dedicated `student.html` + `student-dashboard` Edge Function (Chosen):**
   Separate root page `student.html` backed by a new `student-dashboard` Edge Function. Keeps `exam.html` clean and enforces the `close_at` model-answer lock on the server.
2. **Approach B — Embed inside `exam.html` (Rejected):**
   `exam.html` is tied to `?exam=<uuid>` and mixes anti-cheat timer code with multi-exam history.

## Detailed Design

### 1. Database Migration (`supabase/migrations/004_student_dashboard_retake.sql`)

- Add `grade_level text not null default ''` to `public.students` so each student has a canonical school grade (`4p`..`3s` from `assets/core/grades.js`).
- Create `public.exam_retake_grants`:
  - `id uuid primary key default gen_random_uuid()`
  - `exam_id uuid not null references public.exams(id) on delete cascade`
  - `student_id uuid not null references public.students(id) on delete cascade`
  - `expires_at timestamptz not null`
  - `created_at timestamptz not null default now()`
  - `unique (exam_id, student_id)`
- Enable RLS on `exam_retake_grants` with `teacher_all_retake_grants` (`public.is_teacher()`), grant `select, insert, update, delete` to `authenticated`, `all` to `service_role`, and explicitly revoke `anon` privileges matching `002_security_hardening.sql`.

### 2. Teacher Retake Button (`assets/teacher/review.js` + `assets/teacher/students.js`)

- In `assets/teacher/review.js`, add an **إعادة الامتحان للطالب** button on both the Student Queue card and the Per-Student grading top bar.
- Clicking it prompts with a clear confirmation (`هل تريد حذف محاولة الطالب والسماح له بإعادة الامتحان؟`).
- On confirm:
  1. Collect non-empty `photo_path` values from `attempt.answers` and delete them from `exam-uploads` storage (`supabase.storage.from('exam-uploads').remove(paths)`).
  2. Delete the `exam_attempts` row (`attempt_answers` and `attempt_events` cascade automatically).
  3. Upsert `exam_retake_grants` for `(exam_id, student_id)` with `expires_at = max(exam.close_at, now + 48 hours)` so the student can immediately retake even if the exam's public window has already closed.
  4. Remove the attempt from `state.attempts`, return to the Student Queue if inside the student's deck, and re-render.
- Also display each student's `grade_level` (via `getGradeLabel`) in `assets/teacher/students.js` and allow selecting `grade_level` when adding a student.

### 3. `student-auth-start` Edge Function Updates (`supabase/functions/student-auth-start/index.ts`)

- Accept optional `grade_level` during registration (`mode === 'register'`) and save it to `students.grade_level`; if a returning student has an empty `grade_level` and `exam.grade_level` is non-empty, backfill it if not provided.
- When `!attempt`, check `isWithinAvailabilityWindow(nowIso, exam.open_at, exam.close_at)` **OR** an active `exam_retake_grants` row (`expires_at > nowIso`).
- If starting via a retake grant:
  - Compute `effectiveDeadline = computeEffectiveDeadline(nowIso, exam.duration_minutes, grant.expires_at > exam.close_at ? grant.expires_at : exam.close_at)`.
  - Delete the consumed `exam_retake_grants` row once the new `exam_attempts` row is inserted.

### 4. `student-dashboard` Edge Function (`supabase/functions/student-dashboard/index.ts`)

- **Request:** `POST { student_phone, pin_code }` (reuses `normalizeEgyptPhone`, `validateStudentPin`, and the exact 5-attempt / 5-minute PIN lockout logic used in `student-auth-start`). Optional `{ action: 'update_grade', grade_level }` on the same verified phone+PIN payload if the student sets/updates their grade level from the dashboard when missing.
- **Response:**
  - `server_now`: ISO timestamp
  - `student`: `{ id, full_name, student_phone, grade_level }`
  - `retake_grants`: array of active `exam_retake_grants` for this student (`expires_at > server_now`), each with `{ exam_id, title, grade_level, expires_at }` so `student.html` can show a direct retake launcher card even after the old attempt was deleted.
  - `attempts`: array ordered by `started_at desc`:
    - `attempt_id`, `status`, `started_at`, `submitted_at`, `confirmed_at`
    - `exam`: `{ id, title, grade_level, open_at, close_at }`
    - `total_score`: `status === 'confirmed' ? teacher_total_score : null`
    - `max_total_score`: sum of `questions.max_points` for that attempt's `exam_version_id`
    - `model_answers_unlocked`: boolean (`Date.parse(server_now) >= Date.parse(exam.close_at)`) — strictly tied to `exam.close_at` even if another student has an active retake grant.
    - `items` (present **only** when `status === 'confirmed'`; empty `[]` otherwise):
      - `order_index`, `question_type`, `prompt_text`, `diagram_url`, `max_points`
      - `selected_choice`, `template_values`, `photo_preview_url` (signed 1h URL if `photo_path`)
      - `earned_score`: `Number(teacher_score ?? ai_score ?? 0)`
      - `outcome`: `'correct' | 'partial' | 'wrong'` (pure helper `classifyAnswerOutcome(earned, maxPoints)`)
      - `teacher_note`
      - **Only when `model_answers_unlocked === true`:** `correct_answer`, `reference_steps`, `ai_feedback_ar`. When `false`, those three fields are `null` / omitted from the response.

### 5. Student Dashboard UI (`student.html` + `assets/exam/student-dash.js`) & Links

- **`student.html`:** Root RTL page reusing `assets/style.css` + `assets/exam/exam.css`:
  - **Login screen:** Phone + PIN inputs (remembers `localStorage.exam_student_phone`), error message, link back to `index.html`.
  - **Dashboard screen:**
    - Header card: Student `full_name`, `grade_level` badge (or selector if not yet set), and logout button.
    - **Active Retake Banner / Cards:** If `retake_grants.length > 0`, show prominent **إعادة الامتحان متاحة** cards with the exam title, deadline (`expires_at`), and a button opening `exam.html?exam=<exam_id>`.
    - **Exams summary list:** Cards for each exam taken showing title, grade label, date, status badge (`معتمد ✓` vs `بانتظار تصحيح المعلم`), and score (`24 / 30`). Clicking a `confirmed` exam opens its detail view (and if `in_progress` while exam is open, offers a link `متابعة الامتحان` to `exam.html?exam=<id>`).
    - **Exam Detail Breakdown:** Back button (`→ رجوع لامتحاناتي`), exam total score + counts (`صحيح` / `جزئي` / `خطأ`), banner if model answers are still locked (`سيظهر نموذج الإجابة بعد انتهاء موعد الامتحان في ...`), and one card per question with:
      - Outcome badge (`إجابة صحيحة ✓` green, `درجة جزئية` amber, `إجابة خاطئة ✕` rose) + `earned_score / max_points`
      - Question prompt + `diagram_url`
      - Student's answer (+ zoomable photo if uploaded) and `teacher_note`
      - Model answer (`correct_answer` + `reference_steps` + `ai_feedback_ar`) when `model_answers_unlocked === true`, or a locked notice when `false`.
- **Links from existing pages:**
  - `exam.html` (`screen-done`) + `assets/exam/student.js`: Add a button `عرض لوحة درجاتي ←` linking to `student.html` (and update `done-msg` for `confirmed` attempts to mention viewing the full breakdown there).
  - `exam.html` (`pane-register`) + `assets/exam/student.js`: Add optional/recommended grade selector (`٤ب`–`٣ث`) when registering for the first time.
  - `index.html`: Add a clean `لوحة الطالب (درجاتي)` link in the header/top area so students can always find `student.html`.

## Left to the Builder

- Visual polish and CSS class names for the student dashboard cards and outcome badges inside `assets/exam/exam.css`.
- Exact wording of Arabic status labels and date formatting helpers.
- Whether to share the PIN-lockout helper in `supabase/functions/_shared/` between `student-auth-start` and `student-dashboard` to avoid duplicating lockout logic.
