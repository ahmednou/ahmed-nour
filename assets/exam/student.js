import { EXAM_CONFIG } from '../core/config.js';
import {
  normalizeEgyptPhone,
  validateStudentPin,
  validateFullNameAr,
  validateSubmissionReadiness,
  getQuestionMissingReasonAr,
  shouldCountLeaveEvent,
  mergeAnswerWithDraft,
  formatPointsAr,
  sanitizeMathInput,
  parseFractionChoice,
  isArabicMathChoice,
  isInAppBrowser,
  buildChromeIntentUrl,
  filterQuestionsUnified,
  parseExamLinkParams,
  generateIdempotencyKey,
  fetchWithTimeout,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove
} from '../core/exam-core.js';
import { renderQuestionCanvas, prefetchExamDiagrams } from './canvas.js';
import { openCameraCropModal } from './camera.js';
import { EGYPT_GRADES } from '../core/grades.js';
import { renderMathInlineHtml } from '../core/math-html.js';

const { examId, examCode, isTeacherPreview } = parseExamLinkParams(window.location.search);
const EXAM_RESUME_KEY = 'exam_active_session_v1';
const currentExamKey = examId ? ('id:' + examId) : (examCode ? ('code:' + examCode) : '');

function monotonicNowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function syncServerClock(serverNowIso) {
  if (!serverNowIso) return;
  const srvMs = Date.parse(serverNowIso);
  if (Number.isFinite(srvMs)) {
    state.serverAnchorMs = srvMs;
    state.monoAnchorMs = monotonicNowMs();
  }
}

function getApproxServerNowMs() {
  if (state.serverAnchorMs) {
    return state.serverAnchorMs + Math.max(0, monotonicNowMs() - state.monoAnchorMs);
  }
  return Date.now();
}

function saveActiveExamResume(phone, pin) {
  if (!currentExamKey || !phone || !pin || state.previewMode) return;
  safeStorageSet(sessionStorage, EXAM_RESUME_KEY, JSON.stringify({ examKey: currentExamKey, phone, pin }));
}

function clearActiveExamResume() {
  safeStorageRemove(sessionStorage, EXAM_RESUME_KEY);
}

const state = {
  authMode: 'register',
  previewMode: false,
  attempt: null,
  student: null,
  exam: null,
  questions: [],
  answers: {},
  currentIndex: 0,
  serverAnchorMs: 0,
  monoAnchorMs: 0,
  pendingEvents: [],
  cheatExitCount: 0,
  warningShown: false,
  hiddenAtMs: null,
  hiddenQuestionId: null,
  hiddenUsedPicker: false,
  hiddenWasDocumentHidden: false,
  rapidPeekCount: 0,
  cameraModalOpen: false,
  cameraFallbackAtMs: null,
  uploadsInFlight: 0,
  storageWriteFailed: false,
  timerHandle: null,
  timerTickFn: null,
  syncHandle: null,
  syncDebounceHandle: null,
  syncInFlight: false,
  syncQueued: false,
  syncPromise: null,
  activeTickStartMs: null,
  submitting: false,
  submitIdempotencyKey: null,
  sessionReplaced: false,
  renderSeq: 0,
  lastCardWidth: 0,
  activeTemplateInput: null,
  inAppBrowser: false,
  inAppAcknowledged: false,
  stepperFilter: 'all'
};

const el = (id) => document.getElementById(id);

function saveLocalDraft() {
  if (!state.attempt || !state.attempt.id || state.previewMode) return;
  try {
    const draft = {};
    for (const [qid, a] of Object.entries(state.answers)) {
      if (a.selected_choice || Object.keys(a.template_values || {}).length > 0 || a.dirty) {
        draft[qid] = {
          selected_choice: a.selected_choice != null ? a.selected_choice : null,
          template_values: a.template_values != null ? a.template_values : {},
          dirty: Boolean(a.dirty)
        };
      }
    }
    const saved = safeStorageSet(localStorage, `exam_draft_${state.attempt.id}`, JSON.stringify(draft));
    state.storageWriteFailed = !saved;
  } catch (_e) {
    state.storageWriteFailed = true;
  }
}

function loadLocalDraft(attemptId) {
  try {
    const raw = safeStorageGet(localStorage, `exam_draft_${attemptId}`);
    return raw ? JSON.parse(raw) : {};
  } catch (_e) {
    return {};
  }
}

function clearLocalDraft(attemptId) {
  if (!attemptId) return;
  safeStorageRemove(localStorage, `exam_draft_${attemptId}`);
  safeStorageRemove(localStorage, `exam_peeks_${attemptId}`);
}

let wakeLockSentinel = null;
let antiCheatHandlers = null;
let beforeUnloadHandler = null;
let retryCutoffHandler = null;

function revokeBlobUrl(url) {
  if (!url || typeof url !== 'string' || url.indexOf('blob:') !== 0) return;
  try {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  } catch (_e) {
    // ignore revoke errors
  }
}

function revokeAllLocalPhotoUrls() {
  const entries = Object.values(state.answers || {});
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i];
    if (!a) continue;
    if (a.local_preview_url) {
      revokeBlobUrl(a.local_preview_url);
      a.local_preview_url = null;
    }
    if (a.pending_preview_url) {
      revokeBlobUrl(a.pending_preview_url);
      a.pending_preview_url = null;
    }
    a.pending_blob = null;
  }
}

function onOnlineSync() {
  if (state.attempt && !state.previewMode && !state.sessionReplaced) syncProgress();
}

function detachRetryCutoffListener() {
  if (retryCutoffHandler) {
    window.removeEventListener('online', retryCutoffHandler);
    retryCutoffHandler = null;
  }
}

function teardownSessionListeners() {
  if (antiCheatHandlers) {
    document.removeEventListener('visibilitychange', antiCheatHandlers.onVisibilityChange);
    window.removeEventListener('blur', antiCheatHandlers.onLeave);
    window.removeEventListener('focus', antiCheatHandlers.onReturn);
    antiCheatHandlers = null;
  }
  if (beforeUnloadHandler) {
    window.removeEventListener('beforeunload', beforeUnloadHandler);
    beforeUnloadHandler = null;
  }
  window.removeEventListener('online', onOnlineSync);
  detachRetryCutoffListener();
  revokeAllLocalPhotoUrls();
}

function setSyncBanner(msg) {
  const banner = el('sync-banner');
  if (!banner) return;
  if (msg) {
    banner.textContent = msg;
    banner.classList.remove('hidden');
  } else {
    banner.textContent = '';
    banner.classList.add('hidden');
  }
}

async function acquireWakeLock() {
  if (!('wakeLock' in navigator) || !navigator.wakeLock || !navigator.wakeLock.request) return;
  try {
    if (wakeLockSentinel && !wakeLockSentinel.released) return;
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    if (wakeLockSentinel && typeof wakeLockSentinel.addEventListener === 'function') {
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    }
  } catch (_e) {
    // ignore unsupported/battery-saver wake lock errors
  }
}

