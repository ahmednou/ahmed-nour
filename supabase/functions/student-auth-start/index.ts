import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabase.ts';
import {
  normalizeEgyptPhone,
  validateStudentPin,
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
    if (mode === 'register' && (cleanName.length < 3 || !guardian)) {
      return jsonResponse({ error: 'اكتب اسمك ثلاثياً ورقم هاتف ولي الأمر بشكل صحيح.' }, 400);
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
        .select('id, full_name, student_phone, guardian_phone, pin_code')
        .eq('student_phone', phone)
        .maybeSingle();

      if (!found || found.pin_code !== pinCheck.pin) {
        return jsonResponse({ error: 'رقم الهاتف أو الكود السري (PIN) غير صحيح.' }, 401);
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
      saved_answers: savedAnswers ?? []
    });
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
