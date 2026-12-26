import {
  escapeHtml,
  validateFullNameAr,
  validateStudentPin,
  validateStudentPhones,
  normalizeArabicName,
  classifyAttemptLifecycle
} from '../core/exam-core.js?v=20261226n';
import { EGYPT_GRADES, getGradeLabel } from '../core/grades.js?v=20261226n';

const el = (id) => document.getElementById(id);
let profileModalSeq = 0;

function canonicalGradeId(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const match = EGYPT_GRADES.find((g) => g.id === s || g.short === s || g.label === s);
  return match ? match.id : s;
}

function populateGradeOptions(selectEl, selectedVal = '', emptyLabel = 'اختر الصف الدراسي...') {
  if (!selectEl) return;
  selectEl.innerHTML = `<option value="">${escapeHtml(emptyLabel)}</option>`;
  for (const g of EGYPT_GRADES) {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.label} (${g.short})`;
    if (g.id === selectedVal || g.short === selectedVal || g.label === selectedVal) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

function showModal(htmlContent) {
  const existing = document.getElementById('teacher-stu-modal');
  if (existing) existing.remove();
  const backdrop = document.createElement('div');
  backdrop.id = 'teacher-stu-modal';
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `<div class="modal-box">${htmlContent}</div>`;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) backdrop.remove();
  };
  document.body.appendChild(backdrop);
  return backdrop;
}

async function openStudentProfileModal(student, getSupabase) {
  const seq = ++profileModalSeq;
  const supabase = getSupabase();
  const modal = showModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="font-size:1.1rem;font-weight:900;">ملف الطالب: ${escapeHtml(student.full_name)}</h3>
      <button type="button" class="btn-secondary close-modal-btn" style="padding:6px 12px;">✕ إغلاق</button>
    </div>
    <p class="modal-status-msg" style="font-weight:800;color:var(--slate-600);">جاري تحميل سجل الامتحانات...</p>
  `);
  modal.querySelector('.close-modal-btn').onclick = () => modal.remove();

  const { data: attempts, error } = await supabase
    .from('exam_attempts')
    .select('id, exam_id, status, started_at, effective_deadline, confirmed_at, teacher_total_score, exam:exams(title, grade_level), version:exam_versions(questions(max_points)), answers:attempt_answers(teacher_score, ai_score, question:questions(max_points))')
    .eq('student_id', student.id)
    .order('started_at', { ascending: false });

  if (seq !== profileModalSeq || !modal.isConnected) return;

  const box = modal.querySelector('.modal-box');
  if (error) {
    const statusEl = modal.querySelector('.modal-status-msg');
    if (statusEl) {
      statusEl.style.color = 'var(--rose)';
      statusEl.textContent = `تعذر التحميل: ${error.message}`;
    }
    return;
  }

  const rowsHtml = (attempts ?? []).length
    ? (attempts ?? [])
        .map((a) => {
          const versionQs = a.version?.questions ?? [];
          const maxTotal =
            versionQs.length > 0
              ? versionQs.reduce((sum, q) => sum + Number(q.max_points ?? 1), 0)
              : (a.answers ?? []).reduce((sum, x) => sum + Number(x.question?.max_points ?? 1), 0);
          const curScore = a.status === 'confirmed'
            ? a.teacher_total_score
            : (a.answers ?? []).reduce((sum, x) => sum + Number(x.teacher_score ?? x.ai_score ?? 0), 0);
          const lifecycle = classifyAttemptLifecycle(a);
          const statusLabel =
            lifecycle === 'confirmed'
              ? '<span class="badge badge-ok">معتمد ✓</span>'
              : lifecycle === 'live_solving'
                ? '<span class="badge live-pulse-badge">🟢 يحل الآن</span>'
                : lifecycle === 'expired_unsubmitted'
                  ? '<span class="badge badge-danger">انتهى الوقت دون تسليم</span>'
                  : '<span class="badge badge-warn">بانتظار الاعتماد</span>';
          return `
            <div style="border:1.5px solid var(--slate-200);border-radius:12px;padding:12px;margin-top:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong>${escapeHtml(a.exam?.title || 'امتحان')}</strong>
                <strong class="math-ltr" style="color:var(--primary);">${escapeHtml(curScore ?? 0)} / ${escapeHtml(maxTotal)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;gap:8px;flex-wrap:wrap;">
                ${statusLabel}
                <span style="font-size:0.78rem;color:var(--slate-600);">${escapeHtml(new Date(a.started_at).toLocaleString('ar-EG'))}</span>
              </div>
            </div>
          `;
        })
        .join('')
    : '<p style="color:var(--slate-600);font-size:0.9rem;margin-top:8px;">لم يشارك الطالب في أي امتحان بعد.</p>';

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="font-size:1.1rem;font-weight:900;">ملف الطالب: ${escapeHtml(student.full_name)}</h3>
      <button type="button" class="btn-secondary close-modal-btn" style="padding:6px 12px;">✕ إغلاق</button>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      ${student.grade_level ? `<span class="badge badge-info">${escapeHtml(getGradeLabel(student.grade_level))}</span>` : '<span class="badge badge-warn">الصف غير محدد</span>'}
      ${student.student_phone === student.guardian_phone
        ? `<span class="badge">ولي الأمر والطالب: <span class="math-ltr">${escapeHtml(student.guardian_phone)}</span></span>`
        : `<span class="badge">الطالب: <span class="math-ltr">${escapeHtml(student.student_phone)}</span></span><span class="badge">ولي الأمر: <span class="math-ltr">${escapeHtml(student.guardian_phone)}</span></span>`}
      <span class="badge">PIN: <code class="math-ltr">${escapeHtml(student.pin_code)}</code></span>
    </div>
    <h4 style="font-size:0.95rem;font-weight:900;margin-top:12px;">سجل الامتحانات (${(attempts ?? []).length})</h4>
    ${rowsHtml}
  `;
  box.querySelector('.close-modal-btn').onclick = () => modal.remove();
}

function openEditStudentModal(student, state, { getSupabase, refreshAll }) {
  const sharedPhoneInitial = Boolean(student.student_phone && student.student_phone === student.guardian_phone);
  const modal = showModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <h3 style="font-size:1.1rem;font-weight:900;">تعديل بيانات الطالب</h3>
      <button type="button" class="btn-secondary close-modal-btn" style="padding:6px 12px;">✕</button>
    </div>
    <label class="field-label">اسم الطالب (ثلاثي)</label>
    <input id="edit-stu-name" class="exam-input" value="${escapeHtml(student.full_name)}" />
    <label class="field-label">الصف الدراسي</label>
    <select id="edit-stu-grade" class="exam-input"></select>
    <label class="field-label">هاتف ولي الأمر</label>
    <input id="edit-stu-guardian" class="exam-input math-ltr" value="${escapeHtml(student.guardian_phone)}" />
    <label style="display:inline-flex;align-items:center;gap:8px;margin-top:8px;font-size:0.84rem;font-weight:800;cursor:pointer;">
      <input type="checkbox" id="edit-stu-uses-guardian" ${sharedPhoneInitial ? 'checked' : ''} />
      <span>الطالب بدون رقم شخصي (استخدام رقم ولي الأمر فقط)</span>
    </label>
    <div id="edit-stu-phone-wrap" class="${sharedPhoneInitial ? 'hidden' : ''}">
      <label class="field-label">هاتف الطالب</label>
      <input id="edit-stu-phone" class="exam-input math-ltr" value="${escapeHtml(student.student_phone)}" ${sharedPhoneInitial ? 'disabled' : ''} />
    </div>
    <label class="field-label">الكود السري (PIN)</label>
    <input id="edit-stu-pin" class="exam-input math-ltr" maxlength="6" value="${escapeHtml(student.pin_code)}" />
    <p id="edit-stu-err" style="color:var(--rose);font-weight:800;font-size:0.84rem;margin-top:8px;"></p>
    <div style="display:flex;gap:8px;margin-top:14px;">
      <button type="button" id="btn-save-stu-edit" class="btn-primary" style="flex:1;">حفظ التعديلات ✓</button>
      <button type="button" class="btn-secondary close-modal-btn">إلغاء</button>
    </div>
  `);

  populateGradeOptions(modal.querySelector('#edit-stu-grade'), student.grade_level || '');
  modal.querySelectorAll('.close-modal-btn').forEach((b) => { b.onclick = () => modal.remove(); });
  const editSharedChk = modal.querySelector('#edit-stu-uses-guardian');
  const editPhoneWrap = modal.querySelector('#edit-stu-phone-wrap');
  const editPhoneInp = modal.querySelector('#edit-stu-phone');
  if (editSharedChk && editPhoneWrap && editPhoneInp) {
    editSharedChk.onchange = () => {
      const onlyParent = editSharedChk.checked;
      editPhoneWrap.classList.toggle('hidden', onlyParent);
      editPhoneInp.disabled = onlyParent;
    };
  }

  const saveBtn = modal.querySelector('#btn-save-stu-edit');
  saveBtn.onclick = async () => {
    if (saveBtn.disabled) return;
    const errEl = modal.querySelector('#edit-stu-err');
    errEl.textContent = '';
    const fullName = modal.querySelector('#edit-stu-name').value.trim();
    const gradeLevel = modal.querySelector('#edit-stu-grade').value;
    const phoneCheck = validateStudentPhones({
      studentPhone: modal.querySelector('#edit-stu-phone').value,
      guardianPhone: modal.querySelector('#edit-stu-guardian').value,
      usesGuardianPhone: Boolean(editSharedChk && editSharedChk.checked)
    });
    const pinRes = validateStudentPin(modal.querySelector('#edit-stu-pin').value);

    if (!validateFullNameAr(fullName)) {
      errEl.textContent = 'اكتب اسم الطالب ثلاثياً على الأقل.';
      return;
    }
    const normName = normalizeArabicName(fullName);
    const dupName = (state.students ?? []).some(
      (s) => s.id !== student.id && normalizeArabicName(s.full_name) === normName
    );
    if (dupName) {
      errEl.textContent = 'هذا الاسم مسجّل بالفعل لطالب آخر.';
      return;
    }
    if (!phoneCheck.ok) {
      errEl.textContent = phoneCheck.error;
      return;
    }
    if (!pinRes.ok) {
      errEl.textContent = pinRes.error;
      return;
    }

    saveBtn.disabled = true;
    try {
      const { error } = await getSupabase()
        .from('students')
        .update({
          full_name: fullName.replace(/\s+/g, ' '),
          grade_level: gradeLevel,
          student_phone: phoneCheck.studentPhone,
          guardian_phone: phoneCheck.guardianPhone,
          pin_code: pinRes.pin
        })
        .eq('id', student.id);

      if (error) {
        errEl.textContent = error.code === '23505' ? 'هذا الاسم أو الرقم مسجّل بالفعل لطالب آخر.' : error.message;
        return;
      }
      modal.remove();
      await refreshAll();
    } finally {
      saveBtn.disabled = false;
    }
  };
}

