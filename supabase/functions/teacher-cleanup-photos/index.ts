import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createCorsResponder } from '../_shared/cors.ts';
import { verifyTeacherJwt } from '../_shared/supabase.ts';

async function listAllPaths(admin: ReturnType<typeof import('../_shared/supabase.ts').getAdminClient>, prefix: string) {
  const paths: string[] = [];
  const { data } = await admin.storage.from('exam-uploads').list(prefix, { limit: 1000 });
  for (const entry of data ?? []) {
    const full = `${prefix}/${entry.name}`;
    if (entry.id) paths.push(full);
    else paths.push(...(await listAllPaths(admin, full)));
  }
  return paths;
}

serve(async (req) => {
  const { corsHeaders, jsonResponse } = createCorsResponder(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const auth = await verifyTeacherJwt(req);
  if (!auth.ok) return jsonResponse({ error: auth.error }, 403);

  try {
    const { exam_id } = await req.json();
    if (!exam_id) return jsonResponse({ error: 'Missing exam_id' }, 400);

    const allPaths = await listAllPaths(auth.admin, String(exam_id));
    let deleted = 0;

    for (let i = 0; i < allPaths.length; i += 100) {
      const chunk = allPaths.slice(i, i + 100);
      const { error } = await auth.admin.storage.from('exam-uploads').remove(chunk);
      if (error) throw error;
      deleted += chunk.length;
    }

    await auth.admin
      .from('exams')
      .update({ photos_deleted_at: new Date().toISOString() })
      .eq('id', exam_id);

    return jsonResponse({ ok: true, deleted_count: deleted });
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
