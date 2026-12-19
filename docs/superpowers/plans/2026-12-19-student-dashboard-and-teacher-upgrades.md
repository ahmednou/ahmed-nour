# Student Personal Dashboard & Teacher Dashboard Upgrades Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the complete student personal dashboard (`student.html` + `student-dashboard` Edge Function), teacher retake flow (`exam_retake_grants` + retake button), student roster management fixes/modals (`students.js`), instant teacher exam preview (`?teacher_preview=1`), and enhanced Tinder/List grading controls (`review.js`).

**Architecture:** Pure domain helpers (`classifyAnswerOutcome`, `buildQuickScoreOptions`, `isModelAnswerUnlocked`) are tested in `assets/core/exam-core.js` / `tests/exam-core.test.mjs`. Backend security rules (`004_student_dashboard_retake.sql`, `_shared/student-auth.ts`, `student-auth-start`, `student-dashboard`) keep `anon` locked out and withhold model answers strictly until `server_now >= exam.close_at`. Frontend modules (`teacher.html`, `students.js`, `exams.js`, `review.js`, `student.html`, `student-dash.js`, `exam.html`, `student.js`, `index.html`, `exam.css`) implement the exact approved HTML prototypes.

**Tech Stack:** Zero-build ES Modules, HTML/CSS (Arabic RTL + `.math-ltr` BiDi isolation), Supabase Postgres + Auth + Storage + Deno Edge Functions, Node.js `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-19-student-dashboard-and-retake-design.md` + approved prototypes (`student-dashboard-prototype.html` & `teacher-redesign-prototype.html`).

## Global Constraints

- Arabic RTL (`dir="rtl"`) throughout; never put `class="math-ltr"` (`display: inline-block`) directly on `<td>` — always wrap cell content in `<span class="math-ltr">...</span>`.
- Never return `correct_answer`, `reference_steps`, or `ai_feedback_ar` from `student-dashboard` when `Date.parse(server_now) < Date.parse(exam.close_at)`.
- Zero secrets in client JS; Edge Functions import only from `../_shared/`.
- Run `node --test tests/exam-core.test.mjs` and `node --check` on every edited JS file.

## Review Focus

- **Model answer leakage before `close_at`:** `student-dashboard` must return `null` for `correct_answer`, `reference_steps`, and `ai_feedback_ar` when `server_now < exam.close_at`, even for wrong MCQs.
- **Unconfirmed attempts on `student-dashboard`:** Must return `total_score: null` and `items: []` so partial/AI scores never leak before teacher confirmation.
- **Retake after `close_at`:** `student-auth-start` must allow starting a fresh attempt via an active `exam_retake_grants` row (`expires_at > nowIso`), compute deadline against `max(close_at, expires_at)`, and delete the grant once `exam_attempts` inserts.
- **Teacher preview mode isolation:** `?teacher_preview=1` must verify `teacher_allowlist` via Bearer JWT, never write `exam_attempts` / `attempt_answers` / `attempt_events`, and bypass login/anti-cheat penalties.
- **Students table & delete cascade:** Editing a student must validate phones and PIN; deleting a student must confirm first and surface Supabase errors cleanly.

---

### Task 1: Pure Helpers & Tests in `assets/core/exam-core.js` + `supabase/functions/_shared/exam-core.ts`

**Files:**
- Modify: `assets/core/exam-core.js`
- Modify: `supabase/functions/_shared/exam-core.ts`
- Test: `tests/exam-core.test.mjs`

**Interfaces:**
- Produces:
  - `classifyAnswerOutcome(earnedScore, maxPoints) -> 'correct' | 'partial' | 'wrong'`
  - `buildQuickScoreOptions(maxPoints) -> { full: number, half: number, zero: 0 }`
  - `isModelAnswerUnlocked(serverNowIso, closeAtIso) -> boolean`

