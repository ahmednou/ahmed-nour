# Brand Identity Rollout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Roll out the approved **البنيان الهندسي (`أ/ أحمد نورالدين — بنيان الرياضيات`)** brand identity—new octagonal blueprint shield logo PNGs, unified `#0B2545` / `#1D4ED8` / `#0F9D58` / `#D97706` / `#F4F7FB` palette tokens, and consistent Arabic titles/meta—across the entire platform without breaking Calm Paper Mode or any existing routes/tests.

**Architecture:** Render crisp, small-footprint PNG logo assets from the approved octagonal shield SVG via a one-off Playwright/Chromium render script (kept out of production), unify the CSS color tokens in `assets/exam/exam.css`, and update metadata, titles, and brand subtitles across the HTML entry pages and `manifest.webmanifest`.

**Tech Stack:** SVG + PNG assets, CSS custom properties, static HTML, Playwright visual verification.

**Spec:** [2026-12-25-brand-identity-design.md](file:///d:/01_Programming_Workspaces/teacher_website/docs/superpowers/specs/2026-12-25-brand-identity-design.md)

## Global Constraints

- Keep root URLs and short aliases (`index.html`, `exam.html`, `student.html`, `teacher.html`, `lessons.html`, `e/index.html`, `my/index.html`, `t/index.html`) intact.
- Preserve Calm Paper Mode on `exam.html` active questions (`#FFFFFF` question card, `#0F172A` high-contrast ink, zero background grid/animations on the question card).
- Zero `backdrop-filter` and zero external CDN font/CSS imports in `assets/exam/exam.css`.
- Verify all logo files exist (`200` on static server), render cleanly with zero broken images (`naturalWidth > 0`), and pass `npm test` + `npm run test:mobile` across all device profiles.

## Review Focus

- `manifest.webmanifest` icon `assets/icon-192.png` must exist on disk (it was previously referenced without a matching file or needs matching logo artwork) with `192×192` dimensions.
- `assets/logo.png` (`256×256` transparent) and `assets/logo-square.png` (`512×512`) must remain crisp inside `.topbar-logo` (`36×36` on white rounded pill) and `.login-brand img` without dark-on-dark invisibility.
- Replacing `#4f46e5` with `#1D4ED8` in `assets/exam/exam.css` must keep white text contrast (`>= 4.5:1`) on `.btn-primary`, `.tab-btn.active`, `.q-step-btn.active`, and `.cal-badge-indigo`.
- `exam.html` active question card remains `#ffffff` (`#0f172a` ink) with zero grid texture behind the question canvas.
- Mobile E2E tests (`tests/mobile-e2e/ui-polish-flows.spec.mjs`, `matrix-smoke.spec.mjs`) must still pass without selector or contrast regressions.

---

### Task 1: Generate crisp Octagonal Blueprint Shield logo PNGs

**Files:**
- Create/Overwrite: `assets/logo.png` (`256×256`, transparent padding around shield)
- Create/Overwrite: `assets/logo-square.png` (`512×512`, `#0B2545` or crisp padded square for OG/Apple touch icon)
- Create/Overwrite: `assets/icon-192.png` (`192×192`, matches `manifest.webmanifest`)
- Create/Overwrite: `assets/favicon.png` (`64×64`, crisp tab favicon)

**Interfaces:**
- Produces: The 4 PNG assets referenced by `index.html`, `exam.html`, `student.html`, `teacher.html`, `lessons.html`, `e/index.html`, `my/index.html`, `t/index.html`, and `manifest.webmanifest`.

- [ ] **Step 1: Render the 4 PNGs cleanly from the approved Option 1 SVG**

Use a temporary Node + Playwright script in `scratch/` (deleted or kept in `scratch/` only, never shipped) to render the exact approved SVG (`#0B2545` octagon, dashed `#38BDF8` inner frame, crisp white `√`, connected `#0F9D58` and `#D97706` nodes) at `256×256` (`assets/logo.png`, transparent outer background), `512×512` (`assets/logo-square.png`, `#F4F7FB` clean margin for OG/maskable icons), `192×192` (`assets/icon-192.png`), and `64×64` (`assets/favicon.png`).

- [ ] **Step 2: Visually inspect all 4 generated PNGs**

Open each generated PNG with `read_file` to confirm sharp edges, centered alignment, non-zero size, and clear legibility at small (`64px`) and large (`512px`) sizes.

---

### Task 2: Unify CSS brand tokens in `assets/exam/exam.css` and `assets/style.css`

**Files:**
- Modify: `assets/exam/exam.css:1-35,1165-1180,2050-2075,3375-3385,3620-3740`
- Modify: `assets/style.css` (only if top/brand colors conflict; read first before editing)

**Interfaces:**
- Updates CSS variables (`--bg-dark`, `--primary`, `--primary-hover`, `--success`, `--amber`, `--bp-navy`, `--bp-cobalt`, `--bp-emerald`, `--bp-gold`) and hardcoded `#0e2a47` / `#4f46e5` values to the spec palette (`#0B2545`, `#1D4ED8`, `#0F9D58`, `#D97706`, `#F4F7FB`).

- [ ] **Step 1: Read `assets/style.css` and relevant sections of `assets/exam/exam.css`**

Verify every occurrence of `#4f46e5` and `#0e2a47` in `assets/exam/exam.css` and check `assets/style.css` root tokens.

- [ ] **Step 2: Update root & blueprint palette variables and hardcoded hex colors**

In `assets/exam/exam.css`:
- Set `--bg-dark: #0b2545`, `--primary: #1d4ed8`, `--primary-hover: #1e40af`, `--success: #0f9d58`, `--success-dark: #059669`, `--amber: #d97706`, `--amber-dark: #b45309`.
- Set `--bp-navy: #0b2545`, `--bp-navy-deep: #081b2f`, `--bp-cobalt: #1d4ed8`, `--bp-emerald: #0f9d58`, `--bp-gold: #d97706`.
- Replace hardcoded `#0e2a47` and `#4f46e5` rules (including `.phone-choice-pill.active`, `.cmd-context-bar`, `.cmd-exam-card.is-selected`, `.cal-badge-indigo`, etc.) to use the unified tokens (`#0b2545` / `#1d4ed8` / `#eff6ff`).
- Ensure `.exam-card` inside `exam.html` stays `#ffffff` with `#0f172a` ink.

- [ ] **Step 3: Check CSS validity and contrast**

Verify zero `backdrop-filter` or `@import` added and inspect CSS diff cleanly.

---

### Task 3: Update HTML brand titles, taglines, theme-color & cache-busters

**Files:**
- Modify: `index.html`
- Modify: `exam.html`
- Modify: `student.html`
- Modify: `teacher.html`
- Modify: `lessons.html`
- Modify: `manifest.webmanifest`
- Modify: `e/index.html`, `my/index.html`, `t/index.html`

**Interfaces:**
- Updates `<meta name="theme-color" content="#0b2545">`, `manifest.webmanifest` `background_color`/`theme_color`/`name`, `assets/exam/exam.css?v=20261225a`, and adds the approved brand name/subtitle (`أ/ أحمد نورالدين — بنيان الرياضيات` / `كل مهارة تُبنى على أساس متين من ٤ب إلى ٣ث`) on portal & dashboard headers.

- [ ] **Step 1: Read `lessons.html`, `e/index.html`, `my/index.html`, `t/index.html` lines 1-40**

Confirm exact lines before editing.

- [ ] **Step 2: Apply consistent brand titles, taglines, `#0b2545` theme-color, and `?v=20261225a` CSS cache-buster**

- `index.html`: heading `أ/ أحمد نورالدين — بنيان الرياضيات`, subtitle `كل مهارة تُبنى على أساس متين من ٤ب إلى ٣ث`, `theme-color: #0b2545`, `exam.css?v=20261225a`.
- `student.html`: topbar title `بنيان الرياضيات — أ/ أحمد نورالدين`, subtitle `لوحة الطالب • متابعة الدرجات والدرع والشرف`, `theme-color: #0b2545`, `exam.css?v=20261225a`.
- `teacher.html`: topbar `بنيان الرياضيات — لوحة تحكم المعلم`, `theme-color: #0b2545`, `exam.css?v=20261225a`.
- `exam.html`: keep topbar compact (`أ/ أحمد نورالدين • بنيان الرياضيات`), `theme-color: #0b2545`, `exam.css?v=20261225a`.
- `lessons.html`, `e/index.html`, `my/index.html`, `t/index.html`, `manifest.webmanifest`: update `theme-color` / `background_color` to `#0b2545` and brand name to `بنيان الرياضيات — أ/ أحمد نورالدين`.

- [ ] **Step 3: Run full unit, syntax, and mobile E2E verification + inspect live screenshots**

Run:
- `node --test tests/exam-core.test.mjs`
- `Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }`
- `npm run test:mobile`
Expected: `0` unit failures, `0` JS syntax errors, `0` Playwright failures across all 5 device profiles, `0` broken images (`assertNoBrokenImages`), `0` horizontal overflow. Also capture and visually inspect `390px` mobile screenshots of `index.html`, `exam.html`, and `student.html`.
