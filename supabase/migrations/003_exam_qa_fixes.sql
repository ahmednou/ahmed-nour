-- Exam QA local security & anti-cheat fixes (do NOT apply directly to production without review)

-- F1: Explicit defense-in-depth revoke of direct table access from anon
revoke all on all tables in schema public from anon;