function releaseWakeLock() {
  try {
    if (wakeLockSentinel && typeof wakeLockSentinel.release === 'function') {
      wakeLockSentinel.release();
    }
  } catch (_e) {
    // ignore release errors
  }
  wakeLockSentinel = null;
}

function lockOutReplacedSession(message) {
  if (state.sessionReplaced) return;
  state.sessionReplaced = true;
  releaseWakeLock();
  teardownSessionListeners();
  setSyncBanner('');
  clearInterval(state.timerHandle);
  state.timerTickFn = null;
  clearInterval(state.syncHandle);
  clearTimeout(state.syncDebounceHandle);
  clearLocalDraft(state.attempt ? state.attempt.id : null);
  clearActiveExamResume();
  el('screen-exam').classList.add('hidden');
  el('timer-pill').classList.add('hidden');
  el('cheat-banner').classList.add('hidden');
  el('screen-done').classList.remove('hidden');
  el('done-title').textContent = 'تم إيقاف هذه الجلسة';
  el('done-msg').textContent = message || 'تم فتح الامتحان من جهاز آخر — تم إيقاف هذه الجلسة.';
}

const NETWORK_ERR_AR =
  'تعذر الاتصال بالخادم — تأكد من الإنترنت أو بدّل بين الواي فاي وباقة الموبايل، وافتح الرابط في Google Chrome.';

