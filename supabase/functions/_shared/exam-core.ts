const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toAsciiDigits(input: unknown): string {
  return String(input ?? '').replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function normalizeEgyptPhone(raw: unknown): string | null {
  let digits = toAsciiDigits(raw).replace(/[\s\-().+]/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20') && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('1')) digits = '0' + digits;
  return /^01[0125]\d{8}$/.test(digits) ? digits : null;
}

export function computeEffectiveDeadline(
  startedAtIso: string,
  durationMinutes: number,
  windowCloseIso?: string | null
): string {
  const startedMs = Date.parse(startedAtIso);
  const timerEndMs = startedMs + Number(durationMinutes) * 60_000;
  const closeMs = windowCloseIso ? Date.parse(windowCloseIso) : Number.POSITIVE_INFINITY;
  return new Date(Math.min(timerEndMs, closeMs)).toISOString();
}

export function isWithinAvailabilityWindow(
  nowIso: string,
  openAtIso?: string | null,
  closeAtIso?: string | null
): boolean {
  const nowMs = Date.parse(nowIso);
  const openMs = openAtIso ? Date.parse(openAtIso) : Number.NEGATIVE_INFINITY;
  const closeMs = closeAtIso ? Date.parse(closeAtIso) : Number.POSITIVE_INFINITY;
  return nowMs >= openMs && nowMs < closeMs;
}

export function partitionGradingBatches<T extends { has_photo?: boolean }>(
  items: T[],
  maxBatches = 3
): T[][] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const photoCount = items.filter((it) => it && it.has_photo).length;
  const desired = photoCount <= 6 ? 1 : photoCount <= 12 ? 2 : maxBatches;
  const batchCount = Math.min(Math.max(1, desired), maxBatches, items.length);
  const size = Math.ceil(items.length / batchCount);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function buildGeminiGradingPrompt(batchItems: unknown[]): string {
  return [
    'أنت مصحح رياضيات خبير للمرحلة الثانوية المصرية.',
    'صحّح كل سؤال بدقة اعتماداً على الإجابة النموذجية وخطوات الطالب المكتوبة وصورة الحل إن وجدت.',
    'قواعد صارمة:',
    '1. أجب بصيغة JSON فقط على شكل مصفوفة باسم "results".',
    '2. إذا كانت كتابة الطالب غير واضحة أو خطواته غامضة وتحتاج رأي المعلم، ضع "uncertain": true واكتب سؤالاً مختصراً للمعلم في "question_for_teacher".',
    '3. إذا كانت الإجابة واضحة (صحيحة أو خاطئة)، ضع "uncertain": false و "question_for_teacher": "".',
    '4. الدرجة "score" يجب أن تكون بين 0 و "max_points" لكل سؤال.',
    '',
    'الأسئلة وإجابات الطالب:',
    JSON.stringify(batchItems)
  ].join('\n');
}

export function parseGeminiJson(rawText: unknown): { results: Array<Record<string, unknown>> } {
  const cleaned = String(rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && Array.isArray(parsed.results) ? parsed : { results: [] };
  } catch {
    return { results: [] };
  }
}

export function validateStudentPin(
  pin: unknown,
  confirmPin?: unknown
): { ok: boolean; pin: string; error: string } {
  const normalized = toAsciiDigits(pin).trim();
  if (!/^\d{4,6}$/.test(normalized)) {
    return { ok: false, pin: '', error: 'الكود السري يجب أن يكون من ٤ إلى ٦ أرقام.' };
  }
  if (confirmPin !== undefined) {
    const normalizedConfirm = toAsciiDigits(confirmPin).trim();
    if (normalized !== normalizedConfirm) {
      return { ok: false, pin: '', error: 'تأكيد الكود السري غير متطابق.' };
    }
  }
  return { ok: true, pin: normalized, error: '' };
}

export function validateFullNameAr(name: unknown): boolean {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length >= 3 && words.every((w) => w.length >= 2);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidAttemptPhotoPath(
  photoPath: unknown,
  examId: unknown,
  attemptId: unknown
): boolean {
  const p = String(photoPath ?? '');
  const eid = String(examId ?? '');
  const aid = String(attemptId ?? '');
  if (!UUID_RE.test(eid) || !UUID_RE.test(aid)) return false;
  if (!p || p.includes('..') || p.includes('\\')) return false;
  const parts = p.split('/');
  if (parts.length !== 3) return false;
  if (parts[0].toLowerCase() !== eid.toLowerCase()) return false;
  if (parts[1].toLowerCase() !== aid.toLowerCase()) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i.test(parts[2]);
}

export function gradeMcqChoice(
  studentChoice: unknown,
  correctAnswer: unknown,
  maxPoints = 1
): number {
  const norm = (v: unknown) =>
    toAsciiDigits(v)
      .replace(/−/g, '-')
      .replace(/\s+/g, '')
      .trim();
  const s = norm(studentChoice);
  const c = norm(correctAnswer);
  if (!s || !c) return 0;
  return s === c ? Number(maxPoints) || 0 : 0;
}

export function classifyAnswerOutcome(
  earnedScore: unknown,
  maxPoints: unknown
): 'correct' | 'partial' | 'wrong' {
  const earned = Number(earnedScore) || 0;
  const max = Number(maxPoints) || 0;
  if (max > 0 && earned >= max) return 'correct';
  if (earned > 0) return 'partial';
  return 'wrong';
}

export function isModelAnswerUnlocked(
  serverNowIso?: string | null,
  closeAtIso?: string | null
): boolean {
  if (!serverNowIso || !closeAtIso) return false;
  const nowMs = Date.parse(serverNowIso);
  const closeMs = Date.parse(closeAtIso);
  if (!Number.isFinite(nowMs) || !Number.isFinite(closeMs)) return false;
  return nowMs >= closeMs;
}

export function normalizeExamShortCode(raw: unknown): string | null {
  const s = toAsciiDigits(raw).trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,23}$/.test(s) ? s : null;
}

export function normalizeArabicName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function classifyAttemptLifecycle(
  attempt: { status?: unknown; effective_deadline?: string | null } | null | undefined,
  nowMs = Date.now()
): 'confirmed' | 'awaiting_teacher' | 'grading' | 'live_solving' | 'expired_unsubmitted' {
  const status = String(attempt?.status ?? '');
  if (status === 'confirmed') return 'confirmed';
  if (status === 'awaiting_teacher') return 'awaiting_teacher';
  if (status === 'grading') return 'grading';
  if (status === 'in_progress') {
    const deadlineMs = attempt?.effective_deadline ? Date.parse(attempt.effective_deadline) : NaN;
    if (Number.isFinite(deadlineMs) && Number(nowMs) >= deadlineMs) {
      return 'expired_unsubmitted';
    }
    return 'live_solving';
  }
  return 'awaiting_teacher';
}

export const RANKS = [
  { id: 'bronze', m: 'مبتدئ', f: 'مبتدئة', frameLabel: 'برونزي', min: 0, max: 199, cls: 'rank-bronze', crown: false },
  { id: 'silver', m: 'مُتقدّم', f: 'مُتقدّمة', frameLabel: 'فضي', min: 200, max: 449, cls: 'rank-silver', crown: false },
  { id: 'gold', m: 'متفوّق', f: 'متفوّقة', frameLabel: 'ذهبي', min: 450, max: 799, cls: 'rank-gold', crown: false },
  { id: 'emerald', m: 'نابغة', f: 'نابغة', frameLabel: 'زمردي', min: 800, max: 1199, cls: 'rank-emerald', crown: false },
  { id: 'diamond', m: 'الأسطورة', f: 'الأسطورة', frameLabel: 'ماسي بتاج', min: 1200, max: null, cls: 'rank-diamond', crown: true }
];

export const DREAMS = [
  { id: 'doctor', icon: '🩺', m: 'دكتور المستقبل', f: 'دكتورة المستقبل' },
  { id: 'engineer', icon: '⚙️', m: 'مهندس المستقبل', f: 'مهندسة المستقبل' },
  { id: 'coder', icon: '💻', m: 'مبرمج المستقبل', f: 'مبرمجة المستقبل' },
  { id: 'pharmacist', icon: '🧪', m: 'صيدلي المستقبل', f: 'صيدلانية المستقبل' },
  { id: 'pilot', icon: '✈️', m: 'طيار المستقبل', f: 'طيّارة المستقبل' },
  { id: 'scientist', icon: '🔬', m: 'عالم المستقبل', f: 'عالمة المستقبل' },
  { id: 'judge', icon: '⚖️', m: 'مستشار المستقبل', f: 'مستشارة المستقبل' },
  { id: 'teacher', icon: '📚', m: 'أستاذ المستقبل', f: 'أستاذة المستقبل' },
  { id: 'maker', icon: '🛠️', m: 'صانع المستقبل', f: 'صانعة المستقبل' }
];

export const AVATAR_ICONS = [
  { emoji: '🩺', label: 'طب' },
  { emoji: '⚙️', label: 'هندسة' },
  { emoji: '💻', label: 'برمجة' },
  { emoji: '🧪', label: 'صيدلة' },
  { emoji: '✈️', label: 'طيران' },
  { emoji: '🔬', label: 'علوم' },
  { emoji: '⚖️', label: 'قانون' },
  { emoji: '📚', label: 'تعليم' },
  { emoji: '🦁', label: 'شجاع' },
  { emoji: '⚡', label: 'سريع' },
  { emoji: '🛠️', label: 'صانع' }
];

export const AVATAR_BGS = [
  { id: 'navy', label: 'كحلي', css: '#133152' },
  { id: 'emerald', label: 'زمردي', css: '#0b5d44' },
  { id: 'maroon', label: 'عنابي', css: '#6b1d2e' },
  { id: 'purple', label: 'بنفسجي', css: '#4c1d95' },
  { id: 'sky', label: 'سماوي', css: '#0369a1' },
  { id: 'amber', label: 'كهرماني', css: '#92400e' },
  { id: 'rose', label: 'وردي', css: '#9f1239' },
  { id: 'charcoal', label: 'فحمي', css: '#334155' }
];

const VALID_DREAM_IDS = new Set(DREAMS.map((d) => d.id));
const VALID_AVATAR_ICONS = new Set(AVATAR_ICONS.map((ic) => ic.emoji));
const VALID_AVATAR_BG_IDS = new Set(AVATAR_BGS.map((b) => b.id));

export function getGenderedLabel(item: { m?: string; f?: string } | null | undefined, gender?: string): string {
  if (!item) return '';
  return gender === 'female' ? (item.f ?? item.m ?? '') : (item.m ?? item.f ?? '');
}

export function getRankInfo(xp: unknown) {
  const score = Math.max(0, Number(xp) || 0);
  let cur = RANKS[0];
  let next: (typeof RANKS)[number] | null = null;
  for (let i = 0; i < RANKS.length; i++) {
    if (score >= RANKS[i].min) {
      cur = RANKS[i];
      next = RANKS[i + 1] ?? null;
    }
  }
  let pct = 100;
  let remaining = 0;
  if (next) {
    const span = next.min - cur.min;
    pct = span > 0 ? Math.max(0, Math.min(100, Math.round(((score - cur.min) / span) * 100))) : 100;
    remaining = Math.max(0, next.min - score);
  }
  return { cur, next, pct, remaining };
}

export function formatHonorDisplayName(fullName: unknown): string {
  const words = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'طالب';
  if (words.length === 1) return words[0];
  return `${words[0]} ${words[1].charAt(0)}.`;
}

export function getStudentInitials(fullName: unknown): string {
  const words = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'ط';
  if (words.length === 1) return words[0].charAt(0);
  return `${words[0].charAt(0)} ${words[1].charAt(0)}`;
}

export function computeAttemptXp(opts: {
  score?: unknown;
  maxScore?: unknown;
  cheatCount?: unknown;
  excusedCheat?: unknown;
  honorRevoked?: unknown;
  streakBefore?: unknown;
  teacherStar?: unknown;
}): number {
  const cheatCount = Math.max(0, Math.floor(Number(opts?.cheatCount) || 0));
  const excusedCheat = Boolean(opts?.excusedCheat);
  const honorRevoked = Boolean(opts?.honorRevoked);
  if (honorRevoked) return 0;
  if (cheatCount > 0 && !excusedCheat) return 0;

  const score = Math.max(0, Number(opts?.score) || 0);
  const maxScore = Number(opts?.maxScore) || 0;
  const pct = maxScore > 0 ? Math.min(100, Math.round((score / maxScore) * 100)) : 0;
  const streakBefore = Math.max(0, Math.floor(Number(opts?.streakBefore) || 0));
  const streakBonus = Math.min(50, streakBefore * 10);
  const starBonus = opts?.teacherStar ? 25 : 0;
  return pct + 30 + streakBonus + starBonus;
}

export function computeStudentGamification(attempts: any[] = [], nowMs = Date.now()) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const windowMs = 30 * 86_400_000;
  const list = Array.isArray(attempts) ? attempts : [];
  const confirmed = list.filter((a) => a && a.status === 'confirmed');
  const latestByExam = new Map<string, any>();

  for (let i = 0; i < confirmed.length; i++) {
    const att = confirmed[i];
    const exId = String(att.exam_id ?? att.exam?.id ?? att.attempt_id ?? att.id ?? i);
    const ts = Date.parse(att.confirmed_at ?? att.submitted_at ?? att.started_at ?? '') || 0;
    const prev = latestByExam.get(exId);
    if (!prev || ts >= prev._ts) {
      latestByExam.set(exId, { ...att, _ts: ts });
    }
  }

  const ordered = [...latestByExam.values()].sort((a, b) => a._ts - b._ts);
  let lifetimeXp = 0;
  let honorWindowXp = 0;
  let streak = 0;
  let prevPct: number | null = null;
  let cleanShieldActive = true;
  const badgesSet = new Set<string>();

  for (const att of ordered) {
    const score = Number(att.total_score ?? att.teacher_total_score ?? 0);
    const maxScore = Number(att.max_total_score) || 0;
    const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const cheatCount = Math.max(0, Math.floor(Number(att.cheat_exit_count) || 0));
    const excusedCheat = Boolean(att.excused_cheat);
    const honorRevoked = Boolean(att.honor_revoked);
    const teacherStar = Boolean(att.teacher_star);
    const isClean = (cheatCount === 0 || excusedCheat) && !honorRevoked;

    const earned = computeAttemptXp({
      score,
      maxScore,
      cheatCount,
      excusedCheat,
      honorRevoked,
      streakBefore: streak,
      teacherStar
    });

    if (isClean) {
      lifetimeXp += earned;
      if (att._ts > 0 && now - att._ts <= windowMs) {
        honorWindowXp += earned;
      }
      streak += 1;
      cleanShieldActive = true;
      badgesSet.add('clean');
      if (teacherStar) badgesSet.add('steps');
      if (streak >= 3) badgesSet.add('streak');
      if (prevPct !== null && pct - prevPct >= 15) badgesSet.add('jump');
    } else {
      streak = 0;
      cleanShieldActive = false;
    }
    prevPct = pct;
  }

  return {
    lifetimeXp,
    honorWindowXp,
    streak,
    cleanShieldActive,
    rank: getRankInfo(lifetimeXp),
    earnedBadges: [...badgesSet]
  };
}

export function sanitizeStudentProfilePatch(input: unknown): Record<string, string | boolean> {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const patch: Record<string, string | boolean> = {};
  if (src.gender === 'male' || src.gender === 'female') patch.gender = src.gender;
  if (typeof src.dream_id === 'string' && VALID_DREAM_IDS.has(src.dream_id)) patch.dream_id = src.dream_id;
  if (src.avatar_mode === 'initials' || src.avatar_mode === 'icon') patch.avatar_mode = src.avatar_mode;
  if (typeof src.avatar_icon === 'string' && VALID_AVATAR_ICONS.has(src.avatar_icon)) patch.avatar_icon = src.avatar_icon;
  if (typeof src.avatar_bg_id === 'string' && VALID_AVATAR_BG_IDS.has(src.avatar_bg_id)) patch.avatar_bg_id = src.avatar_bg_id;
  if (typeof src.hide_from_honor_board === 'boolean') patch.hide_from_honor_board = src.hide_from_honor_board;
  return patch;
}

export function validateStudentPhones(opts: {
  studentPhone?: unknown;
  guardianPhone?: unknown;
  usesGuardianPhone?: unknown;
}): { ok: boolean; studentPhone: string | null; guardianPhone: string | null; error: string } {
  const usesGuardian = opts?.usesGuardianPhone === true;
  const guardian = normalizeEgyptPhone(opts?.guardianPhone);
  if (!guardian) {
    return {
      ok: false,
      studentPhone: null,
      guardianPhone: null,
      error: 'اكتب رقم هاتف ولي الأمر المصري بشكل صحيح.'
    };
  }
  if (usesGuardian) {
    return { ok: true, studentPhone: guardian, guardianPhone: guardian, error: '' };
  }
  const student = normalizeEgyptPhone(opts?.studentPhone);
  if (!student) {
    return {
      ok: false,
      studentPhone: null,
      guardianPhone: guardian,
      error: 'اكتب رقم هاتف مصري صحيح.'
    };
  }
  if (student === guardian) {
    return {
      ok: false,
      studentPhone: student,
      guardianPhone: guardian,
      error: 'رقم ولي الأمر يجب أن يكون مختلفاً عن رقم الطالب.'
    };
  }
  return { ok: true, studentPhone: student, guardianPhone: guardian, error: '' };
}