async function deleteStudentRecord(student, { getSupabase, refreshAll }) {
  if (!confirm(`هل تريد حذف حساب الطالب "${student.full_name}" وجميع محاولاته نهائياً؟`)) return;
  const supabase = getSupabase();

  const { data: stuAttempts } = await supabase
    .from('exam_attempts')
    .select('answers:attempt_answers(photo_path)')
    .eq('student_id', student.id);

  const photoPaths = (stuAttempts ?? [])
    .flatMap((a) => (a.answers ?? []).map((x) => x.photo_path))
    .filter(Boolean);
  if (photoPaths.length > 0) {
    await supabase.storage.from('exam-uploads').remove(photoPaths);
  }

  const { error } = await supabase.from('students').delete().eq('id', student.id);
  if (error) return alert(`تعذر حذف الطالب: ${error.message}`);
  await refreshAll();
}

export function renderStudents(state, ctx = {}) {
  const q = (el('stu-search')?.value || '').trim().toLowerCase();
  const gradeFilter = el('stu-grade-filter')?.dataset?.value || '';
  const tbody = el('stu-tbody');
  tbody.innerHTML = '';

  const filtered = (state.students ?? []).filter((s) => {
    const matchText =
      !q ||
      String(s.full_name || '').toLowerCase().includes(q) ||
      String(s.student_phone || '').includes(q) ||
      String(s.guardian_phone || '').includes(q);
    const matchGrade = !gradeFilter || canonicalGradeId(s.grade_level) === gradeFilter;
    return matchText && matchGrade;
  });

  const countEl = el('stu-count');
  if (countEl) {
    countEl.textContent = `المعروض: ${filtered.length} من ${(state.students ?? []).length}`;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--slate-600);font-weight:800;padding:18px;">لا يوجد طلاب مطابقون للبحث أو الصف المختار.</td></tr>';
    return;
  }

  for (const s of filtered) {
    const tr = document.createElement('tr');
    const gradeTxt = s.grade_level ? getGradeLabel(s.grade_level) : '—';
    const isSharedPhone = Boolean(s.student_phone && s.student_phone === s.guardian_phone);
    tr.innerHTML = `
      <td><strong>${escapeHtml(s.full_name)}</strong></td>
      <td><span class="badge ${s.grade_level ? 'badge-info' : ''}">${escapeHtml(gradeTxt)}</span></td>
      <td>${isSharedPhone ? '<span class="badge badge-info">📱 نفس رقم ولي الأمر</span>' : `<span class="math-ltr">${escapeHtml(s.student_phone)}</span>`}</td>
      <td><span class="math-ltr">${escapeHtml(s.guardian_phone)}</span></td>
      <td><span class="math-ltr"><code>${escapeHtml(s.pin_code)}</code></span></td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-secondary view-stu-btn" style="padding:5px 9px;font-size:0.8rem;">👁️ عرض الملف</button>
          <button type="button" class="btn-secondary edit-stu-btn" style="padding:5px 9px;font-size:0.8rem;">✏️ تعديل</button>
          <button type="button" class="btn-danger del-stu-btn" style="padding:5px 9px;font-size:0.8rem;">🗑️ حذف</button>
        </div>
      </td>
    `;
    tr.querySelector('.view-stu-btn').onclick = () => openStudentProfileModal(s, ctx.getSupabase);
    tr.querySelector('.edit-stu-btn').onclick = () => openEditStudentModal(s, state, ctx);
    const delStuBtn = tr.querySelector('.del-stu-btn');
    delStuBtn.onclick = async () => {
      if (delStuBtn.disabled) return;
      delStuBtn.disabled = true;
      try {
        await deleteStudentRecord(s, ctx);
      } finally {
        delStuBtn.disabled = false;
      }
    };
    tbody.appendChild(tr);
  }
}

