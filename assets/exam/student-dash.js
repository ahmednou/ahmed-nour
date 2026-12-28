import { EXAM_CONFIG } from '../core/config.js?v=20261227a';
import {
  escapeHtml,
  normalizeEgyptPhone,
  validateStudentPin,
  filterQuestionsUnified,
  classifyAttemptLifecycle,
  fetchWithRetry,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove,
  RANKS,
  DREAMS,
  AVATAR_ICONS,
  AVATAR_BGS,
  getGenderedLabel,
  getRankInfo,
  getStudentInitials,
  formatHonorDisplayName,
  computeStudentGamification,
  isSeniorGrade,
  shouldShowStudentOnboarding,
  getOnboardingTourSteps,
  formatCountdownAr
} from '../core/exam-core.js?v=20261227a';
import { renderMathInlineHtml, renderModelAnswerBlocksHtml } from '../core/math-html.js?v=20261227a';
import { EGYPT_GRADES, getGradeLabel } from '../core/grades.js?v=20261227a';

const STUDENT_SESSION_KEY = 'exam_portal_student_session';
const DASH_SWR_PREFIX = 'bunyan_dash_swr_v1:';
const ONBOARDING_LOCAL_PREFIX = 'bunyan_ob_done_v1:';
const ONBOARDING_PENDING_PREFIX = 'bunyan_ob_pending_v1:';
const VOICE_CACHE_NAME = 'bunyan-voice-notes-v1';
const VOICE_CACHE_MAX_ENTRIES = 30;
const activeAudioObjectUrls = [];
let toastTimer = null;
const el = (id) => document.getElementById(id);

function showStuToast(msg) {
  const t = el('stu-toast');
  if (!t) return;
  t.textContent = String(msg || '');
  t.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.add('hidden');
  }, 2600);
}

function getOnboardingLocalKey(phone) {
  const norm = normalizeEgyptPhone(phone);
  return norm ? ONBOARDING_LOCAL_PREFIX + norm : '';
}

function getLocalOnboardingDone(phone) {
  const key = getOnboardingLocalKey(phone);
  return key ? safeStorageGet(localStorage, key) : '';
}

function setLocalOnboardingDone(phone, iso) {
  const key = getOnboardingLocalKey(phone);
  if (key) safeStorageSet(localStorage, key, String(iso || new Date().toISOString()));
}

function getPendingOnboardingKey(phone) {
  const norm = normalizeEgyptPhone(phone);
  return norm ? ONBOARDING_PENDING_PREFIX + norm : '';
}

function savePendingOnboardingProfile(phone, profile) {
  const key = getPendingOnboardingKey(phone);
  if (key && profile && typeof profile === 'object') {
    safeStorageSet(localStorage, key, JSON.stringify(profile));
  }
}

function clearPendingOnboardingProfile(phone) {
  const key = getPendingOnboardingKey(phone);
  if (key) safeStorageRemove(localStorage, key);
}

async function flushPendingOnboardingProfile(phone, pin) {
  const key = getPendingOnboardingKey(phone);
  if (!key || !phone || !pin) return null;
  const raw = safeStorageGet(localStorage, key);
  if (!raw) return null;
  let profile = null;
  try {
    profile = JSON.parse(raw);
  } catch (_e) {
    safeStorageRemove(localStorage, key);
    return null;
  }
  if (!profile || typeof profile !== 'object') {
    safeStorageRemove(localStorage, key);
    return null;
  }
  const fresh = await callDashboard({
    student_phone: phone,
    pin_code: pin,
    action: 'update_profile',
    profile: profile,
    complete_onboarding: true
  }, { retries: 1, timeoutMs: 12000 });
  safeStorageRemove(localStorage, key);
  return fresh;
}

function revokeActiveAudioUrls() {
  while (activeAudioObjectUrls.length > 0) {
    const u = activeAudioObjectUrls.pop();
    try {
      URL.revokeObjectURL(u);
    } catch (_e) {
      // ignore
    }
  }
}

function getVoiceCacheKey(signedUrl) {
  try {
    const parsed = new URL(String(signedUrl || ''), window.location.href);
    return parsed.origin + parsed.pathname;
  } catch (_e) {
    return String(signedUrl || '').split('?')[0];
  }
}

function pruneVoiceCache(cache) {
  if (!cache || typeof cache.keys !== 'function') return Promise.resolve();
  return cache.keys().then((keys) => {
    const extra = keys.length - VOICE_CACHE_MAX_ENTRIES;
    if (extra <= 0) return;
    const dels = [];
    for (let i = 0; i < extra; i++) {
      dels.push(cache.delete(keys[i]));
    }
    return Promise.all(dels);
  }).catch(() => {});
}

function getCachedVoiceBlobUrl(signedUrl) {
  if (typeof caches === 'undefined' || !signedUrl) return Promise.resolve('');
  const key = getVoiceCacheKey(signedUrl);
  return caches.open(VOICE_CACHE_NAME)
    .then((cache) => cache.match(key))
    .then((match) => (match ? match.blob() : null))
    .then((blob) => {
      if (!blob || blob.size < 200) return '';
      const objUrl = URL.createObjectURL(blob);
      activeAudioObjectUrls.push(objUrl);
      return objUrl;
    })
    .catch(() => '');
}

function fetchAndCacheVoiceBlobUrl(signedUrl) {
  return fetchWithRetry(
    signedUrl,
    { method: 'GET' },
    { retries: 2, timeoutMs: 45000, baseDelayMs: 400, maxDelayMs: 3000, jitter: true }
  ).then((res) => {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const contentType = (res.headers && res.headers.get && res.headers.get('content-type')) || 'audio/webm';
    return res.blob().then((blob) => {
      if (!blob || blob.size < 200) throw new Error('EMPTY_AUDIO');
      if (typeof caches !== 'undefined') {
        const key = getVoiceCacheKey(signedUrl);
        caches.open(VOICE_CACHE_NAME).then((cache) => {
          return cache.put(key, new Response(blob, { headers: { 'Content-Type': contentType } }))
            .then(() => pruneVoiceCache(cache));
        }).catch(() => {});
      }
      const objUrl = URL.createObjectURL(blob);
      activeAudioObjectUrls.push(objUrl);
      return objUrl;
    });
  });
}

function wireAudioStatusEvents(audioEl, statusEl) {
  if (!audioEl || !statusEl) return;
  audioEl.addEventListener('loadstart', () => {
    statusEl.style.color = '#3730a3';
    statusEl.textContent = '⏳ جاري تحميل الملاحظة الصوتية...';
  });
  audioEl.addEventListener('waiting', () => {
    statusEl.style.color = '#3730a3';
    statusEl.textContent = '⏳ جاري التحميل المؤقت للصوت...';
  });
  audioEl.addEventListener('canplay', () => {
    statusEl.textContent = '';
  });
  audioEl.addEventListener('playing', () => {
    statusEl.textContent = '';
  });
  audioEl.addEventListener('error', () => {
    statusEl.style.color = '#991b1b';
    statusEl.textContent = 'تعذر تحميل الصوت — تأكد من الإنترنت وحاول مجدداً.';
  });
}

function initVoicePlayerSlot(wrapEl, signedUrl) {
  if (!wrapEl || !signedUrl) return;
  const playBtn = wrapEl.querySelector('.voice-play-btn');
  const audioEl = wrapEl.querySelector('.teacher-audio-player');
  const statusEl = wrapEl.querySelector('.voice-status-line');
  if (!audioEl || !statusEl) return;
  wireAudioStatusEvents(audioEl, statusEl);

  getCachedVoiceBlobUrl(signedUrl).then((cachedUrl) => {
    if (!cachedUrl || !wrapEl.isConnected) return;
    audioEl.src = cachedUrl;
    audioEl.preload = 'metadata';
    audioEl.classList.remove('hidden');
    if (playBtn) playBtn.classList.add('hidden');
    statusEl.style.color = '#065f46';
    statusEl.textContent = '⚡ محفوظة على جهازك (تشغيل فوري)';
  });

  if (!playBtn) return;
  playBtn.onclick = () => {
    if (playBtn.disabled) return;
    playBtn.disabled = true;
    playBtn.textContent = '⏳ جاري التحميل...';
    statusEl.style.color = '#3730a3';
    statusEl.textContent = '⏳ جاري تحميل الملاحظة الصوتية...';
    fetchAndCacheVoiceBlobUrl(signedUrl)
      .then((objUrl) => {
        if (!wrapEl.isConnected) return;
        audioEl.src = objUrl;
        audioEl.classList.remove('hidden');
        playBtn.classList.add('hidden');
        statusEl.textContent = '';
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      })
      .catch(() => {
        if (!wrapEl.isConnected) return;
        // Graceful fallback to direct signed URL (e.g. if CORS blocks fetch)
        audioEl.src = signedUrl;
        audioEl.classList.remove('hidden');
        playBtn.classList.add('hidden');
        statusEl.textContent = '';
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      });
  };
}

