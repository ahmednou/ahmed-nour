import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createCorsResponder } from '../_shared/cors.ts';
import { verifyTeacherJwt } from '../_shared/supabase.ts';
import { getPacificDayKey, listNormalizedTeacherKeys, maskApiKey } from '../_shared/api-keys.ts';

function sanitizeKeyRow(row: any) {
  return {
    id: row.id,
    label: row.label,
    key_hint: row.key_hint,
    added_by_email: row.added_by_email,
    daily_limit: Number(row.daily_limit ?? 20),
    used_today: Number(row.used_today ?? 0),
    usage_day: row.usage_day,
    is_active: Boolean(row.is_active),
    last_error: row.last_error ?? ''
  };
}

serve(async (req) => {
  const { corsHeaders, jsonResponse } = createCorsResponder(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const auth = await verifyTeacherJwt(req);
    if (!auth.ok) return jsonResponse({ error: auth.error }, 401);

    const body = await req.json();
    const action = String(body.action ?? 'list');
    const today = getPacificDayKey();

    if (action === 'add') {
      const label = String(body.label ?? '').trim();
      const apiKey = String(body.api_key ?? '').trim();
      const dailyLimit = Math.max(1, Math.min(10000, Number(body.daily_limit) || 20));
      if (!label) return jsonResponse({ error: 'اكتب اسماً أو وصفاً للمفتاح.' }, 400);
      if (apiKey.length < 20) return jsonResponse({ error: 'مفتاح Gemini API غير صالح.' }, 400);

      const existing = await listNormalizedTeacherKeys(auth.admin, today);
      const shouldActivate = existing.length === 0 || body.activate === true;
      if (shouldActivate && existing.length > 0) {
        await auth.admin.from('teacher_api_keys').update({ is_active: false }).neq('id', '00000000-0000-0000-0000-000000000000');
      }

      const { error: insErr } = await auth.admin.from('teacher_api_keys').insert({
        label,
        api_key: apiKey,
        key_hint: maskApiKey(apiKey),
        added_by_email: auth.email,
        daily_limit: dailyLimit,
        used_today: 0,
        usage_day: today,
        is_active: shouldActivate
      });
      if (insErr) throw insErr;
    } else if (action === 'activate') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'معرّف المفتاح مطلوب.' }, 400);
      await auth.admin.from('teacher_api_keys').update({ is_active: false }).neq('id', id);
      const { error: upErr } = await auth.admin.from('teacher_api_keys').update({ is_active: true }).eq('id', id);
      if (upErr) throw upErr;
    } else if (action === 'reset') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'معرّف المفتاح مطلوب.' }, 400);
      const { error: upErr } = await auth.admin
        .from('teacher_api_keys')
        .update({ used_today: 0, usage_day: today, last_error: '' })
        .eq('id', id);
      if (upErr) throw upErr;
    } else if (action === 'delete') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'معرّف المفتاح مطلوب.' }, 400);
      const { error: delErr } = await auth.admin.from('teacher_api_keys').delete().eq('id', id);
      if (delErr) throw delErr;
      const remaining = await listNormalizedTeacherKeys(auth.admin, today);
      if (remaining.length > 0 && !remaining.some((r: any) => r.is_active)) {
        await auth.admin.from('teacher_api_keys').update({ is_active: true }).eq('id', remaining[0].id);
      }
    }

    const keys = (await listNormalizedTeacherKeys(auth.admin, today)).map(sanitizeKeyRow);
    return jsonResponse({
      model: Deno.env.get('GEMINI_MODEL') || 'gemini-4-hydrogen',
      usage_day: today,
      keys
    });
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
