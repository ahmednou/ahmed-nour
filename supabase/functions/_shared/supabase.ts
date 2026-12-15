import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export function getAdminClient() {
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function verifyTeacherJwt(req: Request) {
  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return { ok: false as const, error: 'Missing Authorization header' };

  const admin = getAdminClient();
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  const email = userData?.user?.email?.toLowerCase();
  if (userErr || !email) return { ok: false as const, error: 'Invalid user token' };

  const { data: allowed } = await admin
    .from('teacher_allowlist')
    .select('email')
    .ilike('email', email)
    .maybeSingle();

  if (!allowed) return { ok: false as const, error: 'Email not in teacher allowlist' };
  return { ok: true as const, admin, email };
}
