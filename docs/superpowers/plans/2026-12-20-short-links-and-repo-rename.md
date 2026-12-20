# Short Memorable Links, Open Exams & Repo Rename (`ahmed-nour`) Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rename GitHub repo/Pages URL from `teacher-website` to `ahmed-nour`, add short root paths (`/my`, `/t`, `/e`), add `exams.short_code` (`?c=3s`), and show `available_exams` inside `student.html`.

**Spec:** `docs/superpowers/specs/2026-12-20-short-links-and-open-exams-design.md`

---

### Task 1: Pure Short-Code & URL-Ref Helpers (`assets/core/exam-core.js`, `supabase/functions/_shared/exam-core.ts`, `tests/exam-core.test.mjs`)
- Export `normalizeExamShortCode(raw)` (returns lowercase `^[a-z0-9][a-z0-9-]{1,23}$` or `null`) and `parseExamLinkParams(search)` (`{ examId, examCode, isTeacherPreview }`).
- Write failing tests first, verify RED, implement, verify GREEN.

### Task 2: Migration `006_exam_short_codes.sql` & Edge Functions (`student-auth-start`, `student-dashboard`)
- Add `short_code text` on `public.exams` + unique lower index + set `'1s'` and `'3s'` on existing exams.
- Update `student-auth-start/index.ts` to resolve either `exam_id` (UUID) or `exam_code` (case-insensitive `short_code`).
- Update `student-dashboard/index.ts` to return `available_exams` (currently open published exams matching student's `grade_level` or all if unset, excluding already-started exams).

### Task 3: Short Folders (`/my`, `/t`, `/e`) & UI Updates (`student.js`, `student-dash.js`, `exams.js`)
- Create `my/index.html`, `t/index.html`, `e/index.html` client redirects preserving query + hash.
- Update `assets/exam/student.js` to use `parseExamLinkParams` and pass `exam_id` / `exam_code` to `student-auth-start` (including `teacher_preview=1`), and update `exam.html` preview back-link safely.
- Update `assets/exam/student-dash.js` to render **الامتحانات المتاحة الآن** (`available_exams`) using `e/?c=...` when `short_code` exists.
- Update `assets/teacher/exams.js` to edit `short_code`, show short link badge, and copy `.../e/?c=...` (resolving base path cleanly from both `/teacher.html` and `/t/`).

### Task 4: Repo Rename (`ahmed-nour`), DB `diagram_url` Migration, Deploy & Live Verification
- Update `CONTEXT.md`, `SESSION_LOG.md`, `LESSONS_LEARNED.md`, `02-blind-verify/INSTRUCTIONS.md`.
- Run `node --test` and `node --check`.
- Apply `006_exam_short_codes.sql` + update `questions.diagram_url` (`teacher-website` -> `ahmed-nour`) in Supabase.
- Deploy `student-auth-start` and `student-dashboard`.
- Rename GitHub repo `teacher-website` -> `ahmed-nour`, update local `git remote`, push `main`, verify Pages `built` and live HTTP 200 on `/my`, `/t`, `/e?c=3s`, and diagram PNG.
