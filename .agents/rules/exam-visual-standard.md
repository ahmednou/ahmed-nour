---
trigger: model_decision
description: Mandatory visual, typographic, BiDi, UX, counter-accuracy, and pre-publish QA rules for all exams, exam prompts, model answers, and exam UI pages (exam.html, student.html, teacher.html).
---

# Exam Visual & UX Standard

Apply all 10 rules whenever creating, editing, previewing, or reviewing an exam or any exam-related UI (`assets/exam/canvas.js`, `assets/core/math-html.js`, `assets/core/exam-core.js`, `exam.html`, `student.html`, `teacher.html`).

## 1. Textbook Math Rendering
- Never display raw `^`, `/`, or unbarred `√` in any prompt, choice, or model answer.
- Render exponents as raised superscripts (`x²`, `tan² 30°`, `س²`), fractions as stacked vertical fractions with a crisp horizontal bar, and roots as connected barred radicals (`[sqrt(...)]`).
- Preserve parallel symbols `//` (e.g., `AE // BC`) untouched — never parse `//` as a fraction.
- Draw RTL Arabic vector arrows (`[v:أ ب]`) pointing left.

## 2. One Equation = One Unbroken Line
- Never split a single equation across two lines (e.g., `tan 60° =` on one line and the fraction on the next, or `f(x) = frac1` followed by `\n- frac2`). Keep one logical equation inside one unbroken `\u2066...\u2069` block.
- Never split words, ordered tuples `( -3 , 6 )`, fractions, roots, or vectors mid-expression across lines. On narrow mobile viewports, scale wide canvas equations down cleanly instead of clipping or wrapping mid-equation.
- Put separate sub-parts `(1)` / `(2)` (or `(أ)` / `(ب)`) on separate lines.

## 3. Strict Arabic RTL vs. Latin LTR Direction
- Keep Arabic prose strictly `RTL`, with `؟` at the visual leftmost end of the question.
- Isolate every Latin math block (`f(x)`, `sin θ = 3/5`, `(2 tan 30°) / (1 - tan² 30°)`) as `LTR` in **both** `<canvas>` (`\u2066...\u2069`) and HTML (`<span class="math-expr" dir="ltr">` + `dir="ltr"` on Latin `.ar-frac`/`.num`/`.den`) so numerators, denominators, and minus signs never reverse.
- Arabic-symbol exams (`1ث`, `3ث`): use Eastern Arabic digits (`٠-٩`) and Arabic variables (`س، ص، ع`).
- Latin-symbol exams (`3ع 2027` new curriculum): use Western digits (`0-9`) and Latin variables (`x, y, f(x)`).

## 4. Two-Surface Visual Hierarchy (Calm Exam vs. Lively Portals)
- **Active exam runner (`exam.html`) — Calm Paper Mode:**
  - The question prompt and math expression are the dominant focal element on screen; keep top bars, steppers, and filters visually quiet.
  - Use a crisp pure-white question surface (`#ffffff`) with high-contrast dark ink (`#0f172a`) — zero distracting background textures, decorative gradients, or ambient animations while solving under the timer.
  - Reserve **one** primary accent color for active selection and the main CTA (`التالي`).
  - Reserve red/amber strictly for real errors, violations, or critical alerts — never decoration.
- **Dashboards outside the exam (`student.html` & `teacher.html`) — Lively Gamified Mode:**
  - Full room for motivating, mobile-first color and motion (rank avatar frames, XP bar, Focus Shield, Grade Honor Board, Teacher Live Radar, clean-finish celebration).
  - Keep everything Android 6 / ES2019 safe: no `backdrop-filter` and no heavy external CDNs.

## 5. Typography, Spacing & Touch Comfort
- Maintain generous vertical clearance above and below stacked fractions so numerators and denominators never touch adjacent lines (especially on back-to-back fraction lines).
- Size choice buttons to at least `48px` tap height with clear spacing between options for comfortable mobile use.

## 6. Clean Diagrams & Distinct Choices
- Crop diagrams tightly on a pure white background with zero question numbers, scanner borders, or watermarks; verify every uploaded diagram returns `HTTP 200` before linking in DB.
- Ensure every MCQ has 4 unique choices using the same math notation and rendering rules as the prompt.

## 7. Actionable Arabic Error & Empty-State Copy
- Every error shown to a student or teacher must be written in plain Arabic stating **what happened + the exact next action** (e.g., open in Google Chrome or switch Wi-Fi/mobile data).
- Never surface raw English browser/network strings (`Failed to fetch`) or vague messages (`حدث خطأ`).

## 8. Accurate Progress & Score Counters
- Always compute total question counts (`أجاب 1 / 16`) and maximum total scores (`0 / 30`) from the exam version's real questions (`exam_versions -> questions`).
- Never derive denominators from `attempt_answers.length` (which only holds opened/synced rows during live solving).

## 9. Model Answers & Teacher Preview
- Follow the `/math-packet` order in `reference_steps`: final answer first → `[law]` → short numbered steps (`الخطوة ١:`) → calm `[note]` only where helpful.
- Teacher exam preview must always provide a toggle between **`📝 الأسئلة فقط`** (neutral choices, no `✓`, no model answer) and **`✅ مع نموذج الإجابة`**.

## 10. Mandatory Dual Pre-Publish Visual Gate (`390px`)
- Before publishing or marking any exam verified, visually inspect `390px` mobile screenshots of the hardest questions in **both** renderers:
  1. Student runner `<canvas>` (`exam.html`)
  2. Teacher preview / Student dashboard HTML (`teacher.html` / `student.html`)
- Confirm: zero overlap, zero clipping, zero BiDi reversal, and balanced `\u2066`/`\u2069` markers.
