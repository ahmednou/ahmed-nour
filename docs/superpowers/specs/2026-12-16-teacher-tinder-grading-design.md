# Teacher Per-Student Tinder-Style Grading — Design

## Intent & Why

Currently, `#tab-review` in `teacher.html` and `assets/teacher/review.js` renders all student attempts and all questions in one scrolling list with small text (`0.86rem`), small photo thumbnails (`260px`), and a tiny number input (`90px`). Grading one student feels cramped and tiring.

This redesign gives each student a dedicated, distraction-free grading view that presents **one large, readable question at a time** (Tinder-style) with big half-point score buttons.

## Goals & Non-Goals

- **Goals:**
  - Separate **Student Queue** screen and **Per-Student Grading View** inside `teacher.html`.
  - One-question-at-a-time card with large Arabic RTL typography, math BiDi isolation, and a large handwritten-solution photo (tap to zoom full-screen).
  - Big tappable half-point score buttons (`0`, `0.5`, `1`, ..., `max_points`) that save `teacher_score` immediately and advance to the next card.
  - Default deck shows **written + AI-flagged** questions (`ai_uncertain` or non-MCQ / photo answers) so auto-graded MCQs are skipped, with a toggle pill to show **All questions**.
  - Touch swipe + `السابق` / `التالي` navigation without altering scores, plus a final **Confirm & Next Student** card.
- **Non-Goals:**
  - No database migrations or Supabase Edge Function changes.
  - No separate `grade.html` root page.

## Approaches Considered

1. **Approach A — Focused Student Grading View inside `teacher.html` (Chosen):**
   Clicking a student in the queue switches `#tab-review` into a full-width grading view for that student (syncing `#attempt=<id>` in the URL hash for Back-button support). Reuses the active Supabase session with zero reload delay and makes moving to the next student instant.
2. **Approach B — Separate `grade.html?attempt=<uuid>` page (Rejected):**
   Duplicates Supabase auth/session initialization and forces a full network reload for every student.

## Key Design Details

- **Student Queue:** Shows each attempt for the selected exam with student name, version, status (`بانتظار الاعتماد` / `معتمد ✓`), flagged-question count, cheat-exit count, current total score, and an `ابدأ التصحيح` button.
- **Student Grading View:**
  - **Header bar:** `← رجوع للطلاب`, student name + version, live total score, progress (`2 / 6`), and deck filter pill (`المقالي وغير المؤكد` / `كل الأسئلة`).
  - **Question Card:** Large question number & `max_points`, large readable prompt, student choice/photo (click to open full-screen lightbox), AI feedback + `ai_question_for_teacher` callout, and a wrapping grid of big half-point buttons (`0` to `max_points` in `0.5` steps, highlighting the active score).
  - **Card Navigation:** Tapping a score button persists `attempt_answers.teacher_score`, updates the live total, and advances to the next card. Horizontal swipe or `السابق` / `التالي` moves between cards without changing scores.
  - **Final Confirm Card:** Shows total score and buttons to **تأكيد واعتماد الدرجة النهائية** (updates `exam_attempts.teacher_total_score`, `status = 'confirmed'`, `confirmed_at`) and **الطالب التالي →**.

## Left to the Builder

- Exact CSS card layout, swipe transition, and full-screen photo lightbox styling in `assets/exam/exam.css`.
- Graceful wrapping/fallback if a question ever has a large `max_points` (e.g., > 10).
