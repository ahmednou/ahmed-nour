# Question Filters & Expandable Details — Design

## Intent & Why

Students and teachers need a fast way to filter questions by **question type** (`mcq` vs `written`) and **outcome / solved status** (`flagged`, `correct`, `partial`, `wrong`, `unanswered`, `solved`, `unsolved`), plus an **expand/collapse** control on filtered question lists so they can scan many questions at once and expand any item to inspect the student's answer alongside the model answer.

## Architecture (Headless Logic for Future Brand Rebuild)

- All filter matching (`filterQuestionsUnified`, `isAnswerSolved`) lives in pure, framework-free functions inside `assets/core/exam-core.js` so a future visual/brand rebuild can swap HTML/CSS without re-implementing filter logic.
- **Teacher Review (`assets/teacher/review.js`):** Dual filter bar (`نوع السؤال` + `الحالة والنتيجة`) plus expandable/collapsible cards in list mode (with `توسيع الكل` / `طي الكل`).
- **Student Dashboard (`assets/exam/student-dash.js`):** Dual filter bar on confirmed exam breakdown (`نوع السؤال` + `النتيجة`: `صحيح` / `درجة جزئية` / `خطأ` / `لم يُحل`), with each question card defaulting to compact summary or expanded and toggling cleanly to reveal the student answer + model answer (or locked notice before `close_at`).
- **Active Exam (`exam.html` + `assets/exam/student.js`):** Filter pills above `#q-stepper` (`الكل`, `لم يُحل بعد`, `تم حله`, `اختيار من متعدد`, `مقالي`) dimming non-matching numbers while keeping direct navigation intact.
