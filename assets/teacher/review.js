import {
  escapeHtml,
  filterQuestionsUnified,
  classifyAnswerOutcome,
  buildHalfPointSteps,
  buildQuickScoreOptions,
  computeAttemptTotalScore,
  findNextUnconfirmedAttemptId,
  classifyAttemptLifecycle,
  findFirstUngradedIndex,
  computeAttemptDurationSeconds,
  buildWhatsAppPhoneUrl,
  buildWhatsAppExamReport,
  isModelAnswerUnlocked,
  normalizeRotationDeg,
  computeRotatedBoxSize,
  shouldTriggerCardSwipe
} from '../core/exam-core.js?v=20261226n';
import { renderMathInlineHtml, renderModelAnswerBlocksHtml, formatCorrectAnswerValue } from '../core/math-html.js?v=20261226n';

const el = (id) => document.getElementById(id);
let reviewRenderSeq = 0;
let liveAutoTimer = null;
let liveControlsWired = false;
let activeRecorderCleanup = null;
const photoRotationMap = new Map();

function drawRotatedImageToCanvas(canvas, img, angleDeg, scale = 1) {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return;
  const deg = normalizeRotationDeg(angleDeg);
  const dims = computeRotatedBoxSize(natW, natH, deg);
  const drawW = Math.max(1, Math.round(natW * scale));
  const drawH = Math.max(1, Math.round(natH * scale));
  canvas.width = Math.max(1, Math.round(dims.width * scale));
  canvas.height = Math.max(1, Math.round(dims.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export function stopActiveRecorder() {
  if (typeof activeRecorderCleanup === 'function') {
    const fn = activeRecorderCleanup;
    activeRecorderCleanup = null;
    fn();
  }
}

export function stopLiveAutoRefresh() {
  if (liveAutoTimer) {
    clearInterval(liveAutoTimer);
    liveAutoTimer = null;
  }
  const autoChk = el('chk-review-auto-refresh');
  if (autoChk) autoChk.checked = false;
}

function collectAttemptStoragePaths(attempt) {
  const paths = [];
  for (const x of attempt?.answers ?? []) {
    if (x.photo_path) paths.push(x.photo_path);
    if (x.teacher_audio_path) paths.push(x.teacher_audio_path);
  }
  return paths;
}

const SIGNED_URL_TTL_MS = 50 * 60 * 1000;
const signedUrlCache = new Map();

function invalidateSignedUrl(path) {
  if (!path) return;
  signedUrlCache.delete(path);
}

async function prefetchSignedUrls(supabase, paths) {
  const now = Date.now();
  const missing = [];
  const seen = new Set();
  for (const raw of paths ?? []) {
    const p = raw ? String(raw).trim() : '';
    if (!p || seen.has(p)) continue;
    seen.add(p);
    const cached = signedUrlCache.get(p);
    if (cached && cached.expiresAt > now) continue;
    missing.push(p);
  }
  if (missing.length === 0) return;
  try {
    const { data } = await supabase.storage.from('exam-uploads').createSignedUrls(missing, 3600);
    const expiresAt = Date.now() + SIGNED_URL_TTL_MS;
    for (const item of data ?? []) {
      if (item?.path && item?.signedUrl) {
        signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt });
      }
    }
  } catch {
    // individual fallback handled by getPhotoSignedUrl
  }
}

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return { mimeType: 'audio/webm', ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/mp4', ext: 'm4a' }
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: 'audio/webm', ext: 'webm' };
}

function formatRecTime(sec) {
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function countAnswered(answers) {
  return (answers ?? []).filter((x) => {
    if (String(x.selected_choice ?? '').trim()) return true;
    if (x.photo_path) return true;
    const tpl = x.template_values;
    if (tpl && typeof tpl === 'object' && Object.values(tpl).some((v) => String(v ?? '').trim())) return true;
    return false;
  }).length;
}

function wireLiveMonitorControls(state, ctx) {
  if (liveControlsWired) return;
  const refreshBtn = el('btn-review-live-refresh');
  const autoChk = el('chk-review-auto-refresh');
  if (!refreshBtn && !autoChk) return;
  liveControlsWired = true;

  if (refreshBtn) {
    refreshBtn.onclick = async () => {
      if (!ctx.refreshAttemptsOnly) return;
      refreshBtn.disabled = true;
      const orig = refreshBtn.textContent;
      refreshBtn.textContent = 'جاري التحديث...';
      try {
        await ctx.refreshAttemptsOnly();
      } finally {
        refreshBtn.disabled = false;
        refreshBtn.textContent = orig;
      }
    };
  }

  if (autoChk) {
    autoChk.onchange = () => {
      if (liveAutoTimer) {
        clearInterval(liveAutoTimer);
        liveAutoTimer = null;
      }
      if (autoChk.checked) {
        liveAutoTimer = setInterval(() => {
          if (document.hidden) return;
          if (!el('tab-review') || el('tab-review').classList.contains('hidden')) return;
          if (state.activeAttemptId) return;
          if (ctx.refreshAttemptsOnly) ctx.refreshAttemptsOnly();
        }, 20_000);
      }
    };
  }
}

async function getPhotoSignedUrl(supabase, path) {
  if (!path) return '';
  const key = String(path).trim();
  if (!key) return '';
  const cached = signedUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }
  try {
    const { data } = await supabase.storage.from('exam-uploads').createSignedUrl(key, 3600);
    const url = data?.signedUrl ?? '';
    if (url) {
      signedUrlCache.set(key, { url, expiresAt: Date.now() + SIGNED_URL_TTL_MS });
    }
    return url;
  } catch {
    return '';
  }
}

function renderBiDiPromptHtml(text) {
  return renderMathInlineHtml(text);
}

function formatStudentAnswerText(ans) {
  if (ans.selected_choice) {
    const ch = String(ans.selected_choice);
    const isLtrInterval = /^[\[\]0-9٠-٩.,٫\s−\-+∞π°/]+$/.test(ch) && /[\[\]∞]/.test(ch);
    return isLtrInterval
      ? `<span class="math-ltr">${escapeHtml(ch)}</span>`
      : renderMathInlineHtml(ch);
  }
  const tpl = ans.template_values;
  if (tpl && typeof tpl === 'object' && Object.keys(tpl).length > 0) {
    return `<span class="math-ltr">${escapeHtml(Object.values(tpl).join(' | '))}</span>`;
  }
  return '<span style="color:var(--slate-500);">بدون إجابة نصية</span>';
}

function formatModelFinalOnlyHtml(ans) {
  if (!formatCorrectAnswerValue(ans.correct_answer).trim()) {
    return '<div class="model-box"><div class="model-final">انظر خطوات الحل بالأسفل</div></div>';
  }
  return renderModelAnswerBlocksHtml(ans.correct_answer, '');
}

function formatModelStepsOnlyHtml(ans) {
  if (!String(ans.reference_steps ?? '').trim()) return '';
  return renderModelAnswerBlocksHtml('', ans.reference_steps);
}