const state = {
  phone: '',
  pin: '',
  data: null,
  selectedAttemptId: null,
  activeStuTab: 'home',
  selectedBadgeId: null,
  countdownTimer: null,
  showingOfflineCache: false,
  detailTypeFilter: 'all',
  detailStatusFilter: 'all',
  detailExpandedIds: new Set(),
  onboardingOpen: false,
  onboardingChecked: false,
  onboardingStep: 0,
  onboardingDraft: null,
  onboardingIsReplay: false,
  onboardingSaving: false
};

function getDashSwrKey(phone) {
  const norm = normalizeEgyptPhone(phone);
  return norm ? DASH_SWR_PREFIX + norm : '';
}

function loadDashCache(phone) {
  const key = getDashSwrKey(phone);
  if (!key) return null;
  const raw = safeStorageGet(localStorage, key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.student) return null;
    return parsed;
  } catch (_e) {
    safeStorageRemove(localStorage, key);
    return null;
  }
}

function saveDashCache(phone, data) {
  const key = getDashSwrKey(phone);
  if (!key || !data || typeof data !== 'object' || !data.student) return;
  const safeStudent = Object.assign({}, data.student);
  delete safeStudent.pin;
  delete safeStudent.pin_code;
  delete safeStudent.pin_hash;
  delete safeStudent.password;
  const snapshot = {
    student: safeStudent,
    available_exams: Array.isArray(data.available_exams) ? data.available_exams : [],
    attempts: Array.isArray(data.attempts) ? data.attempts : [],
    retake_grants: Array.isArray(data.retake_grants) ? data.retake_grants : [],
    gamification: data.gamification || null,
    honor_board: Array.isArray(data.honor_board) ? data.honor_board : [],
    server_now: data.server_now || null,
    cached_at: Date.now()
  };
  safeStorageSet(localStorage, key, JSON.stringify(snapshot));
}

function clearDashCache(phone) {
  const key = getDashSwrKey(phone);
  if (key) safeStorageRemove(localStorage, key);
}

function setSwrBanner(mode, cachedAtMs) {
  let banner = el('dash-swr-banner');
  if (!mode) {
    if (banner) banner.classList.add('hidden');
    return;
  }
  if (!banner) {
    const header = document.querySelector('.exam-shell > .exam-topbar');
    if (!header || !header.parentNode) return;
    banner = document.createElement('div');
    banner.id = 'dash-swr-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    header.parentNode.insertBefore(banner, header.nextSibling);
  }
  if (mode === 'offline') {
    let timePart = '';
    if (cachedAtMs && Number.isFinite(Number(cachedAtMs))) {
      try {
        timePart = ' (' + new Date(Number(cachedAtMs)).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + ')';
      } catch (_e) {
        timePart = '';
      }
    }
    banner.style.cssText = 'background:#fffbeb;border-bottom:1.5px solid #fcd34d;color:#92400e;font-size:0.8rem;font-weight:800;padding:6px 12px;text-align:center;';
    banner.textContent = '⚠️ أنت غير متصل — يتم عرض آخر بيانات محفوظة' + timePart;
  } else {
    banner.style.cssText = 'background:#eff6ff;border-bottom:1px solid #bfdbfe;color:#1e40af;font-size:0.78rem;font-weight:800;padding:5px 12px;text-align:center;';
    banner.textContent = '🔄 جاري تحديث البيانات...';
  }
  banner.classList.remove('hidden');
}

const BADGE_DEFS = [
  { id: 'clean', icon: '🛡️', title: 'حل نظيف', desc: 'أنهيت امتحاناً معتمداً بالكامل بدون أي خروج من الشاشة.' },
  { id: 'steps', icon: '✍️', title: 'خطوات نموذجية', desc: 'حصلت على نجمة من المعلم لوضوح وترتيب خطوات الحل.' },
  { id: 'streak', icon: '🔥', title: 'سلسلة ٣ امتحانات', desc: 'حافظت على ٣ امتحانات متتالية بدون أي مخالفة خروج.' },
  { id: 'jump', icon: '📈', title: 'قفزة مستوى', desc: 'رفعت نتيجتك ١٥٪ أو أكثر مقارنة بامتحانك السابق.' }
];

function getBgCss(id) {
  for (let i = 0; i < AVATAR_BGS.length; i++) {
    if (AVATAR_BGS[i].id === id) return AVATAR_BGS[i].css;
  }
  return '#133152';
}

function getDreamObj(id) {
  for (let i = 0; i < DREAMS.length; i++) {
    if (DREAMS[i].id === id) return DREAMS[i];
  }
  return DREAMS[0];
}

function getProfileFromStudent(stu) {
  const s = stu || {};
  return {
    gender: s.gender === 'female' ? 'female' : 'male',
    dream_id: s.dream_id || 'doctor',
    avatar_mode: s.avatar_mode === 'icon' ? 'icon' : 'initials',
    avatar_icon: s.avatar_icon || '🩺',
    avatar_bg_id: s.avatar_bg_id || 'navy',
    hide_from_honor_board: Boolean(s.hide_from_honor_board)
  };
}

function getStudentStats() {
  if (state.data && state.data.gamification && state.data.gamification.rank) {
    return state.data.gamification;
  }
  const attempts = state.data && state.data.attempts != null ? state.data.attempts : [];
  return computeStudentGamification(attempts);
}

function renderAvatarInnerHtml(mode, icon, fullName) {
  if (mode === 'icon') {
    return '<span>' + escapeHtml(icon || '🩺') + '</span>';
  }
  return '<span class="avatar-initials">' + escapeHtml(getStudentInitials(fullName)) + '</span>';
}

function openStuSheet(title, html) {
  const backdrop = el('stu-sheet-backdrop');
  if (!backdrop) return;
  el('stu-sheet-title').textContent = title;
  el('stu-sheet-body').innerHTML = html;
  backdrop.classList.remove('hidden');
}

function closeStuSheet() {
  const backdrop = el('stu-sheet-backdrop');
  if (backdrop) backdrop.classList.add('hidden');
}

function switchStuTab(tab) {
  state.activeStuTab = tab || 'home';
  const tabs = ['home', 'history', 'honor', 'badges'];
  for (let i = 0; i < tabs.length; i++) {
    const pane = el('stu-pane-' + tabs[i]);
    if (pane) pane.classList.toggle('hidden', tabs[i] !== state.activeStuTab);
  }
  const btns = document.querySelectorAll('#stu-bottom-nav .bnav-btn');
  for (let j = 0; j < btns.length; j++) {
    btns[j].classList.toggle('active', btns[j].getAttribute('data-stu-tab') === state.activeStuTab);
  }
  window.scrollTo(0, 0);
}

const NETWORK_ERR_AR =
  'تعذر الاتصال بالخادم — تأكد من الإنترنت أو بدّل بين الواي فاي وباقة الموبايل، وافتح الرابط في Google Chrome.';

