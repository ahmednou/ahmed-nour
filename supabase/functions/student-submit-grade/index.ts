import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { encodeBase64 } from 'https://deno.land/std@0.224.0/encoding/base64.ts';
import { createCorsResponder } from '../_shared/cors.ts';
import { getAdminClient, verifyTeacherJwt } from '../_shared/supabase.ts';
import {
  getPacificDayKey,
  pickAvailableGeminiKeys,
  recordGeminiKeyUsage,
  markGeminiKeyExhaustedAndRollover
} from '../_shared/api-keys.ts';
import {
  partitionGradingBatches,
  buildGeminiGradingPrompt,
  parseGeminiJson,
  gradeMcqChoice,
  isValidAttemptPhotoPath
} from '../_shared/exam-core.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

async function gradeAttemptInBackground(attempt: Record<string, unknown>) {
  const admin = getAdminClient();
  const attemptId = String(attempt.id);

  try {
    const { data: questions } = await admin
      .from('questions')
      .select('*')
      .eq('exam_version_id', attempt.exam_version_id)
      .order('order_index');

    const { data: answers } = await admin
      .from('attempt_answers')
      .select('*')
      .eq('attempt_id', attemptId);

    const ansByQ = new Map((answers ?? []).map((a) => [a.question_id, a]));
    const itemsForAi = [];
    let totalScore = 0;

    for (const q of questions ?? []) {
      const a = ansByQ.get(q.id);
      const hasAnswer = Boolean(
        a && (a.selected_choice || Object.keys(a.template_values ?? {}).length > 0 || a.photo_path)
      );

      if (!hasAnswer) {
        await admin.from('attempt_answers').upsert(
          {
            attempt_id: attemptId,
            question_id: q.id,
            ai_score: 0,
            ai_feedback_ar: 'لم يتم حل السؤال.',
            ai_uncertain: false,
            ai_question_for_teacher: ''
          },
          { onConflict: 'attempt_id,question_id' }
        );
        continue;
      }

      if (q.question_type === 'mcq' && !a.photo_path) {
        const pts = Number(q.max_points) || 1;
        const mcqScore = gradeMcqChoice(a.selected_choice, q.correct_answer, pts);
        totalScore += mcqScore;
        await admin
          .from('attempt_answers')
          .update({
            ai_score: mcqScore,
            ai_feedback_ar: mcqScore === pts ? 'إجابة صحيحة.' : `إجابة غير صحيحة (الصحيح: ${q.correct_answer}).`,
            ai_uncertain: false,
            ai_question_for_teacher: '',
            teacher_score: mcqScore
          })
          .eq('attempt_id', attemptId)
          .eq('question_id', q.id);
        continue;
      }

      let photoBase64: string | null = null;
      if (a.photo_path) {
        const { data: blob } = await admin.storage.from('exam-uploads').download(a.photo_path);
        if (blob) photoBase64 = encodeBase64(new Uint8Array(await blob.arrayBuffer()));
      }

      itemsForAi.push({
        question_id: q.id,
        question_type: q.question_type,
        prompt_text: q.prompt_text,
        correct_answer: q.correct_answer,
        reference_steps: q.reference_steps,
        max_points: Number(q.max_points),
        student_choice: a.selected_choice,
        student_template_values: a.template_values,
        has_photo: Boolean(photoBase64),
        photoBase64
      });
    }

    const envGeminiKey = Deno.env.get('GEMINI_API_KEY');
    const geminiModel = Deno.env.get('GEMINI_MODEL') || 'gemini-4-hydrogen';
    const batches = partitionGradingBatches(itemsForAi, 3);
    const gradedById = new Map<string, Record<string, unknown>>();
    let geminiErrorNote = '';

    if (batches.length > 0) {
      const today = getPacificDayKey();
      const candidates = await pickAvailableGeminiKeys(admin, envGeminiKey);
      if (candidates.length === 0) {
        geminiErrorNote = 'انتهت الحصة اليومية لجميع مفاتيح الذكاء الاصطناعي المحفوظة.';
      } else {
        let keyIdx = 0;
        for (const batch of batches) {
          const textOnly = batch.map(({ photoBase64: _p, ...rest }) => rest);
          const parts: Array<Record<string, unknown>> = [{ text: buildGeminiGradingPrompt(textOnly) }];

          for (const item of batch) {
            if (item.photoBase64) {
              parts.push({ text: `صورة خطوات الطالب للسؤال ${item.question_id}:` });
              parts.push({ inlineData: { mimeType: 'image/jpeg', data: item.photoBase64 } });
            }
          }

          let batchDone = false;
          while (keyIdx < candidates.length && !batchDone) {
            const cur = candidates[keyIdx];
            const resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${cur.apiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ role: 'user', parts }],
                  generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
                })
              }
            );

            let payload: any = null;
            try {
              payload = await resp.json();
            } catch (_jsonErr) {
              geminiErrorNote = `HTTP ${resp.status} (${geminiModel}): Non-JSON response`;
              console.error('Gemini API non-JSON error:', geminiErrorNote);
              break;
            }
            if (!resp.ok) {
              const msg = String(payload?.error?.message ?? 'API error').slice(0, 120);
              const isQuota = resp.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg);
              const isDeadKey =
                resp.status === 401 ||
                resp.status === 403 ||
                /API_KEY_INVALID|API key not valid|leaked|PERMISSION_DENIED|suspended/i.test(msg);
              geminiErrorNote = `HTTP ${resp.status} (${geminiModel}): ${msg}`;
              console.error('Gemini API error:', geminiErrorNote);
              if (isQuota || isDeadKey) {
                const next = candidates[keyIdx + 1];
                await markGeminiKeyExhaustedAndRollover(
                  admin,
                  cur,
                  next,
                  today,
                  geminiErrorNote,
                  isDeadKey
                );
                keyIdx += 1;
                continue;
              }
              break;
            }

            geminiErrorNote = '';
            await recordGeminiKeyUsage(admin, cur, today);
            if (cur.id && cur.usedToday >= cur.dailyLimit && candidates[keyIdx + 1]) {
              const next = candidates[keyIdx + 1];
              await markGeminiKeyExhaustedAndRollover(admin, cur, next, today, 'Reached daily limit');
              keyIdx += 1;
            }

            const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{"results":[]}';
            const parsed = parseGeminiJson(rawText);
            if (parsed.results.length === 0) {
              geminiErrorNote = `Empty/unparsed JSON (${geminiModel})`;
            }
            for (const r of parsed.results) {
              if (r.question_id) gradedById.set(String(r.question_id), r);
            }
            batchDone = true;
          }
        }
      }
    }

    let anyUncertain = false;

    for (const item of itemsForAi) {
      const g = gradedById.get(item.question_id);
      const score = g ? Math.min(item.max_points, Math.max(0, Number(g.score) || 0)) : 0;
      const uncertain = g ? Boolean(g.uncertain) : true;
      const questionForTeacher = g
        ? String(g.question_for_teacher ?? '')
        : `تعذر إكمال التصحيح التلقائي لهذا السؤال${geminiErrorNote ? ` — ${geminiErrorNote}` : ' — يرجى المراجعة.'}`;
      const feedbackAr = g ? String(g.feedback_ar ?? '') : 'بانتظار مراجعة المعلم.';

      totalScore += score;
      if (uncertain) anyUncertain = true;

      await admin
        .from('attempt_answers')
        .update({
          ai_score: score,
          ai_feedback_ar: feedbackAr,
          ai_uncertain: uncertain,
          ai_question_for_teacher: questionForTeacher,
          teacher_score: score
        })
        .eq('attempt_id', attemptId)
        .eq('question_id', item.question_id);
    }

    await admin
      .from('exam_attempts')
      .update({
        status: 'awaiting_teacher',
        ai_total_score: totalScore,
        teacher_total_score: totalScore,
        has_uncertain_flags: anyUncertain
      })
      .eq('id', attemptId);
  } catch (err) {
    console.error('Background grading error:', err);
    await admin
      .from('exam_attempts')
      .update({ status: 'awaiting_teacher', has_uncertain_flags: true })
      .eq('id', attemptId);
  }
}

