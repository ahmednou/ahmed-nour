import { EXAM_CONFIG } from '../core/config.js';
import { renderStudents, wireStudentEvents } from './students.js?v=20261222b';
import { renderExams, wireExamEvents } from './exams.js?v=20261222b';
import { renderReviewWorkspace, stopActiveRecorder, stopLiveAutoRefresh } from './review.js';
import { renderTimingsForAttempt } from './timings.js';
import { loadApiKeysPanel, wireApiKeyEvents } from './keys.js';

let supabase = null;
let authInitialized = false;
let authInFlight = false;
let attemptsLoadSeq = 0;

const state = {
  students: [],
  exams: [],
  attempts: [],
  selectedExamId: null,
  activeAttemptId: null,
  reviewTypeFilter: 'all',
  reviewFilterMode: 'flagged',
  reviewViewMode: 'card',
  reviewExpandedIds: new Set(),
  activeQuestionIndex: 0,
  apiKeysData: null
};

const el = (id) => document.getElementById(id);
const ctx = {
  getSupabase: () => supabase,
  refreshAll,
  refreshAttemptsOnly: () => loadAttemptsForExam(state.selectedExamId, { preserveActive: true })
};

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
  exSel.onchange = () => {
    if (window.location.hash.startsWith('#attempt=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    loadAttemptsForExam(exSel.value);
  };

  const attSel = el('timing-attempt-select');
  attSel.innerHTML = '';
  for (const a of state.attempts) {
    const opt = document.createElement('option');
    opt.value = a.id;
    opt.textContent = `${a.student?.full_name || ''} (نسخة ${a.version_number})`;
    attSel.appendChild(opt);
  }
  attSel.onchange = () => renderTimingsForAttempt(state, attSel.value);
  renderReviewWorkspace(state, ctx);
  renderTimingsForAttempt(state, state.attempts[0]?.id);
}

function showDashError(msg) {
  let banner = el('dash-network-error');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'dash-network-error';
    banner.className = 'live-lock-banner';
    banner.style.cssText = 'background:#fef2f2;border-color:#fca5a5;color:#991b1b;margin-bottom:10px;';
    const main = el('dash-main');
    if (main) main.prepend(banner);
  }
  if (msg) {
    banner.textContent = msg;
    banner.classList.remove('hidden');
  } else {
    banner.textContent = '';
    banner.classList.add('hidden');
  }
}

