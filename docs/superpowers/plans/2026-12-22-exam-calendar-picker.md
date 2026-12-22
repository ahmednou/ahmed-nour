# Exam Full-Month Calendar Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace native `<input type="datetime-local">` in `teacher.html` (`exams.js`) with a custom Arabic RTL full-month bottom-sheet calendar picker that selects both open and close dates/times (24-hour) in one sheet while showing grade-filtered existing exam open, close, and draft dates.

**Architecture:** Pure, ES2019-safe calendar grid, marker-indexing, month-summary, and window-validation helpers live in `assets/core/exam-core.js` with unit tests in `tests/exam-core.test.mjs`. A dedicated UI module `assets/teacher/calendar-picker.js` renders the friendly pastel bottom-sheet/modal styled in `assets/exam/exam.css`, and `assets/teacher/exams.js` replaces the two `datetime-local` inputs with clickable summary buttons backed by hidden ISO-local inputs.

**Tech Stack:** Vanilla ES Modules, HTML/CSS (zero-build static GitHub Pages), Node.js built-in test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-22-exam-calendar-picker-design.md`

## Global Constraints

- **Arabic RTL & BiDi:** Full `dir="rtl"`; wrap all 24-hour times (`09:00`, `23:59`) in `<span class="math-ltr">` (`direction: ltr; unicode-bidi: isolate; white-space: nowrap;`); enforce `word-break: normal; overflow-wrap: normal;`.
- **ES2019 compatibility:** `assets/core/exam-core.js` is shared with student pages — zero optional chaining (`?.`), nullish coalescing (`??`), optional `catch {}`, or numeric separators (`60_000`) inside `exam-core.js`.
- **Zero backend/DB changes & zero external libraries:** Consume `state.exams` already loaded in `teacher.html`.
- **Friendly pastel tokens:** Open `#D9F2D8` / `#16A34A`, Close `#F2D9DC` / `#DC2626`, Draft `#F1F5F9` / `#64748B`, Surface `#FFFFFF`, Ink `#111827`, Selected `#1E293B`, Today ring `#4F46E5`.
- **Verification before commit:** Run `node --test tests/exam-core.test.mjs` and `node --check` on every edited JS file.

## Review Focus

- **Same-day conflict visibility:** Selecting a day that already has another exam opening/closing must still display the colored conflict dots alongside the `فتح`/`إغلاق` anchor label.
- **Invalid/missing timestamps in `state.exams`:** An exam with null or malformed `open_at`/`close_at` must be skipped cleanly by `buildExamCalendarMarkers` and `listMonthScheduledExams` without throwing.
- **Grade matching across label/short/id variants:** Existing DB exams store `grade_level` as full Arabic labels (e.g., `'الصف الثالث الثانوي'`) or short IDs (`'3s'`); filtering must match via `canonicalGradeFn` so no same-grade exams are missed.
- **Leap years & Saturday-first week alignment:** February 2028 (29 days) and months starting on Friday (6 leading empty cells) must produce exact Saturday-first grid offsets.
- **Window shorter than exam duration & equal/reversed times:** `close <= open` must block confirmation (`valid: false`), while `0 < window < durationMinutes` must allow confirmation (`valid: true`) with a non-blocking Arabic amber warning.

---

### Task 1: Pure Calendar & Conflict Helpers in `assets/core/exam-core.js`

**Files:**
- Modify: `assets/core/exam-core.js` (append pure ES2019 helpers at end)
- Test: `tests/exam-core.test.mjs` (import and test all 4 helpers)

**Interfaces:**
- Produces in `assets/core/exam-core.js`:
  - `buildMonthGridCells(year, monthIndex)` → `Array<null | { day: number, dateKey: string }>` (Saturday-first, `monthIndex` 0–11)
  - `buildExamCalendarMarkers(exams, options)` where `options = { excludeExamId, gradeKey, canonicalGradeFn }` → `Record<string, Array<{ type: 'open' | 'close', exam: object, isDraft: boolean, time24: string }>>`
  - `listMonthScheduledExams(exams, year, monthIndex, options)` → `Array<{ exam: object, openDateKey: string, openTime24: string, closeDateKey: string, closeTime24: string, isDraft: boolean, opensInMonth: boolean, closesInMonth: boolean }>`
  - `evaluateExamWindow(openLocalStr, closeLocalStr, durationMinutes)` → `{ valid: boolean, windowMinutes: number, error: string, warning: string }`

