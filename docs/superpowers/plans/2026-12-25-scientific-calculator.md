# Focused 1ث–3ث 991 ES Scientific Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and integrate a real Casio fx-991ES PLUS-style scientific calculator (`COMP`, `CMPLX`, `EQN` with exact compound surds, `MATRIX`, `VECTOR`, `TABLE`, `d/dx`, `∫`, `CALC/SOLVE`) gated per exam by `exams.allow_calculator` inside `exam.html`, configurable in `teacher.html`, and available standalone at `calc.html` from `student.html`.

**Architecture:** Separate pure ES2019 math/parsing/solvers (`assets/core/calc-engine.js`) from the reusable Natural-V.P.A.M. LCD & keypad UI (`assets/core/calc-ui.js` + `assets/exam/exam.css`). Wire backend gating via migration `011_exam_calculator.sql`, `student-auth-start`, `student-sync`, and `assets/teacher/exams.js`. Verify the UI in `scratch/calc-991-prototype.html` before wiring production pages.

**Tech Stack:** Pure ES2019 JavaScript, HTML/CSS (`البنيان الهندسي` `#0B2545` tokens), PostgreSQL (Supabase migration), Deno Edge Functions, `node:test`, Playwright.

**Spec:** [2026-12-25-scientific-calculator-design.md](file:///d:/01_Programming_Workspaces/teacher_website/docs/superpowers/specs/2026-12-25-scientific-calculator-design.md)

## Global Constraints

- Student-facing JS (`assets/core/calc-engine.js`, `assets/core/calc-ui.js`, `assets/exam/student.js`) must remain ES2019-safe (no `?.`, `??`, `catch {}`, `.matchAll()`, numeric separators).
- Never use `eval()` or `new Function()` anywhere in `calc-engine.js` or `calc-ui.js`.
- Zero `backdrop-filter` and zero external CDN imports in CSS/HTML.
- `d/dx` and `∫` strictly follow the active `Deg`/`Rad` angle setting like a physical Casio fx-991ES PLUS.
- `📥 إدخال في خانة الحل` emits only clean scalar strings (`a/b` or decimal) in `COMP` via `getInsertableScalar()`, disabled for multi-value/complex/matrix/vector/table screens.
- Mobile (`320px` and `390px`) must have zero horizontal overflow with calculator closed or open.

## Review Focus

- Nested fractions, implicit multiplication (`2π`, `3sin(30)`, `(1+1)(2+2)`), unbalanced parentheses, and division by zero return clear `Math ERROR` / `Syntax ERROR` instead of `NaN` or uncaught exceptions.
- `EQN` quadratic with integer/rational coefficients (`x² − 2x − 1 = 0`, `x² + x + 1 = 0`) renders exact compound surds (`1 ± √2`, `-1/2 ± √3/2 i`) and toggles to decimals via `S⇔D`.
- `MATRIX` singular inverse (`det = 0`) and mismatched matrix/vector dimensions show clear `Math ERROR` / `Dimension ERROR` without crashing.
- `allow_calculator === false` leaves zero calculator button in `exam.html` DOM, and mid-exam revocation via `student-sync` closes an open calculator drawer immediately without affecting active answers or timer.
- Typing or clicking inside the calculator on `exam.html` triggers zero `blur` / `visibilitychange` cheat strikes and zero horizontal overflow on `320×568` and `390×844`.

---

### Task 1: Core Tokenizer, Recursive-Descent Evaluator, Exact Surd/Fraction Formatter & Calculus (`COMP`)

**Files:**
- Create: `assets/core/calc-engine.js`
- Create: `tests/calc-engine.test.mjs`

**Interfaces:**
- Produces:
  - `evaluateExpression(tokensOrExpr, opts)` (`opts: { deg, vars, ans, preAns }`) -> `{ ok, value, exact, error }`
  - `formatExactRationalOrSurd(val)` -> `{ text, html, insertable }`
  - `numericDerivative(exprStr, xVal, opts)` -> `{ ok, value, error }`
  - `numericIntegral(exprStr, aVal, bVal, opts)` -> `{ ok, value, error }`
  - `solveScalarEquation(exprStr, guessVal, opts)` -> `{ ok, value, error }`
  - `getInsertableScalar(result)` -> `string | null`

- [ ] **Step 1: Write failing unit tests in `tests/calc-engine.test.mjs` for `COMP` evaluation, implicit multiplication, `Deg`/`Rad` trig & `d/dx`/`∫`, `S⇔D`, `SOLVE`, and `getInsertableScalar`**

Test:
- `2 + 3 × 4 = 14`, `(1/2) + (1/3) = 5/6` (`formatExactRationalOrSurd` -> `5/6`, `getInsertableScalar` -> `'5/6'`)
- Implicit multiplication: `2π` ≈ `6.2831853`, `3sin(30)` in `Deg` = `1.5`, `3sin(π/6)` in `Rad` = `1.5`
- `d/dx('sin(x)', 90, { deg: true })` ≈ `0`, `d/dx('sin(x)', 0, { deg: true })` ≈ `Math.PI / 180` (strict physical 991ES `Deg` behavior), `d/dx('x^3', 2)` ≈ `12`
- `∫('x^2', 0, 3)` ≈ `9`
- `solveScalarEquation('x^2 - 5*x + 6', 1.2)` ≈ `2`
- Division by zero -> `{ ok: false, error: 'Math ERROR' }`; invalid syntax -> `{ ok: false, error: 'Syntax ERROR' }`

- [ ] **Step 2: Run tests to verify failure**

Run: `node --test tests/calc-engine.test.mjs`
Expected: FAIL because `assets/core/calc-engine.js` does not exist yet.

- [ ] **Step 3: Implement `COMP` tokenizer, recursive-descent parser, `S⇔D` formatter, `Pol/Rec`, `°′″`, `nPr/nCr`, `d/dx`, `∫`, and `SOLVE` in `assets/core/calc-engine.js`**

Keep strictly ES2019-safe, zero `eval()`/`new Function()`.

- [ ] **Step 4: Run tests and syntax check**

Run: `node --test tests/calc-engine.test.mjs && node --check assets/core/calc-engine.js`
Expected: PASS.

---

### Task 2: `CMPLX`, `EQN` (with Exact Compound Surds), `MATRIX`, `VECTOR`, and `TABLE` Solvers

**Files:**
- Modify: `assets/core/calc-engine.js`
- Modify: `tests/calc-engine.test.mjs`

**Interfaces:**
- Produces in `assets/core/calc-engine.js`:
  - `evaluateComplexExpression(exprStr, opts)` -> `{ ok, re, im, displayExact, displayDec, polarText, error }`
  - `solveLinear2x2(a1, b1, c1, a2, b2, c2)` -> `{ ok, status: 'unique'|'none'|'infinite', x, y, xExact, yExact, error }`
  - `solveLinear3x3(rows)` -> `{ ok, status, x, y, z, xExact, yExact, zExact, error }`
  - `solveQuadraticExact(a, b, c)` -> `{ ok, roots: [{ re, im, exactText, exactHtml, decText }], vertex: { x, y, xExact, yExact }, error }`
  - `solveCubic(a, b, c, d)` -> `{ ok, roots: [{ re, im, decText }], error }`
  - `matrixOp(op, matA, matB)` (`op: 'add'|'sub'|'mul'|'det'|'inv'|'trn'`) -> `{ ok, matrix?, scalar?, error }`
  - `vectorOp(op, vctA, vctB)` (`op: 'add'|'sub'|'dot'|'cross'|'abs'`) -> `{ ok, vector?, scalar?, error }`
  - `buildFunctionTable(exprStr, start, end, step, opts)` -> `{ ok, rows: [{ x, y, error? }], error }`

- [ ] **Step 1: Add failing unit tests in `tests/calc-engine.test.mjs`**

Test:
- `CMPLX`: `(3 + 4i) * (1 - 2i) = 11 - 2i`, `abs(3 + 4i) = 5`, `2∠60` in `Deg` -> `1 + √3 i` (`≈ 1 + 1.73205i`)
- `EQN` quadratic exact compound surds: `x² - 2x - 1 = 0` -> `1 + √2` and `1 - √2`; `x² + x + 1 = 0` -> `(-1 + √3 i)/2` and `(-1 - √3 i)/2`
- `EQN` 2×2, 3×3, cubic (`x³ - 6x² + 11x - 6 = 0` -> `1, 2, 3`)
- `MATRIX`: 2×2 multiply, `det`, `inv`, singular matrix -> `Math ERROR`, mismatched size -> `Dimension ERROR`
- `VECTOR`: 3D dot product, cross product (`[1,0,0] × [0,1,0] = [0,0,1]`), magnitude
- `TABLE`: `x^2 + 1` from `0` to `2` step `1` -> 3 rows; >61 rows truncated or rejected cleanly

- [ ] **Step 2: Run tests to verify failure**

Run: `node --test tests/calc-engine.test.mjs`
Expected: FAIL on missing solver exports.

- [ ] **Step 3: Implement `CMPLX`, `EQN`, `MATRIX`, `VECTOR`, and `TABLE` in `assets/core/calc-engine.js`**

- [ ] **Step 4: Run tests and syntax check**

Run: `node --test tests/calc-engine.test.mjs && node --check assets/core/calc-engine.js`
Expected: PASS.

---

### Task 3: Reusable 991 ES UI Widget (`calc-ui.js`), Styles (`exam.css`) & Interactive Prototype Gate

**Files:**
- Create: `assets/core/calc-ui.js`
- Create: `scratch/calc-991-prototype.html` (for Rule #8 prototype verification before exam/portal wiring)
- Modify: `assets/exam/exam.css` (append `.calc-991-*` chassis, LCD, keypad, bottom-sheet, and desktop split `.exam-shell.calc-open` styles)

**Interfaces:**
- Consumes: `assets/core/calc-engine.js`
- Produces: `export function mountCalculator991(containerEl, opts)` (`opts: { onClose?, onInsertScalar?, showInsertButton? }`) returning `{ setOpen?, getInsertable(), focus() }`

- [ ] **Step 1: Add `.calc-991-*` styles to `assets/exam/exam.css` using `البنيان الهندسي` (`#0B2545`) tokens**

Include mobile bottom-sheet (`max-width: 719px`: fixed bottom `max-height: 76vh` + `.calc-backdrop`), desktop side-by-side layout (`.exam-shell.calc-open` at `>= 720px` widens to `max-width: 1120px`), responsive `320px` key sizing, zero `backdrop-filter`.

- [ ] **Step 2: Implement `mountCalculator991(containerEl, opts)` in `assets/core/calc-ui.js`**

Build the 6-column scientific deck + 5-column numeric pad + `SHIFT`/`ALPHA`/`REPLAY`/`MODE`/`ON` cluster + `LCD` natural expression renderer + mode panels (`COMP`, `CMPLX`, `EQN`, `MATRIX`, `VECTOR`, `TABLE`, `d/dx`, `∫`, `CALC/SOLVE`) + `📋 نسخ` + optional `📥 إدخال في خانة الحل` (enabled strictly when `getInsertableScalar()` returns non-null). Keep strictly ES2019-safe.

- [ ] **Step 3: Build `scratch/calc-991-prototype.html` and verify visually on `320×568`, `390×844`, and `1280×800`**

Run Playwright check testing `COMP`, `S⇔D`, `EQN` (`x²-2x-1=0` exact surd), `MATRIX` (`det`), `VECTOR` (`×`), `TABLE`, and `0` horizontal overflow; visually inspect screenshots.

- [ ] **Step 4: Syntax check**

Run: `node --check assets/core/calc-ui.js`
Expected: Exit code 0.

---

### Task 4: Database Migration, Edge Functions (`student-auth-start` + `student-sync`), & Teacher Toggle

**Files:**
- Create: `supabase/migrations/011_exam_calculator.sql`
- Modify: `supabase/functions/student-auth-start/index.ts`
- Modify: `supabase/functions/student-sync/index.ts`
- Modify: `assets/teacher/exams.js`

**Interfaces:**
- Produces: `exams.allow_calculator` (`boolean default false`), returned as `exam.allow_calculator` from `student-auth-start` and top-level `allow_calculator` from `student-sync`.

- [ ] **Step 1: Read `supabase/functions/student-sync/index.ts` lines 150-210**

Confirm exact response shape where `max_cheat_exits` is returned.

- [ ] **Step 2: Write `supabase/migrations/011_exam_calculator.sql`**

`alter table public.exams add column if not exists allow_calculator boolean not null default false;`

- [ ] **Step 3: Update `student-auth-start/index.ts` and `student-sync/index.ts`**

Select `allow_calculator` on `exams` and return `allow_calculator: Boolean(exam.allow_calculator)` in `exam_meta`, `teacher_preview`, active attempt `exam` (`student-auth-start`), and `student-sync` responses.

- [ ] **Step 4: Update `assets/teacher/exams.js`**

Add status pill on exam card (`🧮 آلة حاسبة: مسموحة` / `🚫 بدون آلة حاسبة`) and `<label>` checkbox `input.inp-allow-calc` inside `.edit-time-panel`, included in `persistExamSettings` payload (`allow_calculator: Boolean(card.querySelector('.inp-allow-calc')?.checked)`).

- [ ] **Step 5: Check JS syntax**

Run: `node --check assets/teacher/exams.js`
Expected: Exit code 0.

---

### Task 5: Wire Calculator into `exam.html`/`student.js`, Standalone `calc.html`, `student.html` Link, & E2E Tests

**Files:**
- Create: `calc.html`
- Modify: `exam.html`
- Modify: `assets/exam/student.js`
- Modify: `student.html`, `assets/exam/student-dash.js` (add `🧮 الآلة الحاسبة العلمية 991 ES` button on home view)
- Modify: `tests/mobile-e2e/helpers/mock-exam.mjs` (support `allow_calculator` flag in mock exam)
- Modify: `tests/mobile-e2e/matrix-smoke.spec.mjs` & `tests/mobile-e2e/ui-polish-flows.spec.mjs`

**Interfaces:**
- Consumes: `mountCalculator991` from `../core/calc-ui.js?v=20261225b`

- [ ] **Step 1: Write failing Playwright E2E tests**

Add tests in `tests/mobile-e2e/ui-polish-flows.spec.mjs` (and `matrix-smoke.spec.mjs`):
1. `calc.html` loads cleanly with 0 errors and 0 horizontal overflow, computes `3 ÷ 4 =` + `S⇔D`, `EQN` (`1, -2, -1` -> `1 + √2`), and `MATRIX` `det`.
2. In `exam.html` when `allow_calculator: false`: `#btn-toggle-calc` stays hidden.
3. In `exam.html` when `allow_calculator: true`: `#btn-toggle-calc` appears, opens calculator, computes `13`, clicks `📥 إدخال في خانة الحل` on Q2 (`written_steps`), verifies `#q-template input.template-box` receives `'13'`, triggers 0 cheat strikes, and when `student-sync` returns `allow_calculator: false`, the drawer closes and button hides live.

- [ ] **Step 2: Run targeted Playwright test to verify RED**

Run: `npx playwright test --config=tests/mobile-e2e/playwright.config.mjs -g "calculator" --project=android-mid-360`
Expected: FAIL because `calc.html` and `exam.html` calculator integration do not exist yet.

- [ ] **Step 3: Create `calc.html` and wire `exam.html` + `assets/exam/student.js` + `student.html`/`student-dash.js`**

- `calc.html`: standalone branded page mounting `mountCalculator991` with `?v=20261225b`, `الرئيسية` (`index.html`), `درجاتي` (`student.html`).
- `exam.html` & `assets/exam/student.js`: `#btn-toggle-calc` in `.exam-topbar`, `#calc-backdrop` + `#exam-calc-host` inside `#screen-exam` / `.exam-shell`, lazy-mount or toggle visibility strictly from `state.exam.allow_calculator`, live update on `student-sync` `res.allow_calculator === false`, and `onInsertScalar` inserting into `state.activeTemplateInput` + dispatching `input`.
- `student.html` / `student-dash.js`: add `🧮 الآلة الحاسبة العلمية 991 ES` link (`calc.html`) in the home quick-actions area.
- Bump `?v=20261225b` on updated CSS/JS links.

- [ ] **Step 4: Run full verification suite**

Run:
- `node --test tests/exam-core.test.mjs tests/calc-engine.test.mjs`
- `Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }`
- `npm run test:mobile`
Expected: All unit tests pass, all syntax checks pass, ES2019 check clean, and Playwright mobile E2E suite passes with 0 failures across all 6 projects.
