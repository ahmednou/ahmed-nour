import {
  escapeHtml,
  tokenizeKeepMathChunks,
  filterReviewAnswers,
  buildHalfPointSteps,
  computeAttemptTotalScore,
  findNextUnconfirmedAttemptId
} from '../core/exam-core.js';

const el = (id) => document.getElementById(id);

async function getPhotoSignedUrl(supabase, path) {
  if (!path) return '';
  try {
    const { data } = await supabase.storage.from('exam-uploads').createSignedUrl(path, 3600);
    return data?.signedUrl ?? '';
  } catch {
    return '';
  }
}

function renderBiDiPromptHtml(text) {
  const chunks = tokenizeKeepMathChunks(text ?? '');
  return chunks
    .map((c) => (c.isMath ? `<span class="math-ltr">${escapeHtml(c.text)}</span>` : escapeHtml(c.text)))
    .join('');
}

function formatStudentAnswerText(ans) {
  if (ans.selected_choice) return `<span class="math-ltr">${escapeHtml(ans.selected_choice)}</span>`;
  const tpl = ans.template_values;
  if (tpl && typeof tpl === 'object' && Object.keys(tpl).length > 0) {
    return `<span class="math-ltr">${escapeHtml(Object.values(tpl).join(' | '))}</span>`;
  }
  return '<span style="color:var(--slate-500);">بدون إجابة نصية</span>';
}

function formatModelAnswerHtml(ans) {
  const parts = [];
  const ca = ans.correct_answer;
  if (ca !== null && ca !== undefined && ca !== '') {
    let caText = '';
    if (typeof ca === 'string' || typeof ca === 'number') {
      caText = String(ca);
    } else if (Array.isArray(ca)) {
      caText = ca.join(' | ');
    } else if (typeof ca === 'object') {
      caText = Object.values(ca).join(' | ');
    }
    if (caText.trim()) {
      parts.push(`<div style="font-size:1.05rem;font-weight:900;"><span class="math-ltr">${escapeHtml(caText)}</span></div>`);
    }
  }
  const steps = String(ans.reference_steps ?? '').trim();
  if (steps) {
    const linesHtml = steps
      .split(/\r?\n/)
      .map((line) => renderBiDiPromptHtml(line))
      .join('<br>');
    parts.push(`<div style="font-size:0.96rem;line-height:1.7;margin-top:6px;">${linesHtml}</div>`);
  }
  if (parts.length === 0) {
    return '<span style="color:var(--slate-500);">لا يوجد نموذج إجابة مسجل لهذا السؤال.</span>';
  }
  return parts.join('');
}

function openPhotoLightbox(url) {
  if (!url) return;
  const overlay = document.createElement('div');
  overlay.className = 'photo-lightbox';
  overlay.innerHTML = `
    <button type="button" class="photo-lightbox-close" aria-label="إغلاق">✕ إغلاق</button>
    <img src="${escapeHtml(url)}" alt="صورة حل الطالب" />
  `;
  const close = () => overlay.remove();
  overlay.onclick = (e) => {
    if (e.target === overlay || e.target.classList.contains('photo-lightbox-close')) close();
  };
  document.body.appendChild(overlay);
}

function openStudentAttempt(state, attemptId, ctx) {
  state.activeAttemptId = attemptId;
  state.activeQuestionIndex = 0;
  window.location.hash = `#attempt=${attemptId}`;
  renderReviewWorkspace(state, ctx);
}

function closeStudentAttempt(state, ctx) {
  state.activeAttemptId = null;
  state.activeQuestionIndex = 0;
  if (window.location.hash.startsWith('#attempt=')) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  renderReviewWorkspace(state, ctx);
}

