import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createCorsResponder } from '../_shared/cors.ts';
import { getAdminClient, verifyTeacherJwt } from '../_shared/supabase.ts';
import { verifyStudentCredentials } from '../_shared/student-auth.ts';
import {
  normalizeEgyptPhone,
  validateStudentPin,
  validateStudentPhones,
  validateFullNameAr,
  computeEffectiveDeadline,
  isWithinAvailabilityWindow,
  normalizeExamShortCode
} from '../_shared/exam-core.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveExamRow(client: any, rawId: string, rawCode: string) {
  const cols = 'id, short_code, title, grade_level, duration_minutes, max_cheat_exits, allow_calculator, open_at, close_at, is_published';
  if (rawId && UUID_RE.test(rawId)) {
    const { data } = await client.from('exams').select(cols).eq('id', rawId).maybeSingle();
    return data;
  }
  const code = normalizeExamShortCode(rawCode || rawId);
  if (!code) return null;
  const { data } = await client.from('exams').select(cols).ilike('short_code', code).maybeSingle();
  return data;
}

serve(async (req) => {
  const { corsHeaders, jsonResponse } = createCorsResponder(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json();
    const rawExamId = String(body.exam_id ?? '').trim();
    const rawExamCode = String(body.exam_code ?? '').trim();
    if (!rawExamId && !rawExamCode) {
      return jsonResponse({ error: 'معرّف أو كود الامتحان غير موجود.' }, 400);
    }

    const nowIso = new Date().toISOString();

    if (body.action === 'exam_meta') {
      const admin = getAdminClient();
      const exam = await resolveExamRow(admin, rawExamId, rawExamCode);
      if (!exam || !exam.is_published) {
        return jsonResponse({ error: 'هذا الامتحان غير متاح حالياً.' }, 404);
      }
      const { data: firstVer } = await admin
        .from('exam_versions')
        .select('id')
        .eq('exam_id', exam.id)
        .order('version_number')
        .limit(1)
        .maybeSingle();
      let questionCount = 0;
      if (firstVer?.id) {
        const { count } = await admin
          .from('questions')
          .select('id', { count: 'exact', head: true })
          .eq('exam_version_id', firstVer.id);
        questionCount = Number(count ?? 0);
      }
      return jsonResponse({
        ok: true,
        exam: {
          id: exam.id,
          title: exam.title,
          grade_level: exam.grade_level,
          duration_minutes: exam.duration_minutes,
          max_cheat_exits: Number(exam.max_cheat_exits ?? 0),
          allow_calculator: Boolean(exam.allow_calculator),
          question_count: questionCount,
          open_at: exam.open_at,
          close_at: exam.close_at
        }
      });
    }

    if (body.teacher_preview === true) {
      const auth = await verifyTeacherJwt(req);
      if (!auth.ok) return jsonResponse({ error: auth.error }, 401);

      const exam = await resolveExamRow(auth.admin, rawExamId, rawExamCode);
      if (!exam) return jsonResponse({ error: 'الامتحان غير موجود.' }, 404);

      const { data: versions } = await auth.admin
        .from('exam_versions')
        .select('id, version_number')
        .eq('exam_id', exam.id)
        .order('version_number');

      if (!versions || versions.length === 0) {
        return jsonResponse({ error: 'لا توجد نسخ متاحة لهذا الامتحان.' }, 404);
      }

      const reqVer = Number(body.version_number);
      const picked = versions.find((v: any) => v.version_number === reqVer) ?? versions[0];

      const { data: questions } = await auth.admin
        .from('questions')
        .select('id, order_index, question_type, prompt_text, diagram_url, choices, answer_template, require_photo, max_points')
        .eq('exam_version_id', picked.id)
        .order('order_index');

      return jsonResponse({
        preview_mode: true,
        server_now: nowIso,
        student: { full_name: `معاينة المعلم (نسخة ${picked.version_number})`, student_phone: auth.email },
        exam: {
          id: exam.id,
          title: exam.title,
          grade_level: exam.grade_level,
          duration_minutes: exam.duration_minutes,
          max_cheat_exits: Number(exam.max_cheat_exits ?? 0),
          allow_calculator: Boolean(exam.allow_calculator),
          open_at: exam.open_at,
          close_at: exam.close_at
        },
        attempt: {
          id: 'teacher-preview',
          session_token: 'teacher-preview',
          started_at: nowIso,
          effective_deadline: computeEffectiveDeadline(nowIso, exam.duration_minutes, null),
          status: 'in_progress',
          cheat_exit_count: 0,
          teacher_total_score: null
        },
        questions: questions ?? [],
        saved_answers: []
      });
    }

    const mode = body.mode === 'register' ? 'register' : 'login';
    const admin = getAdminClient();
    const exam = await resolveExamRow(admin, rawExamId, rawExamCode);

    if (!exam || !exam.is_published) {
      return jsonResponse({ error: 'هذا الامتحان غير متاح حالياً.' }, 404);
    }
    const exam_id = exam.id;

    let student = null;

    if (mode === 'register') {
      const pinCheck = validateStudentPin(body.pin_code, body.pin_confirm);
      if (!pinCheck.ok) {
        return jsonResponse({ error: pinCheck.error }, 400);
      }

      const cleanName = String(body.full_name ?? '').trim();
      const gradeLevel = String(body.grade_level ?? '').trim() || String(exam.grade_level ?? '');

      if (!validateFullNameAr(cleanName)) {
        return jsonResponse({ error: 'اكتب الاسم ثلاثياً على الأقل (٣ كلمات صحيحة).' }, 400);
      }

      const phoneCheck = validateStudentPhones({
        studentPhone: body.student_phone,
        guardianPhone: body.guardian_phone,
        usesGuardianPhone: body.uses_guardian_phone === true
      });
      if (!phoneCheck.ok || !phoneCheck.studentPhone || !phoneCheck.guardianPhone) {
        return jsonResponse({ error: phoneCheck.error }, 400);
      }
      const phone = phoneCheck.studentPhone;
      const guardian = phoneCheck.guardianPhone;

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
          full_name: cleanName.replace(/\s+/g, ' '),
          student_phone: phone,
          guardian_phone: guardian,
          grade_level: gradeLevel,
          pin_code: pinCheck.pin
        })
        .select('id, full_name, student_phone, guardian_phone, grade_level')
        .single();

      if (stuErr) {
        if (stuErr.code === '23505') {
          return jsonResponse(
            { error: 'هذا الاسم أو الرقم مسجّل بالفعل لطالب آخر — اختر (طالب مسجّل من قبل) وادخل برقم هاتفك والكود السري.' },
            409
          );
        }
        throw stuErr;
      }
      student = inserted;
    } else {
      const authRes = await verifyStudentCredentials(admin, body.student_phone, body.pin_code);
      if (!authRes.ok) {
        return jsonResponse({ error: authRes.error }, authRes.status);
      }
      student = authRes.student;
    }

    let { data: attempt } = await admin
      .from('exam_attempts')
      .select('*')
      .eq('exam_id', exam_id)
      .eq('student_id', student.id)
      .maybeSingle();

    if (!attempt) {
      const { data: retakeGrant } = await admin
        .from('exam_retake_grants')
        .select('id, expires_at')
        .eq('exam_id', exam_id)
        .eq('student_id', student.id)
        .gt('expires_at', nowIso)
        .maybeSingle();

      const inWindow = isWithinAvailabilityWindow(nowIso, exam.open_at, exam.close_at);
      if (!inWindow && !retakeGrant) {
        return jsonResponse({ error: 'الامتحان مغلق حالياً خارج الموعد المحدد.' }, 403);
      }

      const [{ data: versions }, { count }] = await Promise.all([
        admin
          .from('exam_versions')
          .select('id, version_number')
          .eq('exam_id', exam_id)
          .order('version_number'),
        admin
          .from('exam_attempts')
          .select('id', { count: 'exact', head: true })
          .eq('exam_id', exam_id)
      ]);

      if (!versions || versions.length === 0) {
        return jsonResponse({ error: 'لا توجد نسخ متاحة لهذا الامتحان.' }, 500);
      }

      const picked = versions[(count ?? 0) % versions.length];
      const effectiveClose =
        retakeGrant && Date.parse(retakeGrant.expires_at) > Date.parse(exam.close_at)
          ? retakeGrant.expires_at
          : exam.close_at;
      const effectiveDeadline = computeEffectiveDeadline(nowIso, exam.duration_minutes, effectiveClose);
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

      if (retakeGrant) {
        await admin.from('exam_retake_grants').delete().eq('id', retakeGrant.id);
      }
    } else if (attempt.status === 'in_progress') {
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

    const [{ data: questions }, { data: savedAnswers }] = await Promise.all([
      admin
        .from('questions')
        .select('id, order_index, question_type, prompt_text, diagram_url, choices, answer_template, require_photo, max_points')
        .eq('exam_version_id', attempt.exam_version_id)
        .order('order_index'),
      admin
        .from('attempt_answers')
        .select('question_id, selected_choice, template_values, photo_path, total_seconds, reopen_count, teacher_score, teacher_note')
        .eq('attempt_id', attempt.id)
    ]);

    const photoPaths = (savedAnswers ?? [])
      .map((row: any) => row.photo_path)
      .filter((p: any): p is string => Boolean(p && String(p).trim()));

    const signedUrlMap = new Map<string, string>();
    if (photoPaths.length > 0) {
      const { data: signedList } = await admin.storage
        .from('exam-uploads')
        .createSignedUrls(photoPaths, 7200);
      for (const item of signedList ?? []) {
        if (item?.path && item?.signedUrl) {
          signedUrlMap.set(item.path, item.signedUrl);
        }
      }
    }

    const enrichedSavedAnswers = (savedAnswers ?? []).map((row: any) => ({
      ...row,
      photo_preview_url: row.photo_path ? (signedUrlMap.get(row.photo_path) ?? null) : null
    }));

    return jsonResponse({
      preview_mode: false,
      server_now: nowIso,
      student: {
        full_name: student.full_name,
        student_phone: student.student_phone,
        grade_level: student.grade_level ?? ''
      },
      exam: {
        id: exam.id,
        title: exam.title,
        grade_level: exam.grade_level,
        duration_minutes: exam.duration_minutes,
        max_cheat_exits: Number(exam.max_cheat_exits ?? 0),
        allow_calculator: Boolean(exam.allow_calculator),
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
