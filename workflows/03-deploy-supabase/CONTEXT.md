# 03-deploy-supabase — Deploy Migrations & Edge Functions

One job: safely apply numbered SQL migrations and deploy Edge Functions to the `Exams` Supabase project (`vwllrylmwvazedvyakfz`).

## Inputs
- Working (this run): New numbered SQL file in `../../supabase/migrations/` and/or edited Edge Functions in `../../supabase/functions/`
- Reference (every run): `INSTRUCTIONS.md`
- Reference (every run): `../../_shared/exam-authoring-rules.md`

Do NOT load: `../01-pdf-to-exam/`, `../02-blind-verify/`, or `docs/superpowers/` unless referencing a specific migration spec.

## Process
1. Verify any new SQL migration includes explicit `grant` statements for `authenticated` (gated by RLS `is_teacher()`) and `service_role`, and zero direct `anon` table access.
2. Verify Edge Functions import shared helpers only from `../_shared/` (never `assets/`).
3. Apply migrations (via Supabase MCP `apply_migration` or CLI) and deploy modified Edge Functions (`--no-verify-jwt` on student endpoints, JWT-verified on teacher endpoints).
4. Smoke-test every deployed Edge Function against live `https://vwllrylmwvazedvyakfz.supabase.co/functions/v1/<slug>`.

## Outputs
- Applied migration(s) on `vwllrylmwvazedvyakfz`
- `ACTIVE` Edge Function version(s)
- Verified deploy entry in `../../SESSION_LOG.md`

## Check
- Live HTTP smoke tests return expected status codes (`200` on valid `exam_meta`, `401` on unauthenticated `student-sync` / teacher endpoints, `400` on invalid `student-dashboard` payload) and `anon` REST queries remain blocked (`401`).
