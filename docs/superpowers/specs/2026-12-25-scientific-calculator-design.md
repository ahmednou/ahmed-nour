# Focused 1ث–3ث Scientific Calculator (991 ES) — Design

## Intent & Why

Egyptian secondary math students (`1ث–3ث`) need a faithful Casio fx-991ES PLUS-style scientific calculator during allowed online exams and during daily homework/study. Currently, opening an external calculator app during an exam triggers anti-cheat tab/focus violations in `exam.html`. Building a real, brand-aligned 991 ES calculator directly inside the platform removes anti-cheat false positives while letting the teacher decide exam by exam whether the calculator is allowed.

## Goals & Non-Goals

- **Goal:** Build a genuine, fully functional **Focused 1ث–3ث 991 ES** matching the real physical Casio fx-991ES PLUS behavior (`COMP`, `CMPLX`, `EQN`, `MATRIX`, `VECTOR`, `TABLE`, plus `d/dx`, `∫`, `CALC/SOLVE`) with zero placeholder/dead buttons.
- **Goal:** Gate exam access behind a per-exam teacher toggle (`exams.allow_calculator`, defaulting to `false`) so mental-math exams stay calculator-free, with live mid-exam revocation via `student-sync`.
- **Goal:** Provide a standalone practice page (`calc.html`) linked from `student.html`.
- **Non-goal:** Do not include `BASE-N` or `STAT` modes; keep every visible button and mode 100% functional for Egyptian `1ث–3ث` algebra, trigonometry, complex numbers, matrices, 3D vectors, and calculus.
- **Non-goal:** Do not use `eval()` or `new Function()`; evaluate expressions with a deterministic tokenizer + recursive-descent parser in ES2019 JavaScript.

## Architecture & File Split

1. **Pure Math & Parser Engine (`assets/core/calc-engine.js`, ES2019-safe):**
   - Tokenized expression model (supports cursor insertion/deletion, stacked fractions, powers, roots, functions) and recursive-descent evaluator with implicit multiplication (`2π`, `3sin(30)`, `(1+2)(3+4)`).
   - **Exact/Rational & Surd Formatter (`S⇔D`):**
     - Converts finite decimals / rational expressions to reduced fractions (`a/b`), mixed fractions (`a b/c`), `π` multiples (`aπ/b`), and square-root surds (`a√b/c`) within tolerance, toggling cleanly with decimal output.
   - **`1: COMP`:** Arithmetic, `%`, stacked fractions, `√`, `∛`, `ⁿ√`, `x²`, `x³`, `x⁻¹`, `xⁿ`, `sin`/`cos`/`tan` + inverses + `hyp` (`sinh`/`cosh`/`tanh`/`asinh`/`acosh`/`atanh`), `log₁₀`, `logₐb`, `ln`, `10ˣ`, `eˣ`, `Abs`, `x!`, `nPr`, `nCr`, `Pol(x,y)`, `Rec(r,θ)`, `°′″` (DMS convert & format), `Deg`/`Rad`, `Ans`, `PreAns`, variable memory (`A–F, X, Y, M`), `M+/M−`, **`d/dx(expr, x)`** (central finite difference), **`∫(expr, a, b)`** (composite Simpson), **`CALC`** (evaluate at variable values), and **`SOLVE`** (Newton-Raphson / secant root finder).
   - **Real-life Angle Behavior:** `d/dx` and `∫` strictly honor the active `D` (`Deg`) / `R` (`Rad`) mode just like a physical Casio fx-991ES PLUS (with the `D`/`R` indicator clearly visible on the LCD).
   - **`2: CMPLX`:** `a + bi` arithmetic (`+`, `−`, `×`, `÷`, integer powers `z^n`), `Conjg(z)`, `arg(z)`, `Abs(z)`, polar `r∠θ` entry, and `▸r∠θ` / `▸a+bi` conversion.
   - **`3: EQN` (matching physical fx-991ES PLUS):**
     - `1: anX + bnY = cn` (2×2 linear system with exact fractions for rational inputs, plus no/infinite solution detection)
     - `2: anX + bnY + cnZ = dn` (3×3 linear system with exact fractions for rational inputs)
     - `3: aX² + bX + c = 0` (exact compound-surd roots `(p ± q√r)/s` and exact complex roots `(p ± q√r i)/s` for rational coefficients, plus vertex min/max `X, Y`, with `S⇔D` toggle to decimal!)
     - `4: aX³ + bX² + cX + d = 0` (all 3 real/complex roots)
   - **`4: MATRIX`:** `MatA`, `MatB`, `MatC` (`1×1`..`3×3`), cell editor, `+`, `−`, `×`, scalar multiply, `det(Mat)`, `Mat⁻¹` (singular check), `Trn(Mat)`.
   - **`5: VECTOR`:** `VctA`, `VctB`, `VctC` (2D or 3D), component editor, `+`, `−`, scalar multiply, dot product (`·`), cross product (`×`), magnitude (`Abs`).
   - **`6: TABLE`:** Evaluate `f(x)` over `[Start, End]` with `Step` (max 61 rows).
   - **Safe Exam Box Export (`getInsertableScalar(result)`):** Returns a clean improper fraction `a/b`, integer, or decimal string compatible with `sanitizeMathInput()` only when the active display holds a single real scalar (in `COMP` or scalar results); returns `null` for `CMPLX`, `MATRIX`, `VECTOR`, `TABLE`, and multi-root `EQN` screens so `sanitizeMathInput` never corrupts answers.
