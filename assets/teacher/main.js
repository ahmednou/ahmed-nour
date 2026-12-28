import { EXAM_CONFIG } from '../core/config.js?v=20261227a';
import {
  escapeHtml,
  classifyAttemptLifecycle,
  classifyExamScheduleStatus,
  selectCommandCenterExams
} from '../core/exam-core.js?v=20261227a';

const MODULE_VER = '20261227a';
let supabase = null;
let supabasePromise = null;
let authInitialized = false;
let authInFlight = false;
let attemptsLoadSeq = 0;
let activeTabName = 'command';

const tabPromises = {
  students: null,
  exams: null,
  review: null,
  timings: null,
  keys: null
};
const loadedMods = {
  students: null,
  exams: null,
  review: null,
  timings: null,
  keys: null
};
const wiredTabs = {
  students: false,
  exams: false,
  keys: false
};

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

function hasStoredSupabaseAuthToken() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && /^sb-.*-auth-token$/i.test(key)) return true;
    }
  } catch {
    // Ignore storage access failures.
  }
  return false;
}

const SUPABASE_IMPORT_TIMEOUT_MS = 15000;

async function ensureSupabase() {
  if (supabase) return supabase;
  if (!supabasePromise) {
    let timerId = null;
    const timeoutPromise = new Promise((_resolve, reject) => {
      timerId = setTimeout(() => {
        reject(new Error('supabase_import_timeout'));
      }, SUPABASE_IMPORT_TIMEOUT_MS);
    });
    const importPromise = import('https://esm.sh/@supabase/supabase-js@2');
    supabasePromise = Promise.race([importPromise, timeoutPromise])
      .then(({ createClient }) => {
        if (timerId !== null) clearTimeout(timerId);
        supabase = createClient(EXAM_CONFIG.SUPABASE_URL, EXAM_CONFIG.SUPABASE_ANON_KEY);
        supabase.auth.onAuthStateChange((_event, session) => {
          if (session?.user) handleSignedInUser(session.user);
        });
        return supabase;
      })
      .catch((err) => {
        if (timerId !== null) clearTimeout(timerId);
        supabasePromise = null;
        throw err;
      });
  }
  return supabasePromise;
}

function loadTabModule(name) {
  if (loadedMods[name]) return Promise.resolve(loadedMods[name]);
  if (tabPromises[name]) return tabPromises[name];

  let p;
  if (name === 'students') {
    p = import(`./students.js?v=${MODULE_VER}`).then((mod) => {
      if (!wiredTabs.students) {
        mod.wireStudentEvents(state, ctx);
        wiredTabs.students = true;
      }
      loadedMods.students = mod;
      return mod;
    });
  } else if (name === 'exams') {
    p = import(`./exams.js?v=${MODULE_VER}`).then((mod) => {
      if (!wiredTabs.exams) {
        mod.wireExamEvents(state, ctx);
        wiredTabs.exams = true;
      }
      loadedMods.exams = mod;
      return mod;
    });
  } else if (name === 'review') {
    p = import(`./review.js?v=${MODULE_VER}`).then((mod) => {
      loadedMods.review = mod;
      return mod;
    });
  } else if (name === 'timings') {
    p = import(`./timings.js?v=${MODULE_VER}`).then((mod) => {
      loadedMods.timings = mod;
      return mod;
    });
  } else if (name === 'keys') {
    p = import(`./keys.js?v=${MODULE_VER}`).then((mod) => {
      if (!wiredTabs.keys) {
        mod.wireApiKeyEvents(state, ctx);
        wiredTabs.keys = true;
      }
      loadedMods.keys = mod;
      return mod;
    });
  } else {
    return Promise.resolve(null);
  }

  tabPromises[name] = p.catch((err) => {
    tabPromises[name] = null;
    showDashError('تعذر تحميل القسم المطلوب — تأكد من الاتصال بالإنترنت وحاول مرة أخرى.');
    throw err;
  });
  return tabPromises[name];
}

