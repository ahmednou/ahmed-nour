# Exam Full-Month Calendar Picker — Short Design

**Date:** 2026-12-22  
**Target:** `teacher.html` → `assets/teacher/exams.js` + `assets/teacher/calendar-picker.js` + `assets/core/exam-core.js` + `assets/exam/exam.css`  
**Prototype:** `scratch/exam-calendar-prototype.html`

## Intent & Why

On mobile (Android Brave/Chrome), `<input type="datetime-local">` opens a 3-column scroll-wheel spinner where the teacher cannot see the full month grid, weekdays, or which days already have exams scheduled. Replacing it with a custom Arabic RTL full-month calendar picker lets the teacher pick open/close dates visually while seeing existing exam start and close dates for the same grade so they never double-book students.

## Goals & Non-Goals

- **Goals:**
  - Full-month Arabic RTL calendar grid (Saturday → Friday) with month navigation (`<`, `>`, `اليوم`).
  - **Unified open + close selection in one sheet:** Two interactive tabs at the top of the sheet (`موعد الفتح` and `موعد الإغلاق`) let the teacher pick and adjust both dates and 24-hour times in a single session without closing and reopening the calendar, with live range highlighting between the exam's own open and close days and inline validation (`close_at > open_at`).
  - Default grade filter locked to the exam being edited (e.g., `الصف الثالث الثانوي`), with a 1-tap toggle to `كل الصفوف`.
  - Visual day markers for **both** other exams' opening (`open_at`, mint `#D9F2D8` / `#16A34A`) and closing (`close_at`, blush `#F2D9DC` / `#DC2626`), plus muted slate (`#64748B`) for drafts (`مسودة`).
  - Tapping any day displays a compact agenda list of other exams opening/closing on that day (title, status badge, grade when viewing all grades, 24h open/close times).
  - Clean 24-hour time selector (`00`–`23` : `00`–`59`) with steppers and quick 24h presets (`09:00`, `14:00`, `18:00`, `20:00`, `23:59`) applied to whichever tab (`فتح` or `إغلاق`) is active.
  - **Conflict-safe day cells & warnings:** Selected `فتح`/`إغلاق` cells keep other exams' colored dots visible alongside the anchor label so same-day conflicts never disappear; selecting a day with another same-grade exam shows a clear amber conflict note; setting a window shorter than `duration_minutes` shows a non-blocking amber duration warning.
  - **Collapsible month summary:** A compact `<details>` / toggle row (`امتحانات هذا الشهر (N)`) lists all exams in the visible month (filtered by grade or all grades) with their open/close dates and 24h times so the teacher can inspect the month without accidentally moving their selected date.
  - Zero backend/DB changes (`state.exams` already has all exams in memory); zero external libraries; ES2019-safe pure calendar helpers in `assets/core/exam-core.js` with unit tests.
- **Non-Goals:**
  - Creating or deleting exams from the calendar.
  - Recurring exam series or drag-and-drop rescheduling.

## Approaches Considered

1. **Approach A — Mobile Bottom-Sheet Calendar Modal (Selected):**
   - Tapping `موعد الفتح` or `موعد الإغلاق النهائي` opens a rounded bottom-sheet on mobile (centered dialog on desktop) with full month grid, day agenda, and 24-hour time picker.
   - *Trade-off:* Uses a modal overlay, keeping exam cards clean and giving thumb-friendly tap targets on 360px phones.
2. **Approach B — Inline Collapsible Calendar Inside the Exam Card (Rejected):**
   - Renders the grid inside `.edit-time-panel`.
   - *Trade-off:* Cramped on 360px phones and pushes save buttons off-screen.

## Visual & Design Decisions (`friendly` + `frontend-design`)

- **Palette:** White sheet (`#FFFFFF`), soft slate border (`#E2E8F0`), deep charcoal text (`#111827`), selected day (`#1E293B` fill + `#FFFFFF` text), open-day marker (`#D9F2D8` soft mint + `#16A34A` dot), close-day marker (`#F2D9DC` soft blush + `#DC2626` dot), draft marker (`#F1F5F9` + `#64748B` dot), today ring (`#4F46E5`).
- **Accessibility & BiDi:** Full RTL layout, `aria-label` on month/day/time controls, keyboard `Escape` to close, `>= 42px` mobile touch targets, `math-ltr` isolation on all 24h times (`23:59`), and no-break rules everywhere.
- **Builder Calls (Defaults):**
  - Drafts shown with a muted grey dot (can be toggled or hidden if requested).
  - Current exam's own paired date (e.g., its `open_at` when picking `close_at`) gets a subtle dashed outline so the teacher can see the span without cluttering the month.
