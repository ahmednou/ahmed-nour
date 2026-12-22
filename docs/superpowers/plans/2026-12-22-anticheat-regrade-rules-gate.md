# Anti-Cheat Hardening, Forced Rules/Timer UI & Teacher AI Re-Grade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement per-exam `max_cheat_exits` auto-submit, hardened anti-cheat detection (fullscreen, keyboard-safe split-screen, 800ms/2-peek threshold, paste/shortcut logging), forced pre-exam rules & prominent timer HUD, and a teacher `🔄 إعادة التصحيح بالـ AI` button.

**Architecture:** One SQL migration (`009_anticheat_hardening.sql`) adds `exams.max_cheat_exits` and expands `attempt_events.event_type` + `sync_attempt_cheat_count`. Pure ES2019 helpers in `assets/core/exam-core.js` drive split-screen classification, strike thresholds, and Arabic event labels; `student-auth-start`, `student-sync`, and `student-submit-grade` enforce metadata, server-side strike cutoff, and teacher JWT re-grading; `exam.html`/`student.js`/`exam.css` and `exams.js`/`review.js` wire the UI.

**Tech Stack:** Static HTML/CSS/ES Modules (ES2019-safe on student pages), Node `node:test`, Supabase PostgreSQL + Deno Edge Functions.

**Spec:** `docs/superpowers/specs/2026-12-22-anticheat-regrade-rules-gate-design.md`

## Global Constraints

- Student-facing JS (`assets/core/exam-core.js`, `assets/exam/student.js`) MUST stay ES2019-safe (no `?.`, `??`, `catch {}`, numeric separators, or `.matchAll()`).
- Keep all Arabic RTL / BiDi and rock-solid no-break CSS rules intact.
- Run `node --test tests/exam-core.test.mjs` and `node --check` on every edited JS file before committing.
- Never commit secrets or API keys.

## Review Focus

- Mobile soft-keyboard opening shrinks `window.innerHeight` by 35–45% while an `<input>` is focused — `isLikelySplitScreen` MUST return `false` when an input/textarea is focused and only height shrank.
- `max_cheat_exits === 0` MUST disable auto-submit completely (both client and server `student-sync`) and show "تسجيل وتحذير فقط" in the gate UI instead of `0 مخالفات`.
- Resuming an existing `in_progress` attempt after page refresh MUST bypass the 5-second rules gate so students do not lose exam time.
- Teacher `action: 'regrade'` MUST reject unauthenticated/non-teacher requests with `401` and reject `in_progress` attempts with `409` so live exams cannot be clobbered.
- iOS Safari lacks `requestFullscreen` — fullscreen request MUST fail silently without throwing or counting a fake violation.

---

### Task 1: Database Migration (`009_anticheat_hardening.sql`)

**Files:**
- Create: `supabase/migrations/009_anticheat_hardening.sql`

**Interfaces:**
- Produces:
  - `public.exams.max_cheat_exits integer not null default 0 check (max_cheat_exits >= 0 and max_cheat_exits <= 20)`
  - Updated `attempt_events_event_type_check` allowing `'tab_hidden'`, `'tab_visible'`, `'window_blur'`, `'warning_shown'`, `'camera_fallback_open'`, `'device_switch'`, `'rapid_exits'`, `'session_resume'`, `'fullscreen_exit'`, `'split_screen'`, `'copy_paste'`, `'screenshot_key'`, `'devtools_key'`, `'auto_submit_cheat'`
  - Updated `public.sync_attempt_cheat_count(uuid)` counting ONLY real exit strikes: `('tab_hidden', 'window_blur', 'rapid_exits', 'fullscreen_exit', 'split_screen')`.

- [ ] **Step 1: Write `supabase/migrations/009_anticheat_hardening.sql`**

Add `alter table public.exams add column if not exists max_cheat_exits int not null default 0 check (max_cheat_exits >= 0 and max_cheat_exits <= 20);`, drop/re-add `attempt_events_event_type_check`, and `create or replace function public.sync_attempt_cheat_count(p_attempt_id uuid)` with the 5 exit strike types.

