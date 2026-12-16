# Workflow 03 — Deploy Supabase Changes & Edge Functions

Project Ref: `vwllrylmwvazedvyakfz` (`Exams`)

## Database Migrations

- Add numbered SQL files under `supabase/migrations/` (never overwrite `001_exam_system.sql`).
- Remember to explicitly include `grant` statements for both `authenticated` (gated by RLS `is_teacher()`) and `service_role` (used by Edge Functions).

## Edge Functions

Every function inside `supabase/functions/` must import shared helpers only from `../_shared/` (never from `assets/`).

Deploy commands (PowerShell, with `SUPABASE_ACCESS_TOKEN` set):

```powershell
npx --yes supabase functions deploy student-auth-start --project-ref vwllrylmwvazedvyakfz --no-verify-jwt --use-api --yes
npx --yes supabase functions deploy student-sync --project-ref vwllrylmwvazedvyakfz --no-verify-jwt --use-api --yes
npx --yes supabase functions deploy student-submit-grade --project-ref vwllrylmwvazedvyakfz --no-verify-jwt --use-api --yes
npx --yes supabase functions deploy teacher-cleanup-photos --project-ref vwllrylmwvazedvyakfz --use-api --yes
```

## Required Supabase Secrets

- `GEMINI_API_KEY` — Google AI Studio key
- `GEMINI_MODEL` — Currently `gemini-4-hydrogen`