serve(async (req) => {
  const { corsHeaders, jsonResponse } = createCorsResponder(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json();

    if (body.action === 'regrade') {
      const auth = await verifyTeacherJwt(req);
      if (!auth.ok) return jsonResponse({ error: auth.error }, 401);

      const attemptId = String(body.attempt_id ?? '').trim();
      if (!attemptId) return jsonResponse({ error: 'attempt_id مطلوب.' }, 400);

      const { data: existingAttempt } = await auth.admin
        .from('exam_attempts')
        .select('*')
        .eq('id', attemptId)
        .maybeSingle();

      if (!existingAttempt) {
        return jsonResponse({ error: 'المحاولة غير موجودة.' }, 404);
      }
      if (existingAttempt.status === 'in_progress') {
        return jsonResponse({ error: 'لا يمكن إعادة تصحيح محاولة ما زالت قيد الحل.' }, 409);
      }

      const { error: upErr } = await auth.admin
        .from('exam_attempts')
        .update({ status: 'grading' })
        .eq('id', attemptId);
      if (upErr) throw upErr;

      const task = gradeAttemptInBackground({ ...existingAttempt, status: 'grading' });
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
        EdgeRuntime.waitUntil(task);
      } else {
        await task;
      }

      return jsonResponse({ ok: true, status: 'grading', attempt_id: attemptId });
    }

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
      return jsonResponse({ ok: true, already_submitted: true, status: attempt.status });
    }

    if (Array.isArray(body.answers) && body.answers.length > 0) {
      const { data: versionQuestions } = await admin
        .from('questions')
        .select('id')
        .eq('exam_version_id', attempt.exam_version_id);
      const validQuestionIds = new Set((versionQuestions ?? []).map((q: { id: string }) => q.id));
      const rowsToSave = [];
      for (const ans of body.answers) {
        const qid = String(ans?.question_id ?? '').trim();
        if (!validQuestionIds.has(qid)) continue;
        if (ans.photo_path != null && String(ans.photo_path).trim() !== '') {
          if (!isValidAttemptPhotoPath(ans.photo_path, attempt.exam_id, attempt.id)) {
            continue;
          }
        }
        rowsToSave.push({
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
      if (rowsToSave.length > 0) {
        const { error: upsertErr } = await admin
          .from('attempt_answers')
          .upsert(rowsToSave, { onConflict: 'attempt_id,question_id' });
        if (upsertErr) console.error('Final submit answers upsert error:', upsertErr);
      }
    }

    const { data: claimed, error: claimErr } = await admin
      .from('exam_attempts')
      .update({ status: 'grading', submitted_at: new Date().toISOString() })
      .eq('id', attempt.id)
      .eq('status', 'in_progress')
      .select('*')
      .maybeSingle();

    if (claimErr) throw claimErr;
    if (!claimed) {
      return jsonResponse({ ok: true, already_submitted: true, status: attempt.status });
    }

    const task = gradeAttemptInBackground(claimed);
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
      EdgeRuntime.waitUntil(task);
    } else {
      await task;
    }

    return jsonResponse({ ok: true, status: 'grading' });
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