async function callEdge(fnName, payload, { retries = 2, timeoutMs = 15000 } = {}) {
  const url = `${EXAM_CONFIG.SUPABASE_URL}/functions/v1/${fnName}`;
  const headers = Object.assign(
    {
      'Content-Type': 'application/json',
      apikey: EXAM_CONFIG.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${EXAM_CONFIG.SUPABASE_ANON_KEY}`
    },
    state.attempt && state.attempt.session_token ? { 'x-session-token': state.attempt.session_token } : {}
  );
  const body = JSON.stringify(payload);

  for (let attempt = 0; attempt <= retries; attempt++) {
    let res;
    try {
      res = await fetchWithTimeout(url, { method: 'POST', headers, body }, timeoutMs);
    } catch (_e) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      throw new Error(NETWORK_ERR_AR);
    }

    if (res.status >= 500 && attempt < retries) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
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
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      throw new Error(NETWORK_ERR_AR);
    }
    if (!res.ok) {
      if (data && data.code === 'SESSION_REPLACED') lockOutReplacedSession(data.error);
      throw new Error(data.error || 'حدث خطأ في الاتصال بالخادم.');
    }
    return data;
  }
  throw new Error(NETWORK_ERR_AR);
}

function flushActiveQuestionTime() {
  const q = state.questions[state.currentIndex];
  if (!q || !state.activeTickStartMs) return;
  const nowMs = Date.now();
  const deltaSec = Math.max(0, Math.round((nowMs - state.activeTickStartMs) / 1000));
  const ans = state.answers[q.id];
  ans.total_seconds = (ans.total_seconds || 0) + deltaSec;
  ans.last_closed_at = new Date(nowMs).toISOString();
  if (deltaSec > 0) ans.timeDirty = true;
  state.activeTickStartMs = nowMs;
}

function scheduleDebouncedSync() {
  clearTimeout(state.syncDebounceHandle);
  state.syncDebounceHandle = setTimeout(() => {
    syncProgress();
  }, 1500);
}

function hasQuestionStarted(ans) {
  if (!ans) return false;
  if (String(ans.selected_choice != null ? ans.selected_choice : '').trim()) return true;
  if (Object.values(ans.template_values || {}).some((v) => String(v != null ? v : '').trim() !== '')) return true;
  return Boolean(ans.photo_path || ans.has_local_photo);
}

function updateQuestionStatusHint() {
  const q = state.questions[state.currentIndex];
  const ans = q ? state.answers[q.id] : null;
  const hintEl = el('q-status-hint');
  if (!hintEl) return;
  const missingReason = getQuestionMissingReasonAr(q, ans);
  if (hasQuestionStarted(ans) && missingReason) {
    hintEl.textContent = `⚠️ ${missingReason}`;
    hintEl.classList.remove('hidden');
  } else {
    hintEl.textContent = '';
    hintEl.classList.add('hidden');
  }
}

function applyStepperButtonState(b, item, idx) {
  const f = state.stepperFilter || 'all';
  const typeFilter = f === 'mcq' ? 'mcq' : f === 'written' ? 'written' : 'all';
  const statusFilter = f === 'solved' ? 'solved' : f === 'unsolved' ? 'unsolved' : 'all';
  const ans = state.answers[item.id];
  const missingReason = getQuestionMissingReasonAr(item, ans);
  b.classList.remove('active', 'done', 'partial', 'dimmed');
  if (idx === state.currentIndex) b.classList.add('active');
  else if (!missingReason) b.classList.add('done');
  else if (hasQuestionStarted(ans)) b.classList.add('partial');
  const matched = filterQuestionsUnified(
    [Object.assign({}, item, ans, { question_type: item.question_type })],
    { typeFilter, statusFilter }
  ).length > 0;
  if (!matched) b.classList.add('dimmed');
  b.title = missingReason || 'مكتمل';
  b.setAttribute(
    'aria-label',
    missingReason ? `سؤال ${idx + 1} — ${missingReason}` : `سؤال ${idx + 1} — مكتمل`
  );
}

function updateStepperButtonAt(idx) {
  const stepper = el('q-stepper');
  const item = state.questions[idx];
  if (!stepper || !item) return;
  const b = stepper.querySelector(`[data-q-idx="${idx}"]`);
  if (!b) {
    renderStepper();
    return;
  }
  applyStepperButtonState(b, item, idx);
}

function renderStepper() {
  const stepper = el('q-stepper');
  stepper.innerHTML = '';

  state.questions.forEach((item, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'q-step-btn';
    b.dataset.qIdx = String(idx);
    applyStepperButtonState(b, item, idx);
    b.textContent = String(idx + 1);
    b.onclick = () => openQuestionAt(idx);
    stepper.appendChild(b);
  });
}

document.querySelectorAll('[data-sfilter]').forEach((btn) => {
  btn.onclick = () => {
    state.stepperFilter = btn.dataset.sfilter || 'all';
    document.querySelectorAll('[data-sfilter]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderStepper();
  };
});

function buildChoiceContent(btn, text) {
  const raw = String(text != null ? text : '');
  const isLtrInterval = /^[\[\]0-9٠-٩.,٫\s−\-+∞π°/]+$/.test(raw) && /[\[\]∞]/.test(raw);
  if (isLtrInterval) {
    const sp = document.createElement('span');
    sp.dir = 'ltr';
    sp.style.cssText = 'unicode-bidi:isolate;display:inline-block;';
    sp.textContent = raw;
    btn.appendChild(sp);
    return;
  }

  if (isArabicMathChoice(raw) || /\[(?:v:|frac\(|sqrt\()|√/.test(raw) || parseFractionChoice(raw)) {
    const sp = document.createElement('span');
    sp.dir = 'rtl';
    sp.style.cssText = 'unicode-bidi:isolate;display:inline-block;';
    sp.innerHTML = renderMathInlineHtml(raw);
    btn.appendChild(sp);
    return;
  }

  if (/[\[\]∞√−+\d٠-٩π°]/.test(raw)) {
    const sp = document.createElement('span');
    sp.dir = 'ltr';
    sp.style.cssText = 'unicode-bidi:isolate;display:inline-block;';
    sp.textContent = raw;
    btn.appendChild(sp);
    return;
  }

  btn.textContent = raw;
}

function openQuestionAt(index) {
  if (state.questions.length === 0 || state.sessionReplaced) return;
  if (state.activeTickStartMs) flushActiveQuestionTime();
  state.currentIndex = Math.max(0, Math.min(state.questions.length - 1, index));
  const q = state.questions[state.currentIndex];
  const ans = state.answers[q.id];
  const nowIso = new Date().toISOString();
  el('q-photo-error').classList.add('hidden');
  el('q-photo-error').textContent = '';
  if (!ans.first_opened_at) ans.first_opened_at = nowIso;
  else ans.reopen_count = (ans.reopen_count || 0) + 1;
  state.activeTickStartMs = Date.now();

  renderCurrentQuestion();
  scheduleDebouncedSync();
}

async function renderActiveQuestionCanvas() {
  const q = state.questions[state.currentIndex];
  if (!q || !state.student) return;
  const seq = ++state.renderSeq;
  const canvas = el('q-canvas');
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

  const card = canvas.parentElement;
  if (card) state.lastCardWidth = card.clientWidth;

  await renderQuestionCanvas(canvas, {
    promptText: q.prompt_text,
    diagramUrl: q.diagram_url,
    watermarkText: `${state.student.full_name} • ${state.student.student_phone}`,
    examNotice: 'اختبار رسمي — يُمنع الحل الخارجي',
    isStale: () => seq !== state.renderSeq
  });
  if (seq !== state.renderSeq) return;
}

async function renderCurrentQuestion() {
  const q = state.questions[state.currentIndex];
  const ans = state.answers[q.id];

  // Synchronous UI update FIRST so choices, boxes, and photos never lag behind canvas images
  el('q-label').textContent = `سؤال ${state.currentIndex + 1} من ${state.questions.length}`;
  el('q-points').textContent = formatPointsAr(q.max_points);
  renderStepper();

  const choicesWrap = el('q-choices');
  choicesWrap.innerHTML = '';
  if (q.question_type === 'mcq' || q.question_type === 'mcq_with_steps') {
    choicesWrap.classList.remove('hidden');
    for (const c of q.choices || []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-btn${ans.selected_choice === c ? ' selected' : ''}`;
      buildChoiceContent(btn, c);
      btn.onclick = () => {
        ans.selected_choice = c;
        ans.dirty = true;
        ans.editRev = (ans.editRev || 0) + 1;
        choicesWrap.querySelectorAll('.choice-btn').forEach((b) => {
          b.classList.toggle('selected', b === btn);
        });
        saveLocalDraft();
        updateStepperButtonAt(state.currentIndex);
        updateQuestionStatusHint();
        scheduleDebouncedSync();
      };
      choicesWrap.appendChild(btn);
    }
  } else {
    choicesWrap.classList.add('hidden');
  }

  const tplWrap = el('q-template-wrap');
  const tplRow = el('q-template');
  const keypadEl = el('q-math-keypad');
  const tplErr = el('q-template-error');
  tplRow.innerHTML = '';
  keypadEl.innerHTML = '';
  tplErr.textContent = '';
  tplErr.classList.add('hidden');
  state.activeTemplateInput = null;

  if (q.question_type === 'written_steps' && Array.isArray(q.answer_template)) {
    tplWrap.classList.remove('hidden');
    const boxParts = q.answer_template.filter((p) => p.type === 'box');
    let boxIdx = 0;
    for (const part of q.answer_template) {
      if (part.type === 'text') {
        const sp = document.createElement('span');
        sp.className = 'template-text';
        sp.textContent = part.val;
        tplRow.appendChild(sp);
      } else if (part.type === 'box') {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.inputMode = 'decimal';
        inp.enterKeyHint = boxIdx === boxParts.length - 1 ? 'done' : 'next';
        boxIdx += 1;
        inp.className = 'template-box';
        inp.placeholder = part.placeholder || '';
        inp.value = ans.template_values && ans.template_values[part.id] != null ? ans.template_values[part.id] : '';
        if (!state.activeTemplateInput) state.activeTemplateInput = inp;
        inp.onfocus = () => {
          state.activeTemplateInput = inp;
        };
        inp.oninput = () => {
          const rawVal = inp.value;
          const clean = sanitizeMathInput(rawVal);
          if (clean !== rawVal) {
            inp.value = clean;
            tplErr.textContent = 'تم تجاهل رمز غير مدعوم — يُسمح بالأرقام والرموز: − . ٫ / √ π';
            tplErr.classList.remove('hidden');
          } else {
            tplErr.textContent = '';
            tplErr.classList.add('hidden');
          }
          ans.template_values = { ...(ans.template_values || {}), [part.id]: clean };
          ans.dirty = true;
          ans.editRev = (ans.editRev || 0) + 1;
          saveLocalDraft();
          updateStepperButtonAt(state.currentIndex);
          updateQuestionStatusHint();
          scheduleDebouncedSync();
        };
        tplRow.appendChild(inp);
      }
    }

    for (const sym of ['√', 'π', '/', '−', '٫']) {
      const kBtn = document.createElement('button');
      kBtn.type = 'button';
      kBtn.className = 'math-key-btn';
      kBtn.textContent = sym;
      kBtn.onmousedown = (e) => e.preventDefault();
      kBtn.onclick = () => {
        const target = state.activeTemplateInput;
        if (!target) return;
        const start = target.selectionStart != null ? target.selectionStart : target.value.length;
        const end = target.selectionEnd != null ? target.selectionEnd : target.value.length;
        target.value = target.value.slice(0, start) + sym + target.value.slice(end);
        target.focus();
        if (typeof target.setSelectionRange === 'function') {
          target.setSelectionRange(start + sym.length, start + sym.length);
        }
        target.dispatchEvent(new Event('input', { bubbles: true }));
      };
      keypadEl.appendChild(kBtn);
    }
  } else {
    tplWrap.classList.add('hidden');
  }

  updatePhotoSectionUI();

  el('btn-prev').disabled = state.currentIndex === 0;
  el('btn-next').disabled = state.currentIndex === state.questions.length - 1;
  updateQuestionStatusHint();

  await renderActiveQuestionCanvas();
}

