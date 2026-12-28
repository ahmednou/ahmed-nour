import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createCorsResponder } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabase.ts';
import { verifyStudentCredentials } from '../_shared/student-auth.ts';
import {
  classifyAnswerOutcome,
  computeStudentGamification,
  formatHonorDisplayName,
  isModelAnswerUnlocked,
  normalizeEgyptPhone,
  sanitizeStudentProfilePatch,
  validateFullNameAr,
  validateStudentPin,
  validateStudentPhones
} from '../_shared/exam-core.ts';

const GRADE_CANONICAL: Record<string, string> = {
  '4p': '4p', '٤ب': '4p', 'الصف الرابع الابتدائي': '4p',
  '5p': '5p', '٥ب': '5p', 'الصف الخامس الابتدائي': '5p',
  '6p': '6p', '٦ب': '6p', 'الصف السادس الابتدائي': '6p',
  '1m': '1m', '١ع': '1m', 'الصف الأول الإعدادي': '1m',
  '2m': '2m', '٢ع': '2m', 'الصف الثاني الإعدادي': '2m',
  '3m': '3m', '٣ع': '3m', 'الصف الثالث الإعدادي': '3m',
  '1s': '1s', '١ث': '1s', 'الصف الأول الثانوي': '1s',
  '2s': '2s', '٢ث': '2s', 'الصف الثاني الثانوي': '2s',
  '3s': '3s', '٣ث': '3s', 'الصف الثالث الثانوي': '3s'
};

function normGrade(val: unknown): string {
  const s = String(val ?? '').trim();
  return GRADE_CANONICAL[s] ?? s;
}

