# AI Agent Entry Point

Read `CONTEXT.md` and `SESSION_LOG.md` first before touching any file in this repository.

## Mandatory Rules

1. **Zero-assumption verification:** Read files before editing; never guess file paths, table names, or existing behavior.
2. **Arabic RTL & BiDi safety:** All UI is Arabic RTL (`dir="rtl"`). Always isolate math symbols, intervals, radicals, phone numbers, and Latin tokens inside `dir="ltr"` / `unicode-bidi: isolate` spans so brackets and minus signs never flip.
3. **Never leak or commit secrets:** Never store `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN`, or `GEMINI_API_KEY` in client JS or git-tracked files. Only `SUPABASE_URL` and the public `anon` key belong in `assets/core/config.js`.
4. **Never break live URLs:** Keep `index.html`, `exam.html`, `teacher.html` (and any future `student.html`) at the repository root so GitHub Pages links stay stable.
5. **Test before commit:** Always run `node --test tests/exam-core.test.mjs` and `node --check` on every edited JS file before committing.
6. **Verify live deploys:** When asked to push live, wait for GitHub Pages to finish building and verify Edge Functions if `supabase/functions/` changed.
7. **Session log discipline:** Update `SESSION_LOG.md` **every 5–6 messages** and after every deploy or completed milestone with verified facts only (never guessed or unrun claims) so new sessions start with zero context loss or hallucinations.

## Workflows (ICM Stages)

- Converting a math exam PDF to 5 clean mental-math versions → `workflows/01-pdf-to-exam/INSTRUCTIONS.md`
- Blind browser verification as a student → `workflows/02-blind-verify/INSTRUCTIONS.md`
- Deploying SQL migrations or Supabase Edge Functions → `workflows/03-deploy-supabase/INSTRUCTIONS.md`