function updatePhotoSectionUI() {
  const q = state.questions[state.currentIndex];
  if (!q) return;
  const ans = state.answers[q.id];
  const photoWrap = el('q-photo-wrap');
  const camBtn = el('btn-camera');
  const photoErr = el('q-photo-error');
  const preview = el('q-photo-preview');
  const photoImg = el('q-photo-img');
  const photoMeta = el('q-photo-meta');
  if (!photoWrap || !camBtn || !photoErr || !preview || !photoImg || !photoMeta) return;

  const showCamera = q.require_photo || q.question_type !== 'mcq';
  photoWrap.classList.toggle('hidden', !showCamera);

  let retryBtn = el('btn-retry-photo-upload');
  if (!retryBtn) {
    retryBtn = document.createElement('button');
    retryBtn.id = 'btn-retry-photo-upload';
    retryBtn.type = 'button';
    retryBtn.className = 'btn-secondary hidden';
    retryBtn.style.cssText = 'width:100%;margin-top:8px;border-color:var(--amber);color:#92400e;background:#fffbeb;';
    retryBtn.textContent = '🔄 إعادة محاولة الرفع';
    photoErr.insertAdjacentElement('afterend', retryBtn);
  }

  if (ans && ans.uploading) {
    camBtn.disabled = true;
    camBtn.textContent = '⏳ جاري رفع صورة الحل...';
  } else {
    camBtn.disabled = false;
    camBtn.textContent = q.require_photo
      ? '📷 تصوير خطوات الحل وتحديد الإجابة (مطلوب)'
      : '📷 تصوير خطوات الحل (اختياري)';
  }

  if (ans && ans.uploadError) {
    photoErr.textContent = ans.uploadError;
    photoErr.classList.remove('hidden');
  } else {
    photoErr.textContent = '';
    photoErr.classList.add('hidden');
  }

  if (ans && ans.pending_blob && !ans.uploading) {
    retryBtn.classList.remove('hidden');
    retryBtn.onclick = () => {
      if (!ans.pending_blob || ans.uploading) return;
      uploadQuestionPhoto(q, ans, ans.pending_blob, ans.pending_preview_url, ans.pending_size_kb);
    };
  } else {
    retryBtn.classList.add('hidden');
    retryBtn.onclick = null;
  }

  if (ans && ans.pending_preview_url && (ans.uploading || ans.uploadError)) {
    preview.classList.remove('hidden');
    photoImg.classList.remove('hidden');
    photoImg.src = ans.pending_preview_url;
    photoMeta.textContent = ans.uploading
      ? '⏳ جاري رفع الصورة إلى السيرفر...'
      : '⚠️ الصورة محفوظة مؤقتاً ولم تُرفع بعد — اضغط «إعادة محاولة الرفع».';
  } else if (ans && ans.local_preview_url) {
    preview.classList.remove('hidden');
    photoImg.classList.remove('hidden');
    photoImg.src = ans.local_preview_url;
    photoMeta.textContent = ans.photo_size_kb
      ? `تم حفظ الصورة بنجاح (${ans.photo_size_kb} كيلوبايت)`
      : 'تم إرفاق صورة الحل';
  } else if (ans && ans.photo_path) {
    preview.classList.remove('hidden');
    photoImg.classList.add('hidden');
    photoImg.removeAttribute('src');
    photoMeta.textContent = '✓ تم رفع صورة الحل مسبقاً (محفوظة على السيرفر)';
  } else {
    preview.classList.add('hidden');
    photoImg.removeAttribute('src');
  }
}

function buildAnswersPayload(all) {
  const selectedEntries = Object.entries(state.answers).filter(
    ([, a]) => all || a.dirty || a.timeDirty
  );
  return selectedEntries.map(([qid, a]) => ({
    question_id: qid,
    selected_choice: a.selected_choice,
    template_values: a.template_values,
    photo_path: a.photo_path,
    first_opened_at: a.first_opened_at,
    last_closed_at: a.last_closed_at,
    total_seconds: a.total_seconds,
    reopen_count: a.reopen_count
  }));
}

async function syncProgress({ force = false, all = false } = {}) {
  if (!state.attempt || state.previewMode || state.sessionReplaced) return { ok: true };
  if (state.submitting && !force) return { ok: true };

  if (state.syncInFlight) {
    if (!force) {
      state.syncQueued = true;
      return { ok: true };
    }
    try {
      await state.syncPromise;
    } catch (_e) {
      // continue with forced final sync
    }
  }

  flushActiveQuestionTime();
  const events = state.pendingEvents.splice(0, state.pendingEvents.length);
  const selectedEntries = Object.entries(state.answers).filter(([, a]) => all || a.dirty || a.timeDirty);
  const answersPayload = buildAnswersPayload(all);

  if (answersPayload.length === 0 && events.length === 0) return { ok: true };

  const sentMeta = new Map(
    selectedEntries.map(([qid, a]) => [qid, { rev: a.editRev || 0, sec: a.total_seconds || 0 }])
  );

  state.syncInFlight = true;
  const run = (async () => {
    try {
      const res = await callEdge(
        'student-sync',
        { action: 'sync', answers: answersPayload, events },
        { retries: force ? 2 : 1 }
      );
      if (res && res.server_now) {
        syncServerClock(res.server_now);
      }
      let clearedAny = false;
      for (const [qid, meta] of sentMeta.entries()) {
        const a = state.answers[qid];
        if (!a) continue;
        if (a.dirty && (a.editRev || 0) === meta.rev) {
          a.dirty = false;
          clearedAny = true;
        }
        if (a.timeDirty && (a.total_seconds || 0) === meta.sec) {
          a.timeDirty = false;
        }
      }
      if (clearedAny) saveLocalDraft();
      setSyncBanner('');
      if (res && typeof res.cheat_exit_count === 'number') {
        state.cheatExitCount = res.cheat_exit_count;
        state.warningShown = state.cheatExitCount > 0;
        showViolationBanner();
      }
      return { ok: true };
    } catch (err) {
      if (events.length && !state.sessionReplaced) state.pendingEvents.unshift(...events);
      if (!state.sessionReplaced) {
        setSyncBanner(
          state.storageWriteFailed
            ? '⚠️ تعذر حفظ إجاباتك على السيرفر ومساحة التخزين على جهازك ممتلئة أو في وضع التصفح الخفي — لا تغلق الصفحة حتى يعود الإنترنت.'
            : '⚠️ تعذر حفظ إجاباتك على السيرفر — محفوظة مؤقتاً على جهازك وستتم المزامنة تلقائياً عند عودة الإنترنت.'
        );
      }
      return { ok: false, error: err };
    } finally {
      state.syncInFlight = false;
      state.syncPromise = null;
      if (state.syncQueued && !state.submitting && !state.sessionReplaced) {
        state.syncQueued = false;
        syncProgress();
      }
    }
  })();

  state.syncPromise = run;
  return run;
}

