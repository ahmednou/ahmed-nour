# Shared Engineering & Exam Authoring Rules

Single source of truth for repo-wide coding, BiDi/RTL, security, and verification standards. For visual/typographic exam QA rules, read [`exam-visual-standard.md`](../.agents/rules/exam-visual-standard.md). For Egyptian `math-packet` authoring style and past exam pitfalls, read [`LESSONS_LEARNED.md`](../workflows/01-pdf-to-exam/LESSONS_LEARNED.md).

## 1. Arabic RTL, BiDi & No-Break Standard
- All UI pages are Arabic RTL (`dir="rtl"`).
- Render HTML math via `assets/core/math-html.js` (`renderMathInlineHtml` / `renderModelAnswerBlocksHtml`) supporting `[v:...]`, `[frac(num; den)]`, and `[sqrt(expr)]`.
- Never place `class="math-ltr"` (`display: inline-block`) directly on `<td>` (wrap an inner `<span>` only).
- Reserve `math-ltr` strictly for phone numbers, PINs, intervals (`]-∞ , ٣[`), and pure ASCII tokens — never Arabic prose.
- **No-break rule:** enforce `word-break: normal; overflow-wrap: normal;`. Wrap inline math expressions, tuples, fractions, roots, and vectors in `.math-expr` (`display: inline-block; white-space: nowrap;`). Use `white-space: nowrap; overflow-x: auto; max-width: 100%;` on `.eq-line`.

## 2. Android 6 / Legacy Browser Compatibility (Student-Facing JS & CSS)
- Student-facing JS (`assets/core/exam-core.js`, `calc-engine.js`, `calc-ui.js`, `math-html.js`, `portal-login.js`, `assets/exam/*.js`) must remain **strictly ES2019-safe**:
  - No optional chaining (`?.`), nullish coalescing (`??`), optional catch binding (`catch {}`), `.matchAll()`, or numeric separators (`1_000`).
  - Zero `eval()` or `new Function()`.
  - Zero external CDN imports or render-blocking font `@import` on student pages.
- CSS (`assets/exam/exam.css`): zero `backdrop-filter`; keep mobile tap targets `>= 44px` (`>= 48px` on exam choices).

## 3. Security & Secrets
- Never store `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN`, or `GEMINI_API_KEY` in client JS or git-tracked files.
- Only `SUPABASE_URL` and the public `anon` key belong in `assets/core/config.js`.
- Model answers (`correct_answer`, `reference_steps`, `ai_feedback_ar`) must stay withheld by `student-dashboard` until `server_now >= exam.close_at`.
- Public `anon` must have **zero** direct table access; all tables use RLS gated by `is_teacher()`.

## 4. Live URL & Asset Stability
- Keep root HTML pages (`index.html`, `exam.html`, `student.html`, `teacher.html`, `calc.html`, `lessons.html`) and short-link folders (`e/`, `my/`, `t/`) at the repository root.
- Never move or rename `assets/exam-diagrams/**` — live Supabase `questions.diagram_url` rows point to these exact GitHub Pages paths.

## 5. Verification & Process Gates
- **Prototype-first for UI changes:** build an interactive HTML prototype in `scratch/` and get teacher approval before editing production UI.
- **Pre-commit checks:**
  ```powershell
  node --test tests/exam-core.test.mjs tests/calc-engine.test.mjs
  Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }
  ```
- **Session log:** update `SESSION_LOG.md` every 5–6 messages and after every deploy or completed milestone with verified facts only.
