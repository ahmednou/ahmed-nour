# Session Progress & Memory Log

> **MANDATORY AGENT RULE:** Read this file at the start of every session. Update it **every 5–6 messages** and after every deploy or completed milestone. Record **only verified state** observed from files, command outputs, or live API checks — never guess or assume.

---

## Last Verified Live State (2026-12-16)

- **GitHub Repository:** `https://github.com/ahmednou/ahmed-nour` (branch `main`, GitHub Pages `built`)
- **Live Pages:**
  - `https://ahmednou.github.io/ahmed-nour/index.html` (Lessons home)
  - `https://ahmednou.github.io/ahmed-nour/exam.html` (and `/e/?c=<code>`) (Student exam runner)
  - `https://ahmednou.github.io/ahmed-nour/student.html` (and `/my/`) (Student personal dashboard)
  - `https://ahmednou.github.io/ahmed-nour/teacher.html` (and `/t/`) (Teacher dashboard; login `anour7234@gmail.com`)
- **Supabase Project:** `Exams` (`vwllrylmwvazedvyakfz`, URL `https://vwllrylmwvazedvyakfz.supabase.co`)
  - **Migrations applied:** `001_exam_system.sql`, `002_security_hardening.sql`, `003_exam_qa_fixes.sql` (explicit `anon` revoke, `session_resume` event type, atomic `sync_attempt_cheat_count` RPC)
  - **Edge Functions (`ACTIVE`):**
    - `student-auth-start` (updated 2026-12-16: `session_resume` + 2h signed `photo_preview_url`)
    - `student-sync` (updated 2026-12-16: `exam_version_id` question/photo-path check + atomic `sync_attempt_cheat_count`)
    - `student-submit-grade` (updated 2026-12-16: atomic `in_progress -> grading` claim + deterministic `gradeMcqChoice` + `EdgeRuntime.waitUntil` + `GEMINI_MODEL=gemini-2.5-pro`)
    - `teacher-cleanup-photos` (v2)
- **Live Published Exams:**
  1. **Title:** `امتحان شامل رياضيات — الصف الأول الثانوي (الترم الأول)`
     - **Exam ID:** `d6449d1a-97e0-4696-aaac-57898a7a739b`
     - **URL:** `https://ahmednou.github.io/ahmed-nour/exam.html?exam=d6449d1a-97e0-4696-aaac-57898a7a739b` (`e/?c=1s`)
     - **Scope:** 5 versions × 21 questions (15 MCQ + 6 written/steps), all 5 `exam_versions` marked `verified_by_agent_at`
  2. **Title:** `امتحان شامل رياضيات — الصف الثالث الثانوي (الهندسة الفراغية)`
     - **Exam ID:** `9910aeb9-3151-4a8f-bc92-0b46b5760836`
     - **URL:** `https://ahmednou.github.io/ahmed-nour/exam.html?exam=9910aeb9-3151-4a8f-bc92-0b46b5760836` (`e/?c=3s`)
     - **Scope:** 5 versions × 30 questions (22 MCQ + 8 written/steps, 30 points total, 90 min, window `2026-12-18` to `2027-01-17`), diagrams at `assets/exam-diagrams/g3-solid-geom/{q07,q14,q16}.png` (HTTP 200), all 5 `exam_versions` marked `verified_by_agent_at`. Note: Versions 2–5 shuffle order/choices with identical numbers to V1.
- **Local Test Suite:** `node --test tests/exam-core.test.mjs` → **21/21 passing**
- **Live QA Deployment & DB Status (2026-12-16):**
  - Frontend + cleaned diagrams (`q08`–`q19`) live on GitHub Pages (`main`); SQL `003_exam_qa_fixes.sql` and 3 Edge Functions deployed and smoke-tested (`400`/`401`/`401`, `anon` REST `401`).
  - QA dummy accounts (`01000000002`–`01000000025` + test rows) deleted; 2 real submitted (`awaiting_teacher`) student attempts preserved (`active_now = 0`).
  - **Still pending owner approval:** DB question-text edits (Q14 unit, Q3 Western digit `4`, Q17 placeholders, Q16 paper-photo note, Q20 parenthesis) and whether to keep or wipe the 2 real submitted attempts.

