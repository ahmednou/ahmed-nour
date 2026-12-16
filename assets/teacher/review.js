import { escapeHtml } from '../core/exam-core.js';

const el = (id) => document.getElementById(id);

async function getPhotoSignedUrl(supabase, path) {
  if (!path) return '';
  const { data } = await supabase.storage.from('exam-uploads').createSignedUrl(path, 3600);
  return data?.signedUrl ?? '';
}

export async function renderReviewList(state, { getSupabase }) {
  const supabase = getSupabase();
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
      const photoUrl = await getPhotoSignedUrl(supabase, ans.photo_path);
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
      renderReviewList(state, { getSupabase });
    };

    wrap.appendChild(card);
  }
}
