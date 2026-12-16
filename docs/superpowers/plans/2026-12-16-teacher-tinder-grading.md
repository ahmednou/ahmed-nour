# Teacher Per-Student Tinder-Style Grading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the `#tab-review` teacher grading UI in `teacher.html` so each student has a dedicated grading view presenting one large, readable question card at a time (Tinder-style) with big half-point score buttons.

**Architecture:** Pure deck-filtering, half-point step generation, total-score calculation, and next-student selection helpers live in `assets/core/exam-core.js` (covered by `node --test`). `assets/teacher/main.js` fetches `question_type` alongside each answer and coordinates exam switching / `#attempt=<id>` hash routing. `assets/teacher/review.js` renders the two-screen flow (Student Queue ↔ Per-Student Single-Question Deck + Final Confirm Card + Photo Lightbox), styled in `assets/exam/exam.css`.

**Tech Stack:** Zero-build ES Modules, HTML/CSS (Arabic RTL + BiDi math isolation), Supabase JS v2 (`@supabase/supabase-js@2`), Node.js built-in test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-16-teacher-tinder-grading-design.md`

## Global Constraints

- Arabic RTL (`dir="rtl"`) throughout; isolate math tokens, numbers, phones, and Latin text with `.math-ltr` (`dir="ltr"; unicode-bidi: isolate`) or `tokenizeKeepMathChunks`.
- Zero secrets in client JS; no database migrations or Supabase Edge Function changes.
- Keep `teacher.html` at repository root (no separate `grade.html`).
- Every edited JS file must pass `node --check <file>` and `node --test tests/exam-core.test.mjs` before commit.

## Review Focus

- **Empty filtered deck:** If a student has zero `written_steps` / `mcq_with_steps` / `ai_uncertain` / `photo_path` answers, the grading view must not crash or render a blank card; it must land on the Final Confirm Card with a clear notice and a one-tap toggle to `كل الأسئلة`.
- **Non-integer or large `max_points`:** `buildHalfPointSteps(maxPoints)` must handle `1.5`, `3`, or `0` without floating-point drift (`0.1 + 0.2`) and cap/fallback cleanly if `maxPoints > 10` so the card does not flood with 50 buttons.
- **Total score accuracy while filtered:** `computeAttemptTotalScore(answers)` must sum across ALL answers of the attempt (including auto-graded MCQs hidden by the default filter), and a failed Supabase `attempt_answers` update must alert and not corrupt local state.
- **Missing or failed signed photo URL:** If `photo_path` is null or `createSignedUrl` returns null/empty, the card must render cleanly without throwing or blocking navigation.
- **Hash & exam-switch state:** Changing `#review-exam-select` or pressing browser Back (`hashchange`) must cleanly return to the Student Queue and never display an attempt from a previous exam.

---

### Task 1: Pure Grading-Deck Helpers in `assets/core/exam-core.js`

**Files:**
- Modify: `assets/core/exam-core.js`
- Test: `tests/exam-core.test.mjs`

**Interfaces:**
- Produces (exported from `assets/core/exam-core.js`):
  - `filterReviewAnswers(answers: Array<object>, mode: 'flagged_or_written' | 'all') -> Array<object>`
  - `buildHalfPointSteps(maxPoints: number) -> Array<number>`
  - `computeAttemptTotalScore(answers: Array<object>) -> number`
  - `findNextUnconfirmedAttemptId(attempts: Array<object>, currentAttemptId: string) -> string | null`

- [ ] **Step 1: Write the failing tests in `tests/exam-core.test.mjs`**