---

## Completed Milestones

1. **Core Exam & Teacher Platform (2026-12-15):**
   - Built `exam.html`, `teacher.html`, `supabase/migrations/001_exam_system.sql`, 4 Edge Functions, and `tests/exam-core.test.mjs`.
   - Deployed to GitHub Pages and `Exams` Supabase project (`vwllrylmwvazedvyakfz`).
2. **Student Self-Registration & PIN (2026-12-15):**
   - Switched student login to first-time self-registration (name, student phone, parent phone, double-confirmed 4–6 digit PIN) + returning login (`localStorage` remembers phone), auto-saving to `students`.
3. **1st Secondary Term 1 Exam Uploaded & Blind-Verified (2026-12-16):**
   - Converted `امتحان شامل ١ث الترم الاول.pdf` into 5 clean mental-math versions with 8 cropped diagrams (`assets/exam-diagrams/g1-term1/q08.png`–`q19.png`).
   - Fixed 2 source-PDF typos (Q9 `(٢س − ١)` + choices with `٥`; Q12 `أ ب = ١٠ سم` + cleaned label on `q12.png`).
   - Verified 21/21 questions via blind Playwright/Edge run (`390x844`) and fixed initial mobile BiDi/canvas overflow issues.
4. **Chunk 1 — ICM Folder Structure & Modular Refactor (2026-12-16):**
   - Added `AGENTS.md`, `CONTEXT.md`, and `workflows/{01-pdf-to-exam,02-blind-verify,03-deploy-supabase}/INSTRUCTIONS.md`.
   - Reorganized JS/CSS into `assets/core/` (with `grades.js` covering all 9 grades `٤ب`–`٣ث`), `assets/exam/`, and `assets/teacher/`.
5. **Security, Anti-Cheat & UX Hardening Pass (2026-12-16):**
   - Closed dual-device session sharing (`session_token` rotation in `student-auth-start` → `SESSION_REPLACED` kickout in `student-sync`/`student.js`).
   - Added 5-try PIN brute-force lockout (`002_security_hardening.sql`), 3-word Arabic name check (`validateFullNameAr`), and `student_phone !== guardian_phone` rule.
   - Restored `warningShown` on page refresh, added `window.blur` + `visibilitychange` (`1.5s` threshold + `rapid_exits` peek counter), capped file-picker fallback grace at 30s.
   - Moved Gemini grading to `EdgeRuntime.waitUntil` background task so submit returns immediately.
   - Rendered MCQ slash fractions as stacked vertical `.math-frac` elements, isolated `√` radicals on canvas, kept commas/sets attached, fixed synchronous UI switch before canvas render, added server-saved photo indicator on refresh, fixed file-fallback retake, and cleaned up 5 dummy test rows.

---

## Active Backlog & Next Chunks

- **Immediate Next Session — Iterate on `exam.html` (Test Webpage) & Remaining Audit Polish:**
  - Clean scanner borders/watermarks on `q10.png`, `q11.png`, `q17.png`, `q19.png` (and optionally label `أ ب = ١٠ سم` on `q12.png` / `جـ هـ = ٦ سم` on `q09.png`).
  - Fix Q9 prompt wording (remove `سم` after `س = ...` since `س` is dimensionless inside `(٢س − ١) سم`) and unify interval digits if desired.
  - Improve desktop (`1366×768`) layout of `exam.html` (currently capped at `520px` mobile column) and compact mobile header height.