async function callDashboard(payload, { retries = 2, timeoutMs = 25000 } = {}) {
  const url = `${EXAM_CONFIG.SUPABASE_URL}/functions/v1/student-dashboard`;
  const headers = {
    'Content-Type': 'application/json',
    apikey: EXAM_CONFIG.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${EXAM_CONFIG.SUPABASE_ANON_KEY}`
  };
  const body = JSON.stringify(payload);

  let res;
  try {
    res = await fetchWithRetry(
      url,
      { method: 'POST', headers, body },
      { retries, timeoutMs, baseDelayMs: 350, maxDelayMs: 3000, jitter: true }
    );
  } catch (_e) {
    throw new Error(NETWORK_ERR_AR);
  }

  if (res.status === 401 || res.status === 403) {
    clearDashCache((payload && payload.student_phone) || state.phone);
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
    throw new Error(NETWORK_ERR_AR);
  }
  if (!res.ok) {
    const err = new Error(data.error || 'تعذر تحميل بيانات الطالب.');
    err.status = res.status;
    throw err;
  }
  return data;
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
  const student = state.data.student;
  const profile = getProfileFromStudent(student);
  const isF = profile.gender === 'female';
  const stats = getStudentStats();
  const rankInfo = stats.rank || getRankInfo(stats.lifetimeXp || 0);
  const curRank = rankInfo.cur;
  const clean = stats.cleanShieldActive !== false;
  const dream = getDreamObj(profile.dream_id);
  const bgCss = getBgCss(profile.avatar_bg_id);
  const frameClass = clean ? curRank.cls : 'rank-broken';

  const hdrXp = el('hdr-stu-xp');
  if (hdrXp) {
    hdrXp.textContent = String(stats.lifetimeXp || 0) + ' XP';
    hdrXp.classList.remove('hidden');
  }

  const gradeOptions = EGYPT_GRADES.map(
    (g) => `<option value="${g.id}" ${student.grade_level === g.id ? 'selected' : ''}>${escapeHtml(g.label)} (${escapeHtml(g.short)})</option>`
  ).join('');

  const card = el('dash-profile-card');
  card.innerHTML = `
    <div class="stu-hero">
      <div class="stu-hero-top">
        <div style="display:flex;align-items:center;gap:11px;min-width:0;">
          <button type="button" class="avatar-btn" id="btn-stu-avatar" aria-label="تخصيص هويتي الشخصية">
            <span class="avatar-frame ${escapeHtml(frameClass)}" style="background:${clean ? escapeHtml(bgCss) : '#3d181e'};">
              ${clean && curRank.crown ? '<span class="avatar-crown">👑</span>' : ''}
              ${renderAvatarInnerHtml(profile.avatar_mode, profile.avatar_icon, student.full_name)}
              <span class="avatar-status-dot">${clean ? '🎨' : '💔'}</span>
            </span>
          </button>
          <div style="min-width:0;">
            <div class="stu-hero-name">${escapeHtml(student.full_name)}</div>
            <div class="stu-hero-rank">${clean ? 'الرتبة: ' + escapeHtml(getGenderedLabel(curRank, profile.gender)) + ' • برواز ' + escapeHtml(curRank.frameLabel) : 'الرتبة: مُعلّقة (برواز مكسور)'}</div>
            <div class="dream-pill">🎯 حلمي: ${escapeHtml(getGenderedLabel(dream, profile.gender))}</div>
          </div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button type="button" class="rank-ladder-btn" id="btn-open-avatar">🎨 هويتي</button>
          <button type="button" class="rank-ladder-btn" id="btn-open-ranks">🎖️ الرتب</button>
          <button type="button" class="rank-ladder-btn tour-btn" id="btn-open-tour">🧭 جولة بالموقع</button>
        </div>
      </div>

      <div class="xp-box">
        <div class="xp-top">
          <span class="math-expr">${rankInfo.next ? escapeHtml(stats.lifetimeXp || 0) + ' / ' + escapeHtml(rankInfo.next.min) + ' XP' : escapeHtml(stats.lifetimeXp || 0) + ' XP (أعلى رتبة)'}</span>
          <span style="color:#fde68a;">${!clean ? (isF ? 'خسرتِ نقاط الشرف' : 'خسرت نقاط الشرف') : rankInfo.next ? 'باقي <span class="math-expr">' + escapeHtml(rankInfo.remaining) + ' XP</span> لـ «' + escapeHtml(getGenderedLabel(rankInfo.next, profile.gender)) + '»' : (isF ? '👑 وصلتِ للقمة' : '👑 وصلت للقمة')}</span>
        </div>
        <div class="xp-track"><div class="xp-fill" style="width:${clean ? escapeHtml(rankInfo.pct) : 25}%;"></div></div>
      </div>

      <div class="hero-pills">
        <div class="hero-pill streak">
          <div class="hp-k">سلسلة الحل النظيف</div>
          <div class="hp-v">🔥 ${escapeHtml(stats.streak || 0)} متتالية</div>
        </div>
        <div class="hero-pill ${clean ? 'shield-ok' : 'shield-broken'}">
          <div class="hp-k">درع التركيز</div>
          <div class="hp-v">${clean ? '🛡️ <span class="math-ltr">100%</span>' : '💔 مكسور'}</div>
        </div>
      </div>

      <div style="display:flex;gap:6px;align-items:center;margin-top:10px;flex-wrap:wrap;">
        <select id="dash-grade-sel" class="exam-input" style="max-width:210px;padding:6px 8px;font-size:0.9rem;">
          <option value="">اختر الصف الدراسي...</option>
          ${gradeOptions}
        </select>
        <button id="btn-save-grade" type="button" class="btn-secondary" style="padding:7px 12px;font-size:0.82rem;">حفظ الصف</button>
      </div>
    </div>
  `;

  el('btn-stu-avatar').onclick = () => openAvatarStudioSheet('avatar');
  el('btn-open-avatar').onclick = () => openAvatarStudioSheet('avatar');
  el('btn-open-ranks').onclick = () => openAvatarStudioSheet('ranks');
  if (el('btn-open-tour')) el('btn-open-tour').onclick = () => openOnboardingWizard(true);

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
      saveDashCache(state.phone, state.data);
      state.showingOfflineCache = false;
      setSwrBanner('');
      renderDashboard();
    } catch (err) {
      alert(err.message);
      btn.disabled = false;
    }
  };
}

function openAvatarStudioSheet(section) {
  const student = state.data.student;
  const profile = getProfileFromStudent(student);
  const stats = getStudentStats();
  const curRank = stats.cleanShieldActive !== false ? (stats.rank ? stats.rank.cur : RANKS[0]) : { id: 'broken', m: 'مُعلّقة', f: 'مُعلّقة', frameLabel: 'مكسور', cls: 'rank-broken', crown: false };
  const isF = profile.gender === 'female';
  const bgCss = getBgCss(profile.avatar_bg_id);
  const initials = getStudentInitials(student.full_name);

  if (section === 'ranks') {
    const rowsHtml = RANKS.map((rk) => {
      const rangeTxt = rk.max === null ? rk.min + '+ XP' : rk.min + '–' + rk.max + ' XP';
      const isCur = rk.id === curRank.id;
      return `
        <div class="honor-row ${isCur ? 'me' : ''}">
          <div style="display:flex;align-items:center;gap:9px;">
            <span class="avatar-frame sm ${escapeHtml(rk.cls)}" style="background:${escapeHtml(bgCss)};">
              ${rk.crown ? '<span class="avatar-crown">👑</span>' : ''}
              ${renderAvatarInnerHtml(profile.avatar_mode, profile.avatar_icon, student.full_name)}
            </span>
            <div>
              <strong style="font-size:0.86rem;display:block;">${escapeHtml(getGenderedLabel(rk, profile.gender))}${isCur ? (isF ? ' (الحالية)' : ' (الحالي)') : ''}</strong>
              <span style="font-size:0.74rem;color:var(--slate-600);">برواز ${escapeHtml(rk.frameLabel)} • <span class="math-expr">${escapeHtml(rangeTxt)}</span></span>
            </div>
          </div>
        </div>
      `;
    }).join('');
    openStuSheet(
      'سلّم الرتب وبراويز الأفاتار',
      `${rowsHtml}<div class="whisper-box" style="margin-top:8px;"><strong>كيف تُحسب النقاط؟</strong><br>• خروج من الامتحان = <span class="math-expr">0 XP</span>.<br>• حل نظيف (<span class="math-expr">0 خروج</span>) = <span class="math-expr">النسبة% + 30 درع + (10 × السلسلة، حد 50) + 25 نجمة</span>.</div>`
    );
    return;
  }

  const draft = Object.assign({}, profile);
  const drawStudio = () => {
    const sheetBox = document.querySelector('#stu-sheet-backdrop .sheet-box');
    const prevScrollTop = sheetBox ? sheetBox.scrollTop : 0;
    const f = draft.gender === 'female';
    const dObj = getDreamObj(draft.dream_id);
    const dBg = getBgCss(draft.avatar_bg_id);
    const dreamsHtml = DREAMS.map(
      (dr) => `<button type="button" class="dream-chip-btn ${dr.id === draft.dream_id ? 'selected' : ''}" data-dr="${escapeHtml(dr.id)}">${escapeHtml(dr.icon)} ${escapeHtml(getGenderedLabel(dr, draft.gender))}</button>`
    ).join('');
    const iconsHtml =
      `<button type="button" class="avatar-pick-tile ${draft.avatar_mode === 'initials' ? 'selected' : ''}" data-mode="initials"><span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:${escapeHtml(dBg)};color:#fff;font-size:0.68rem;font-weight:900;">${escapeHtml(initials)}</span><span>حروفي</span></button>` +
      AVATAR_ICONS.map(
        (ic) => `<button type="button" class="avatar-pick-tile ${draft.avatar_mode === 'icon' && draft.avatar_icon === ic.emoji ? 'selected' : ''}" data-mode="icon" data-ic="${escapeHtml(ic.emoji)}"><span style="font-size:1.25rem;line-height:1;">${escapeHtml(ic.emoji)}</span><span>${escapeHtml(ic.label)}</span></button>`
      ).join('');
    const swatchesHtml = AVATAR_BGS.map(
      (sw) => `<button type="button" class="swatch-btn ${sw.id === draft.avatar_bg_id ? 'selected' : ''}" data-bg="${escapeHtml(sw.id)}" title="${escapeHtml(sw.label)}" aria-label="${escapeHtml(sw.label)}" style="background:${escapeHtml(sw.css)};"></button>`
    ).join('');

    openStuSheet(
      'تخصيص هويتي الشخصية',
      `
        <div class="stu-hero" style="margin-bottom:10px;padding:11px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="avatar-frame ${escapeHtml(curRank.cls)}" style="background:${escapeHtml(dBg)};">
              ${curRank.crown ? '<span class="avatar-crown">👑</span>' : ''}
              ${renderAvatarInnerHtml(draft.avatar_mode, draft.avatar_icon, student.full_name)}
            </span>
            <div>
              <div style="font-weight:900;font-size:0.95rem;">${escapeHtml(student.full_name)}</div>
              <div class="dream-pill">🎯 حلمي: ${escapeHtml(getGenderedLabel(dObj, draft.gender))}</div>
            </div>
          </div>
        </div>
        <div style="font-size:0.8rem;font-weight:900;margin-top:8px;">النوع (يضبط الصيغة تلقائياً):</div>
        <div class="dream-grid">
          <button type="button" class="dream-chip-btn ${!f ? 'selected' : ''}" data-gender="male">👦 طالب (مذكر)</button>
          <button type="button" class="dream-chip-btn ${f ? 'selected' : ''}" data-gender="female">👧 طالبة (مؤنث)</button>
        </div>
        <div style="font-size:0.8rem;font-weight:900;margin-top:10px;">١) ${f ? 'اختاري حلمكِ المستقبلي' : 'اختر حلمك المستقبلي'}:</div>
        <div class="dream-grid">${dreamsHtml}</div>
        <div style="font-size:0.8rem;font-weight:900;margin-top:10px;">٢) الشكل داخل البرواز:</div>
        <div class="avatar-picker-grid">${iconsHtml}</div>
        <div style="font-size:0.8rem;font-weight:900;margin-top:10px;">٣) لون الخلفية:</div>
        <div class="swatch-row">${swatchesHtml}</div>
        <label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:0.82rem;font-weight:800;cursor:pointer;">
          <input id="chk-hide-honor" type="checkbox" ${draft.hide_from_honor_board ? 'checked' : ''} style="width:18px;height:18px;">
          إخفاء اسمي من لوحة الشرف العامة (تبقى نقاطي وبروازي خاصة بي)
        </label>
        <p id="studio-err" style="color:var(--rose);font-size:0.8rem;font-weight:800;margin-top:6px;"></p>
        <button id="btn-save-profile" type="button" class="btn-primary" style="margin-top:10px;">حفظ هويتي ✓</button>
      `
    );

    const body = el('stu-sheet-body');
    const gBtns = body.querySelectorAll('[data-gender]');
    for (let i = 0; i < gBtns.length; i++) {
      gBtns[i].onclick = () => { draft.gender = gBtns[i].getAttribute('data-gender'); drawStudio(); };
    }
    const dBtns = body.querySelectorAll('[data-dr]');
    for (let i = 0; i < dBtns.length; i++) {
      dBtns[i].onclick = () => {
        draft.dream_id = dBtns[i].getAttribute('data-dr');
        if (draft.avatar_mode === 'icon') draft.avatar_icon = getDreamObj(draft.dream_id).icon;
        drawStudio();
      };
    }
    const iBtns = body.querySelectorAll('[data-mode]');
    for (let i = 0; i < iBtns.length; i++) {
      iBtns[i].onclick = () => {
        draft.avatar_mode = iBtns[i].getAttribute('data-mode');
        if (draft.avatar_mode === 'icon') draft.avatar_icon = iBtns[i].getAttribute('data-ic');
        drawStudio();
      };
    }
    const sBtns = body.querySelectorAll('[data-bg]');
    for (let i = 0; i < sBtns.length; i++) {
      sBtns[i].onclick = () => { draft.avatar_bg_id = sBtns[i].getAttribute('data-bg'); drawStudio(); };
    }
    const hideChk = el('chk-hide-honor');
    if (hideChk) hideChk.onchange = () => { draft.hide_from_honor_board = hideChk.checked; };

    el('btn-save-profile').onclick = async () => {
      const btn = el('btn-save-profile');
      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';
      try {
        state.data = await callDashboard({
          student_phone: state.phone,
          pin_code: state.pin,
          action: 'update_profile',
          profile: draft
        });
        saveDashCache(state.phone, state.data);
        state.showingOfflineCache = false;
        setSwrBanner('');
        closeStuSheet();
        renderDashboard();
      } catch (err) {
        el('studio-err').textContent = err.message || NETWORK_ERR_AR;
        btn.disabled = false;
        btn.textContent = 'حفظ هويتي ✓';
      }
    };
    const nextSheetBox = document.querySelector('#stu-sheet-backdrop .sheet-box');
    if (nextSheetBox && prevScrollTop > 0) {
      nextSheetBox.scrollTop = prevScrollTop;
    }
  };
  drawStudio();
}

