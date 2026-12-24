import { escapeHtml, validateApiKeyFormInput } from '../core/exam-core.js?v=20261224a';

const el = (id) => document.getElementById(id);
let keysLoadSeq = 0;

async function callKeysFn(supabase, body) {
  const { data, error } = await supabase.functions.invoke('teacher-api-keys', { body });
  if (error) {
    let msg = error.message || 'تعذر الاتصال بخدمة المفاتيح.';
    try {
      const ctx = await error.context?.json?.();
      if (ctx?.error) msg = ctx.error;
    } catch {
      // ignore parse fallback
    }
    throw new Error(msg);
  }
  return data;
}

export function renderApiKeysPanel(state, ctx) {
  const wrap = el('keys-list');
  const modelEl = el('keys-model-name');
  const dayEl = el('keys-usage-day');
  const summaryEl = el('keys-active-summary');
  if (!wrap) return;

  const keysData = state.apiKeysData || { model: 'gemini-4-hydrogen', usage_day: '', keys: [] };
  if (modelEl) modelEl.textContent = keysData.model || 'gemini-4-hydrogen';
  if (dayEl) dayEl.textContent = keysData.usage_day || '-';

  const list = keysData.keys || [];
  const activeKey = list.find((k) => k.is_active);
  if (summaryEl) {
    summaryEl.textContent = activeKey
      ? `المفتاح النشط: ${activeKey.label} (${activeKey.used_today}/${activeKey.daily_limit})`
      : 'لا يوجد مفتاح محفوظ بعد';
  }

  wrap.innerHTML = '';
  if (list.length === 0) {
    wrap.innerHTML = '<p style="color:var(--slate-600);font-size:0.9rem;">لا توجد مفاتيح محفوظة في قاعدة البيانات. أضف مفتاحاً أعلاه ليبدأ التتبع والتبديل التلقائي.</p>';
    return;
  }

  const supabase = ctx.getSupabase();
  for (const k of list) {
    const limit = Math.max(1, Number(k.daily_limit) || 20);
    const used = Math.max(0, Number(k.used_today) || 0);
    const rem = Math.max(0, limit - used);
    const pct = Math.min(100, Math.round((used / limit) * 100));
    const fillCls = pct >= 100 ? 'full' : pct >= 75 ? 'warn' : '';
    const isDisabled = String(k.last_error || '').startsWith('⛔');
    const cardCls = k.is_active ? 'active-key' : (rem === 0 || isDisabled) ? 'exhausted-key' : '';

    const card = document.createElement('div');
    card.className = `key-card ${cardCls}`;
    card.innerHTML = `
      <div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <strong style="font-size:1rem;">${escapeHtml(k.label)}</strong>
          ${k.is_active ? '<span class="badge badge-ok">مفعّل للتصحيح ✓</span>' : ''}
          ${isDisabled ? '<span class="badge badge-danger">مفتاح معطّل / مسرّب</span>' : rem === 0 ? '<span class="badge badge-danger">انتهت الحصة اليومية</span>' : ''}
        </div>
        <div style="font-size:0.84rem;color:var(--slate-600);margin-top:4px;">
          المفتاح: <code class="math-ltr">${escapeHtml(k.key_hint)}</code> • أضافه: <span class="math-ltr">${escapeHtml(k.added_by_email)}</span>
        </div>
        ${k.last_error ? `<div style="font-size:0.78rem;color:var(--rose);margin-top:4px;">آخر تنبيه: ${escapeHtml(k.last_error)}</div>` : ''}
      </div>

      <div class="usage-wrap">
        <div class="usage-head">
          <span>المستخدم اليوم</span>
          <span class="math-ltr">${used} / ${limit} (متبقي ${rem})</span>
        </div>
        <div class="usage-track">
          <div class="usage-fill ${fillCls}" style="width:${pct}%"></div>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${
          k.is_active
            ? '<button type="button" class="btn-secondary" disabled style="opacity:0.65;">نشط الآن</button>'
            : '<button type="button" class="btn-primary activate-key-btn" style="padding:7px 14px;">تفعيل هذا المفتاح</button>'
        }
        <button type="button" class="btn-secondary reset-key-btn" style="padding:7px 12px;">🔄 تصفير</button>
        <button type="button" class="btn-danger delete-key-btn" style="padding:7px 12px;">🗑️ حذف</button>
      </div>
    `;

    const actBtn = card.querySelector('.activate-key-btn');
    if (actBtn) {
      actBtn.onclick = async () => {
        actBtn.disabled = true;
        try {
          state.apiKeysData = await callKeysFn(supabase, { action: 'activate', id: k.id });
          renderApiKeysPanel(state, ctx);
        } catch (err) {
          alert(err.message);
          actBtn.disabled = false;
        }
      };
    }

    const resetBtn = card.querySelector('.reset-key-btn');
    resetBtn.onclick = async () => {
      if (resetBtn.disabled) return;
      resetBtn.disabled = true;
      try {
        state.apiKeysData = await callKeysFn(supabase, { action: 'reset', id: k.id });
        renderApiKeysPanel(state, ctx);
      } catch (err) {
        alert(err.message);
        resetBtn.disabled = false;
      }
    };

    const deleteBtn = card.querySelector('.delete-key-btn');
    deleteBtn.onclick = async () => {
      if (deleteBtn.disabled) return;
      if (!confirm(`هل تريد حذف المفتاح "${k.label}"؟`)) return;
      deleteBtn.disabled = true;
      try {
        state.apiKeysData = await callKeysFn(supabase, { action: 'delete', id: k.id });
        renderApiKeysPanel(state, ctx);
      } catch (err) {
        alert(err.message);
        deleteBtn.disabled = false;
      }
    };

    wrap.appendChild(card);
  }
}