- [ ] **Step 1: Write the failing unit tests in `tests/exam-core.test.mjs`**

Add imports for `buildMonthGridCells`, `buildExamCalendarMarkers`, `listMonthScheduledExams`, and `evaluateExamWindow` at the top of `tests/exam-core.test.mjs` and add 4 tests covering:
- `buildMonthGridCells`: Dec 2026 (starts Tuesday → 3 leading nulls, 31 days), Feb 2028 leap year (29 days), Friday-start month (6 leading nulls).
- `buildExamCalendarMarkers`: excludes `excludeExamId`, filters by canonical grade when `gradeKey` is set, returns all grades when `gradeKey` is empty, marks both `open` and `close` days with `isDraft` and 24h `time24`, skips null/invalid dates safely.
- `listMonthScheduledExams`: returns exams opening or closing in the target month sorted by earliest relevant date, excludes self, respects grade filter.
- `evaluateExamWindow`: rejects `close <= open` or invalid strings (`valid: false` + Arabic error), warns when `0 < windowMinutes < durationMinutes` (`valid: true` + Arabic warning), and returns clean `{ valid: true, error: '', warning: '' }` when `windowMinutes >= durationMinutes`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/exam-core.test.mjs`
Expected: FAIL because the 4 functions are not yet exported from `assets/core/exam-core.js`.

- [ ] **Step 3: Implement the 4 ES2019-safe helpers in `assets/core/exam-core.js`**

Implement `buildMonthGridCells`, `buildExamCalendarMarkers`, `listMonthScheduledExams`, and `evaluateExamWindow` using local `Date` parsing (`getFullYear`, `getMonth`, `getDate`, `getHours`, `getMinutes`) and zero post-ES2019 syntax (`?.`, `??`, `catch {}`).

- [ ] **Step 4: Run tests and syntax check**

Run: `node --test tests/exam-core.test.mjs && node --check assets/core/exam-core.js`
Expected: All tests PASS, zero syntax errors.

---

### Task 2: Friendly Bottom-Sheet Calendar Picker (`assets/teacher/calendar-picker.js` & `assets/exam/exam.css`)

**Files:**
- Create: `assets/teacher/calendar-picker.js`
- Modify: `assets/exam/exam.css` (append `.dt-trigger`, `.cal-backdrop`, `.cal-sheet`, `.cal-dual-tabs`, `.cal-grid`, `.cal-day`, `.cal-agenda`, `.cal-month-summary`, `.cal-time-box`, `.cal-footer` styles)

**Interfaces:**
- Consumes from `assets/core/exam-core.js`: `escapeHtml`, `buildMonthGridCells`, `buildExamCalendarMarkers`, `listMonthScheduledExams`, `evaluateExamWindow`
- Produces in `assets/teacher/calendar-picker.js`:
  - `formatTriggerDateAr(localValue)` → `{ dateLabel: string, timeLabel: string }`
  - `openExamCalendarPicker({ exam, allExams, openValue, closeValue, initialTarget, durationMinutes, gradeKey, gradeLabel, gradeShort, canonicalGradeFn, onConfirm })` → opens modal, calls `onConfirm({ openValue, closeValue })` with `'YYYY-MM-DDTHH:MM'` strings on confirm.

- [ ] **Step 1: Add calendar picker styles to `assets/exam/exam.css`**

Append responsive, RTL-safe styles matching the approved prototype (`scratch/exam-calendar-prototype.html`) plus:
- Anchor + dots co-existence on `.cal-day` (`.cal-day-tag` + `.cal-day-dots` both visible when a selected open/close day also has another exam).
- `.cal-conflict-pill` amber banner when the selected day has a same-grade exam.
- `.cal-warn-bar` amber banner for `windowMinutes < durationMinutes`.
- `.cal-month-summary` collapsible `<details>` block listing all exams in the visible month without moving the selected date.
- Desktop centered dialog at `@media (min-width: 640px)` and mobile bottom-sheet below `640px`.

- [ ] **Step 2: Create `assets/teacher/calendar-picker.js`**

Implement `formatTriggerDateAr` and `openExamCalendarPicker`:
- Reuses a single `<div id="exam-cal-backdrop" class="cal-backdrop">` mounted on `document.body`.
- Closes on `✕`, `إلغاء`, backdrop click, or `Escape` key (cleaning up the `keydown` listener on close).
- Dual live header tabs (`موعد الفتح` / `موعد الإغلاق`) showing date + 24h time, switching active target without closing the sheet.
- Grade filter toggle (`<gradeShort> فقط` active by default, `كل الصفوف` optional).
- Full Saturday-first Arabic month grid with `<` / `اليوم` / `>` navigation, `فتح` / `إغلاق` / `فتح/إغلاق` labels, soft indigo range fill between own open & close days, AND always-visible conflict dots on every cell.
- Selected-day agenda strip with same-grade conflict highlight + collapsible `امتحانات هذا الشهر (N)` `<details>` list.
- 24-hour time steppers (`00`–`23`, `00`–`59`, `±1h` / `±5m` + direct numeric input with Arabic-digit normalization) + quick presets (`09:00`, `14:00`, `18:00`, `20:00`, `23:59`).
- Live `evaluateExamWindow` validation: disables `تأكيد الموعدين ✓` on blocking error, shows soft amber warning if window < `durationMinutes`.

- [ ] **Step 3: Syntax check `assets/teacher/calendar-picker.js`**

Run: `node --check assets/teacher/calendar-picker.js`
Expected: Exit code 0.

---

### Task 3: Wire Calendar Picker into `assets/teacher/exams.js`, Bump Cache-Buster & Verify

**Files:**
- Modify: `assets/teacher/exams.js:1-265`
- Modify: `teacher.html:13,227`
- Modify: `SESSION_LOG.md`

**Interfaces:**
- Consumes from `assets/teacher/calendar-picker.js`: `openExamCalendarPicker`, `formatTriggerDateAr`

- [ ] **Step 1: Update `assets/teacher/exams.js`**

- Import `openExamCalendarPicker` and `formatTriggerDateAr` from `./calendar-picker.js`.
- In `renderExams`, replace the two `<input type="datetime-local">` controls with:
  - Hidden `<input type="hidden" class="inp-open" value="...">` and `<input type="hidden" class="inp-close" value="...">`
  - Two accessible `.dt-trigger` buttons (`btn-pick-open`, `btn-pick-close`) displaying formatted Arabic date + 24h `math-ltr` time.
- Wire both buttons to `openExamCalendarPicker(...)` passing `exam: ex`, `allExams`, current `.inp-open`/`.inp-close` values, `initialTarget: 'open' | 'close'`, live `Number(card.querySelector('.inp-dur').value) || ex.duration_minutes`, canonical grade info from `EGYPT_GRADES`, and `onConfirm` which updates both hidden inputs and refreshes both trigger buttons.

- [ ] **Step 2: Bump cache-buster query string in `teacher.html`**

Update `assets/exam/exam.css?v=20261222b` → `?v=20261222c` and `assets/teacher/main.js?v=20261222b` → `?v=20261222c`.

- [ ] **Step 3: Run full local verification suite**

Run:
```powershell
node --test tests/exam-core.test.mjs
Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }
```
Expected: All unit tests pass, all JS files pass `node --check`, and ES2019 check on `assets/core/exam-core.js` reports zero modern syntax hits.

- [ ] **Step 4: Visual/interactive verification & update `SESSION_LOG.md`**

Verify the rendered calendar picker in a headless/real check (or live local server) at `390×844` and `1080×720` with zero console errors and zero horizontal overflow, then append a verified entry to `SESSION_LOG.md`.