- [ ] **Step 2: Apply migration to remote Supabase (`vwllrylmwvazedvyakfz`) and verify column + constraint**

Run: `npx --yes supabase db query --remote=vwllrylmwvazedvyakfz --yes -f supabase/migrations/009_anticheat_hardening.sql`
Verify: `select column_name, column_default from information_schema.columns where table_name='exams' and column_name='max_cheat_exits';` returns 1 row.

---

### Task 2: Pure ES2019 Anti-Cheat Helpers & Unit Tests (`exam-core.js` + `exam-core.test.mjs`)

**Files:**
- Modify: `assets/core/exam-core.js`
- Modify: `tests/exam-core.test.mjs`

**Interfaces:**
- Produces (exported from `assets/core/exam-core.js`, ES2019-safe):
  - `isLikelySplitScreen({ innerWidth, innerHeight, screenWidth, screenHeight, baselineWidth, baselineHeight, isInputFocused }) -> boolean`
  - `shouldAutoSubmitForCheating(cheatExitCount, maxCheatExits) -> boolean`
  - `normalizeMaxCheatExits(raw) -> number` (clamps integer `0..20`, defaults `0`)
  - Updated `formatAttemptEventAr(eventType) -> string` with Arabic labels for `'fullscreen_exit'`, `'split_screen'`, `'copy_paste'`, `'screenshot_key'`, `'devtools_key'`, `'auto_submit_cheat'`.

- [ ] **Step 1: Write failing unit tests in `tests/exam-core.test.mjs`**

Add tests asserting:
- `isLikelySplitScreen` returns `false` when `isInputFocused: true` and height drops 40% (mobile keyboard), `false` on normal full viewport, `true` when width drops >=25% vs baseline, and `true` when height drops >=30% while `isInputFocused: false`.
- `shouldAutoSubmitForCheating(3, 3) === true`, `(2, 3) === false`, `(5, 0) === false`.
- `normalizeMaxCheatExits('٣') === 3`, `normalizeMaxCheatExits(-2) === 0`, `normalizeMaxCheatExits(99) === 20`.
- `formatAttemptEventAr` returns clear Arabic strings for all 6 new event types.

- [ ] **Step 2: Run `node --test tests/exam-core.test.mjs` and confirm FAIL**

- [ ] **Step 3: Implement the 4 helpers in `assets/core/exam-core.js` (strictly ES2019-safe)**

- [ ] **Step 4: Run `node --test tests/exam-core.test.mjs` and `node --check assets/core/exam-core.js` and confirm PASS**

---

### Task 3: Edge Functions (`student-auth-start`, `student-sync`, `student-submit-grade`)

**Files:**
- Modify: `supabase/functions/student-auth-start/index.ts`
- Modify: `supabase/functions/student-sync/index.ts`
- Modify: `supabase/functions/student-submit-grade/index.ts`

**Interfaces:**
- `student-auth-start`:
  - `resolveExamRow` selects `max_cheat_exits` and includes it in `exam` response objects.
  - New `body.action === 'exam_meta'` branch returns `{ title, grade_level, duration_minutes, max_cheat_exits, question_count, open_at, close_at }` for published exams without creating/starting an attempt.
- `student-sync`:
  - `CHEAT_EVENTS` includes `'fullscreen_exit'`, `'split_screen'`, `'copy_paste'`, `'screenshot_key'`, `'devtools_key'`, `'auto_submit_cheat'`.
  - After `sync_attempt_cheat_count`, fetches `exam.max_cheat_exits`; returns `max_cheat_exits` and `force_submit: maxCheatExits > 0 && cheatCount >= maxCheatExits`.
- `student-submit-grade`:
  - New `body.action === 'regrade'` branch before student `session_token` check: verifies `verifyTeacherJwt(req)` (401 on failure), loads `attempt_id` (404 if missing, 409 if `status === 'in_progress'`), sets `status: 'grading'`, kicks off `gradeAttemptInBackground(attempt)` via `EdgeRuntime.waitUntil`, returns `{ ok: true, status: 'grading', attempt_id }`.

