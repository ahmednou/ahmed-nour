# 01-pdf-to-exam — Convert PDF Exam to 5 Clean Versions

One job: turn a raw scanned/image math exam PDF into 5 verified mental-math exam versions with cropped diagrams and upload them to Supabase.

## Inputs
- Working (this run): `inbox/<exam>.pdf` (or an explicit PDF path provided by the teacher)
- Reference (every run): `INSTRUCTIONS.md`
- Reference (every run): `LESSONS_LEARNED.md`
- Reference (every run): `../../_shared/exam-authoring-rules.md`
- Reference (every run): `../../.agents/rules/exam-visual-standard.md`

Do NOT load: `../02-blind-verify/`, `../03-deploy-supabase/`, or unrelated `docs/superpowers/` plans.

## Process
1. Read `LESSONS_LEARNED.md` and `INSTRUCTIONS.md` before inspecting the PDF.
2. Visually inspect every PDF page, crop geometry figures at `220–240 DPI` into `../../assets/exam-diagrams/<exam-slug>/qXX.png`, and audit all original math for source typos.
3. Author 5 mental-math versions with `/math-packet` `reference_steps` (`[law]`, `الخطوة ١:`, `[note]`, RTL shortcodes).
4. Push `assets/exam-diagrams/<exam-slug>/*.png` to GitHub Pages, verify HTTP `200`, then insert rows into `exams`, `exam_versions`, and `questions`.

## Outputs
- Cropped PNGs -> `../../assets/exam-diagrams/<exam-slug>/qXX.png`
- Live DB rows -> Supabase `exams`, `exam_versions` (1..5), `questions`

## Check
- Every MCQ has 4 unique choices and `correct_answer` is in `choices`.
- Every diagram URL returns HTTP `200`.
- Handoff directly to `../02-blind-verify/CONTEXT.md` before sharing the link with students.
