import { EXAM_CONFIG } from './exam-config.js';
import { normalizeEgyptPhone, formatDurationAr, escapeHtml } from './exam-core.js';

let supabase = null;
let authInitialized = false;
let authInFlight = false;

const state = {
  students: [],
  exams: [],
  attempts: [],
  selectedExamId: null
};

const el = (id) => document.getElementById(id);

async function handleSignedInUser(user) {
  if (!user || authInitialized || authInFlight) return;
  authInFlight = true;
  try {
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
  } finally {
    authInFlight = false;
  }
}

async function initAuth() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  supabase = createClient(EXAM_CONFIG.SUPABASE_URL, EXAM_CONFIG.SUPABASE_ANON_KEY);

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) handleSignedInUser(session.user);
  });

  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) await handleSignedInUser(session.user);
}

el('login-form').onsubmit = async (e) => {
  e.preventDefault();
  if (!supabase) return;
  el('auth-error').textContent = '';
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
  if (!examId) return populateReviewSelectors();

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
      <td><strong>${escapeHtml(s.full_name)}</strong></td>
      <td class="math-ltr">${escapeHtml(s.student_phone)}</td>
      <td class="math-ltr">${escapeHtml(s.guardian_phone)}</td>
      <td class="math-ltr"><code>${escapeHtml(s.pin_code)}</code></td>
    `;
    tbody.appendChild(tr);
  }
}

el('stu-search').oninput = renderStudents;

el('btn-add-stu').onclick = async () => {
  el('stu-msg').textContent = '';
  const fullName = el('stu-name').value.trim();
  const studentPhone = normalizeEgyptPhone(el('stu-phone').value);
  const guardianPhone = normalizeEgyptPhone(el('stu-guardian').value);

  if (fullName.length < 3 || !studentPhone || !guardianPhone) {
    el('stu-msg').style.color = 'var(--rose)';
    el('stu-msg').textContent = 'تأكد من الاسم ثلاثياً وأرقام الهواتف المصرية الصحيحة.';
    return;
  }

  const { error } = await supabase.from('students').insert({
    full_name: fullName,
    student_phone: studentPhone,
    guardian_phone: guardianPhone,
    pin_code: '0000'
  });
  if (error) {
    el('stu-msg').style.color = 'var(--rose)';
    el('stu-msg').textContent = error.message;
    return;
  }

  await refreshAll();
  el('stu-msg').style.color = 'var(--success-dark)';
  el('stu-msg').textContent = 'تم حفظ الطالب بنجاح.';
  el('stu-name').value = '';
  el('stu-phone').value = '';
  el('stu-guardian').value = '';
};

function toLocalInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

async function openExamPreview(ex) {
  const box = el('exam-preview-box');
  box.classList.remove('hidden');
  box.innerHTML = '<p style="font-weight:800;font-size:0.9rem;">جاري تحميل معاينة النسخ الخمس...</p>';

  const { data: versions, error } = await supabase
    .from('exam_versions')
    .select('id, version_number, questions(*)')
    .eq('exam_id', ex.id)
    .order('version_number');

  if (error || !versions?.length) {
    box.innerHTML = `<p style="color:var(--rose);font-weight:800;">تعذر تحميل المعاينة: ${escapeHtml(error?.message || 'لا توجد نسخ')}</p>`;
    return;
  }

  let activeVer = versions[0].version_number;

  const drawVersion = () => {
    const ver = versions.find((v) => v.version_number === activeVer) || versions[0];
    const qs = [...(ver.questions || [])].sort((a, b) => a.order_index - b.order_index);

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong style="font-size:0.95rem;">معاينة: ${escapeHtml(ex.title)}</strong>
        <button type="button" id="btn-close-preview" class="btn-secondary" style="padding:5px 10px;">إغلاق المعاينة ✕</button>
      </div>
      <div id="preview-ver-tabs" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;"></div>
      <div id="preview-q-list"></div>
    `;

    box.querySelector('#btn-close-preview').onclick = () => box.classList.add('hidden');
    const tabs = box.querySelector('#preview-ver-tabs');
    for (const v of versions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab-btn${v.version_number === activeVer ? ' active' : ''}`;
      b.textContent = `نسخة ${v.version_number}`;
      b.onclick = () => {
        activeVer = v.version_number;
        drawVersion();
      };
      tabs.appendChild(b);
    }

    const list = box.querySelector('#preview-q-list');
    for (const q of qs) {
      const card = document.createElement('div');
      card.style.cssText = 'border:1px solid var(--slate-200);border-radius:8px;padding:10px;margin-bottom:10px;background:#fff;';
      const choicesHtml = Array.isArray(q.choices)
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${q.choices
            .map((c) => {
              const isRight = c === q.correct_answer;
              return `<span class="badge ${isRight ? 'badge-ok' : ''}" style="${isRight ? '' : 'background:var(--slate-100);color:var(--slate-800);'}">${escapeHtml(c)}${isRight ? ' ✓' : ''}</span>`;
            })
            .join('')}</div>`
        : '';
      const tplHtml = Array.isArray(q.answer_template)
        ? `<div style="margin-top:6px;font-size:0.84rem;"><strong>قالب الإجابة:</strong> ${q.answer_template
            .map((p) => (p.type === 'text' ? escapeHtml(p.val) : `[ ${escapeHtml(p.placeholder || p.id)} ]`))
            .join(' ')}</div>`
        : '';

      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <strong>سؤال ${escapeHtml(q.order_index)}</strong>
          <span class="badge badge-warn">${escapeHtml(q.max_points)} درجات</span>
        </div>
        <div style="font-size:0.9rem;font-weight:700;line-height:1.6;">${escapeHtml(q.prompt_text)}</div>
        ${q.diagram_url ? `<img src="${escapeHtml(q.diagram_url)}" style="max-width:260px;max-height:180px;margin-top:6px;border:1px solid var(--slate-200);border-radius:6px;display:block;">` : ''}
        ${choicesHtml}
        ${tplHtml}
        ${q.reference_steps ? `<div style="margin-top:6px;font-size:0.8rem;color:#065f46;background:#ecfdf5;padding:6px 8px;border-radius:6px;"><strong>خطوات الحل النموذجية:</strong> ${escapeHtml(q.reference_steps)}</div>` : ''}
      `;
      list.appendChild(card);
    }
  };

  drawVersion();
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderExams() {
  const wrap = el('exams-list');
  wrap.innerHTML = '';

  for (const ex of state.exams) {
    const card = document.createElement('div');
    card.style.cssText = 'border:1.5px solid var(--slate-200);border-radius:10px;padding:12px;margin-bottom:12px;background:#fff;';
    const examUrl = `${window.location.origin}${window.location.pathname.replace(/teacher\.html$/, 'exam.html')}?exam=${encodeURIComponent(ex.id)}`;
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:flex-start;">
        <div>
          <strong style="font-size:0.96rem;">${escapeHtml(ex.title)}</strong>
          <div style="font-size:0.8rem;color:var(--slate-600);margin-top:2px;">
            ${escapeHtml(ex.grade_level || '')} • المدة: <strong>${escapeHtml(ex.duration_minutes)} دقيقة</strong>
          </div>
          <div style="font-size:0.78rem;color:var(--slate-700);margin-top:4px;">
            يفتح: ${escapeHtml(new Date(ex.open_at).toLocaleString('ar-EG'))}<br>
            يُغلق: ${escapeHtml(new Date(ex.close_at).toLocaleString('ar-EG'))}
          </div>
        </div>
        <span class="badge ${ex.is_published ? 'badge-ok' : 'badge-warn'}">${ex.is_published ? 'منشور' : 'مسودة'}</span>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
        <button type="button" class="btn-secondary edit-time" style="padding:6px 10px;">⏰ تعديل الوقت والمدة</button>
        <button type="button" class="btn-secondary preview-exam" style="padding:6px 10px;">👁️ معاينة الأسئلة (٥ نسخ)</button>
        <a href="${escapeHtml(examUrl)}" target="_blank" rel="noopener" class="btn-secondary" style="padding:6px 10px;text-decoration:none;display:inline-block;">🔗 فتح كطالب</a>
        <button type="button" class="btn-secondary copy-link" style="padding:6px 10px;">نسخ الرابط</button>
        <button type="button" class="btn-secondary toggle-pub" style="padding:6px 10px;">${ex.is_published ? 'إيقاف' : 'نشر'}</button>
        <button type="button" class="btn-danger del-photos" style="padding:6px 10px;">🗑️ حذف صور الامتحان</button>
      </div>

      <div class="edit-time-panel hidden" style="margin-top:10px;padding:10px;background:var(--slate-100);border-radius:8px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;">
          <div>
            <label class="field-label" style="margin-top:0;">مدة الامتحان (بالدقائق)</label>
            <input type="number" min="5" max="300" class="exam-input math-ltr inp-dur" value="${escapeHtml(ex.duration_minutes)}">
          </div>
          <div>
            <label class="field-label" style="margin-top:0;">موعد الفتح</label>
            <input type="datetime-local" class="exam-input math-ltr inp-open" value="${escapeHtml(toLocalInputValue(ex.open_at))}">
          </div>
          <div>
            <label class="field-label" style="margin-top:0;">موعد الإغلاق النهائي</label>
            <input type="datetime-local" class="exam-input math-ltr inp-close" value="${escapeHtml(toLocalInputValue(ex.close_at))}">
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;align-items:center;">
          <button type="button" class="btn-primary save-time" style="max-width:160px;padding:8px 12px;">حفظ الموعد ✓</button>
          <span class="time-msg" style="font-size:0.82rem;font-weight:800;"></span>
        </div>
      </div>
    `;

    const panel = card.querySelector('.edit-time-panel');
    card.querySelector('.edit-time').onclick = () => panel.classList.toggle('hidden');
    card.querySelector('.save-time').onclick = async () => {
      const msg = card.querySelector('.time-msg');
      const dur = Number(card.querySelector('.inp-dur').value);
      const openVal = card.querySelector('.inp-open').value;
      const closeVal = card.querySelector('.inp-close').value;
      if (!dur || dur < 1 || !openVal || !closeVal || Date.parse(closeVal) <= Date.parse(openVal)) {
        msg.style.color = 'var(--rose)';
        msg.textContent = 'تأكد أن وقت الإغلاق بعد وقت الفتح وأن المدة صحيحة.';
        return;
      }
      const { error } = await supabase
        .from('exams')
        .update({
          duration_minutes: dur,
          open_at: new Date(openVal).toISOString(),
          close_at: new Date(closeVal).toISOString()
        })
        .eq('id', ex.id);
      if (error) {
        msg.style.color = 'var(--rose)';
        msg.textContent = error.message;
        return;
      }
      await refreshAll();
    };

    card.querySelector('.preview-exam').onclick = () => openExamPreview(ex);
    card.querySelector('.copy-link').onclick = () => navigator.clipboard?.writeText(examUrl);
    card.querySelector('.toggle-pub').onclick = async () => {
      const { error } = await supabase
        .from('exams')
        .update({ is_published: !ex.is_published })
        .eq('id', ex.id);
      if (error) return alert(`تعذر تحديث الحالة: ${error.message}`);
      await refreshAll();
    };
    card.querySelector('.del-photos').onclick = async () => {
      if (!confirm(`حذف جميع صور الحل المرفوعة لامتحان "${ex.title}" نهائياً لتوفير المساحة؟ الدرجات والسجلات ستبقى محفوظة.`)) return;
      const { data, error } = await supabase.functions.invoke('teacher-cleanup-photos', {
        body: { exam_id: ex.id }
      });
      alert(error ? `فشل الحذف: ${error.message}` : `تم حذف ${data.deleted_count} صورة بنجاح.`);
    };
    wrap.appendChild(card);
  }
}

