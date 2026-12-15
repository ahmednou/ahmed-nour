import { EXAM_CONFIG, DEMO_DATA } from './exam-config.js';
import { normalizeEgyptPhone, formatDurationAr } from './exam-core.js';

let supabase = null;
const state = {
  students: [],
  exams: [],
  attempts: [],
  selectedExamId: null
};

const el = (id) => document.getElementById(id);

let authInitialized = false;

async function handleSignedInUser(user) {
  if (!user || authInitialized) return;
  const { data: allowed, error } = await supabase
    .from('teacher_allowlist')
    .select('email')
    .ilike('email', user.email)
    .maybeSingle();

  if (error) {
    el('auth-error').textContent = `خطأ في التحقق من الصلاحية: ${error.message}`;
    return;
  }

  if (!allowed) {
    el('auth-error').textContent = 'هذا الحساب غير مصرح له بالدخول للوحة المعلم.';
    await supabase.auth.signOut();
    return;
  }

  authInitialized = true;
  el('teacher-email').textContent = user.email;
  el('gate-login').classList.add('hidden');
  el('btn-logout').classList.remove('hidden');
  el('dash-main').classList.remove('hidden');
  await refreshAll();
}

async function initAuth() {
  if (EXAM_CONFIG.DEMO_MODE) {
    el('gate-login').classList.add('hidden');
    el('dash-main').classList.remove('hidden');
    el('demo-dash-note').classList.remove('hidden');
    el('teacher-email').textContent = 'معاينة محلية (Demo)';
    loadDemoState();
    return;
  }

  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  supabase = createClient(EXAM_CONFIG.SUPABASE_URL, EXAM_CONFIG.SUPABASE_ANON_KEY);

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) handleSignedInUser(session.user);
  });

  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) await handleSignedInUser(session.user);
}

el('btn-pass-login').onclick = async () => {
  if (!supabase) return;
  el('auth-error').textContent = '';
  el('auth-info').textContent = '';
  const email = el('inp-teacher-email').value.trim().toLowerCase();
  const password = el('inp-teacher-pass').value;
  if (!email || !password) {
    el('auth-error').textContent = 'اكتب البريد الإلكتروني وكلمة المرور.';
    return;
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    el('auth-error').textContent = error.message;
  } else if (data?.user) {
    await handleSignedInUser(data.user);
  }
};

el('btn-magic').onclick = async () => {
  if (!supabase) return;
  el('auth-error').textContent = '';
  el('auth-info').textContent = '';
  const email = el('inp-teacher-email').value.trim().toLowerCase();
  if (!email) {
    el('auth-error').textContent = 'اكتب بريدك الإلكتروني أولاً.';
    return;
  }
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.href.split('#')[0] }
  });
  if (error) {
    el('auth-error').textContent = error.message;
  } else {
    el('auth-info').textContent = 'تم إرسال رابط الدخول إلى بريدك — افتح Gmail واضغط على الرابط للدخول مباشرة.';
  }
};

el('btn-google').onclick = async () => {
  if (!supabase) return;
  await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.href.split('#')[0] }
  });
};

el('btn-logout').onclick = async () => {
  if (supabase) await supabase.auth.signOut();
  window.location.reload();
};

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    ['students', 'exams', 'review', 'timings'].forEach((name) => {
      el(`tab-${name}`).classList.toggle('hidden', btn.dataset.tab !== name);
    });
  };
});