```js
test('filterReviewAnswers defaults to flagged or written/photo and supports all', () => {
  const answers = [
    { id: '1', question_type: 'mcq', ai_uncertain: false, photo_path: null },
    { id: '2', question_type: 'mcq', ai_uncertain: true, photo_path: null },
    { id: '3', question_type: 'written_steps', ai_uncertain: false, photo_path: 'p/3.jpg' },
    { id: '4', question_type: 'mcq_with_steps', ai_uncertain: false, photo_path: null }
  ];
  assert.deepEqual(filterReviewAnswers(answers, 'flagged_or_written').map((a) => a.id), ['2', '3', '4']);
  assert.deepEqual(filterReviewAnswers(answers, 'all').map((a) => a.id), ['1', '2', '3', '4']);
  assert.deepEqual(filterReviewAnswers([], 'flagged_or_written'), []);
});

test('buildHalfPointSteps generates clean 0.5 increments and handles edge maxPoints', () => {
  assert.deepEqual(buildHalfPointSteps(2), [0, 0.5, 1, 1.5, 2]);
  assert.deepEqual(buildHalfPointSteps(1.5), [0, 0.5, 1, 1.5]);
  assert.deepEqual(buildHalfPointSteps(0), [0]);
  assert.deepEqual(buildHalfPointSteps(-1), [0]);
});

test('computeAttemptTotalScore sums teacher_score falling back to ai_score across all answers', () => {
  const answers = [
    { teacher_score: 1.5, ai_score: 1 },
    { teacher_score: null, ai_score: 2 },
    { teacher_score: undefined, ai_score: null }
  ];
  assert.equal(computeAttemptTotalScore(answers), 3.5);
  assert.equal(computeAttemptTotalScore([]), 0);
});

test('findNextUnconfirmedAttemptId picks next unconfirmed attempt wrapping around', () => {
  const attempts = [
    { id: 'a1', status: 'confirmed' },
    { id: 'a2', status: 'awaiting_teacher' },
    { id: 'a3', status: 'confirmed' },
    { id: 'a4', status: 'awaiting_teacher' }
  ];
  assert.equal(findNextUnconfirmedAttemptId(attempts, 'a2'), 'a4');
  assert.equal(findNextUnconfirmedAttemptId(attempts, 'a4'), 'a2');
  assert.equal(findNextUnconfirmedAttemptId([{ id: 'a1', status: 'confirmed' }], 'a1'), null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/exam-core.test.mjs`
Expected: FAIL with `SyntaxError` / `not defined` for the new exports.

- [ ] **Step 3: Implement the four pure helpers in `assets/core/exam-core.js`**

- `filterReviewAnswers(answers = [], mode = 'flagged_or_written')`: if `mode === 'all'` return `answers.slice()`; otherwise keep items where `Boolean(a.ai_uncertain) || Boolean(a.photo_path) || (a.question_type && a.question_type !== 'mcq')`.
- `buildHalfPointSteps(maxPoints)`: coerce `Number(maxPoints)`; if `!Number.isFinite(n) || n <= 0`, return `[0]`. Step by `0.5` using integer half-units (`for (let h = 0; h <= Math.round(n * 2); h++)`) so there is no float drift (`h / 2`), and if `n > 10` return `[]` (signaling UI to show a numeric input fallback alongside quick `0` / `maxPoints` buttons).
- `computeAttemptTotalScore(answers = [])`: sum `Number(a.teacher_score ?? a.ai_score ?? 0)` and return `Math.round(sum * 100) / 100`.
- `findNextUnconfirmedAttemptId(attempts = [], currentAttemptId)`: search from `currentIdx + 1` wrapping around `attempts`, returning the first `id !== currentAttemptId && status !== 'confirmed'`, or `null`.

- [ ] **Step 4: Run tests and syntax check**

Run: `node --test tests/exam-core.test.mjs; node --check assets/core/exam-core.js`
Expected: PASS (all existing + 4 new tests) and exit 0.

- [ ] **Step 5: Commit**

```powershell
git add assets/core/exam-core.js tests/exam-core.test.mjs
git commit -m "feat: add pure Tinder-grading deck helpers and tests"
```

---

### Task 2: Wire `question_type`, Hash Routing, and Review Tab Shell

**Files:**
- Modify: `teacher.html:85-95`
- Modify: `assets/teacher/main.js:78-138`