function isAttemptHashPresent() {
  return /^#attempt=[0-9a-f-]+$/i.test(window.location.hash || '');
}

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
    if (el('teacher-bottom-nav')) el('teacher-bottom-nav').classList.remove('hidden');
    if (isAttemptHashPresent()) {
      switchTeacherTab('review');
    }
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
  attSel.onchange = () => {
    const val = attSel.value;
    if (loadedMods.timings) {
      loadedMods.timings.renderTimingsForAttempt(state, val);
    } else {
      loadTabModule('timings').then((mod) => mod.renderTimingsForAttempt(state, val)).catch(() => {});
    }
  };
  renderCommandCenter();
  if (loadedMods.review) {
    loadedMods.review.renderReviewWorkspace(state, ctx);
  } else if (activeTabName === 'review' || isAttemptHashPresent()) {
    loadTabModule('review').then((mod) => mod.renderReviewWorkspace(state, ctx)).catch(() => {});
  }
  if (loadedMods.timings) {
    loadedMods.timings.renderTimingsForAttempt(state, state.attempts[0]?.id);
  } else if (activeTabName === 'timings') {
    loadTabModule('timings').then((mod) => mod.renderTimingsForAttempt(state, state.attempts[0]?.id)).catch(() => {});
  }
}

function switchTeacherTab(name) {
  activeTabName = name;
  if (loadedMods.review) loadedMods.review.stopActiveRecorder();
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === name);
  });
  document.querySelectorAll('#teacher-bottom-nav .bnav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tBnav === name);
  });
  ['command', 'students', 'exams', 'review', 'timings', 'keys'].forEach((t) => {
    const pane = el(`tab-${t}`);
    if (pane) pane.classList.toggle('hidden', t !== name);
  });
  if (name === 'command') {
    renderCommandCenter();
    return Promise.resolve();
  }
  return loadTabModule(name)
    .then((mod) => {
      if (!mod) return;
      if (name === 'students') mod.renderStudents(state, ctx);
      else if (name === 'exams') mod.renderExams(state, ctx);
      else if (name === 'review') mod.renderReviewWorkspace(state, ctx);
      else if (name === 'timings') mod.renderTimingsForAttempt(state, el('timing-attempt-select')?.value || state.attempts[0]?.id);
      else if (name === 'keys') return mod.loadApiKeysPanel(state, ctx);
    })
    .catch(() => {});
}

