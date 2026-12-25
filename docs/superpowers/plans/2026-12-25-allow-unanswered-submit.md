# Allow Unanswered Exam Submission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let students manually submit `exam.html` with unanswered or incomplete questions after seeing a clear warning listing the missing question numbers inside `#submit-confirm-box`.

**Architecture:** Add a pure ES2019-safe `buildSubmitConfirmMessageAr(questions, answersMap)` helper in `assets/core/exam-core.js` backed by `validateSubmissionReadiness()`, then remove the blocking `!check.ok` early returns in `assets/exam/student.js` while keeping active upload and offline sync guards intact.

**Tech Stack:** Vanilla ES2019 JavaScript, `node:test`, Playwright (`tests/mobile-e2e`).

**Spec:** [2026-12-25-allow-unanswered-submit-design.md](file:///d:/01_Programming_Workspaces/teacher_website/docs/superpowers/specs/2026-12-25-allow-unanswered-submit-design.md)

## Global Constraints

- Student-facing JS (`assets/core/exam-core.js`, `assets/exam/student.js`) must remain ES2019-safe (no `?.`, `??`, `catch {}`, `.matchAll()`, numeric separators).
- Arabic RTL & BiDi safety: isolate the parenthesized unanswered question numbers in `\u2066(...)\u2069` with Eastern Arabic digits (`٠-٩`).
- Keep `validateSubmissionReadiness()` and `getQuestionMissingReasonAr()` behavior unchanged for the question stepper and status hints.
- Keep `uploadsInFlight > 0` blocking and offline sync failure guards active.
- Run `node --test tests/exam-core.test.mjs`, `node --check`, and Playwright E2E checks after edits.

## Review Focus

- Submitting when **0** questions are answered (all unanswered): confirms warning shows `٠ من N` and still submits cleanly.
- Submitting when a `written_steps` question has text filled in but is missing its `require_photo` image: counted as incomplete/unanswered in the warning message, yet still submittable on confirm.
- Submitting when all questions are complete: shows the clean "all solved" confirmation text without a missing-questions warning.
- Active photo upload in flight (`uploadsInFlight > 0`): still blocks `#btn-submit` with the wait message and never opens `#submit-confirm-box`.
- Offline network during unanswered manual submit: shows `#submit-confirm-box`, then blocks `#btn-submit-confirm` with `#submit-error` because server sync failed.

---

### Task 1: Add `buildSubmitConfirmMessageAr` helper and unit tests

**Files:**
- Modify: `assets/core/exam-core.js` (near `getQuestionMissingReasonAr`, lines 58-72)
- Test: `tests/exam-core.test.mjs`

**Interfaces:**
- Consumes: `validateSubmissionReadiness(questions, answersMap)` in `assets/core/exam-core.js`
- Produces: `export function buildSubmitConfirmMessageAr(questions, answersMap): string`

- [ ] **Step 1: Write the failing unit test**

Add a test in `tests/exam-core.test.mjs` importing `buildSubmitConfirmMessageAr`:
- Case 1 (all answered): asserts returned string contains `تم حل ٢ من ٢ سؤال` and does NOT contain `بدون إجابة` or `غير مكتمل`.
- Case 2 (1 of 3 incomplete — e.g. missing photo on Q2 and unanswered Q3): asserts returned string contains `تم حل ١ من ٣ سؤال`, `٢`, `\u2066(٢، ٣)\u2069`, and `هل أنت متأكد من تسليم الامتحان؟`.
- Case 3 (0 of 2 answered): asserts returned string contains `تم حل ٠ من ٢ سؤال` and `\u2066(١، ٢)\u2069`.

- [ ] **Step 2: Run unit tests to verify failure**

Run: `node --test tests/exam-core.test.mjs`
Expected: FAIL because `buildSubmitConfirmMessageAr` is not exported from `assets/core/exam-core.js`.

- [ ] **Step 3: Implement `buildSubmitConfirmMessageAr(questions, answersMap)` in `assets/core/exam-core.js`**

Use `validateSubmissionReadiness(list, answersMap)` to find missing questions, map their 1-based indices to Eastern Arabic digits (`٠-٩`), compute `solvedCount = total - missing.length`, and return:
- When `missing.length === 0`: ``تم حل ${toArabicDigits(total)} من ${toArabicDigits(total)} سؤال — هل أنت متأكد من تسليم الامتحان؟ لا يمكن التعديل بعد التسليم.``
- When `missing.length > 0`: ``تنبيه: تم حل ${toArabicDigits(solvedCount)} من ${toArabicDigits(total)} سؤال فقط — متبقي ${toArabicDigits(missing.length)} أسئلة/سؤال غير مكتمل أو بدون إجابة \u2066(${nums})\u2069. هل أنت متأكد من تسليم الامتحان؟ لا يمكن التعديل بعد التسليم.`` (use clean singular/plural Arabic: `سؤال واحد` for 1, `سؤالان` for 2, `N أسئلة` for 3–10, `N سؤالاً` for 11+). Keep strictly ES2019-safe.

- [ ] **Step 4: Run unit tests and syntax check to verify pass**

Run: `node --test tests/exam-core.test.mjs && node --check assets/core/exam-core.js`
Expected: PASS (all tests green, exit code 0).

---

### Task 2: Allow unanswered manual submit in `assets/exam/student.js` + E2E test

**Files:**
- Modify: `assets/exam/student.js:1-30,1380-1470`
- Modify: `exam.html` (bump `?v=20261225a` on `assets/exam/student.js` if appropriate for cache busting)
- Test: `tests/mobile-e2e/ui-polish-flows.spec.mjs`

**Interfaces:**
- Consumes: `buildSubmitConfirmMessageAr(questions, answersMap)` from `../core/exam-core.js`
- Updates: `requestSubmitConfirmation()` and `submitExam(isCutoff = false, reason = '')` in `assets/exam/student.js`

- [ ] **Step 1: Write the failing Playwright E2E test**

Add a test in `tests/mobile-e2e/ui-polish-flows.spec.mjs` (`Exam submission: allows submitting with unanswered questions after confirmation warning`):
1. Start mock exam (`startMockExam(page)` — 3 questions).
2. Answer only Q1 (`await page.locator('#q-choices .choice-btn').first().click()`), leaving Q2 and Q3 unanswered.
3. Click `#btn-submit`.
4. Assert `#submit-confirm-box` is visible (not blocked by `#submit-error`), and `#submit-confirm-msg` contains `١ من ٣` and `٢، ٣`.
5. Click `#btn-submit-confirm`.
6. Assert `#screen-done` becomes visible and `tracker.submitCalls.length === 1`.

- [ ] **Step 2: Run the Playwright test to verify it fails**

Run: `npx playwright test tests/mobile-e2e/ui-polish-flows.spec.mjs -g "unanswered" --project="Android 360x800"`
Expected: FAIL because `#btn-submit` shows `#submit-error` instead of `#submit-confirm-box`.

- [ ] **Step 3: Update `assets/exam/student.js` (and cache-buster in `exam.html`)**

1. Import `buildSubmitConfirmMessageAr` from `../core/exam-core.js`.
2. In `requestSubmitConfirmation()`: remove the `!check.ok` blocking `if` block; keep `state.uploadsInFlight > 0` check; set `msgEl.textContent = buildSubmitConfirmMessageAr(state.questions, state.answers);` and show `#submit-confirm-box`.
3. In `submitExam(isCutoff = false, reason = '')`: remove the `if (!isCutoff) { const check = validateSubmissionReadiness(...); ... }` blocking block; keep `state.uploadsInFlight > 0` check and `syncProgress({ force: true, all: true })` / offline failure guard.
4. Keep `validateSubmissionReadiness` import only if still used, otherwise remove unused import (check with `exam-core.js` usages — `getQuestionMissingReasonAr` is imported separately).
5. Bump `assets/exam/student.js?v=20261225a` in `exam.html`.

- [ ] **Step 4: Run full verification suite**

Run:
- `node --test tests/exam-core.test.mjs`
- `node --check assets/core/exam-core.js` and `node --check assets/exam/student.js`
- `npm run test:mobile` (full mobile E2E suite across all device profiles, including ES2019 static check)
Expected: All unit tests pass, syntax checks pass, ES2019 check has 0 violations, mobile E2E passes with 0 failures.
