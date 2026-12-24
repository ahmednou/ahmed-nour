# Web Agent Testers Report — teacher_website

**Site:** `http://127.0.0.1:4173` | **Date:** 2026-12-24 | **Personas:** `nadia` (Desktop Chrome `1280×720`, Chromium, `en-GB`), `tom` (iPhone SE `320×568`, WebKit, `en-GB`), `arjun` (Galaxy S24 `360×780`, Chromium, `en-IN`, increased contrast on), `ines` (Desktop Firefox `1280×720`, Firefox 162.0.1, `es-ES`). *(Safety: zero accounts created or exams submitted to live Supabase.)*

## Problems (Most Serious First)

1. **`/lessons/lesson1-balance.html` — Unreadable back link contrast (`1.89:1`) & pan label overflow** *(ines — confirmed, measured)*
   - **What happens:** `"الرئيسية ⬅"` renders in default browser link blue (`#0000ee`) on dark header `#0f172a` (**1.89:1**, needs `4.5:1`). Left pan heading `"الكفة الشمال (صندوقين + 3 فكة)"` touches/clips card borders in Firefox.
   - **Screenshots:** `web-agent-testers/runs/ines/040.png`, `web-agent-testers/runs/ines/027.png`.

2. **`/lessons.html` — Header severely crowded on mobile & fails 200% zoom on iPhone SE** *(tom, arjun — confirmed)*
   - **What happens:** On `320px` (`tom`), 5 header items crowd one row: title wraps to 5 lines and `0 XP ⚡` wraps to 3 vertical lines. At 200% zoom (`160×284`), `📊 درجاتي` is cut off at the left edge and sound/XP controls are pushed off-screen. On `360px` (`arjun`), `🧠` wraps alone and `XP 0` displays reversed visually.
   - **Screenshots:** `web-agent-testers/runs/tom/011.png`, `web-agent-testers/runs/tom/012.png`, `web-agent-testers/runs/arjun/023.png`.

2. **`/lessons.html` — Tapping first unlocked lesson (`⚖️`) timed out in WebKit** *(tom — needs manual verification; worked in Firefox `ines`)*
   - **What happens:** `locator.click` on `link "⚖️"` timed out after 10 s on iPhone SE WebKit. Locked lesson links also expose only `"🔒"` as their accessible name (`arjun`).
   - **Screenshots:** `web-agent-testers/runs/tom/017.png`, `web-agent-testers/runs/arjun/023.png`.

3. **Small tap/click targets under 24 px minimum height** *(nadia, tom, arjun, ines — confirmed, measured)*
   - `/` (`index.html`): `button "طالب جديد؟ أنشئ حسابك لأول مرة"` measured **394×18 px** (`nadia`), **241×18 px** (`tom`, also clips slightly at bottom after validation on 568px), **282×18 px** (`arjun`), **394.2×19.4 px** (`ines`).
   - `/lessons.html` & Lesson 1: `button "تشغيل الصوت"` flagged as **37×22 px** across all 4 personas.
   - **Screenshots:** `web-agent-testers/runs/nadia/003.png`, `web-agent-testers/runs/tom/004.png`, `web-agent-testers/runs/arjun/006.png`, `web-agent-testers/runs/arjun/023.png`, `web-agent-testers/runs/ines/011.png`.

4. **`/exam.html` — PIN fields exposed as plain `textbox` in a11y tree** *(ines — intentional autofill trade-off, note)*
   - **What happens:** Registration PIN inputs mask visually (`••••`) in Firefox 162.0.1 via CSS (`-webkit-text-security: disc`), but the accessibility tree exposes them as `textbox` with readable value `"1234"` (this was switched from `type="password"` intentionally to block Android Chrome autofill; older browsers without `-webkit-text-security` may show plain text).
   - **Screenshot:** `web-agent-testers/runs/ines/038.png`.

4. **Missing cross-page navigation links** *(nadia, arjun — confirmed)*
   - `/` has no link to `/lessons.html`.
   - `/exam.html`, `/student.html`, and `/teacher.html` have no link back to `/`.
   - **Screenshots:** `web-agent-testers/runs/nadia/001.png`, `020.png`, `021.png`, `022.png`; `web-agent-testers/runs/arjun/019.png`, `025.png`.

5. **Generic login validation message & register submit wrap** *(nadia, arjun — confirmed)*
   - `/` submitting short phone (`01012`) + 2-digit PIN shows a generic phone/email prompt without specifying 11-digit phone length or PIN error (`nadia/012.png`).
   - `/` register mode wraps lone `←` onto a second line in `"إنشاء الحساب والدخول لبروفايلي ←"`, and no back-to-login control sits above the fold (`arjun/014.png`).

6. **Exam entry fold & mixed Latin/Arabic strings (BiDi)** *(nadia, tom, arjun — confirmed)*
   - `/exam.html`: long notice box pushes registration form below the fold on mobile (`435 px` scroll on Galaxy S24), and mode toggle buttons wrap unevenly (1 line vs 2 lines).
   - Mixed raw English tokens in Arabic text: `(Do Not Disturb)` splits across lines on `320px` (`/exam.html`), `Google Chrome`/`Safari`, `(PIN)` (`/` and `/student.html`), and `0 XP ⚡` (`/lessons.html`).
   - **Screenshots:** `web-agent-testers/runs/tom/013.png`, `web-agent-testers/runs/arjun/017.png`.

7. **Tooling note (`web-agent-testers` v0.2.0):** `wat save` threw `Error: a11y.ts has no declaration Measure` when compiling traces containing `bug size`/`expect zoom`/`expect name` directives. All functional traces were saved cleanly; a11y measurements remain preserved in the persona reports and ringed screenshots.

## What Works Well

- Zero console errors, zero failed network requests, and zero horizontal scrolling across all 5 pages on Desktop Chrome (`1280×720`) and Galaxy S24 (`360×780`).
- Contrast passes comfortably on `/` even with increased contrast on: `6.28:1` (`#ffffff`/`#4f46e5` primary button, `#4f46e5`/`#ffffff` toggle) and `7.57:1` (`#475569`/`#ffffff` helper text).
- Accessible names on `/` login inputs and password toggle pass; `/student.html` and `/teacher.html` fit cleanly inside `320×568`.

## Saved Playwright Tests (`web-agent-testers/tests/`)

- `nadia-login-validation.spec.ts` — Empty login validation & opening signup form on `/`
- `nadia-lessons-browse.spec.ts` — Loads `/lessons.html` and checks main heading
- `nadia-portals-check.spec.ts` — Visits `/exam.html`, `/student.html`, `/teacher.html`
- `tom-login-validation.spec.ts` — iPhone SE empty login validation on `/`
- `tom-lessons-open.spec.ts` — Opens `/lessons.html` and attempts first unlocked lesson (`⚖️` timeout in WebKit)
- `tom-portal-pages.spec.ts` — iPhone SE layout check on `/exam.html`, `/student.html`, `/teacher.html`
- `arjun-login-register-switch.spec.ts` — Switches `/` from login to register mode
- `arjun-exam-student-pages.spec.ts` — Visits `/exam.html` and `/student.html` from `/`
- `arjun-lessons-teacher-pages.spec.ts` — Visits `/lessons.html` and `/teacher.html` from `/`
- `ines-login-firefox.spec.ts` — Firefox login PIN masking, visibility toggle & empty validation
- `ines-lessons-firefox.spec.ts` — Firefox signup PIN check, `/lessons.html`, and opening Lesson 1 (`⚖️`)
- `ines-exam-firefox.spec.ts` — Firefox `/exam.html` registration form inspection
