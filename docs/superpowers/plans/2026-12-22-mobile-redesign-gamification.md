# Mobile-First Redesign & Anti-Cheat Gamification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign `student.html`, `teacher.html`, and the `exam.html` completion screen into a mobile-first, animated Arabic RTL math platform with server-computed anti-cheat gamification (Clean Shield, XP, Ranks, 3-Layer Personal Avatar + Dream Goal, Grade Honor Board, and Teacher Command Center).

**Architecture:** Two-phase rollout built directly on the existing zero-build static frontend + Supabase Edge Functions architecture. **Phase A** ships the Blueprint visual system, mobile sticky bottom-nav shell, GPU-safe motion, `blur`-only popup grace, instant on-submit Clean Shield celebration, and Teacher Command Center using existing DB columns; **Phase B** adds SQL migration `010_gamification_profiles.sql`, server-authoritative XP/Rank/Honor Board computation in `student-dashboard`, student profile customization, and teacher `teacher_star` / `excused_cheat` / `honor_revoked` overrides.

**Tech Stack:** Static HTML + CSS + ES2019-safe ES Modules (GitHub Pages), Supabase Postgres + Deno Edge Functions, `node --test`, Playwright Mobile E2E (`tests/mobile-e2e/`).

**Spec / Approved Prototype:** `scratch/redesign-gamify-prototype.html`

## Global Constraints

- Arabic RTL (`lang="ar" dir="rtl"`) across all UI; strict BiDi `.math-ltr` (`direction: ltr; unicode-bidi: isolate; display: inline-block;`) for phone numbers, codes, ratios, and ASCII tokens, `.math-expr` (`display: inline-block; white-space: nowrap;`) for inline math, and `word-break: normal; overflow-wrap: normal;`.
- Android 6 legacy compatibility: ES2019-safe JS in all student-facing files (`assets/core/exam-core.js`, `assets/exam/student.js`, `assets/exam/student-dash.js`, `assets/core/portal-login.js`) — zero `?.`, `??`, `catch {}`, numeric separators, or `.matchAll()`.
- Zero `backdrop-filter`, zero render-blocking external font/CDN imports, and honor `@media (prefers-reduced-motion: reduce)`.
- Never break live root URLs: `index.html`, `exam.html`, `student.html`, `teacher.html`, `e/`, `my/`, `t/`.
- Server-authoritative gamification: XP, Streak, Rank, and Honor Board are computed exclusively on the server from confirmed `exam_attempts`. Clients may only send allowlisted profile preferences (`gender`, `dream_id`, `avatar_mode`, `avatar_icon`, `avatar_bg_id`, `hide_from_honor_board`).
- Never leak secrets in client JS or git; keep RLS enabled with zero direct `anon` table access.
- Every edited JS file must pass `node --check`, `node --test tests/exam-core.test.mjs`, and (for student files) ES2019 static compatibility check before commit.

## Review Focus

1. **Accidental phone calls / low-battery popups:** Browsers cannot distinguish OS calls or system alerts from tab switching; quick `blur`-only popups where `document.hidden === false` must get a `2500ms` grace period, and teachers must have a 1-tap `excused_cheat` override (`🛡️ إعفاء من المخالفة`) that restores Clean Shield, XP, and Honor Board eligibility.
2. **Second-device cheating (`0 exits` + suspicious timings/steps):** Teacher must have a 1-tap `honor_revoked` toggle (`⚠️ إلغاء نقاط الشرف`) per attempt that strips XP and Honor Board placement even when `cheat_count === 0`.
3. **New students unable to catch up:** Cumulative Rank & Avatar Frame uses lifetime confirmed XP, while the Grade Honor Board ranks strictly over a rolling 30-day window (Top 5 only).
4. **Retake XP farming:** Deduplicate XP strictly once per `(student_id, exam_id)` using only the latest confirmed attempt.
5. **Family privacy (especially girls):** Display Top 5 only (never bottom ranks), format names as first name + father's initial (`سلمى إ.`), and honor `hide_from_honor_board` opt-out while keeping the student's private XP and Rank Frame intact.
6. **24-hour post-submit dead zone:** When submitting with `cheatExitCount === 0`, `#screen-done` must immediately celebrate the Clean Shield (`+30 XP` pending confirmation) with confetti instead of showing a flat confirmation card.
7. **Client-side XP tampering:** `student-dashboard` must reject/ignore any client-sent XP, rank, streak, or badge fields via `sanitizeStudentProfilePatch`.

