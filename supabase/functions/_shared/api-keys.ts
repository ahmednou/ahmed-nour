export type ApiKeyCandidate = {
  id: string | null;
  label: string;
  apiKey: string;
  dailyLimit: number;
  usedToday: number;
};

export function getPacificDayKey(now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  } catch {
    return new Date(now.getTime() - 8 * 3600_000).toISOString().slice(0, 10);
  }
}

export function maskApiKey(rawKey: unknown): string {
  const k = String(rawKey ?? '').trim();
  if (k.length < 12) return '••••';
  return `${k.slice(0, 6)}•••${k.slice(-4)}`;
}

export function isPermanentlyDisabledKeyError(lastError: unknown): boolean {
  return String(lastError ?? '').startsWith('⛔');
}

export async function listNormalizedTeacherKeys(admin: any, today: string) {
  const { data: rows, error } = await admin
    .from('teacher_api_keys')
    .select('*')
    .order('is_active', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw error;

  const list = rows ?? [];
  const staleIds = list
    .filter(
      (r: any) =>
        r.usage_day !== today &&
        !isPermanentlyDisabledKeyError(r.last_error) &&
        (r.used_today > 0 || r.last_error)
    )
    .map((r: any) => r.id);
  if (staleIds.length > 0) {
    await admin
      .from('teacher_api_keys')
      .update({ used_today: 0, usage_day: today, last_error: '' })
      .in('id', staleIds);
  }

  return list.map((r: any) => {
    if (isPermanentlyDisabledKeyError(r.last_error)) {
      return {
        ...r,
        used_today: Number(r.used_today ?? 0),
        usage_day: r.usage_day || today,
        last_error: String(r.last_error ?? '')
      };
    }
    const isSameDay = r.usage_day === today;
    return {
      ...r,
      used_today: isSameDay ? Number(r.used_today ?? 0) : 0,
      usage_day: today,
      last_error: isSameDay ? r.last_error ?? '' : ''
    };
  });
}

export async function pickAvailableGeminiKeys(
  admin: any,
  envFallbackKey?: string | null
): Promise<ApiKeyCandidate[]> {
  const today = getPacificDayKey();
  const rows = await listNormalizedTeacherKeys(admin, today);
  const available: ApiKeyCandidate[] = [];
  const seenKeys = new Set<string>();
  const allDbKeys = new Set<string>();

  for (const r of rows) {
    if (r.api_key) allDbKeys.add(r.api_key);
    const used = Number(r.used_today ?? 0);
    const limit = Number(r.daily_limit ?? 20);
    if (
      !isPermanentlyDisabledKeyError(r.last_error) &&
      used < limit &&
      r.api_key &&
      !seenKeys.has(r.api_key)
    ) {
      seenKeys.add(r.api_key);
      available.push({
        id: r.id,
        label: r.label,
        apiKey: r.api_key,
        dailyLimit: limit,
        usedToday: used
      });
    }
  }

  const fb = String(envFallbackKey ?? '').trim();
  if (fb && !allDbKeys.has(fb)) {
    available.push({
      id: null,
      label: 'ENV',
      apiKey: fb,
      dailyLimit: 9999,
      usedToday: 0
    });
  }

  return available;
}

export async function recordGeminiKeyUsage(admin: any, candidate: ApiKeyCandidate, today: string) {
  if (!candidate.id) return;
  const nextUsed = candidate.usedToday + 1;
  candidate.usedToday = nextUsed;
  await admin
    .from('teacher_api_keys')
    .update({ used_today: nextUsed, usage_day: today, last_error: '' })
    .eq('id', candidate.id);
}

export async function markGeminiKeyExhaustedAndRollover(
  admin: any,
  exhausted: ApiKeyCandidate,
  nextCandidate: ApiKeyCandidate | undefined,
  today: string,
  errMsg: string,
  disablePermanently = false
) {
  if (exhausted.id) {
    const storedErr = disablePermanently
      ? `⛔ ${errMsg}`.slice(0, 180)
      : errMsg.slice(0, 180);
    await admin
      .from('teacher_api_keys')
      .update({
        used_today: exhausted.dailyLimit,
        usage_day: today,
        is_active: false,
        last_error: storedErr
      })
      .eq('id', exhausted.id);
  }
  if (nextCandidate?.id) {
    await admin.from('teacher_api_keys').update({ is_active: true }).eq('id', nextCandidate.id);
  }
}