**Interfaces:**
- Consumes: `renderReviewWorkspace(state, ctx)` from `assets/teacher/review.js` (defined in Task 3).
- Produces:
  - `state.attempts[].answers[].question_type` (`'mcq' | 'written_steps' | 'mcq_with_steps'`)
  - `state.activeAttemptId` (`string | null`)
  - `state.reviewFilterMode` (`'flagged_or_written' | 'all'`, default `'flagged_or_written'`)
  - `state.activeQuestionIndex` (`number`, default `0`)

- [ ] **Step 1: Update `#tab-review` in `teacher.html`**

Replace the old `#chk-uncertain-only` + `#review-list` toolbar with a clean `#review-toolbar` (holding `#review-exam-select` and summary count) and `#review-workspace` container where `review.js` renders either the Student Queue or the Per-Student Grading View.

- [ ] **Step 2: Update `assets/teacher/main.js`**

- In `state` (line 11), add `activeAttemptId: null`, `reviewFilterMode: 'flagged_or_written'`, `activeQuestionIndex: 0`.
- In `loadAttemptsForExam` (line 88), include `question_type` in `question:questions(order_index, question_type, prompt_text, max_points)` and map `question_type: x.question?.question_type ?? 'mcq'`.
- On exam change (`exSel.onchange`) or `loadAttemptsForExam`, clear `state.activeAttemptId = null`, `state.activeQuestionIndex = 0`, and clear `#attempt=` hash if present.
- In `init()`, remove the obsolete `#chk-uncertain-only` listener, sync `window.location.hash` (`#attempt=<id>`) on `hashchange` so browser Back returns to the Student Queue, and call `renderReviewWorkspace(state, ctx)` from `populateReviewSelectors()`.

- [ ] **Step 3: Verify syntax**

Run: `node --check assets/teacher/main.js`
Expected: exit 0 (runtime integration verified with Task 3).

- [ ] **Step 4: Commit**

```powershell
git add teacher.html assets/teacher/main.js
git commit -m "feat: wire question_type and per-student review state in teacher dashboard"
```

---

### Task 3: Per-Student Tinder-Style Grading UI in `assets/teacher/review.js`

**Files:**
- Modify: `assets/teacher/review.js` (replace `renderReviewList` with `renderReviewWorkspace`)

**Interfaces:**
- Consumes from `assets/core/exam-core.js`: `escapeHtml`, `filterReviewAnswers`, `buildHalfPointSteps`, `computeAttemptTotalScore`, `findNextUnconfirmedAttemptId`.
- Produces: `export async function renderReviewWorkspace(state, { getSupabase })`.

- [ ] **Step 1: Implement Student Queue view in `assets/teacher/review.js`**

When `state.activeAttemptId` is `null` (or not found in `state.attempts`):
- Render clean student cards in `#review-workspace` showing: student `full_name`, `.math-ltr` phones, version badge, status badge (`معتمد ✓` vs `بانتظار الاعتماد`), flagged count (`count(ai_uncertain)`), cheat-exit badge (`خروج: N`), current score (`computeAttemptTotalScore(a.answers)`), and a primary `ابدأ التصحيح` (or `مراجعة الدرجة` if confirmed) button.
- Clicking the button sets `state.activeAttemptId = a.id`, `state.activeQuestionIndex = 0`, updates `window.location.hash = '#attempt=' + a.id`, and calls `renderReviewWorkspace`.

- [ ] **Step 2: Implement Per-Student Single-Question Deck & Final Confirm Card**

When `state.activeAttemptId` matches an attempt `a`:
- Hide `#review-toolbar` (exam selector) so the view is distraction-free, and show the sticky **Student Grading Header**:
  - `← رجوع للطلاب` button (clears `activeAttemptId`, clears hash, re-renders queue)
  - Student `full_name` + `نسخة N`
  - Live total score (`المجموع: X / Y`) computed via `computeAttemptTotalScore(a.answers)`
  - Progress indicator (`2 / 6` or `الاعتماد النهائي`)
  - Deck filter toggle pill (`المقالي وغير المؤكد` ↔ `كل الأسئلة`) that updates `state.reviewFilterMode`, resets `state.activeQuestionIndex = 0`, and re-renders.
