import { EXAM_CONFIG } from '../core/config.js';
import {
  escapeHtml,
  normalizeEgyptPhone,
  validateStudentPin,
  filterQuestionsUnified,
  classifyAttemptLifecycle,
  fetchWithTimeout,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove
} from '../core/exam-core.js';
import { renderMathInlineHtml, renderModelAnswerBlocksHtml } from '../core/math-html.js';
import { EGYPT_GRADES, getGradeLabel } from '../core/grades.js';

const STUDENT_SESSION_KEY = 'exam_portal_student_session';
const el = (id) => document.getElementById(id);

const state = {
  phone: '',
  pin: '',
  data: null,
  selectedAttemptId: null,
  detailTypeFilter: 'all',
  detailStatusFilter: 'all',
  detailExpandedIds: new Set()
};

const NETWORK_ERR_AR =
  'تعذر الاتصال بالخادم — تأكد من الإنترنت أو بدّل بين الواي فاي وباقة الموبايل، وافتح الرابط في Google Chrome.';

async function callDashboard(payload, { retries = 1, timeoutMs = 15000 } = {}) {
  const url = `${EXAM_CONFIG.SUPABASE_URL}/functions/v1/student-dashboard`;
  const headers = {
    'Content-Type': 'application/json',
    apikey: EXAM_CONFIG.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${EXAM_CONFIG.SUPABASE_ANON_KEY}`
  };
  const body = JSON.stringify(payload);

  for (let attempt = 0; attempt <= retries; attempt++) {
    let res;
    try {
      res = await fetchWithTimeout(url, { method: 'POST', headers, body }, timeoutMs);
    } catch (_e) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw new Error(NETWORK_ERR_AR);
    }

    if (res.status >= 500 && attempt < retries) {
      await new Promise((r) => setTimeout(r, 600));
      continue;
    }

    let data = null;
    let jsonOk = false;
    try {
      data = await res.json();
      jsonOk = Boolean(data && typeof data === 'object');
    } catch (_e) {
      jsonOk = false;
    }
    if (!jsonOk) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw new Error(NETWORK_ERR_AR);
    }
    if (!res.ok) throw new Error(data.error || 'تعذر تحميل بيانات الطالب.');
    return data;
  }
  throw new Error(NETWORK_ERR_AR);
}

function formatArDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('ar-EG');
  } catch (_e) {
    return String(iso);
  }
}

function renderMultilineHtml(text) {
  return renderMathInlineHtml(text);
}

function formatAnswerText(item) {
  if (item.selected_choice) {
    const ch = String(item.selected_choice);
    const isLtrInterval = /^[\[\]0-9٠-٩.,٫\s−\-+∞π°/]+$/.test(ch) && /[\[\]∞]/.test(ch);
    return isLtrInterval
      ? `<span class="math-ltr">${escapeHtml(ch)}</span>`
      : renderMathInlineHtml(ch);
  }
  const tpl = item.template_values;
  if (tpl && typeof tpl === 'object' && Object.keys(tpl).length > 0) {
    return `<span class="math-ltr">${escapeHtml(Object.values(tpl).join(' | '))}</span>`;
  }
  return '<span style="color:var(--slate-500);">بدون إجابة نصية</span>';
}

function formatModelAnswerHtml(item) {
  let html = renderModelAnswerBlocksHtml(item.correct_answer, item.reference_steps);
  if (String(item.ai_feedback_ar != null ? item.ai_feedback_ar : '').trim()) {
    html += `<div class="whisper-box" style="margin-top:8px;"><strong>ملاحظة التصحيح:</strong> ${renderMathInlineHtml(item.ai_feedback_ar)}</div>`;
  }
  return html;
}

function openPhotoLightbox(url) {
  if (!url) return;
  const overlay = document.createElement('div');
  overlay.className = 'photo-lightbox';
  overlay.innerHTML = `
    <button type="button" class="photo-lightbox-close" aria-label="إغلاق">✕ إغلاق</button>
    <img src="${escapeHtml(url)}" alt="صورة الحل" />
  `;
  overlay.onclick = (e) => {
    if (e.target === overlay || e.target.classList.contains('photo-lightbox-close')) overlay.remove();
  };
  document.body.appendChild(overlay);
}

function renderProfileHeader() {
  const { student, attempts, available_exams } = state.data;
  const confirmedAttempts = (attempts != null ? attempts : []).filter((a) => a.status === 'confirmed');
  const confirmedCount = confirmedAttempts.length;
  const availableCount = (available_exams != null ? available_exams : []).length;
  const avgPct = confirmedAttempts.length
    ? Math.round(
        confirmedAttempts.reduce((sum, a) => {
          const max = Number(a.max_total_score) || 0;
          return sum + (max > 0 ? ((Number(a.total_score) || 0) / max) * 100 : 0);
        }, 0) / confirmedAttempts.length
      )
    : null;
  const gradeOptions = EGYPT_GRADES.map(
    (g) => `<option value="${g.id}" ${student.grade_level === g.id ? 'selected' : ''}>${escapeHtml(g.label)} (${escapeHtml(g.short)})</option>`
  ).join('');

  const card = el('dash-profile-card');
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
      <div>
        <div style="font-size:0.82rem;color:var(--slate-600);font-weight:800;">مرحباً يا بطل 👋</div>
        <h1 style="font-size:1.25rem;font-weight:900;">${escapeHtml(student.full_name)}</h1>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px;">
          ${student.grade_level ? `<span class="badge badge-info">${escapeHtml(getGradeLabel(student.grade_level))}</span>` : '<span class="badge badge-warn">اختر صفك الدراسي</span>'}
          <span class="math-ltr" style="font-size:0.84rem;color:var(--slate-600);">${escapeHtml(student.student_phone)}</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap;">
          <select id="dash-grade-sel" class="exam-input" style="max-width:210px;padding:6px 8px;font-size:1rem;">
            <option value="">اختر الصف الدراسي...</option>
            ${gradeOptions}
          </select>
          <button id="btn-save-grade" type="button" class="btn-secondary" style="padding:6px 10px;font-size:0.82rem;">حفظ الصف</button>
        </div>
      </div>
      <div class="stats-grid-3">
        <div class="stat-box indigo">
          <div class="stat-label">امتحانات محلولة</div>
          <div class="stat-val math-ltr">${confirmedCount}</div>
        </div>
        <div class="stat-box emerald">
          <div class="stat-label">متاحة الآن</div>
          <div class="stat-val math-ltr">${availableCount}</div>
        </div>
        <div class="stat-box amber">
          <div class="stat-label">المتوسط العام</div>
          <div class="stat-val math-ltr">${avgPct === null ? '—' : `${avgPct}%`}</div>
        </div>
      </div>
    </div>
  `;

  el('btn-save-grade').onclick = async () => {
    const gradeVal = el('dash-grade-sel').value;
    const btn = el('btn-save-grade');
    btn.disabled = true;
    try {
      state.data = await callDashboard({
        student_phone: state.phone,
        pin_code: state.pin,
        action: 'update_grade',
        grade_level: gradeVal
      });
      renderDashboard();
    } catch (err) {
      alert(err.message);
      btn.disabled = false;
    }
  };
}

function buildExamHref(examId, shortCode) {
  if (shortCode) return `e/?c=${encodeURIComponent(shortCode)}`;
  return `exam.html?exam=${encodeURIComponent(examId)}`;
}

function renderRetakeGrants() {
  const wrap = el('dash-retakes-wrap');
  const grants = state.data && state.data.retake_grants != null ? state.data.retake_grants : [];
  wrap.innerHTML = '';
  for (const g of grants) {
    const card = document.createElement('div');
    card.className = 'retake-card';
    card.innerHTML = `
      <div>
        <div style="font-weight:900;color:#92400e;font-size:1rem;">🔄 إعادة امتحان متاحة لك</div>
        <div style="font-size:0.88rem;color:#78350f;margin-top:2px;">
          <strong>${escapeHtml(g.title)}</strong> — متاح حتى <span class="math-ltr">${escapeHtml(formatArDate(g.expires_at))}</span>
        </div>
      </div>
      <a href="${escapeHtml(buildExamHref(g.exam_id, g.short_code))}" class="btn-primary" style="width:auto;background:#d97706;text-decoration:none;">
        بدء الإعادة الآن ←
      </a>
    `;
    wrap.appendChild(card);
  }
}

function renderAvailableExams() {
  const wrap = el('dash-available-wrap');
  if (!wrap) return;
  const available = state.data && state.data.available_exams != null ? state.data.available_exams : [];

  const card = document.createElement('div');
  card.className = 'exam-card';
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <h2 style="font-size:1.05rem;font-weight:900;">📝 امتحانات متاحة الآن لصفك</h2>
      <span class="badge ${available.length > 0 ? 'badge-ok' : ''}">${available.length} متاح</span>
    </div>
    <div class="avail-list" style="margin-top:10px;display:flex;flex-direction:column;gap:10px;"></div>
  `;
  const list = card.querySelector('.avail-list');
  if (available.length === 0) {
    list.innerHTML = '<div class="empty-state-box">لا توجد امتحانات متاحة حالياً لصفك — عند نشر امتحان جديد سيظهر هنا تلقائياً ✅</div>';
  } else {
    for (const ex of available) {
      const item = document.createElement('div');
      item.className = 'review-queue-card';
      item.innerHTML = `
        <div>
          <div style="font-weight:900;font-size:1rem;">${escapeHtml(ex.title || 'امتحان')}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
            ${ex.grade_level ? `<span class="badge">${escapeHtml(getGradeLabel(ex.grade_level))}</span>` : ''}
            <span class="badge badge-info">المدة: ${escapeHtml(ex.duration_minutes)} دقيقة</span>
            ${ex.short_code ? `<span class="badge math-ltr">c=${escapeHtml(ex.short_code)}</span>` : ''}
          </div>
          <div style="font-size:0.78rem;color:var(--slate-600);margin-top:4px;">
            يُغلق: ${escapeHtml(formatArDate(ex.close_at))}
          </div>
        </div>
        <a href="${escapeHtml(buildExamHref(ex.id, ex.short_code))}" class="btn-primary" style="width:auto;text-decoration:none;padding:9px 16px;">
          ابدأ الامتحان الآن ←
        </a>
      `;
      list.appendChild(item);
    }
  }
  wrap.innerHTML = '';
  wrap.appendChild(card);
}

function renderExamsList() {
  const listEl = el('dash-exams-list');
  const attempts = state.data && state.data.attempts != null ? state.data.attempts : [];
  const serverNowMs = state.data && state.data.server_now ? Date.parse(state.data.server_now) : Date.now();
  listEl.innerHTML = '';

  if (attempts.length === 0) {
    listEl.innerHTML = '<p style="color:var(--slate-600);font-size:0.92rem;">لم تشارك في أي امتحان حتى الآن.</p>';
    return;
  }

  for (const a of attempts) {
    const row = document.createElement('div');
    row.className = 'review-queue-card';
    row.style.marginBottom = '10px';
    const lifecycle = classifyAttemptLifecycle(a, serverNowMs);
    const isConfirmed = lifecycle === 'confirmed';
    const isLive = lifecycle === 'live_solving';
    const isExpired = lifecycle === 'expired_unsubmitted';
    const statusBadge = isConfirmed
      ? '<span class="badge badge-ok">تم الاعتماد ✓</span>'
      : isLive
        ? '<span class="badge badge-warn">قيد الحل</span>'
        : isExpired
          ? '<span class="badge badge-danger">انتهى الوقت دون تسليم</span>'
          : '<span class="badge badge-warn">في انتظار تصحيح ومراجعة المعلم</span>';
    const unlockBadge = isConfirmed
      ? a.model_answers_unlocked
        ? '<span class="badge badge-info">نموذج الإجابة متاح</span>'
        : '<span class="badge badge-warn">نموذج الإجابة يفتح بعد انتهاء الموعد</span>'
      : '';

    row.innerHTML = `
      <div>
        <div style="font-weight:900;font-size:1rem;">${escapeHtml((a.exam && a.exam.title) || 'امتحان')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
          ${a.exam && a.exam.grade_level ? `<span class="badge">${escapeHtml(getGradeLabel(a.exam.grade_level))}</span>` : ''}
          ${statusBadge}
          ${unlockBadge}
        </div>
        <div style="font-size:0.78rem;color:var(--slate-600);margin-top:4px;">${escapeHtml(formatArDate(a.started_at))}</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        ${
          isConfirmed
            ? `<div class="math-ltr" style="font-size:1.2rem;font-weight:900;color:var(--primary);">${escapeHtml(a.total_score != null ? a.total_score : 0)} / ${escapeHtml(a.max_total_score)}</div>
               <button type="button" class="btn-secondary view-detail-btn" style="padding:8px 14px;">التفاصيل ←</button>`
            : isLive
              ? `<a href="${escapeHtml(buildExamHref((a.exam && a.exam.id) || '', a.exam ? a.exam.short_code : ''))}" class="btn-primary" style="text-decoration:none;padding:8px 14px;">متابعة الامتحان ←</a>`
              : isExpired
                ? '<span style="font-size:0.86rem;font-weight:800;color:var(--rose-dark);">لم يتم التسليم في الوقت المحدد</span>'
                : '<span style="font-size:0.86rem;font-weight:800;color:var(--slate-500);">الدرجة قيد المراجعة</span>'
        }
      </div>
    `;

    const detailBtn = row.querySelector('.view-detail-btn');
    if (detailBtn) {
      detailBtn.onclick = () => {
        state.selectedAttemptId = a.attempt_id;
        const targetHash = '#attempt=' + encodeURIComponent(a.attempt_id);
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
        renderDashboard();
      };
    }
    listEl.appendChild(row);
  }
}

function renderAttemptDetail(attempt) {
  const detailEl = el('dash-detail');
  const items = attempt.items != null ? attempt.items : [];
  const rightCount = items.filter((i) => i.outcome === 'correct').length;
  const partialCount = items.filter((i) => i.outcome === 'partial').length;
  const wrongCount = items.filter((i) => i.outcome === 'wrong').length;

  const filteredItems = filterQuestionsUnified(items, {
    typeFilter: state.detailTypeFilter,
    statusFilter: state.detailStatusFilter
  });

  detailEl.innerHTML = `
    <div class="exam-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <button id="btn-back-dash" type="button" class="btn-secondary" style="padding:8px 14px;">→ رجوع لامتحاناتي</button>
        <div class="math-ltr" style="font-size:1.4rem;font-weight:900;color:var(--primary);">${escapeHtml(attempt.total_score != null ? attempt.total_score : 0)} / ${escapeHtml(attempt.max_total_score)}</div>
      </div>
      <h2 style="font-size:1.1rem;font-weight:900;margin-top:10px;">${escapeHtml((attempt.exam && attempt.exam.title) || '')}</h2>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
        <span class="badge badge-ok">صحيح: ${rightCount}</span>
        ${partialCount > 0 ? `<span class="badge badge-warn">درجة جزئية: ${partialCount}</span>` : ''}
        <span class="badge badge-danger">خطأ: ${wrongCount}</span>
        <span class="badge ${attempt.model_answers_unlocked ? 'badge-info' : 'badge-warn'}">
          ${attempt.model_answers_unlocked ? '🔓 نموذج الإجابة متاح' : '🔒 نموذج الإجابة مقفول حتى انتهاء الموعد'}
        </span>
      </div>
      ${
        !attempt.model_answers_unlocked
          ? `<div style="margin-top:12px;background:#fffbeb;border:1.5px solid #fcd34d;color:#92400e;border-radius:10px;padding:10px 12px;font-size:0.88rem;font-weight:800;">
               🔒 الامتحان ما زال مفتوحاً لباقي الطلاب — سيظهر نموذج الإجابة والخطوات الصحيحة تلقائياً بعد انتهاء الموعد في
               <span class="math-ltr">${escapeHtml(formatArDate(attempt.exam ? attempt.exam.close_at : ''))}</span>.
             </div>`
          : ''
      }
    </div>
    <div id="dash-detail-items" class="exam-card">
      <div class="filter-panel">
        <div class="filter-row">
          <span class="filter-label">نوع السؤال:</span>
          <button type="button" class="filter-pill${state.detailTypeFilter === 'all' ? ' active' : ''}" data-dtype="all">الكل</button>
          <button type="button" class="filter-pill${state.detailTypeFilter === 'mcq' ? ' active' : ''}" data-dtype="mcq">اختيار من متعدد</button>
          <button type="button" class="filter-pill${state.detailTypeFilter === 'written' ? ' active' : ''}" data-dtype="written">مقالي / خطوات</button>
        </div>
        <div class="filter-row">
          <span class="filter-label">النتيجة:</span>
          <button type="button" class="filter-pill${state.detailStatusFilter === 'all' ? ' active' : ''}" data-dstat="all">الكل</button>
          <button type="button" class="filter-pill${state.detailStatusFilter === 'correct' ? ' active' : ''}" data-dstat="correct">صحيح ✓</button>
          <button type="button" class="filter-pill${state.detailStatusFilter === 'partial' ? ' active' : ''}" data-dstat="partial">درجة جزئية</button>
          <button type="button" class="filter-pill${state.detailStatusFilter === 'wrong' ? ' active' : ''}" data-dstat="wrong">خطأ ✕</button>
          <button type="button" class="filter-pill${state.detailStatusFilter === 'unanswered' ? ' active' : ''}" data-dstat="unanswered">لم يُحل</button>
        </div>
        <div class="filter-row" style="justify-content:space-between;">
          <span style="font-size:0.82rem;font-weight:800;color:var(--slate-600);">المعروض: ${filteredItems.length} من ${items.length}</span>
          <div style="display:flex;gap:6px;">
            <button id="btn-dash-expand-all" type="button" class="btn-secondary" style="padding:4px 10px;font-size:0.8rem;">توسيع الكل</button>
            <button id="btn-dash-collapse-all" type="button" class="btn-secondary" style="padding:4px 10px;font-size:0.8rem;">طي الكل</button>
          </div>
        </div>
      </div>
      <div id="dash-items-list"></div>
    </div>
  `;

  el('btn-back-dash').onclick = () => {
    state.selectedAttemptId = null;
    state.detailTypeFilter = 'all';
    state.detailStatusFilter = 'all';
    state.detailExpandedIds.clear();
    if (window.location.hash.indexOf('#attempt=') === 0) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    renderDashboard();
  };

  detailEl.querySelectorAll('[data-dtype]').forEach((b) => {
    b.onclick = () => {
      state.detailTypeFilter = b.dataset.dtype;
      renderAttemptDetail(attempt);
    };
  });
  detailEl.querySelectorAll('[data-dstat]').forEach((b) => {
    b.onclick = () => {
      state.detailStatusFilter = b.dataset.dstat;
      renderAttemptDetail(attempt);
    };
  });
  el('btn-dash-expand-all').onclick = () => {
    filteredItems.forEach((it) => state.detailExpandedIds.add(it.order_index));
    renderAttemptDetail(attempt);
  };
  el('btn-dash-collapse-all').onclick = () => {
    state.detailExpandedIds.clear();
    renderAttemptDetail(attempt);
  };

  const itemsWrap = el('dash-items-list');
  if (filteredItems.length === 0) {
    itemsWrap.innerHTML = '<p style="color:var(--slate-600);font-size:0.9rem;padding:8px 0;">لا توجد أسئلة مطابقة لهذا الفلتر.</p>';
    return;
  }

  for (const item of filteredItems) {
    const cls = item.outcome === 'correct' ? 'is-correct' : item.outcome === 'partial' ? 'is-partial' : 'is-wrong';
    const badgeCls = item.outcome === 'correct' ? 'badge-ok' : item.outcome === 'partial' ? 'badge-warn' : 'badge-danger';
    const badgeLabel = item.outcome === 'correct' ? 'إجابة صحيحة ✓' : item.outcome === 'partial' ? 'درجة جزئية' : 'إجابة خاطئة ✕';
    const isExpanded = state.detailExpandedIds.has(item.order_index);

    const box = document.createElement('div');
    box.className = `q-breakdown ${cls}`;
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge ${badgeCls}">سؤال ${escapeHtml(item.order_index)} — ${badgeLabel}</span>
          <span class="badge badge-info">${item.question_type === 'mcq' ? 'اختيار من متعدد' : 'مقالي / خطوات'}</span>
          ${item.teacher_note || item.teacher_audio_url ? `<span class="badge badge-info">${item.teacher_audio_url ? '🎙️ ملاحظة صوتية' : '💬 ملاحظة المعلم'}</span>` : ''}
          <strong class="math-ltr">${escapeHtml(item.earned_score)} / ${escapeHtml(item.max_points)}</strong>
        </div>
        <button type="button" class="btn-secondary q-expand-btn" style="padding:5px 12px;font-size:0.82rem;">
          ${isExpanded ? 'إخفاء التفاصيل ▴' : 'عرض إجابتي والنموذج ▾'}
        </button>
      </div>
      <div style="font-weight:800;font-size:1.05rem;line-height:1.85;margin-top:8px;">${renderMultilineHtml(item.prompt_text)}</div>
      <div class="q-detail-body${isExpanded ? '' : ' hidden'}">
        ${item.diagram_url ? `<img src="${escapeHtml(item.diagram_url)}" loading="lazy" class="tinder-photo" style="margin-top:8px;" alt="رسمة السؤال" />` : ''}
        <div class="tinder-compare-grid" style="margin-top:10px;margin-bottom:0;">
          <div class="tinder-answer-box">
            <div style="font-size:0.82rem;color:var(--slate-600);font-weight:800;margin-bottom:4px;">إجابتك:</div>
            <div style="font-weight:900;font-size:1rem;">${formatAnswerText(item)}</div>
            ${item.photo_preview_url ? `<img src="${escapeHtml(item.photo_preview_url)}" loading="lazy" class="tinder-photo student-dash-photo" alt="صورة حلك" title="اضغط للتكبير" />` : ''}
            ${item.teacher_note ? `<div style="margin-top:6px;font-size:0.84rem;color:#3730a3;font-weight:800;">ملاحظة المعلم: ${renderMultilineHtml(item.teacher_note)}</div>` : ''}
            ${item.teacher_audio_url ? `<div style="margin-top:8px;"><div style="font-size:0.82rem;color:#3730a3;font-weight:800;margin-bottom:4px;">🎙️ ملاحظة صوتية من المعلم:</div><audio controls preload="none" src="${escapeHtml(item.teacher_audio_url)}" class="teacher-audio-player"></audio></div>` : ''}
          </div>
          ${
            attempt.model_answers_unlocked
              ? `<div>
                   <div style="font-size:0.82rem;color:#065f46;font-weight:900;margin-bottom:6px;">نموذج الإجابة والخطوات:</div>
                   ${formatModelAnswerHtml(item)}
                 </div>`
              : `<div class="box-locked">🔒 نموذج الإجابة يظهر بعد انتهاء موعد الامتحان (حتى لا تتسرب الإجابات قبل الإغلاق).</div>`
          }
        </div>
      </div>
    `;
    const expBtn = box.querySelector('.q-expand-btn');
    const bodyEl = box.querySelector('.q-detail-body');
    expBtn.onclick = () => {
      const next = bodyEl.classList.contains('hidden');
      bodyEl.classList.toggle('hidden', !next);
      expBtn.textContent = next ? 'إخفاء التفاصيل ▴' : 'عرض إجابتي والنموذج ▾';
      if (next) state.detailExpandedIds.add(item.order_index);
      else state.detailExpandedIds.delete(item.order_index);
    };
    const photo = box.querySelector('.student-dash-photo');
    if (photo) photo.onclick = () => openPhotoLightbox(item.photo_preview_url);
    itemsWrap.appendChild(box);
  }
}

function readAttemptIdFromHash() {
  const m = String(window.location.hash || '').match(/^#attempt=(.+)$/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch (_e) {
    return m[1];
  }
}

window.addEventListener('hashchange', () => {
  if (!state.data) return;
  const hashAttemptId = readAttemptIdFromHash();
  if (hashAttemptId !== state.selectedAttemptId) {
    state.selectedAttemptId = hashAttemptId;
    if (!hashAttemptId) {
      state.detailTypeFilter = 'all';
      state.detailStatusFilter = 'all';
      state.detailExpandedIds.clear();
    }
    renderDashboard();
  }
});

function renderDashboard() {
  el('dash-login').classList.add('hidden');
  el('btn-dash-logout').classList.remove('hidden');

  if (!state.selectedAttemptId) {
    const hashAttemptId = readAttemptIdFromHash();
    if (hashAttemptId) state.selectedAttemptId = hashAttemptId;
  }

  const selected = state.selectedAttemptId
    ? ((state.data && state.data.attempts != null ? state.data.attempts : [])).find((a) => a.attempt_id === state.selectedAttemptId)
    : null;

  if (selected && selected.status === 'confirmed') {
    el('dash-home').classList.add('hidden');
    el('dash-detail').classList.remove('hidden');
    renderAttemptDetail(selected);
    return;
  }

  state.selectedAttemptId = null;
  el('dash-detail').classList.add('hidden');
  el('dash-home').classList.remove('hidden');
  renderProfileHeader();
  renderRetakeGrants();
  renderAvailableExams();
  renderExamsList();
}

async function refreshDashboard() {
  if (!state.phone || !state.pin) return;
  state.data = await callDashboard({ student_phone: state.phone, pin_code: state.pin });
  renderDashboard();
}

const savedPhone = safeStorageGet(localStorage, 'exam_student_phone');
if (savedPhone) el('dash-phone').value = savedPhone;

el('dash-login-form').onsubmit = async (e) => {
  e.preventDefault();
  el('dash-login-error').textContent = '';
  const phone = normalizeEgyptPhone(el('dash-phone').value);
  const pinCheck = validateStudentPin(el('dash-pin').value);
  if (!phone || !pinCheck.ok) {
    el('dash-login-error').textContent = 'اكتب رقم هاتفك المصري والكود السري (4–6 أرقام).';
    return;
  }

  const btn = el('btn-dash-login');
  btn.disabled = true;
  btn.textContent = 'جاري التحميل...';
  try {
    state.phone = phone;
    state.pin = pinCheck.pin;
    state.data = await callDashboard({ student_phone: phone, pin_code: pinCheck.pin });
    safeStorageSet(localStorage, 'exam_student_phone', phone);
    safeStorageSet(sessionStorage, STUDENT_SESSION_KEY, JSON.stringify({ phone, pin: pinCheck.pin }));
    renderDashboard();
  } catch (err) {
    el('dash-login-error').textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'عرض لوحتي ودرجاتي ←';
  }
};

el('btn-dash-refresh').onclick = async () => {
  const btn = el('btn-dash-refresh');
  if (btn.disabled) return;
  btn.disabled = true;
  const origText = btn.textContent;
  btn.textContent = '⏳ جاري التحديث...';
  try {
    await refreshDashboard();
  } catch (err) {
    const listEl = el('dash-exams-list');
    if (listEl) {
      let errBanner = el('dash-refresh-err');
      if (!errBanner) {
        errBanner = document.createElement('p');
        errBanner.id = 'dash-refresh-err';
        errBanner.style.cssText = 'color:var(--rose);font-size:0.84rem;font-weight:800;margin-bottom:8px;';
        listEl.prepend(errBanner);
      }
      errBanner.textContent = err.message || NETWORK_ERR_AR;
    }
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
};
el('btn-dash-logout').onclick = () => {
  state.phone = '';
  state.pin = '';
  state.data = null;
  state.selectedAttemptId = null;
  safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
  window.location.href = 'index.html?logout=1';
};

(async function autoLoginFromPortal() {
  const raw = safeStorageGet(sessionStorage, STUDENT_SESSION_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.phone || !parsed.pin) {
      safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
      return;
    }
    state.phone = parsed.phone;
    state.pin = parsed.pin;
    state.data = await callDashboard({ student_phone: parsed.phone, pin_code: parsed.pin });
    renderDashboard();
  } catch (err) {
    if (err && err.message === NETWORK_ERR_AR) {
      el('dash-login-error').textContent = err.message;
      return;
    }
    state.phone = '';
    state.pin = '';
    safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
  }
})();