function loadDemoState() {
  state.students = [...DEMO_DATA.students];
  state.exams = [DEMO_DATA.exam];
  state.selectedExamId = DEMO_DATA.exam.id;
  state.attempts = [
    {
      id: 'demo-att-1',
      exam_id: DEMO_DATA.exam.id,
      version_number: 2,
      status: 'awaiting_teacher',
      ai_total_score: 9,
      teacher_total_score: 9,
      has_uncertain_flags: true,
      cheat_exit_count: 1,
      student: DEMO_DATA.students[0],
      answers: [
        {
          id: 'da-1',
          question_id: 'q-demo-1',
          prompt: DEMO_DATA.questions[0].prompt_text,
          selected_choice: '٥',
          ai_score: 2,
          teacher_score: 2,
          max_points: 2,
          ai_uncertain: false,
          ai_feedback_ar: 'إجابة صحيحة.',
          ai_question_for_teacher: '',
          first_opened_at: new Date(Date.now() - 900_000).toISOString(),
          last_closed_at: new Date(Date.now() - 820_000).toISOString(),
          total_seconds: 80,
          reopen_count: 0
        },
        {
          id: 'da-2',
          question_id: 'q-demo-2',
          prompt: DEMO_DATA.questions[1].prompt_text,
          template_values: { m: '3', c: '-1' },
          ai_score: 3,
          teacher_score: 3,
          max_points: 5,
          ai_uncertain: true,
          ai_feedback_ar: 'الناتج النهائي صحيح لكن خطوات الميل غير واضحة في الصورة.',
          ai_question_for_teacher: 'هل تُحتسب الدرجة الكاملة رغم عدم وضوح السطر الأول في خط اليد؟',
          first_opened_at: new Date(Date.now() - 820_000).toISOString(),
          last_closed_at: new Date(Date.now() - 500_000).toISOString(),
          total_seconds: 320,
          reopen_count: 2
        }
      ],
      events: [
        {
          occurred_at: new Date(Date.now() - 700_000).toISOString(),
          event_type: 'tab_hidden',
          question_order: 2,
          duration_away_seconds: 14
        }
      ]
    }
  ];
  renderStudents();
  renderExams();
  populateReviewSelectors();
}

async function refreshAll() {
  const [{ data: students }, { data: exams }] = await Promise.all([
    supabase.from('students').select('*').order('created_at', { ascending: false }),
    supabase.from('exams').select('*').order('created_at', { ascending: false })
  ]);
  state.students = students ?? [];
  state.exams = exams ?? [];
  if (!state.selectedExamId && state.exams[0]) state.selectedExamId = state.exams[0].id;
  renderStudents();
  renderExams();
  await loadAttemptsForExam(state.selectedExamId);
}

async function loadAttemptsForExam(examId) {
  state.selectedExamId = examId;
  if (EXAM_CONFIG.DEMO_MODE || !examId) return populateReviewSelectors();

  const { data: attempts } = await supabase
    .from('exam_attempts')
    .select(`
      *,
      student:students(full_name, student_phone, guardian_phone),
      version:exam_versions(version_number),
      answers:attempt_answers(*, question:questions(order_index, prompt_text, max_points)),
      events:attempt_events(*, question:questions(order_index))
    `)
    .eq('exam_id', examId)
    .order('started_at', { ascending: false });

  state.attempts = (attempts ?? []).map((a) => ({
    ...a,
    version_number: a.version?.version_number ?? '-',
    answers: (a.answers ?? [])
      .map((x) => ({
        ...x,
        prompt: x.question?.prompt_text ?? '',
        order_index: x.question?.order_index ?? 0,
        max_points: Number(x.question?.max_points ?? 1)
      }))
      .sort((x, y) => x.order_index - y.order_index),
    events: (a.events ?? [])
      .map((ev) => ({ ...ev, question_order: ev.question?.order_index ?? '-' }))
      .sort((x, y) => Date.parse(x.occurred_at) - Date.parse(y.occurred_at))
  }));
  populateReviewSelectors();
}