async function uploadQuestionPhoto(q, ans, blob, dataUrl, sizeKB) {
  if (!q || !ans) return;
  const isCurrent = () => {
    const cur = state.questions[state.currentIndex];
    return Boolean(cur && cur.id === q.id);
  };
  if (!blob || !blob.size) {
    ans.uploadError = 'الصورة فارغة أو تالفة — أعد التصوير أو اختر صورة أخرى.';
    if (isCurrent()) updatePhotoSectionUI();
    return;
  }

  state.uploadsInFlight += 1;
  const uploadSeq = (ans.uploadSeq || 0) + 1;
  ans.uploadSeq = uploadSeq;
  const isLatestUpload = () => (ans.uploadSeq || 0) === uploadSeq;
  ans.uploading = true;
  ans.uploadError = '';
  if (ans.pending_preview_url && ans.pending_preview_url !== dataUrl && ans.pending_preview_url !== ans.local_preview_url) {
    revokeBlobUrl(ans.pending_preview_url);
  }
  ans.pending_blob = blob;
  ans.pending_preview_url = dataUrl;
  ans.pending_size_kb = sizeKB;
  if (isCurrent()) updatePhotoSectionUI();

  try {
    const up = await callEdge('student-sync', { action: 'upload_url', question_id: q.id });
    if (!isLatestUpload()) return;
    let putRes = null;
    for (let attempt = 0; attempt <= 1; attempt++) {
      if (!isLatestUpload()) return;
      try {
        putRes = await fetchWithTimeout(
          up.signedUrl,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'image/jpeg' },
            body: blob
          },
          25000
        );
        if (putRes.ok || putRes.status < 500) break;
      } catch (_e) {
        if (!isLatestUpload()) return;
        if (attempt === 1) throw new Error('فشل رفع صورة الحل بسبب ضعف الاتصال — اضغط «إعادة محاولة الرفع».');
      }
      if (attempt === 0) await new Promise((r) => setTimeout(r, 700));
    }
    if (!isLatestUpload()) return;
    if (!putRes || !putRes.ok) throw new Error('فشل رفع صورة الحل — اضغط «إعادة محاولة الرفع».');

    if (ans.local_preview_url && ans.local_preview_url !== dataUrl) {
      revokeBlobUrl(ans.local_preview_url);
    }
    ans.local_preview_url = dataUrl;
    ans.pending_blob = null;
    ans.pending_preview_url = null;
    ans.pending_size_kb = 0;
    ans.uploadError = '';
    ans.has_local_photo = true;
    ans.photo_size_kb = sizeKB;
    ans.photo_path = up.path;
    ans.dirty = true;
    ans.editRev = (ans.editRev || 0) + 1;

    const qIdx = state.questions.findIndex((item) => item.id === q.id);
    if (qIdx >= 0) updateStepperButtonAt(qIdx);
    if (isCurrent()) updateQuestionStatusHint();
    await syncProgress();
  } catch (err) {
    if (!isLatestUpload()) return;
    ans.uploadError = err.message || 'تعذر رفع صورة الحل — اضغط «إعادة محاولة الرفع».';
  } finally {
    state.uploadsInFlight = Math.max(0, state.uploadsInFlight - 1);
    if (isLatestUpload()) {
      ans.uploading = false;
      if (isCurrent()) updatePhotoSectionUI();
    } else if (dataUrl && dataUrl !== ans.pending_preview_url && dataUrl !== ans.local_preview_url) {
      revokeBlobUrl(dataUrl);
    }
  }
}

function handleCameraCapture() {
  if (state.cameraModalOpen) return;
  const q = state.questions[state.currentIndex];
  const ans = state.answers[q.id];
  const photoErr = el('q-photo-error');
  el('submit-error').textContent = '';
  photoErr.classList.add('hidden');
  photoErr.textContent = '';
  state.cameraModalOpen = true;

  openCameraCropModal({
    onClose: () => {
      state.cameraModalOpen = false;
      state.cameraFallbackAtMs = null;
    },
    onFallbackStateChange: (isOpen) => {
      state.cameraFallbackAtMs = isOpen ? Date.now() : null;
      if (isOpen) {
        state.pendingEvents.push({
          question_id: q.id,
          event_type: 'camera_fallback_open',
          occurred_at: new Date().toISOString()
        });
      }
    },
    onCropped: async ({ blob, dataUrl, sizeKB }) => {
      if (state.previewMode) {
        if (ans.local_preview_url && ans.local_preview_url !== dataUrl) {
          revokeBlobUrl(ans.local_preview_url);
        }
        ans.local_preview_url = dataUrl;
        ans.has_local_photo = true;
        ans.photo_size_kb = sizeKB;
        updatePhotoSectionUI();
        return;
      }
      await uploadQuestionPhoto(q, ans, blob, dataUrl, sizeKB);
    }
  });
}

function showViolationBanner() {
  if (state.cheatExitCount <= 0) return;
  el('cheat-banner').textContent =
    state.cheatExitCount === 1
      ? '⚠️ تحذير أول: تم تسجيل خروجك من شاشة الامتحان. التكرار يُحتسب مخالفة — العداد مستمر.'
      : `🚨 تم تسجيل خروج رقم ${state.cheatExitCount} وسيظهر في تقرير المعلم.`;
  el('cheat-banner').classList.remove('hidden');
}

