# AI Agent Entry Point — بنيان الرياضيات (أ/ أحمد نورالدين)

Read [`CONTEXT.md`](CONTEXT.md) and [`SESSION_LOG.md`](SESSION_LOG.md) first before touching any file in this repository.

## Routing Table (Load Only What Your Task Needs)

| Task | Go To |
|------|-------|
| Architecture, live URLs, folder map, DB & test commands | [`CONTEXT.md`](CONTEXT.md) |
| Last verified live state & session history | [`SESSION_LOG.md`](SESSION_LOG.md) |
| Engineering, RTL/BiDi, ES2019, secrets & verification rules | [`_shared/exam-authoring-rules.md`](_shared/exam-authoring-rules.md) |
| Visual, typographic, BiDi, UX & pre-publish exam QA rules | [`.agents/rules/exam-visual-standard.md`](.agents/rules/exam-visual-standard.md) |
| Design specs & implementation plans catalog | [`docs/_index.md`](docs/_index.md) |
| Convert a math exam PDF → 5 mental-math versions + upload | [`workflows/01-pdf-to-exam/CONTEXT.md`](workflows/01-pdf-to-exam/CONTEXT.md) |
| Blind pre-publish browser verification as a student | [`workflows/02-blind-verify/CONTEXT.md`](workflows/02-blind-verify/CONTEXT.md) |
| Deploy SQL migrations or Supabase Edge Functions | [`workflows/03-deploy-supabase/CONTEXT.md`](workflows/03-deploy-supabase/CONTEXT.md) |

## Non-Negotiable Guardrails (Summary — Full Details in `_shared/exam-authoring-rules.md`)

1. **Zero assumptions:** Read files before editing; never guess paths, table names, or existing behavior.
2. **Arabic RTL, BiDi & ES2019 safety:** Keep all UI RTL (`dir="rtl"`), never break words or math expressions mid-expression, and keep student-facing JS strictly ES2019-safe with zero `eval()` or `backdrop-filter`.
3. **Zero leaked secrets:** Never commit `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN`, or `GEMINI_API_KEY`.
4. **Stable live URLs & diagrams:** Keep root HTML pages (`index.html`, `exam.html`, `student.html`, `teacher.html`, `calc.html`, `lessons.html`), short links (`e/`, `my/`, `t/`), and `assets/exam-diagrams/**` in place.
5. **Prototype-first UI:** Build an interactive HTML prototype in `scratch/` and get teacher approval before production UI edits.
6. **Verify & log:** Run `node --test tests/exam-core.test.mjs tests/calc-engine.test.mjs` and `node --check` on edited JS before committing, verify live deploys, and update `SESSION_LOG.md` every 5–6 messages or after every milestone.
