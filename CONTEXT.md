# Project Context — Teacher Website & Learning Center Platform

## Vision & Scope

Arabic RTL mathematics learning center platform for **أ/ أحمد نورالدين**, designed to grow across all **9 Egyptian grade levels (`٤ب` through `٣ث`)** with interactive lessons, anti-cheat timed online exams, AI-assisted handwritten step grading, student grade history, and a teacher control dashboard.

## Hosting & Backend

- **Frontend:** Zero-build static HTML + CSS + ES Modules hosted on GitHub Pages (`https://ahmednou.github.io/ahmed-nour/`).
- **Root Pages & Short Aliases (keep at root for stable URLs):**
  - `index.html` — Interactive lessons path (`lessons/`)
  - `exam.html?exam=<uuid>` (and `e/?c=<code>`) — Mobile-first student exam runner
  - `student.html` (and `my/`) — Student personal dashboard
  - `teacher.html` (and `t/`) — Authenticated teacher dashboard (`teacher_allowlist` + Supabase Auth)
- **Supabase Project:** `Exams` (`vwllrylmwvazedvyakfz`, URL: `https://vwllrylmwvazedvyakfz.supabase.co`).
- **AI Grading Secret:** Google AI Studio via `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-4-hydrogen` inside Supabase Edge Function secrets (never in client code).

## Folder Map

```text
teacher_website/
├── AGENTS.md                       # First stop for any agent
├── CONTEXT.md                      # Architecture, URLs, backend map
├── SESSION_LOG.md                  # Rolling verified progress log (updated every 5–6 messages)
├── index.html                      # Interactive lessons home
├── exam.html                       # Student exam runner
├── teacher.html                    # Teacher dashboard
├── workflows/                      # Self-contained ICM workflow instructions
│   ├── 01-pdf-to-exam/             # PDF -> 5 versions + cropped diagrams + upload
│   │   ├── INSTRUCTIONS.md
│   │   └── inbox/                  # Drop raw PDFs here
│   ├── 02-blind-verify/            # Blind Playwright/Edge student test
│   │   └── INSTRUCTIONS.md
│   └── 03-deploy-supabase/         # Migrations, grants, Edge Function deploys
│       └── INSTRUCTIONS.md
├── assets/
│   ├── core/                       # Shared across student, teacher, and lessons
│   │   ├── config.js               # Public SUPABASE_URL + SUPABASE_ANON_KEY
│   │   ├── grades.js               # Canonical 9 grades (٤ب to ٣ث)
│   │   └── exam-core.js            # Pure tested helpers (phone, PIN, timer, batches, BiDi/JSON)
│   ├── exam/                       # Student exam UI & anti-cheat modules
│   │   ├── exam.css
│   │   ├── student.js
│   │   ├── canvas.js
│   │   └── camera.js
│   ├── teacher/                    # Teacher dashboard split by tab
│   │   ├── main.js
│   │   ├── students.js
│   │   ├── exams.js
│   │   ├── review.js
│   │   └── timings.js
│   ├── exam-diagrams/              # Cropped geometry PNGs served via GitHub Pages
│   └── app.js, components.js, style.css
├── lessons/                        # Interactive lesson pages
├── supabase/
│   ├── migrations/001_exam_system.sql
│   └── functions/
│       ├── _shared/{cors.ts,supabase.ts,exam-core.ts}
│       ├── student-auth-start/
│       ├── student-sync/
│       ├── student-submit-grade/
│       └── teacher-cleanup-photos/
└── tests/
    └── exam-core.test.mjs
```

## Database & Security Rules

- Row Level Security (RLS) is enabled on all 8 tables (`teacher_allowlist`, `students`, `exams`, `exam_versions`, `questions`, `exam_attempts`, `attempt_answers`, `attempt_events`).
- Public `anon` has **zero** direct table access; student pages talk only to `student-auth-start`, `student-sync`, and `student-submit-grade`.
- Cropped student photos (~150 KB JPEG) live in private Storage bucket `exam-uploads/<exam_id>/<attempt_id>/<question_id>.jpg`.

## Local Verification Commands

```powershell
node --test tests/exam-core.test.mjs
Get-ChildItem assets\core,assets\exam,assets\teacher -Filter *.js | ForEach-Object { node --check $_.FullName }
```
