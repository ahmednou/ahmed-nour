import { EXAM_CONFIG } from './exam-config.js';
import {
  normalizeEgyptPhone,
  validateStudentPin,
  validateSubmissionReadiness,
  shouldCountTabExit
} from './exam-core.js';
import { renderQuestionCanvas } from './exam-canvas.js';
import { openCameraCropModal } from './exam-camera.js';

const params = new URLSearchParams(window.location.search);
const examId = params.get('exam')?.trim() || '';

const state = {
  authMode: 'register',
  attempt: null,
  student: null,
  exam: null,
  questions: [],
  answers: {},
  currentIndex: 0,
  serverOffsetMs: 0,
  pendingEvents: [],
  cheatExitCount: 0,
  warningShown: false,
  hiddenAtMs: null,
  hiddenQuestionId: null,
  cameraModalOpen: false,
  cameraFallbackOpen: false,
  timerHandle: null,
  syncHandle: null,
  activeTickStartMs: null,
  submitting: false
};

const el = (id) => document.getElementById(id);

async function callEdge(fnName, payload) {
  const res = await fetch(`${EXAM_CONFIG.SUPABASE_URL}/functions/v1/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: EXAM_CONFIG.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${EXAM_CONFIG.SUPABASE_ANON_KEY}`,
      ...(state.attempt?.session_token ? { 'x-session-token': state.attempt.session_token } : {})
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'حدث خطأ في الاتصال بالخادم.');
  return data;
}

function flushActiveQuestionTime() {
  const q = state.questions[state.currentIndex];
  if (!q || !state.activeTickStartMs) return;
  const nowMs = Date.now();
  const deltaSec = Math.max(0, Math.round((nowMs - state.activeTickStartMs) / 1000));
  const ans = state.answers[q.id];
  ans.total_seconds = (ans.total_seconds || 0) + deltaSec;
  ans.last_closed_at = new Date(nowMs).toISOString();
  state.activeTickStartMs = nowMs;
}

function openQuestionAt(index) {
  if (state.questions.length === 0) return;
  if (state.activeTickStartMs) flushActiveQuestionTime();
  state.currentIndex = Math.max(0, Math.min(state.questions.length - 1, index));
  const q = state.questions[state.currentIndex];
  const ans = state.answers[q.id];
  const nowIso = new Date().toISOString();
  if (!ans.first_opened_at) ans.first_opened_at = nowIso;
  else ans.reopen_count = (ans.reopen_count || 0) + 1;
  state.activeTickStartMs = Date.now();

  renderCurrentQuestion();
  syncProgress();
}

