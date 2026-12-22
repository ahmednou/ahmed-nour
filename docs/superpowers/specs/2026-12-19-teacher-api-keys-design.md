# Multi-Teacher Gemini API Key Manager & Auto-Rollover — Design

## Intent & Why

With `GEMINI_MODEL=gemini-4-hydrogen` (20 requests/day per API key), a single shared key exhausts quickly when multiple students submit exams or when multiple teachers share the platform. Teachers need a self-service tab in `teacher.html` to save multiple Gemini API keys (labeled by teacher/purpose), see daily usage counters (`used / limit`), switch the active key, and have `student-submit-grade` automatically roll over to another saved key with remaining quota when the active key reaches its limit or returns `429`.

## Goals & Non-Goals

- **Goals:**
  - New **🔑 مفاتيح الذكاء الاصطناعي** tab in `teacher.html` (`assets/teacher/keys.js`) matching `teacher-api-keys-prototype.html`.
  - Server-side `teacher_api_keys` table + `teacher-api-keys` Edge Function (`verifyTeacherJwt`) so raw API keys are never returned to the browser after saving (UI receives masked `AIzaSy•••XXXX`, label, owner email, `used_today`, `daily_limit`, `is_active`, and `last_error`).
  - Pacific-Day (`America/Los_Angeles`) daily quota reset matching `PDF_Question_Cropper_Studio` (`daily_limit` default `20`).
  - Automatic rollover in `student-submit-grade`: if the active key is at `used_today >= daily_limit` or returns HTTP `429` (`RESOURCE_EXHAUSTED`), atomically mark it exhausted for the day and roll over to the next saved key with remaining quota, promoting it to active; fall back to `Deno.env.get('GEMINI_API_KEY')` only if no `teacher_api_keys` rows exist or if all saved keys are exhausted and env key differs.
- **Non-Goals:**
  - Never expose raw keys in `teacher_api_keys` client queries (`anon` and `authenticated` have zero direct table access — all teacher reads/writes go through `teacher-api-keys` Edge Function using `verifyTeacherJwt`).
  - No changes to student exam UI or `student-dashboard`.

## Detailed Design

### 1. Migration (`supabase/migrations/005_teacher_api_keys.sql`)

- Table `public.teacher_api_keys`:
  - `id uuid primary key default gen_random_uuid()`
  - `label text not null`
  - `api_key text not null`
  - `key_hint text not null` (e.g. `AIzaSy•••XXXX`)
  - `added_by_email text not null`
  - `daily_limit int not null default 20 check (daily_limit > 0)`
  - `used_today int not null default 0 check (used_today >= 0)`
  - `usage_day text not null default ''` (`YYYY-MM-DD` in `America/Los_Angeles`)
  - `is_active boolean not null default false`
  - `last_error text not null default ''`
  - `created_at timestamptz not null default now()`
- Enable RLS with **no** `anon` or `authenticated` policies (only `service_role` inside Edge Functions reads/writes raw `api_key`), and explicitly `revoke all on public.teacher_api_keys from anon, authenticated;`.

### 2. `teacher-api-keys` Edge Function (`supabase/functions/teacher-api-keys/index.ts`)

- Verifies `verifyTeacherJwt(req)`.
- Normalizes `used_today` to `0` on read whenever `usage_day !== pacificDayKey(now)`.
- Actions (`POST { action, ... }`):
  - `list`: returns `{ model: Deno.env.get('GEMINI_MODEL') || 'gemini-4-hydrogen', usage_day, keys: [...] }` (masked `key_hint`, never raw `api_key`).
  - `add`: validates `label` and `api_key` (trimmed, length >= 20), computes `key_hint`, inserts row (activating automatically if it is the first key).
  - `activate`: sets `is_active = true` on `id` and `false` on others.
  - `reset`: sets `used_today = 0`, `usage_day = currentPacificDay`, `last_error = ''`.
  - `delete`: deletes row by `id`; if it was active, activates the newest remaining key.

### 3. `student-submit-grade` Key Selection & Auto-Rollover

- Helper in `supabase/functions/_shared/api-keys.ts`:
  - `pickAvailableGeminiKeys(admin, now)`: resets stale `usage_day` counters in memory/DB, orders `[activeKey with remaining quota, ...other keys with remaining quota]`, appends `Deno.env.get('GEMINI_API_KEY')` as final fallback if not already in the list.
  - On each Gemini `fetch`: increments `used_today` on the used key (`usage_day = pacificDayKey(now)`).
  - If response status is `429` or `RESOURCE_EXHAUSTED`, marks that key's `used_today = daily_limit`, records `last_error`, activates the next available key (`is_active = true`), and retries the batch seamlessly on the next key.
