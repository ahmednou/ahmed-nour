import { normalizeEgyptPhone, escapeHtml } from '../core/exam-core.js';

const el = (id) => document.getElementById(id);

export function renderStudents(state) {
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

export function wireStudentEvents(state, { getSupabase, refreshAll }) {
  el('stu-search').oninput = () => renderStudents(state);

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

    const { error } = await getSupabase().from('students').insert({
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
}
