# Student Onboarding & Profile Personalization Design

**Date:** 2026-12-27
**Status:** Approved (Option A + 6 teacher review fixes)
**Owner:** أ/ أحمد نورالدين — بنيان الرياضيات

## 1. Intent & Why
Give students (`٤ب`–`٣ث`) a fast, friendly, Arabic RTL first-visit onboarding experience inside `student.html` that:
1. Lets them pick gender (`طالب`/`طالبة`) first so **every** subsequent word across the tour and dashboard uses the correct grammatical gender.
2. Shows a short, skippable 3-step flow (**Personalize first → 2 concise tour cards**) instead of a long form or 4 heavy cards.
3. Saves completion on the server (`students.onboarding_completed_at`) with `localStorage` fallback so **both new and existing students** see it once across devices, while anyone rushing to a live exam via `/e/?c=...` is never blocked.
4. Adds a **`🧭 جولة بالموقع`** replay button next to `🎨 هويتي` and `🎖️ الرتب`.
5. Gates the `991 ES` scientific calculator button and tour bullet strictly to `١ث`–`٣ث` (`1s`/`2s`/`3s`).
6. Replaces any student access to `lessons.html` on `student.html` with a calm locked wall button (`🔒 الدروس التفاعلية (قريباً)`).

## 2. Approved Fixes from Prototype Review (`scratch/student-onboarding-prototype.html`)
1. **No scroll jump:** Step 1 (and `🎨 هويتي`) render their DOM skeleton once and update only `.selected` classes, gendered labels, and the preview container in place — never resetting `scrollTop`.
2. **Skip saves gender:** Clicking `تخطي الآن` on Step 1 (or any step) saves the current `draft` (`gender`, `dream_id`, synced `avatar_icon` when `avatar_mode === 'icon'`) + `complete_onboarding: true` in 1 `update_profile` request so a girl who picks `طالبة` and skips is still addressed in feminine Arabic.
3. **Complete feminine Arabic copy:** Every sentence in `getOnboardingTourSteps('female', ...)` uses feminine phrasing (`حتى تكوني جاهزة`, `ابقي داخل صفحة الامتحان`, `افتحي`, `حافظي`, `يمكنكِ`).
4. **Minimal first-run personalization:** Step 1 shows **only** Gender → dual live preview (Hero Card + Honor Board row) → 9 Dreams (no avatar icons, no color swatches, no Honor Board privacy toggle on first visit — those remain inside `🎨 هويتي`).
5. **Gender above preview:** `👦 طالب` / `👧 طالبة` buttons sit at the very top of Step 1 above the live preview so choosing gender immediately updates everything beneath it.
6. **2 tour cards instead of 4:** Merged into **`الامتحان ودرجتك / ودرجتكِ`** (Step 2) and **`النقاط والأدوات`** (Step 3).

## 3. Data & Security Constraints
- Migration `supabase/migrations/012_student_onboarding.sql` adds nullable `onboarding_completed_at timestamptz` to `public.students` (nullable so existing and new students see onboarding once).
- RLS remains unchanged (`anon` = zero direct table access).
- `student-dashboard` Edge Function accepts `complete_onboarding: true` inside `action: 'update_profile'` and writes `onboarding_completed_at` in the same DB update, returning it in `student`.
- Client stores `bunyan_ob_done_v1:<normPhone>` in `localStorage` as an instant offline/slow-network fallback so a student is never trapped if offline.

## 4. Compatibility & Non-Goals
- Strictly ES2019-safe student JS (zero `?.`, `??`, `catch {}`, `.matchAll()`, `1_000`, `eval`).
- Zero `backdrop-filter`, zero external CDNs, `>= 44px` tap targets, Rock-Solid No-Break Rule, zero horizontal overflow at `320×568` and `360×800`.
- Does **not** touch `exam.html`, `/e/?c=...`, or `assets/exam-diagrams/**`.
- Local implementation only until explicit owner approval to push/deploy.
