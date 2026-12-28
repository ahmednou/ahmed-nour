# Real Casio fx-991ES PLUS LCD & 2D Template Calculator — Design

## Intent & Why

Students in `1ث–3ث` expect the embedded calculator in [calc.html](file:///d:/01_Programming_Workspaces/teacher_website/calc.html) and [exam.html](file:///d:/01_Programming_Workspaces/teacher_website/exam.html) to behave like a real Casio fx-991ES PLUS in their hand. Previously, pressing `a/b` inserted a flat `/` character, pressing `∫dx` / `d/dx` / `CALC` / `SOLVE` opened separate HTML form drawers outside the LCD, and switching to `EQN` / `MATRIX` / `VECTOR` / `TABLE` replaced the calculator keypad with HTML `<input>` boxes and `<select>` dropdowns.

## Goals, Non-Goals & Anti-Goals

- **Goal:** Keep the Casio keypad (`SHIFT`, `ALPHA`, `▲ ▼ ◀ ▶`, `MODE`, `D/R`, scientific keys, numeric pad) visible at all times across every mode (`COMP`, `CMPLX`, `EQN`, `MATRIX`, `VECTOR`, `TABLE`) with zero external HTML drawers or `<input>`/`<select>` forms.
- **Goal:** Render true 2D navigable `□` slot templates directly on the LCD (`a/b` with stacked `■/□` keycap icon, `∫dx`, `d/dx`, `√`, `∛`, `ˣ√`, `xⁿ`, `10ˣ`, `eˣ`, `logₐb`), supporting both D-pad (`▲ ▼ ◀ ▶`) navigation and direct tap-to-jump on any slot or grid cell (Option 3).
- **Goal:** Render `MODE`, `CMPLX` (`SHIFT+2`), `EQN`, `MATRIX` (`SHIFT+4`, up to `3×3`, including `1×1..3×3`), `VECTOR` (`SHIFT+5`, `2D`/`3D`), `TABLE`, `CALC`, `SOLVE`, and `RCL` directly inside the sage LCD, showing full grids (`2×2`, `3×3`, coefficient tables) with the active cell highlighted.
- **Goal:** Preserve the public `mountCalculator991(containerEl, opts)` contract (`getInsertable`, `refreshInsertState`, `focus`, `reset`, `destroy`), scalar exam insertion (`✓ تم الإدخال`), live teacher revocation, and `PrintScreen`/`F12` anti-cheat behavior in [student.js](file:///d:/01_Programming_Workspaces/teacher_website/assets/exam/student.js).
- **Non-Goal:** Do not add `BASE-N` or `STAT` modes or introduce `eval()` / external libraries.
- **Anti-Goal:** Never break mobile `320px`/`390px` horizontal layout or ES2019 compatibility for Android 6+ WebView.

## Approaches Considered

1. **Structured 2D Box Tree (AST) + Pure D-Pad Casio LCD:** Exact nested templates and LCD-only modes, navigated strictly with `▲ ▼ ◀ ▶`.
2. **Flat Token Markers + Casio LCD Modes:** Keeps flat token array with delimiter markers; breaks easily on nested templates (`DEL` and cursor edge cases).
3. **Structured 2D Box Tree + Casio LCD + Tap-to-Jump on Screen (Selected):** Combines the clean 2D Box Tree and full Casio LCD modes with clickable `□` slots, menu rows, and matrix/equation cells so phone users can either press `▲ ▼ ◀ ▶` or tap directly on screen.

## Approved Prototype & Key Decisions

Validated interactively on mobile (`preview-calc-991.html`, removed upon rollout):
- **Fraction keycap:** Uses stacked Casio `■ / □` icon (`calc-key-frac-ico`) instead of `a/b` text. Pressing it lifts the preceding operand into the numerator and jumps to the denominator, or inserts an empty `[▒ / □]` fraction.
- **2D AST & Nested Evaluation:** AST nodes (`atom`, `frac`, `sqrt`, `cbrt`, `nthroot`, `pow`, `logab`, `int`, `deriv`) serialize recursively; nested `int` / `deriv` sub-nodes evaluate via `numericIntegral` / `numericDerivative` before evaluating the outer expression.
- **Casio LCD Modes:**
  - `MODE` displays `1:COMP` .. `6:TABLE` on LCD (keypad `1–6` or tap).
  - `CMPLX` uses `SHIFT + 2` LCD menu (`1:arg(`, `2:Conjg(`, `3:▸r∠θ`, `4:▸a+bi`).
  - `EQN` selects type (`1–4`), edits the full coefficient grid inside LCD (`=` advances & solves), and shows exact/decimal roots (`S⇔D` toggles).
  - `MATRIX` selects `MatA/B/C` and dimensions (`1:3×3` .. `9:1×1`, with clickable `MatA (m×n) ▾` header badge), edits the full grid inside LCD, and `AC` switches to `MATRIX Calc` (`SHIFT + 4` menu + `evaluateMatrixExpression` supporting `det(`, `Trn(`, `^-1`, `+`, `-`, `*`, scalar multiplication).
  - `VECTOR` selects `VctA/B/C` and `2D`/`3D`, edits components inside LCD, and `AC` switches to `VECTOR Calc` (`SHIFT + 5` menu + `evaluateVectorExpression` supporting `Dot`, `*` cross, `abs(`, `+`, `-`, scalar multiplication).
  - `TABLE` prompts `f(x)` (full 2D templates), `Start?`, `End?`, `Step?`, and renders a scrollable `x | f(x)` table inside LCD.

## Constraints

- Strictly ES2019 in `assets/core/calc-engine.js`, `assets/core/calc-ui.js`, and `assets/exam/student.js` (no `?.`, `??`, `catch {}`, `.matchAll()`, numeric separators).
- Zero `eval()`, zero `new Function()`, zero `backdrop-filter`, zero external CDN assets.
- Zero horizontal overflow at `320×568` and `390×844`.