async function loadAttemptsForExam(examId, { preserveActive = false } = {}) {
  const seq = ++attemptsLoadSeq;
  state.selectedExamId = examId;
  const prevActiveId = preserveActive ? state.activeAttemptId : null;
  if (!preserveActive) {
    state.activeAttemptId = null;
    state.activeQuestionIndex = 0;
  }
  if (!examId) return populateReviewSelectors();

  const { data: attempts, error } = await supabase
    .from('exam_attempts')
    .select(`
      *,
      student:students(full_name, student_phone, guardian_phone),
      version:exam_versions(version_number, questions(id, max_points)),
      answers:attempt_answers(*, question:questions(order_index, question_type, prompt_text, diagram_url, max_points, correct_answer, reference_steps)),
      events:attempt_events(*, question:questions(order_index))
    `)
    .eq('exam_id', examId)
    .order('started_at', { ascending: false });

  if (seq !== attemptsLoadSeq) return;

  if (error) {
    console.error('loadAttemptsForExam error:', error);
    alert(`تعذر تحميل محاولات الامتحان: ${error.message}`);
    return;
  }

  state.attempts = (attempts ?? []).map((a) => {
    const versionQs = a.version?.questions ?? [];
    const answersList = (a.answers ?? [])
      .map((x) => ({
        ...x,
        prompt: x.question?.prompt_text ?? '',
        diagram_url: x.question?.diagram_url ?? '',
        order_index: x.question?.order_index ?? 0,
        question_type: x.question?.question_type ?? 'mcq',
        max_points: Number(x.question?.max_points ?? 1),
        correct_answer: x.question?.correct_answer ?? null,
        reference_steps: x.question?.reference_steps ?? ''
      }))
      .sort((x, y) => x.order_index - y.order_index);
    return {
      ...a,
      version_number: a.version?.version_number ?? '-',
      total_questions: versionQs.length || answersList.length,
      max_total_score:
        versionQs.length > 0
          ? versionQs.reduce((s, q) => s + Number(q.max_points ?? 1), 0)
          : answersList.reduce((s, x) => s + Number(x.max_points ?? 1), 0),
      answers: answersList,
      events: (a.events ?? [])
        .map((ev) => ({ ...ev, question_order: ev.question?.order_index ?? '-' }))
        .sort((x, y) => Date.parse(x.occurred_at) - Date.parse(y.occurred_at))
    };
  });

  const hashMatch = window.location.hash.match(/^#attempt=([0-9a-f-]+)$/i);
  if (hashMatch) {
    const hashId = hashMatch[1];
    if (state.attempts.some((a) => a.id === hashId)) {
      state.activeAttemptId = hashId;
    } else {
      history.replaceState(null, '', window.location.pathname + window.location.search);
      state.activeAttemptId = null;
    }
  } else if (prevActiveId && state.attempts.some((a) => a.id === prevActiveId)) {
    state.activeAttemptId = prevActiveId;
  } else if (preserveActive) {
    state.activeAttemptId = null;
  }
  populateReviewSelectors();
}

async function refreshAll() {
  const [stuRes, exRes] = await Promise.all([
    supabase.from('students').select('*').order('created_at', { ascending: false }),
    supabase.from('exams').select('*').order('created_at', { ascending: false })
  ]);
  const errs = [];
  if (stuRes.error) errs.push(`تعذر تحميل الطلاب: ${stuRes.error.message}`);
  else state.students = stuRes.data ?? [];
  if (exRes.error) errs.push(`تعذر تحميل الامتحانات: ${exRes.error.message}`);
  else state.exams = exRes.data ?? [];
  showDashError(errs.join(' — '));
  if (!state.selectedExamId && state.exams[0]) state.selectedExamId = state.exams[0].id;
  renderStudents(state, ctx);
  renderExams(state, ctx);
  await Promise.all([loadAttemptsForExam(state.selectedExamId), loadApiKeysPanel(state, ctx)]);
}

async function init() {
  wireStudentEvents(state, ctx);
  wireExamEvents(state, ctx);
  wireApiKeyEvents(state, ctx);
  window.addEventListener('hashchange', () => {
    const m = window.location.hash.match(/^#attempt=([0-9a-f-]+)$/i);
    const nextId = m ? m[1] : null;
    if (nextId !== state.activeAttemptId) {
      state.activeAttemptId = nextId && state.attempts.some((a) => a.id === nextId) ? nextId : null;
      state.activeQuestionIndex = 0;
      renderReviewWorkspace(state, ctx);
    }
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => {
      stopActiveRecorder();
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      ['students', 'exams', 'review', 'timings', 'keys'].forEach((name) => {
        el(`tab-${name}`).classList.toggle('hidden', btn.dataset.tab !== name);
      });
      if (btn.dataset.tab === 'keys') loadApiKeysPanel(state, ctx);
    };
  });

  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    supabase = createClient(EXAM_CONFIG.SUPABASE_URL, EXAM_CONFIG.SUPABASE_ANON_KEY);

    supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) handleSignedInUser(session.user);
    });

    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) await handleSignedInUser(session.user);
  } catch (_err) {
    supabase = null;
    el('auth-error').textContent = 'تعذر تحميل مكتبة الاتصال بالخادم — تأكد من الإنترنت وأعد تحميل الصفحة.';
  }
}

el('login-form').onsubmit = async (e) => {
  e.preventDefault();
  if (!supabase) {
    el('auth-error').textContent = 'تعذر الاتصال بالخادم — أعد تحميل الصفحة والمحاولة مرة أخرى.';
    return;
  }
  const btn = el('btn-pass-login');
  if (btn && btn.disabled) return;
  el('auth-error').textContent = '';
  const email = el('inp-teacher-email').value.trim().toLowerCase();
  const password = el('inp-teacher-pass').value;
  if (!email || !password) {
    el('auth-error').textContent = 'اكتب البريد الإلكتروني وكلمة المرور.';
    return;
  }
  const origText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'جاري الدخول...';
  }
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) el('auth-error').textContent = error.message;
    else if (data?.user) await handleSignedInUser(data.user);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
};

el('btn-logout').onclick = async () => {
  stopActiveRecorder();
  stopLiveAutoRefresh();
  if (supabase) await supabase.auth.signOut();
  window.location.href = 'index.html?logout=1';
};

init();