function renderQuickTools() {
  const wrap = el('dash-tools-wrap');
  if (!wrap) return;
  const student = state.data && state.data.student ? state.data.student : {};
  const senior = isSeniorGrade(student.grade_level);
  let html = '<div class="stu-tools-grid' + (senior ? ' two-col' : '') + '">';
  if (senior) {
    html +=
      '<a id="btn-stu-calc" href="calc.html" class="tool-tile-btn">' +
        '<span>🧮 الآلة الحاسبة</span>' +
        '<span class="math-expr" dir="ltr">991 ES</span>' +
      '</a>';
  }
  html += '<button id="btn-stu-lessons-wall" type="button" class="tool-tile-btn locked-wall">🔒 الدروس التفاعلية (قريباً)</button>';
  html += '</div>';
  wrap.innerHTML = html;

  const wallBtn = el('btn-stu-lessons-wall');
  const wallNotice = el('stu-lessons-wall-notice');
  if (wallBtn && wallNotice) {
    wallBtn.onclick = () => {
      wallNotice.classList.toggle('hidden');
    };
  }
  const closeWallBtn = el('btn-close-lessons-wall');
  if (closeWallBtn && wallNotice) {
    closeWallBtn.onclick = () => {
      wallNotice.classList.add('hidden');
    };
  }
}

function buildOnboardingDotsHtml(total, activeIdx) {
  let h = '<div class="ob-dots">';
  for (let i = 0; i < total; i++) {
    const cls = i < activeIdx ? 'done' : (i === activeIdx ? 'active' : '');
    h += '<span class="ob-dot ' + cls + '"></span>';
  }
  h += '</div>';
  return h;
}