function openPhotoLightbox(url, opts = {}) {
  if (!url) return;
  const onRotate = typeof opts.onRotate === 'function' ? opts.onRotate : null;
  let angle = normalizeRotationDeg(opts.initialAngle || 0);
  let zoom = 1;
  let sourceImg = null;
  let closed = false;

  const overlay = document.createElement('div');
  overlay.className = 'photo-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="lightbox-bar">
      <div class="lightbox-controls">
        <button type="button" class="lb-btn" id="lb-rot-ccw">↺ يسار ٩٠°</button>
        <button type="button" class="lb-btn" id="lb-rot-cw">↻ يمين ٩٠°</button>
        <button type="button" class="lb-btn" id="lb-zoom-out">🔍−</button>
        <span class="lb-zoom-label" id="lb-zoom-val">100%</span>
        <button type="button" class="lb-btn" id="lb-zoom-in">🔍+</button>
        <button type="button" class="lb-btn" id="lb-zoom-fit">ملاءمة</button>
      </div>
      <button type="button" class="lb-btn close" id="lb-close">✕ إغلاق</button>
    </div>
    <div class="lightbox-stage" id="lb-stage">
      <canvas id="lb-canvas"></canvas>
    </div>
  `;

  const stage = overlay.querySelector('#lb-stage');
  const canvas = overlay.querySelector('#lb-canvas');
  const zoomLabel = overlay.querySelector('#lb-zoom-val');

  const computeFitScale = () => {
    if (!sourceImg) return 1;
    const natW = sourceImg.naturalWidth || sourceImg.width;
    const natH = sourceImg.naturalHeight || sourceImg.height;
    const dims = computeRotatedBoxSize(natW, natH, angle);
    const stageW = Math.max(200, (stage.clientWidth || window.innerWidth) - 24);
    const stageH = Math.max(200, (stage.clientHeight || window.innerHeight - 90) - 24);
    return Math.min(stageW / Math.max(1, dims.width), stageH / Math.max(1, dims.height), 1);
  };

  const renderLightbox = () => {
    if (closed || !sourceImg) return;
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    const baseFit = computeFitScale();
    drawRotatedImageToCanvas(canvas, sourceImg, angle, baseFit * zoom);
  };

  const rotateBy = (delta) => {
    angle = normalizeRotationDeg(angle + delta);
    if (onRotate) onRotate(angle);
    renderLightbox();
  };

  const setZoom = (nextZoom) => {
    zoom = Math.max(0.25, Math.min(3, Math.round(nextZoom * 4) / 4));
    renderLightbox();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'r' || e.key === 'R') rotateBy(90);
    else if (e.key === '+' || e.key === '=') setZoom(zoom + 0.25);
    else if (e.key === '-') setZoom(zoom - 0.25);
  };

  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown);
    canvas.width = 0;
    canvas.height = 0;
    sourceImg = null;
    overlay.remove();
  };

  overlay.querySelector('#lb-rot-ccw').onclick = () => rotateBy(-90);
  overlay.querySelector('#lb-rot-cw').onclick = () => rotateBy(90);
  overlay.querySelector('#lb-zoom-out').onclick = () => setZoom(zoom - 0.25);
  overlay.querySelector('#lb-zoom-in').onclick = () => setZoom(zoom + 0.25);
  overlay.querySelector('#lb-zoom-fit').onclick = () => setZoom(1);
  overlay.querySelector('#lb-close').onclick = close;
  overlay.onclick = (e) => {
    if (e.target === overlay || e.target === stage) close();
  };
  window.addEventListener('keydown', onKeyDown);
  document.body.appendChild(overlay);

  const img = new Image();
  img.onload = () => {
    if (closed) return;
    sourceImg = img;
    renderLightbox();
  };
  img.src = url;
}

function loadTeacherGradedIds(attemptId) {
  if (!attemptId) return new Set();
  try {
    const raw = localStorage.getItem(`teacher_graded_${attemptId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function markTeacherGradedId(attemptId, answerId) {
  if (!attemptId || !answerId) return;
  try {
    const ids = loadTeacherGradedIds(attemptId);
    ids.add(answerId);
    localStorage.setItem(`teacher_graded_${attemptId}`, JSON.stringify([...ids]));
  } catch {
    // ignore storage quota errors
  }
}

function openStudentAttempt(state, attemptId, ctx) {
  stopActiveRecorder();
  state.activeAttemptId = attemptId;
  const attempt = (state.attempts ?? []).find((a) => a.id === attemptId);
  const typeFilter = state.reviewTypeFilter || 'all';
  const statusFilter =
    state.reviewFilterMode === 'flagged_or_written' ? 'flagged' : (state.reviewFilterMode || 'flagged');
  const deck = attempt ? filterQuestionsUnified(attempt.answers, { typeFilter, statusFilter }) : [];
  state.activeQuestionIndex = findFirstUngradedIndex(deck, loadTeacherGradedIds(attemptId));
  window.location.hash = `#attempt=${attemptId}`;
  renderReviewWorkspace(state, ctx);
}

function closeStudentAttempt(state, ctx) {
  stopActiveRecorder();
  state.activeAttemptId = null;
  state.activeQuestionIndex = 0;
  if (window.location.hash.startsWith('#attempt=')) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  renderReviewWorkspace(state, ctx);
}

async function resetAttemptForRetake(state, attempt, ctx) {
  const name = attempt.student?.full_name || 'الطالب';
  if (!confirm(`هل تريد حذف محاولة "${name}" والسماح له بإعادة الامتحان؟ (ستُحذف إجاباته وصوره القديمة ويُفتح له الامتحان من جديد)`)) {
    return;
  }

  const supabase = ctx.getSupabase();
  const storagePaths = collectAttemptStoragePaths(attempt);
  if (storagePaths.length > 0) {
    await supabase.storage.from('exam-uploads').remove(storagePaths);
  }

  const { error: delErr } = await supabase.from('exam_attempts').delete().eq('id', attempt.id);
  if (delErr) {
    alert(`تعذر حذف المحاولة: ${delErr.message}`);
    return;
  }

  const examObj = (state.exams ?? []).find((ex) => ex.id === attempt.exam_id);
  const closeMs = examObj?.close_at ? Date.parse(examObj.close_at) : 0;
  const expiresAt = new Date(Math.max(closeMs || 0, Date.now() + 48 * 3600_000)).toISOString();

  const { error: grantErr } = await supabase
    .from('exam_retake_grants')
    .upsert(
      { exam_id: attempt.exam_id, student_id: attempt.student_id, expires_at: expiresAt },
      { onConflict: 'exam_id,student_id' }
    );
  if (grantErr) {
    alert(`تم حذف المحاولة لكن تعذر تسجيل إذن الإعادة: ${grantErr.message}`);
  }

  state.attempts = (state.attempts ?? []).filter((a) => a.id !== attempt.id);
  if (state.activeAttemptId === attempt.id) {
    closeStudentAttempt(state, ctx);
  } else {
    renderReviewWorkspace(state, ctx);
  }
}

async function deleteAttemptOnly(state, attempt, ctx) {
  const name = attempt.student?.full_name || 'الطالب';
  if (!confirm(`هل تريد حذف محاولة "${name}" نهائياً؟ (ستُحذف إجاباته وصوره نهائياً بدون منح إذن إعادة للامتحان)`)) {
    return;
  }

  const supabase = ctx.getSupabase();
  const storagePaths = collectAttemptStoragePaths(attempt);
  if (storagePaths.length > 0) {
    await supabase.storage.from('exam-uploads').remove(storagePaths);
  }

  const { error: delErr } = await supabase.from('exam_attempts').delete().eq('id', attempt.id);
  if (delErr) {
    alert(`تعذر حذف المحاولة: ${delErr.message}`);
    return;
  }

  state.attempts = (state.attempts ?? []).filter((a) => a.id !== attempt.id);
  if (state.activeAttemptId === attempt.id) {
    closeStudentAttempt(state, ctx);
  } else {
    renderReviewWorkspace(state, ctx);
  }
}

async function regradeAttemptWithAi(state, attempt, ctx, btnEl) {
  const name = attempt.student?.full_name || 'الطالب';
  if (!confirm(`هل تريد إعادة تصحيح محاولة "${name}" بالذكاء الاصطناعي الآن؟ (سيُحدَّث تقييم الأسئلة الكتابية والصور بالمفتاح النشط حالياً)`)) {
    return;
  }
  const supabase = ctx.getSupabase();
  if (!supabase) return;
  const origText = btnEl ? btnEl.textContent : '';
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = '⏳ جاري إعادة التصحيح...';
  }
  try {
    const { data, error } = await supabase.functions.invoke('student-submit-grade', {
      body: { action: 'regrade', attempt_id: attempt.id }
    });
    if (error) {
      let msg = error.message || 'تعذر بدء إعادة التصحيح.';
      try {
        const errCtx = await error.context?.json?.();
        if (errCtx?.error) msg = errCtx.error;
      } catch {
        // ignore parse fallback
      }
      throw new Error(msg);
    }
    if (!data?.ok) throw new Error(data?.error || 'تعذر بدء إعادة التصحيح.');
    alert('تم بدء إعادة التصحيح بالذكاء الاصطناعي. سيتم تحديث النتائج خلال ثوانٍ.');
    setTimeout(() => {
      if (typeof ctx.refreshAll === 'function') ctx.refreshAll();
    }, 6000);
  } catch (err) {
    alert(`تعذر إعادة التصحيح: ${err.message}`);
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = origText || '🔄 إعادة التصحيح بالـ AI';
    }
  }
}

