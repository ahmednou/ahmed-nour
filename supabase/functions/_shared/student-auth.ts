import { normalizeEgyptPhone, validateStudentPin } from './exam-core.ts';

export type VerifiedStudent = {
  id: string;
  full_name: string;
  student_phone: string;
  guardian_phone: string;
  grade_level: string;
};

export async function verifyStudentCredentials(
  admin: any,
  rawPhone: unknown,
  rawPin: unknown
): Promise<
  | { ok: true; student: VerifiedStudent; phone: string; pin: string }
  | { ok: false; status: number; error: string }
> {
  const phone = normalizeEgyptPhone(rawPhone);
  if (!phone) {
    return { ok: false, status: 400, error: 'اكتب رقم هاتف مصري صحيح.' };
  }

  const pinCheck = validateStudentPin(rawPin);
  if (!pinCheck.ok) {
    return { ok: false, status: 400, error: pinCheck.error };
  }

  const { data: found } = await admin
    .from('students')
    .select('id, full_name, student_phone, guardian_phone, grade_level, pin_code, pin_failed_attempts, pin_locked_until')
    .eq('student_phone', phone)
    .maybeSingle();

  if (!found) {
    return { ok: false, status: 401, error: 'رقم الهاتف أو الكود السري (PIN) غير صحيح.' };
  }

  if (found.pin_locked_until && Date.parse(found.pin_locked_until) > Date.now()) {
    return {
      ok: false,
      status: 429,
      error: 'تم إيقاف المحاولة مؤقتاً لمدة ٥ دقائق بسبب تكرار الكود الخطأ.'
    };
  }

  if (found.pin_code !== pinCheck.pin) {
    const nextFails = (found.pin_failed_attempts ?? 0) + 1;
    const lockUntil = nextFails >= 5 ? new Date(Date.now() + 5 * 60_000).toISOString() : null;
    await admin
      .from('students')
      .update({ pin_failed_attempts: nextFails, pin_locked_until: lockUntil })
      .eq('id', found.id);
    return { ok: false, status: 401, error: 'رقم الهاتف أو الكود السري (PIN) غير صحيح.' };
  }

  if ((found.pin_failed_attempts ?? 0) > 0 || found.pin_locked_until) {
    await admin
      .from('students')
      .update({ pin_failed_attempts: 0, pin_locked_until: null })
      .eq('id', found.id);
  }

  return {
    ok: true,
    phone,
    pin: pinCheck.pin,
    student: {
      id: found.id,
      full_name: found.full_name,
      student_phone: found.student_phone,
      guardian_phone: found.guardian_phone,
      grade_level: found.grade_level ?? ''
    }
  };
}
