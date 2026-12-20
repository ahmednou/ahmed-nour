# Workflow 02 — Blind Pre-Publish Student Verification

Never publish an exam link to real students until a fresh context passes this check.

## Rules

- Dispatch a **fresh subagent** (with zero access to the source PDF, answer keys, or upload script).
- Give it **only** the live URL: `https://ahmednou.github.io/ahmed-nour/exam.html?exam=<exam_id>` (or `https://ahmednou.github.io/ahmed-nour/e/?c=<code>`).

## Verification Checklist (Python Playwright + Edge `msedge` at `390x844`)

1. Register a test student (`01099998888`, PIN `4321` twice).
2. Capture `console` errors and `pageerror` exceptions (must be 0 JS/API failures).
3. Visit every question (`1..N`), take screenshots of the exam card, and read them visually:
   - Check Arabic RTL & BiDi isolation on intervals, radicals (`√`), negative signs, and templates.
   - Check canvas fits cleanly inside card borders on `390px` mobile width.
   - Check every diagram image loads clearly with readable labels.
4. Solve every question from scratch using only the on-screen screenshots. Flag any unsolvable problem, missing choice, or overly tedious arithmetic.
5. After fixes pass: set `exam_versions.verified_by_agent_at = now()` and delete the dummy test student (`01099998888`) from `public.students`.