async function renderCurrentQuestion() {
  const q = state.questions[state.currentIndex];
  const ans = state.answers[q.id];

  el('q-label').textContent = `سؤال ${state.currentIndex + 1} من ${state.questions.length}`;
  el('q-points').textContent = `${q.max_points} درجات`;

  el('q-stepper').innerHTML = '';
  state.questions.forEach((item, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'q-step-btn';
    if (idx === state.currentIndex) b.classList.add('active');
    else if (validateSubmissionReadiness([item], state.answers).ok) b.classList.add('done');
    b.textContent = String(idx + 1);
    b.onclick = () => openQuestionAt(idx);
    el('q-stepper').appendChild(b);
  });

  await renderQuestionCanvas(el('q-canvas'), {
    promptText: q.prompt_text,
    diagramUrl: q.diagram_url,
    watermarkText: `${state.student.full_name} • ${state.student.student_phone}`,
    examNotice: 'اختبار رسمي — يُمنع الحل الخارجي'
  });

  const choicesWrap = el('q-choices');
  choicesWrap.innerHTML = '';
  if (q.question_type === 'mcq' || q.question_type === 'mcq_with_steps') {
    choicesWrap.classList.remove('hidden');
    for (const c of q.choices || []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-btn${ans.selected_choice === c ? ' selected' : ''}`;
      if (/[\[\]∞√\/−+\d٠-٩π°]/.test(c)) {
        const sp = document.createElement('span');
        sp.dir = 'ltr';
        sp.style.cssText = 'unicode-bidi:isolate;display:inline-block;';
        sp.textContent = c;
        btn.appendChild(sp);
      } else {
        btn.textContent = c;
      }
      btn.onclick = () => {
        ans.selected_choice = c;
        renderCurrentQuestion();
      };
      choicesWrap.appendChild(btn);
    }
  } else {
    choicesWrap.classList.add('hidden');
  }

  const tplWrap = el('q-template-wrap');
  const tplRow = el('q-template');
  tplRow.innerHTML = '';
  if (q.question_type === 'written_steps' && Array.isArray(q.answer_template)) {
    tplWrap.classList.remove('hidden');
    for (const part of q.answer_template) {
      if (part.type === 'text') {
        const sp = document.createElement('span');
        sp.className = 'template-text';
        sp.textContent = part.val;
        tplRow.appendChild(sp);
      } else if (part.type === 'box') {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'template-box';
        inp.placeholder = part.placeholder || '';
        inp.value = ans.template_values?.[part.id] ?? '';
        inp.oninput = () => {
          ans.template_values = { ...(ans.template_values || {}), [part.id]: inp.value };
        };
        tplRow.appendChild(inp);
      }
    }
  } else {
    tplWrap.classList.add('hidden');
  }

  const photoWrap = el('q-photo-wrap');
  const preview = el('q-photo-preview');
  const showCamera = q.require_photo || q.question_type !== 'mcq';
  photoWrap.classList.toggle('hidden', !showCamera);
  el('btn-camera').textContent = q.require_photo
    ? '📷 تصوير خطوات الحل وتحديد الإجابة (مطلوب)'
    : '📷 تصوير خطوات الحل (اختياري)';

  if (ans.local_preview_url) {
    preview.classList.remove('hidden');
    el('q-photo-img').src = ans.local_preview_url;
    el('q-photo-meta').textContent = ans.photo_size_kb
      ? `تم حفظ الصورة بنجاح (${ans.photo_size_kb} كيلوبايت)`
      : 'تم إرفاق صورة الحل';
  } else {
    preview.classList.add('hidden');
  }

  el('btn-prev').disabled = state.currentIndex === 0;
  el('btn-next').disabled = state.currentIndex === state.questions.length - 1;
}

async function syncProgress() {
  if (!state.attempt || state.submitting) return;
  flushActiveQuestionTime();
  const events = state.pendingEvents.splice(0, state.pendingEvents.length);
  const answersPayload = Object.entries(state.answers).map(([qid, a]) => ({
    question_id: qid,
    selected_choice: a.selected_choice,
    template_values: a.template_values,
    photo_path: a.photo_path,
    first_opened_at: a.first_opened_at,
    last_closed_at: a.last_closed_at,
    total_seconds: a.total_seconds,
    reopen_count: a.reopen_count
  }));

  try {
    await callEdge('student-sync', { action: 'sync', answers: answersPayload, events });
  } catch {
    if (events.length) state.pendingEvents.unshift(...events);
  }
}

function handleCameraCapture() {
  const q = state.questions[state.currentIndex];
  const ans = state.answers[q.id];
  el('submit-error').textContent = '';
  state.cameraModalOpen = true;

  openCameraCropModal({
    onClose: () => {
      state.cameraModalOpen = false;
    },
    onFallbackStateChange: (isOpen) => {
      state.cameraFallbackOpen = isOpen;
      if (isOpen) {
        state.pendingEvents.push({
          question_id: q.id,
          event_type: 'camera_fallback_open',
          occurred_at: new Date().toISOString()
        });
      }
    },
    onCropped: async ({ blob, dataUrl, sizeKB }) => {
      try {
        const up = await callEdge('student-sync', { action: 'upload_url', question_id: q.id });
        const putRes = await fetch(up.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'image/jpeg' },
          body: blob
        });
        if (!putRes.ok) throw new Error('فشل رفع صورة الحل، حاول مرة أخرى.');
        ans.local_preview_url = dataUrl;
        ans.has_local_photo = true;
        ans.photo_size_kb = sizeKB;
        ans.photo_path = up.path;
        await syncProgress();
        renderCurrentQuestion();
      } catch (err) {
        el('submit-error').textContent = err.message || 'تعذر رفع صورة الحل.';
      }
    }
  });
}

function setupAntiCheatListeners() {
  const onHidden = () => {
    if (!state.attempt || state.submitting || state.cameraModalOpen || state.cameraFallbackOpen) return;
    if (!state.hiddenAtMs) {
      state.hiddenAtMs = Date.now();
      state.hiddenQuestionId = state.questions[state.currentIndex]?.id ?? null;
    }
  };

  const onVisible = () => {
    if (!state.hiddenAtMs) return;
    const awayMs = Date.now() - state.hiddenAtMs;
    const hiddenAtIso = new Date(state.hiddenAtMs).toISOString();
    const qid = state.hiddenQuestionId;
    state.hiddenAtMs = null;
    state.hiddenQuestionId = null;

    if (!shouldCountTabExit(awayMs, 2500)) return;

    const awaySec = Math.max(1, Math.round(awayMs / 1000));
    state.cheatExitCount += 1;

    if (!state.warningShown) {
      state.warningShown = true;
      el('cheat-banner').textContent =
        '⚠️ تحذير أول: تم تسجيل خروجك من شاشة الامتحان. التكرار يُحتسب مخالفة — العداد مستمر.';
      el('cheat-banner').classList.remove('hidden');
      state.pendingEvents.push({
        question_id: qid,
        event_type: 'warning_shown',
        occurred_at: hiddenAtIso
      });
    } else {
      el('cheat-banner').textContent =
        `🚨 تم تسجيل خروج رقم ${state.cheatExitCount} على سؤال ${state.currentIndex + 1} وسيظهر في تقرير المعلم.`;
      el('cheat-banner').classList.remove('hidden');
    }

    state.pendingEvents.push(
      {
        question_id: qid,
        event_type: 'tab_hidden',
        occurred_at: hiddenAtIso
      },
      {
        question_id: qid,
        event_type: 'tab_visible',
        occurred_at: new Date().toISOString(),
        duration_away_seconds: awaySec
      }
    );
    syncProgress();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onHidden();
    else onVisible();
  });
}

function startCountdownTimer() {
  const pill = el('timer-pill');
  pill.classList.remove('hidden');
  const deadlineMs = Date.parse(state.attempt.effective_deadline);

  const tick = () => {
    const approxServerNow = Date.now() + state.serverOffsetMs;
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
  tick();
  state.timerHandle = setInterval(tick, 1000);
}

async function submitExam(isCutoff = false) {
  if (state.submitting) return;
  if (!isCutoff) {
    const check = validateSubmissionReadiness(state.questions, state.answers);
    if (!check.ok) {
      const nums = check.missing
        .map((m) => state.questions.findIndex((q) => q.id === m.questionId) + 1)
        .join('، ');
      el('submit-error').textContent =
        `يرجى استكمال الإجابة والخطوات المصورة المطلوبة في الأسئلة: (${nums}).`;
      return;
    }
  }

  state.submitting = true;
  clearInterval(state.timerHandle);
  clearInterval(state.syncHandle);
  el('submit-error').textContent = '';
  el('btn-submit').disabled = true;
  el('btn-submit').textContent = 'جاري رفع وتصحيح الحل بالذكاء الاصطناعي...';

  try {
    await syncProgress();
    await callEdge('student-submit-grade', {});
  } catch (err) {
    state.submitting = false;
    el('btn-submit').disabled = false;
    el('btn-submit').textContent = 'تسليم الامتحان وإنهاء المحاولة ✓';
    el('submit-error').textContent = err.message || 'حدث خطأ أثناء التسليم — حاول مرة أخرى.';
    if (!isCutoff) startCountdownTimer();
    return;
  }

  el('screen-exam').classList.add('hidden');
  el('timer-pill').classList.add('hidden');
  el('screen-done').classList.remove('hidden');
  el('done-msg').textContent = isCutoff
    ? 'انتهى الوقت المحدد للامتحان وتم تسليم الأسئلة التي قمت بحلها تلقائياً — في انتظار مراجعة وتأكيد المعلم.'
    : 'تم استلام إجاباتك وصور الخطوات بنجاح — ستظهر النتيجة بعد مراجعة وتأكيد المعلم.';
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

const savedPhone = localStorage.getItem('exam_student_phone');
if (savedPhone) {
  el('inp-login-phone').value = savedPhone;
  setAuthMode('login');
}

async function startExamFlow() {
  el('login-error').textContent = '';
  if (!examId) {
    el('login-error').textContent = 'رابط الامتحان غير مكتمل. افتح الرابط المرسل من المعلم.';
    return;
  }

  let payload;
  if (state.authMode === 'register') {
    const fullName = el('inp-name').value.trim();
    const phone = normalizeEgyptPhone(el('inp-phone').value);
    const guardian = normalizeEgyptPhone(el('inp-guardian').value);
    const pinCheck = validateStudentPin(el('inp-reg-pin').value, el('inp-reg-pin2').value);

    if (fullName.length < 3 || !phone || !guardian) {
      el('login-error').textContent = 'اكتب اسمك ثلاثياً ورقم هاتفك ورقم هاتف ولي الأمر بشكل صحيح.';
      return;
    }
    if (!pinCheck.ok) {
      el('login-error').textContent = pinCheck.error;
      return;
    }
    payload = {
      mode: 'register',
      exam_id: examId,
      full_name: fullName,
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
      student_phone: phone,
      pin_code: pinCheck.pin
    };
  }

  try {
    const res = await callEdge('student-auth-start', payload);
    localStorage.setItem('exam_student_phone', res.student.student_phone);

    state.student = res.student;
    state.exam = res.exam;
    state.attempt = res.attempt;
    state.questions = res.questions;
    state.serverOffsetMs = Date.parse(res.server_now) - Date.now();
    state.cheatExitCount = res.attempt.cheat_exit_count || 0;

    el('hdr-title').textContent = res.exam.title;
    el('hdr-student').textContent = `${res.student.full_name} — ${res.student.student_phone}`;

    if (res.attempt.status !== 'in_progress') {
      el('screen-login').classList.add('hidden');
      el('screen-done').classList.remove('hidden');
      el('done-msg').textContent =
        res.attempt.status === 'confirmed'
          ? `درجتك المعتمدة: ${res.attempt.teacher_total_score}`
          : 'تم تسليم هذا الامتحان مسبقاً — في انتظار مراجعة وتأكيد المعلم.';
      return;
    }

    const savedMap = new Map((res.saved_answers || []).map((a) => [a.question_id, a]));
    for (const q of state.questions) {
      const prev = savedMap.get(q.id);
      state.answers[q.id] = {
        selected_choice: prev?.selected_choice ?? null,
        template_values: prev?.template_values ?? {},
        photo_path: prev?.photo_path ?? null,
        first_opened_at: prev?.first_opened_at ?? null,
        last_closed_at: prev?.last_closed_at ?? null,
        total_seconds: prev?.total_seconds ?? 0,
        reopen_count: prev?.reopen_count ?? 0,
        has_local_photo: Boolean(prev?.photo_path)
      };
    }

    el('screen-login').classList.add('hidden');
    el('screen-exam').classList.remove('hidden');

    setupAntiCheatListeners();
    startCountdownTimer();
    openQuestionAt(0);
    state.syncHandle = setInterval(syncProgress, 30_000);
  } catch (err) {
    el('login-error').textContent = err.message;
  }
}

el('btn-start').onclick = startExamFlow;
el('btn-prev').onclick = () => openQuestionAt(state.currentIndex - 1);
el('btn-next').onclick = () => openQuestionAt(state.currentIndex + 1);
el('btn-camera').onclick = handleCameraCapture;
el('btn-submit').onclick = () => submitExam(false);