function setupAntiCheatListeners() {
  if (state.previewMode) return;
  const persistPeeks = () => {
    if (state.attempt && state.attempt.id) {
      safeStorageSet(localStorage, `exam_peeks_${state.attempt.id}`, String(state.rapidPeekCount));
    }
  };

  const onLeave = (source) => {
    if (!state.attempt || state.submitting || state.sessionReplaced) return;
    if (source === 'blur' && state.cameraModalOpen && !document.hidden) return;
    const isHiddenNow = source === 'visibility' || Boolean(document.hidden);
    if (!state.hiddenAtMs) {
      state.hiddenAtMs = Date.now();
      const curQ = state.questions[state.currentIndex];
      state.hiddenQuestionId = curQ && curQ.id != null ? curQ.id : null;
      state.hiddenUsedPicker = state.cameraFallbackAtMs !== null;
      state.hiddenWasDocumentHidden = isHiddenNow;
    } else if (isHiddenNow) {
      state.hiddenWasDocumentHidden = true;
    }
  };

  const onBlur = () => onLeave('blur');

  const onReturn = () => {
    if (!state.hiddenAtMs) return;
    const awayMs = Date.now() - state.hiddenAtMs;
    const hiddenAtIso = new Date(state.hiddenAtMs).toISOString();
    const qid = state.hiddenQuestionId;
    const usedPicker = state.hiddenUsedPicker;
    const wasDocumentHidden = state.hiddenWasDocumentHidden;
    state.hiddenAtMs = null;
    state.hiddenQuestionId = null;
    state.hiddenUsedPicker = false;
    state.hiddenWasDocumentHidden = false;

    const awaySec = Math.max(1, Math.round(awayMs / 1000));

    if (shouldCountLeaveEvent(awayMs, { minAwayMs: 1500, usedPicker, pickerGraceMs: 60000 })) {
      state.cheatExitCount += 1;
      if (!state.warningShown) {
        state.warningShown = true;
        state.pendingEvents.push({
          question_id: qid,
          event_type: 'warning_shown',
          occurred_at: hiddenAtIso
        });
      }
      showViolationBanner();
      state.pendingEvents.push(
        { question_id: qid, event_type: 'tab_hidden', occurred_at: hiddenAtIso },
        {
          question_id: qid,
          event_type: 'tab_visible',
          occurred_at: new Date().toISOString(),
          duration_away_seconds: awaySec
        }
      );
      syncProgress();
    } else if (wasDocumentHidden && !usedPicker && awayMs >= 300) {
      state.rapidPeekCount += 1;
      if (state.rapidPeekCount >= 3) {
        state.rapidPeekCount = 0;
        persistPeeks();
        state.cheatExitCount += 1;
        showViolationBanner();
        state.pendingEvents.push({
          question_id: qid,
          event_type: 'rapid_exits',
          occurred_at: hiddenAtIso,
          duration_away_seconds: awaySec
        });
        syncProgress();
      } else {
        persistPeeks();
      }
    }
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      onLeave('visibility');
    } else {
      onReturn();
      if (state.attempt && !state.submitting && !state.sessionReplaced) {
        acquireWakeLock();
        if (typeof state.timerTickFn === 'function') state.timerTickFn();
      }
    }
  };

  if (antiCheatHandlers) {
    document.removeEventListener('visibilitychange', antiCheatHandlers.onVisibilityChange);
    window.removeEventListener('blur', antiCheatHandlers.onLeave);
    window.removeEventListener('focus', antiCheatHandlers.onReturn);
  }
  antiCheatHandlers = { onVisibilityChange, onLeave: onBlur, onReturn };
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onReturn);

  if (!beforeUnloadHandler) {
    beforeUnloadHandler = (e) => {
      if (!state.attempt || state.previewMode || state.submitting || state.sessionReplaced) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnloadHandler);
  }
}

function startCountdownTimer() {
  const pill = el('timer-pill');
  pill.classList.remove('hidden');
  const deadlineMs = Date.parse(state.attempt.effective_deadline);

  const tick = () => {
    const approxServerNow = getApproxServerNowMs();
    const remSec = Math.max(0, Math.floor((deadlineMs - approxServerNow) / 1000));
    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    const ss = String(remSec % 60).padStart(2, '0');
    pill.textContent = `${mm}:${ss}`;

    pill.classList.toggle('warn', remSec <= 300 && remSec > 60);
    pill.classList.toggle('danger', remSec <= 60);

    if (remSec <= 0) {
      clearInterval(state.timerHandle);
      submitExam(true);
    }
  };
  state.timerTickFn = tick;
  tick();
  state.timerHandle = setInterval(tick, 1000);
}

async function submitExam(isCutoff = false) {
  if (state.submitting || state.sessionReplaced) return;
  if (state.uploadsInFlight > 0) {
    if (!isCutoff) {
      el('submit-error').textContent = '⏳ جاري رفع صورة الحل — انتظر لحظة حتى يكتمل الرفع ثم اضغط تسليم.';
      return;
    }
    const maxWaitMs = 6000;
    const waitedStart = Date.now();
    while (state.uploadsInFlight > 0 && Date.now() - waitedStart < maxWaitMs) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  if (!isCutoff) {
    const check = validateSubmissionReadiness(state.questions, state.answers);
    if (!check.ok) {
      const nums = check.missing
        .map((m) => state.questions.findIndex((q) => q.id === m.questionId) + 1)
        .join('، ');
      el('submit-error').textContent =
        `يرجى استكمال الإجابة والخطوات المصورة المطلوبة في الأسئلة: \u2066(${nums})\u2069.`;
      return;
    }
  }

  state.submitting = true;
  releaseWakeLock();
  clearInterval(state.timerHandle);
  state.timerTickFn = null;
  clearInterval(state.syncHandle);
  clearTimeout(state.syncDebounceHandle);
  if (state.previewMode) {
    el('screen-exam').classList.add('hidden');
    el('timer-pill').classList.add('hidden');
    el('screen-done').classList.remove('hidden');
    el('done-title').textContent = 'اكتملت معاينة المعلم';
    el('done-msg').textContent = 'تمت تجربة جميع الأسئلة بنجاح (وضع المعاينة لا يحفظ أي بيانات).';
    const dashBtn = el('btn-go-dashboard');
    if (dashBtn) dashBtn.classList.add('hidden');
    return;
  }
  el('submit-error').textContent = '';
  el('btn-submit').disabled = true;
  el('btn-submit').textContent = 'جاري تسليم الإجابات...';

  try {
    const syncRes = await syncProgress({ force: true, all: true });
    if (!isCutoff) {
      const hasDirty = Object.values(state.answers || {}).some((a) => Boolean(a && a.dirty));
      if ((syncRes && syncRes.ok === false) || hasDirty) {
        throw new Error('تعذر حفظ جميع إجاباتك على السيرفر — لم يتم تسليم الامتحان، تأكد من الإنترنت وحاول مرة أخرى.');
      }
      await callEdge('student-submit-grade', { idempotency_key: state.submitIdempotencyKey });
    } else {
      await callEdge('student-submit-grade', {
        idempotency_key: state.submitIdempotencyKey,
        is_cutoff: true,
        answers: buildAnswersPayload(true)
      });
    }
  } catch (err) {
    if (state.sessionReplaced) return;
    state.submitting = false;
    el('btn-submit').disabled = false;
    el('btn-submit').textContent = 'تسليم الامتحان وإنهاء المحاولة ✓';
    if (isCutoff) {
      el('submit-error').textContent = 'انتهى الوقت وانقطع الاتصال — سيتم التسليم تلقائياً فور عودة الإنترنت أو اضغط تسليم.';
      if (!retryCutoffHandler) {
        retryCutoffHandler = () => {
          detachRetryCutoffListener();
          submitExam(true);
        };
        window.addEventListener('online', retryCutoffHandler);
      }
    } else {
      el('submit-error').textContent = err.message || 'حدث خطأ أثناء التسليم — حاول مرة أخرى.';
      startCountdownTimer();
    }
    return;
  }

  teardownSessionListeners();
  setSyncBanner('');
  clearLocalDraft(state.attempt ? state.attempt.id : null);
  clearActiveExamResume();
  el('screen-exam').classList.add('hidden');
  el('timer-pill').classList.add('hidden');
  el('cheat-banner').classList.add('hidden');
  el('screen-done').classList.remove('hidden');
  el('done-msg').textContent = isCutoff
    ? 'انتهى الوقت المحدد للامتحان وتم تسليم الأسئلة التي قمت بحلها تلقائياً — جاري التصحيح وفي انتظار تأكيد المعلم.'
    : 'تم استلام إجاباتك وصور الخطوات بنجاح — جاري التصحيح وستظهر النتيجة بعد تأكيد المعلم.';
}

function setAuthMode(mode) {
  state.authMode = mode === 'login' ? 'login' : 'register';
  document.querySelectorAll('[data-auth-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.authMode === state.authMode);
  });
  el('pane-register').classList.toggle('hidden', state.authMode !== 'register');
  el('pane-login').classList.toggle('hidden', state.authMode !== 'login');
  el('login-error').textContent = '';
}

