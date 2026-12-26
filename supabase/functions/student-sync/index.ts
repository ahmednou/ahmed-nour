import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createCorsResponder } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabase.ts';
import { isValidAttemptPhotoPath } from '../_shared/exam-core.ts';

serve(async (req) => {
  const { corsHeaders, jsonResponse } = createCorsResponder(req);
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
      const { data: qRow } = await admin
        .from('questions')
        .select('id')
        .eq('id', qid)
        .eq('exam_version_id', attempt.exam_version_id)
        .maybeSingle();
      if (!qRow) {
        return jsonResponse({ error: 'السؤال غير تابع لهذه المحاولة.' }, 403);
      }
      const path = `${attempt.exam_id}/${attempt.id}/${qid}.jpg`;
      if (!isValidAttemptPhotoPath(path, attempt.exam_id, attempt.id)) {
        return jsonResponse({ error: 'مسار الصورة غير صالح.' }, 403);
      }
      const { data, error } = await admin.storage
        .from('exam-uploads')
        .createSignedUploadUrl(path, { upsert: true });
      if (error) throw error;
      return jsonResponse({ path, signedUrl: data.signedUrl, token: data.token });
    }

    if (body.action === 'sync') {
      const answers = Array.isArray(body.answers) ? body.answers : [];
      const events = Array.isArray(body.events) ? body.events : [];
      const CHEAT_EVENTS = new Set([
        'tab_hidden',
        'tab_visible',
        'window_blur',
        'rapid_exits',
        'warning_shown',
        'session_resume',
        'fullscreen_exit',
        'split_screen',
        'copy_paste',
        'screenshot_key',
        'devtools_key',
        'auto_submit_cheat'
      ]);

      const validRows = [];
      if (answers.length > 0) {
        const { data: versionQuestions } = await admin
          .from('questions')
          .select('id')
          .eq('exam_version_id', attempt.exam_version_id);
        const validQuestionIds = new Set((versionQuestions ?? []).map((q: { id: string }) => q.id));

        for (const ans of answers) {
          const qid = String(ans.question_id ?? '').trim();
          if (!validQuestionIds.has(qid)) continue;
          if (ans.photo_path != null && String(ans.photo_path).trim() !== '') {
            if (!isValidAttemptPhotoPath(ans.photo_path, attempt.exam_id, attempt.id)) {
              return jsonResponse({ error: 'مسار صورة غير مصرح به لهذه المحاولة.' }, 403);
            }
          }
          validRows.push({
            attempt_id: attempt.id,
            question_id: qid,
            selected_choice: ans.selected_choice ?? null,
            template_values: ans.template_values ?? {},
            photo_path: ans.photo_path ?? null,
            first_opened_at: ans.first_opened_at ?? null,
            last_closed_at: ans.last_closed_at ?? null,
            total_seconds: Math.max(0, Math.round(Number(ans.total_seconds) || 0)),
            reopen_count: Math.max(0, Math.round(Number(ans.reopen_count) || 0))
          });
        }
      }

      const rawEventRows = events.map((ev: Record<string, unknown>) => ({
        attempt_id: attempt.id,
        question_id: ev.question_id ?? null,
        event_type: ev.event_type,
        occurred_at: ev.occurred_at ?? new Date().toISOString(),
        duration_away_seconds: ev.duration_away_seconds ?? null
      }));

      const makeEventKey = (ev: { event_type: unknown; occurred_at: unknown; question_id: unknown }) =>
        `${String(ev.event_type ?? '')}|${String(ev.occurred_at ?? '')}|${String(ev.question_id ?? '')}`;

      const seenBatch = new Set<string>();
      const dedupedBatch = rawEventRows.filter((ev) => {
        const key = makeEventKey(ev);
        if (seenBatch.has(key)) return false;
        seenBatch.add(key);
        return true;
      });

      let eventRows = dedupedBatch;
      if (dedupedBatch.length > 0) {
        const occurredList = [...new Set(dedupedBatch.map((ev) => String(ev.occurred_at)))];
        const { data: existingEvents } = await admin
          .from('attempt_events')
          .select('event_type, occurred_at, question_id')
          .eq('attempt_id', attempt.id)
          .in('occurred_at', occurredList);
        if (existingEvents && existingEvents.length > 0) {
          const existingKeys = new Set(existingEvents.map((ev: any) => makeEventKey(ev)));
          eventRows = dedupedBatch.filter((ev) => !existingKeys.has(makeEventKey(ev)));
        }
      }

      const dbTasks: Array<PromiseLike<any>> = [];
      if (validRows.length > 0) {
        dbTasks.push(
          admin.from('attempt_answers').upsert(validRows, { onConflict: 'attempt_id,question_id' })
        );
      }
      if (eventRows.length > 0) {
        dbTasks.push(admin.from('attempt_events').insert(eventRows));
      }
      const results = await Promise.all(dbTasks);
      for (const r of results) {
        if (r?.error) throw r.error;
      }

      let cheatExitCount = attempt.cheat_exit_count ?? 0;
      const hasCheatEvent = eventRows.some((ev) => CHEAT_EVENTS.has(String(ev.event_type ?? '')));
      if (hasCheatEvent) {
        const { data: syncedCount, error: syncErr } = await admin.rpc('sync_attempt_cheat_count', {
          p_attempt_id: attempt.id
        });
        if (!syncErr && typeof syncedCount === 'number') {
          cheatExitCount = syncedCount;
        }
      }

      const { data: examMeta } = await admin
        .from('exams')
        .select('max_cheat_exits, allow_calculator')
        .eq('id', attempt.exam_id)
        .maybeSingle();
      const maxCheatExits = Math.max(0, Number(examMeta?.max_cheat_exits ?? 0));
      const forceSubmit = maxCheatExits > 0 && cheatExitCount >= maxCheatExits;

      return jsonResponse({
        ok: true,
        server_now: new Date().toISOString(),
        cheat_exit_count: cheatExitCount,
        max_cheat_exits: maxCheatExits,
        allow_calculator: Boolean(examMeta?.allow_calculator),
        force_submit: forceSubmit
      });
    }

    return jsonResponse({ error: 'Unknown action' }, 400);
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
