# Real Casio fx-991ES PLUS LCD & 2D Template Calculator — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the 991 ES calculator in `assets/core/calc-ui.js`, `assets/core/calc-engine.js`, and `assets/exam/exam.css` to a full 2D Box Tree LCD editor with Casio LCD-only menus and full-grid modes (`COMP`, `CMPLX`, `EQN`, `MATRIX` up to `3×3`, `VECTOR`, `TABLE`) matching the approved mobile prototype.

**Architecture:** Add pure ES2019 matrix/vector expression evaluators to `assets/core/calc-engine.js`, add 2D template & LCD grid styles to `assets/exam/exam.css`, replace the flat-token/drawer UI in `assets/core/calc-ui.js` with the 2D Box Tree + LCD-only state machine while keeping the exact `mountCalculator991` public API, update cache-busters, remove `preview-calc-991.html`, and update Playwright E2E tests.

**Tech Stack:** Zero-build ES2019 JavaScript modules, CSS3, Node `node:test`, Playwright mobile E2E suite.

**Spec:** [docs/superpowers/specs/2026-12-28-real-casio-lcd-design.md](../specs/2026-12-28-real-casio-lcd-design.md)

## Global Constraints

- Student-facing JS (`assets/core/calc-engine.js`, `assets/core/calc-ui.js`, `assets/exam/student.js`) must remain strictly ES2019-safe (zero `?.`, `??`, `catch {}`, `.matchAll()`, numeric separators).
- Zero `eval()`, zero `new Function()`, zero `backdrop-filter`, zero external CDN assets.
- Zero horizontal overflow at `320×568` and `390×844` in both `calc.html` and `exam.html`.
- Preserve `mountCalculator991` public API (`getInsertable`, `refreshInsertState`, `focus`, `reset`, `destroy`) and `✓ تم الإدخال` / anti-cheat behavior in `assets/exam/student.js`.

## Review Focus

- Empty template slot submission (e.g., pressing `=` with `□` empty in `frac`, `int`, `deriv`, `pow`, `logab`, `nthroot`) must return `Syntax ERROR` cleanly without throwing uncaught exceptions.
- Nested templates (`frac` inside `int`, `sqrt` inside `frac`, `pow` inside `sqrt`) must serialize, navigate with `▲ ▼ ◀ ▶`, tap-to-jump, and `DEL` without corrupting cursor paths.
- `MATRIX Calc` and `VECTOR Calc` expressions (`2×MatA+MatB`, `det(MatA×MatB)`, `MatA^-1`, `2×VctA Dot VctB`, `VctA×VctB`) must handle precedence, parentheses, `MatAns`/`VctAns`, and `Dimension ERROR` / `Syntax ERROR`.
- Pressing `Enter` while focus is on a calculator keypad button must trigger that button (e.g. `MODE`), whereas pressing `Enter` on the calculator shell runs `=`.
- Mobile `320px` and `390px` viewports must fit `3×3` matrix grids, `3×4` `EQN` grids, and `TABLE` results inside the LCD with zero horizontal page overflow.

---

### Task 1: Pure Matrix & Vector Expression Evaluators in `calc-engine.js`

**Files:**
- Modify: `assets/core/calc-engine.js`
- Test: `tests/calc-engine.test.mjs`

**Interfaces:**
- Consumes: existing `matrixOp`, `vectorOp`, `evaluateExpression` in `assets/core/calc-engine.js`.
- Produces: `export function evaluateMatrixExpression(rawExpr, resolverFn)` and `export function evaluateVectorExpression(rawExpr, resolverFn)`.

- [ ] **Step 1: Write failing unit tests in `tests/calc-engine.test.mjs`** for `evaluateMatrixExpression` (`det(MatA)`, `Trn(MatA)`, `MatA^-1`, `2 * MatA + MatB`, `det(MatA * MatB)`, `MatAns`, `Dimension ERROR`, `Syntax ERROR`) and `evaluateVectorExpression` (`VctA + VctB`, `VctA Dot VctB`, `VctA * VctB`, `abs(VctA)`, `2 * VctA`, `Dimension ERROR`).
- [ ] **Step 2: Run `node --test tests/calc-engine.test.mjs`** and verify the new tests fail.
- [ ] **Step 3: Implement `evaluateMatrixExpression` and `evaluateVectorExpression`** in `assets/core/calc-engine.js` using ES2019 recursive-descent parsing (no `eval`).
- [ ] **Step 4: Run `node --test tests/calc-engine.test.mjs` and `node --check assets/core/calc-engine.js`** and verify all tests pass.

### Task 2: Real Casio LCD & 2D Template Styles in `exam.css`

**Files:**
- Modify: `assets/exam/exam.css`

