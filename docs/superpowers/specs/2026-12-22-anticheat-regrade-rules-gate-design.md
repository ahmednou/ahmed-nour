# Anti-Cheat Hardening, Forced Rules/Timer UI & Teacher AI Re-Grade — Design

## Intent & Why

1. Students frequently skip the small pre-exam warning box and miss the exam duration or exit rules, and current anti-cheat only warns without enforcing a limit or detecting split-screen / fullscreen exits / paste & shortcut attempts.
2. When AI grading fails on an attempt (for example due to an API key error), teachers had no button to re-run AI grading after fixing the key.

## Goals & Non-Goals

- **Goals:**
  - Per-exam `max_cheat_exits` integer setting on `exams` (default `0` on existing exams = record/warn only; teacher sets `0..20` in `teacher.html` -> `exams.js`).
  - Pre-exam **mandatory rules & time gate** (`screen-gate`) in `exam.html` matching the approved prototype (`scratch/exam-rules-timer-prototype.html`): shows live `duration_minutes`, `question_count`, and `max_cheat_exits` before the timer starts; requires checking all 3 rule checkboxes + 5-second reading countdown before enabling start; entering exam requests `Fullscreen` on Android Chrome / Desktop (gracefully skipped on iOS Safari); returning/resuming `in_progress` students skip the gate.
  - Prominent active-exam **HUD strip** (`⏱️ الوقت المتبقي` + color progress bar + `🚨 مخالفات الخروج: X / N`) always visible during the exam.
  - Hardened anti-cheat (`assets/core/exam-core.js`, `assets/exam/student.js`, `supabase/functions/student-sync/index.ts`, `supabase/migrations/009_anticheat_hardening.sql`):
    - **Exit strikes (count toward `max_cheat_exits` auto-submit):** `tab_hidden`, `window_blur`, `rapid_exits`, `fullscreen_exit`, `split_screen`.
    - **Logged warnings (blocked & logged to `attempt_events`, do NOT auto-submit):** `copy_paste`, `screenshot_key`, `devtools_key`.
    - Tighter thresholds: `minAwayMs = 800`, `rapidPeekThreshold = 2` (down from `1500ms` / `3`).
    - Keyboard-safe split-screen detection (ignores soft-keyboard height shrink when an input is focused).
    - Server-side `student-sync` enforces `max_cheat_exits`: once `cheat_exit_count >= exam.max_cheat_exits` (when `> 0`), returns `{ force_submit: true, cheat_exit_count }` and client immediately triggers `submitExam(true, 'auto_submit_cheat')`.
  - **Teacher `🔄 إعادة التصحيح بالـ AI` button** in `assets/teacher/review.js` calling `action: 'regrade'` on `student-submit-grade` (authenticated via `verifyTeacherJwt`), reusing `gradeAttemptInBackground` without creating a 7th Edge Function.
- **Non-Goals:**
  - No second-phone detection (impossible in browsers) or webcam proctoring.
  - No Android 6 ES2019 regression in student-facing files (`assets/core/exam-core.js`, `assets/exam/student.js`).

## Approaches Considered

- **Approach 1 (Chosen):** Reuse `student-submit-grade` with a `verifyTeacherJwt` branch for `action: 'regrade'`, add one migration `009_anticheat_hardening.sql` (`exams.max_cheat_exits` + expanded `attempt_events` CHECK + updated `sync_attempt_cheat_count`), and add `action: 'exam_meta'` to `student-auth-start` so `exam.html` shows real duration/question count/max exits on the pre-exam gate before starting the attempt timer.
- **Approach 2 (Rejected):** Create a separate 7th Edge Function `teacher-regrade-attempt` + shared grading module. Extra deployment surface for zero behavioral gain.

## Constraints

- Student-facing JS (`assets/core/exam-core.js`, `assets/exam/student.js`) must remain ES2019-compatible (no `?.`, `??`, `catch {}`, numeric separators, or `.matchAll()`).
- All Arabic RTL / BiDi rules and rock-solid no-break rules apply.
- `student-submit-grade`, `student-sync`, and `student-auth-start` keep `verify_jwt: false` on Supabase gateway (doing their own `session_token` or `verifyTeacherJwt` checks).
