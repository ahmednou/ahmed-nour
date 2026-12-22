# AI Agent Entry Point

Read `CONTEXT.md` and `SESSION_LOG.md` first before touching any file in this repository.

## Mandatory Rules

1. **Zero-assumption verification:** Read files before editing; never guess file paths, table names, or existing behavior.
2. **Arabic RTL & BiDi safety (`math-packet` standard):** All UI is Arabic RTL (`dir="rtl"`). Use `assets/core/math-html.js` (`renderMathInlineHtml` / `renderModelAnswerBlocksHtml`) for HTML math rendering (`[v:...]`, `[frac(num; den)]`, `[sqrt(expr)]` true Egyptian RTL SVG roots). Never put `class="math-ltr"` (`display: inline-block`) directly on `<td>` (wrap inner `<span>` only), and never wrap Arabic prose inside `math-ltr` (reserve `math-ltr` strictly for phone numbers, PINs, intervals like `]-∞ , ٣[`, and pure ASCII tokens). **Rock-solid no-break rule:** Never break words mid-word (`word-break: normal; overflow-wrap: normal;`) and never split a math expression, tuple `( ... )`, fraction, root, vector, or equation across two lines. Wrap every inline math expression/tuple/formula in an atomic `.math-expr` (`display: inline-block; white-space: nowrap;`) so if it does not fit on the current line, the entire expression moves cleanly to the next line intact. For standalone wide equations (`.eq-line`), use `white-space: nowrap; overflow-x: auto; max-width: 100%;` so narrow mobile screens scroll horizontally instead of splitting an equation.
3. **Never leak or commit secrets:** Never store `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN`, or `GEMINI_API_KEY` in client JS or git-tracked files. Only `SUPABASE_URL` and the public `anon` key belong in `assets/core/config.js`.
4. **Never break live URLs:** Keep `index.html`, `exam.html`, `student.html`, and `teacher.html` at the repository root so GitHub Pages links stay stable.
5. **Test before commit:** Always run `node --test tests/exam-core.test.mjs` and `node --check` on every edited JS file before committing.
6. **Verify live deploys:** When asked to push live, wait for GitHub Pages to finish building and verify Edge Functions if `supabase/functions/` changed.
7. **Session log discipline:** Update `SESSION_LOG.md` **every 5–6 messages** and after every deploy or completed milestone with verified facts only (never guessed or unrun claims) so new sessions start with zero context loss or hallucinations.
8. **Prototype-first for UI changes:** For any UI or visual layout change, build an interactive HTML prototype in `scratch/` and get the teacher's approval before writing production UI code.
9. **Exam model-answer standard & security:** Every exam's `reference_steps` MUST follow the `/math-packet` self-study cognitive format in `workflows/01-pdf-to-exam/LESSONS_LEARNED.md` (`[law]`, numbered `الخطوة ١:`, `[note]`, RTL shortcodes). Model answers (`correct_answer`, `reference_steps`, `ai_feedback_ar`) must stay withheld by `student-dashboard` until `server_now >= exam.close_at`.

## Workflows (ICM Stages)

- Converting a math exam PDF to 5 clean mental-math versions → `workflows/01-pdf-to-exam/INSTRUCTIONS.md`
- Blind browser verification as a student → `workflows/02-blind-verify/INSTRUCTIONS.md`
- Deploying SQL migrations or Supabase Edge Functions → `workflows/03-deploy-supabase/INSTRUCTIONS.md`
- Visual, typographic, BiDi, UX, and pre-publish QA standard for all exams → `.agents/rules/exam-visual-standard.md`
