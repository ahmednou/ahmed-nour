# Session Progress & Memory Log

> **MANDATORY AGENT RULE:** Read this file at the start of every session. Update it **every 5–6 messages** and after every deploy or completed milestone. Record **only verified state** observed from files, command outputs, or live API checks — never guess or assume.

---

## Last Verified Live State (2026-12-16)

- **GitHub Repository:** `https://github.com/ahmednou/teacher-website` (branch `main`, GitHub Pages `built`)
- **Live Pages:**
  - `https://ahmednou.github.io/teacher-website/index.html` (Lessons home)
  - `https://ahmednou.github.io/teacher-website/exam.html` (Student exam runner)
  - `https://ahmednou.github.io/teacher-website/teacher.html` (Teacher dashboard; login `anour7234@gmail.com`)
- **Supabase Project:** `Exams` (`vwllrylmwvazedvyakfz`, URL `https://vwllrylmwvazedvyakfz.supabase.co`)
  - **Migrations applied:** `001_exam_system.sql`, `002_security_hardening.sql` (includes `authenticated` + `service_role` grants)
  - **Edge Functions (`ACTIVE`):**
    - `student-auth-start` (v5)
    - `student-sync` (v3)
    - `student-submit-grade` (v4 — uses `EdgeRuntime.waitUntil` + `GEMINI_MODEL=gemini-4-hydrogen`)
    - `teacher-cleanup-photos` (v2)
- **Live Published Exam:**
  - **Title:** `امتحان شامل رياضيات — الصف الأول الثانوي (الترم الأول)`
  - **Exam ID:** `d6449d1a-97e0-4696-aaac-57898a7a739b`
  - **URL:** `https://ahmednou.github.io/teacher-website/exam.html?exam=d6449d1a-97e0-4696-aaac-57898a7a739b`
  - **Scope:** 5 versions × 21 questions (15 MCQ + 6 written/steps), all 5 `exam_versions` marked `verified_by_agent_at`
- **Local Test Suite:** `node --test tests/exam-core.test.mjs` → **20/20 passing**
- **Frontend & Diagram QA Pass (Pushed to GitHub Pages `main`):**
  - Local Playwright mocked scorecard (`15/15` checks passing across `390×844`, `768×1024`, `1024×768`, `1366×768`, including WebView in-app browser warning/prompt), Independent QA Reviewer subagent `VERDICT: PASS`.
  - Fixed reviewer caveats (`2d9c940`: `shouldCountLeaveEvent` 15s picker grace + `mergeAnswerWithDraft` dirty offline draft priority) and cleaned 7 diagram PNGs (`3810f0e`: `q08`, `q09`, `q10`, `q11`, `q17`, `q18`, `q19` crop bars, smudges, watermarks).
  - **Pending Supabase deploy/DB actions (blocked until `npx supabase login`):** apply `supabase/migrations/003_exam_qa_fixes.sql`, deploy Edge Functions (`student-auth-start`, `student-sync`, `student-submit-grade`), approve/apply DB question text fixes (Q14 unit, Q3 Western digit `4`, Q17 placeholders, Q16 paper-photo note, Q20 parenthesis), and clear requested student/QA data (`01000000002`–`01000000025`).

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