el('btn-toggle-import').onclick = () => el('import-box').classList.toggle('hidden');

el('btn-do-import').onclick = async () => {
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
    el('import-json').value = '';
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
  renderTimingsForAttempt(state.attempts[0]?.id);
}

el('chk-uncertain-only').onchange = renderReviewList;

async function getPhotoSignedUrl(path) {
  if (!path) return '';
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
      ? `<span class="badge badge-danger">خروج: ${escapeHtml(a.cheat_exit_count)}</span>`
      : '<span class="badge badge-ok">بدون خروج</span>';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
        <div>
          <strong>${escapeHtml(a.student?.full_name || '')}</strong>
          <span class="math-ltr" style="font-size:0.8rem;color:var(--slate-600);">(${escapeHtml(a.student?.student_phone || '')} | ولي الأمر: ${escapeHtml(a.student?.guardian_phone || '')})</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="badge">نسخة ${escapeHtml(a.version_number)}</span>
          ${flagBadge}
          ${cheatBadge}
          <strong>الدرجة: ${escapeHtml(a.teacher_total_score ?? a.ai_total_score ?? 0)}</strong>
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
      const ansText = ans.selected_choice || JSON.stringify(ans.template_values || {});
      row.innerHTML = `
        <div><strong>السؤال:</strong> ${escapeHtml(ans.prompt)}</div>
        <div><strong>إجابة الطالب:</strong> ${escapeHtml(ansText)}</div>
        ${ans.ai_question_for_teacher ? `<div style="color:#92400e;font-weight:800;margin-top:4px;">❓ سؤال AI للمعلم: ${escapeHtml(ans.ai_question_for_teacher)}</div>` : ''}
        <div style="color:var(--slate-600);">تعليق AI: ${escapeHtml(ans.ai_feedback_ar || '-')}</div>
        ${photoUrl ? `<img src="${escapeHtml(photoUrl)}" style="max-width:260px;border-radius:6px;margin-top:6px;border:1px solid var(--slate-300);" />` : ''}
        <div style="margin-top:6px;display:flex;align-items:center;gap:6px;">
          <label>درجة السؤال (من ${escapeHtml(ans.max_points)}):</label>
          <input type="number" step="0.5" min="0" max="${escapeHtml(ans.max_points)}" value="${escapeHtml(ans.teacher_score ?? ans.ai_score ?? 0)}" class="exam-input score-inp" style="width:90px;padding:5px;">
        </div>
      `;
      row.querySelector('.score-inp').onchange = async (e) => {
        const val = Number(e.target.value) || 0;
        ans.teacher_score = val;
        const { error } = await supabase.from('attempt_answers').update({ teacher_score: val }).eq('id', ans.id);
        if (error) alert(`تعذر حفظ الدرجة: ${error.message}`);
      };
      ansBox.appendChild(row);
    }

    card.querySelector('.confirm-grade-btn').onclick = async () => {
      const total = a.answers.reduce((s, x) => s + Number(x.teacher_score ?? x.ai_score ?? 0), 0);
      const { error } = await supabase
        .from('exam_attempts')
        .update({
          teacher_total_score: total,
          status: 'confirmed',
          confirmed_at: new Date().toISOString()
        })
        .eq('id', a.id);
      if (error) return alert(`تعذر اعتماد الدرجة: ${error.message}`);
      a.teacher_total_score = total;
      a.status = 'confirmed';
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
      <td>س${escapeHtml(ans.order_index || idx + 1)}</td>
      <td>${escapeHtml(ans.first_opened_at ? new Date(ans.first_opened_at).toLocaleTimeString('ar-EG') : '-')}</td>
      <td>${escapeHtml(ans.last_closed_at ? new Date(ans.last_closed_at).toLocaleTimeString('ar-EG') : '-')}</td>
      <td><strong>${escapeHtml(formatDurationAr(ans.total_seconds))}</strong></td>
      <td>${escapeHtml(ans.reopen_count || 0)}</td>
    `;
    qTbody.appendChild(tr);
  }

  for (const ev of att.events) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(new Date(ev.occurred_at).toLocaleTimeString('ar-EG'))}</td>
      <td>${escapeHtml(ev.event_type)}</td>
      <td>س${escapeHtml(ev.question_order)}</td>
      <td>${escapeHtml(ev.duration_away_seconds ? formatDurationAr(ev.duration_away_seconds) : '-')}</td>
    `;
    evTbody.appendChild(tr);
  }
}

initAuth();
