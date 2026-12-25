# Allow Submitting Exam With Unanswered Questions — Design

## Intent & Why

Students sometimes want to hand in an exam even when one or more questions are left blank or unfinished (for example, they do not know a question and want to finish early instead of waiting for the timer). Currently `assets/exam/student.js` blocks manual submission whenever `validateSubmissionReadiness()` finds any missing choice, template box, or required photo, while the backend (`student-submit-grade`) already accepts unanswered questions and assigns `0` with `'لم يتم حل السؤال.'`.

## Goals & Non-Goals

- **Goal:** Allow students to manually submit an exam with zero, some, or all questions unanswered after an explicit confirmation warning.
- **Goal:** Warn the student inside `#submit-confirm-box` with the exact solved count, unanswered count, and 1-based Arabic question numbers (`\u2066(...)\u2069`) before confirming.
- **Non-goal:** Do not change `validateSubmissionReadiness()` or `getQuestionMissingReasonAr()` behavior for the stepper (`تم حل` / `متبقي`) or per-question status hints.
- **Non-goal:** Do not bypass active photo-upload (`uploadsInFlight > 0`) or offline sync failure guards.

## Constraints

- Student-facing JS (`assets/core/exam-core.js`, `assets/exam/student.js`) must remain ES2019-safe (no `?.`, `??`, `catch {}`, `.matchAll()`, or numeric separators).
- Arabic RTL & BiDi safety: isolate parenthesized number lists in `\u2066(...)\u2069`.
- Keep backend (`student-submit-grade`) untouched; it already grades unanswered questions as `0`.

## Approaches Considered

1. **Silently remove the readiness check:** Let `#btn-submit` show the generic confirmation text with no mention of unanswered questions. *Rejected:* a student who accidentally skipped a question or forgot a required photo would lose marks with no warning.
2. **Warn inside `#submit-confirm-box` and allow confirmation (Selected):** Keep `validateSubmissionReadiness()` to detect unanswered/incomplete questions, surface the exact count and question numbers in `#submit-confirm-box`, and let the student proceed by clicking `#btn-submit-confirm`. Smallest change, zero accidental skips, zero backend changes.

## Approved Design

- Add ES2019-safe `buildSubmitConfirmMessageAr(questions, answersMap)` in `assets/core/exam-core.js` using `validateSubmissionReadiness()`.
- Update `requestSubmitConfirmation()` and `submitExam()` in `assets/exam/student.js` to allow submission when `check.ok === false`, while keeping `uploadsInFlight > 0` and offline sync checks intact.
- Add unit tests in `tests/exam-core.test.mjs` and an E2E test in `tests/mobile-e2e/chaos-camera-network.spec.mjs` (or `ui-polish-flows.spec.mjs`) covering partial/unanswered manual submit.