document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
  btn.onclick = () => setAuthMode(btn.dataset.authMode);
});

const gradeSelect = el('inp-grade');
if (gradeSelect) {
  gradeSelect.innerHTML = '<option value="">اختر الصف الدراسي...</option>';
  for (const g of EGYPT_GRADES) {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.label} (${g.short})`;
    gradeSelect.appendChild(opt);
  }
}

const savedPhone = safeStorageGet(localStorage, 'exam_student_phone');
if (savedPhone) {
  el('inp-login-phone').value = savedPhone;
  setAuthMode('login');
}

function showInAppCopyFeedback(msg) {
  for (const id of ['inapp-copy-status', 'inapp-confirm-copy-status']) {
    const statusEl = el(id);
    if (!statusEl) continue;
    statusEl.textContent = msg;
    statusEl.classList.remove('hidden');
  }
}

function openExamInChrome() {
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const intentUrl = isAndroid ? buildChromeIntentUrl(window.location.href) : '';
  if (intentUrl) {
    window.location.href = intentUrl;
    return;
  }
  copyExamLink();
}

async function copyExamLink() {
  const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  try {
    await navigator.clipboard.writeText(window.location.href);
    showInAppCopyFeedback(
      isIos
        ? '✓ تم نسخ الرابط — افتح متصفح Safari والصقه هناك.'
        : '✓ تم نسخ الرابط — افتح متصفح Chrome والصقه هناك.'
    );
  } catch (_e) {
    showInAppCopyFeedback(
      isIos
        ? 'اضغط على زر المشاركة أو البوصلة بالأسفل واختر (فتح في Safari).'
        : 'اضغط على قائمة ⋮ بالأعلى واختر (فتح في كروم / Open in Chrome).'
    );
  }
}

state.inAppBrowser = isInAppBrowser(navigator.userAgent, document.referrer);
if (state.inAppBrowser && el('inapp-banner')) {
  el('inapp-banner').classList.remove('hidden');
}
if (el('btn-open-chrome')) el('btn-open-chrome').addEventListener('click', openExamInChrome);
if (el('btn-copy-link')) el('btn-copy-link').addEventListener('click', copyExamLink);
if (el('btn-confirm-open-chrome')) el('btn-confirm-open-chrome').addEventListener('click', openExamInChrome);
if (el('btn-confirm-copy')) el('btn-confirm-copy').addEventListener('click', copyExamLink);
if (el('btn-continue-inapp')) {
  el('btn-continue-inapp').addEventListener('click', () => {
    state.inAppAcknowledged = true;
    if (el('inapp-confirm-box')) el('inapp-confirm-box').classList.add('hidden');
    startExamFlow();
  });
}

async function startExamFlow(opts) {
  const autoResume = Boolean(opts && opts.autoResume);
  el('login-error').textContent = '';
  if (!examId && !examCode) {
    el('login-error').textContent = 'رابط الامتحان غير مكتمل. افتح الرابط المرسل من المعلم.';
    return;
  }
  if (!autoResume && state.inAppBrowser && !state.inAppAcknowledged) {
    if (el('inapp-confirm-box')) el('inapp-confirm-box').classList.remove('hidden');
    return;
  }

  let payload;
  if (state.authMode === 'register') {
    const fullName = el('inp-name').value.trim();
    const phone = normalizeEgyptPhone(el('inp-phone').value);
    const guardian = normalizeEgyptPhone(el('inp-guardian').value);
    const pinCheck = validateStudentPin(el('inp-reg-pin').value, el('inp-reg-pin2').value);

    if (!validateFullNameAr(fullName)) {
      el('login-error').textContent = 'اكتب الاسم ثلاثياً على الأقل (٣ كلمات صحيحة).';
      return;
    }
    if (!phone || !guardian) {
      el('login-error').textContent = 'اكتب رقم هاتفك ورقم هاتف ولي الأمر المصري بشكل صحيح.';
      return;
    }
    if (phone === guardian) {
      el('login-error').textContent = 'رقم ولي الأمر يجب أن يكون مختلفاً عن رقم الطالب.';
      return;
    }
    if (!pinCheck.ok) {
      el('login-error').textContent = pinCheck.error;
      return;
    }
    payload = {
      mode: 'register',
      exam_id: examId,
      exam_code: examCode,
      full_name: fullName,
      grade_level: (el('inp-grade') && el('inp-grade').value) || '',
      student_phone: phone,
      guardian_phone: guardian,
      pin_code: pinCheck.pin,
      pin_confirm: pinCheck.pin
    };
  } else {
    const phone = normalizeEgyptPhone(el('inp-login-phone').value);
    const pinCheck = validateStudentPin(el('inp-login-pin').value);
    if (!phone || !pinCheck.ok) {
      el('login-error').textContent = 'اكتب رقم هاتفك المصري والكود السري (4–6 أرقام).';
      return;
    }
    payload = {
      mode: 'login',
      exam_id: examId,
      exam_code: examCode,
      student_phone: phone,
      pin_code: pinCheck.pin
    };
  }

  const startBtn = el('btn-start');
  startBtn.disabled = true;
  startBtn.textContent = 'جاري الدخول...';

  try {
    const res = await callEdge('student-auth-start', payload, {
      retries: state.authMode === 'register' ? 0 : 2
    });
    safeStorageSet(localStorage, 'exam_student_phone', res.student.student_phone);

    state.student = res.student;
    state.exam = res.exam;
    state.attempt = res.attempt;
    state.submitIdempotencyKey = generateIdempotencyKey();
    state.questions = res.questions;
    state.serverAnchorMs = 0;
    state.monoAnchorMs = 0;
    syncServerClock(res.server_now);
    state.cheatExitCount = res.attempt.cheat_exit_count || 0;
    state.warningShown = state.cheatExitCount > 0;
    state.rapidPeekCount = Math.max(
      0,
      Number(safeStorageGet(localStorage, `exam_peeks_${res.attempt.id}`, '0') || 0) || 0
    );

    el('hdr-title').textContent = res.exam.title;
    el('hdr-student').textContent = `${res.student.full_name} — ${res.student.student_phone}`;

    if (res.attempt.status !== 'in_progress') {
      clearActiveExamResume();
      el('screen-login').classList.add('hidden');
      el('cheat-banner').classList.add('hidden');
      el('screen-done').classList.remove('hidden');
      el('done-msg').textContent =
        res.attempt.status === 'confirmed'
          ? `درجتك المعتمدة: ${res.attempt.teacher_total_score} — اضغط بالأسفل لعرض تفاصيل إجاباتك ونموذج الإجابة.`
          : 'تم تسليم هذا الامتحان مسبقاً — في انتظار مراجعة وتأكيد المعلم.';
      return;
    }

    const savedMap = new Map((res.saved_answers || []).map((a) => [a.question_id, a]));
    const localDraft = loadLocalDraft(res.attempt.id);
    let needsDraftSync = false;

    for (const q of state.questions) {
      const prev = savedMap.get(q.id);
      const draft = localDraft[q.id];
      const merged = mergeAnswerWithDraft(prev, draft);
      if (merged.needsSync) needsDraftSync = true;

      state.answers[q.id] = {
        selected_choice: merged.selected_choice,
        template_values: merged.template_values,
        dirty: Boolean(draft && draft.dirty),
        timeDirty: false,
        editRev: 0,
        photo_path: prev && prev.photo_path != null ? prev.photo_path : null,
        local_preview_url: prev && prev.photo_preview_url != null ? prev.photo_preview_url : null,
        first_opened_at: prev && prev.first_opened_at != null ? prev.first_opened_at : null,
        last_closed_at: prev && prev.last_closed_at != null ? prev.last_closed_at : null,
        total_seconds: prev && prev.total_seconds != null ? prev.total_seconds : 0,
        reopen_count: prev && prev.reopen_count != null ? prev.reopen_count : 0,
        has_local_photo: Boolean(prev && prev.photo_path)
      };
    }

    saveActiveExamResume(res.student.student_phone, payload.pin_code);
    el('screen-login').classList.add('hidden');
    el('screen-exam').classList.remove('hidden');
    showViolationBanner();

    setupAntiCheatListeners();
    acquireWakeLock();
    startCountdownTimer();
    prefetchExamDiagrams(state.questions.map((q) => q.diagram_url));
    openQuestionAt(0);
    if (needsDraftSync) syncProgress();
    state.syncHandle = setInterval(() => syncProgress(), 30000);
  } catch (err) {
    if (autoResume) {
      clearActiveExamResume();
      el('login-error').textContent = '';
    } else {
      el('login-error').textContent = err.message;
    }
    startBtn.disabled = false;
    startBtn.textContent = 'بدء الامتحان الآن';
  }
}

el('btn-start').onclick = () => startExamFlow();
el('btn-prev').onclick = () => openQuestionAt(state.currentIndex - 1);
el('btn-next').onclick = () => openQuestionAt(state.currentIndex + 1);
el('btn-camera').onclick = handleCameraCapture;
el('btn-submit').onclick = () => submitExam(false);
window.addEventListener('online', onOnlineSync);

let resizeTimer = null;
const scheduleCanvasResize = () => {
  if (!state.attempt || el('screen-exam').classList.contains('hidden')) return;
  const qCanvas = el('q-canvas');
  const card = qCanvas ? qCanvas.parentElement : null;
  if (!card) return;
  if (Math.abs(card.clientWidth - state.lastCardWidth) < 4) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    renderActiveQuestionCanvas();
  }, 100);
};

if (typeof ResizeObserver !== 'undefined') {
  const qCanvasEl = el('q-canvas');
  const cardEl = qCanvasEl ? qCanvasEl.parentElement : null;
  if (cardEl) new ResizeObserver(scheduleCanvasResize).observe(cardEl);
}
window.addEventListener('orientationchange', () => setTimeout(scheduleCanvasResize, 120));

async function initTeacherPreview() {
  if (!isTeacherPreview || (!examId && !examCode)) return;
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    const sb = createClient(EXAM_CONFIG.SUPABASE_URL, EXAM_CONFIG.SUPABASE_ANON_KEY);
    const { data: { session } } = await sb.auth.getSession();
    if (!session || !session.access_token) {
      el('login-error').textContent = 'يرجى تسجيل الدخول في لوحة المعلم أولاً لاستخدام المعاينة الفورية.';
      return;
    }

    const res = await fetch(`${EXAM_CONFIG.SUPABASE_URL}/functions/v1/student-auth-start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: EXAM_CONFIG.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ teacher_preview: true, exam_id: examId, exam_code: examCode })
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_e) {
      throw new Error(NETWORK_ERR_AR);
    }
    if (!data || typeof data !== 'object') throw new Error(NETWORK_ERR_AR);
    if (!res.ok) throw new Error(data.error || 'تعذر فتح معاينة المعلم.');

    state.previewMode = true;
    state.student = data.student;
    state.exam = data.exam;
    state.attempt = data.attempt;
    state.questions = data.questions || [];
    syncServerClock(data.server_now);
    for (const q of state.questions) {
      state.answers[q.id] = {
        selected_choice: null,
        template_values: {},
        dirty: false,
        editRev: 0,
        photo_path: null,
        local_preview_url: null,
        first_opened_at: null,
        last_closed_at: null,
        total_seconds: 0,
        reopen_count: 0,
        has_local_photo: false
      };
    }

    el('hdr-title').textContent = data.exam.title;
    el('hdr-student').textContent = data.student.full_name;
    if (el('preview-banner')) el('preview-banner').classList.remove('hidden');
    el('screen-login').classList.add('hidden');
    el('screen-exam').classList.remove('hidden');
    startCountdownTimer();
    prefetchExamDiagrams(state.questions.map((q) => q.diagram_url));
    openQuestionAt(0);
  } catch (err) {
    el('login-error').textContent = err.message;
  }
}

function tryAutoResumeExam() {
  if (isTeacherPreview || !currentExamKey) return;
  const raw = safeStorageGet(sessionStorage, EXAM_RESUME_KEY);
  if (!raw) return;
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_e) {
    clearActiveExamResume();
    return;
  }
  if (!parsed || parsed.examKey !== currentExamKey || !parsed.phone || !parsed.pin) {
    return;
  }
  el('inp-login-phone').value = parsed.phone;
  el('inp-login-pin').value = parsed.pin;
  setAuthMode('login');
  state.inAppAcknowledged = true;
  startExamFlow({ autoResume: true });
}

initTeacherPreview();
tryAutoResumeExam();