---

## File Structure

- `assets/core/exam-core.js` — Shared ES2019-safe gamification constants, pure calculation helpers, profile sanitizer, and `blur`-only leave threshold helper.
- `supabase/functions/_shared/exam-core.ts` — TypeScript mirror of Task 1 pure helpers for Edge Functions.
- `supabase/migrations/010_gamification_profiles.sql` — Additive columns on `students`, `exam_attempts`, and `exams`.
- `supabase/functions/student-dashboard/index.ts` — `update_profile` action, server-computed `gamification` payload, and privacy-safe 30-day `honor_board` query.
- `assets/exam/exam.css` — Blueprint Navy + graph-paper visual identity, bottom nav, bottom sheet, 5 rank frames + broken frame, GPU-safe keyframes.
- `student.html` + `assets/exam/student-dash.js` — Mobile bottom-nav Student App, Hero with Avatar/Frame/Dream/XP/Streak/Shield, live Mission countdown, 3-Layer Avatar Studio bottom sheet, Honor Board, Badges.
- `exam.html` + `assets/exam/student.js` — `blur`-only `2500ms` grace separation + instant Clean Shield celebration on `#screen-done`.
- `teacher.html` + `assets/teacher/main.js` + `assets/teacher/review.js` — Mobile-friendly Command Center default tab, live radar strip, 2×2 KPI grid, priority queue with `teacher_star` / `excused_cheat` / `honor_revoked` controls, and Clean Shield WhatsApp stamp.
- `tests/exam-core.test.mjs` — Unit tests covering all new pure helpers and all 7 Review Focus edge cases.

---

### Task 1: Core Pure Gamification & Anti-Cheat Helpers (TDD)

**Files:**
- Modify: `assets/core/exam-core.js`
- Modify: `supabase/functions/_shared/exam-core.ts`
- Test: `tests/exam-core.test.mjs`

