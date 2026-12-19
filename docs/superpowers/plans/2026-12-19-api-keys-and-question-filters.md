# Multi-Teacher API Keys & Question Filters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the server-backed Multi-Teacher Gemini API Key Manager with Pacific-Day usage counters and auto-rollover, plus unified question filters and expandable question details across `teacher.html`, `student.html`, and `exam.html`.

**Architecture:** Keep pure domain logic (`filterQuestionsUnified`, `isAnswerSolved`, `maskApiKey`, `getPacificDayKey`) in `assets/core/exam-core.js` and `supabase/functions/_shared/api-keys.ts` so UI layers remain thin and easy to restyle during a future brand rebuild.

**Specs:**
- `docs/superpowers/specs/2026-12-19-teacher-api-keys-design.md`
- `docs/superpowers/specs/2026-12-19-question-filters-and-expand-design.md`

---

### Task 1: Pure Helpers & Tests (`assets/core/exam-core.js`, `tests/exam-core.test.mjs`)
- Export `isAnswerSolved(ans)`, `filterQuestionsUnified(items, { typeFilter, statusFilter })`, `maskApiKey(rawKey)`, and `getPacificDayKey(date)`.
- Write failing tests first, verify RED, implement, verify GREEN.

### Task 2: Database Migration & Edge Functions (`005_teacher_api_keys.sql`, `_shared/api-keys.ts`, `teacher-api-keys/index.ts`, `student-submit-grade/index.ts`)
- Create `005_teacher_api_keys.sql` with `teacher_api_keys` (RLS enabled, `anon`/`authenticated` revoked).
- Create `_shared/api-keys.ts` with `getPacificDayKey`, `maskApiKey`, `pickAvailableGeminiKeys`, `recordGeminiKeyUsage`, `markGeminiKeyExhaustedAndRollover`.
- Create `teacher-api-keys/index.ts` (`list`, `add`, `activate`, `reset`, `delete`) gated by `verifyTeacherJwt`.
- Update `student-submit-grade/index.ts` to grade batches using `pickAvailableGeminiKeys` with automatic rollover on `429` / `RESOURCE_EXHAUSTED` and counter updates.

### Task 3: Teacher API Keys Tab (`teacher.html`, `assets/teacher/main.js`, `assets/teacher/keys.js`, `assets/exam/exam.css`)
- Add **🔑 مفاتيح الذكاء الاصطناعي** tab button and section in `teacher.html`.
- Implement `assets/teacher/keys.js` (add key form, saved keys list with `used_today / daily_limit` bar, active badge, activate/reset/delete actions) and wire into `main.js`.

### Task 4: Question Filters & Expand/Collapse (`review.js`, `student-dash.js`, `exam.html`, `student.js`, `exam.css`)
- Add `نوع السؤال` + `الحالة والنتيجة` filter pills and expandable cards (`توسيع الكل` / `طي الكل` + per-card toggle) in `review.js` and `student-dash.js`.
- Add `#q-stepper-filters` in `exam.html` + `student.js` (`الكل`, `لم يُحل بعد`, `تم حله`, `اختيار من متعدد`, `مقالي`).

### Task 5: Verification, Deploy & Push
- Run `node --test tests/exam-core.test.mjs` and `node --check` on all JS files.
- Apply `005_teacher_api_keys.sql`, deploy `teacher-api-keys` & `student-submit-grade`, push to `main`, verify Pages `built` and live HTTP checks, update `SESSION_LOG.md`.
