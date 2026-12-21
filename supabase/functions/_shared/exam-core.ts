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