function renderCommandCenter() {
  const host = el('command-workspace');
  if (!host) return;
  const attempts = state.attempts ?? [];
  const liveCount = attempts.filter((a) => classifyAttemptLifecycle(a) === 'live_solving').length;
  const pendingCount = attempts.filter((a) => {
    const lc = classifyAttemptLifecycle(a);
    return lc === 'awaiting_teacher' || lc === 'grading';
  }).length;
  const flaggedCount = attempts.filter((a) => Number(a.cheat_exit_count || 0) > 0 && !a.excused_cheat).length;
  const cleanCount = attempts.filter((a) => (Number(a.cheat_exit_count || 0) === 0 || a.excused_cheat) && !a.honor_revoked).length;
  const cleanPct = attempts.length > 0 ? Math.round((cleanCount / attempts.length) * 100) : 100;

  const badgeEl = el('tbnav-pending-badge');
  if (badgeEl) {
    badgeEl.textContent = String(pendingCount);
    badgeEl.classList.toggle('hidden', pendingCount === 0);
  }

  const latestLive = attempts.find((a) => classifyAttemptLifecycle(a) === 'live_solving');
  const tickerText = latestLive
    ? `${latestLive.student?.full_name || 'طالب'} يحل الآن (خروج: ${latestLive.cheat_exit_count || 0})`
    : pendingCount > 0
      ? `لديك ${pendingCount} محاولة جاهزة للمراجعة والاعتماد`
      : 'لا توجد محاولات مباشرة حالياً — الوضع هادئ ✅';

  const queueRows = attempts.slice(0, 6).map((a) => {
    const lc = classifyAttemptLifecycle(a);
    const exits = Number(a.cheat_exit_count || 0);
    const isClean = (exits === 0 || a.excused_cheat) && !a.honor_revoked;
    const statusChip =
      lc === 'confirmed'
        ? '<span class="badge badge-ok">معتمد ✓</span>'
        : lc === 'live_solving'
          ? '<span class="badge badge-info">🟢 يحل الآن</span>'
          : '<span class="badge badge-warn">⏳ بانتظار المراجعة</span>';
    const honestyChip = a.honor_revoked
      ? '<span class="badge badge-danger">أُلغيت الشرف</span>'
      : a.excused_cheat
        ? '<span class="badge badge-ok">🛡️ تم الإعفاء</span>'
        : exits > 0
          ? `<span class="badge badge-danger">🚨 خروج ×${exits}</span>`
          : '<span class="badge badge-ok">🛡️ 0 خروج</span>';
    return `
      <div class="review-queue-card" style="${isClean ? '' : 'border-color:#fca5a5;background:#fffafa;'}">
        <div>
          <strong style="font-size:0.95rem;">${escapeHtml(a.student?.full_name || 'طالب')}</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
            ${statusChip}
            ${honestyChip}
            ${a.teacher_star ? '<span class="badge badge-warn">🌟 نجمة</span>' : ''}
          </div>
        </div>
        <button type="button" class="btn-primary cmd-open-att-btn" data-att-id="${escapeHtml(a.id)}" style="width:auto;padding:8px 14px;font-size:0.84rem;">فتح المراجعة ←</button>
      </div>
    `;
  }).join('');

  const allExamsList = state.exams ?? [];
  const selectedExamObj = allExamsList.find((ex) => ex.id === state.selectedExamId) || null;
  const cmdExamOptions = allExamsList.map((ex) => {
    const st = classifyExamScheduleStatus(ex);
    const stLabel =
      st === 'live'
        ? 'مفتوح الآن'
        : st === 'scheduled'
          ? 'مجدول'
          : st === 'closed'
            ? 'منتهي'
            : 'مسودة';
    return `<option value="${escapeHtml(ex.id)}" ${ex.id === state.selectedExamId ? 'selected' : ''}>${escapeHtml(ex.title)} (${stLabel})</option>`;
  }).join('');

  const draftExams = allExamsList.filter((ex) => classifyExamScheduleStatus(ex) === 'draft');
  const visibleExams = selectCommandCenterExams(allExamsList);
  const openExamsHtml = visibleExams.map((ex) => {
    const link = ex.short_code
      ? `https://ahmednou.github.io/ahmed-nour/e/?c=${encodeURIComponent(ex.short_code)}`
      : `https://ahmednou.github.io/ahmed-nour/exam.html?exam=${encodeURIComponent(ex.id)}`;
    const st = classifyExamScheduleStatus(ex);
    const stBadge = st === 'scheduled'
      ? '<span class="badge badge-info">📅 مجدول</span>'
      : '<span class="badge badge-ok">🟢 مفتوح الآن</span>';
    const isSel = ex.id === state.selectedExamId;
    return `
      <div class="cmd-exam-card ${st === 'live' ? 'is-live' : 'is-scheduled'}${isSel ? ' is-selected' : ''}">
        <div>
          <strong style="font-size:0.92rem;">${escapeHtml(ex.title)}</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:0.78rem;color:var(--slate-600);margin-top:4px;">
            ${stBadge}
            ${ex.short_code ? `<span>الكود: <span class="math-ltr">${escapeHtml(ex.short_code)}</span></span>` : '<span>رابط مباشر</span>'}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-secondary cmd-copy-exam-btn" data-url="${escapeHtml(link)}" style="padding:6px 10px;font-size:0.8rem;">نسخ الرابط</button>
          <button type="button" class="btn-secondary cmd-pick-exam-btn" data-exam-id="${escapeHtml(ex.id)}" ${isSel ? 'disabled style="padding:6px 10px;font-size:0.8rem;opacity:0.75;cursor:default;"' : 'style="padding:6px 10px;font-size:0.8rem;"'}>${isSel ? '✓ معروض حالياً' : 'عرض المحاولات'}</button>
        </div>
      </div>
    `;
  }).join('');

  const draftsBannerHtml = draftExams.length > 0
    ? `
      <div class="review-queue-card" style="margin-bottom:10px;background:#fffbeb;border-color:#f59e0b;">
        <div>
          <strong style="font-size:0.92rem;color:#92400e;">📝 لديك ${draftExams.length} امتحانات مسودة (معلّقة للجدولة)</strong>
          <div style="font-size:0.78rem;color:#78350f;margin-top:2px;">لا تظهر للطلاب حتى تحدد موعد الفتح وتضغط «حفظ وجدولة».</div>
        </div>
        <button type="button" class="btn-primary" id="btn-cmd-open-drafts" style="width:auto;padding:7px 12px;font-size:0.82rem;background:#b45309;">جدولة الآن ←</button>
      </div>
    `
    : '';

  const keysLeft = state.apiKeysData?.summary?.remaining ?? null;
  host.innerHTML = `
    <div class="cmd-context-bar">
      <label for="cmd-exam-select" class="cmd-context-label">الامتحان المعروض في الإحصائيات:</label>
      <select id="cmd-exam-select" class="exam-input">${cmdExamOptions || '<option value="">لا توجد امتحانات</option>'}</select>
    </div>

    <div class="radar-strip">
      <div class="radar-dot-wrap"><span class="radar-ring"></span><span class="radar-dot"></span></div>
      <div style="min-width:0;flex:1;">
        <div style="font-size:0.82rem;font-weight:900;color:#a7f3d0;">بث مباشر — ${liveCount} يحلّون الآن</div>
        <div style="font-size:0.8rem;color:#fff;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(tickerText)}</div>
      </div>
      <button type="button" id="btn-cmd-refresh" class="btn-secondary" style="padding:5px 10px;font-size:0.78rem;">تحديث</button>
    </div>

    <div class="kpi-grid">
      <button type="button" class="kpi-tile k-live" id="kpi-live"><div class="kpi-k">🟢 يحلّون الآن</div><div class="kpi-v">${liveCount}</div></button>
      <button type="button" class="kpi-tile k-pend" id="kpi-pend"><div class="kpi-k">⏳ بانتظار التصحيح</div><div class="kpi-v">${pendingCount}</div></button>
      <button type="button" class="kpi-tile k-flag" id="kpi-flag"><div class="kpi-k">🚨 مخالفات خروج</div><div class="kpi-v">${flaggedCount}</div></button>
      <button type="button" class="kpi-tile k-clean" id="kpi-clean"><div class="kpi-k">🛡️ الحل النظيف</div><div class="kpi-v math-ltr">${cleanPct}%</div></button>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
      <h2 style="font-size:1rem;font-weight:900;">آخر المحاولات${selectedExamObj ? `: ${escapeHtml(selectedExamObj.title)}` : ' للامتحان المختار'}</h2>
      <button type="button" class="btn-secondary" id="btn-cmd-go-review" style="padding:6px 10px;font-size:0.8rem;">فتح شاشة التصحيح الكاملة</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
      ${queueRows || '<div class="empty-state-box">لا توجد محاولات مسجّلة لهذا الامتحان حتى الآن.</div>'}
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
      <h2 style="font-size:1rem;font-weight:900;">الامتحانات المفتوحة الآن والمجدولة</h2>
      ${keysLeft !== null ? `<span class="badge badge-info">رصيد AI المتبقي: ${escapeHtml(keysLeft)}</span>` : ''}
    </div>
    ${draftsBannerHtml}
    ${openExamsHtml ? `<div class="cmd-exams-grid">${openExamsHtml}</div>` : '<div class="empty-state-box">لا توجد امتحانات مفتوحة أو مجدولة حالياً.</div>'}
  `;

  el('cmd-exam-select')?.addEventListener('change', (e) => {
    const nextExamId = e.target.value;
    if (window.location.hash.startsWith('#attempt=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    loadAttemptsForExam(nextExamId);
  });

  el('btn-cmd-open-drafts')?.addEventListener('click', () => {
    switchTeacherTab('exams').then(() => {
      const sel = el('exam-status-filter');
      if (sel) sel.value = 'draft';
      if (loadedMods.exams) loadedMods.exams.renderExams(state, ctx);
    });
  });

  el('btn-cmd-refresh')?.addEventListener('click', () => loadAttemptsForExam(state.selectedExamId, { preserveActive: true }));
  el('btn-cmd-go-review')?.addEventListener('click', () => switchTeacherTab('review'));
  ['kpi-live', 'kpi-pend', 'kpi-flag', 'kpi-clean'].forEach((id) => {
    el(id)?.addEventListener('click', () => switchTeacherTab('review'));
  });
  host.querySelectorAll('.cmd-open-att-btn').forEach((btn) => {
    btn.onclick = () => {
      state.activeAttemptId = btn.dataset.attId;
      state.activeQuestionIndex = 0;
      window.location.hash = `#attempt=${btn.dataset.attId}`;
      switchTeacherTab('review');
    };
  });
  host.querySelectorAll('.cmd-copy-exam-btn').forEach((btn) => {
    btn.onclick = () => {
      const url = btn.dataset.url;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).catch(() => {});
      btn.textContent = 'تم النسخ ✓';
      setTimeout(() => { btn.textContent = 'نسخ الرابط'; }, 1400);
    };
  });
  host.querySelectorAll('.cmd-pick-exam-btn').forEach((btn) => {
    btn.onclick = () => loadAttemptsForExam(btn.dataset.examId);
  });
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
    supabase
      .from('students')
      .select('id, full_name, grade_level, student_phone, guardian_phone, pin_code, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('exams')
      .select('id, short_code, title, grade_level, duration_minutes, max_cheat_exits, allow_calculator, open_at, close_at, is_published, created_at')
      .order('created_at', { ascending: false })
  ]);
  const errs = [];
  if (stuRes.error) errs.push(`تعذر تحميل الطلاب: ${stuRes.error.message}`);
  else state.students = stuRes.data ?? [];
  if (exRes.error) errs.push(`تعذر تحميل الامتحانات: ${exRes.error.message}`);
  else state.exams = exRes.data ?? [];
  showDashError(errs.join(' — '));
  const selectedStillExists = state.selectedExamId && state.exams.some((ex) => ex.id === state.selectedExamId);
  if (!selectedStillExists && state.exams.length > 0) {
    const firstLive = state.exams.find((ex) => classifyExamScheduleStatus(ex) === 'live');
    state.selectedExamId = (firstLive || state.exams[0]).id;
  }
  if (loadedMods.students) loadedMods.students.renderStudents(state, ctx);
  if (loadedMods.exams) loadedMods.exams.renderExams(state, ctx);
  const followups = [loadAttemptsForExam(state.selectedExamId)];
  if (activeTabName === 'keys') {
    followups.push(loadTabModule('keys').then((mod) => mod.loadApiKeysPanel(state, ctx)).catch(() => {}));
  }
  await Promise.all(followups);
}