- [ ] **Step 1: Write failing tests in `tests/exam-core.test.mjs`**
- [ ] **Step 2: Run `node --test tests/exam-core.test.mjs` and watch fail**
- [ ] **Step 3: Implement helpers in `assets/core/exam-core.js` and `classifyAnswerOutcome` / `isModelAnswerUnlocked` in `supabase/functions/_shared/exam-core.ts`**
- [ ] **Step 4: Run `node --test tests/exam-core.test.mjs` and `node --check assets/core/exam-core.js`**
- [ ] **Step 5: Commit**

---

### Task 2: Database Migration & Edge Functions (`004_student_dashboard_retake.sql`, `_shared/student-auth.ts`, `student-auth-start`, `student-dashboard`)

**Files:**
- Create: `supabase/migrations/004_student_dashboard_retake.sql`
- Create: `supabase/functions/_shared/student-auth.ts`
- Create: `supabase/functions/student-dashboard/index.ts`
- Modify: `supabase/functions/student-auth-start/index.ts`

- [ ] **Step 1: Write `supabase/migrations/004_student_dashboard_retake.sql` (`students.grade_level`, `exam_retake_grants`, RLS, grants, anon revokes)**
- [ ] **Step 2: Create `supabase/functions/_shared/student-auth.ts` (shared phone + PIN verification + 5-try lockout)**
- [ ] **Step 3: Update `supabase/functions/student-auth-start/index.ts` (`grade_level`, `teacher_preview` via `verifyTeacherJwt`, and `exam_retake_grants`)**
- [ ] **Step 4: Create `supabase/functions/student-dashboard/index.ts` (auth, `update_grade`, `retake_grants`, `attempts` with `close_at` lock on `correct_answer` / `reference_steps` / `ai_feedback_ar`)**
- [ ] **Step 5: Commit**

---

### Task 3: Teacher Upgrades (`students.js`, `exams.js`, `review.js`, `main.js`, `teacher.html`, `exam.css`)

**Files:**
- Modify: `teacher.html`
- Modify: `assets/teacher/students.js`
- Modify: `assets/teacher/exams.js`
- Modify: `assets/teacher/review.js`
- Modify: `assets/teacher/main.js`
- Modify: `assets/exam/exam.css`

- [ ] **Step 1: Fix `students.js` table cell alignment (`<span class="math-ltr">` inside `<td>`), add `grade_level` select/column, and add View Profile / Edit / Delete modals & handlers**
- [ ] **Step 2: Update `exams.js` `فتح كطالب` button to launch `exam.html?exam=<id>&teacher_preview=1` directly**
- [ ] **Step 3: Upgrade `review.js` with Quick Score Action Bar (`كامل` / `نصف` / `صفر`), View Mode Toggle (`سؤال بسؤال` ↔ `عرض القائمة كاملة`), and `🔄 إعادة الامتحان` button (`exam-uploads` delete + `exam_attempts` delete + `exam_retake_grants` upsert)**
- [ ] **Step 4: Add CSS for quick grade bar, modals, preview banner, and student dashboard cards in `assets/exam/exam.css`**
- [ ] **Step 5: Run `node --check` on all teacher JS files & `node --test`, then commit**

---

### Task 4: Student Dashboard & Exam Runner Integration (`student.html`, `assets/exam/student-dash.js`, `exam.html`, `assets/exam/student.js`, `index.html`)

**Files:**
- Create: `student.html`
- Create: `assets/exam/student-dash.js`
- Modify: `exam.html`
- Modify: `assets/exam/student.js`
- Modify: `index.html`

- [ ] **Step 1: Create `student.html` and `assets/exam/student-dash.js` matching the approved prototype (Login, Header with Name + Grade + Grade editor, Retake Grants banner, Exam History list, Confirmed Breakdown with locked/unlocked model answers + photo lightbox)**
- [ ] **Step 2: Update `exam.html` and `assets/exam/student.js` for `?teacher_preview=1` automatic teacher preview, `grade_level` field in `#pane-register`, and `عرض لوحة درجاتي ←` link in `#screen-done`**
- [ ] **Step 3: Add `📊 لوحة الطالب (درجاتي)` link in `index.html`**
- [ ] **Step 4: Run full `node --test tests/exam-core.test.mjs` and `node --check` across all JS files, then commit**
