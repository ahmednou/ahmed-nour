# Project Context — أ/ أحمد نورالدين — بنيان الرياضيات

## Vision & Scope

Arabic RTL mathematics learning platform for **أ/ أحمد نورالدين (`بنيان الرياضيات — كل مهارة تُبنى على أساس متين من ٤ب إلى ٣ث`)** across all **9 Egyptian grade levels (`٤ب` through `٣ث`)** with unified student/teacher login, anti-cheat timed online exams, AI-assisted handwritten step grading, focused `1ث–3ث` Casio fx-991ES PLUS scientific calculator, student gamified dashboard, interactive lessons, and a teacher control dashboard.

## Hosting & Backend

- **Frontend:** Zero-build static HTML + CSS + ES Modules hosted on GitHub Pages (`https://ahmednou.github.io/ahmed-nour/`).
- **Root Pages & Short Aliases (keep at root for stable live URLs):**
  - `index.html` — Unified student/teacher portal login
  - `exam.html?exam=<uuid>` (and `e/?c=<code>`) — Mobile-first student exam runner
  - `student.html` (and `my/`) — Student personal dashboard, history, gamification & Honor Board
  - `teacher.html` (and `t/`) — Authenticated teacher dashboard (`teacher_allowlist` + Supabase Auth)
  - `calc.html` — Standalone `1ث–3ث` 991 ES scientific calculator practice page
  - `lessons.html` — Interactive lessons directory (`lessons/`)
- **Supabase Project:** `Exams` (`vwllrylmwvazedvyakfz`, URL: `https://vwllrylmwvazedvyakfz.supabase.co`).
- **AI Grading Secret:** Google AI Studio keys rotated via `teacher_api_keys` table + `GEMINI_API_KEY` fallback and `GEMINI_MODEL=gemini-4-hydrogen` inside Supabase Edge Function secrets (never in client code).

## Folder Map

```text
teacher_website/
├── AGENTS.md                       # First stop & routing table for any agent
├── CONTEXT.md                      # Architecture, live URLs, folder map, DB & verification
├── SESSION_LOG.md                  # Rolling verified progress log (updated every 5–6 messages)
├── index.html, exam.html, student.html, teacher.html, calc.html, lessons.html
├── e/, my/, t/                     # Short-link redirects for WhatsApp sharing
├── _shared/                        # Factory reference rules shared across tasks
│   └── exam-authoring-rules.md     # RTL/BiDi, ES2019, security, URL stability & check gates
├── _archive/                       # Superseded docs kept for reference (never live)
│   └── SUPABASE_SETUP.md
├── .agents/rules/
│   └── exam-visual-standard.md     # Visual, typographic, BiDi & pre-publish exam QA rules
├── workflows/                      # Self-contained ICM workflow stages
│   ├── 01-pdf-to-exam/             # CONTEXT.md, INSTRUCTIONS.md, LESSONS_LEARNED.md, inbox/
│   ├── 02-blind-verify/            # CONTEXT.md, INSTRUCTIONS.md
│   └── 03-deploy-supabase/         # CONTEXT.md, INSTRUCTIONS.md
├── docs/
│   ├── _index.md                   # Catalog of all design specs & implementation plans
│   └── superpowers/{specs,plans}/
├── assets/
│   ├── core/                       # Shared across student, teacher, calculator & portal
│   │   ├── config.js               # Public SUPABASE_URL + SUPABASE_ANON_KEY
│   │   ├── grades.js               # Canonical 9 grades (٤ب to ٣ث)
│   │   ├── exam-core.js            # ES2019 pure helpers (auth, timer, BiDi, gamification, WhatsApp)
│   │   ├── math-html.js            # Shared /math-packet HTML/SVG renderer
│   │   ├── portal-login.js         # Unified index.html login/registration flow
│   │   ├── calc-engine.js          # ES2019 zero-eval 991 ES math engine
│   │   └── calc-ui.js              # Reusable Natural V.P.A.M. calculator widget
│   ├── exam/                       # Student exam runner & dashboard modules
│   │   ├── exam.css
│   │   ├── student.js
│   │   ├── student-dash.js
│   │   ├── canvas.js
│   │   └── camera.js
│   ├── teacher/                    # Teacher dashboard split by tab
│   │   ├── main.js
│   │   ├── students.js
│   │   ├── exams.js
│   │   ├── calendar-picker.js
│   │   ├── review.js
│   │   ├── timings.js
│   │   └── keys.js
│   ├── exam-diagrams/              # Live cropped geometry PNGs (never move — DB links depend on them)
│   ├── logo.png, logo-square.png, icon-192.png, favicon.png
│   └── app.js, components.js, style.css
├── lessons/                        # Interactive lesson pages
├── supabase/
│   ├── migrations/                 # 001_exam_system.sql .. 011_exam_calculator.sql
│   └── functions/
│       ├── _shared/                # cors.ts, supabase.ts, exam-core.ts, student-auth.ts, api-keys.ts
│       ├── student-auth-start/
│       ├── student-sync/
│       ├── student-submit-grade/
│       ├── student-dashboard/
│       ├── teacher-api-keys/
│       └── teacher-cleanup-photos/
├── tests/
│   ├── exam-core.test.mjs
│   ├── calc-engine.test.mjs
│   └── mobile-e2e/                 # Playwright 5-device E2E & chaos suite
└── web-agent-testers/              # External UX audit traces (runtime dirs gitignored)
```

## Database & Security Rules

- Row Level Security (RLS) is enabled on all tables (`teacher_allowlist`, `students`, `exams`, `exam_versions`, `questions`, `exam_attempts`, `attempt_answers`, `attempt_events`, `teacher_api_keys`).
- Public `anon` has **zero** direct table access; student pages talk only to Edge Functions (`student-auth-start`, `student-sync`, `student-submit-grade`, `student-dashboard`).
- Cropped student photos (~150 KB JPEG) live in private Storage bucket `exam-uploads/<exam_id>/<attempt_id>/<question_id>.jpg`.

## Local Verification Commands

```powershell
node --test tests/exam-core.test.mjs tests/calc-engine.test.mjs
Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }
npm run test:mobile
```
