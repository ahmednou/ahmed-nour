import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabase.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json();
    const token = req.headers.get('x-session-token') || body.session_token;
    if (!token) return jsonResponse({ error: 'Missing session_token' }, 401);

    const admin = getAdminClient();
    const { data: attempt } = await admin
      .from('exam_attempts')
      .select('*')
      .eq('session_token', token)
      .maybeSingle();

    if (!attempt) {
      return jsonResponse(
        { code: 'SESSION_REPLACED', error: 'تم فتح الامتحان من جهاز آخر — تم إيقاف هذه الجلسة.' },
        401
      );
    }
    if (attempt.status !== 'in_progress') {
      return jsonResponse({ error: 'تم إغلاق هذا الامتحان بالفعل.' }, 409);
    }

    const deadlineMs = Date.parse(attempt.effective_deadline) + 10_000;
    if (Date.now() > deadlineMs) {
      return jsonResponse({ error: 'انتهى الوقت المحدد للامتحان.' }, 403);
    }

    if (body.action === 'upload_url') {
      const qid = String(body.question_id ?? '').trim();
      if (!qid) return jsonResponse({ error: 'Missing question_id' }, 400);
      const path = `${attempt.exam_id}/${attempt.id}/${qid}.jpg`;
      const { data, error } = await admin.storage
        .from('exam-uploads')
        .createSignedUploadUrl(path, { upsert: true });
      if (error) throw error;
      return jsonResponse({ path, signedUrl: data.signedUrl, token: data.token });
    }

    if (body.action === 'sync') {
      const answers = Array.isArray(body.answers) ? body.answers : [];
      for (const ans of answers) {
        await admin.from('attempt_answers').upsert(
          {
            attempt_id: attempt.id,
            question_id: ans.question_id,
            selected_choice: ans.selected_choice ?? null,
            template_values: ans.template_values ?? {},
            photo_path: ans.photo_path ?? null,
            first_opened_at: ans.first_opened_at ?? null,
            last_closed_at: ans.last_closed_at ?? null,
            total_seconds: Math.max(0, Math.round(Number(ans.total_seconds) || 0)),
            reopen_count: Math.max(0, Math.round(Number(ans.reopen_count) || 0))
          },
          { onConflict: 'attempt_id,question_id' }
        );
      }

      const events = Array.isArray(body.events) ? body.events : [];
      if (events.length > 0) {
        const rows = events.map((ev: Record<string, unknown>) => ({
          attempt_id: attempt.id,
          question_id: ev.question_id ?? null,
          event_type: ev.event_type,
          occurred_at: ev.occurred_at ?? new Date().toISOString(),
          duration_away_seconds: ev.duration_away_seconds ?? null
        }));
        await admin.from('attempt_events').insert(rows);

        const flaggedExits = events.filter(
          (ev: Record<string, unknown>) =>
            ev.event_type === 'tab_hidden' ||
            ev.event_type === 'window_blur' ||
            ev.event_type === 'rapid_exits'
        ).length;
        if (flaggedExits > 0) {
          await admin
            .from('exam_attempts')
            .update({ cheat_exit_count: (attempt.cheat_exit_count ?? 0) + flaggedExits })
            .eq('id', attempt.id);
        }
      }

      return jsonResponse({ ok: true, server_now: new Date().toISOString() });
    }

    return jsonResponse({ error: 'Unknown action' }, 400);
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
