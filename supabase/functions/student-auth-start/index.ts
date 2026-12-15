import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabase.ts';
import {
  normalizeEgyptPhone,
  computeEffectiveDeadline,
  isWithinAvailabilityWindow
} from '../_shared/exam-core.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const { exam_id, full_name, student_phone, guardian_phone } = await req.json();
    const cleanName = String(full_name ?? '').trim();
    const phone = normalizeEgyptPhone(student_phone);
    const guardian = normalizeEgyptPhone(guardian_phone);

    if (!exam_id || cleanName.length < 3 || !phone || !guardian) {
      return jsonResponse(
        { error: 'اكتب اسمك ثلاثياً ورقم هاتفك ورقم هاتف ولي الأمر بشكل صحيح.' },
        400
      );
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

    const { data: student, error: stuErr } = await admin
      .from('students')
      .upsert(
        {
          full_name: cleanName,
          student_phone: phone,
          guardian_phone: guardian,
          pin_code: '0000'
        },
        { onConflict: 'student_phone' }
      )
      .select('id, full_name, student_phone, guardian_phone')
      .single();

    if (stuErr) throw stuErr;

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
