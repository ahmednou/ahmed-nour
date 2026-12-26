# 02-blind-verify — Blind Pre-Publish Student Verification

One job: verify a newly uploaded exam cold from a student's perspective on mobile before sharing it with real students.

## Inputs
- Working (this run): Live exam URL (`https://ahmednou.github.io/ahmed-nour/exam.html?exam=<exam_id>` or `/e/?c=<code>`)
- Reference (every run): `INSTRUCTIONS.md`
- Reference (every run): `../../.agents/rules/exam-visual-standard.md`

Do NOT load: source PDFs, `../01-pdf-to-exam/` answer keys, upload scripts, or DB dumps (must stay blind).

## Process
1. Dispatch a fresh subagent with zero memory of the exam authoring run and pass **only** the live URL.
2. Run the Playwright + Edge (`390x844`) checklist in `INSTRUCTIONS.md`: register dummy student `01099998888`, screenshot every question `1..N`, solve from scratch, and check RTL/BiDi, diagrams, and zero console/API errors.
3. Fix any reported math, diagram, or rendering issues and re-verify.
4. Set `exam_versions.verified_by_agent_at = now()` on all 5 versions and delete the dummy test student from `public.students`.

## Outputs
- Verified `exam_versions.verified_by_agent_at` timestamps in Supabase
- Zero remaining test student rows (`01099998888`)

## Check
- Blind subagent reports `0` console/page/API errors, `0` horizontal overflows, `0` broken diagrams, and `100%` solvable questions across all 5 versions.
