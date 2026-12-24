# UI Polish, Command Center Sync, Mobile Grading & Parent-Phone-Only Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship all approved prototype improvements across Teacher Command Center, Teacher Mobile Grading (`review.js`), Student Portals (`index.html`, `exam.html`, `student.html`), Parent-Phone-Only registration (`frontend + Supabase Edge Functions`), and `.gitignore` cleanup for `web-agent-testers` artifacts without breaking any existing Playwright/ES2019/BiDi contract.

**Architecture:** Extract pure logic (`selectCommandCenterExams`, `shouldTriggerCardSwipe`, `validateStudentPhones`) into `assets/core/exam-core.js` (and `supabase/functions/_shared/exam-core.ts`) first with unit tests in `tests/exam-core.test.mjs`, then wire the UI, styling, and Edge Function changes task-by-task, and verify with `npm test`, `node --check`, and `npm run test:mobile`.

**Tech Stack:** Vanilla ES2019+ HTML/CSS/JS modules, Node built-in `node --test`, Playwright (`tests/mobile-e2e/`), Supabase Edge Functions (Deno TypeScript).

**Spec:** Approved interactive prototype [scratch/ui-polish-prototype.html](file:///d:/01_Programming_Workspaces/teacher_website/scratch/ui-polish-prototype.html) + `/frontend-design` & pre-flight audit in this conversation.

## Global Constraints

- **ES2019 floor on all student-facing JS** (`assets/core/*.js`, `assets/exam/*.js`): zero `?.`, `??`, `catch {}`, `.matchAll()`, or `1_000` numeric separators (enforced by `tests/mobile-e2e/matrix-smoke.spec.mjs`).
- **No `type="password"` in `exam.html`**: PIN inputs must keep `type="text"` + `.key-secret-masked` + `autocomplete="off"` (enforced by `tests/mobile-e2e/matrix-smoke.spec.mjs`).
- **Preserve existing Playwright E2E IDs & defaults**: `#inp-phone`, `#inp-guardian`, `#btn-start`, `#inapp-banner`, `#inapp-confirm-box` must remain visible/active by default ("لدي رقم شخصي" default) with `Chrome` and `Safari` tokens intact so `whatsapp-inapp.spec.mjs` and `mock-exam.mjs` stay green.
- **No `lessons.html` changes**: out of scope per user instruction.
- **Exact existing theme on `review.js` grading cards**: keep `.tinder-card`, `.tinder-answer-box`, `.model-box`, `.model-final`, `.law-box`, `.model-steps`, `.tinder-score-section`; only reorder and collapse long steps/AI/notes.
- **Pre-exam back-to-home link safety**: `الرئيسية` link on `exam.html` must hide as soon as `#screen-gate`, `#screen-exam`, or `#screen-done` opens (including `autoResume`), and reappear only if returning to `#screen-login`.

## Review Focus (Likely Regression & Edge-Case Traps)

1. **Teacher Edit Modal Lock-Out (`students.js`):** A student who registered with parent phone only (`student_phone === guardian_phone`) cannot be edited later in `teacher.html` unless `openEditStudentModal` also supports `usesGuardianPhone` / `student_phone === guardian_phone`. Test both `usesGuardianPhone: true` and `false` in `exam-core.test.mjs` and verify `students.js`.
2. **HTML5 `required` + Hidden Input Trap (`index.html`):** Hiding `#reg-phone-wrap` when `"رقم ولي الأمر فقط"` is selected would silently block form submission if `#reg-phone` stays `required` and enabled. Must toggle `disabled = true` and `required = false` when hidden.
3. **Empty `correct_answer` in `review.js`:** Written questions that have `reference_steps` but empty `correct_answer` would render an empty right-answer box if `renderModelAnswerBlocksHtml(ans.correct_answer, '')` returns `''`. Must render `"انظر خطوات الحل بالأسفل"` fallback in `.model-final` so the teacher is never left staring at a blank box.
4. **Accidental Swipe Inside Interactive Controls (`review.js`):** Swipes starting on `<button>`, `<input>`, `<textarea>`, `<summary>`, `<canvas>`, `<img>`, `.score-pills-grid`, or multi-touch pinch-zoom must NOT trigger card navigation. Require `dx >= 120`, `dy <= 45`, `dx >= dy * 2.5`, and duration `<= 700ms`.
5. **Default Exam Selection on Login (`main.js`):** `refreshAll()` picking `state.exams[0]` (most recently created) opens on scheduled/draft exams with 0 attempts instead of live exams. Must pick the first `live` exam when `!state.selectedExamId`, without overriding an already-selected exam on refresh.

---

### Task 1: Pure Helpers & Unit Tests (`exam-core.js`, `_shared/exam-core.ts`, `exam-core.test.mjs`)

**Files:**
- Modify: `assets/core/exam-core.js`
- Modify: `supabase/functions/_shared/exam-core.ts`
- Test: `tests/exam-core.test.mjs`

**Interfaces:**
- Produces in `assets/core/exam-core.js` (ES2019-safe):
  - `validateStudentPhones({ studentPhone, guardianPhone, usesGuardianPhone })` -> `{ ok: boolean, studentPhone: string|null, guardianPhone: string|null, error: string }`
  - `selectCommandCenterExams(exams, nowMs)` -> ordered array of `live` exams (all, sorted by `close_at` asc), padded up to 4 total with `scheduled` exams (sorted by `open_at` asc); excludes `closed` and `draft`.
  - `shouldTriggerCardSwipe({ dx, dy, elapsedMs, isMultiTouch, startedInteractive })` -> `'next' | 'prev' | null` (requires `!isMultiTouch`, `!startedInteractive`, `elapsedMs <= 700`, `Math.abs(dx) >= 120`, `Math.abs(dy) <= 45`, `Math.abs(dx) >= Math.abs(dy) * 2.5`; `dx < 0` -> `'next'`, `dx > 0` -> `'prev'`).
- Produces in `supabase/functions/_shared/exam-core.ts`:
  - `validateStudentPhones` mirrored identically for `student-auth-start` and `student-dashboard`.

- [ ] **Step 1: Add failing tests in `tests/exam-core.test.mjs`**

Test all 3 helpers including every Review Focus case:
- `validateStudentPhones`: rejects missing/invalid guardian phone; rejects `student === guardian` when `usesGuardianPhone: false`; accepts and mirrors `studentPhone = guardianPhone` when `usesGuardianPhone: true` even if `studentPhone` input is empty or invalid.
- `selectCommandCenterExams`: puts `live` before `scheduled`; excludes `closed` and `draft`; caps `scheduled` fill at 4 total; returns ALL 5+ `live` exams without a 3-card cap.
- `shouldTriggerCardSwipe`: rejects `60px` drift, rejects `dy > 45`, rejects `dx < dy * 2.5`, rejects `elapsedMs > 700`, rejects `startedInteractive: true`, rejects `isMultiTouch: true`; returns `'next'` for `dx = -130, dy = 10` and `'prev'` for `dx = 130, dy = -10`.

- [ ] **Step 2: Run `node --test tests/exam-core.test.mjs` to confirm failure**

Expected: FAIL with missing export errors.

- [ ] **Step 3: Implement the 3 ES2019-safe helpers in `assets/core/exam-core.js` and `validateStudentPhones` in `supabase/functions/_shared/exam-core.ts`**

- [ ] **Step 4: Run `node --test tests/exam-core.test.mjs` and `node --check assets/core/exam-core.js`**

Expected: All unit tests pass.

---

### Task 2: Teacher Command Center + Cache-Buster (`teacher.html`, `assets/teacher/main.js`, `assets/exam/exam.css`)

**Files:**
- Modify: `teacher.html` (topbar `الرئيسية` link, bump `?v=20261224a`)
- Modify: `assets/teacher/main.js` (top exam dropdown, smart default `live` exam selection, `selectCommandCenterExams` 2-col grid, bump `?v=20261224a` imports)
- Modify: `assets/exam/exam.css` (`.cmd-context-bar`, `.cmd-exams-grid`, `.cmd-exam-card`)

**Interfaces:**
- Consumes `selectCommandCenterExams` and `classifyExamScheduleStatus` from `../core/exam-core.js`.
- `#cmd-exam-select` `<select>` calls `loadAttemptsForExam(val)` cleanly, syncing KPIs, radar strip, `آخر المحاولات للامتحان المختار`, `#review-exam-select`, and `#timing-attempt-select`.

- [ ] **Step 1: Add `.cmd-context-bar`, `.cmd-exams-grid`, `.cmd-exam-card` styles to `assets/exam/exam.css`** (2 columns on desktop `repeat(2, minmax(0, 1fr))`, 1 column below `720px`, emerald/cobalt accent + selected highlight).
- [ ] **Step 2: Update `teacher.html` topbar with subtle `الرئيسية` link (`href="index.html"`) and bump `main.js?v=20261224a` + `exam.css?v=20261224a`.**
- [ ] **Step 3: Update `assets/teacher/main.js`**:
  - Bump imports of `students.js`, `exams.js`, `review.js`, `timings.js`, `keys.js` to `?v=20261224a`.
  - In `refreshAll()`: default `state.selectedExamId` to first `'live'` exam via `classifyExamScheduleStatus` before falling back to `state.exams[0]`, and re-select if `selectedExamId` no longer exists in `state.exams`.
  - In `renderCommandCenter()`: add `#cmd-exam-select` at the top (no duplicate badge next to dropdown), update `آخر المحاولات: <exam title>`, and render `selectCommandCenterExams(allExamsList)` in `.cmd-exams-grid` with a single `✓ معروض حالياً` quiet disabled state on the active card.
- [ ] **Step 4: Run `node --check assets/teacher/main.js`**

Expected: Exit code 0.

---

### Task 3: Teacher Mobile Grading Order, Collapsed Steps & Deliberate Swipe (`assets/teacher/review.js`, `assets/exam/exam.css`)

**Files:**
- Modify: `assets/teacher/review.js` (`buildQuestionCardElement`, `formatModelFinalOnlyHtml` / `formatModelStepsOnlyHtml`, swipe guard)
- Modify: `assets/exam/exam.css` (`.steps-toggle-details` subtle existing-theme styling)

**Interfaces:**
- Consumes `shouldTriggerCardSwipe` from `../core/exam-core.js` and `renderModelAnswerBlocksHtml` / `formatCorrectAnswerValue` from `../core/math-html.js`.

- [ ] **Step 1: Update `buildQuestionCardElement` in `assets/teacher/review.js`**:
  - Keep exact `.tinder-card`, `.tinder-compare-grid`, `.tinder-answer-box`, `.model-box`, `.model-final`, `.tinder-score-section` classes and styling.
  - Inside `.tinder-model-wrap`, render ONLY final right answer (`renderModelAnswerBlocksHtml(ans.correct_answer, '')` or fallback `"انظر خطوات الحل بالأسفل"` inside `.model-box` when `correct_answer` is empty).
  - Place `<div class="tinder-score-section"></div>` directly below `.tinder-compare-grid` (before steps/AI/notes).
  - Place steps (`renderModelAnswerBlocksHtml('', ans.reference_steps)`), `ans.ai_question_for_teacher`, `.tinder-ai-feedback`, and `.teacher-note-panel` inside a collapsed-by-default `<details class="steps-toggle-details">` with `<summary class="btn-secondary">📖 عرض خطوات الحل والملاحظات</summary>`.
- [ ] **Step 2: Harden swipe handler in `buildQuestionCardElement`**:
  - On `touchstart`: record `touchStartX`, `touchStartY`, `touchStartMs`, `isMultiTouch = e.touches.length !== 1`, and `startedInteractive = Boolean(e.target && e.target.closest && e.target.closest('button, a, input, textarea, select, summary, canvas, img, .score-pills-grid, .teacher-note-panel, .photo-inline-tools'))`.
  - On `touchmove`: if `e.touches.length > 1`, mark `isMultiTouch = true`.
  - On `touchend`: compute `dir = shouldTriggerCardSwipe(...)`; call `onNext()` or `if (!isFirst) onPrev()`.
- [ ] **Step 3: Run `node --check assets/teacher/review.js`**

Expected: Exit code 0.

---

### Task 4: Parent-Phone-Only Flow, Validation & Navigation Across Portals & Backend

**Files:**
- Modify: `index.html`, `assets/core/portal-login.js`
- Modify: `exam.html`, `assets/exam/student.js`
- Modify: `student.html` (add `الرئيسية` link, update `رقم الهاتف المسجّل (الطالب أو ولي الأمر)` label & remove raw `(PIN)`)
- Modify: `teacher.html`, `assets/teacher/students.js` (add/edit parent-phone-only checkbox, `📱 نفس رقم ولي الأمر` badge, use `validateStudentPhones`)
- Modify: `assets/teacher/review.js` (`buildWhatsAppSharePanel` marks `🎓 الطالب (نفس رقم ولي الأمر)` when phones match)
- Modify: `assets/exam/exam.css` (`.register-toggle-link` `min-height: 44px; padding: 10px 12px;`, `.nowrap-arrow`, `.caution-compact`, `.phone-choice-pills`)
- Modify: `supabase/functions/student-auth-start/index.ts` and `supabase/functions/student-dashboard/index.ts` (use `validateStudentPhones` from `_shared/exam-core.ts`)

- [ ] **Step 1: Update `assets/exam/exam.css`** (ES-safe CSS: `.register-toggle-link` 44px height, `.nowrap-arrow`, `.caution-head-strip` compact notice styling, `.phone-choice-pills` equal 2-col pills).
- [ ] **Step 2: Update `index.html` & `assets/core/portal-login.js` (ES2019!)**:
  - Clean Arabic labels (remove raw `(PIN)`), `44px` register toggle button, top `→ العودة لتسجيل الدخول` inside `#register-mode-box`, atomic `.nowrap-arrow` on `"إنشاء الحساب والدخول لبروفايلي ←"`.
  - Put `رقم هاتف ولي الأمر (عليه واتساب)` first, then `هل لديك رقم هاتف شخصي؟` pills (`لدي رقم شخصي` | `رقم ولي الأمر فقط`) controlling `#reg-phone-wrap` + `disabled`/`required` on `#reg-phone`.
  - Specific validation error in login form (`01012` -> `'رقم الهاتف المصري يجب أن يكون ١١ رقماً يبدأ بـ 010 أو 011 أو 012 أو 015.'`, valid phone + invalid PIN -> `validateStudentPin` error).
  - Send `uses_guardian_phone` in `action: 'register'`.
- [ ] **Step 3: Update `exam.html` & `assets/exam/student.js` (ES2019!)**:
  - Add `#btn-exam-home` (`الرئيسية`, `href="index.html"`) in `.exam-topbar`, hidden on `#screen-gate`, `#screen-exam`, and `#screen-done`, visible on `#screen-login`.
  - Replace the tall 4-item `.caution-box` with 1 always-visible line (`⚠️ فعّل عدم الإزعاج وافتح في Chrome أو Safari — أي خروج يُسجّل للمعلم.`) + `<details><summary>باقي التعليمات ▾</summary>...</details>` keeping `Chrome` & `Safari` tokens.
  - Equal single-line mode pills (`تسجيل جديد` | `طالب مسجّل`).
  - Keep `#inp-phone` visible & active by default (`لدي رقم شخصي`), put `#inp-guardian` first, and add `رقم ولي الأمر فقط` pill toggling `#exam-stu-phone-wrap` + `usesGuardianPhone` state.
  - Keep `type="text"` + `.key-secret-masked` (ZERO `type="password"`).
  - Relabel `#inp-login-phone` to `رقم الهاتف المسجّل (الطالب أو ولي الأمر)` and remove raw `(PIN)`.
  - Use `validateStudentPhones` and send `uses_guardian_phone` in `student-auth-start` register payload.
- [ ] **Step 4: Update `student.html`, `assets/teacher/students.js`, and `assets/teacher/review.js`**:
  - `student.html`: add `الرئيسية` link in header, update label to `رقم الهاتف المسجّل (الطالب أو ولي الأمر)`, remove raw `(PIN)`.
  - `teacher.html` & `assets/teacher/students.js`: add `بدون رقم شخصي (رقم ولي الأمر فقط)` checkbox in `#tab-students` add form and `openEditStudentModal`; validate with `validateStudentPhones`; render `📱 نفس رقم ولي الأمر` badge in table/modal when phones match.
  - `assets/teacher/review.js`: in `buildWhatsAppSharePanel`, label the second tab `🎓 الطالب (نفس رقم ولي الأمر)` when `studentPhone === guardianPhone`.
- [ ] **Step 5: Update `supabase/functions/student-auth-start/index.ts` and `supabase/functions/student-dashboard/index.ts`**:
  - Use `validateStudentPhones` with `usesGuardianPhone: body.uses_guardian_phone === true`.
- [ ] **Step 6: Update `.gitignore`**
  - Ignore `web-agent-testers/runs/`, `web-agent-testers/run/`, `web-agent-testers/report/`, `web-agent-testers/signin/`.

---

### Task 5: Full Verification & Session Log Update

- [ ] **Step 1: Run unit tests (`npm test`)** — Expected: all tests pass.
- [ ] **Step 2: Run syntax checks (`node --check`) on every edited JS file** — Expected: 0 errors.
- [ ] **Step 3: Run mobile Playwright suite (`npm run test:mobile`) + custom Playwright checks for our new flows** (Command Center exam dropdown + 2-col sorting, `review.js` grading order + deliberate swipe guard, parent-phone-only register flow on `/` & `exam.html`, and 320px/360px/1280px overflow checks).
- [ ] **Step 4: Update `SESSION_LOG.md`** with exact verified test counts and explicit note that `student-auth-start` + `student-dashboard` Edge Functions must be redeployed to Supabase before testing parent-phone-only registration against live DB.
