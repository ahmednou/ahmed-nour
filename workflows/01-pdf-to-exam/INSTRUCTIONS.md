# Workflow 01 — PDF Exam to 5 Mental-Math Versions

Use this workflow when the teacher drops a scanned/image math exam PDF in `inbox/` (or provides a PDF path).

## Steps

1. **Inspect every page of the PDF:** Read all pages visually (`read_file` on the PDF). Never rely on OCR alone.
2. **Crop geometry diagrams cleanly:**
   - Render pages at `220–240 DPI` using PyMuPDF (`fitz`).
   - Crop each figure into `assets/exam-diagrams/<exam-slug>/qXX.png`.
   - Open every cropped PNG with `read_file` to verify zero clipped vertex letters, labels, or angle marks.
3. **Audit the original math for PDF typos:**
   - Solve every single question from scratch before writing JSON.
   - Check that every diagram label matches the Arabic text and choices (e.g., fix impossible triangles or mismatched signs cleanly and white-out misprinted labels on the PNG if needed).
4. **Build 5 clean mental-math versions:**
   - **Version 1:** Original PDF questions (with any source-PDF typo fixed).
   - **Versions 2–5:** Vary numbers in text/algebra/trig questions using small, clean mental-math integers/fractions (avoid messy decimals or large products) and shuffle question order per version.
   - Use `question_type: 'mcq'` for choices and `'written_steps'` (`require_photo: true`) for written/proof questions.
   - For written questions requiring a final formula/number, attach `answer_template` (`text` + `box` parts). For pure geometry proofs, set `answer_template: null`.
5. **Assert & upload:**
   - Assert every MCQ has 4 unique choices and `correct_answer` is inside `choices`.
   - Push `assets/exam-diagrams/<exam-slug>/*.png` to GitHub Pages first so `diagram_url` loads with HTTP 200.
   - Insert into `exams`, `exam_versions` (1..5), and `questions` using `service_role`.
6. **Handoff:** Proceed immediately to `workflows/02-blind-verify/INSTRUCTIONS.md`.