2. **Reusable 991 ES Widget (`assets/core/calc-ui.js` + CSS in `assets/exam/exam.css`):**
   - Renders the **أ/ أحمد نورالدين • 991 ES** Natural-V.P.A.M. chassis in **البنيان الهندسي** tokens (`#0B2545` trim, `#D7E2CF` sage LCD with `#111D14` ink, `#1E293B` scientific keys, `#D97706` SHIFT labels, `#DC2626` ALPHA labels, `#EA580C` DEL/AC keys).
   - Prototype-first UI gate (`AGENTS.md` Rule #8): verify interactive prototype (`scratch/calc-991-prototype.html`) before wiring into production pages.
   - Desktop keyboard shortcuts + mobile touch ergonomics (`320px–390px` zero horizontal overflow).
   - Action bar: `📋 نسخ الناتج` (always enabled for current result) + `📥 إدخال في خانة الحل` (shown in `exam.html` only when a `written_steps` `.template-box` is active AND `getInsertableScalar()` returns a valid scalar; disabled otherwise).
3. **Standalone Page (`calc.html`) & Portal Links:**
   - Dedicated page with `#0B2545` topbar (`بنيان الرياضيات — الآلة الحاسبة 991 ES`), `الرئيسية` (`index.html`), and `درجاتي` (`student.html`).
   - Quick link button `🧮 الآلة الحاسبة العلمية 991 ES` added to `student.html` home tab.
4. **Exam Gate, Live Sync & Teacher Toggle:**
   - SQL migration `supabase/migrations/011_exam_calculator.sql`: `alter table public.exams add column if not exists allow_calculator boolean not null default false;`
   - `supabase/functions/student-auth-start/index.ts`: select & return `allow_calculator: Boolean(exam.allow_calculator)` in `exam_meta`, `teacher_preview`, and active attempt `exam`.
   - `supabase/functions/student-sync/index.ts`: return `allow_calculator` alongside `max_cheat_exits` so mid-exam teacher changes take effect immediately (`exam.html` shows/hides `#btn-toggle-calc` and closes an open calculator drawer if revoked).
   - `assets/teacher/exams.js`: show `🧮 آلة حاسبة: مسموحة/ممنوعة` status on exam card + checkbox inside `.edit-time-panel` saved by `persistExamSettings`.
   - `exam.html` + `assets/exam/student.js` + `assets/exam/exam.css`: `#btn-toggle-calc` in `.exam-topbar` when `allow_calculator === true`; mobile (`< 720px`) opens slide-up bottom sheet (`max-height: 76vh`), desktop (`>= 720px`) widens `.exam-shell` cleanly (`max-width: 1120px`) when side drawer is open so question + calculator sit side-by-side.

## Constraints

- Student-facing JS (`assets/core/calc-engine.js`, `assets/core/calc-ui.js`, `assets/exam/student.js`) must remain strictly ES2019-safe (no `?.`, `??`, `catch {}`, `.matchAll()`, numeric separators).
- Zero `backdrop-filter`, zero external CDN scripts/styles, zero `eval()` / `new Function()`.
- Mobile (`320px` and `390px`) must pass `assertNoHorizontalOverflow` with calculator both closed and open.
- SQL migration + updated Edge Functions (`student-auth-start`, `student-sync`) deployed via `workflows/03-deploy-supabase/INSTRUCTIONS.md` or flagged clearly if manual deploy needed.