function renderStudentQueue(wrap, state, ctx) {
  const attempts = state.attempts ?? [];
  const nowMs = Date.now();
  let liveCount = 0;
  let waitingCount = 0;
  let confirmedCount = 0;
  let expiredCount = 0;

  for (const a of attempts) {
    const lc = classifyAttemptLifecycle(a, nowMs);
    if (lc === 'live_solving') liveCount++;
    else if (lc === 'confirmed') confirmedCount++;
    else if (lc === 'expired_unsubmitted') expiredCount++;
    else waitingCount++;
  }

  const summaryEl = el('review-summary');
  if (summaryEl) {
    summaryEl.textContent = attempts.length
      ? `🟢 يحل الآن: ${liveCount} | ⏳ بانتظار المراجعة: ${waitingCount} | ✅ معتمد: ${confirmedCount} | ⌛ انتهى دون تسليم: ${expiredCount}`
      : 'لا توجد محاولات';
  }

  if (attempts.length === 0) {
    wrap.innerHTML = '<p style="color:var(--slate-600);font-size:0.95rem;padding:16px 0;">لا توجد محاولات طلاب لهذا الامتحان بعد.</p>';
    return;
  }

  for (const a of attempts) {
    const lifecycle = classifyAttemptLifecycle(a, nowMs);
    const isLive = lifecycle === 'live_solving';
    const isExpired = lifecycle === 'expired_unsubmitted';
    const isConfirmed = lifecycle === 'confirmed';
    const flaggedCount = (a.answers ?? []).filter((x) => x.ai_uncertain).length;
    const totalScore = computeAttemptTotalScore(a.answers);
    const totalQs = Number(a.total_questions) || (a.answers ?? []).length;
    const answeredCount = countAnswered(a.answers);
    const maxTotal = Number(a.max_total_score) || (a.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
    const minsLeft =
      isLive && a.effective_deadline
        ? Math.max(0, Math.ceil((Date.parse(a.effective_deadline) - nowMs) / 60_000))
        : 0;

    const statusBadge = isLive
      ? `<span class="badge live-pulse-badge">🟢 يحل الآن (متبقي ${escapeHtml(minsLeft)} د)</span>`
      : isConfirmed
        ? '<span class="badge badge-ok">معتمد ✓</span>'
        : isExpired
          ? '<span class="badge badge-danger">⌛ انتهى الوقت دون تسليم</span>'
          : '<span class="badge badge-warn">بانتظار الاعتماد</span>';

    const card = document.createElement('div');
    card.className = 'review-queue-card';
    card.innerHTML = `
      <div class="review-queue-info">
        <div style="font-weight:900;font-size:1.05rem;">${escapeHtml(a.student?.full_name || 'طالب')}</div>
        <div style="font-size:0.84rem;color:var(--slate-600);margin-top:2px;">
          <span class="math-ltr">${escapeHtml(a.student?.student_phone || '')}</span> | ولي الأمر: <span class="math-ltr">${escapeHtml(a.student?.guardian_phone || '')}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          <span class="badge">نسخة ${escapeHtml(a.version_number)}</span>
          ${statusBadge}
          ${isLive ? `<span class="badge badge-info">أجاب ${escapeHtml(answeredCount)} / ${escapeHtml(totalQs)}</span>` : ''}
          ${!isLive ? (flaggedCount > 0 ? `<span class="badge badge-warn">غير مؤكد: ${flaggedCount}</span>` : '<span class="badge badge-ok">واضح بالكامل</span>') : ''}
          ${a.cheat_exit_count > 0 ? `<span class="badge badge-danger">خروج: ${escapeHtml(a.cheat_exit_count)}</span>` : ''}
        </div>
      </div>
      <div class="review-queue-actions">
        <div style="font-weight:900;font-size:1.05rem;color:var(--slate-900);">
          <span class="math-ltr">${escapeHtml(totalScore)} / ${escapeHtml(maxTotal)}</span>
        </div>
        ${!isLive ? '<button type="button" class="btn-secondary wa-queue-btn" style="padding:7px 11px;border-color:#16a34a;color:#15803d;">💬 واتس</button>' : ''}
        ${!isLive ? '<button type="button" class="btn-secondary regrade-queue-btn" style="padding:8px 12px;border-color:var(--primary);color:var(--primary);">🔄 إعادة التصحيح بالـ AI</button>' : ''}
        <button type="button" class="btn-warn retake-attempt-btn" style="padding:8px 12px;">🔄 إعادة الامتحان</button>
        <button type="button" class="btn-danger delete-attempt-btn" style="padding:8px 12px;">🗑️ حذف المحاولة</button>
        <button type="button" class="${isLive ? 'btn-secondary' : 'btn-primary'} open-attempt-btn" style="padding:10px 18px;">
          ${isLive ? '👁️ متابعة مباشرة (للقراءة فقط)' : isConfirmed ? 'مراجعة الدرجة' : 'ابدأ التصحيح ←'}
        </button>
      </div>
    `;
    const waQueueBtn = card.querySelector('.wa-queue-btn');
    if (waQueueBtn) waQueueBtn.onclick = () => openWhatsAppShareModal(state, a);
    const regradeQueueBtn = card.querySelector('.regrade-queue-btn');
    if (regradeQueueBtn) {
      regradeQueueBtn.onclick = () => regradeAttemptWithAi(state, a, ctx, regradeQueueBtn);
    }
    card.querySelector('.open-attempt-btn').onclick = () => openStudentAttempt(state, a.id, ctx);
    const retakeQueueBtn = card.querySelector('.retake-attempt-btn');
    retakeQueueBtn.onclick = async () => {
      if (retakeQueueBtn.disabled) return;
      retakeQueueBtn.disabled = true;
      try {
        await resetAttemptForRetake(state, a, ctx);
      } finally {
        retakeQueueBtn.disabled = false;
      }
    };
    const deleteQueueBtn = card.querySelector('.delete-attempt-btn');
    deleteQueueBtn.onclick = async () => {
      if (deleteQueueBtn.disabled) return;
      deleteQueueBtn.disabled = true;
      try {
        await deleteAttemptOnly(state, a, ctx);
      } finally {
        deleteQueueBtn.disabled = false;
      }
    };
    wrap.appendChild(card);
  }
}

function buildWhatsAppSharePanel(state, attempt) {
  const examObj = (state.exams ?? []).find((ex) => ex.id === attempt.exam_id) || {};
  const totalScore = computeAttemptTotalScore(attempt.answers);
  const maxTotal =
    Number(attempt.max_total_score) ||
    (attempt.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
  const durationSeconds = computeAttemptDurationSeconds(attempt);
  const cheatCount = Math.max(0, Number(attempt.cheat_exit_count) || 0);
  const modelUnlocked = isModelAnswerUnlocked(new Date().toISOString(), examObj.close_at);
  const studentName = attempt.student?.full_name || 'الطالب';
  const guardianPhone = attempt.student?.guardian_phone || '';
  const studentPhone = attempt.student?.student_phone || '';

  let recipient = 'guardian';
  let includeCheatNote = false;

  const panel = document.createElement('div');
  panel.className = 'wa-share-panel';
  panel.innerHTML = `
    <div class="wa-share-title">💬 إرسال النتيجة عبر واتساب</div>
    <div class="wa-tabs">
      <button type="button" class="wa-tab-btn active" data-wa-rec="guardian">
        👨‍👩‍👦 ولي الأمر
        <span class="math-ltr wa-phone-sub">${escapeHtml(guardianPhone || 'غير مسجل')}</span>
      </button>
      <button type="button" class="wa-tab-btn" data-wa-rec="student">
        ${studentPhone && guardianPhone && studentPhone === guardianPhone ? '🎓 الطالب (نفس رقم ولي الأمر)' : '🎓 الطالب'}
        <span class="math-ltr wa-phone-sub">${escapeHtml(studentPhone || 'غير مسجل')}</span>
      </button>
    </div>
    ${cheatCount > 0 ? `
      <label class="wa-cheat-toggle">
        <input type="checkbox" class="wa-cheat-chk">
        <span>تضمين تنبيه الخروج/الغش في الرسالة (تم رصد ${escapeHtml(cheatCount)} خروج)</span>
      </label>
    ` : ''}
    <textarea class="exam-input wa-msg-preview" rows="9" aria-label="نص رسالة واتساب"></textarea>
    <div class="wa-actions">
      <a class="btn-primary wa-send-btn" target="_blank" rel="noopener noreferrer">💬 فتح واتساب</a>
      <button type="button" class="btn-secondary wa-copy-btn">📋 نسخ الرسالة</button>
    </div>
    <p class="wa-status-msg hidden"></p>
  `;

  const textarea = panel.querySelector('.wa-msg-preview');
  const sendBtn = panel.querySelector('.wa-send-btn');
  const copyBtn = panel.querySelector('.wa-copy-btn');
  const statusEl = panel.querySelector('.wa-status-msg');
  const cheatChk = panel.querySelector('.wa-cheat-chk');

  const syncSendHref = () => {
    const targetPhone = recipient === 'student' ? studentPhone : guardianPhone;
    const url = buildWhatsAppPhoneUrl(targetPhone, textarea.value);
    const label = recipient === 'student' ? 'الطالب' : 'ولي الأمر';
    if (url) {
      sendBtn.href = url;
      sendBtn.classList.remove('wa-disabled');
      sendBtn.removeAttribute('aria-disabled');
      sendBtn.textContent = `💬 فتح واتساب (${label})`;
    } else {
      sendBtn.removeAttribute('href');
      sendBtn.classList.add('wa-disabled');
      sendBtn.setAttribute('aria-disabled', 'true');
      sendBtn.textContent = `رقم ${label} غير صالح`;
    }
  };

  const regenerateMessage = () => {
    textarea.value = buildWhatsAppExamReport({
      recipient,
      studentName,
      examTitle: examObj.title || 'امتحان الرياضيات',
      totalScore,
      maxTotalScore: maxTotal,
      durationSeconds,
      cheatExitCount: cheatCount,
      excusedCheat: Boolean(attempt.excused_cheat),
      honorRevoked: Boolean(attempt.honor_revoked),
      includeCheatNote,
      answers: attempt.answers ?? [],
      modelUnlocked
    });
    syncSendHref();
  };

  panel.querySelectorAll('[data-wa-rec]').forEach((btn) => {
    btn.onclick = () => {
      recipient = btn.dataset.waRec === 'student' ? 'student' : 'guardian';
      panel.querySelectorAll('[data-wa-rec]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      regenerateMessage();
    };
  });

  if (cheatChk) {
    cheatChk.onchange = () => {
      includeCheatNote = cheatChk.checked;
      regenerateMessage();
    };
  }

  textarea.oninput = syncSendHref;
  sendBtn.onclick = (e) => {
    if (sendBtn.classList.contains('wa-disabled')) e.preventDefault();
  };

  copyBtn.onclick = async () => {
    statusEl.classList.remove('hidden');
    try {
      await navigator.clipboard.writeText(textarea.value);
      statusEl.textContent = '✓ تم نسخ الرسالة بنجاح';
    } catch (_e) {
      textarea.select();
      try {
        document.execCommand('copy');
        statusEl.textContent = '✓ تم نسخ الرسالة بنجاح';
      } catch (_err) {
        statusEl.textContent = 'حدّد النص يدوياً واضغط نسخ.';
      }
    }
    setTimeout(() => statusEl.classList.add('hidden'), 2500);
  };

  regenerateMessage();
  return panel;
}

function openWhatsAppShareModal(state, attempt) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const box = document.createElement('div');
  box.className = 'modal-box';
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
      <strong style="font-size:1.05rem;">${escapeHtml(attempt.student?.full_name || 'الطالب')}</strong>
      <button type="button" class="btn-secondary wa-modal-close" style="padding:6px 12px;">✕ إغلاق</button>
    </div>
  `;
  box.appendChild(buildWhatsAppSharePanel(state, attempt));
  backdrop.appendChild(box);
  const close = () => backdrop.remove();
  box.querySelector('.wa-modal-close').onclick = close;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) close();
  };
  document.body.appendChild(backdrop);
}

function renderFinalConfirmCard(wrap, state, attempt, deckLength, ctx, { readOnly = false } = {}) {
  const supabase = ctx.getSupabase();
  const totalScore = computeAttemptTotalScore(attempt.answers);
  const maxTotal = Number(attempt.max_total_score) || (attempt.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
  const nextId = findNextUnconfirmedAttemptId(state.attempts, attempt.id);
  const isConfirmed = attempt.status === 'confirmed';

  const card = document.createElement('div');
  card.className = 'tinder-card';
  card.innerHTML = `
    <div style="text-align:center;padding:12px 0;">
      <div style="font-size:0.95rem;color:var(--slate-600);font-weight:800;">النتيجة النهائية للطالب</div>
      <div class="math-ltr final-total-val" style="font-size:2.4rem;font-weight:900;color:var(--primary);margin:8px 0;">
        ${escapeHtml(totalScore)} / ${escapeHtml(maxTotal)}
      </div>
      ${readOnly
        ? '<p style="color:#92400e;font-weight:800;font-size:0.92rem;margin:8px 0;">🔒 لا يمكن اعتماد الدرجة أثناء قيام الطالب بحل الامتحان مباشرة.</p>'
        : deckLength === 0
          ? '<p style="color:var(--slate-600);font-size:0.95rem;margin:8px 0;">لا توجد أسئلة مقالية أو غير مؤكدة لهذا الطالب. يمكنك عرض كل الأسئلة أو اعتماد الدرجة مباشرة.</p>'
          : '<p style="color:var(--slate-600);font-size:0.95rem;margin:8px 0;">تمت مراجعة جميع أسئلة هذه القائمة.</p>'}
      <div style="display:flex;flex-direction:column;gap:10px;max-width:340px;margin:18px auto 0;">
        <button type="button" class="btn-primary confirm-final-btn" ${readOnly ? 'disabled' : ''} style="padding:14px;font-size:1.05rem;background:var(--success-dark);${readOnly ? 'opacity:0.5;cursor:not-allowed;' : ''}">
          ${readOnly ? '🔒 مقفول أثناء الحل المباشر' : isConfirmed ? 'تم اعتماد الدرجة ✓ (تحديث)' : 'تأكيد واعتماد الدرجة النهائية'}
        </button>
        ${nextId ? '<button type="button" class="btn-secondary next-student-btn" style="padding:12px;font-size:1rem;">الطالب التالي ←</button>' : ''}
        ${deckLength === 0 && state.reviewFilterMode !== 'all'
          ? '<button type="button" class="btn-secondary show-all-btn" style="padding:10px;">عرض كل الأسئلة</button>'
          : ''}
        ${deckLength > 0 && state.reviewViewMode === 'card'
          ? '<button type="button" class="btn-secondary back-to-last-btn" style="padding:10px;">→ العودة لآخر سؤال</button>'
          : ''}
      </div>
    </div>
  `;

  const confirmBtn = card.querySelector('.confirm-final-btn');
  confirmBtn.onclick = async () => {
    if (readOnly) return;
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
      state.reviewTypeFilter = 'all';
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

  if (!readOnly) {
    card.appendChild(buildWhatsAppSharePanel(state, attempt));
  }

  wrap.appendChild(card);
}

async function persistAnswerScore(supabase, ans, val) {
  const { error } = await supabase
    .from('attempt_answers')
    .update({ teacher_score: val, ai_uncertain: false })
    .eq('id', ans.id);
  if (error) {
    alert(`تعذر حفظ الدرجة: ${error.message}`);
    return false;
  }
  ans.teacher_score = val;
  ans.ai_uncertain = false;
  markTeacherGradedId(ans.attempt_id, ans.id);
  return true;
}

function attachScoreControls(scoreHost, supabase, ans, onScored, { readOnly = false } = {}) {
  if (readOnly) {
    scoreHost.innerHTML = '<div class="live-lock-banner" style="margin-bottom:0;">🔒 التصحيح مقفول حالياً لأن الطالب ما زال يحل الامتحان مباشرة.</div>';
    return;
  }
  const quick = buildQuickScoreOptions(ans.max_points);
  const steps = buildHalfPointSteps(ans.max_points);
  const activeScore = ans.teacher_score ?? ans.ai_score;
  const activeNum = activeScore === null || activeScore === undefined ? NaN : Number(activeScore);

  scoreHost.innerHTML = `
    <div style="font-weight:900;font-size:0.95rem;margin-bottom:8px;">تصحيح سريع:</div>
    <div class="quick-grade-bar">
      <button type="button" class="quick-btn quick-full${activeNum === quick.full ? ' active' : ''}" data-quick="${quick.full}">
        ✓ الدرجة كاملة
        <span class="math-ltr">${escapeHtml(quick.full)} / ${escapeHtml(ans.max_points)}</span>
      </button>
      <button type="button" class="quick-btn quick-half${activeNum === quick.half && quick.half !== quick.full && quick.half !== 0 ? ' active' : ''}" data-quick="${quick.half}">
        ½ نصف الدرجة
        <span class="math-ltr">${escapeHtml(quick.half)} / ${escapeHtml(ans.max_points)}</span>
      </button>
      <button type="button" class="quick-btn quick-zero${activeNum === 0 ? ' active' : ''}" data-quick="0">
        ✕ صفر
        <span class="math-ltr">0 / ${escapeHtml(ans.max_points)}</span>
      </button>
    </div>
    <div style="font-size:0.84rem;color:var(--slate-600);font-weight:800;margin-bottom:6px;">أو اختر درجة دقيقة بالأنصاف:</div>
    <div class="score-pills-grid"></div>
  `;

  const setDisabled = (flag) => {
    scoreHost.querySelectorAll('button').forEach((b) => { b.disabled = flag; });
  };

  scoreHost.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.onclick = async () => {
      const val = Number(btn.dataset.quick) || 0;
      setDisabled(true);
      const ok = await persistAnswerScore(supabase, ans, val);
      if (ok) onScored(val);
      else setDisabled(false);
    };
  });

  const pillsGrid = scoreHost.querySelector('.score-pills-grid');
  if (steps.length > 0) {
    for (const step of steps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `score-pill-btn math-ltr${activeNum === step ? ' active' : ''}`;
      btn.textContent = String(step);
      btn.onclick = async () => {
        setDisabled(true);
        const ok = await persistAnswerScore(supabase, ans, step);
        if (ok) onScored(step);
        else setDisabled(false);
      };
      pillsGrid.appendChild(btn);
    }
  } else {
    pillsGrid.innerHTML = `
      <input type="number" step="0.5" min="0" max="${escapeHtml(ans.max_points)}" value="${escapeHtml(activeScore ?? 0)}" class="exam-input math-ltr custom-score-inp" style="width:110px;font-size:1.1rem;font-weight:900;text-align:center;">
      <button type="button" class="btn-primary save-custom-score-btn" style="max-width:160px;">حفظ الدرجة</button>
    `;
    pillsGrid.querySelector('.save-custom-score-btn').onclick = async () => {
      const raw = Number(pillsGrid.querySelector('.custom-score-inp').value);
      const maxP = Number(ans.max_points) || 0;
      const val = Number.isFinite(raw) ? Math.min(maxP, Math.max(0, raw)) : 0;
      setDisabled(true);
      const ok = await persistAnswerScore(supabase, ans, val);
      if (ok) onScored(val);
      else setDisabled(false);
    };
  }
}

function attachTeacherNoteControls(panelHost, supabase, ans, audioUrl, { readOnly = false } = {}) {
  let currentAudioUrl = audioUrl || '';
  const initialNote = String(ans.teacher_note ?? '');

  if (readOnly) {
    if (!initialNote && !currentAudioUrl) {
      panelHost.classList.add('hidden');
      return;
    }
    panelHost.innerHTML = `
      <div class="teacher-note-title">💬 ملاحظة المعلم:</div>
      ${initialNote ? `<div style="font-size:0.9rem;font-weight:700;color:#1e293b;">${renderBiDiPromptHtml(initialNote)}</div>` : ''}
      ${currentAudioUrl ? `<audio controls preload="none" src="${escapeHtml(currentAudioUrl)}" class="teacher-audio-player"></audio>` : ''}
    `;
    return;
  }

  panelHost.innerHTML = `
    <div class="teacher-note-title">💬 ملاحظة المعلم للطالب (نصية أو صوتية):</div>
    <textarea class="exam-input teacher-note-input" rows="2" placeholder="أضف ملاحظة نصية للطالب (اختياري)...">${escapeHtml(initialNote)}</textarea>
    <div class="teacher-note-actions">
      <button type="button" class="btn-secondary save-note-btn" style="padding:7px 12px;font-size:0.84rem;">💾 حفظ الملاحظة</button>
      <span class="note-status" style="font-size:0.82rem;font-weight:800;color:#065f46;"></span>
    </div>
    <div class="voice-note-row">
      <button type="button" class="btn-secondary voice-rec-btn" style="padding:7px 12px;font-size:0.84rem;">🎙️ تسجيل صوتي</button>
      <span class="voice-status" style="font-size:0.82rem;font-weight:800;color:var(--slate-600);"></span>
      <div class="voice-player-wrap" style="width:100%;"></div>
    </div>
  `;

  const noteInput = panelHost.querySelector('.teacher-note-input');
  const saveNoteBtn = panelHost.querySelector('.save-note-btn');
  const noteStatus = panelHost.querySelector('.note-status');
  const recBtn = panelHost.querySelector('.voice-rec-btn');
  const voiceStatus = panelHost.querySelector('.voice-status');
  const playerWrap = panelHost.querySelector('.voice-player-wrap');

  const saveTextNote = async () => {
    const nextVal = noteInput.value.trim();
    if (nextVal === String(ans.teacher_note ?? '').trim()) return;
    saveNoteBtn.disabled = true;
    noteStatus.style.color = '#475569';
    noteStatus.textContent = 'جاري الحفظ...';
    const { error } = await supabase
      .from('attempt_answers')
      .update({ teacher_note: nextVal })
      .eq('id', ans.id);
    saveNoteBtn.disabled = false;
    if (error) {
      noteStatus.style.color = '#991b1b';
      noteStatus.textContent = `تعذر الحفظ: ${error.message}`;
      return;
    }
    ans.teacher_note = nextVal;
    noteStatus.style.color = '#065f46';
    noteStatus.textContent = '✓ تم الحفظ';
  };

  saveNoteBtn.onclick = saveTextNote;
  noteInput.onblur = saveTextNote;

  const renderAudioPlayer = () => {
    if (!currentAudioUrl) {
      playerWrap.innerHTML = '';
      return;
    }
    playerWrap.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;">
        <audio controls preload="none" src="${escapeHtml(currentAudioUrl)}" class="teacher-audio-player"></audio>
        <button type="button" class="btn-danger delete-audio-btn" style="padding:6px 10px;font-size:0.8rem;">🗑️ حذف الصوت</button>
      </div>
    `;
    const delAudioBtn = playerWrap.querySelector('.delete-audio-btn');
    delAudioBtn.onclick = async () => {
      if (delAudioBtn.disabled) return;
      if (!confirm('هل تريد حذف الملاحظة الصوتية لهذا السؤال؟')) return;
      delAudioBtn.disabled = true;
      try {
        const oldPath = ans.teacher_audio_path;
        const { error } = await supabase
          .from('attempt_answers')
          .update({ teacher_audio_path: null })
          .eq('id', ans.id);
        if (error) {
          voiceStatus.style.color = '#991b1b';
          voiceStatus.textContent = `تعذر حذف الصوت: ${error.message}`;
          return;
        }
        if (oldPath) {
          invalidateSignedUrl(oldPath);
          await supabase.storage.from('exam-uploads').remove([oldPath]);
        }
        ans.teacher_audio_path = null;
        currentAudioUrl = '';
        voiceStatus.style.color = '#065f46';
        voiceStatus.textContent = 'تم حذف الملاحظة الصوتية';
        renderAudioPlayer();
      } finally {
        delAudioBtn.disabled = false;
      }
    };
  };

  renderAudioPlayer();

  let recorder = null;
  let stream = null;
  let recTimer = null;
  let elapsed = 0;
  let cancelled = false;
  let chunks = [];

  const cleanupRecording = (abortUpload = false) => {
    if (recTimer) {
      clearInterval(recTimer);
      recTimer = null;
    }
    if (abortUpload) cancelled = true;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore stop errors
      }
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    recBtn.classList.remove('recording');
    recBtn.textContent = '🎙️ تسجيل صوتي';
  };

  recBtn.onclick = async () => {
    if (recorder && recorder.state === 'recording') {
      cleanupRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      voiceStatus.style.color = '#991b1b';
      voiceStatus.textContent = 'متصفحك لا يدعم تسجيل الصوت مباشرة.';
      return;
    }

    stopActiveRecorder();
    cancelled = false;
    chunks = [];
    elapsed = 0;
    voiceStatus.style.color = '#475569';
    voiceStatus.textContent = 'جاري فتح الميكروفون...';

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        voiceStatus.style.color = '#991b1b';
        voiceStatus.textContent = 'تم رفض إذن الميكروفون — اسمح بالوصول ثم حاول مجدداً.';
        return;
      }
    }

    const { mimeType, ext } = pickSupportedAudioMime();
    try {
      recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
    } catch {
      try {
        recorder = new MediaRecorder(stream, { mimeType });
      } catch {
        recorder = new MediaRecorder(stream);
      }
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = async () => {
      const localStream = stream;
      if (recTimer) {
        clearInterval(recTimer);
        recTimer = null;
      }
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      stream = null;
      recorder = null;
      activeRecorderCleanup = null;
      recBtn.classList.remove('recording');
      recBtn.textContent = '🎙️ تسجيل صوتي';

      if (cancelled || chunks.length === 0) return;

      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size < 200) {
        voiceStatus.style.color = '#991b1b';
        voiceStatus.textContent = 'التسجيل قصير جداً — حاول مرة أخرى.';
        return;
      }

      const path = `teacher-notes/${ans.attempt_id}/${ans.question_id}.${ext}`;
      const prevPath = ans.teacher_audio_path;
      recBtn.disabled = true;
      voiceStatus.style.color = '#475569';
      voiceStatus.textContent = 'جاري رفع التسجيل...';

      const { error: upErr } = await supabase.storage
        .from('exam-uploads')
        .upload(path, blob, { upsert: true, contentType: mimeType });

      if (upErr) {
        recBtn.disabled = false;
        voiceStatus.style.color = '#991b1b';
        voiceStatus.textContent = `فشل رفع الصوت: ${upErr.message}`;
        return;
      }

      const { error: dbErr } = await supabase
        .from('attempt_answers')
        .update({ teacher_audio_path: path })
        .eq('id', ans.id);

      if (dbErr) {
        recBtn.disabled = false;
        voiceStatus.style.color = '#991b1b';
        voiceStatus.textContent = `فشل حفظ رابط الصوت: ${dbErr.message}`;
        return;
      }

      if (prevPath && prevPath !== path) {
        invalidateSignedUrl(prevPath);
        await supabase.storage.from('exam-uploads').remove([prevPath]);
      }

      invalidateSignedUrl(path);
      ans.teacher_audio_path = path;
      currentAudioUrl = await getPhotoSignedUrl(supabase, path);
      recBtn.disabled = false;
      const sizeKb = Math.max(1, Math.round(blob.size / 1024));
      voiceStatus.style.color = '#065f46';
      voiceStatus.textContent = `✓ تم حفظ التسجيل (${formatRecTime(elapsed)} — ${sizeKb} ك.ب)`;
      renderAudioPlayer();
    };

    activeRecorderCleanup = () => cleanupRecording(true);
    recorder.start();
    recBtn.classList.add('recording');
    recBtn.textContent = `⏹️ إيقاف وحفظ (${formatRecTime(0)})`;
    voiceStatus.textContent = 'جاري التسجيل...';

    recTimer = setInterval(() => {
      elapsed += 1;
      recBtn.textContent = `⏹️ إيقاف وحفظ (${formatRecTime(elapsed)})`;
      if (elapsed >= 120) {
        cleanupRecording(false);
      }
    }, 1000);
  };
}

