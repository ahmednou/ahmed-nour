import { EXAM_CONFIG } from './config.js?v=20261227a';
import {
  detectLoginIdentifierKind,
  normalizeEgyptPhone,
  validateFullNameAr,
  validateStudentPin,
  validateStudentPhones,
  validatePortalLoginInput,
  fetchWithRetry,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove
} from './exam-core.js?v=20261227a';
import { EGYPT_GRADES } from './grades.js?v=20261227a';

const STUDENT_SESSION_KEY = 'exam_portal_student_session';
const el = (id) => document.getElementById(id);

let supabasePromise = null;
async function getSupabase() {
  if (!supabasePromise) {
    supabasePromise = import('https://esm.sh/@supabase/supabase-js@2').then(({ createClient }) =>
      createClient(EXAM_CONFIG.SUPABASE_URL, EXAM_CONFIG.SUPABASE_ANON_KEY)
    );
  }
  return supabasePromise;
}

const NETWORK_ERR_AR =
  'تعذر الاتصال بالخادم — تأكد من الإنترنت أو بدّل بين الواي فاي وباقة الموبايل، وافتح الرابط في Google Chrome.';

async function callStudentDashboard(payload, { retries = 2, timeoutMs = 25000 } = {}) {
  const url = `${EXAM_CONFIG.SUPABASE_URL}/functions/v1/student-dashboard`;
  const headers = {
    'Content-Type': 'application/json',
    apikey: EXAM_CONFIG.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${EXAM_CONFIG.SUPABASE_ANON_KEY}`
  };
  const body = JSON.stringify(payload);
  const effectiveRetries = payload && payload.action === 'register' ? 0 : retries;

  let res;
  try {
    res = await fetchWithRetry(
      url,
      { method: 'POST', headers, body },
      { retries: effectiveRetries, timeoutMs, baseDelayMs: 350, maxDelayMs: 3000, jitter: true }
    );
  } catch (_e) {
    throw new Error(NETWORK_ERR_AR);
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
  if (!res.ok) throw new Error(data.error || 'تعذر تسجيل الدخول.');
  return data;
}

function saveStudentSession(phone, pin) {
  const sessionSaved = safeStorageSet(sessionStorage, STUDENT_SESSION_KEY, JSON.stringify({ phone, pin }));
  safeStorageSet(localStorage, 'exam_student_phone', phone);
  return sessionSaved;
}

function populateGradeSelect() {
  const sel = el('reg-grade');
  if (!sel) return;
  sel.innerHTML = '<option value="">اختر صفك الدراسي...</option>';
  for (const g of EGYPT_GRADES) {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.label} (${g.short})`;
    sel.appendChild(opt);
  }
}

async function checkExistingSession() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('logout') === '1') {
    safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
    return;
  }

  const rawStu = safeStorageGet(sessionStorage, STUDENT_SESSION_KEY);
  if (rawStu) {
    try {
      const parsed = JSON.parse(rawStu);
      if (parsed && parsed.phone && parsed.pin) {
        window.location.replace('student.html');
        return;
      }
    } catch (_e) {
      safeStorageRemove(sessionStorage, STUDENT_SESSION_KEY);
    }
  }

  // Only load @supabase/supabase-js from esm.sh if a teacher auth token exists locally
  const hasTeacherToken = Boolean(safeStorageGet(localStorage, 'sb-vwllrylmwvazedvyakfz-auth-token'));
  if (!hasTeacherToken) return;

  try {
    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (session && session.user && session.user.email) {
      const { data: allowed } = await supabase
        .from('teacher_allowlist')
        .select('email')
        .ilike('email', session.user.email)
        .maybeSingle();
      if (allowed) {
        window.location.replace('teacher.html');
      }
    }
  } catch (_e) {
    // Stay on login page if auth check fails offline
  }
}

function syncSecretPrompt() {
  const kind = detectLoginIdentifierKind(el('portal-identifier').value);
  const label = el('secret-label');
  const secret = el('portal-secret');
  if (kind === 'student') {
    label.textContent = 'الكود السري';
    secret.placeholder = '••••';
    secret.inputMode = 'numeric';
    secret.autocomplete = 'current-password';
  } else if (kind === 'teacher') {
    label.textContent = 'كلمة المرور';
    secret.placeholder = '••••••••';
    secret.inputMode = 'text';
    secret.autocomplete = 'current-password';
  } else {
    label.textContent = 'الكود السري أو كلمة المرور';
    secret.placeholder = '••••';
    secret.inputMode = 'text';
    secret.autocomplete = 'current-password';
  }
}