function buildOnboardingPreviewHtml(draft) {
  const student = state.data && state.data.student ? state.data.student : {};
  const stats = getStudentStats();
  const curRank = stats.cleanShieldActive !== false
    ? (stats.rank ? stats.rank.cur : RANKS[0])
    : { id: 'broken', m: 'مُعلّقة', f: 'مُعلّقة', frameLabel: 'مكسور', cls: 'rank-broken', crown: false };
  const isF = draft.gender === 'female';
  const dObj = getDreamObj(draft.dream_id);
  const bgCss = getBgCss(draft.avatar_bg_id);
  const fullName = student.full_name || 'طالب';
  const honorName = formatHonorDisplayName(fullName);
  const xpVal = Number(stats.lifetimeXp) || 0;
  const avatarInner = renderAvatarInnerHtml(draft.avatar_mode, draft.avatar_icon, fullName);

  return (
    '<div>' +
      '<div class="ob-preview-label">' + (isF ? 'معاينة بطاقتكِ الشخصية:' : 'معاينة بطاقتك الشخصية:') + '</div>' +
      '<div class="stu-hero" style="padding:10px;">' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<span class="avatar-frame ' + escapeHtml(curRank.cls) + '" style="background:' + escapeHtml(bgCss) + ';">' +
            (curRank.crown ? '<span class="avatar-crown">👑</span>' : '') +
            avatarInner +
          '</span>' +
          '<div style="min-width:0;">' +
            '<div style="font-weight:900;font-size:0.94rem;">' + escapeHtml(fullName) + '</div>' +
            '<div class="dream-pill">🎯 حلمي: ' + escapeHtml(getGenderedLabel(dObj, draft.gender)) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div>' +
      '<div class="ob-preview-label">' + (isF ? 'معاينة صفّكِ في لوحة الشرف:' : 'معاينة صفّك في لوحة الشرف:') + '</div>' +
      '<div class="honor-row me" style="margin-bottom:0;">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
          '<span class="honor-rank-dot">1</span>' +
          '<span class="avatar-frame sm ' + escapeHtml(curRank.cls) + '" style="background:' + escapeHtml(bgCss) + ';">' +
            (curRank.crown ? '<span class="avatar-crown">👑</span>' : '') +
            avatarInner +
          '</span>' +
          '<div style="min-width:0;">' +
            '<strong style="display:block;font-size:0.82rem;">' + escapeHtml(honorName + (isF ? ' (أنتِ)' : ' (أنت)')) + '</strong>' +
            '<span style="font-size:0.7rem;color:var(--slate-600);font-weight:700;">' + escapeHtml(getGenderedLabel(dObj, draft.gender)) + '</span>' +
          '</div>' +
        '</div>' +
        '<span class="badge badge-warn math-expr">' + escapeHtml(xpVal) + ' XP</span>' +
      '</div>' +
    '</div>'
  );
}

function updateOnboardingStep1InPlace() {
  const backdrop = el('stu-onboarding-backdrop');
  const draft = state.onboardingDraft;
  if (!backdrop || !draft) return;
  const isF = draft.gender === 'female';

  const titleEl = el('ob-step1-title');
  if (titleEl) {
    titleEl.textContent = isF ? 'أهلاً بكِ! اختاري نوعكِ وحلمكِ' : 'أهلاً بك! اختر نوعك وحلمك';
  }
  const dreamLbl = el('ob-dream-lbl');
  if (dreamLbl) {
    dreamLbl.textContent = isF ? 'اختاري حلمكِ المستقبلي:' : 'اختر حلمك المستقبلي:';
  }
  const previewEl = el('ob-live-preview');
  if (previewEl) {
    previewEl.innerHTML = buildOnboardingPreviewHtml(draft);
  }
  const gBtns = backdrop.querySelectorAll('[data-ob-gender]');
  for (let i = 0; i < gBtns.length; i++) {
    gBtns[i].classList.toggle('selected', gBtns[i].getAttribute('data-ob-gender') === draft.gender);
  }
  const dBtns = backdrop.querySelectorAll('[data-ob-dr]');
  for (let j = 0; j < dBtns.length; j++) {
    const drId = dBtns[j].getAttribute('data-ob-dr');
    const drObj = getDreamObj(drId);
    dBtns[j].classList.toggle('selected', drId === draft.dream_id);
    dBtns[j].textContent = drObj.icon + ' ' + getGenderedLabel(drObj, draft.gender);
  }
  const hintEl = el('ob-step1-hint');
  if (hintEl) {
    hintEl.textContent = isF
      ? '💡 يمكنكِ تغيير الشكل واللون وإعدادات لوحة الشرف لاحقاً من زر «هويتي».'
      : '💡 يمكنك تغيير الشكل واللون وإعدادات لوحة الشرف لاحقاً من زر «هويتي».';
  }
}

async function finishOnboardingWizard(skipped) {
  if (state.onboardingSaving) return;
  state.onboardingSaving = true;
  const sessionPhone = state.phone;
  const sessionPin = state.pin;
  const backdrop = el('stu-onboarding-backdrop');
  const skipBtn = el('ob-skip-btn');
  const nextBtn = el('ob-next-btn');
  const prevBtn = el('ob-prev-btn');
  if (skipBtn) skipBtn.disabled = true;
  if (prevBtn) prevBtn.disabled = true;
  if (nextBtn) {
    nextBtn.disabled = true;
    nextBtn.textContent = 'جاري الحفظ...';
  }
  if (backdrop) {
    const choiceBtns = backdrop.querySelectorAll('[data-ob-gender], [data-ob-dr]');
    for (let i = 0; i < choiceBtns.length; i++) {
      choiceBtns[i].disabled = true;
    }
  }

  const draft = state.onboardingDraft || getProfileFromStudent(state.data && state.data.student);
  const nowIso = new Date().toISOString();
  const payload = {
    student_phone: sessionPhone,
    pin_code: sessionPin,
    action: 'update_profile',
    profile: {
      gender: draft.gender === 'female' ? 'female' : 'male',
      dream_id: draft.dream_id || 'doctor',
      avatar_mode: draft.avatar_mode === 'icon' ? 'icon' : 'initials',
      avatar_icon: draft.avatar_icon || '🩺',
      avatar_bg_id: draft.avatar_bg_id || 'navy',
      hide_from_honor_board: Boolean(draft.hide_from_honor_board)
    },
    complete_onboarding: true
  };

  setLocalOnboardingDone(sessionPhone, nowIso);
  if (state.data && state.data.student) {
    state.data.student.gender = payload.profile.gender;
    state.data.student.dream_id = payload.profile.dream_id;
    state.data.student.avatar_mode = payload.profile.avatar_mode;
    state.data.student.avatar_icon = payload.profile.avatar_icon;
    state.data.student.avatar_bg_id = payload.profile.avatar_bg_id;
    state.data.student.hide_from_honor_board = payload.profile.hide_from_honor_board;
    state.data.student.onboarding_completed_at = nowIso;
    saveDashCache(sessionPhone, state.data);
  }

  let savedRemote = false;
  try {
    const fresh = await callDashboard(payload, { retries: 1, timeoutMs: 12000 });
    if (state.phone !== sessionPhone || state.pin !== sessionPin) {
      return;
    }
    state.data = fresh;
    clearPendingOnboardingProfile(sessionPhone);
    saveDashCache(sessionPhone, state.data);
    state.showingOfflineCache = false;
    setSwrBanner('');
    savedRemote = true;
  } catch (err) {
    if (state.phone !== sessionPhone || state.pin !== sessionPin) {
      return;
    }
    if (err && (err.status === 401 || err.status === 403)) {
      clearDashCache(sessionPhone);
      clearPendingOnboardingProfile(sessionPhone);
      safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
      resetToLoginScreen(err.message);
      return;
    }
    // Queue profile patch so reconnect/next load syncs it to server before overwriting
    savePendingOnboardingProfile(sessionPhone, payload.profile);
  }

  if (state.phone !== sessionPhone || state.pin !== sessionPin || !state.data) {
    state.onboardingSaving = false;
    return;
  }

  state.onboardingSaving = false;
  state.onboardingOpen = false;
  state.onboardingChecked = true;
  if (backdrop) {
    backdrop.classList.add('hidden');
    backdrop.innerHTML = '';
  }
  renderDashboard();

  const isF = payload.profile.gender === 'female';
  if (skipped) {
    showStuToast(isF ? 'تم تخطي الجولة — يمكنكِ إعادتها من زر «جولة بالموقع»' : 'تم تخطي الجولة — يمكنك إعادتها من زر «جولة بالموقع»');
  } else if (savedRemote) {
    showStuToast(isF ? '✓ تم حفظ اختياركِ وإكمال الجولة بنجاح' : '✓ تم حفظ اختيارك وإكمال الجولة بنجاح');
  } else {
    showStuToast(isF ? '✓ تم الحفظ على جهازكِ — سيتزامن عند عودة الإنترنت' : '✓ تم الحفظ على جهازك — سيتزامن عند عودة الإنترنت');
  }
}

