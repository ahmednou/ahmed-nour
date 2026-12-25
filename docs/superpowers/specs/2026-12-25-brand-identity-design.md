# Brand Identity Design — أ/ أحمد نورالدين (بنيان الرياضيات)

## Intent & Why

Unify the platform around **parent confidence and transparent mastery**: parents should immediately trust that their children are monitored, guided, and diagnosed accurately (`٤ب`–`٣ث`), while students experience a calm exam surface and a structured skill-building journey (`بنيان الرياضيات` — math built prerequisite by prerequisite). Currently the lightbulb logo (`assets/logo*.png`), blueprint portals (`#0e2a47`), and indigo exam runner (`#4f46e5`) pull in conflicting visual directions.

## Brand Core

- **Official Name:** `أ/ أحمد نورالدين — بنيان الرياضيات`
- **Subtitle / Tagline:** `كل مهارة تُبنى على أساس متين من ٤ب إلى ٣ث`
- **Target Audience:** Egyptian parents seeking reliability, clarity, and honest follow-up; Egyptian students (`٤ب`–`٣ث`) building math mastery.
- **Voice & Copy:** Structured, reassuring Arabic for parents (exact grades, focus-shield adherence, specific missed skill); calm, step-by-step clarity for students.

## Visual Token System (Option 1 — البنيان الهندسي / Precision Blueprint)

- `--bp-navy` / `--bg-dark`: `#0B2545` (Primary headers, brand shell, authority anchor)
- `--bp-navy-deep`: `#081B2F` (Deepest shell / focus border)
- `--primary` / `--bp-cobalt`: `#1D4ED8` (Primary interactive CTA, active question pill, unlocked skill links)
- `--success` / `--bp-emerald`: `#0F9D58` (Mastered skills, focus shield, passing states; keep `#059669` or `#0A7A43` for high-contrast submit CTA)
- `--amber`: `#D97706` (Formulas, caution strips, unanswered-question alerts)
- `--bp-paper`: `#F4F7FB` (Default portal surface with subtle 22px blueprint grid)
- `--bg-card`: `#FFFFFF` (Pure calm paper surface inside active exam cards)

## Logo Mark

- Octagonal blueprint shield in `#0B2545` with a dashed `#38BDF8` inner frame, crisp white `√` symbol, and connected `#0F9D58` (emerald) and `#D97706` (amber) skill-tree nodes.
- Replaces the mismatched green/yellow lightbulb across `assets/logo.png` (`256×256` transparent), `assets/logo-square.png` (`512×512` padded square), `assets/icon-192.png` (`192×192`), and `assets/favicon.png` (`64×64`).

## Approaches Considered

1. **Option 1 — البنيان الهندسي (Selected):** Precision Blueprint Navy + Cobalt + Emerald + Amber with geometric `√` shield mark. Best balances parent trust, the future `٤ب–٣ث` skill tree, and the existing codebase.
2. **Option 2 — الوقار الأكاديمي:** Forest Green + Warm Ivory + Brass. *Rejected:* leaned too traditional for interactive skill trees and the 991 ES calculator.
3. **Option 3 — مختبر المهارات:** Midnight Slate + Royal + Teal + Gold. *Rejected:* leaned too game-centric for conservative parent confidence.

## Constraints

- Keep all root entry URLs (`index.html`, `exam.html`, `student.html`, `teacher.html`, `lessons.html`, `e/`, `my/`, `t/`) intact.
- Preserve Calm Paper Mode in `exam.html` (`#FFFFFF` question card, `#0F172A` text, zero ambient textures/animations behind active exam questions).
- Keep all CSS Android 6 / ES2019 safe (zero `backdrop-filter`, zero render-blocking CDN imports).
- Bump `?v=20261225a` on updated `assets/exam/exam.css` links.