function init() {
  populateGradeSelect();

  const savedPhone = safeStorageGet(localStorage, 'exam_student_phone');
  if (savedPhone) {
    el('portal-identifier').value = savedPhone;
    syncSecretPrompt();
    const chgBtn = el('btn-portal-change-phone');
    if (chgBtn) {
      chgBtn.classList.remove('hidden');
      chgBtn.onclick = () => {
        safeStorageRemove(localStorage, 'exam_student_phone');
        el('portal-identifier').value = '';
        el('portal-secret').value = '';
        el('portal-login-error').textContent = '';
        syncSecretPrompt();
        chgBtn.classList.add('hidden');
        el('portal-identifier').focus();
      };
    }
  }

  el('portal-identifier').addEventListener('input', () => {
    el('portal-login-error').textContent = '';
    syncSecretPrompt();
  });

  el('toggle-secret-btn').addEventListener('click', () => {
    const inp = el('portal-secret');
    const isPwd = inp.type === 'password';
    inp.type = isPwd ? 'text' : 'password';
    el('toggle-secret-btn').textContent = isPwd ? '🙈' : '👁️';
  });

  let usesGuardianPhone = false;
  const setPhoneChoice = (onlyParent) => {
    usesGuardianPhone = Boolean(onlyParent);
    const yesBtn = el('portal-has-phone-yes');
    const noBtn = el('portal-has-phone-no');
    const wrap = el('reg-phone-wrap');
    const phoneInp = el('reg-phone');
    if (yesBtn) yesBtn.classList.toggle('active', !usesGuardianPhone);
    if (noBtn) noBtn.classList.toggle('active', usesGuardianPhone);
    if (wrap) wrap.classList.toggle('hidden', usesGuardianPhone);
    if (phoneInp) {
      phoneInp.disabled = usesGuardianPhone;
      phoneInp.required = !usesGuardianPhone;
      if (usesGuardianPhone) phoneInp.value = '';
    }
  };
  if (el('portal-has-phone-yes')) el('portal-has-phone-yes').addEventListener('click', () => setPhoneChoice(false));
  if (el('portal-has-phone-no')) el('portal-has-phone-no').addEventListener('click', () => setPhoneChoice(true));

  el('open-register-btn').addEventListener('click', () => {
    el('portal-login-error').textContent = '';
    el('login-mode-box').classList.add('hidden');
    el('register-mode-box').classList.remove('hidden');
  });

  el('back-to-login-btn').addEventListener('click', () => {
    el('portal-reg-error').textContent = '';
    el('register-mode-box').classList.add('hidden');
    el('login-mode-box').classList.remove('hidden');
  });

  el('portal-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = el('portal-login-error');
    errEl.textContent = '';
    const rawId = el('portal-identifier').value.trim();
    const secret = el('portal-secret').value;
    const check = validatePortalLoginInput(rawId, secret);

    if (!check.ok) {
      errEl.textContent = check.error;
      return;
    }

    const btn = el('btn-portal-login');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = '⏳ جاري الدخول...';

    try {
      if (check.kind === 'teacher') {
        const supabase = await getSupabase();
        const email = check.identifier;
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: check.secret });
        if (error) throw new Error(error.message);

        const { data: allowed, error: allowErr } = await supabase
          .from('teacher_allowlist')
          .select('email')
          .ilike('email', data.user.email)
          .maybeSingle();
        if (allowErr) throw new Error(`خطأ في التحقق من الصلاحية: ${allowErr.message}`);
        if (!allowed) {
          await supabase.auth.signOut();
          throw new Error('هذا الحساب غير مصرح له بالدخول للوحة المعلم.');
        }
        window.location.href = 'teacher.html';
        return;
      }

      const phone = check.identifier;
      const pinVal = check.secret;
      await callStudentDashboard({ student_phone: phone, pin_code: pinVal });
      const saved = saveStudentSession(phone, pinVal);
      if (!saved) {
        throw new Error('متصفحك في وضع التصفح الخفي أو التخزين مقفول — افتح الموقع في نافذة متصفح عادية ثم سجّل الدخول.');
      }
      window.location.href = 'student.html';
    } catch (err) {
      errEl.textContent = err.message || 'تعذر تسجيل الدخول.';
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.textContent = 'دخول ←';
    }
  });

  el('portal-register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = el('portal-reg-error');
    errEl.textContent = '';

    const fullName = el('reg-name').value.trim().replace(/\s+/g, ' ');
    const gradeLevel = el('reg-grade').value;
    const phoneCheck = validateStudentPhones({
      studentPhone: el('reg-phone').value,
      guardianPhone: el('reg-guardian').value,
      usesGuardianPhone: usesGuardianPhone
    });
    const pinCheck = validateStudentPin(el('reg-pin').value, el('reg-pin2').value);

    if (!validateFullNameAr(fullName)) {
      errEl.textContent = 'اكتب الاسم ثلاثياً على الأقل (٣ كلمات صحيحة).';
      return;
    }
    if (!gradeLevel) {
      errEl.textContent = 'اختر الصف الدراسي.';
      return;
    }
    if (!phoneCheck.ok) {
      errEl.textContent = phoneCheck.error;
      return;
    }
    if (!pinCheck.ok) {
      errEl.textContent = pinCheck.error;
      return;
    }

    const btn = el('btn-portal-register');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = '⏳ جاري إنشاء الحساب...';

    try {
      await callStudentDashboard({
        action: 'register',
        full_name: fullName,
        grade_level: gradeLevel,
        student_phone: phoneCheck.studentPhone,
        guardian_phone: phoneCheck.guardianPhone,
        uses_guardian_phone: usesGuardianPhone,
        pin_code: pinCheck.pin,
        pin_confirm: el('reg-pin2').value
      });
      const saved = saveStudentSession(phoneCheck.studentPhone, pinCheck.pin);
      if (!saved) {
        throw new Error('متصفحك في وضع التصفح الخفي أو التخزين مقفول — افتح الموقع في نافذة متصفح عادية ثم سجّل الدخول.');
      }
      window.location.href = 'student.html';
    } catch (err) {
      errEl.textContent = err.message || 'تعذر إنشاء الحساب.';
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.innerHTML = 'إنشاء الحساب والدخول <span class="nowrap-arrow">لبروفايلي ←</span>';
    }
  });

  checkExistingSession();
}

init();
