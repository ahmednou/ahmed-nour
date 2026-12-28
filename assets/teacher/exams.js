import { escapeHtml, normalizeExamShortCode, normalizeMaxCheatExits, classifyExamScheduleStatus } from '../core/exam-core.js?v=20261227a';
import { renderMathInlineHtml, renderModelAnswerBlocksHtml } from '../core/math-html.js?v=20261227a';
import { EGYPT_GRADES } from '../core/grades.js?v=20261227a';
import { openExamCalendarPicker, formatTriggerDateAr } from './calendar-picker.js?v=20261227a';

const el = (id) => document.getElementById(id);
let previewSeq = 0;

function canonicalGradeId(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const match = EGYPT_GRADES.find((g) => g.id === s || g.short === s || g.label === s);
  return match ? match.id : s;
}

function toLocalInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

async function openExamPreview(ex, supabase) {
  const seq = ++previewSeq;
  const box = el('exam-preview-box');
  box.classList.remove('hidden');
  box.innerHTML = '<p style="font-weight:800;font-size:0.9rem;">جاري تحميل معاينة النسخ الخمس...</p>';

  const { data: versions, error } = await supabase
    .from('exam_versions')
    .select('id, version_number, questions(*)')
    .eq('exam_id', ex.id)
    .order('version_number');

  if (seq !== previewSeq) return;

  if (error || !versions?.length) {
    box.innerHTML = `<p style="color:var(--rose);font-weight:800;">تعذر تحميل المعاينة: ${escapeHtml(error?.message || 'لا توجد نسخ')}</p>`;
    return;
  }

  let activeVer = versions[0].version_number;
  let showAnswers = true;

  const drawVersion = () => {
    const ver = versions.find((v) => v.version_number === activeVer) || versions[0];
    const qs = [...(ver.questions || [])].sort((a, b) => a.order_index - b.order_index);

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong style="font-size:0.95rem;">معاينة: ${escapeHtml(ex.title)}</strong>
        <button type="button" id="btn-close-preview" class="btn-secondary" style="padding:5px 10px;">إغلاق المعاينة ✕</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div id="preview-ver-tabs" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button type="button" id="btn-preview-with-ans" class="filter-pill${showAnswers ? ' active' : ''}">✅ مع نموذج الإجابة</button>
          <button type="button" id="btn-preview-qs-only" class="filter-pill${!showAnswers ? ' active' : ''}">📝 الأسئلة فقط</button>
        </div>
      </div>
      <div id="preview-q-list"></div>
    `;

    box.querySelector('#btn-close-preview').onclick = () => box.classList.add('hidden');
    box.querySelector('#btn-preview-with-ans').onclick = () => {
      showAnswers = true;
      drawVersion();
    };
    box.querySelector('#btn-preview-qs-only').onclick = () => {
      showAnswers = false;
      drawVersion();
    };
    const tabs = box.querySelector('#preview-ver-tabs');
    for (const v of versions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab-btn${v.version_number === activeVer ? ' active' : ''}`;
      b.textContent = `نسخة ${v.version_number}`;
      b.onclick = () => {
        activeVer = v.version_number;
        drawVersion();
      };
      tabs.appendChild(b);
    }

    const list = box.querySelector('#preview-q-list');
    for (const q of qs) {
      const card = document.createElement('div');
      card.style.cssText = 'border:1px solid var(--slate-200);border-radius:8px;padding:10px;margin-bottom:10px;background:#fff;';
      const choicesHtml = Array.isArray(q.choices)
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${q.choices
            .map((c) => {
              const isRight = showAnswers && c === q.correct_answer;
              return `<span class="badge ${isRight ? 'badge-ok' : ''}" style="${isRight ? '' : 'background:var(--slate-100);color:var(--slate-800);'}">${renderMathInlineHtml(c)}${isRight ? ' ✓' : ''}</span>`;
            })
            .join('')}</div>`
        : '';
      const tplHtml = Array.isArray(q.answer_template)
        ? `<div style="margin-top:6px;font-size:0.84rem;"><strong>قالب الإجابة:</strong> ${q.answer_template
            .map((p) => (p.type === 'text' ? escapeHtml(p.val) : `[ ${escapeHtml(p.placeholder || p.id)} ]`))
            .join(' ')}</div>`
        : '';

      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <strong>سؤال ${escapeHtml(q.order_index)}</strong>
          <span class="badge badge-warn">${escapeHtml(q.max_points)} درجات</span>
        </div>
        <div style="font-size:0.95rem;font-weight:700;line-height:1.8;">${renderMathInlineHtml(q.prompt_text)}</div>
        ${q.diagram_url ? `<img src="${escapeHtml(q.diagram_url)}" loading="lazy" alt="رسمة السؤال" style="max-width:260px;max-height:180px;margin-top:6px;border:1px solid var(--slate-200);border-radius:6px;display:block;">` : ''}
        ${choicesHtml}
        ${tplHtml}
        ${showAnswers && q.reference_steps ? `<div style="margin-top:8px;">${renderModelAnswerBlocksHtml(q.correct_answer, q.reference_steps)}</div>` : ''}
      `;
      list.appendChild(card);
    }
  };

  drawVersion();
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function renderExams(state, { getSupabase, refreshAll }) {
  const wrap = el('exams-list');
  wrap.innerHTML = '';

  const q = (el('exam-search')?.value || '').trim().toLowerCase();
  const gradeFilter = el('exam-grade-filter')?.dataset?.value || '';
  const statusFilter = el('exam-status-filter')?.value || 'all';

  const allExams = state.exams ?? [];
  const filteredExams = allExams.filter((ex) => {
    const sc = normalizeExamShortCode(ex.short_code) || '';
    const matchText = !q || String(ex.title || '').toLowerCase().includes(q) || sc.includes(q);
    const matchGrade = !gradeFilter || canonicalGradeId(ex.grade_level) === gradeFilter;
    const schedStatus = classifyExamScheduleStatus(ex);
    const matchStatus = statusFilter === 'all' || schedStatus === statusFilter;
    return matchText && matchGrade && matchStatus;
  });

  const countEl = el('exam-count');
  if (countEl) countEl.textContent = `المعروض: ${filteredExams.length} من ${allExams.length}`;

  if (filteredExams.length === 0) {
    wrap.innerHTML = '<div class="empty-state-box">لا توجد امتحانات مطابقة للبحث أو الفلاتر المختارة.</div>';
    return;
  }

  const baseDir = window.location.pathname.replace(/\/(?:t\/?|teacher\.html)$/, '/');
  for (const ex of filteredExams) {
    const card = document.createElement('div');
    card.style.cssText = 'border:1.5px solid var(--slate-200);border-radius:10px;padding:12px;margin-bottom:12px;background:#fff;';
    const shortCode = normalizeExamShortCode(ex.short_code);
    const legacyExamUrl = `${window.location.origin}${baseDir}exam.html?exam=${encodeURIComponent(ex.id)}`;
    const shortExamUrl = shortCode ? `${window.location.origin}${baseDir}e/?c=${encodeURIComponent(shortCode)}` : '';
    const examUrl = shortExamUrl || legacyExamUrl;
    const schedStatus = classifyExamScheduleStatus(ex);
    const statusBadgeHtml =
      schedStatus === 'live'
        ? '<span class="badge badge-ok">🟢 مفتوح الآن</span>'
        : schedStatus === 'scheduled'
          ? '<span class="badge badge-info">📅 مجدول</span>'
          : schedStatus === 'closed'
            ? '<span class="badge badge-danger">🔒 منتهي</span>'
            : '<span class="badge badge-warn">📝 مسودة (معلّق)</span>';
    const openLocalVal = toLocalInputValue(ex.open_at);
    const closeLocalVal = toLocalInputValue(ex.close_at);
    const openDisp = formatTriggerDateAr(openLocalVal);
    const closeDisp = formatTriggerDateAr(closeLocalVal);
    const gradeMeta = EGYPT_GRADES.find((g) => g.id === canonicalGradeId(ex.grade_level));
    const calcAllowed = Boolean(ex.allow_calculator);
    const calcBadgeHtml = calcAllowed
      ? '<span class="badge badge-ok">🧮 آلة حاسبة: مسموحة</span>'
      : '<span class="badge" style="background:var(--slate-100);color:var(--slate-700);">🚫 بدون آلة</span>';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:flex-start;">
        <div>
          <strong style="font-size:0.96rem;">${escapeHtml(ex.title)}</strong>
          <div style="font-size:0.8rem;color:var(--slate-600);margin-top:2px;">
            ${escapeHtml(ex.grade_level || '')} • المدة: <strong>${escapeHtml(ex.duration_minutes)} دقيقة</strong>
            • حد الخروج: <strong>${Number(ex.max_cheat_exits) > 0 ? `${escapeHtml(ex.max_cheat_exits)} مخالفات` : 'تحذير فقط'}</strong>
            ${shortCode ? ` • كود: <span class="badge badge-info math-ltr">e/?c=${escapeHtml(shortCode)}</span>` : ''}
          </div>
          <div style="font-size:0.78rem;color:var(--slate-700);margin-top:4px;">
            يفتح: ${escapeHtml(new Date(ex.open_at).toLocaleString('ar-EG'))}<br>
            يُغلق: ${escapeHtml(new Date(ex.close_at).toLocaleString('ar-EG'))}
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          ${calcBadgeHtml}
          ${statusBadgeHtml}
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
        <button type="button" class="btn-secondary edit-time" style="padding:6px 10px;">⏰ تعديل الوقت والجدولة</button>
        <button type="button" class="btn-secondary preview-exam" style="padding:6px 10px;">👁️ معاينة الأسئلة (٥ نسخ)</button>
        <a href="${escapeHtml(examUrl)}&teacher_preview=1" target="_blank" rel="noopener" class="btn-secondary" style="padding:6px 10px;text-decoration:none;display:inline-block;">🔗 فتح كطالب</a>
        <button type="button" class="btn-secondary copy-link" style="padding:6px 10px;">${shortCode ? 'نسخ الرابط المختصر' : 'نسخ الرابط'}</button>
        <button type="button" class="btn-secondary toggle-pub" style="padding:6px 10px;">${ex.is_published ? 'تحويل لمسودة (معلّق)' : 'نشر / جدولة'}</button>
        <button type="button" class="btn-danger del-photos" style="padding:6px 10px;">🗑️ حذف صور الامتحان</button>
      </div>

      <div class="edit-time-panel hidden" style="margin-top:10px;padding:10px;background:var(--slate-100);border-radius:8px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;">
          <div>
            <label class="field-label" style="margin-top:0;">مدة الامتحان (بالدقائق)</label>
            <input type="number" min="5" max="300" class="exam-input math-ltr inp-dur" value="${escapeHtml(ex.duration_minutes)}">
          </div>
          <div>
            <label class="field-label" style="margin-top:0;">حد مخالفات التسليم التلقائي (0 = إيقاف)</label>
            <input type="number" min="0" max="20" class="exam-input math-ltr inp-max-exits" value="${escapeHtml(ex.max_cheat_exits ?? 0)}">
          </div>
          <div>
            <label class="field-label" style="margin-top:0;">كود مختصر للرابط (اختياري)</label>
            <input type="text" class="exam-input math-ltr inp-short-code" placeholder="مثال: 3s" value="${escapeHtml(ex.short_code || '')}">
          </div>
          <div>
            <label class="field-label" style="margin-top:0;">موعد الفتح</label>
            <input type="hidden" class="inp-open" value="${escapeHtml(openLocalVal)}">
            <button type="button" class="dt-trigger kind-open btn-pick-open">
              <span class="dt-trigger-main">
                <span class="dt-trigger-date open-date-txt">${escapeHtml(openDisp.dateLabel)}</span>
                <span class="dt-trigger-time math-ltr open-time-txt">${escapeHtml(openDisp.timeLabel)}</span>
              </span>
              <span class="dt-trigger-icon" aria-hidden="true">📅</span>
            </button>
          </div>
          <div>
            <label class="field-label" style="margin-top:0;">موعد الإغلاق النهائي</label>
            <input type="hidden" class="inp-close" value="${escapeHtml(closeLocalVal)}">
            <button type="button" class="dt-trigger kind-close btn-pick-close">
              <span class="dt-trigger-main">
                <span class="dt-trigger-date close-date-txt">${escapeHtml(closeDisp.dateLabel)}</span>
                <span class="dt-trigger-time math-ltr close-time-txt">${escapeHtml(closeDisp.timeLabel)}</span>
              </span>
              <span class="dt-trigger-icon" aria-hidden="true">🔒</span>
            </button>
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:10px;min-height:44px;margin-top:8px;padding:6px 10px;background:#fff;border:1px solid var(--slate-200);border-radius:8px;cursor:pointer;font-size:0.86rem;font-weight:800;color:var(--slate-800);">
          <input type="checkbox" class="inp-allow-calc" style="width:18px;height:18px;flex:0 0 auto;"${calcAllowed ? ' checked' : ''}>
          <span>السماح بالآلة الحاسبة العلمية (<span dir="ltr" style="unicode-bidi:isolate;">991 ES</span>) أثناء الامتحان</span>
        </label>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center;">
          <button type="button" class="btn-primary save-time" style="width:auto;padding:8px 14px;">حفظ التعديلات ✓</button>
          <button type="button" class="btn-secondary save-schedule-pub" style="padding:8px 12px;border-color:var(--bp-cobalt,#1d4ed8);color:var(--bp-cobalt,#1d4ed8);">📅 حفظ وجدولة (نشر في الموعد)</button>
          <button type="button" class="btn-secondary save-draft-btn" style="padding:8px 12px;">📝 حفظ كمسودة (معلّق)</button>
          <span class="time-msg" style="font-size:0.82rem;font-weight:800;"></span>
        </div>
      </div>
    `;

    const supabase = getSupabase();
    const panel = card.querySelector('.edit-time-panel');
    card.querySelector('.edit-time').onclick = () => panel.classList.toggle('hidden');

    const openPickerFor = (initialTarget) => {
      const inpOpen = card.querySelector('.inp-open');
      const inpClose = card.querySelector('.inp-close');
      const durVal = Number(card.querySelector('.inp-dur')?.value) || Number(ex.duration_minutes) || 0;
      openExamCalendarPicker({
        exam: ex,
        allExams,
        openValue: inpOpen.value,
        closeValue: inpClose.value,
        initialTarget,
        durationMinutes: durVal,
        gradeKey: gradeMeta ? gradeMeta.id : canonicalGradeId(ex.grade_level),
        gradeLabel: gradeMeta ? gradeMeta.label : (ex.grade_level || ''),
        gradeShort: gradeMeta ? gradeMeta.short : (ex.grade_level || ''),
        canonicalGradeFn: canonicalGradeId,
        onConfirm: ({ openValue, closeValue }) => {
          inpOpen.value = openValue;
          inpClose.value = closeValue;
          const nextOpen = formatTriggerDateAr(openValue);
          const nextClose = formatTriggerDateAr(closeValue);
          card.querySelector('.open-date-txt').textContent = nextOpen.dateLabel;
          card.querySelector('.open-time-txt').textContent = nextOpen.timeLabel;
          card.querySelector('.close-date-txt').textContent = nextClose.dateLabel;
          card.querySelector('.close-time-txt').textContent = nextClose.timeLabel;
        }
      });
    };
    card.querySelector('.btn-pick-open').onclick = () => openPickerFor('open');
    card.querySelector('.btn-pick-close').onclick = () => openPickerFor('close');
    const saveTimeBtn = card.querySelector('.save-time');
    const saveSchedulePubBtn = card.querySelector('.save-schedule-pub');
    const saveDraftBtn = card.querySelector('.save-draft-btn');

    const persistExamSettings = async (forcedPublished, triggerBtn) => {
      if (triggerBtn.disabled) return;
      const msg = card.querySelector('.time-msg');
      const dur = Number(card.querySelector('.inp-dur').value);
      const maxExitsVal = normalizeMaxCheatExits(card.querySelector('.inp-max-exits')?.value);
      const rawCode = card.querySelector('.inp-short-code').value.trim();
      const shortCodeVal = rawCode ? normalizeExamShortCode(rawCode) : null;
      const openVal = card.querySelector('.inp-open').value;
      const closeVal = card.querySelector('.inp-close').value;
      if (rawCode && !shortCodeVal) {
        msg.style.color = 'var(--rose)';
        msg.textContent = 'الكود المختصر يجب أن يكون حروفاً وأرقاماً إنجليزية فقط (2 إلى 16 حرفاً، مثل 3s).';
        return;
      }
      if (!dur || dur < 1 || !openVal || !closeVal || Date.parse(closeVal) <= Date.parse(openVal)) {
        msg.style.color = 'var(--rose)';
        msg.textContent = 'تأكد أن وقت الإغلاق بعد وقت الفتح وأن المدة صحيحة.';
        return;
      }
      saveTimeBtn.disabled = true;
      saveSchedulePubBtn.disabled = true;
      saveDraftBtn.disabled = true;
      try {
        const updatePayload = {
          duration_minutes: dur,
          max_cheat_exits: maxExitsVal,
          allow_calculator: Boolean(card.querySelector('.inp-allow-calc')?.checked),
          short_code: shortCodeVal,
          open_at: new Date(openVal).toISOString(),
          close_at: new Date(closeVal).toISOString()
        };
        if (typeof forcedPublished === 'boolean') {
          updatePayload.is_published = forcedPublished;
        }
        const { error } = await supabase
          .from('exams')
          .update(updatePayload)
          .eq('id', ex.id);
        if (error) {
          msg.style.color = 'var(--rose)';
          msg.textContent = error.code === '23505'
            ? 'هذا الكود المختصر مستخدم في امتحان آخر.'
            : error.message;
          return;
        }
        await refreshAll();
      } finally {
        saveTimeBtn.disabled = false;
        saveSchedulePubBtn.disabled = false;
        saveDraftBtn.disabled = false;
      }
    };

    saveTimeBtn.onclick = () => persistExamSettings(null, saveTimeBtn);
    saveSchedulePubBtn.onclick = () => persistExamSettings(true, saveSchedulePubBtn);
    saveDraftBtn.onclick = () => persistExamSettings(false, saveDraftBtn);

    card.querySelector('.preview-exam').onclick = () => openExamPreview(ex, supabase);
    const copyBtn = card.querySelector('.copy-link');
    copyBtn.onclick = async () => {
      await navigator.clipboard?.writeText(examUrl);
      const orig = copyBtn.textContent;
      copyBtn.textContent = 'تم النسخ ✓';
      setTimeout(() => { copyBtn.textContent = orig; }, 1500);
    };
    const togglePubBtn = card.querySelector('.toggle-pub');
    togglePubBtn.onclick = async () => {
      if (togglePubBtn.disabled) return;
      togglePubBtn.disabled = true;
      try {
        const { error } = await supabase
          .from('exams')
          .update({ is_published: !ex.is_published })
          .eq('id', ex.id);
        if (error) return alert(`تعذر تحديث الحالة: ${error.message}`);
        await refreshAll();
      } finally {
        togglePubBtn.disabled = false;
      }
    };
    const delPhotosBtn = card.querySelector('.del-photos');
    delPhotosBtn.onclick = async () => {
      if (delPhotosBtn.disabled) return;
      if (!confirm(`حذف جميع صور الحل المرفوعة لامتحان "${ex.title}" نهائياً لتوفير المساحة؟ الدرجات والسجلات ستبقى محفوظة.`)) return;
      delPhotosBtn.disabled = true;
      try {
        const { data, error } = await supabase.functions.invoke('teacher-cleanup-photos', {
          body: { exam_id: ex.id }
        });
        alert(error ? `فشل الحذف: ${error.message}` : `تم حذف ${data.deleted_count} صورة بنجاح.`);
      } finally {
        delPhotosBtn.disabled = false;
      }
    };
    wrap.appendChild(card);
  }
}

export function wireExamEvents(state, ctx) {
  const { getSupabase, refreshAll } = ctx;
  const gWrap = el('exam-grade-filter');
  if (gWrap) {
    gWrap.dataset.value = '';
    gWrap.innerHTML = '';
    const setSelected = (val) => {
      gWrap.dataset.value = val;
      gWrap.querySelectorAll('.grade-chip').forEach((btn) => {
        const isActive = (btn.dataset.grade || '') === val;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    };
    const makeChip = (id, shortText, fullLabel, cls) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `grade-chip ${cls}` + (id === '' ? ' active' : '');
      btn.dataset.grade = id;
      btn.title = fullLabel;
      btn.textContent = shortText;
      btn.setAttribute('aria-pressed', id === '' ? 'true' : 'false');
      btn.onclick = () => {
        const nextVal = id && gWrap.dataset.value === id ? '' : id;
        setSelected(nextVal);
        renderExams(state, ctx);
      };
      return btn;
    };
    gWrap.appendChild(makeChip('', 'الكل', 'جميع الصفوف', 'all'));
    const stages = [
      { key: 'primary', label: 'ابتدائي' },
      { key: 'prep', label: 'إعدادي' },
      { key: 'secondary', label: 'ثانوي' }
    ];
    for (const st of stages) {
      const divider = document.createElement('div');
      divider.className = 'grade-stage-divider';
      gWrap.appendChild(divider);
      const group = document.createElement('div');
      group.className = 'grade-stage-group';
      const tag = document.createElement('span');
      tag.className = 'grade-stage-tag';
      tag.textContent = st.label;
      group.appendChild(tag);
      for (const g of EGYPT_GRADES.filter((x) => x.stage === st.key)) {
        group.appendChild(makeChip(g.id, g.short, g.label, st.key));
      }
      gWrap.appendChild(group);
    }
  }
  if (el('exam-search')) el('exam-search').oninput = () => renderExams(state, ctx);
  if (el('exam-status-filter')) el('exam-status-filter').onchange = () => renderExams(state, ctx);

  el('btn-toggle-import').onclick = () => el('import-box').classList.toggle('hidden');

  const importBtn = el('btn-do-import');
  importBtn.onclick = async () => {
    if (importBtn.disabled) return;
    importBtn.disabled = true;
    try {
      const supabase = getSupabase();
      const pkg = JSON.parse(el('import-json').value);
      const { data: ex, error } = await supabase.from('exams').insert(pkg.exam).select('*').single();
      if (error) throw error;
      for (const v of pkg.versions || []) {
        const { data: ver, error: vErr } = await supabase
          .from('exam_versions')
          .insert({ exam_id: ex.id, version_number: v.version_number })
          .select('*')
          .single();
        if (vErr) throw vErr;
        const qRows = (v.questions || []).map((q) => ({ ...q, exam_version_id: ver.id }));
        if (qRows.length) {
          const { error: qErr } = await supabase.from('questions').insert(qRows);
          if (qErr) throw qErr;
        }
      }
      el('import-box').classList.add('hidden');
      el('import-json').value = '';
      await refreshAll();
    } catch (err) {
      alert(`خطأ في استيراد الامتحان: ${err.message}`);
    } finally {
      importBtn.disabled = false;
    }
  };
}