function renderStudentQueue(wrap, state, ctx) {
  const attempts = state.attempts ?? [];
  const confirmedCount = attempts.filter((a) => a.status === 'confirmed').length;
  const summaryEl = el('review-summary');
  if (summaryEl) {
    summaryEl.textContent = attempts.length
      ? `${attempts.length} طالب — معتمد: ${confirmedCount} | بانتظار الاعتماد: ${attempts.length - confirmedCount}`
      : 'لا توجد محاولات';
  }

  if (attempts.length === 0) {
    wrap.innerHTML = '<p style="color:var(--slate-600);font-size:0.95rem;padding:16px 0;">لا توجد محاولات طلاب لهذا الامتحان بعد.</p>';
    return;
  }

  for (const a of attempts) {
    const flaggedCount = (a.answers ?? []).filter((x) => x.ai_uncertain).length;
    const totalScore = computeAttemptTotalScore(a.answers);
    const maxTotal = (a.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
    const isConfirmed = a.status === 'confirmed';

    const card = document.createElement('div');
    card.className = 'review-queue-card';
    card.innerHTML = `
      <div class="review-queue-info">
        <div style="font-weight:900;font-size:1.05rem;">${escapeHtml(a.student?.full_name || 'طالب')}</div>
        <div class="math-ltr" style="font-size:0.84rem;color:var(--slate-600);margin-top:2px;">
          ${escapeHtml(a.student?.student_phone || '')} | ولي الأمر: ${escapeHtml(a.student?.guardian_phone || '')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          <span class="badge">نسخة ${escapeHtml(a.version_number)}</span>
          <span class="badge ${isConfirmed ? 'badge-ok' : 'badge-warn'}">${isConfirmed ? 'معتمد ✓' : 'بانتظار الاعتماد'}</span>
          ${flaggedCount > 0 ? `<span class="badge badge-warn">غير مؤكد: ${flaggedCount}</span>` : '<span class="badge badge-ok">واضح بالكامل</span>'}
          ${a.cheat_exit_count > 0 ? `<span class="badge badge-danger">خروج: ${escapeHtml(a.cheat_exit_count)}</span>` : ''}
        </div>
      </div>
      <div class="review-queue-actions">
        <div style="font-weight:900;font-size:1.05rem;color:var(--slate-900);">
          <span class="math-ltr">${escapeHtml(totalScore)} / ${escapeHtml(maxTotal)}</span>
        </div>
        <button type="button" class="btn-primary open-attempt-btn" style="padding:10px 18px;">
          ${isConfirmed ? 'مراجعة الدرجة' : 'ابدأ التصحيح ←'}
        </button>
      </div>
    `;
    card.querySelector('.open-attempt-btn').onclick = () => openStudentAttempt(state, a.id, ctx);
    wrap.appendChild(card);
  }
}

function renderFinalConfirmCard(wrap, state, attempt, deckLength, ctx) {
  const supabase = ctx.getSupabase();
  const totalScore = computeAttemptTotalScore(attempt.answers);
  const maxTotal = (attempt.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
  const nextId = findNextUnconfirmedAttemptId(state.attempts, attempt.id);
  const isConfirmed = attempt.status === 'confirmed';

  const card = document.createElement('div');
  card.className = 'tinder-card';
  card.innerHTML = `
    <div style="text-align:center;padding:12px 0;">
      <div style="font-size:0.95rem;color:var(--slate-600);font-weight:800;">النتيجة النهائية للطالب</div>
      <div class="math-ltr" style="font-size:2.4rem;font-weight:900;color:var(--primary);margin:8px 0;">
        ${escapeHtml(totalScore)} / ${escapeHtml(maxTotal)}
      </div>
      ${deckLength === 0
        ? '<p style="color:var(--slate-600);font-size:0.95rem;margin:8px 0;">لا توجد أسئلة مقالية أو غير مؤكدة لهذا الطالب. يمكنك عرض كل الأسئلة أو اعتماد الدرجة مباشرة.</p>'
        : '<p style="color:var(--slate-600);font-size:0.95rem;margin:8px 0;">تمت مراجعة جميع أسئلة هذه القائمة.</p>'}
      <div style="display:flex;flex-direction:column;gap:10px;max-width:340px;margin:18px auto 0;">
        <button type="button" class="btn-primary confirm-final-btn" style="padding:14px;font-size:1.05rem;background:var(--success-dark);">
          ${isConfirmed ? 'تم اعتماد الدرجة ✓ (تحديث)' : 'تأكيد واعتماد الدرجة النهائية'}
        </button>
        ${nextId ? '<button type="button" class="btn-secondary next-student-btn" style="padding:12px;font-size:1rem;">الطالب التالي ←</button>' : ''}
        ${deckLength === 0 && state.reviewFilterMode !== 'all'
          ? '<button type="button" class="btn-secondary show-all-btn" style="padding:10px;">عرض كل الأسئلة</button>'
          : ''}
        ${deckLength > 0 ? '<button type="button" class="btn-secondary back-to-last-btn" style="padding:10px;">→ العودة لآخر سؤال</button>' : ''}
      </div>
    </div>
  `;

  const confirmBtn = card.querySelector('.confirm-final-btn');
  confirmBtn.onclick = async () => {
    confirmBtn.disabled = true;
    const finalTotal = computeAttemptTotalScore(attempt.answers);
    const { error } = await supabase
      .from('exam_attempts')
      .update({
        teacher_total_score: finalTotal,
        status: 'confirmed',
        confirmed_at: new Date().toISOString()
      })
      .eq('id', attempt.id);
    confirmBtn.disabled = false;
    if (error) return alert(`تعذر اعتماد الدرجة: ${error.message}`);
    attempt.teacher_total_score = finalTotal;
    attempt.status = 'confirmed';
    renderReviewWorkspace(state, ctx);
  };

  const nextBtn = card.querySelector('.next-student-btn');
  if (nextBtn) nextBtn.onclick = () => openStudentAttempt(state, nextId, ctx);

  const showAllBtn = card.querySelector('.show-all-btn');
  if (showAllBtn) {
    showAllBtn.onclick = () => {
      state.reviewFilterMode = 'all';
      state.activeQuestionIndex = 0;
      renderReviewWorkspace(state, ctx);
    };
  }

  const backLastBtn = card.querySelector('.back-to-last-btn');
  if (backLastBtn) {
    backLastBtn.onclick = () => {
      state.activeQuestionIndex = Math.max(0, deckLength - 1);
      renderReviewWorkspace(state, ctx);
    };
  }

  wrap.appendChild(card);
}

async function persistAnswerScore(supabase, ans, val) {
  const { error } = await supabase.from('attempt_answers').update({ teacher_score: val }).eq('id', ans.id);
  if (error) {
    alert(`تعذر حفظ الدرجة: ${error.message}`);
    return false;
  }
  ans.teacher_score = val;
  return true;
}

async function renderStudentGradingView(wrap, state, attempt, ctx) {
  const supabase = ctx.getSupabase();
  const deck = filterReviewAnswers(attempt.answers, state.reviewFilterMode);
  if (state.activeQuestionIndex < 0) state.activeQuestionIndex = 0;
  if (state.activeQuestionIndex > deck.length) state.activeQuestionIndex = deck.length;

  const totalScore = computeAttemptTotalScore(attempt.answers);
  const maxTotal = (attempt.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
  const progressText =
    state.activeQuestionIndex < deck.length
      ? `${state.activeQuestionIndex + 1} / ${deck.length}`
      : 'الاعتماد';

  const topbar = document.createElement('div');
  topbar.className = 'tinder-topbar';
  topbar.innerHTML = `
    <button type="button" class="btn-secondary back-queue-btn" style="padding:8px 14px;">→ رجوع للطلاب</button>
    <div class="tinder-student-meta">
      <strong>${escapeHtml(attempt.student?.full_name || 'طالب')}</strong>
      <span class="badge">نسخة ${escapeHtml(attempt.version_number)}</span>
      <span class="badge badge-ok math-ltr">المجموع: ${escapeHtml(totalScore)} / ${escapeHtml(maxTotal)}</span>
      <span class="badge math-ltr">${escapeHtml(progressText)}</span>
    </div>
    <button type="button" class="btn-secondary filter-toggle-btn" style="padding:8px 14px;">
      ${state.reviewFilterMode === 'all' ? 'الكل (اضغط للمقالي فقط)' : 'المقالي وغير المؤكد (اضغط للكل)'}
    </button>
  `;

  topbar.querySelector('.back-queue-btn').onclick = () => closeStudentAttempt(state, ctx);
  topbar.querySelector('.filter-toggle-btn').onclick = () => {
    state.reviewFilterMode = state.reviewFilterMode === 'all' ? 'flagged_or_written' : 'all';
    state.activeQuestionIndex = 0;
    renderReviewWorkspace(state, ctx);
  };
  wrap.appendChild(topbar);

  if (state.activeQuestionIndex >= deck.length) {
    renderFinalConfirmCard(wrap, state, attempt, deck.length, ctx);
    return;
  }

  const ans = deck[state.activeQuestionIndex];
  const photoUrl = await getPhotoSignedUrl(supabase, ans.photo_path);
  const steps = buildHalfPointSteps(ans.max_points);
  const activeScore = ans.teacher_score ?? ans.ai_score;

  const card = document.createElement('div');
  card.className = 'tinder-card';
  card.innerHTML = `
    <div class="tinder-card-head">
      <span class="badge">سؤال ${escapeHtml(ans.order_index)}</span>
      <span class="badge ${ans.ai_uncertain ? 'badge-warn' : 'badge-ok'}">
        ${ans.ai_uncertain ? 'غير مؤكد AI' : 'واضح'}
      </span>
      <span style="font-weight:900;font-size:0.95rem;color:var(--slate-700);">من ${escapeHtml(ans.max_points)} درجة</span>
    </div>

    <div class="tinder-prompt">${renderBiDiPromptHtml(ans.prompt)}</div>

    <div class="tinder-compare-grid">
      <div class="tinder-answer-box">
        <div style="font-size:0.86rem;color:var(--slate-600);font-weight:800;margin-bottom:4px;">إجابة الطالب:</div>
        <div style="font-size:1.1rem;font-weight:800;">${formatStudentAnswerText(ans)}</div>
        ${photoUrl ? `<img src="${escapeHtml(photoUrl)}" class="tinder-photo" alt="صورة حل الطالب" title="اضغط للتكبير" />` : ''}
      </div>

      <div class="tinder-model-box">
        <div style="font-size:0.86rem;color:#065f46;font-weight:800;margin-bottom:4px;">نموذج الإجابة (الحل الصحيح):</div>
        ${formatModelAnswerHtml(ans)}
      </div>
    </div>

    ${ans.ai_question_for_teacher ? `<div class="tinder-ai-question">❓ سؤال AI للمعلم: ${renderBiDiPromptHtml(ans.ai_question_for_teacher)}</div>` : ''}
    <div class="tinder-ai-feedback"><strong>تعليق AI:</strong> ${renderBiDiPromptHtml(ans.ai_feedback_ar || '-')}</div>

    <div class="tinder-score-section">
      <div style="font-weight:900;font-size:0.95rem;margin-bottom:8px;">اختر الدرجة (يحفظ وينتقل للسؤال التالي):</div>
      <div class="score-pills-grid"></div>
    </div>

    <div class="tinder-nav-row">
      <button type="button" class="btn-secondary prev-card-btn" ${state.activeQuestionIndex === 0 ? 'disabled' : ''}>→ السابق</button>
      <button type="button" class="btn-secondary next-card-btn">التالي ←</button>
    </div>
  `;

  const photoImg = card.querySelector('.tinder-photo');
  if (photoImg) photoImg.onclick = () => openPhotoLightbox(photoUrl);

  const pillsGrid = card.querySelector('.score-pills-grid');
  if (steps.length > 0) {
    for (const step of steps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `score-pill-btn math-ltr${Number(activeScore) === step ? ' active' : ''}`;
      btn.textContent = String(step);
      btn.onclick = async () => {
        pillsGrid.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        const ok = await persistAnswerScore(supabase, ans, step);
        if (ok) {
          state.activeQuestionIndex += 1;
          renderReviewWorkspace(state, ctx);
        } else {
          pillsGrid.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        }
      };
      pillsGrid.appendChild(btn);
    }
  } else {
    pillsGrid.innerHTML = `
      <button type="button" class="score-pill-btn math-ltr" data-val="0">0</button>
      <input type="number" step="0.5" min="0" max="${escapeHtml(ans.max_points)}" value="${escapeHtml(activeScore ?? 0)}" class="exam-input math-ltr custom-score-inp" style="width:110px;font-size:1.1rem;font-weight:900;text-align:center;">
      <button type="button" class="score-pill-btn math-ltr" data-val="${escapeHtml(ans.max_points)}">${escapeHtml(ans.max_points)}</button>
      <button type="button" class="btn-primary save-custom-score-btn" style="max-width:160px;">حفظ والتالي</button>
    `;
    pillsGrid.querySelectorAll('[data-val]').forEach((b) => {
      b.onclick = async () => {
        const val = Number(b.dataset.val) || 0;
        if (await persistAnswerScore(supabase, ans, val)) {
          state.activeQuestionIndex += 1;
          renderReviewWorkspace(state, ctx);
        }
      };
    });
    pillsGrid.querySelector('.save-custom-score-btn').onclick = async () => {
      const raw = Number(pillsGrid.querySelector('.custom-score-inp').value);
      const maxP = Number(ans.max_points) || 0;
      const val = Number.isFinite(raw) ? Math.min(maxP, Math.max(0, raw)) : 0;
      if (await persistAnswerScore(supabase, ans, val)) {
        state.activeQuestionIndex += 1;
        renderReviewWorkspace(state, ctx);
      }
    };
  }

  card.querySelector('.prev-card-btn').onclick = () => {
    if (state.activeQuestionIndex > 0) {
      state.activeQuestionIndex -= 1;
      renderReviewWorkspace(state, ctx);
    }
  };
  card.querySelector('.next-card-btn').onclick = () => {
    state.activeQuestionIndex += 1;
    renderReviewWorkspace(state, ctx);
  };

  let touchStartX = 0;
  let touchStartY = 0;
  card.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  card.addEventListener('touchend', (e) => {
    if (e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) {
      state.activeQuestionIndex += 1;
      renderReviewWorkspace(state, ctx);
    } else if (state.activeQuestionIndex > 0) {
      state.activeQuestionIndex -= 1;
      renderReviewWorkspace(state, ctx);
    }
  }, { passive: true });

  wrap.appendChild(card);
}

export async function renderReviewWorkspace(state, ctx) {
  const wrap = el('review-workspace');
  const toolbar = el('review-toolbar');
  if (!wrap) return;
  wrap.innerHTML = '';

  const activeAttempt = state.activeAttemptId
    ? (state.attempts ?? []).find((a) => a.id === state.activeAttemptId)
    : null;

  if (!activeAttempt) {
    if (toolbar) toolbar.classList.remove('hidden');
    renderStudentQueue(wrap, state, ctx);
    return;
  }

  if (toolbar) toolbar.classList.add('hidden');
  await renderStudentGradingView(wrap, state, activeAttempt, ctx);
}