async function buildQuestionCardElement(
  supabase,
  ans,
  { showNav, isFirst, collapsible = false, expanded = true, readOnly = false, onToggleExpand, onPrev, onNext, onScored }
) {
  const [photoUrl, audioUrl] = await Promise.all([
    getPhotoSignedUrl(supabase, ans.photo_path),
    getPhotoSignedUrl(supabase, ans.teacher_audio_path)
  ]);
  const isUngraded = ans.teacher_score == null && ans.ai_score == null;
  const activeScore = Number(ans.teacher_score ?? ans.ai_score ?? 0);
  const outcome = isUngraded ? 'pending' : classifyAnswerOutcome(activeScore, ans.max_points);
  const outcomeLabel = isUngraded
    ? (readOnly ? '⏳ بانتظار التسليم' : '⏳ لم يُصحّح بعد')
    : (outcome === 'correct' ? 'صحيح ✓' : outcome === 'partial' ? 'درجة جزئية' : 'خطأ ✕');
  const outcomeCls = isUngraded
    ? 'badge-info'
    : (outcome === 'correct' ? 'badge-ok' : outcome === 'partial' ? 'badge-warn' : 'badge-danger');
  const outcomeBadgeHtml = isUngraded
    ? `<span class="badge score-outcome-badge ${outcomeCls}">${outcomeLabel}</span>`
    : `<span class="badge score-outcome-badge ${outcomeCls} math-ltr">${escapeHtml(activeScore)} / ${escapeHtml(ans.max_points)} (${outcomeLabel})</span>`;

  const card = document.createElement('div');
  card.className = 'tinder-card';
  card.innerHTML = `
    <div class="tinder-card-head" style="justify-content:space-between;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
        <span class="badge">سؤال ${escapeHtml(ans.order_index)}</span>
        <span class="badge badge-info">${ans.question_type === 'mcq' ? 'اختيار من متعدد' : 'مقالي / خطوات'}</span>
        <span class="badge ai-status-badge ${ans.ai_uncertain ? 'badge-warn' : 'badge-ok'}">
          ${ans.ai_uncertain ? 'غير مؤكد AI' : 'واضح'}
        </span>
        ${outcomeBadgeHtml}
      </div>
      ${collapsible ? `
        <button type="button" class="btn-secondary q-expand-btn" style="padding:5px 12px;font-size:0.82rem;">
          ${expanded ? 'إخفاء التفاصيل ▴' : 'عرض الإجابة والنموذج ▾'}
        </button>
      ` : ''}
    </div>

    <div class="tinder-prompt">${renderBiDiPromptHtml(ans.prompt)}</div>

    <div class="q-collapsible-body${collapsible && !expanded ? ' hidden' : ''}">
      ${ans.diagram_url ? `<img src="${escapeHtml(ans.diagram_url)}" loading="lazy" class="tinder-photo" style="margin-bottom:14px;" alt="رسمة السؤال" />` : ''}

      <div class="tinder-compare-grid">
        <div class="tinder-answer-box">
          <div style="font-size:0.86rem;color:var(--slate-600);font-weight:800;margin-bottom:4px;">إجابة الطالب:</div>
          <div style="font-size:1.1rem;font-weight:800;">${formatStudentAnswerText(ans)}</div>
          ${photoUrl ? `
            <img src="${escapeHtml(photoUrl)}" loading="lazy" class="tinder-photo student-ans-photo" alt="صورة حل الطالب" title="اضغط للتكبير" />
            <canvas class="tinder-photo student-ans-photo-canvas hidden" title="اضغط للتكبير"></canvas>
            <div class="photo-inline-tools">
              <button type="button" class="btn-secondary photo-rot-ccw" title="تدوير يسار ٩٠°">↺ يسار ٩٠°</button>
              <button type="button" class="btn-secondary photo-rot-cw" title="تدوير يمين ٩٠°">↻ يمين ٩٠°</button>
              <button type="button" class="btn-secondary photo-zoom-btn" title="تكبير الصورة">🔍 تكبير</button>
            </div>
          ` : ''}
        </div>

        <div class="tinder-model-wrap">
          <div style="font-size:0.86rem;color:#065f46;font-weight:900;margin-bottom:6px;">الإجابة الصحيحة:</div>
          ${formatModelFinalOnlyHtml(ans)}
        </div>
      </div>

      <div class="tinder-score-section"></div>

      <details class="steps-toggle-details">
        <summary class="btn-secondary steps-toggle-summary">
          <span>📖 عرض خطوات الحل والملاحظات</span>
          <span aria-hidden="true">▾</span>
        </summary>
        <div class="steps-toggle-body">
          ${formatModelStepsOnlyHtml(ans) || '<div style="font-size:0.86rem;color:var(--slate-500);">لا توجد خطوات مسجّلة لهذا السؤال.</div>'}
          ${ans.ai_question_for_teacher ? `<div class="tinder-ai-question">❓ سؤال AI للمعلم: ${renderBiDiPromptHtml(ans.ai_question_for_teacher)}</div>` : ''}
          <div class="tinder-ai-feedback"><strong>تعليق AI:</strong> ${renderBiDiPromptHtml(ans.ai_feedback_ar || '-')}</div>
          <div class="teacher-note-panel"></div>
        </div>
      </details>
    </div>

    ${showNav ? `
      <div class="tinder-nav-row">
        <button type="button" class="btn-secondary prev-card-btn" ${isFirst ? 'disabled' : ''}>→ السابق</button>
        <button type="button" class="btn-secondary next-card-btn">التالي ←</button>
      </div>
    ` : ''}
  `;

  if (collapsible) {
    const expBtn = card.querySelector('.q-expand-btn');
    const bodyEl = card.querySelector('.q-collapsible-body');
    expBtn.onclick = () => {
      const next = bodyEl.classList.contains('hidden');
      bodyEl.classList.toggle('hidden', !next);
      expBtn.textContent = next ? 'إخفاء التفاصيل ▴' : 'عرض الإجابة والنموذج ▾';
      if (onToggleExpand) onToggleExpand(next);
    };
  }

  const photoImg = card.querySelector('.student-ans-photo');
  const photoCanvas = card.querySelector('.student-ans-photo-canvas');
  if (photoImg && photoCanvas) {
    const syncInlinePhotoRotation = () => {
      const deg = normalizeRotationDeg(photoRotationMap.get(ans.id) || 0);
      if (deg === 0) {
        photoCanvas.classList.add('hidden');
        photoCanvas.width = 0;
        photoCanvas.height = 0;
        photoImg.classList.remove('hidden');
        return;
      }
      if (!photoImg.complete || !photoImg.naturalWidth) {
        return;
      }
      const dims = computeRotatedBoxSize(photoImg.naturalWidth, photoImg.naturalHeight, deg);
      const scale = Math.min(1, 900 / Math.max(1, dims.width, dims.height));
      drawRotatedImageToCanvas(photoCanvas, photoImg, deg, scale);
      photoImg.classList.add('hidden');
      photoCanvas.classList.remove('hidden');
    };

    photoImg.addEventListener('load', syncInlinePhotoRotation);
    syncInlinePhotoRotation();

    const openRotatedLightbox = () => {
      openPhotoLightbox(photoUrl, {
        initialAngle: photoRotationMap.get(ans.id) || 0,
        onRotate: (nextDeg) => {
          photoRotationMap.set(ans.id, nextDeg);
          syncInlinePhotoRotation();
        }
      });
    };

    photoImg.onclick = openRotatedLightbox;
    photoCanvas.onclick = openRotatedLightbox;
    const zoomBtn = card.querySelector('.photo-zoom-btn');
    if (zoomBtn) zoomBtn.onclick = openRotatedLightbox;

    const rotCcwBtn = card.querySelector('.photo-rot-ccw');
    if (rotCcwBtn) {
      rotCcwBtn.onclick = () => {
        const cur = normalizeRotationDeg(photoRotationMap.get(ans.id) || 0);
        photoRotationMap.set(ans.id, normalizeRotationDeg(cur - 90));
        syncInlinePhotoRotation();
      };
    }

    const rotCwBtn = card.querySelector('.photo-rot-cw');
    if (rotCwBtn) {
      rotCwBtn.onclick = () => {
        const cur = normalizeRotationDeg(photoRotationMap.get(ans.id) || 0);
        photoRotationMap.set(ans.id, normalizeRotationDeg(cur + 90));
        syncInlinePhotoRotation();
      };
    }
  }

  const notePanel = card.querySelector('.teacher-note-panel');
  if (notePanel) attachTeacherNoteControls(notePanel, supabase, ans, audioUrl, { readOnly });

  const scoreSection = card.querySelector('.tinder-score-section');
  attachScoreControls(scoreSection, supabase, ans, (val) => onScored(val, card), { readOnly });

  if (showNav) {
    card.querySelector('.prev-card-btn').onclick = onPrev;
    card.querySelector('.next-card-btn').onclick = onNext;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartMs = 0;
    let isMultiTouch = false;
    let startedInteractive = false;
    card.addEventListener('touchstart', (e) => {
      isMultiTouch = e.touches.length !== 1;
      startedInteractive = Boolean(
        e.target &&
          e.target.closest &&
          e.target.closest('button, a, input, textarea, select, summary, canvas, img, .score-pills-grid, .teacher-note-panel, .photo-inline-tools, .eq-line, .model-steps')
      );
      if (isMultiTouch) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartMs = Date.now();
    }, { passive: true });
    card.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) isMultiTouch = true;
    }, { passive: true });
    card.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dir = shouldTriggerCardSwipe({
        dx: e.changedTouches[0].clientX - touchStartX,
        dy: e.changedTouches[0].clientY - touchStartY,
        elapsedMs: Date.now() - touchStartMs,
        isMultiTouch,
        startedInteractive
      });
      if (dir === 'next') onNext();
      else if (dir === 'prev' && !isFirst) onPrev();
    }, { passive: true });
  }

  return card;
}