- [ ] **Step 1: Update `student-auth-start/index.ts` (`max_cheat_exits` + `action: 'exam_meta'`)**
- [ ] **Step 2: Update `student-sync/index.ts` (expanded `CHEAT_EVENTS` + `force_submit` response)**
- [ ] **Step 3: Update `student-submit-grade/index.ts` (`action: 'regrade'` with `verifyTeacherJwt`)**
- [ ] **Step 4: Deploy all 3 Edge Functions with `--no-verify-jwt --use-api --yes` and smoke-test live**

---

### Task 4: Forced Rules Gate, Prominent Timer HUD & Hardened Anti-Cheat (`exam.html`, `exam.css`, `student.js`)

**Files:**
- Modify: `exam.html`
- Modify: `assets/exam/exam.css`
- Modify: `assets/exam/student.js`

**Interfaces:**
- Consumes: `isLikelySplitScreen`, `shouldAutoSubmitForCheating`, `normalizeMaxCheatExits` from `../core/exam-core.js`; `action: 'exam_meta'` from `student-auth-start`; `force_submit` from `student-sync`.

- [ ] **Step 1: Add `screen-gate`, active-exam `#exam-hud` (timer box + strikes box + `#time-track` progress bar), and locked auto-submit message to `exam.html` & `assets/exam/exam.css`** (matching approved `scratch/exam-rules-timer-prototype.html`).
- [ ] **Step 2: Wire pre-exam `exam_meta` fetch + mandatory 3-checkbox + 5s reading countdown gate in `assets/exam/student.js`** (skipping gate when resuming an active `in_progress` attempt or in teacher preview).
- [ ] **Step 3: Wire hardened anti-cheat in `assets/exam/student.js` (strictly ES2019-safe):**
  - Request fullscreen on gate start (silent fallback on iOS Safari); log `fullscreen_exit` on `fullscreenchange` when exiting during active exam.
  - Monitor `window.resize` using `isLikelySplitScreen` (debounced, keyboard-safe); log `split_screen`.
  - Lower `minAwayMs` to `800` and `rapidPeekCount` trigger to `2`.
  - Block & log `paste`, `contextmenu`, `PrintScreen`, `Ctrl/Cmd+C`, `Ctrl/Cmd+V`, `F12`, `Ctrl+Shift+I/J/C` as `copy_paste` / `screenshot_key` / `devtools_key` (warnings only, do not increment strike auto-submit).
  - Update HUD timer bar + strikes pill live; trigger `submitExam(true)` immediately when `shouldAutoSubmitForCheating(state.cheatExitCount, state.maxCheatExits)` or server returns `force_submit: true`.
- [ ] **Step 4: Verify `node --check assets/exam/student.js`, ES2019 static check, and `node --test tests/exam-core.test.mjs`**

---

### Task 5: Teacher Controls (`max_cheat_exits` Setting + `🔄 إعادة التصحيح بالـ AI` Button)

**Files:**
- Modify: `assets/teacher/exams.js`
- Modify: `assets/teacher/review.js`

**Interfaces:**
- `exams.js`: Adds `حد مخالفات التسليم التلقائي (0 = إيقاف)` number input (`0..20`) to the exam settings panel (`edit-time-panel`), saves `max_cheat_exits` on `exams.update(...)`, and displays badge on each exam card.
- `review.js`: Adds `🔄 إعادة التصحيح بالـ AI` button in the attempt queue card (for non-live attempts) and inside the attempt review header, invoking `student-submit-grade` with `{ action: 'regrade', attempt_id }` and polling/refreshing once grading finishes.

- [ ] **Step 1: Add `max_cheat_exits` display + editor input in `assets/teacher/exams.js`**
- [ ] **Step 2: Add `regradeAttemptWithAi` + `🔄 إعادة التصحيح بالـ AI` button in `assets/teacher/review.js`**
- [ ] **Step 3: Run `node --test tests/exam-core.test.mjs` and `node --check` on all JS files**
- [ ] **Step 4: Update `SESSION_LOG.md`, commit, push to `main`, verify GitHub Pages `built`, and test live `regrade` on attempt `a15091c6`**