async function init() {
  window.addEventListener('hashchange', () => {
    const m = window.location.hash.match(/^#attempt=([0-9a-f-]+)$/i);
    const nextId = m ? m[1] : null;
    if (nextId !== state.activeAttemptId) {
      state.activeAttemptId = nextId && state.attempts.some((a) => a.id === nextId) ? nextId : null;
      state.activeQuestionIndex = 0;
      if (loadedMods.review) {
        loadedMods.review.renderReviewWorkspace(state, ctx);
      } else if (nextId && authInitialized) {
        switchTeacherTab('review');
      }
    }
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => switchTeacherTab(btn.dataset.tab);
  });
  document.querySelectorAll('#teacher-bottom-nav .bnav-btn').forEach((btn) => {
    btn.onclick = () => switchTeacherTab(btn.dataset.tBnav);
  });

  // Defer external Supabase SDK hop until a stored session exists or login is submitted.
  if (!hasStoredSupabaseAuthToken()) return;

  try {
    const sb = await ensureSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) await handleSignedInUser(session.user);
  } catch (_err) {
    supabase = null;
    el('auth-error').textContent = 'تعذر تحميل مكتبة الاتصال بالخادم — تأكد من الإنترنت وأعد تحميل الصفحة.';
  }
}

el('login-form').onsubmit = async (e) => {
  e.preventDefault();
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
    const sb = await ensureSupabase();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) el('auth-error').textContent = error.message;
    else if (data?.user) await handleSignedInUser(data.user);
  } catch (_err) {
    el('auth-error').textContent = 'تعذر الاتصال بالخادم — تأكد من الإنترنت وأعد المحاولة.';
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
};

el('btn-logout').onclick = async () => {
  if (loadedMods.review) {
    loadedMods.review.stopActiveRecorder();
    loadedMods.review.stopLiveAutoRefresh();
  }
  if (supabase) await supabase.auth.signOut();
  window.location.href = 'index.html?logout=1';
};

init();