**Interfaces:**
- Produces (exported from both `exam-core.js` and `_shared/exam-core.ts`):
  - `RANKS`: 5 tiers — `bronze` (`مبتدئ`/`مبتدئة`, `0–199`), `silver` (`مُتقدّم`/`مُتقدّمة`, `200–449`), `gold` (`متفوّق`/`متفوّقة`, `450–799`), `emerald` (`نابغة`/`نابغة`, `800–1199`), `diamond` (`الأسطورة`/`الأسطورة`, `1200+`)
  - `DREAMS`: 9 dreams (`doctor`, `engineer`, `coder`, `pharmacist`, `pilot`, `scientist`, `judge`, `teacher`, `maker` — each `{ id, icon, m, f }`)
  - `AVATAR_ICONS`: 11 icons matching the 9 dreams + `🦁` + `⚡`
  - `AVATAR_BGS`: 8 curated background colors (`navy`, `emerald`, `maroon`, `purple`, `sky`, `amber`, `rose`, `charcoal`)
  - `getGenderedLabel(item, gender)` → `string`
  - `getRankInfo(xp)` → `{ cur, next, pct, remaining }`
  - `formatHonorDisplayName(fullName)` → `string` (first name + father's initial, e.g. `'سلمى إبراهيم حسن'` → `'سلمى إ.'`)
  - `computeAttemptXp({ score, maxScore, cheatCount, excusedCheat, honorRevoked, streakBefore, teacherStar })` → `number`
  - `computeStudentGamification(confirmedAttempts, nowMs)` → `{ lifetimeXp, honorWindowXp, streak, cleanShieldActive, rank, earnedBadges }`
  - `sanitizeStudentProfilePatch(input)` → allowlisted profile object only
  - Update `shouldCountLeaveEvent(awayMs, opts)` to support `wasDocumentHidden === false` using `blurGraceMs = 2500`

- [ ] **Step 1: Write failing unit tests in `tests/exam-core.test.mjs`**
  - `getGenderedLabel` returns feminine label for `'female'` and masculine for `'male'` across `DREAMS` (including `'maker'` → `'صانع المستقبل'` / `'صانعة المستقبل'`) and `RANKS`.
  - `formatHonorDisplayName('سلمى إبراهيم حسن') === 'سلمى إ.'` and handles single-word/extra-space names safely.
  - `computeAttemptXp`:
    - Returns `0` when `cheatCount > 0 && !excusedCheat`.
    - Returns full XP (`Math.round(pct) + 30 + Math.min(50, streakBefore * 10) + (teacherStar ? 25 : 0)`) when `excusedCheat === true` even if `cheatCount > 0`.
    - Returns `0` when `honorRevoked === true` even if `cheatCount === 0`.
    - Caps streak bonus at `50`.
  - `computeStudentGamification`:
    - Deduplicates multiple confirmed attempts for the same `exam_id` (counts latest confirmed attempt only — retake cannot farm double XP).
    - Separates `lifetimeXp` (all confirmed exams) from `honorWindowXp` (confirmed exams within rolling 30 days of `nowMs`).
    - Resets `streak` to `0` and `cleanShieldActive` to `false` on an unexcused cheated or `honorRevoked` latest attempt.
  - `sanitizeStudentProfilePatch` strips `xp`, `rank`, `streak`, `total_score`, and invalid enum/icon/color values.
  - `shouldCountLeaveEvent(1500, { minAwayMs: 800, wasDocumentHidden: false, blurGraceMs: 2500 }) === false` while `shouldCountLeaveEvent(1500, { minAwayMs: 800, wasDocumentHidden: true, blurGraceMs: 2500 }) === true`.

- [ ] **Step 2: Run tests to verify failure**
  Run: `node --test tests/exam-core.test.mjs`
  Expected: FAIL (missing exports / updated behavior).

- [ ] **Step 3: Implement helpers in `assets/core/exam-core.js` (ES2019-safe) and mirror in `supabase/functions/_shared/exam-core.ts`**
  Keep zero `?.`, `??`, `catch {}`, numeric separators, or `.matchAll()` in `exam-core.js`.

- [ ] **Step 4: Run tests and syntax check**
  Run: `node --test tests/exam-core.test.mjs; node --check assets/core/exam-core.js`
  Expected: All tests PASS, exit code 0.

- [ ] **Step 5: Commit**
  ```bash
  git add assets/core/exam-core.js supabase/functions/_shared/exam-core.ts tests/exam-core.test.mjs
  git commit -m "feat(core): add ES2019 gamification, avatar, and blur-grace helpers"
  ```

---

### Task 2: Additive SQL Migration `010_gamification_profiles.sql`

**Files:**
- Create: `supabase/migrations/010_gamification_profiles.sql`

**Interfaces:**
- Produces DB columns (all with safe defaults so existing live rows and Edge Functions continue working without downtime):
  - `students`: `gender TEXT NOT NULL DEFAULT 'male' CHECK (gender IN ('male', 'female'))`, `dream_id TEXT NOT NULL DEFAULT 'doctor'`, `avatar_mode TEXT NOT NULL DEFAULT 'initials' CHECK (avatar_mode IN ('initials', 'icon'))`, `avatar_icon TEXT NOT NULL DEFAULT '🩺'`, `avatar_bg_id TEXT NOT NULL DEFAULT 'navy'`, `hide_from_honor_board BOOLEAN NOT NULL DEFAULT false`
  - `exam_attempts`: `teacher_star BOOLEAN NOT NULL DEFAULT false`, `excused_cheat BOOLEAN NOT NULL DEFAULT false`, `honor_revoked BOOLEAN NOT NULL DEFAULT false`
  - `exams`: `honor_board_enabled BOOLEAN NOT NULL DEFAULT true`

- [ ] **Step 1: Write `supabase/migrations/010_gamification_profiles.sql`** using `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements and keep RLS unchanged (zero `anon` grants).
- [ ] **Step 2: Apply migration to Supabase project `vwllrylmwvazedvyakfz`** following `workflows/03-deploy-supabase/INSTRUCTIONS.md` (SQL Editor / MCP execute) and verify columns exist.
- [ ] **Step 3: Commit**
  ```bash
  git add supabase/migrations/010_gamification_profiles.sql
  git commit -m "feat(db): add gamification profile and teacher override columns"
  ```

---

### Task 3: Server-Authoritative `student-dashboard` Edge Function

**Files:**
- Modify: `supabase/functions/student-dashboard/index.ts`

**Interfaces:**
- Consumes: `sanitizeStudentProfilePatch`, `computeStudentGamification`, `formatHonorDisplayName` from `../_shared/exam-core.ts`.
- Produces:
  - `action: 'update_profile'` accepting only allowlisted profile fields (ignores any `xp`/`rank`/`streak` sent by client).
  - Response additions:
    - `student` includes `gender`, `dream_id`, `avatar_mode`, `avatar_icon`, `avatar_bg_id`, `hide_from_honor_board`.
    - `gamification`: `{ lifetimeXp, honorWindowXp, streak, cleanShieldActive, rank, earnedBadges }`.
    - `honor_board`: Top 5 students in the student's `grade_level` with `honorWindowXp > 0`, `hide_from_honor_board = false`, strictly confirmed attempts where `(cheat_exit_count = 0 OR excused_cheat = true) AND honor_revoked = false`, each entry `{ display_name, gender, dream_id, avatar_mode, avatar_icon, avatar_bg_id, xp, streak, is_me }`.

- [ ] **Step 1: Update `student-dashboard/index.ts`** to select the new `students` and `exam_attempts` columns, handle `action: 'update_profile'`, compute `gamification` for the signed-in student, and build the rolling 30-day grade `honor_board` (Top 5 only, privacy-formatted via `formatHonorDisplayName`).
- [ ] **Step 2: Verify `student-dashboard` ignores tampered XP fields** by checking `sanitizeStudentProfilePatch` output and deploying per `workflows/03-deploy-supabase/INSTRUCTIONS.md`.
- [ ] **Step 3: Smoke-test live endpoint** (bad phone returns `400`, unauthenticated profile update returns `401`).
- [ ] **Step 4: Commit**
  ```bash
  git add supabase/functions/student-dashboard/index.ts
  git commit -m "feat(api): compute XP, ranks, avatar profile, and 30-day honor board server-side"
  ```

---

### Task 4: Blueprint Mobile Visual System & Motion (`assets/exam/exam.css`)

**Files:**
- Modify: `assets/exam/exam.css`

**Interfaces:**
- Produces CSS classes matching the approved prototype `scratch/redesign-gamify-prototype.html`:
  - Blueprint palette tokens (`#0e2a47`, `#081b2f`, `#f4f7fb`, `#1d4ed8`, `#0f9d58`, `#b45309`, `#dc2626`) and subtle graph-paper background.
  - `.bottom-nav`, `.bnav-btn`, `.bnav-badge` (mobile sticky thumb navigation, switches cleanly to compact top/inline bar on wide desktop).
  - `.sheet-backdrop`, `.sheet-box`, `.sheet-handle` (native-feeling bottom-sheet drawer).
  - `.avatar-frame`, `.rank-bronze`, `.rank-silver`, `.rank-gold`, `.rank-emerald`, `.rank-diamond`, `.rank-broken`, `.avatar-crown`.
  - GPU-friendly keyframes: `radarPulse`, `shieldBreathe`, `xpShimmer`, `shieldCrack`, `popSpring`, `flameBounce`, `slideInUp`, `sheetSlideUp`, `confettiFall`, `goldFramePulse`, `diamondRim`.
  - `@media (prefers-reduced-motion: reduce)` disable rule.
  - Zero `backdrop-filter` and zero external `@import` fonts.

- [ ] **Step 1: Add Blueprint tokens, mobile bottom-nav, bottom sheet, rank frames, and keyframes to `assets/exam/exam.css`** preserving all existing exam runner/canvas/camera/teacher review styles without regressions.
- [ ] **Step 2: Run quick check for forbidden CSS** (`backdrop-filter`, external font `@import`).
  Expected: `0` matches.
- [ ] **Step 3: Commit**
  ```bash
  git add assets/exam/exam.css
  git commit -m "feat(ui): add blueprint mobile visual system, rank frames, and safe motion"
  ```

---

### Task 5: Student Main Window Upgrade (`student.html` & `assets/exam/student-dash.js`)

**Files:**
- Modify: `student.html`
- Modify: `assets/exam/student-dash.js`

**Interfaces:**
- Consumes: `RANKS`, `DREAMS`, `AVATAR_ICONS`, `AVATAR_BGS`, `getGenderedLabel`, `getRankInfo` from `../core/exam-core.js`, and `gamification` / `honor_board` from `student-dashboard`.
- Produces 4 bottom-nav tabs inside `#dash-home`:
  - `الرئيسية`: Blueprint Hero Card (Rank-framed Avatar + Name + Dream Goal pill + XP bar + Streak & Clean Shield pills) + Retake grants + Next Mission Card with live 1-second close countdown and Clean Shield stake box.
  - `سجلي`: Past exam cards with score, `🛡️ حل نظيف` / `🛡️ تم الإعفاء` / `🚨 خروج ×N` stamp, teacher star badge (`🌟 خطوات نموذجية`), audio note chip, and detail drawer.
  - `الشرف`: Rolling 30-day Top 5 Grade Honor Board (`سلمى إ.`, dream, rank frame, XP, streak) with rewritten copy (`أنت ضمن أوائل الصف لأنك حافظت على تركيزك الكامل (٠ خروج) — استمر في الصدارة.` / feminine equivalent, and exclusion notice).
  - `شاراتي`: 2×2 badges grid with tap-to-explain card.
- Includes **3-Layer Personal Avatar Studio Bottom Sheet** (`ذكر/أنثى` + 9 dreams + initials/11 icons + 8 bg colors + `إخفاء اسمي من لوحة الشرف` privacy toggle) calling `action: 'update_profile'`.

- [ ] **Step 1: Update `student.html`** with sticky `#stu-bottom-nav` and tab pane containers while keeping `#dash-login` and `#dash-detail` IDs compatible.
- [ ] **Step 2: Update `assets/exam/student-dash.js`** (ES2019-safe) to render the Hero, live countdown, 3-Layer Avatar Studio bottom sheet, Honor Board, Badges, and graceful fallback when `gamification` is absent.
- [ ] **Step 3: Syntax & ES2019 check**
  Run: `node --check assets/exam/student-dash.js`
  Expected: Exit 0, zero ES2020+ syntax (`?.`, `??`, `catch {}`).
- [ ] **Step 4: Commit**
  ```bash
  git add student.html assets/exam/student-dash.js
  git commit -m "feat(student): mobile bottom-nav dashboard, avatar studio, and honor board"
  ```

---

### Task 6: Instant On-Submit Celebration & Blur-Only Grace (`exam.html` & `assets/exam/student.js`)

**Files:**
- Modify: `exam.html`
- Modify: `assets/exam/student.js`

**Interfaces:**
- Consumes: updated `shouldCountLeaveEvent` from `../core/exam-core.js`.
- Produces:
  - In `setupAntiCheatListeners()` `onReturn`: passes `wasDocumentHidden` and `blurGraceMs: 2500` so brief OS popup blurs (where `!document.hidden`) do not log false strikes.
  - On `#screen-done`: when submitted with `state.cheatExitCount === 0`, shows `🛡️ حافظت على درع التركيز! +30 XP محجوزة بانتظار اعتماد أ/ أحمد` with a pure-CSS 24-piece confetti burst (respects `prefers-reduced-motion`). When `state.cheatExitCount > 0`, displays a neutral submission message with the exit count and a reminder to protect the shield next exam.

- [ ] **Step 1: Update `onReturn` in `assets/exam/student.js`** to pass `{ minAwayMs: 800, usedPicker, pickerGraceMs: 60000, wasDocumentHidden, blurGraceMs: 2500 }` to `shouldCountLeaveEvent`.
- [ ] **Step 2: Upgrade `#screen-done` rendering in `exam.html` and `assets/exam/student.js`** for instant Clean Shield celebration + confetti layer.
- [ ] **Step 3: Verify syntax & ES2019 safety**
  Run: `node --test tests/exam-core.test.mjs; node --check assets/exam/student.js`
  Expected: PASS, exit 0.
- [ ] **Step 4: Commit**
  ```bash
  git add exam.html assets/exam/student.js
  git commit -m "feat(exam): add blur-only popup grace and instant clean-shield celebration"
  ```

---

### Task 7: Teacher Command Center & Fair Overrides (`teacher.html`, `assets/teacher/main.js`, `assets/teacher/review.js`)

**Files:**
- Modify: `teacher.html`
- Modify: `assets/teacher/main.js`
- Modify: `assets/teacher/review.js`
- Modify: `assets/core/exam-core.js` (`buildWhatsAppExamReport` Clean Shield stamp line)

**Interfaces:**
- Produces:
  - New default tab `#tab-command` (`🏠 القيادة`) with mobile sticky bottom nav (`القيادة / تصحيح / امتحانات / طلاب / المزيد`), live radar pulse + recent-event ticker, 2×2 clickable KPI tiles (`يحلّون الآن`, `بانتظار التصحيح`, `مخالفات خروج`, `نسبة الحل النظيف`), priority action queue, active exam clean-solve progress bars, Honor Board toggle (`exams.honor_board_enabled`), and AI key quota bar.
  - Per-attempt teacher override controls in `#tab-review` (`review.js`):
    - `🌟 نجمة خطوات (+25 XP)` → updates `exam_attempts.teacher_star`
    - `🛡️ إعفاء من المخالفة` → updates `exam_attempts.excused_cheat` (for accidental calls/low battery)
    - `⚠️ إلغاء نقاط الشرف` → updates `exam_attempts.honor_revoked` (for suspected second-device cheating)
  - `buildWhatsAppExamReport` includes `🛡️ ختم الأمانة: حل نظيف بالكامل بدون أي خروج.` when `(cheatExitCount === 0 || excusedCheat) && !honorRevoked`.

- [ ] **Step 1: Add unit test in `tests/exam-core.test.mjs`** verifying `buildWhatsAppExamReport` includes the Clean Shield stamp only for clean/excused non-revoked attempts.
- [ ] **Step 2: Update `buildWhatsAppExamReport` in `assets/core/exam-core.js`**.
- [ ] **Step 3: Add `#tab-command` and mobile bottom nav to `teacher.html`** keeping all existing tab IDs (`#tab-students`, `#tab-exams`, `#tab-review`, `#tab-timings`, `#tab-keys`) intact.
- [ ] **Step 4: Wire Command Center rendering in `assets/teacher/main.js`** and override toggles (`teacher_star`, `excused_cheat`, `honor_revoked`) in `assets/teacher/review.js`.
- [ ] **Step 5: Run unit tests and syntax checks**
  Run: `node --test tests/exam-core.test.mjs; node --check assets/teacher/main.js; node --check assets/teacher/review.js`
  Expected: PASS, exit 0.
- [ ] **Step 6: Commit**
  ```bash
  git add teacher.html assets/teacher/main.js assets/teacher/review.js assets/core/exam-core.js tests/exam-core.test.mjs
  git commit -m "feat(teacher): add mobile command center, override controls, and clean-shield WA stamp"
  ```

---

### Task 8: Full Verification, Mobile E2E & Session Log

**Files:**
- Modify: `SESSION_LOG.md`
- Optionally update: `tests/mobile-e2e/` mocks if `student-dashboard` response shape assertions need new fields.

- [ ] **Step 1: Run full unit test suite & JS syntax checks**
  Run: `npm test` and `Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }`
  Expected: All unit tests PASS, zero syntax errors.
- [ ] **Step 2: Run ES2019 legacy compatibility check** across `assets/core/exam-core.js`, `assets/exam/student.js`, `assets/exam/student-dash.js`, `assets/core/portal-login.js`.
  Expected: `0` legacy syntax issues.
- [ ] **Step 3: Run mobile Playwright E2E suite**
  Run: `npm run test:mobile`
  Expected: `0` failures across all 5 device profiles (`320×568`, `360×800`, `393×873`, `iPhone SE WebKit`, `iPhone 14 WebKit`).
- [ ] **Step 4: Update `SESSION_LOG.md`** with exact verified test counts, migration status, Edge Function deployment status, and commit hashes.
- [ ] **Step 5: Commit & push live (only when owner approves)**
  ```bash
  git add SESSION_LOG.md
  git commit -m "docs: log mobile redesign and gamification rollout verification"
  ```