export function wireStudentEvents(state, ctx) {
  populateGradeOptions(el('stu-grade'));
  const gWrap = el('stu-grade-filter');
  if (gWrap) {
    gWrap.dataset.value = '';
    gWrap.innerHTML = '';
    const setSelected = (val) => {
      gWrap.dataset.value = val;
      gWrap.querySelectorAll('.grade-chip').forEach((btn) => {
        const isActive = (btn.dataset.grade || '') === val;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    };
    const makeChip = (id, shortText, fullLabel, cls) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `grade-chip ${cls}` + (id === '' ? ' active' : '');
      btn.dataset.grade = id;
      btn.title = fullLabel;
      btn.textContent = shortText;
      btn.setAttribute('aria-pressed', id === '' ? 'true' : 'false');
      btn.onclick = () => {
        const nextVal = id && gWrap.dataset.value === id ? '' : id;
        setSelected(nextVal);
        renderStudents(state, ctx);
      };
      return btn;
    };
    gWrap.appendChild(makeChip('', 'الكل', 'جميع الصفوف', 'all'));
    const stages = [
      { key: 'primary', label: 'ابتدائي' },
      { key: 'prep', label: 'إعدادي' },
      { key: 'secondary', label: 'ثانوي' }
    ];
    for (const st of stages) {
      const divider = document.createElement('div');
      divider.className = 'grade-stage-divider';
      gWrap.appendChild(divider);
      const group = document.createElement('div');
      group.className = 'grade-stage-group';
      const tag = document.createElement('span');
      tag.className = 'grade-stage-tag';
      tag.textContent = st.label;
      group.appendChild(tag);
      for (const g of EGYPT_GRADES.filter((x) => x.stage === st.key)) {
        group.appendChild(makeChip(g.id, g.short, g.label, st.key));
      }
      gWrap.appendChild(group);
    }
  }
  el('stu-search').oninput = () => renderStudents(state, ctx);

  const addSharedChk = el('stu-uses-guardian');
  if (addSharedChk) {
    addSharedChk.onchange = () => {
      const onlyParent = addSharedChk.checked;
      const phoneEl = el('stu-phone');
      if (phoneEl) {
        phoneEl.disabled = onlyParent;
        phoneEl.classList.toggle('hidden', onlyParent);
        if (onlyParent) phoneEl.value = '';
      }
    };
  }

  const addStuBtn = el('btn-add-stu');
  addStuBtn.onclick = async () => {
    if (addStuBtn.disabled) return;
    el('stu-msg').textContent = '';
    const fullName = el('stu-name').value.trim().replace(/\s+/g, ' ');
    const gradeLevel = el('stu-grade')?.value ?? '';
    const phoneCheck = validateStudentPhones({
      studentPhone: el('stu-phone').value,
      guardianPhone: el('stu-guardian').value,
      usesGuardianPhone: Boolean(addSharedChk && addSharedChk.checked)
    });

    if (!validateFullNameAr(fullName)) {
      el('stu-msg').style.color = 'var(--rose)';
      el('stu-msg').textContent = 'اكتب اسم الطالب ثلاثياً على الأقل (٣ كلمات صحيحة).';
      return;
    }
    if (!phoneCheck.ok) {
      el('stu-msg').style.color = 'var(--rose)';
      el('stu-msg').textContent = phoneCheck.error;
      return;
    }

    const normName = normalizeArabicName(fullName);
    const dupName = (state.students ?? []).some((s) => normalizeArabicName(s.full_name) === normName);
    if (dupName) {
      el('stu-msg').style.color = 'var(--rose)';
      el('stu-msg').textContent = 'هذا الاسم مسجّل بالفعل لطالب آخر.';
      return;
    }

    addStuBtn.disabled = true;
    try {
      const { error } = await ctx.getSupabase().from('students').insert({
        full_name: fullName,
        grade_level: gradeLevel,
        student_phone: phoneCheck.studentPhone,
        guardian_phone: phoneCheck.guardianPhone,
        pin_code: '0000'
      });
      if (error) {
        el('stu-msg').style.color = 'var(--rose)';
        el('stu-msg').textContent = error.code === '23505' ? 'هذا الاسم أو الرقم مسجّل بالفعل لطالب آخر.' : error.message;
        return;
      }

      await ctx.refreshAll();
      el('stu-msg').style.color = 'var(--success-dark)';
      el('stu-msg').textContent = 'تم حفظ الطالب بنجاح.';
      el('stu-name').value = '';
      if (el('stu-grade')) el('stu-grade').value = '';
      el('stu-phone').value = '';
      el('stu-guardian').value = '';
      if (addSharedChk) {
        addSharedChk.checked = false;
        addSharedChk.onchange();
      }
    } finally {
      addStuBtn.disabled = false;
    }
  };
}
