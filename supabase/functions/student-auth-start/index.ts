import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabase.ts';
import {
  normalizeEgyptPhone,
  validateStudentPin,
  validateFullNameAr,
  computeEffectiveDeadline,
  isWithinAvailabilityWindow
} from '../_shared/exam-core.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json();
    const mode = body.mode === 'register' ? 'register' : 'login';
    const exam_id = String(body.exam_id ?? '').trim();
    const phone = normalizeEgyptPhone(body.student_phone);

    if (!exam_id || !phone) {
      return jsonResponse({ error: 'اكتب رقم هاتف مصري صحيح.' }, 400);
    }

    const pinCheck =
      mode === 'register'
        ? validateStudentPin(body.pin_code, body.pin_confirm)
        : validateStudentPin(body.pin_code);

    if (!pinCheck.ok) {
      return jsonResponse({ error: pinCheck.error }, 400);
    }

    const cleanName = String(body.full_name ?? '').trim();
    const guardian = mode === 'register' ? normalizeEgyptPhone(body.guardian_phone) : null;
    if (mode === 'register') {
      if (!validateFullNameAr(cleanName)) {
        return jsonResponse({ error: 'اكتب الاسم ثلاثياً على الأقل (٣ كلمات صحيحة).' }, 400);
      }
      if (!guardian) {
        return jsonResponse({ error: 'اكتب رقم هاتف ولي الأمر المصري بشكل صحيح.' }, 400);
      }
      if (guardian === phone) {
        return jsonResponse({ error: 'رقم ولي الأمر يجب أن يكون مختلفاً عن رقم الطالب.' }, 400);
      }
    }

    const admin = getAdminClient();
    const { data: exam } = await admin
      .from('exams')
      .select('id, title, grade_level, duration_minutes, open_at, close_at, is_published')
      .eq('id', exam_id)
      .maybeSingle();

    if (!exam || !exam.is_published) {
      return jsonResponse({ error: 'هذا الامتحان غير متاح حالياً.' }, 404);
    }

    let student = null;

    if (mode === 'register') {
      const { data: existing } = await admin
        .from('students')
        .select('id')
        .eq('student_phone', phone)
        .maybeSingle();

      if (existing) {
        return jsonResponse(
          { error: 'هذا الرقم مسجّل من قبل — اختر (طالب مسجّل من قبل) وادخل برقم هاتفك والكود السري.' },
          409
        );
      }

      const { data: inserted, error: stuErr } = await admin
        .from('students')
        .insert({
          full_name: cleanName,
          student_phone: phone,
          guardian_phone: guardian,
          pin_code: pinCheck.pin
        })
        .select('id, full_name, student_phone, guardian_phone')
        .single();

      if (stuErr) throw stuErr;
      student = inserted;
    } else {
      const { data: found } = await admin
        .from('students')
        .select('id, full_name, student_phone, guardian_phone, pin_code, pin_failed_attempts, pin_locked_until')
        .eq('student_phone', phone)
        .maybeSingle();

      if (!found) {
        return jsonResponse({ error: 'رقم الهاتف أو الكود السري (PIN) غير صحيح.' }, 401);
      }

      if (found.pin_locked_until && Date.parse(found.pin_locked_until) > Date.now()) {
        return jsonResponse(
          { error: 'تم إيقاف المحاولة مؤقتاً لمدة ٥ دقائق بسبب تكرار الكود الخطأ.' },
          429
        );
      }

      if (found.pin_code !== pinCheck.pin) {
        const nextFails = (found.pin_failed_attempts ?? 0) + 1;
        const lockUntil = nextFails >= 5 ? new Date(Date.now() + 5 * 60_000).toISOString() : null;
        await admin
          .from('students')
          .update({ pin_failed_attempts: nextFails, pin_locked_until: lockUntil })
          .eq('id', found.id);
        return jsonResponse({ error: 'رقم الهاتف أو الكود السري (PIN) غير صحيح.' }, 401);
      }

      if ((found.pin_failed_attempts ?? 0) > 0 || found.pin_locked_until) {
        await admin
          .from('students')
          .update({ pin_failed_attempts: 0, pin_locked_until: null })
          .eq('id', found.id);
      }
      student = found;
    }

    const nowIso = new Date().toISOString();
    let { data: attempt } = await admin
      .from('exam_attempts')
      .select('*')
      .eq('exam_id', exam_id)
      .eq('student_id', student.id)
      .maybeSingle();

    if (!attempt) {
      if (!isWithinAvailabilityWindow(nowIso, exam.open_at, exam.close_at)) {
        return jsonResponse({ error: 'الامتحان مغلق حالياً خارج الموعد المحدد.' }, 403);
      }

      const { data: versions } = await admin
        .from('exam_versions')
        .select('id, version_number')
        .eq('exam_id', exam_id)
        .order('version_number');

      if (!versions || versions.length === 0) {
        return jsonResponse({ error: 'لا توجد نسخ متاحة لهذا الامتحان.' }, 500);
      }

      const { count } = await admin
        .from('exam_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('exam_id', exam_id);

      const picked = versions[(count ?? 0) % versions.length];
      const effectiveDeadline = computeEffectiveDeadline(nowIso, exam.duration_minutes, exam.close_at);
      const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';

      const { data: created, error: insertErr } = await admin
        .from('exam_attempts')
        .insert({
          exam_id,
          exam_version_id: picked.id,
          student_id: student.id,
          started_at: nowIso,
          effective_deadline: effectiveDeadline,
          client_ip: clientIp
        })
        .select('*')
        .single();

      if (insertErr) throw insertErr;
      attempt = created;
    } else if (attempt.status === 'in_progress') {
      // Rotate session_token on resume so any older open session/device is kicked out without counting a violation
      const newToken = crypto.randomUUID();
      const { data: rotated, error: rotErr } = await admin
        .from('exam_attempts')
        .update({ session_token: newToken })
        .eq('id', attempt.id)
        .select('*')
        .single();
      if (rotErr) throw rotErr;
      attempt = rotated;

      await admin.from('attempt_events').insert({
        attempt_id: attempt.id,
        event_type: 'session_resume',
        occurred_at: nowIso
      });

      const { data: syncedCount } = await admin.rpc('sync_attempt_cheat_count', {
        p_attempt_id: attempt.id
      });
      if (typeof syncedCount === 'number') {
        attempt.cheat_exit_count = syncedCount;
      }
    }

    const { data: questions } = await admin
      .from('questions')
      .select('id, order_index, question_type, prompt_text, diagram_url, choices, answer_template, require_photo, max_points')
      .eq('exam_version_id', attempt.exam_version_id)
      .order('order_index');

    const { data: savedAnswers } = await admin
      .from('attempt_answers')
      .select('question_id, selected_choice, template_values, photo_path, total_seconds, reopen_count, teacher_score, teacher_note')
      .eq('attempt_id', attempt.id);

    const enrichedSavedAnswers = await Promise.all(
      (savedAnswers ?? []).map(async (row) => {
        let photo_preview_url: string | null = null;
        if (row.photo_path) {
          const { data } = await admin.storage
            .from('exam-uploads')
            .createSignedUrl(row.photo_path, 7200);
          photo_preview_url = data?.signedUrl ?? null;
        }
        return { ...row, photo_preview_url };
      })
    );

    return jsonResponse({
      server_now: nowIso,
      student: { full_name: student.full_name, student_phone: student.student_phone },
      exam: {
        id: exam.id,
        title: exam.title,
        grade_level: exam.grade_level,
        duration_minutes: exam.duration_minutes,
        open_at: exam.open_at,
        close_at: exam.close_at
      },
      attempt: {
        id: attempt.id,
        session_token: attempt.session_token,
        started_at: attempt.started_at,
        effective_deadline: attempt.effective_deadline,
        status: attempt.status,
        cheat_exit_count: attempt.cheat_exit_count,
        teacher_total_score: attempt.status === 'confirmed' ? attempt.teacher_total_score : null
      },
      questions: questions ?? [],
      saved_answers: enrichedSavedAnswers
    });
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