async function renderStudentGradingView(wrap, state, attempt, ctx, seq) {
  const supabase = ctx.getSupabase();
  const lifecycle = classifyAttemptLifecycle(attempt);
  await prefetchSignedUrls(supabase, collectAttemptStoragePaths(attempt));
  if (seq !== reviewRenderSeq) return;
  const readOnly = lifecycle === 'live_solving';
  const typeFilter = state.reviewTypeFilter || 'all';
  const statusFilter =
    state.reviewFilterMode === 'flagged_or_written' ? 'flagged' : (state.reviewFilterMode || 'flagged');
  const deck = filterQuestionsUnified(attempt.answers, { typeFilter, statusFilter });
  const viewMode = state.reviewViewMode === 'list' ? 'list' : 'card';
  if (!(state.reviewExpandedIds instanceof Set)) state.reviewExpandedIds = new Set();
  if (state.activeQuestionIndex < 0) state.activeQuestionIndex = 0;
  if (state.activeQuestionIndex > deck.length) state.activeQuestionIndex = deck.length;

  const totalScore = computeAttemptTotalScore(attempt.answers);
  const maxTotal = Number(attempt.max_total_score) || (attempt.answers ?? []).reduce((s, x) => s + Number(x.max_points ?? 1), 0);
  const progressText =
    viewMode === 'list'
      ? `القائمة (${deck.length})`
      : state.activeQuestionIndex < deck.length
        ? `${state.activeQuestionIndex + 1} / ${deck.length}`
        : 'الاعتماد';

  const topbar = document.createElement('div');
  topbar.className = 'tinder-topbar';
  topbar.innerHTML = `
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
      <button type="button" class="btn-secondary back-queue-btn" style="padding:8px 14px;">→ رجوع للطلاب</button>
      <div class="tinder-student-meta">
        <strong>${escapeHtml(attempt.student?.full_name || 'طالب')}</strong>
        <span class="badge">نسخة ${escapeHtml(attempt.version_number)}</span>
        <span class="badge badge-ok live-total-badge">المجموع: <span class="math-ltr">${escapeHtml(totalScore)} / ${escapeHtml(maxTotal)}</span></span>
        <span class="badge math-ltr">${escapeHtml(progressText)}</span>
      </div>
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
      <button type="button" class="btn-primary view-mode-btn" style="padding:8px 12px;">
        ${viewMode === 'list' ? '🃏 التبديل لسؤال بسؤال' : '📋 التبديل لوضع القائمة'}
      </button>
      ${!readOnly ? '<button type="button" class="btn-secondary regrade-top-btn" style="padding:8px 12px;border-color:var(--primary);color:var(--primary);">🔄 إعادة التصحيح بالـ AI</button>' : ''}
      <button type="button" class="btn-warn retake-top-btn" style="padding:8px 12px;">🔄 إعادة الامتحان</button>
    </div>
  `;

  topbar.querySelector('.back-queue-btn').onclick = () => closeStudentAttempt(state, ctx);
  topbar.querySelector('.view-mode-btn').onclick = () => {
    state.reviewViewMode = viewMode === 'list' ? 'card' : 'list';
    state.activeQuestionIndex = 0;
    renderReviewWorkspace(state, ctx);
  };
  const regradeTopBtn = topbar.querySelector('.regrade-top-btn');
  if (regradeTopBtn) {
    regradeTopBtn.onclick = () => regradeAttemptWithAi(state, attempt, ctx, regradeTopBtn);
  }
  const retakeTopBtn = topbar.querySelector('.retake-top-btn');
  retakeTopBtn.onclick = async () => {
    if (retakeTopBtn.disabled) return;
    retakeTopBtn.disabled = true;
    try {
      await resetAttemptForRetake(state, attempt, ctx);
    } finally {
      retakeTopBtn.disabled = false;
    }
  };
  wrap.appendChild(topbar);

  if (readOnly) {
    const lockBanner = document.createElement('div');
    lockBanner.className = 'live-lock-banner';
    lockBanner.textContent = '🔒 الطالب ما زال يحل الامتحان الآن — التصحيح واعتماد الدرجة مقفولان حتى يُسلّم الطالب أو ينتهي وقته.';
    wrap.appendChild(lockBanner);
  } else {
    const overrideBar = document.createElement('div');
    overrideBar.className = 'override-bar';
    const drawOverrides = () => {
      overrideBar.innerHTML = `
        <button type="button" class="override-btn ${attempt.teacher_star ? 'active-star' : ''}" data-ov="teacher_star">
          ${attempt.teacher_star ? '🌟 تم منح نجمة خطوات (+25 XP)' : '🌟 نجمة خطوات (+25 XP)'}
        </button>
        <button type="button" class="override-btn ${attempt.excused_cheat ? 'active-excuse' : ''}" data-ov="excused_cheat">
          ${attempt.excused_cheat ? '🛡️ معفى من المخالفة (حل نظيف)' : '🛡️ إعفاء من المخالفة (مكالمة/عذر)'}
        </button>
        <button type="button" class="override-btn ${attempt.honor_revoked ? 'active-revoke' : ''}" data-ov="honor_revoked">
          ${attempt.honor_revoked ? '⚠️ تم إلغاء نقاط الشرف' : '⚠️ إلغاء نقاط الشرف'}
        </button>
      `;
      overrideBar.querySelectorAll('[data-ov]').forEach((btn) => {
        btn.onclick = async () => {
          const field = btn.dataset.ov;
          const nextVal = !Boolean(attempt[field]);
          btn.disabled = true;
          const { error } = await supabase
            .from('exam_attempts')
            .update({ [field]: nextVal })
            .eq('id', attempt.id);
          if (error) {
            alert(`تعذر حفظ التعديل: ${error.message}`);
            btn.disabled = false;
            return;
          }
          attempt[field] = nextVal;
          drawOverrides();
        };
      });
    };
    drawOverrides();
    wrap.appendChild(overrideBar);
  }

  const filterPanel = document.createElement('div');
  filterPanel.className = 'filter-panel';
  filterPanel.innerHTML = `
    <div class="filter-row">
      <span class="filter-label">نوع السؤال:</span>
      <button type="button" class="filter-pill${typeFilter === 'all' ? ' active' : ''}" data-rtype="all">الكل</button>
      <button type="button" class="filter-pill${typeFilter === 'mcq' ? ' active' : ''}" data-rtype="mcq">اختيار من متعدد</button>
      <button type="button" class="filter-pill${typeFilter === 'written' ? ' active' : ''}" data-rtype="written">مقالي / خطوات</button>
    </div>
    <div class="filter-row">
      <span class="filter-label">الحالة والنتيجة:</span>
      <button type="button" class="filter-pill${statusFilter === 'all' ? ' active' : ''}" data-rstat="all">الكل</button>
      <button type="button" class="filter-pill${statusFilter === 'flagged' ? ' active' : ''}" data-rstat="flagged">يحتاج مراجعة / مقالي</button>
      <button type="button" class="filter-pill${statusFilter === 'correct' ? ' active' : ''}" data-rstat="correct">صحيح ✓</button>
      <button type="button" class="filter-pill${statusFilter === 'partial' ? ' active' : ''}" data-rstat="partial">درجة جزئية</button>
      <button type="button" class="filter-pill${statusFilter === 'wrong' ? ' active' : ''}" data-rstat="wrong">خطأ ✕</button>
      <button type="button" class="filter-pill${statusFilter === 'unanswered' ? ' active' : ''}" data-rstat="unanswered">لم يُحل</button>
    </div>
    ${viewMode === 'list' && deck.length > 0 ? `
      <div class="filter-row" style="justify-content:space-between;">
        <span style="font-size:0.82rem;font-weight:800;color:var(--slate-600);">المعروض: ${deck.length} سؤال</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn-secondary expand-all-btn" style="padding:4px 10px;font-size:0.8rem;">توسيع الكل</button>
          <button type="button" class="btn-secondary collapse-all-btn" style="padding:4px 10px;font-size:0.8rem;">طي الكل</button>
        </div>
      </div>
    ` : ''}
  `;

  filterPanel.querySelectorAll('[data-rtype]').forEach((b) => {
    b.onclick = () => {
      state.reviewTypeFilter = b.dataset.rtype;
      state.activeQuestionIndex = 0;
      renderReviewWorkspace(state, ctx);
    };
  });
  filterPanel.querySelectorAll('[data-rstat]').forEach((b) => {
    b.onclick = () => {
      state.reviewFilterMode = b.dataset.rstat;
      state.activeQuestionIndex = 0;
      renderReviewWorkspace(state, ctx);
    };
  });
  filterPanel.querySelector('.expand-all-btn')?.addEventListener('click', () => {
    deck.forEach((a) => state.reviewExpandedIds.add(a.id));
    renderReviewWorkspace(state, ctx);
  });
  filterPanel.querySelector('.collapse-all-btn')?.addEventListener('click', () => {
    state.reviewExpandedIds.clear();
    renderReviewWorkspace(state, ctx);
  });
  wrap.appendChild(filterPanel);

  if (viewMode === 'list') {
    const updateCardInPlace = (ans, cardEl) => {
      const isUngraded = ans.teacher_score == null && ans.ai_score == null;
      const nextScore = Number(ans.teacher_score ?? ans.ai_score ?? 0);
      const nextOutcome = isUngraded ? 'pending' : classifyAnswerOutcome(nextScore, ans.max_points);
      const nextLabel = isUngraded
        ? (readOnly ? '⏳ بانتظار التسليم' : '⏳ لم يُصحّح بعد')
        : (nextOutcome === 'correct' ? 'صحيح ✓' : nextOutcome === 'partial' ? 'درجة جزئية' : 'خطأ ✕');
      const nextCls = isUngraded
        ? 'badge-info'
        : (nextOutcome === 'correct' ? 'badge-ok' : nextOutcome === 'partial' ? 'badge-warn' : 'badge-danger');

      const aiBadge = cardEl.querySelector('.ai-status-badge');
      if (aiBadge) {
        aiBadge.className = `badge ai-status-badge ${ans.ai_uncertain ? 'badge-warn' : 'badge-ok'}`;
        aiBadge.textContent = ans.ai_uncertain ? 'غير مؤكد AI' : 'واضح';
      }
      const scoreBadge = cardEl.querySelector('.score-outcome-badge');
      if (scoreBadge) {
        scoreBadge.className = isUngraded
          ? `badge score-outcome-badge ${nextCls}`
          : `badge score-outcome-badge ${nextCls} math-ltr`;
        scoreBadge.textContent = isUngraded
          ? nextLabel
          : `${nextScore} / ${ans.max_points} (${nextLabel})`;
      }
      const scoreHost = cardEl.querySelector('.tinder-score-section');
      if (scoreHost) {
        attachScoreControls(scoreHost, supabase, ans, (_v, c) => updateCardInPlace(ans, c || cardEl), { readOnly });
      }
      const updatedTotal = computeAttemptTotalScore(attempt.answers);
      const topBadge = topbar.querySelector('.live-total-badge');
      if (topBadge) {
        topBadge.innerHTML = `المجموع: <span class="math-ltr">${escapeHtml(updatedTotal)} / ${escapeHtml(maxTotal)}</span>`;
      }
      const finalVal = wrap.querySelector('.final-total-val');
      if (finalVal) {
        finalVal.textContent = `${updatedTotal} / ${maxTotal}`;
      }
    };

    const cards = await Promise.all(
      deck.map((ans) =>
        buildQuestionCardElement(supabase, ans, {
          showNav: false,
          isFirst: false,
          collapsible: true,
          expanded: state.reviewExpandedIds.has(ans.id),
          readOnly,
          onToggleExpand: (next) => {
            if (next) state.reviewExpandedIds.add(ans.id);
            else state.reviewExpandedIds.delete(ans.id);
          },
          onPrev: () => {},
          onNext: () => {},
          onScored: (_val, cardEl) => updateCardInPlace(ans, cardEl)
        })
      )
    );
    if (seq !== reviewRenderSeq) return;
    for (const card of cards) {
      card.style.marginBottom = '14px';
      wrap.appendChild(card);
    }
    renderFinalConfirmCard(wrap, state, attempt, deck.length, ctx, { readOnly });
    return;
  }

  if (state.activeQuestionIndex >= deck.length) {
    renderFinalConfirmCard(wrap, state, attempt, deck.length, ctx, { readOnly });
    return;
  }

  const ans = deck[state.activeQuestionIndex];
  const card = await buildQuestionCardElement(supabase, ans, {
    showNav: true,
    isFirst: state.activeQuestionIndex === 0,
    readOnly,
    onPrev: () => {
      if (state.activeQuestionIndex > 0) {
        state.activeQuestionIndex -= 1;
        renderReviewWorkspace(state, ctx);
      }
    },
    onNext: () => {
      state.activeQuestionIndex += 1;
      renderReviewWorkspace(state, ctx);
    },
    onScored: () => {
      state.activeQuestionIndex += 1;
      renderReviewWorkspace(state, ctx);
    }
  });
  if (seq !== reviewRenderSeq) return;
  wrap.appendChild(card);
}

export async function renderReviewWorkspace(state, ctx) {
  stopActiveRecorder();
  wireLiveMonitorControls(state, ctx);
  const seq = ++reviewRenderSeq;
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
  await renderStudentGradingView(wrap, state, activeAttempt, ctx, seq);
}
