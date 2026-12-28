# Student Onboarding & Profile Personalization Implementation Plan

**Goal:** Ship Option A 3-step student onboarding (`gender + live preview + 9 dreams` → 2 concise gendered tour cards) with DB + local persistence, `1s–3s` calculator gating, locked lessons wall, and zero scroll jump.

**Spec:** `docs/superpowers/specs/2026-12-27-student-onboarding-design.md`

**Tech Stack:** Static HTML/CSS/ES2019 Modules, Supabase Postgres migration (`012_student_onboarding.sql`), Supabase Edge Function (`student-dashboard`), Node test runner, Playwright 5-device E2E suite.

## Global Constraints
- Local changes only — do NOT push to GitHub or deploy to Supabase without explicit owner approval.
- Strictly ES2019-safe student JS (`exam-core.js`, `student-dash.js`); zero `backdrop-filter`; zero external CDNs; `>= 44px` tap targets.
- Unified `?v=20261227a` cache-buster across all HTML pages, JS imports, `sw.js`, and `tests/exam-core.test.mjs`.
- Keep all root URLs, short links (`e/`, `my/`, `t/`), and `assets/exam-diagrams/**` intact.

## Files Touched
- `supabase/migrations/012_student_onboarding.sql` (new, local only)
- `supabase/functions/student-dashboard/index.ts` (modify, local only)
- `assets/core/exam-core.js` (modify — `isSeniorGrade`, `shouldShowStudentOnboarding`, `getOnboardingTourSteps`)
- `assets/exam/exam.css` (modify — onboarding & tools wall styles, touch targets)
- `student.html` (modify — `#dash-tools-wrap`, `#stu-onboarding-backdrop`, `#stu-toast`)
- `assets/exam/student-dash.js` (modify — onboarding wizard, in-place updates for zero scroll jump, `renderQuickTools`, replay button, avatar sheet scroll fix)
- `tests/exam-core.test.mjs` (modify — unit tests + `?v=20261227a`)
- `tests/mobile-e2e/helpers/mock-exam.mjs` (modify — stateful profile mock & configurable `studentGrade` / `onboardingCompletedAt`)
- `tests/mobile-e2e/student-onboarding.spec.mjs` (new — 5-device E2E coverage)
- Cache-buster bump (`20261226n` → `20261227a`) across root HTML, `lessons/lesson*.html`, `sw.js`, and JS imports.

## Tasks
1. **Docs & SQL:** Write spec, plan, `docs/_index.md` links, and `012_student_onboarding.sql`.
2. **TDD Red:** Add unit tests (`isSeniorGrade`, `shouldShowStudentOnboarding`, `getOnboardingTourSteps`) and Playwright E2E spec (`student-onboarding.spec.mjs`); update `mock-exam.mjs`. Run unit tests and confirm failure.
3. **Minimal Implementation:** Implement `exam-core.js` helpers, `student-dashboard/index.ts` update, `exam.css` styles, `student.html` containers, and `student-dash.js` wizard + quick tools + scroll-jump fix.
4. **Cache-Buster Bump:** Update `20261226n` → `20261227a` consistently across HTML/JS/`sw.js`/`tests/exam-core.test.mjs`.
5. **Verify & Review:** Run unit tests, `node --check`, ES2019/CSS/`?v=` scans, `npm run test:mobile`, fresh-context diff audit, and update `SESSION_LOG.md`.