serve(async (req) => {
  const { corsHeaders, jsonResponse } = createCorsResponder(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json();
    const admin = getAdminClient();
    let student: any = null;

    if (body.action === 'register') {
      const pinCheck = validateStudentPin(body.pin_code, body.pin_confirm);
      if (!pinCheck.ok) {
        return jsonResponse({ error: pinCheck.error }, 400);
      }
      const cleanName = String(body.full_name ?? '').trim().replace(/\s+/g, ' ');
      const gradeLevel = String(body.grade_level ?? '').trim();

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

      const { data: existingPhone } = await admin
        .from('students')
        .select('id')
        .eq('student_phone', phone)
        .maybeSingle();

      if (existingPhone) {
        return jsonResponse(
          { error: 'هذا الرقم مسجّل من قبل — سجّل الدخول برقم هاتفك والكود السري.' },
          409
        );
      }

      const { data: inserted, error: stuErr } = await admin
        .from('students')
        .insert({
          full_name: cleanName,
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
            { error: 'هذا الاسم أو الرقم مسجّل بالفعل لطالب آخر — سجّل الدخول برقم هاتفك والكود السري.' },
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

    if (body.action === 'update_grade') {
      const nextGrade = String(body.grade_level ?? '').trim();
      const { error: upErr } = await admin
        .from('students')
        .update({ grade_level: nextGrade })
        .eq('id', student.id);
      if (upErr) throw upErr;
      student = { ...student, grade_level: nextGrade };
    }

    if (body.action === 'update_profile') {
      const patch = sanitizeStudentProfilePatch(body.profile ?? body);
      const updatePayload: Record<string, unknown> = { ...patch };
      if (body.complete_onboarding === true) {
        updatePayload.onboarding_completed_at = new Date().toISOString();
      }
      if (Object.keys(updatePayload).length > 0) {
        const { error: profErr } = await admin
          .from('students')
          .update(updatePayload)
          .eq('id', student.id);
        if (profErr) throw profErr;
        student = { ...student, ...updatePayload };
      }
    }

    if (body.action === 'attempt_detail') {
      const targetAttemptId = String(body.attempt_id ?? '').trim();
      if (!targetAttemptId) {
        return jsonResponse({ error: 'معرّف المحاولة مطلوب.' }, 400);
      }
      const { data: att } = await admin
        .from('exam_attempts')
        .select('id, exam_id, exam_version_id, status, exam:exams(id, close_at)')
        .eq('id', targetAttemptId)
        .eq('student_id', student.id)
        .maybeSingle();
      if (!att) {
        return jsonResponse({ error: 'المحاولة غير موجودة.' }, 404);
      }
      if (att.status !== 'confirmed') {
        return jsonResponse({ ok: true, attempt_id: att.id, model_answers_unlocked: false, items: [] });
      }
      const detailNowIso = new Date().toISOString();
      const unlocked = isModelAnswerUnlocked(detailNowIso, (att as any).exam?.close_at);
      const [{ data: qsData }, { data: ansData }] = await Promise.all([
        att.exam_version_id
          ? admin
              .from('questions')
              .select('id, order_index, question_type, prompt_text, diagram_url, max_points, correct_answer, reference_steps')
              .eq('exam_version_id', att.exam_version_id)
              .order('order_index')
          : Promise.resolve({ data: [] }),
        admin
          .from('attempt_answers')
          .select('question_id, selected_choice, template_values, photo_path, ai_score, teacher_score, teacher_note, teacher_audio_path, ai_feedback_ar')
          .eq('attempt_id', att.id)
      ]);
      const storagePaths = new Set<string>();
      const ansMap = new Map<string, any>();
      for (const a of ansData ?? []) {
        ansMap.set(a.question_id, a);
        if (a?.photo_path && String(a.photo_path).trim()) storagePaths.add(String(a.photo_path).trim());
        if (a?.teacher_audio_path && String(a.teacher_audio_path).trim()) storagePaths.add(String(a.teacher_audio_path).trim());
      }
      const signedMap = new Map<string, string>();
      const pathArr = [...storagePaths];
      if (pathArr.length > 0) {
        const { data: signedList } = await admin.storage.from('exam-uploads').createSignedUrls(pathArr, 3600);
        for (const item of signedList ?? []) {
          if (item?.path && item?.signedUrl) signedMap.set(item.path, item.signedUrl);
        }
      }
      const items = (qsData ?? []).map((q: any) => {
        const ans = ansMap.get(q.id);
        const maxPoints = Number(q.max_points ?? 1);
        const earnedScore = ans ? Number(ans.teacher_score ?? ans.ai_score ?? 0) : 0;
        const photoPath = ans?.photo_path ? String(ans.photo_path).trim() : '';
        const audioPath = ans?.teacher_audio_path ? String(ans.teacher_audio_path).trim() : '';
        return {
          order_index: q.order_index,
          question_type: q.question_type,
          prompt_text: q.prompt_text,
          diagram_url: q.diagram_url ?? null,
          max_points: maxPoints,
          selected_choice: ans?.selected_choice ?? null,
          template_values: ans?.template_values ?? {},
          photo_preview_url: photoPath ? (signedMap.get(photoPath) ?? null) : null,
          earned_score: earnedScore,
          outcome: classifyAnswerOutcome(earnedScore, maxPoints),
          teacher_note: ans?.teacher_note ?? '',
          teacher_audio_url: audioPath ? (signedMap.get(audioPath) ?? null) : null,
          correct_answer: unlocked ? q.correct_answer : null,
          reference_steps: unlocked ? q.reference_steps ?? '' : null,
          ai_feedback_ar: unlocked ? ans?.ai_feedback_ar ?? '' : null
        };
      });
      return jsonResponse({ ok: true, attempt_id: att.id, model_answers_unlocked: unlocked, items });
    }

    const { data: profileRow, error: profileRowErr } = await admin
      .from('students')
      .select('gender, dream_id, avatar_mode, avatar_icon, avatar_bg_id, hide_from_honor_board, onboarding_completed_at')
      .eq('id', student.id)
      .maybeSingle();
    if (profileRowErr) throw profileRowErr;

    const studentProfile = {
      gender: profileRow?.gender === 'female' ? 'female' : 'male',
      dream_id: profileRow?.dream_id ?? 'doctor',
      avatar_mode: profileRow?.avatar_mode === 'icon' ? 'icon' : 'initials',
      avatar_icon: profileRow?.avatar_icon ?? '🩺',
      avatar_bg_id: profileRow?.avatar_bg_id ?? 'navy',
      hide_from_honor_board: Boolean(profileRow?.hide_from_honor_board),
      onboarding_completed_at: profileRow?.onboarding_completed_at ?? null
    };

    const nowIso = new Date().toISOString();
    const nowMs = Date.parse(nowIso);

    const [{ data: grants }, { data: attempts }, { data: openExams }] = await Promise.all([
      admin
        .from('exam_retake_grants')
        .select('exam_id, expires_at, exam:exams(id, short_code, title, grade_level, is_published)')
        .eq('student_id', student.id)
        .gt('expires_at', nowIso),
      admin
        .from('exam_attempts')
        .select('id, exam_id, exam_version_id, status, started_at, effective_deadline, submitted_at, confirmed_at, teacher_total_score, cheat_exit_count, teacher_star, excused_cheat, honor_revoked, exam:exams(id, short_code, title, grade_level, open_at, close_at, honor_board_enabled)')
        .eq('student_id', student.id)
        .order('started_at', { ascending: false }),
      admin
        .from('exams')
        .select('id, short_code, title, grade_level, duration_minutes, open_at, close_at')
        .eq('is_published', true)
        .lte('open_at', nowIso)
        .gt('close_at', nowIso)
        .order('open_at', { ascending: false })
    ]);

    const retakeGrants = (grants ?? [])
      .filter((g: any) => g.exam && g.exam.is_published !== false)
      .map((g: any) => ({
        exam_id: g.exam_id,
        short_code: g.exam.short_code ?? '',
        title: g.exam.title,
        grade_level: g.exam.grade_level ?? '',
        expires_at: g.expires_at
      }));

    const takenOrRetakeIds = new Set<string>([
      ...(attempts ?? []).map((a: any) => a.exam_id),
      ...retakeGrants.map((g: any) => g.exam_id)
    ]);
    const stuGrade = normGrade(student.grade_level);
    const availableExams = (openExams ?? [])
      .filter((ex: any) => {
        if (takenOrRetakeIds.has(ex.id)) return false;
        if (!stuGrade) return true;
        const exGrade = normGrade(ex.grade_level);
        return !exGrade || exGrade === stuGrade;
      })
      .map((ex: any) => ({
        id: ex.id,
        short_code: ex.short_code ?? '',
        title: ex.title,
        grade_level: ex.grade_level ?? '',
        duration_minutes: ex.duration_minutes,
        close_at: ex.close_at
      }));

    const summaryOnly = body.summary_only === true;
    const attemptList = attempts ?? [];
    const versionIds = [...new Set(attemptList.map((a: any) => a.exam_version_id).filter(Boolean))];
    const confirmedAttemptIds = attemptList
      .filter((a: any) => a.status === 'confirmed')
      .map((a: any) => a.id);

    const [{ data: allQuestions }, { data: allAnswers }] = await Promise.all([
      versionIds.length > 0
        ? admin
            .from('questions')
            .select(
              summaryOnly
                ? 'exam_version_id, max_points'
                : 'id, exam_version_id, order_index, question_type, prompt_text, diagram_url, max_points, correct_answer, reference_steps'
            )
            .in('exam_version_id', versionIds)
            .order(summaryOnly ? 'exam_version_id' : 'order_index')
        : Promise.resolve({ data: [] }),
      !summaryOnly && confirmedAttemptIds.length > 0
        ? admin
            .from('attempt_answers')
            .select('attempt_id, question_id, selected_choice, template_values, photo_path, ai_score, teacher_score, teacher_note, teacher_audio_path, ai_feedback_ar')
            .in('attempt_id', confirmedAttemptIds)
        : Promise.resolve({ data: [] })
    ]);

    const questionsByVersion = new Map<string, any[]>();
    for (const q of allQuestions ?? []) {
      const list = questionsByVersion.get(q.exam_version_id) ?? [];
      list.push(q);
      questionsByVersion.set(q.exam_version_id, list);
    }

    const answersByAttempt = new Map<string, Map<string, any>>();
    for (const a of allAnswers ?? []) {
      const qMap = answersByAttempt.get(a.attempt_id) ?? new Map<string, any>();
      qMap.set(a.question_id, a);
      answersByAttempt.set(a.attempt_id, qMap);
    }

    const allStoragePathsSet = new Set<string>();
    if (!summaryOnly) {
      for (const a of allAnswers ?? []) {
        if (a?.photo_path && String(a.photo_path).trim()) {
          allStoragePathsSet.add(String(a.photo_path).trim());
        }
        if (a?.teacher_audio_path && String(a.teacher_audio_path).trim()) {
          allStoragePathsSet.add(String(a.teacher_audio_path).trim());
        }
      }
    }
    const allStoragePaths = [...allStoragePathsSet];
    const signedUrlMap = new Map<string, string>();
    if (allStoragePaths.length > 0) {
      const { data: signedList } = await admin.storage
        .from('exam-uploads')
        .createSignedUrls(allStoragePaths, 3600);
      for (const item of signedList ?? []) {
        if (item?.path && item?.signedUrl) {
          signedUrlMap.set(item.path, item.signedUrl);
        }
      }
    }

    const formattedAttempts = attemptList.map((att: any) => {
      const qs = questionsByVersion.get(att.exam_version_id) ?? [];
      const maxTotalScore = Math.round(
        qs.reduce((sum, q) => sum + Number(q.max_points ?? 1), 0) * 100
      ) / 100;
      const isConfirmed = att.status === 'confirmed';
      const unlocked = isModelAnswerUnlocked(nowIso, att.exam?.close_at);

      let items: any[] = [];
      if (isConfirmed && !summaryOnly) {
        const ansMap = answersByAttempt.get(att.id) ?? new Map<string, any>();
        items = qs.map((q: any) => {
          const ans = ansMap.get(q.id);
          const maxPoints = Number(q.max_points ?? 1);
          const earnedScore = ans ? Number(ans.teacher_score ?? ans.ai_score ?? 0) : 0;
          const photoPath = ans?.photo_path ? String(ans.photo_path).trim() : '';
          const audioPath = ans?.teacher_audio_path ? String(ans.teacher_audio_path).trim() : '';
          const photo_preview_url = photoPath ? (signedUrlMap.get(photoPath) ?? null) : null;
          const teacher_audio_url = audioPath ? (signedUrlMap.get(audioPath) ?? null) : null;
          return {
            order_index: q.order_index,
            question_type: q.question_type,
            prompt_text: q.prompt_text,
            diagram_url: q.diagram_url ?? null,
            max_points: maxPoints,
            selected_choice: ans?.selected_choice ?? null,
            template_values: ans?.template_values ?? {},
            photo_preview_url,
            earned_score: earnedScore,
            outcome: classifyAnswerOutcome(earnedScore, maxPoints),
            teacher_note: ans?.teacher_note ?? '',
            teacher_audio_url,
            correct_answer: unlocked ? q.correct_answer : null,
            reference_steps: unlocked ? q.reference_steps ?? '' : null,
            ai_feedback_ar: unlocked ? ans?.ai_feedback_ar ?? '' : null
          };
        });
      }

      return {
        attempt_id: att.id,
        exam_id: att.exam_id,
        status: att.status,
        started_at: att.started_at,
        effective_deadline: att.effective_deadline ?? null,
        submitted_at: att.submitted_at,
        confirmed_at: att.confirmed_at,
        exam: att.exam ?? { id: att.exam_id, title: '', grade_level: '', open_at: null, close_at: null },
        total_score: isConfirmed ? att.teacher_total_score : null,
        max_total_score: maxTotalScore,
        cheat_exit_count: Math.max(0, Math.floor(Number(att.cheat_exit_count) || 0)),
        teacher_star: Boolean(att.teacher_star),
        excused_cheat: Boolean(att.excused_cheat),
        honor_revoked: Boolean(att.honor_revoked),
        model_answers_unlocked: unlocked,
        items_loaded: summaryOnly ? !isConfirmed : true,
        items
      };
    });

    const gamification = computeStudentGamification(formattedAttempts, nowMs);

    // Rolling 30-day Grade Honor Board (Top 5 only, privacy-safe, server-computed)
    let honorBoard: any[] = [];
    if (stuGrade) {
      const windowStartIso = new Date(nowMs - 30 * 86_400_000).toISOString();
      const { data: gradeStudents } = await admin
        .from('students')
        .select('id, full_name, grade_level, gender, dream_id, avatar_mode, avatar_icon, avatar_bg_id, hide_from_honor_board')
        .eq('hide_from_honor_board', false);

      const peers = (gradeStudents ?? []).filter((s: any) => normGrade(s.grade_level) === stuGrade);
      const peerIds = peers.map((s: any) => s.id);
      if (peerIds.length > 0) {
        const { data: peerAttempts } = await admin
          .from('exam_attempts')
          .select('id, student_id, exam_id, exam_version_id, status, started_at, submitted_at, confirmed_at, teacher_total_score, cheat_exit_count, teacher_star, excused_cheat, honor_revoked, exam:exams(honor_board_enabled)')
          .in('student_id', peerIds)
          .eq('status', 'confirmed')
          .gte('confirmed_at', windowStartIso);

        const eligibleAttempts = (peerAttempts ?? []).filter(
          (a: any) => !a.exam || a.exam.honor_board_enabled !== false
        );
        const peerVersionIds = [...new Set(eligibleAttempts.map((a: any) => a.exam_version_id).filter(Boolean))];
        const maxByVersion = new Map<string, number>();
        if (peerVersionIds.length > 0) {
          const { data: vqs } = await admin
            .from('questions')
            .select('exam_version_id, max_points')
            .in('exam_version_id', peerVersionIds);
          for (const q of vqs ?? []) {
            maxByVersion.set(q.exam_version_id, (maxByVersion.get(q.exam_version_id) ?? 0) + Number(q.max_points ?? 1));
          }
        }

        const attemptsByStu = new Map<string, any[]>();
        for (const pa of eligibleAttempts) {
          const list = attemptsByStu.get(pa.student_id) ?? [];
          list.push({
            ...pa,
            max_total_score: maxByVersion.get(pa.exam_version_id) ?? 0
          });
          attemptsByStu.set(pa.student_id, list);
        }

        const rankedPeers: any[] = [];
        for (const peer of peers) {
          const stats = computeStudentGamification(attemptsByStu.get(peer.id) ?? [], nowMs);
          if (stats.honorWindowXp <= 0 || !stats.cleanShieldActive) continue;
          rankedPeers.push({
            display_name: formatHonorDisplayName(peer.full_name),
            gender: peer.gender === 'female' ? 'female' : 'male',
            dream_id: peer.dream_id ?? 'doctor',
            avatar_mode: peer.avatar_mode === 'icon' ? 'icon' : 'initials',
            avatar_icon: peer.avatar_icon ?? '🩺',
            avatar_bg_id: peer.avatar_bg_id ?? 'navy',
            xp: stats.honorWindowXp,
            lifetime_xp: stats.lifetimeXp,
            streak: stats.streak,
            is_me: peer.id === student.id
          });
        }
        rankedPeers.sort((a, b) => b.xp - a.xp);
        honorBoard = rankedPeers.slice(0, 5);
      }
    }

    return jsonResponse({
      server_now: nowIso,
      student: {
        id: student.id,
        full_name: student.full_name,
        student_phone: student.student_phone,
        grade_level: student.grade_level ?? '',
        gender: studentProfile.gender,
        dream_id: studentProfile.dream_id,
        avatar_mode: studentProfile.avatar_mode,
        avatar_icon: studentProfile.avatar_icon,
        avatar_bg_id: studentProfile.avatar_bg_id,
        hide_from_honor_board: studentProfile.hide_from_honor_board,
        onboarding_completed_at: studentProfile.onboarding_completed_at
      },
      gamification,
      honor_board: honorBoard,
      retake_grants: retakeGrants,
      available_exams: availableExams,
      attempts: formattedAttempts
    });
  } catch (err) {
    return jsonResponse({ error: String((err as Error)?.message ?? err) }, 500);
  }
});