function renderOnboardingWizard() {
  const backdrop = el('stu-onboarding-backdrop');
  if (!backdrop) return;
  if (!state.onboardingOpen) {
    backdrop.classList.add('hidden');
    backdrop.innerHTML = '';
    return;
  }

  const student = state.data && state.data.student ? state.data.student : {};
  const draft = state.onboardingDraft || getProfileFromStudent(student);
  state.onboardingDraft = draft;
  const isF = draft.gender === 'female';
  const step = state.onboardingStep;
  const totalSteps = 3;

  let bodyHtml = '';
  let nextLabel = 'التالي ←';
  let isLast = false;

  if (step === 0) {
    let dreamsHtml = '';
    for (let i = 0; i < DREAMS.length; i++) {
      const dr = DREAMS[i];
      dreamsHtml += '<button type="button" class="dream-chip-btn' + (dr.id === draft.dream_id ? ' selected' : '') + '" data-ob-dr="' + escapeHtml(dr.id) + '">' + escapeHtml(dr.icon + ' ' + getGenderedLabel(dr, draft.gender)) + '</button>';
    }
    bodyHtml =
      '<div id="ob-step1-title" class="ob-title">' + (isF ? 'أهلاً بكِ! اختاري نوعكِ وحلمكِ' : 'أهلاً بك! اختر نوعك وحلمك') + '</div>' +
      '<div class="ob-section-lbl">النوع (يضبط صيغة الموقع تلقائياً):</div>' +
      '<div id="ob-gender-group" class="ob-gender-grid">' +
        '<button type="button" class="dream-chip-btn' + (!isF ? ' selected' : '') + '" data-ob-gender="male">👦 طالب</button>' +
        '<button type="button" class="dream-chip-btn' + (isF ? ' selected' : '') + '" data-ob-gender="female">👧 طالبة</button>' +
      '</div>' +
      '<div id="ob-live-preview" class="ob-dual-preview">' + buildOnboardingPreviewHtml(draft) + '</div>' +
      '<div id="ob-dream-lbl" class="ob-section-lbl">' + (isF ? 'اختاري حلمكِ المستقبلي:' : 'اختر حلمك المستقبلي:') + '</div>' +
      '<div class="ob-dream-grid">' + dreamsHtml + '</div>' +
      '<div id="ob-step1-hint" class="ob-hint-note">' + (isF ? '💡 يمكنكِ تغيير الشكل واللون وإعدادات لوحة الشرف لاحقاً من زر «هويتي».' : '💡 يمكنك تغيير الشكل واللون وإعدادات لوحة الشرف لاحقاً من زر «هويتي».') + '</div>';
    nextLabel = 'التالي: جولة سريعة ←';
  } else {
    const cards = getOnboardingTourSteps(draft.gender, student.grade_level);
    const card = cards[step - 1] || cards[0];
    let itemsHtml = '';
    for (let k = 0; k < card.items.length; k++) {
      const it = card.items[k];
      itemsHtml += '<div class="ob-feature-item' + (it.isLocked ? ' locked-note' : '') + '"><span>' + escapeHtml(it.icon) + '</span><span>' + it.text + '</span></div>';
    }
    bodyHtml =
      '<div style="display:flex;align-items:center;gap:10px;">' +
        '<div class="ob-feature-icon">' + escapeHtml(card.icon) + '</div>' +
        '<div style="min-width:0;">' +
          '<div class="ob-title">' + escapeHtml(card.title) + '</div>' +
          '<div class="ob-sub">' + escapeHtml(card.sub) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ob-feature-box">' + itemsHtml + '</div>';
    isLast = step === totalSteps - 1;
    nextLabel = isLast ? (isF ? 'حفظ وابدئي الآن ✓' : 'حفظ وابدأ الآن ✓') : 'التالي ←';
  }

  backdrop.innerHTML =
    '<div class="ob-card">' +
      '<div class="ob-header">' +
        '<span id="ob-step-pill" class="ob-step-pill">خطوة ' + (step + 1) + ' من ' + totalSteps + '</span>' +
        '<button id="ob-skip-btn" type="button" class="ob-skip-btn">تخطي الآن</button>' +
      '</div>' +
      buildOnboardingDotsHtml(totalSteps, step) +
      bodyHtml +
      '<div class="ob-footer">' +
        (step > 0 ? '<button id="ob-prev-btn" type="button" class="ob-btn-back">→ السابق</button>' : '') +
        '<button id="ob-next-btn" type="button" class="ob-btn-next' + (isLast ? ' finish' : '') + '">' + escapeHtml(nextLabel) + '</button>' +
      '</div>' +
    '</div>';
  backdrop.classList.remove('hidden');

  if (step === 0) {
    const gBtns = backdrop.querySelectorAll('[data-ob-gender]');
    for (let i = 0; i < gBtns.length; i++) {
      gBtns[i].onclick = () => {
        draft.gender = gBtns[i].getAttribute('data-ob-gender') === 'female' ? 'female' : 'male';
        updateOnboardingStep1InPlace();
      };
    }
    const dBtns = backdrop.querySelectorAll('[data-ob-dr]');
    for (let j = 0; j < dBtns.length; j++) {
      dBtns[j].onclick = () => {
        draft.dream_id = dBtns[j].getAttribute('data-ob-dr');
        if (draft.avatar_mode === 'icon') {
          draft.avatar_icon = getDreamObj(draft.dream_id).icon;
        }
        updateOnboardingStep1InPlace();
      };
    }
  }

  el('ob-skip-btn').onclick = () => finishOnboardingWizard(true);
  const prevBtn = el('ob-prev-btn');
  if (prevBtn) {
    prevBtn.onclick = () => {
      state.onboardingStep = Math.max(0, state.onboardingStep - 1);
      renderOnboardingWizard();
    };
  }
  el('ob-next-btn').onclick = () => {
    if (state.onboardingStep >= totalSteps - 1) {
      finishOnboardingWizard(false);
    } else {
      state.onboardingStep += 1;
      renderOnboardingWizard();
    }
  };
}

function openOnboardingWizard(isReplay) {
  const student = state.data && state.data.student ? state.data.student : {};
  state.onboardingDraft = getProfileFromStudent(student);
  state.onboardingStep = 0;
  state.onboardingIsReplay = Boolean(isReplay);
  state.onboardingOpen = true;
  state.onboardingChecked = true;
  renderOnboardingWizard();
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

function startAvailableCountdowns() {
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
  const nodes = document.querySelectorAll('[data-close-at]');
  if (!nodes.length) return;
  const tick = () => {
    const nowMs = Date.now();
    for (let i = 0; i < nodes.length; i++) {
      const closeMs = Date.parse(nodes[i].getAttribute('data-close-at') || '');
      if (Number.isFinite(closeMs)) {
        nodes[i].textContent = closeMs > nowMs ? formatCountdownAr(closeMs - nowMs) : 'انتهى الموعد';
      }
    }
  };
  tick();
  state.countdownTimer = setInterval(tick, 1000);
}

function renderAvailableExams() {
  const wrap = el('dash-available-wrap');
  if (!wrap) return;
  const available = state.data && state.data.available_exams != null ? state.data.available_exams : [];
  const profile = getProfileFromStudent(state.data && state.data.student);
  const isF = profile.gender === 'female';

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
      item.style.flexDirection = 'column';
      item.style.alignItems = 'stretch';
      item.innerHTML = `
        <div>
          <div style="font-weight:900;font-size:1rem;">${escapeHtml(ex.title || 'امتحان')}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
            ${ex.grade_level ? `<span class="badge">${escapeHtml(getGradeLabel(ex.grade_level))}</span>` : ''}
            <span class="badge badge-info">المدة: ${escapeHtml(ex.duration_minutes)} دقيقة</span>
            ${ex.short_code ? `<span class="badge math-ltr">c=${escapeHtml(ex.short_code)}</span>` : ''}
          </div>
          ${ex.close_at ? `<div class="countdown-strip">⏱️ ينتهي خلال: <span class="math-expr" data-close-at="${escapeHtml(ex.close_at)}">--</span></div>` : ''}
          <div class="mission-stake">🛡️ حل بدون خروج = <span class="math-expr">النسبة% + 30 درع + بونص السلسلة</span> + دخول لوحة الشرف + ختم «حل نظيف» لولي الأمر.</div>
        </div>
        <a href="${escapeHtml(buildExamHref(ex.id, ex.short_code))}" class="btn-primary" style="text-decoration:none;text-align:center;margin-top:8px;">
          ${isF ? 'ابدئي الامتحان وحافظي على درعكِ ←' : 'ابدأ الامتحان وحافظ على درعك ←'}
        </a>
      `;
      list.appendChild(item);
    }
  }
  wrap.innerHTML = '';
  wrap.appendChild(card);
  startAvailableCountdowns();
}