export async function loadApiKeysPanel(state, ctx) {
  const supabase = ctx.getSupabase();
  if (!supabase) return;
  const seq = ++keysLoadSeq;
  try {
    const data = await callKeysFn(supabase, { action: 'list' });
    if (seq !== keysLoadSeq) return;
    state.apiKeysData = data;
    renderApiKeysPanel(state, ctx);
  } catch (err) {
    if (seq !== keysLoadSeq) return;
    const msgEl = el('keys-msg');
    if (msgEl) {
      msgEl.style.color = 'var(--rose)';
      msgEl.textContent = err.message;
    }
  }
}

export function wireApiKeyEvents(state, ctx) {
  const addBtn = el('btn-add-key');
  const refreshBtn = el('btn-refresh-keys');
  const visBtn = el('btn-toggle-key-vis');
  if (visBtn) {
    visBtn.onclick = () => {
      const inp = el('key-secret');
      if (!inp) return;
      const masked = inp.classList.toggle('key-secret-masked');
      visBtn.textContent = masked ? '👁️' : '🙈';
    };
  }
  if (refreshBtn) {
    refreshBtn.onclick = async () => {
      if (refreshBtn.disabled) return;
      refreshBtn.disabled = true;
      try {
        await loadApiKeysPanel(state, ctx);
      } finally {
        refreshBtn.disabled = false;
      }
    };
  }
  if (addBtn) {
    addBtn.onclick = async () => {
      const msgEl = el('keys-msg');
      msgEl.textContent = '';
      const check = validateApiKeyFormInput(
        el('key-label').value,
        el('key-secret').value,
        el('key-limit').value
      );
      if (!check.ok) {
        msgEl.style.color = 'var(--rose)';
        msgEl.textContent = check.error;
        return;
      }
      addBtn.disabled = true;
      try {
        state.apiKeysData = await callKeysFn(ctx.getSupabase(), {
          action: 'add',
          label: check.label,
          api_key: check.apiKey,
          daily_limit: check.dailyLimit
        });
        el('key-label').value = '';
        el('key-secret').value = '';
        msgEl.style.color = 'var(--success-dark)';
        msgEl.textContent = 'تم حفظ المفتاح بأمان على السيرفر.';
        renderApiKeysPanel(state, ctx);
      } catch (err) {
        msgEl.style.color = 'var(--rose)';
        msgEl.textContent = err.message;
      } finally {
        addBtn.disabled = false;
      }
    };
  }
}