- [ ] **Step 1: Add CSS rules** for `.calc-key-frac-ico` (`.calc-key-frac-top`, `.calc-key-frac-bar`, `.calc-key-frac-bot`), `.casio-lcd`, `.casio-expr-area`, `.casio-expr-flow`, `.casio-slot`, `.casio-frac*`, `.casio-sqrt*`, `.casio-pow*`, `.casio-logab*`, `.casio-int*`, `.casio-deriv*`, `.casio-lcd-screen`, `.casio-lcd-title`, `.casio-lcd-dim-btn`, `.casio-lcd-menu*`, `.casio-lcd-grid*`, `.casio-lcd-cell*`, `.casio-lcd-editbar`, `.casio-lcd-prompt-row`, `.casio-lcd-result-right`, `.casio-lcd-hint-ar`, and `touch-action: manipulation` on `.calc-991-shell button`.
- [ ] **Step 2: Ensure zero `backdrop-filter`** and clean mobile sizing at `<= 420px`.

### Task 3: Replace `assets/core/calc-ui.js` with 2D Box Tree & Casio LCD Modes

**Files:**
- Modify: `assets/core/calc-ui.js`
- Modify: `calc.html`, `exam.html`, `index.html`, `student.html`, `teacher.html`, `assets/exam/student.js`, `sw.js` (update cache-busters `20261228a` for `calc-engine.js`, `calc-ui.js`, `exam.css`, and `sw.js` `STATIC_CACHE`)

- [ ] **Step 1: Implement 2D Box Tree AST** (`atom`, `frac`, `sqrt`, `cbrt`, `nthroot`, `pow`, `logab`, `int`, `deriv`), `listToExpr` (with nested `int`/`deriv` sub-evaluation), `moveCursorLeftRight`, `moveCursorUpDownInTemplate`, `deleteInTarget`, and clickable `[data-slot-path]` HTML rendering.
- [ ] **Step 2: Implement LCD-only menus and modes** (`MODE`, `CMPLX` `SHIFT+2`, `EQN` full grid + results, `MATRIX` `SHIFT+4` + `1:3×3`..`9:1×1` + clickable `MatA (m×n) ▾` + `evaluateMatrixExpression`, `VECTOR` `SHIFT+5` + `evaluateVectorExpression`, `TABLE` `fx`/`Start`/`End`/`Step`/table view, `CALC`/`SOLVE` LCD prompts, `RCL` LCD grid, `STO`/`M+`/`M-`).
- [ ] **Step 3: Preserve `mountCalculator991` API**, `copyTextSafe`, `OFF` (`SHIFT+AC` -> `reset()` + `onClose()`), `Enter` button vs shell handling, and `COMP`-only guards for `∫dx`, `d/dx`, `CALC`, `SOLVE`, `STO`, `M+`.
- [ ] **Step 4: Update cache-busters** (`20261228a` on `calc-engine.js`, `calc-ui.js`, `exam.css`, and `sw.js`) and remove temporary `preview-calc-991.html`.
- [ ] **Step 5: Run `node --check`** on all JS files and `node --test tests/exam-core.test.mjs tests/calc-engine.test.mjs`.

### Task 4: Update Playwright E2E Suite & Run Full Verification

**Files:**
- Modify: `tests/mobile-e2e/ui-polish-flows.spec.mjs`
- Modify: `SESSION_LOG.md`

- [ ] **Step 1: Update `tests/mobile-e2e/ui-polish-flows.spec.mjs`** calculator tests to exercise the real Casio flows:
  - Stacked fraction button `frac` (`1`, `▼`, `2`, `▶`, `+`, `frac`, `1`, `▼`, `3`, `=` -> `5/6`, `S⇔D` -> decimal)
  - Integral `∫dx` on LCD (`∫₀² (X²) dx` -> `8/3`) and `SOLVE` on LCD (`X - 7 = 0` -> `7`)
  - `MODE -> 3 (EQN) -> 3 (quad)` keypad cell entry (`1`, `=`, `0`, `=`, `-2`, `=` -> `1±√2` or `±√2`)
  - `MODE -> 4 (MATRIX) -> 1 (MatA) -> 1 (3×3)` keypad entry & `AC -> SHIFT+4 -> det(MatA)`
  - `CMPLX` `SHIFT+2` & COMP-only guard (`∫dx` / `CALC` show COMP notice)
  - `exam.html` scalar insert (`3/4`), live revocation, `F12`/`PrintScreen` anti-cheat, `Enter` on focused button
- [ ] **Step 2: Run full verification suite**:
  - `node --test tests/exam-core.test.mjs tests/calc-engine.test.mjs`
  - `Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }`
  - `npm run test:mobile`
- [ ] **Step 3: Update `SESSION_LOG.md`**, commit, push to `origin/main`, and verify live `calc.html` & `exam.html` on GitHub Pages.