- **Chunk 2:** Add grade selector (`٤ب`–`٣ث`) to student registration + build Student Dashboard (`student.html`) showing available exams, past exam history, confirmed scores, and AI feedback.
- **Chunk 3:** Upgrade Teacher Dashboard (`teacher.html`) with grade filters (`٤ب`–`٣ث`), attempt stats (submitted/missing/flagged), attempt reset button, and mobile-friendly cards across all tabs.
- **Chunk 4:** Visual design upgrade across `exam.html`, `student.html`, and `teacher.html`.

---

## Session Update History

| Date | Summary of Changes | Verified With |
|------|--------------------|---------------|
| 2026-12-16 | Initialized `SESSION_LOG.md` at handoff after deploying Chunk 1 ICM refactor + full security/anti-cheat/UX hardening pass live. | `node --test` (16/16), `node --check` (11 files), Pages `built`, live smoke tests (400/400/401). |
| 2026-12-16 | Local hill-climbing QA fix pass (F1–F5, F7–F9 + Audit #2 bypass/BiDi/UI fixes) across commits `a1f60e3`..`a5048fd`. Zero pushes, deploys, or production DB writes. | `node --test` (18/18), `node --check` (all JS), Playwright local scorecard (`0/14` → `14/14`), Independent QA Reviewer `VERDICT: PASS`. |
| 2026-12-16 | Added Arabic Chrome instructions + in-app browser detection (`isInAppBrowser`, `buildChromeIntentUrl`), warning banner, and continue confirmation prompt (`029e893`, local only). | `node --test` (19/19), `node --check` (all JS), Playwright scorecard (`15/15`, including `C11_INAPP_WARNING`). |
| 2026-12-16 | Fixed picker-blur & dirty-draft caveats (`2d9c940`), cleaned 7 exam diagram PNGs (`3810f0e`), and pushed frontend + diagrams to GitHub Pages. | `node --test` (20/20), `node --check` (all JS), Playwright scorecard (`15/15`), visual check of all 7 PNGs. |
| 2026-12-16 | Applied `003_exam_qa_fixes.sql`, deployed `student-auth-start`, `student-sync`, and `student-submit-grade`, deleted QA dummy accounts (`0` test rows left, `2` real submitted attempts preserved). | Live Edge smoke tests (`400`/`401`/`401`, `anon` REST `401`), RPC `sync_attempt_cheat_count` verified, DB row counts verified. |
| 2026-12-16 | Fixed AI grading (`GEMINI_MODEL=gemini-2.5-flash`, deterministic `gradeMcqChoice`, error logging) and redeployed `student-submit-grade`. | `node --test` (21/21), `node --check` (all JS), `secrets set`, `functions deploy` succeeded. |
| 2026-12-16 | Redesigned `#tab-review` on branch `feat/teacher-tinder-grading` into a per-student Tinder-style single-question grading view with half-point score pills, `flagged_or_written` default deck filter, photo lightbox, and `#attempt=` routing. | `node --test` (25/25), `node --check` (all JS in `core`, `exam`, `teacher`). |
| 2026-12-18 | Published 3rd Secondary Solid Geometry exam (`9910aeb9-3151-4a8f-bc92-0b46b5760836`: 5 versions × 30 questions, 30 pts). Fixed Arabic math choice BiDi reversal (added `isArabicMathChoice`/`splitInlineFractions` + inline SVG favicon on `main` commit `d1f123e`, leaving `feat/teacher-tinder-grading` intact), cropped `g3-solid-geom/{q07,q14,q16}.png`, stripped LRO hacks from 130 DB question rows, verified live on Edge `390×844`, marked all 5 versions verified, and deleted test student `01099998888`. | `node --test` (22/22 on `main`), `node --check` (all JS), HTTP 200 on all 3 PNGs, live Playwright check (`30/30` qs, `0` console/page/HTTP errors, `0` overflows), visual inspection of fixed screenshots. |
| 2026-12-18 | Fixed canvas vector arrows (`[v:...]` drawn natively with `textAlign='left'` manual RTL advance), prevented tuple/equation splitting inside `(...)` (`parenDepth` + `·` in `tokenizeKeepMathChunks`), enabled explicit `\n` line breaks (`main` commit `aa059e2`), bulk-upserted all 150 exam rows (5 versions × 30) with arrows, separate lines per `( ١ )`/`( ٢ )`, and separate lines per plane/line equation. | `node --test` (22/22 on `main`), `node --check`, local preview (`390px` & `900px`), live Playwright check (`0` console/page/HTTP/overflow errors), visual inspection of live `s_20`, `s_24`, `s_27`, `s_28`; test student `01099998888` deleted (`1` real student attempt untouched). |
| 2026-12-19 | Merged `feat/teacher-tinder-grading` into `main` (`8761fe3`), pushed to GitHub Pages (`built`), applied `004_student_dashboard_retake.sql`, and deployed `student-auth-start` & `student-dashboard` to `Exams` (`vwllrylmwvazedvyakfz`). | `node --test` (29/29), `node --check` (10 JS files), Pages `built`, DB `students.grade_level` verified, live smoke (`student.html` 200, `teacher.html` 200, `auth-start-preview-nojwt` 401, `student-dashboard-badphone` 400, `anon-rest-retake` 401). |
| 2026-12-19 | Built shared `/math-packet` HTML renderer (`assets/core/math-html.js`: true RTL SVG roots, stacked fractions, vectors, `[law]`/`الخطوة`/`[note]` cards) wired into `review.js`, `student-dash.js`, `exams.js`, and `student.js`; upgraded all 255 live DB question rows (`150` G3 + `105` G1) to `/math-packet` step format; locked rules into `AGENTS.md`, `INSTRUCTIONS.md`, and `LESSONS_LEARNED.md`. | `node --test` (32/32), `node --check` (all 11 JS files), DB update (`150` G3 + `105` G1 rows), pushed to `main` & Pages verified `built`. |
| 2026-12-19 | Switched `GEMINI_MODEL=gemini-4-hydrogen`; applied `005_teacher_api_keys.sql`; deployed `teacher-api-keys` and `student-submit-grade` (with Pacific-day usage counter & automatic rollover on `20/20` or `429`); added **🔑 مفاتيح الذكاء الاصطناعي** tab (`keys.js`) and unified question type/outcome filters + expandable answer/model cards across `review.js`, `student-dash.js`, and `exam.html`/`student.js`. | `node --test` (37/37), `node --check` (all 12 JS files), SQL `005` + both Edge Functions deployed, pushed to `main`. |
| 2026-12-19 | Fixed student camera capture downgrade (`assets/exam/camera.js` + `assets/core/exam-core.js`: `2560×1920` `getUserMedia` + `ImageCapture.takePhoto()`, `maxEdge=2200`, JPEG `0.9`, `↻ تدوير ٩٠°`, committed in `c0b19be2`); created lightbox rotate/zoom/pan prototype (`scratch/lightbox-rotate-zoom-prototype.html`); generated final math lightbulb logo assets (`assets/logo.png` transparent 512px, `assets/logo-square.png` 1024px, `assets/favicon.png` 64px), wired favicon + topbar logo across `index.html`, `exam.html`, `student.html`, `teacher.html`, and `lessons/`, and pushed to `main` (GitHub Pages). | `node --test` (37/37), `node --check` (all 13 JS files), visual inspection of all 3 generated logo PNGs, GitHub Pages build & live HTTP checks. |
| 2026-12-20 | Fixed API key form autofill & UX in `teacher.html` (`#tab-keys`) + `assets/teacher/keys.js` + `assets/core/exam-core.js`: added explicit Arabic `<label>` headings above all 3 inputs, replaced `type="password"` with CSS-masked `type="text"` (`-webkit-text-security: disc` + `👁️` toggle + `autocomplete="off"` + `data-lpignore="true"`) to block browser login-password autofill, and added `validateApiKeyFormInput` for specific Arabic error messages; pushed to `main`. | `node --test` (38/38), `node --check` (all 14 JS files), GitHub Pages deploy & live HTTP check. |
| 2026-12-20 | Published 3rd Prep Term 1 2027 Exam (`c881769b-0100-4f68-b23d-deb72299401b`, `short_code: 3m`, title `امتحان — الصف الثالث الإعدادي (الترم الأول ٢٠٢٧)`): 5 versions × 16 questions (9 MCQ × 1 pt + 7 written_steps × 3 pts = 30 pts, 90 min, window `2026-12-20T20:00+02:00` to `2026-12-22T14:00+02:00`), fixed G1-Q2 missing choice (`8 سم`), added `cos 41° ≈ 0.7547` to G2-Q3, uploaded 6 diagram PNGs to `assets/exam-diagrams/g3m-term1-2027/` (HTTP 200), wrote `/math-packet` `reference_steps` with Unicode LRI/PDI isolation for Latin math, ran fresh no-memory blind student subagent across 6 tries (Android `390×844` full solve & submit, iPhone `375×812` anti-cheat + session replacement, Tablet `768×1024`, Laptop `1366×768`, Desktop `1920×1080`, and brute-force PIN lockout + 5-context concurrent stress test), marked all 5 versions `verified_by_agent_at`, and deleted all 7 test students (`0` attempts remaining). | `node --test` (40/40), 6/6 diagram PNGs HTTP 200, blind 6-device Playwright + stress run (0 console/page/5xx errors, 0 overflow), DB cleanup verified. |
| 2026-12-20 | Shipped memorable short URLs (`my/`, `t/`, `e/?c=<code>`), `exams.short_code` (`006_exam_short_codes.sql`), open `available_exams` list in `student.html`/`student-dash.js`, teacher short-code editor in `exams.js`, and renamed GitHub repo `ahmednou/teacher-website` -> `ahmednou/ahmed-nour`; updated 55+ `questions.diagram_url` rows in DB (`85` new URLs, `0` old) and deployed `student-auth-start` & `student-dashboard`. | `node --test` (40/40), `node --check`, Pages `built` (`b2ac287`), live HTTP 200 on `/my/`, `/t/`, `/e/?c=3s`, `/e/?c=3m`, `q07.png`, Edge smoke (`401` on `exam_code: "3m"`). |
| 2026-12-21 | Built & deployed unified login portal (`index.html` + `assets/core/portal-login.js`, old lessons preserved at `lessons.html`), duplicate-name prevention (`007_unique_student_name.sql` / `idx_students_unique_norm_name` after removing 2 duplicate unsubmitted rows `01068449604` & `01092385786`), signup-without-starting-exam (`student-dashboard` `action: 'register'`), expired-attempt fix (`classifyAttemptLifecycle`), teacher live monitor + read-only live grading lock + `🗑️ حذف المحاولة` (`deleteAttemptOnly` in `review.js`), student/exam grade+status filters (`students.js`, `exams.js`), rock-solid no-break CSS (`exam.css`), **Phase 1 & 2 performance/reliability upgrades** (batch `attempt_answers` upsert & conditional cheat RPC in `student-sync`, diagram cache + prefetch in `canvas.js`, zero-redraw MCQ click + dirty-only queued sync + `force` submit bug fix + Arabic network retries in `student.js`/`portal-login.js`/`student-dash.js`, `1500px`/`0.76` camera compression in `camera.js`, parallel DB queries & batch `createSignedUrls` with zero full-table `students` scan in `student-auth-start`/`student-dashboard`). | `node --test` (46/46), `node --check` (15/15 JS files), `007` index verified, 3 Edge Functions deployed & smoke-tested (`200`/`401`/`400`). |
| 2026-12-21 | Upgraded exam canvas & HTML math renderer (`assets/core/exam-core.js`, `assets/exam/canvas.js`, `assets/core/math-html.js`) to natively draw stacked vertical fractions (`[frac(num; den)]`, `(a)/(b)`, `3/5`) and raised superscripts (`^2`, `^{...}`) in LTR/RTL lines while preserving `//` parallel signs and `[v:...]` vector arrows; documented permanently in `workflows/01-pdf-to-exam/LESSONS_LEARNED.md`; pushed live to `main`. | `node --test` (46/46), `node --check` (3 JS files), `390px` Edge visual screenshot of Q1/Q2/Q4/Q11/Q13/Q14/Q15 + `٣ث` vectors. |
| 2026-12-21 | Fixed HTML math BiDi reversal & LRI/PDI inline fractions in `assets/core/math-html.js` (wrapped `\u2066...\u2069` in `<span class="math-expr" dir="ltr">`, set `dir="ltr"` on Latin `.ar-frac`/`.num`/`.den`, included `\u2066`/`\u2069` in inline-fraction regex so `⁦sin θ = 3/5⁩` stacks properly) and added `✅ مع نموذج الإجابة` / `📝 الأسئلة فقط` toggle in `assets/teacher/exams.js` (`openExamPreview`); pushed live to `main`. | `node --test` (50/50), `node --check` (2 JS files), live GitHub Pages check. |
| 2026-12-21 | Added native `[sqrt(...)]` and `√(...)` radical + vinculum rendering (LTR & Egyptian RTL) to `assets/core/exam-core.js` and `assets/exam/canvas.js`, fixed the only 2 DB `prompt_text` rows with `[sqrt(` outside `⁦...⁩` (`4ce7a4c9...` Q5 and `7df92a11...` Q8), verified visually at `390px`, updated `LESSONS_LEARNED.md` to check all 5 versions, and pushed live to `main`. | `node --test` (47/47), `node --check` (2 JS files), DB scan confirmed `0` other non-`[v:]` tags, `390px` Edge visual screenshot (`sqrt-verify.png`). |
| 2026-12-21 | Paused 20s teacher auto-refresh while grading (`67f00d7`), started grading at first ungraded question (`findFirstUngradedIndex`, `1c44093`), and added teacher text + voice notes (`008_teacher_audio_notes.sql` adding `attempt_answers.teacher_audio_path` + Storage insert/update policies, `MediaRecorder` UI in `review.js`, signed `teacher_audio_url` in `student-dashboard` + audio player/badge in `student-dash.js`). | `node --test` (48/48), `node --check` (`review.js`, `student-dash.js`), `008` column verified, `student-dashboard` deployed & smoke-tested. |
| 2026-12-21 | Executed Android 6 legacy compatibility, low-end RAM/network performance, 320px/360px layout, and QA hardening pass (backup `backup/pre-android6-2026-12-21` / `backup-live-2026-12-21` at `693ca57`, pushed to `main`): removed `?.`/`??`/`catch {}`/numeric separators/`.matchAll()` across student-facing JS; added `safeStorage*`, `generateIdempotencyKey`, and `fetchWithTimeout` in `exam-core.js`; guarded `portal-login.js` against loading `esm.sh` Supabase JS without a teacher token; added `isStale` canvas race guard, `online` auto-sync/cutoff retry, camera double-click lock, `PUT` 25s timeout, 1600px crop-stage downscale, single JPEG encoding, canvas RAM cleanup, and touch fallback in `camera.js`/`student.js`/`canvas.js`; removed render-blocking Google Fonts `@import` and `backdrop-filter`; made `exam.css` self-contained with `100vh`/`overflow-x: hidden`/4-side positioning/320px grid fixes; fixed `student-dash.js` refresh lock & offline session preservation; upgraded `math-html.js` for `<=`/`>=`/`^ن`/`^n`; fixed lesson back links to `../lessons.html`. | `node --test` (54/54), `node --check` (9/9 edited JS files), static compatibility check (`TOTAL_ISSUES=0`), Playwright local Edge QA at `320×568` & `360×640` (`8/8` runs, `0` overflow, `0` errors). |