function renderHonorBoard() {
  const wrap = el('dash-honor-wrap');
  if (!wrap) return;
  const profile = getProfileFromStudent(state.data && state.data.student);
  const isF = profile.gender === 'female';
  const board = state.data && Array.isArray(state.data.honor_board) ? state.data.honor_board : [];
  const stats = getStudentStats();
  const clean = stats.cleanShieldActive !== false;

  if (board.length === 0) {
    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <h2 style="font-size:1.05rem;font-weight:900;">🏆 أوائل الصف — الحل النظيف (آخر ٣٠ يوماً)</h2>
        <span class="badge badge-ok">0 خروج</span>
      </div>
      <div class="empty-state-box">لا توجد نتائج معتمدة بدون خروج في آخر ٣٠ يوماً بعد — كُن أول من يدخل لوحة الشرف!</div>
    `;
    return;
  }

  const rowsHtml = board.map((r, idx) => {
    const rk = getRankInfo(r.lifetime_xp != null ? r.lifetime_xp : r.xp).cur;
    const dr = getDreamObj(r.dream_id);
    const rName = r.display_name || 'طالب';
    const meTag = r.is_me ? (isF ? ' (أنتِ)' : ' (أنت)') : '';
    return `
      <div class="honor-row ${idx === 0 ? 'top1' : ''} ${r.is_me ? 'me' : ''}">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span class="honor-rank-dot">${idx + 1}</span>
          <span class="avatar-frame sm ${escapeHtml(rk.cls)}" style="background:${escapeHtml(getBgCss(r.avatar_bg_id))};">
            ${rk.crown ? '<span class="avatar-crown">👑</span>' : ''}
            ${r.avatar_mode === 'icon' ? '<span>' + escapeHtml(r.avatar_icon || '🩺') + '</span>' : '<span class="avatar-initials">' + escapeHtml(getStudentInitials(rName)) + '</span>'}
          </span>
          <div style="min-width:0;">
            <strong style="display:block;font-size:0.86rem;">${escapeHtml(rName + meTag)}</strong>
            <span style="font-size:0.72rem;color:var(--slate-600);font-weight:700;">${escapeHtml(getGenderedLabel(dr, r.gender))} • ${escapeHtml(getGenderedLabel(rk, r.gender))}</span>
          </div>
        </div>
        <div style="display:flex;gap:5px;align-items:center;flex-shrink:0;">
          <span class="badge badge-warn math-expr">${escapeHtml(r.xp)} XP</span>
          <span style="font-size:0.75rem;font-weight:800;">🔥${escapeHtml(r.streak || 0)}</span>
        </div>
      </div>
    `;
  }).join('');

  const isInBoard = board.some((r) => Boolean(r && r.is_me));
  const noticeText = profile.hide_from_honor_board
    ? (isF
      ? 'اسمكِ مخفي حالياً من لوحة الشرف حسب اختياركِ — يمكنكِ إظهاره من «تخصيص هويتي».'
      : 'اسمك مخفي حالياً من لوحة الشرف حسب اختيارك — يمكنك إظهاره من «تخصيص هويتي».')
    : !clean
      ? (isF
        ? 'تم استبعادكِ من لوحة الشرف هذا الأسبوع بسبب الخروج — التزمي بـ ٠ خروج في الامتحان القادم للعودة.'
        : 'تم استبعادك من لوحة الشرف هذا الأسبوع بسبب الخروج — التزم بـ ٠ خروج في الامتحان القادم للعودة.')
      : isInBoard
        ? (isF
          ? 'أنتِ ضمن أوائل الصف لأنكِ حافظتِ على تركيزكِ الكامل (٠ خروج) — استمري في الصدارة.'
          : 'أنت ضمن أوائل الصف لأنك حافظت على تركيزك الكامل (٠ خروج) — استمر في الصدارة.')
        : (isF
          ? 'أكملي امتحاناتكِ بدون خروج لتحصدي نقاطاً وتدخلي قائمة أوائل الصف.'
          : 'أكمل امتحاناتك بدون خروج لتحصد نقاطاً وتدخل قائمة أوائل الصف.');

  wrap.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      <h2 style="font-size:1.05rem;font-weight:900;">🏆 أوائل الصف — الحل النظيف (آخر ٣٠ يوماً)</h2>
      <span class="badge badge-ok">0 خروج</span>
    </div>
    ${rowsHtml}
    <div class="shield-done-banner ${clean ? '' : 'warn'}" style="max-width:none;margin-top:10px;">${escapeHtml(noticeText)}</div>
  `;
}

function renderBadges() {
  const wrap = el('dash-badges-wrap');
  if (!wrap) return;
  const stats = getStudentStats();
  const earned = Array.isArray(stats.earnedBadges) ? stats.earnedBadges : [];
  const tiles = BADGE_DEFS.map((b) => {
    const ok = earned.indexOf(b.id) !== -1;
    return `
      <button type="button" class="badge-tile ${ok ? 'earned' : 'locked'}" data-bid="${escapeHtml(b.id)}">
        <div style="font-size:1.3rem;">${ok ? b.icon : '🔒'}</div>
        <div style="font-size:0.84rem;font-weight:900;margin-top:3px;">${escapeHtml(b.title)}</div>
        <div style="font-size:0.72rem;font-weight:700;">${ok ? 'مفتوحة' : 'مغلقة'}</div>
      </button>
    `;
  }).join('');
  const sel = state.selectedBadgeId ? BADGE_DEFS.find((x) => x.id === state.selectedBadgeId) : null;
  wrap.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <h2 style="font-size:1.05rem;font-weight:900;">🎖️ شاراتي وإنجازاتي</h2>
      <span class="badge badge-warn">${earned.length} / ${BADGE_DEFS.length}</span>
    </div>
    <div class="badges-grid">${tiles}</div>
    ${sel ? `<div class="whisper-box" style="margin-top:10px;"><strong>${escapeHtml(sel.title)}:</strong> ${escapeHtml(sel.desc)}</div>` : ''}
  `;
  const btns = wrap.querySelectorAll('.badge-tile');
  for (let i = 0; i < btns.length; i++) {
    btns[i].onclick = () => {
      state.selectedBadgeId = btns[i].getAttribute('data-bid');
      renderBadges();
    };
  }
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

    const honestyBadge = isConfirmed
      ? a.honor_revoked
        ? '<span class="badge badge-danger">أُلغيت نقاط الشرف</span>'
        : a.excused_cheat
          ? '<span class="badge badge-ok">🛡️ تم الإعفاء (نظيف)</span>'
          : (Number(a.cheat_exit_count) || 0) > 0
            ? `<span class="badge badge-danger">🚨 خروج ×${escapeHtml(a.cheat_exit_count)}</span>`
            : '<span class="badge badge-ok">🛡️ حل نظيف</span>'
      : '';
    const starBadge = isConfirmed && a.teacher_star ? '<span class="badge badge-warn">🌟 خطوات نموذجية</span>' : '';

    row.innerHTML = `
      <div>
        <div style="font-weight:900;font-size:1rem;">${escapeHtml((a.exam && a.exam.title) || 'امتحان')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
          ${a.exam && a.exam.grade_level ? `<span class="badge">${escapeHtml(getGradeLabel(a.exam.grade_level))}</span>` : ''}
          ${statusBadge}
          ${honestyBadge}
          ${starBadge}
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
  revokeActiveAudioUrls();
  if (attempt.items_loaded === false) {
    detailEl.innerHTML = `
      <div class="exam-card">
        <button id="btn-back-dash-loading" type="button" class="btn-secondary" style="padding:8px 14px;">→ رجوع لامتحاناتي</button>
        <h2 style="font-size:1.1rem;font-weight:900;margin-top:10px;">${escapeHtml((attempt.exam && attempt.exam.title) || '')}</h2>
        <p style="margin-top:12px;color:#1e40af;font-weight:800;">⏳ جاري تحميل تفاصيل الأسئلة والإجابات...</p>
      </div>
    `;
    const backLoadBtn = el('btn-back-dash-loading');
    if (backLoadBtn) {
      backLoadBtn.onclick = () => {
        state.selectedAttemptId = null;
        if (window.location.hash.indexOf('#attempt=') === 0) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        renderDashboard();
      };
    }
    const targetAttemptId = attempt.attempt_id;
    callDashboard({
      student_phone: state.phone,
      pin_code: state.pin,
      action: 'attempt_detail',
      attempt_id: targetAttemptId
    }).then((detail) => {
      if (state.selectedAttemptId !== targetAttemptId) return;
      attempt.items = Array.isArray(detail.items) ? detail.items : [];
      if (typeof detail.model_answers_unlocked === 'boolean') {
        attempt.model_answers_unlocked = detail.model_answers_unlocked;
      }
      attempt.items_loaded = true;
      saveDashCache(state.phone, state.data);
      renderAttemptDetail(attempt);
    }).catch((err) => {
      if (state.selectedAttemptId !== targetAttemptId) return;
      detailEl.innerHTML = `
        <div class="exam-card">
          <button id="btn-back-dash-err" type="button" class="btn-secondary" style="padding:8px 14px;">→ رجوع لامتحاناتي</button>
          <p style="margin-top:12px;color:var(--rose);font-weight:800;">${escapeHtml((err && err.message) || NETWORK_ERR_AR)}</p>
        </div>
      `;
      const b = el('btn-back-dash-err');
      if (b) {
        b.onclick = () => {
          state.selectedAttemptId = null;
          if (window.location.hash.indexOf('#attempt=') === 0) {
            history.replaceState(null, '', window.location.pathname + window.location.search);
          }
          renderDashboard();
        };
      }
    });
    return;
  }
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
    revokeActiveAudioUrls();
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
            ${item.teacher_audio_url ? `<div class="voice-note-slot" data-audio-url="${escapeHtml(item.teacher_audio_url)}" style="margin-top:8px;"><div style="font-size:0.82rem;color:#3730a3;font-weight:800;margin-bottom:4px;">🎙️ ملاحظة صوتية من المعلم:</div><button type="button" class="btn-secondary voice-play-btn" style="padding:8px 14px;font-size:0.86rem;min-height:44px;">▶️ تشغيل الملاحظة الصوتية</button><audio controls preload="none" class="teacher-audio-player hidden"></audio><div class="voice-status-line" style="font-size:0.78rem;font-weight:800;margin-top:4px;min-height:16px;"></div></div>` : ''}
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
    const voiceSlot = box.querySelector('.voice-note-slot');
    if (voiceSlot) initVoicePlayerSlot(voiceSlot, voiceSlot.getAttribute('data-audio-url'));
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
    if (el('stu-bottom-nav')) el('stu-bottom-nav').classList.remove('hidden');
    renderAttemptDetail(selected);
    return;
  }

  state.selectedAttemptId = null;
  el('dash-detail').classList.add('hidden');
  el('dash-home').classList.remove('hidden');
  if (el('stu-bottom-nav')) el('stu-bottom-nav').classList.remove('hidden');
  renderProfileHeader();
  renderQuickTools();
  renderRetakeGrants();
  renderAvailableExams();
  renderExamsList();
  renderHonorBoard();
  renderBadges();
  switchStuTab(state.activeStuTab);

  if (
    !state.onboardingOpen &&
    !state.onboardingChecked &&
    state.data &&
    state.data.student &&
    shouldShowStudentOnboarding(state.data.student, getLocalOnboardingDone(state.phone))
  ) {
    openOnboardingWizard(false);
  }
}

async function refreshDashboard() {
  if (!state.phone || !state.pin) return;
  const sessionPhone = state.phone;
  const sessionPin = state.pin;
  const flushed = await flushPendingOnboardingProfile(sessionPhone, sessionPin);
  if (state.phone !== sessionPhone || state.pin !== sessionPin) return;
  const fresh = flushed || await callDashboard({ student_phone: sessionPhone, pin_code: sessionPin, summary_only: true });
  if (state.phone !== sessionPhone || state.pin !== sessionPin) return;
  state.data = fresh;
  state.showingOfflineCache = false;
  saveDashCache(sessionPhone, fresh);
  setSwrBanner('');
  renderDashboard();
}

const savedPhone = safeStorageGet(localStorage, 'exam_student_phone');
if (savedPhone) {
  el('dash-phone').value = savedPhone;
  const chgDashBtn = el('btn-dash-change-phone');
  if (chgDashBtn) {
    chgDashBtn.classList.remove('hidden');
    chgDashBtn.onclick = () => {
      safeStorageRemove(localStorage, 'exam_student_phone');
      el('dash-phone').value = '';
      el('dash-pin').value = '';
      chgDashBtn.classList.add('hidden');
      el('dash-phone').focus();
    };
  }
}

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
    state.data = await callDashboard({ student_phone: phone, pin_code: pinCheck.pin, summary_only: true });
    state.showingOfflineCache = false;
    saveDashCache(phone, state.data);
    setSwrBanner('');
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
const stuNavBtns = document.querySelectorAll('#stu-bottom-nav .bnav-btn');
for (let i = 0; i < stuNavBtns.length; i++) {
  stuNavBtns[i].onclick = () => {
    if (state.selectedAttemptId) {
      state.selectedAttemptId = null;
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      el('dash-detail').classList.add('hidden');
      el('dash-home').classList.remove('hidden');
    }
    switchStuTab(stuNavBtns[i].getAttribute('data-stu-tab'));
  };
}
if (el('btn-stu-sheet-close')) {
  el('btn-stu-sheet-close').onclick = closeStuSheet;
}
if (el('stu-sheet-backdrop')) {
  el('stu-sheet-backdrop').onclick = (e) => {
    if (e.target === el('stu-sheet-backdrop')) closeStuSheet();
  };
}

function resetToLoginScreen(errorMsg) {
  revokeActiveAudioUrls();
  state.phone = '';
  state.pin = '';
  state.data = null;
  state.selectedAttemptId = null;
  state.showingOfflineCache = false;
  state.onboardingOpen = false;
  state.onboardingChecked = false;
  state.onboardingSaving = false;
  setSwrBanner('');
  const obBackdrop = el('stu-onboarding-backdrop');
  if (obBackdrop) {
    obBackdrop.classList.add('hidden');
    obBackdrop.innerHTML = '';
  }
  el('dash-home').classList.add('hidden');
  el('dash-detail').classList.add('hidden');
  if (el('stu-bottom-nav')) el('stu-bottom-nav').classList.add('hidden');
  el('btn-dash-logout').classList.add('hidden');
  el('dash-login').classList.remove('hidden');
  if (errorMsg) el('dash-login-error').textContent = errorMsg;
}

el('btn-dash-logout').onclick = () => {
  revokeActiveAudioUrls();
  clearDashCache(state.phone || safeStorageGet(localStorage, 'exam_student_phone'));
  state.phone = '';
  state.pin = '';
  state.data = null;
  state.selectedAttemptId = null;
  state.showingOfflineCache = false;
  state.onboardingOpen = false;
  state.onboardingChecked = false;
  state.onboardingSaving = false;
  setSwrBanner('');
  const obBackdrop = el('stu-onboarding-backdrop');
  if (obBackdrop) {
    obBackdrop.classList.add('hidden');
    obBackdrop.innerHTML = '';
  }
  safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
  window.location.href = 'index.html?logout=1';
};

window.addEventListener('online', () => {
  if (!state.phone || !state.pin) return;
  const hasPending = Boolean(safeStorageGet(localStorage, getPendingOnboardingKey(state.phone)));
  if (!state.showingOfflineCache && !hasPending) return;
  if (state.showingOfflineCache) setSwrBanner('refreshing', state.data ? state.data.cached_at : null);
  refreshDashboard().catch((err) => {
    if (err && (err.status === 401 || err.status === 403)) {
      clearDashCache(state.phone);
      clearPendingOnboardingProfile(state.phone);
      safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
      resetToLoginScreen(err.message);
      return;
    }
    if (state.showingOfflineCache) setSwrBanner('offline', state.data ? state.data.cached_at : null);
  });
});

(async function autoLoginFromPortal() {
  const raw = safeStorageGet(sessionStorage, STUDENT_SESSION_KEY);
  if (!raw) return;
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_e) {
    safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
    return;
  }
  if (!parsed || !parsed.phone || !parsed.pin) {
    safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
    return;
  }

  state.phone = parsed.phone;
  state.pin = parsed.pin;

  // SWR: paint cached snapshot immediately (0 ms wait) before background refresh
  const cached = loadDashCache(parsed.phone);
  if (cached) {
    state.data = cached;
    state.showingOfflineCache = true;
    renderDashboard();
    setSwrBanner('refreshing', cached.cached_at);
  }

  try {
    const flushed = await flushPendingOnboardingProfile(parsed.phone, parsed.pin);
    const fresh = flushed || await callDashboard({ student_phone: parsed.phone, pin_code: parsed.pin, summary_only: true });
    state.data = fresh;
    state.showingOfflineCache = false;
    saveDashCache(parsed.phone, fresh);
    setSwrBanner('');
    renderDashboard();
  } catch (err) {
    if (err && (err.status === 401 || err.status === 403)) {
      clearDashCache(parsed.phone);
      safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
      resetToLoginScreen(err.message);
      return;
    }
    if (cached) {
      state.showingOfflineCache = true;
      setSwrBanner('offline', cached.cached_at);
      return;
    }
    if (err && err.message === NETWORK_ERR_AR) {
      el('dash-login-error').textContent = err.message;
      return;
    }
    safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
    resetToLoginScreen('');
  }
})();