function renderStudents() {
  const q = el('stu-search').value.trim();
  const tbody = el('stu-tbody');
  tbody.innerHTML = '';

  const filtered = state.students.filter(
    (s) => !q || s.full_name.includes(q) || s.student_phone.includes(q) || s.guardian_phone.includes(q)
  );

  for (const s of filtered) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${s.full_name}</strong></td>
      <td class="math-ltr">${s.student_phone}</td>
      <td class="math-ltr">${s.guardian_phone}</td>
      <td class="math-ltr"><code>${s.pin_code}</code></td>
      <td><button type="button" class="btn-secondary copy-pin-btn" style="padding:4px 8px;">نسخ الكود</button></td>
    `;
    tr.querySelector('.copy-pin-btn').onclick = () => {
      navigator.clipboard?.writeText(`${s.full_name}\nالهاتف: ${s.student_phone}\nPIN: ${s.pin_code}`);
    };
    tbody.appendChild(tr);
  }
}

el('stu-search').oninput = renderStudents;

el('btn-gen-pin').onclick = () => {
  el('stu-pin').value = String(Math.floor(1000 + Math.random() * 9000));
};

el('btn-add-stu').onclick = async () => {
  el('stu-msg').textContent = '';
  const fullName = el('stu-name').value.trim();
  const studentPhone = normalizeEgyptPhone(el('stu-phone').value);
  const guardianPhone = normalizeEgyptPhone(el('stu-guardian').value);
  const pinCode = el('stu-pin').value.trim();

  if (!fullName || !studentPhone || !guardianPhone || !/^\d{4,6}$/.test(pinCode)) {
    el('stu-msg').style.color = 'var(--rose)';
    el('stu-msg').textContent = 'تأكد من الاسم، أرقام الهواتف المصرية الصحيحة، وكود PIN من 4 إلى 6 أرقام.';
    return;
  }

  if (EXAM_CONFIG.DEMO_MODE) {
    state.students.unshift({
      id: `stu-${Date.now()}`,
      full_name: fullName,
      student_phone: studentPhone,
      guardian_phone: guardianPhone,
      pin_code: pinCode
    });
    renderStudents();
  } else {
    const { error } = await supabase.from('students').insert({
      full_name: fullName,
      student_phone: studentPhone,
      guardian_phone: guardianPhone,
      pin_code: pinCode
    });
    if (error) {
      el('stu-msg').style.color = 'var(--rose)';
      el('stu-msg').textContent = error.message;
      return;
    }
    await refreshAll();
  }
  el('stu-msg').style.color = 'var(--success-dark)';
  el('stu-msg').textContent = 'تم حفظ الطالب بنجاح.';
  el('stu-name').value = '';
  el('stu-phone').value = '';
  el('stu-guardian').value = '';
  el('stu-pin').value = '';
};

function renderExams() {
  const tbody = el('exams-tbody');
  tbody.innerHTML = '';

  for (const ex of state.exams) {
    const tr = document.createElement('tr');
    const examUrl = `${window.location.origin}${window.location.pathname.replace(/teacher\.html$/, 'exam.html')}?exam=${ex.id}`;
    tr.innerHTML = `
      <td><strong>${ex.title}</strong><br><small>${ex.grade_level || ''}</small></td>
      <td>${ex.duration_minutes} د</td>
      <td style="font-size:0.78rem;">من: ${new Date(ex.open_at).toLocaleString('ar-EG')}<br>إلى: ${new Date(ex.close_at).toLocaleString('ar-EG')}</td>
      <td><span class="badge ${ex.is_published ? 'badge-ok' : 'badge-warn'}">${ex.is_published ? 'منشور' : 'مسودة'}</span></td>
      <td style="display:flex;flex-wrap:wrap;gap:6px;">
        <button type="button" class="btn-secondary copy-link" style="padding:5px 8px;">نسخ الرابط</button>
        <button type="button" class="btn-secondary toggle-pub" style="padding:5px 8px;">${ex.is_published ? 'إيقاف' : 'نشر'}</button>
        <button type="button" class="btn-danger del-photos" style="padding:5px 8px;">🗑️ حذف صور الامتحان</button>
      </td>
    `;
    tr.querySelector('.copy-link').onclick = () => navigator.clipboard?.writeText(examUrl);
    tr.querySelector('.toggle-pub').onclick = async () => {
      if (EXAM_CONFIG.DEMO_MODE) {
        ex.is_published = !ex.is_published;
        return renderExams();
      }
      await supabase.from('exams').update({ is_published: !ex.is_published }).eq('id', ex.id);
      await refreshAll();
    };
    tr.querySelector('.del-photos').onclick = async () => {
      if (!confirm(`حذف جميع صور الحل المرفوعة لامتحان "${ex.title}" نهائياً لتوفير المساحة؟ الدرجات والسجلات ستبقى محفوظة.`)) return;
      if (EXAM_CONFIG.DEMO_MODE) return alert('تم الحذف (وضع تجريبي).');
      const { data, error } = await supabase.functions.invoke('teacher-cleanup-photos', {
        body: { exam_id: ex.id }
      });
      alert(error ? `فشل الحذف: ${error.message}` : `تم حذف ${data.deleted_count} صورة بنجاح.`);
    };
    tbody.appendChild(tr);
  }
}

el('btn-toggle-import').onclick = () => el('import-box').classList.toggle('hidden');

el('btn-do-import').onclick = async () => {
  if (EXAM_CONFIG.DEMO_MODE) return alert('الاستيراد متاح بعد ربط Supabase.');
  try {
    const pkg = JSON.parse(el('import-json').value);
    const { data: ex, error } = await supabase.from('exams').insert(pkg.exam).select('*').single();
    if (error) throw error;
    for (const v of pkg.versions || []) {
      const { data: ver, error: vErr } = await supabase
        .from('exam_versions')
        .insert({ exam_id: ex.id, version_number: v.version_number })
        .select('*')
        .single();
      if (vErr) throw vErr;
      const qRows = (v.questions || []).map((q) => ({ ...q, exam_version_id: ver.id }));
      if (qRows.length) {
        const { error: qErr } = await supabase.from('questions').insert(qRows);
        if (qErr) throw qErr;
      }
    }
    el('import-box').classList.add('hidden');
    await refreshAll();
  } catch (err) {
    alert(`خطأ في استيراد الامتحان: ${err.message}`);
  }
};

function populateReviewSelectors() {
  const exSel = el('review-exam-select');
  exSel.innerHTML = '';
  for (const ex of state.exams) {
    const opt = document.createElement('option');
    opt.value = ex.id;
    opt.textContent = ex.title;
    opt.selected = ex.id === state.selectedExamId;
    exSel.appendChild(opt);
  }
  exSel.onchange = () => loadAttemptsForExam(exSel.value);

  const attSel = el('timing-attempt-select');
  attSel.innerHTML = '';
  for (const a of state.attempts) {
    const opt = document.createElement('option');
    opt.value = a.id;
    opt.textContent = `${a.student?.full_name || ''} (نسخة ${a.version_number})`;
    attSel.appendChild(opt);
  }
  attSel.onchange = () => renderTimingsForAttempt(attSel.value);
  renderReviewList();
  if (state.attempts[0]) renderTimingsForAttempt(state.attempts[0].id);
}

el('chk-uncertain-only').onchange = renderReviewList;

async function getPhotoSignedUrl(path) {
  if (!path || EXAM_CONFIG.DEMO_MODE) return '';
  const { data } = await supabase.storage.from('exam-uploads').createSignedUrl(path, 3600);
  return data?.signedUrl ?? '';
}

async function renderReviewList() {
  const onlyUncertain = el('chk-uncertain-only').checked;
  const wrap = el('review-list');
  wrap.innerHTML = '';

  for (const a of state.attempts) {
    const card = document.createElement('div');
    card.style.cssText = 'border:1.5px solid var(--slate-200);border-radius:10px;padding:12px;margin-bottom:12px;';
    const flagBadge = a.has_uncertain_flags
      ? '<span class="badge badge-warn">يحتاج مراجعة AI</span>'
      : '<span class="badge badge-ok">واضح بالكامل</span>';
    const cheatBadge = a.cheat_exit_count > 0
      ? `<span class="badge badge-danger">خروج: ${a.cheat_exit_count}</span>`
      : '<span class="badge badge-ok">بدون خروج</span>';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
        <div>
          <strong>${a.student?.full_name || ''}</strong>
          <span class="math-ltr" style="font-size:0.8rem;color:var(--slate-600);">(${a.student?.student_phone || ''} | ولي الأمر: ${a.student?.guardian_phone || ''})</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="badge">نسخة ${a.version_number}</span>
          ${flagBadge}
          ${cheatBadge}
          <strong>الدرجة: ${a.teacher_total_score ?? a.ai_total_score ?? 0}</strong>
        </div>
      </div>
      <div class="ans-container" style="margin-top:10px;"></div>
      <div style="margin-top:10px;display:flex;gap:8px;align-items:center;">
        <button type="button" class="btn-primary confirm-grade-btn" style="max-width:220px;background:var(--success-dark);">
          ${a.status === 'confirmed' ? 'تم اعتماد الدرجة ✓' : 'تأكيد واعتماد الدرجة النهائية'}
        </button>
      </div>
    `;

    const ansBox = card.querySelector('.ans-container');
    const visibleAnswers = onlyUncertain ? a.answers.filter((x) => x.ai_uncertain) : a.answers;

    if (visibleAnswers.length === 0) {
      ansBox.innerHTML = '<p style="font-size:0.84rem;color:var(--slate-600);">لا توجد أسئلة غير مؤكدة لهذا الطالب.</p>';
    }

    for (const ans of visibleAnswers) {
      const row = document.createElement('div');
      row.style.cssText = 'border-top:1px solid var(--slate-200);padding:8px 0;font-size:0.86rem;';
      const photoUrl = await getPhotoSignedUrl(ans.photo_path);
      row.innerHTML = `
        <div><strong>السؤال:</strong> ${ans.prompt}</div>
        <div><strong>إجابة الطالب:</strong> ${ans.selected_choice || JSON.stringify(ans.template_values || {})}</div>
        ${ans.ai_question_for_teacher ? `<div style="color:#92400e;font-weight:800;margin-top:4px;">❓ سؤال AI للمعلم: ${ans.ai_question_for_teacher}</div>` : ''}
        <div style="color:var(--slate-600);">تعليق AI: ${ans.ai_feedback_ar || '-'}</div>
        ${photoUrl ? `<img src="${photoUrl}" style="max-width:260px;border-radius:6px;margin-top:6px;border:1px solid var(--slate-300);" />` : ''}
        <div style="margin-top:6px;display:flex;align-items:center;gap:6px;">
          <label>درجة السؤال (من ${ans.max_points}):</label>
          <input type="number" step="0.5" min="0" max="${ans.max_points}" value="${ans.teacher_score ?? ans.ai_score ?? 0}" class="exam-input score-inp" style="width:90px;padding:5px;">
        </div>
      `;
      row.querySelector('.score-inp').onchange = async (e) => {
        const val = Number(e.target.value) || 0;
        ans.teacher_score = val;
        if (!EXAM_CONFIG.DEMO_MODE) {
          await supabase.from('attempt_answers').update({ teacher_score: val }).eq('id', ans.id);
        }
      };
      ansBox.appendChild(row);
    }

    card.querySelector('.confirm-grade-btn').onclick = async () => {
      const total = a.answers.reduce((s, x) => s + Number(x.teacher_score ?? x.ai_score ?? 0), 0);
      a.teacher_total_score = total;
      a.status = 'confirmed';
      if (!EXAM_CONFIG.DEMO_MODE) {
        await supabase
          .from('exam_attempts')
          .update({
            teacher_total_score: total,
            status: 'confirmed',
            confirmed_at: new Date().toISOString()
          })
          .eq('id', a.id);
      }
      renderReviewList();
    };

    wrap.appendChild(card);
  }
}

function renderTimingsForAttempt(attemptId) {
  const att = state.attempts.find((a) => a.id === attemptId);
  const qTbody = el('timing-q-tbody');
  const evTbody = el('timing-ev-tbody');
  qTbody.innerHTML = '';
  evTbody.innerHTML = '';
  if (!att) return;

  for (const [idx, ans] of att.answers.entries()) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>س${ans.order_index || idx + 1}</td>
      <td>${ans.first_opened_at ? new Date(ans.first_opened_at).toLocaleTimeString('ar-EG') : '-'}</td>
      <td>${ans.last_closed_at ? new Date(ans.last_closed_at).toLocaleTimeString('ar-EG') : '-'}</td>
      <td><strong>${formatDurationAr(ans.total_seconds)}</strong></td>
      <td>${ans.reopen_count || 0}</td>
    `;
    qTbody.appendChild(tr);
  }

  for (const ev of att.events) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${new Date(ev.occurred_at).toLocaleTimeString('ar-EG')}</td>
      <td>${ev.event_type}</td>
      <td>س${ev.question_order}</td>
      <td>${ev.duration_away_seconds ? formatDurationAr(ev.duration_away_seconds) : '-'}</td>
    `;
    evTbody.appendChild(tr);
  }
}

initAuth();