- Compute `deck = filterReviewAnswers(a.answers, state.reviewFilterMode)`.
- If `state.activeQuestionIndex >= deck.length` (including when `deck.length === 0`):
  - Render the **Final Confirm Card** showing total score, a note if `deck.length === 0` (`لا توجد أسئلة مقالية أو غير مؤكدة — يمكنك عرض كل الأسئلة أو اعتماد الدرجة مباشرة`), `تأكيد واعتماد الدرجة النهائية` button (saves `teacher_total_score`, `status: 'confirmed'`, `confirmed_at` to `exam_attempts`), and `الطالب التالي →` button (uses `findNextUnconfirmedAttemptId` to jump straight to the next student).
- Otherwise, render the **Single-Question Tinder Card** for `ans = deck[state.activeQuestionIndex]`:
  - Large question label (`سؤال ${ans.order_index}` + `من ${ans.max_points} درجة`) and large RTL prompt (`escapeHtml(ans.prompt)`).
  - Student's answer (`selected_choice` / `template_values`) and **large handwritten photo** (fetched via `getPhotoSignedUrl`, with click-to-open full-screen lightbox overlay).
  - `ai_question_for_teacher` callout (if present) and `ai_feedback_ar`.
  - **Big Half-Point Score Buttons** from `buildHalfPointSteps(ans.max_points)` (highlighting the current `ans.teacher_score ?? ans.ai_score`). If `steps.length === 0` (`max_points > 10`), render quick `0` / `max_points` buttons + a large numeric input.
  - Tapping a score button saves `attempt_answers.teacher_score` to Supabase; on success, updates `ans.teacher_score`, updates the live total, and advances `state.activeQuestionIndex++` with a smooth slide transition. On Supabase error, alerts without corrupting `ans.teacher_score`.
  - `← السابق` / `التالي →` buttons and horizontal touch swipe (`touchstart` / `touchend`, `>= 60px` delta) navigate between cards without altering scores.

- [ ] **Step 3: Verify syntax and tests**

Run: `node --check assets/teacher/review.js; node --test tests/exam-core.test.mjs`
Expected: exit 0 and all tests pass.

- [ ] **Step 4: Commit**

```powershell
git add assets/teacher/review.js
git commit -m "feat: implement per-student Tinder-style grading view"
```

---

### Task 4: Styling, Photo Lightbox & Local Browser Verification

**Files:**
- Modify: `assets/exam/exam.css` (append Tinder grading card, half-point pill grid, student queue, and photo lightbox styles)

- [ ] **Step 1: Add styling in `assets/exam/exam.css`**

Add clean, high-contrast styles for:
- `.review-queue-card` (student queue items with clear status/score hierarchy)
- `.tinder-topbar` (sticky per-student header with back button, live total, filter pill)
- `.tinder-card` (centered `max-width: 720px`, generous padding, `1.15rem`–`1.25rem` question prompt, subtle slide-in animation)
- `.tinder-photo` (large `max-height: 420px`, `cursor: zoom-in`, clean border) and `.photo-lightbox` (fixed full-screen dark backdrop with close button)
- `.score-pills-grid` and `.score-pill-btn` (`min-width: 64px; min-height: 52px; font-size: 1.1rem; font-weight: 900`, `.active` highlight)
- `.tinder-nav-row` (`السابق` / `التالي` buttons)

- [ ] **Step 2: Run full local verification checks**

Run:
```powershell
node --test tests/exam-core.test.mjs
Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }
```
Expected: All unit tests pass and all JS files pass `node --check` with zero errors.

- [ ] **Step 3: Commit**

```powershell
git add assets/exam/exam.css
git commit -m "style: add Tinder-style grading card, score pills, and photo lightbox styles"
```
