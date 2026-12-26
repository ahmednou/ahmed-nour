import {
  escapeHtml,
  toAsciiDigits,
  buildMonthGridCells,
  buildExamCalendarMarkers,
  listMonthScheduledExams,
  evaluateExamWindow
} from '../core/exam-core.js?v=20261226n';

const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const WEEKDAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const TIME_PRESETS = ['09:00', '14:00', '18:00', '20:00', '23:59'];

const pad2 = (n) => String(Number(n) || 0).padStart(2, '0');
const makeDateKey = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const makeDayNum = (y, m, d) => y * 10000 + (m + 1) * 100 + d;

function parseLocalValue(str, fallbackDate) {
  const dt = str ? new Date(str) : null;
  const src = dt && Number.isFinite(dt.getTime()) ? dt : (fallbackDate || new Date());
  return {
    y: src.getFullYear(),
    m: src.getMonth(),
    d: src.getDate(),
    hh: src.getHours(),
    mm: src.getMinutes()
  };
}

function toLocalValueStr(p) {
  return `${p.y}-${pad2(p.m + 1)}-${pad2(p.d)}T${pad2(p.hh)}:${pad2(p.mm)}`;
}

function formatDateKeyAr(dateKey) {
  if (!dateKey) return '—';
  const parts = String(dateKey).split('-');
  if (parts.length !== 3) return dateKey;
  const mIdx = Number(parts[1]) - 1;
  const dayNum = Number(parts[2]);
  return `${dayNum} ${MONTHS_AR[mIdx] || parts[1]}`;
}

export function formatTriggerDateAr(localValue) {
  if (!localValue) {
    return { dateLabel: 'اختر التاريخ', timeLabel: '--:--' };
  }
  const p = parseLocalValue(localValue);
  return {
    dateLabel: `${p.d} ${MONTHS_AR[p.m]} ${p.y}`,
    timeLabel: `${pad2(p.hh)}:${pad2(p.mm)}`
  };
}

let activeKeydownHandler = null;

function ensureBackdrop() {
  let backdrop = document.getElementById('exam-cal-backdrop');
  if (backdrop) return backdrop;
  backdrop = document.createElement('div');
  backdrop.id = 'exam-cal-backdrop';
  backdrop.className = 'cal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'exam-cal-title');
  backdrop.innerHTML = `
    <div class="cal-sheet">
      <div class="cal-handle" aria-hidden="true"></div>
      <div class="cal-header">
        <div class="cal-header-top">
          <span id="exam-cal-title" class="cal-exam-sub"></span>
          <button type="button" class="cal-close-btn" id="exam-cal-close-x" aria-label="إغلاق">✕</button>
        </div>

        <div class="cal-dual-tabs" role="tablist" aria-label="اختيار موعد الفتح أو الإغلاق">
          <button type="button" role="tab" class="cal-dual-tab tab-open" id="exam-cal-tab-open">
            <span class="cal-dual-tab-label"><span class="cal-dot cal-dot-open"></span> موعد الفتح</span>
            <span class="cal-dual-tab-val">
              <span id="exam-cal-open-date"></span>
              <span id="exam-cal-open-time" class="math-ltr"></span>
            </span>
          </button>
          <button type="button" role="tab" class="cal-dual-tab tab-close" id="exam-cal-tab-close">
            <span class="cal-dual-tab-label"><span class="cal-dot cal-dot-close"></span> موعد الإغلاق</span>
            <span class="cal-dual-tab-val">
              <span id="exam-cal-close-date"></span>
              <span id="exam-cal-close-time" class="math-ltr"></span>
            </span>
          </button>
        </div>

        <div class="cal-scope-bar">
          <div class="cal-scope-pills" role="group" aria-label="نطاق الصفوف">
            <button type="button" class="cal-scope-btn" id="exam-cal-scope-grade"></button>
            <button type="button" class="cal-scope-btn" id="exam-cal-scope-all">كل الصفوف</button>
          </div>
          <div class="cal-legend">
            <span class="cal-leg-item"><span class="cal-dot cal-dot-open"></span> فتح</span>
            <span class="cal-leg-item"><span class="cal-dot cal-dot-close"></span> إغلاق</span>
            <span class="cal-leg-item"><span class="cal-dot cal-dot-draft"></span> مسودة</span>
          </div>
        </div>
      </div>

      <div class="cal-scroll">
        <div class="cal-month-nav">
          <div class="cal-month-label" id="exam-cal-month-label"></div>
          <div class="cal-nav-group">
            <button type="button" class="cal-nav-btn" id="exam-cal-prev" aria-label="الشهر السابق">‹</button>
            <button type="button" class="cal-nav-btn" id="exam-cal-today">اليوم</button>
            <button type="button" class="cal-nav-btn" id="exam-cal-next" aria-label="الشهر التالي">›</button>
          </div>
        </div>

        <div class="cal-weekdays">
          ${WEEKDAYS_AR.map((w) => `<div class="cal-wd">${w}</div>`).join('')}
        </div>

        <div class="cal-grid" id="exam-cal-grid"></div>

        <div class="cal-agenda" id="exam-cal-agenda"></div>

        <details class="cal-month-summary" id="exam-cal-month-summary">
          <summary id="exam-cal-month-summary-head"></summary>
          <div class="cal-month-summary-list" id="exam-cal-month-summary-list"></div>
        </details>

        <div class="cal-time-box">
          <div class="cal-time-row">
            <span class="cal-time-label" id="exam-cal-time-label"></span>
            <div class="cal-time-24">
              <div class="cal-time-stepper">
                <button type="button" class="cal-time-step-btn" id="exam-cal-hr-dec" aria-label="تقليل الساعة">−</button>
                <input type="text" inputmode="numeric" maxlength="2" class="cal-time-num" id="exam-cal-hr" aria-label="الساعة">
                <button type="button" class="cal-time-step-btn" id="exam-cal-hr-inc" aria-label="زيادة الساعة">+</button>
              </div>
              <span class="cal-time-colon">:</span>
              <div class="cal-time-stepper">
                <button type="button" class="cal-time-step-btn" id="exam-cal-min-dec" aria-label="تقليل الدقائق">−</button>
                <input type="text" inputmode="numeric" maxlength="2" class="cal-time-num" id="exam-cal-min" aria-label="الدقائق">
                <button type="button" class="cal-time-step-btn" id="exam-cal-min-inc" aria-label="زيادة الدقائق">+</button>
              </div>
            </div>
          </div>
          <div class="cal-time-presets" id="exam-cal-presets">
            ${TIME_PRESETS.map((t) => `<button type="button" class="cal-preset-pill math-ltr" data-time="${t}">${t}</button>`).join('')}
          </div>
        </div>

        <div class="cal-warn-bar" id="exam-cal-warn" role="status"></div>
        <div class="cal-error-bar" id="exam-cal-err" role="alert"></div>
      </div>

      <div class="cal-footer">
        <button type="button" class="cal-confirm-btn" id="exam-cal-confirm">تأكيد الموعدين ✓</button>
        <button type="button" class="cal-cancel-btn" id="exam-cal-cancel">إلغاء</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
  return backdrop;
}

export function openExamCalendarPicker({
  exam,
  allExams = [],
  openValue = '',
  closeValue = '',
  initialTarget = 'open',
  durationMinutes = 0,
  gradeKey = '',
  gradeLabel = '',
  gradeShort = '',
  canonicalGradeFn = (v) => String(v || ''),
  onConfirm = () => {}
}) {
  const backdrop = ensureBackdrop();
  const q = (id) => backdrop.querySelector(`#${id}`);

  const now = new Date();
  const todayKey = makeDateKey(now.getFullYear(), now.getMonth(), now.getDate());
  const defaultClose = new Date(now.getTime() + 2 * 3600 * 1000);

  const openState = parseLocalValue(openValue, now);
  const closeState = parseLocalValue(closeValue, defaultClose);
  const focusStart = initialTarget === 'close' ? closeState : openState;

  const state = {
    activeTarget: initialTarget === 'close' ? 'close' : 'open',
    open: openState,
    close: closeState,
    viewY: focusStart.y,
    viewM: focusStart.m,
    scope: gradeKey ? 'grade' : 'all'
  };

  const getActive = () => (state.activeTarget === 'close' ? state.close : state.open);

  const closeModal = () => {
    backdrop.classList.remove('open');
    document.body.classList.remove('cal-modal-open');
    if (activeKeydownHandler) {
      document.removeEventListener('keydown', activeKeydownHandler);
      activeKeydownHandler = null;
    }
  };

  const renderAll = () => {
    const openStr = toLocalValueStr(state.open);
    const closeStr = toLocalValueStr(state.close);
    const evalRes = evaluateExamWindow(openStr, closeStr, durationMinutes);

    const tabOpen = q('exam-cal-tab-open');
    const tabClose = q('exam-cal-tab-close');
    tabOpen.classList.toggle('active', state.activeTarget === 'open');
    tabOpen.setAttribute('aria-selected', state.activeTarget === 'open' ? 'true' : 'false');
    tabClose.classList.toggle('active', state.activeTarget === 'close');
    tabClose.setAttribute('aria-selected', state.activeTarget === 'close' ? 'true' : 'false');
    tabClose.classList.toggle('invalid', !evalRes.valid);

    q('exam-cal-open-date').textContent = `${state.open.d} ${MONTHS_AR[state.open.m]}`;
    q('exam-cal-open-time').textContent = `${pad2(state.open.hh)}:${pad2(state.open.mm)}`;
    q('exam-cal-close-date').textContent = `${state.close.d} ${MONTHS_AR[state.close.m]}`;
    q('exam-cal-close-time').textContent = `${pad2(state.close.hh)}:${pad2(state.close.mm)}`;

    const scopeGradeBtn = q('exam-cal-scope-grade');
    const scopeAllBtn = q('exam-cal-scope-all');
    if (gradeKey) {
      scopeGradeBtn.style.display = '';
      scopeGradeBtn.textContent = `${gradeShort || gradeLabel} فقط`;
      scopeGradeBtn.classList.toggle('active', state.scope === 'grade');
      scopeAllBtn.classList.toggle('active', state.scope === 'all');
    } else {
      scopeGradeBtn.style.display = 'none';
      scopeAllBtn.classList.add('active');
    }

    q('exam-cal-time-label').textContent =
      state.activeTarget === 'open' ? 'وقت الفتح (نظام ٢٤ ساعة)' : 'وقت الإغلاق (نظام ٢٤ ساعة)';

    const active = getActive();
    q('exam-cal-hr').value = pad2(active.hh);
    q('exam-cal-min').value = pad2(active.mm);
    const curTime = `${pad2(active.hh)}:${pad2(active.mm)}`;
    q('exam-cal-presets').querySelectorAll('.cal-preset-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.time === curTime);
    });

    const warnEl = q('exam-cal-warn');
    warnEl.textContent = evalRes.warning;
    warnEl.classList.toggle('show', Boolean(evalRes.warning));

    const errEl = q('exam-cal-err');
    errEl.textContent = evalRes.error;
    errEl.classList.toggle('show', Boolean(evalRes.error));

    q('exam-cal-confirm').disabled = !evalRes.valid;

    renderGridAndAgenda();
  };

  const renderGridAndAgenda = () => {
    const activeGradeKey = state.scope === 'grade' ? gradeKey : '';
    const markers = buildExamCalendarMarkers(allExams, {
      excludeExamId: exam?.id || '',
      gradeKey: activeGradeKey,
      canonicalGradeFn
    });

    q('exam-cal-month-label').textContent = `${MONTHS_AR[state.viewM]} ${state.viewY}`;
    const grid = q('exam-cal-grid');
    grid.innerHTML = '';

    const cells = buildMonthGridCells(state.viewY, state.viewM);
    const openKey = makeDateKey(state.open.y, state.open.m, state.open.d);
    const closeKey = makeDateKey(state.close.y, state.close.m, state.close.d);
    const openNum = makeDayNum(state.open.y, state.open.m, state.open.d);
    const closeNum = makeDayNum(state.close.y, state.close.m, state.close.d);

    for (const cell of cells) {
      if (!cell) {
        const blank = document.createElement('div');
        blank.className = 'cal-day empty';
        grid.appendChild(blank);
        continue;
      }

      const evs = markers[cell.dateKey] || [];
      const hasPubOpen = evs.some((e) => e.type === 'open' && !e.isDraft);
      const hasPubClose = evs.some((e) => e.type === 'close' && !e.isDraft);
      const hasDraft = evs.some((e) => e.isDraft);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      btn.dataset.dateKey = cell.dateKey;

      if (hasPubOpen && hasPubClose) btn.classList.add('has-both');
      else if (hasPubOpen) btn.classList.add('has-open');
      else if (hasPubClose) btn.classList.add('has-close');
      else if (hasDraft) btn.classList.add('has-draft-only');

      const curNum = makeDayNum(state.viewY, state.viewM, cell.day);
      if (openNum < closeNum && curNum > openNum && curNum < closeNum) {
        btn.classList.add('in-own-range');
      }
      if (cell.dateKey === todayKey) btn.classList.add('is-today');

      const isOwnOpen = cell.dateKey === openKey;
      const isOwnClose = cell.dateKey === closeKey;
      let anchorTag = '';
      if (isOwnOpen && isOwnClose) {
        btn.classList.add('is-own-same', 'is-focused-anchor');
        anchorTag = 'فتح/إغلاق';
      } else if (isOwnOpen) {
        btn.classList.add('is-own-open');
        if (state.activeTarget === 'open') btn.classList.add('is-focused-anchor');
        anchorTag = 'فتح';
      } else if (isOwnClose) {
        btn.classList.add('is-own-close');
        if (state.activeTarget === 'close') btn.classList.add('is-focused-anchor');
        anchorTag = 'إغلاق';
      }

      const dotsHtml = [
        hasPubOpen ? '<span class="cal-dot cal-dot-open"></span>' : '',
        hasPubClose ? '<span class="cal-dot cal-dot-close"></span>' : '',
        hasDraft ? '<span class="cal-dot cal-dot-draft"></span>' : ''
      ].join('');

      btn.innerHTML = `
        <span class="cal-day-num">${cell.day}</span>
        ${anchorTag ? `<span class="cal-day-tag">${anchorTag}</span>` : ''}
        <span class="cal-day-dots">${dotsHtml}</span>
      `;

      btn.onclick = () => {
        const target = getActive();
        target.y = state.viewY;
        target.m = state.viewM;
        target.d = cell.day;
        renderAll();
      };
      grid.appendChild(btn);
    }

    // Selected day agenda + same-grade conflict notice
    const active = getActive();
    const activeKey = makeDateKey(active.y, active.m, active.d);
    const dayEvs = markers[activeKey] || [];
    const scopeText = state.scope === 'grade' && gradeLabel ? gradeLabel : 'جميع الصفوف';
    const hasSameGradeConflict = Boolean(
      gradeKey && dayEvs.some((item) => canonicalGradeFn(item.exam?.grade_level) === gradeKey)
    );

    const agendaBox = q('exam-cal-agenda');
    let agendaHtml = `
      <div class="cal-agenda-head">
        <span>مواعيد يوم ${active.d} ${MONTHS_AR[active.m]} ${active.y}</span>
        <span class="cal-agenda-scope">${escapeHtml(scopeText)}</span>
      </div>
    `;

    if (hasSameGradeConflict) {
      agendaHtml += `<div class="cal-conflict-pill">⚠️ تنبيه: يوجد امتحان آخر لـ ${escapeHtml(gradeShort || gradeLabel)} في هذا اليوم.</div>`;
    }

    if (!dayEvs.length) {
      agendaHtml += `<div class="cal-agenda-empty">يوم متاح — لا توجد امتحانات أخرى ${state.scope === 'grade' ? 'لهذا الصف' : ''} في هذا اليوم.</div>`;
    } else {
      for (const item of dayEvs) {
        const ex = item.exam;
        const badgeCls = item.isDraft
          ? 'cal-badge-draft'
          : item.type === 'open'
            ? 'cal-badge-mint'
            : 'cal-badge-blush';
        const badgeTxt = item.isDraft
          ? (item.type === 'open' ? 'مسودة • فتح' : 'مسودة • إغلاق')
          : (item.type === 'open' ? 'فتح امتحان' : 'إغلاق امتحان');

        agendaHtml += `
          <div class="cal-agenda-item">
            <div class="cal-agenda-item-top">
              <span class="cal-agenda-item-title">${escapeHtml(ex.title || '')}</span>
              <span class="cal-badge ${badgeCls}">${badgeTxt}</span>
            </div>
            <div class="cal-agenda-item-meta">
              ${state.scope === 'all' && ex.grade_level ? `<span class="cal-badge cal-badge-indigo">${escapeHtml(ex.grade_level)}</span>` : ''}
              <span>الساعة: <span class="math-ltr">${escapeHtml(item.time24)}</span></span>
            </div>
          </div>
        `;
      }
    }
    agendaBox.innerHTML = agendaHtml;

    // Collapsible visible-month summary (peek without moving selected date)
    const monthExams = listMonthScheduledExams(allExams, state.viewY, state.viewM, {
      excludeExamId: exam?.id || '',
      gradeKey: activeGradeKey,
      canonicalGradeFn
    });
    q('exam-cal-month-summary-head').textContent =
      `امتحانات شهر ${MONTHS_AR[state.viewM]} (${monthExams.length}) — اضغط للعرض دون تغيير التاريخ`;
    const summaryList = q('exam-cal-month-summary-list');
    if (!monthExams.length) {
      summaryList.innerHTML = `<div class="cal-agenda-empty">لا توجد امتحانات أخرى في ${MONTHS_AR[state.viewM]} ${state.viewY}.</div>`;
    } else {
      summaryList.innerHTML = monthExams.map((m) => `
        <div class="cal-agenda-item">
          <div class="cal-agenda-item-top">
            <span class="cal-agenda-item-title">${escapeHtml(m.exam.title || '')}</span>
            <span class="cal-badge ${m.isDraft ? 'cal-badge-draft' : 'cal-badge-mint'}">${m.isDraft ? 'مسودة' : 'مجدول/منشور'}</span>
          </div>
          <div class="cal-agenda-item-meta">
            ${state.scope === 'all' && m.exam.grade_level ? `<span class="cal-badge cal-badge-indigo">${escapeHtml(m.exam.grade_level)}</span>` : ''}
            <span>فتح: ${escapeHtml(formatDateKeyAr(m.openDateKey))} <span class="math-ltr">${escapeHtml(m.openTime24)}</span></span>
            <span>إغلاق: ${escapeHtml(formatDateKeyAr(m.closeDateKey))} <span class="math-ltr">${escapeHtml(m.closeTime24)}</span></span>
          </div>
        </div>
      `).join('');
    }
  };

  // Wire static controls
  q('exam-cal-title').textContent = exam?.title || 'جدولة الامتحان';
  q('exam-cal-month-summary').open = false;

  q('exam-cal-close-x').onclick = closeModal;
  q('exam-cal-cancel').onclick = closeModal;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeModal();
  };

  q('exam-cal-tab-open').onclick = () => {
    state.activeTarget = 'open';
    state.viewY = state.open.y;
    state.viewM = state.open.m;
    renderAll();
  };
  q('exam-cal-tab-close').onclick = () => {
    state.activeTarget = 'close';
    state.viewY = state.close.y;
    state.viewM = state.close.m;
    renderAll();
  };

  q('exam-cal-scope-grade').onclick = () => {
    state.scope = 'grade';
    renderAll();
  };
  q('exam-cal-scope-all').onclick = () => {
    state.scope = 'all';
    renderAll();
  };

  q('exam-cal-prev').onclick = () => {
    state.viewM -= 1;
    if (state.viewM < 0) {
      state.viewM = 11;
      state.viewY -= 1;
    }
    renderGridAndAgenda();
  };
  q('exam-cal-next').onclick = () => {
    state.viewM += 1;
    if (state.viewM > 11) {
      state.viewM = 0;
      state.viewY += 1;
    }
    renderGridAndAgenda();
  };
  q('exam-cal-today').onclick = () => {
    const t = new Date();
    const target = getActive();
    state.viewY = t.getFullYear();
    state.viewM = t.getMonth();
    target.y = t.getFullYear();
    target.m = t.getMonth();
    target.d = t.getDate();
    renderAll();
  };

  q('exam-cal-hr-inc').onclick = () => { const a = getActive(); a.hh = (a.hh + 1) % 24; renderAll(); };
  q('exam-cal-hr-dec').onclick = () => { const a = getActive(); a.hh = (a.hh + 23) % 24; renderAll(); };
  q('exam-cal-min-inc').onclick = () => { const a = getActive(); a.mm = (a.mm + 5) % 60; renderAll(); };
  q('exam-cal-min-dec').onclick = () => { const a = getActive(); a.mm = (a.mm + 55) % 60; renderAll(); };

  q('exam-cal-hr').onchange = (e) => {
    const a = getActive();
    const v = parseInt(toAsciiDigits(e.target.value), 10);
    if (!Number.isNaN(v)) a.hh = Math.max(0, Math.min(23, v));
    renderAll();
  };
  q('exam-cal-min').onchange = (e) => {
    const a = getActive();
    const v = parseInt(toAsciiDigits(e.target.value), 10);
    if (!Number.isNaN(v)) a.mm = Math.max(0, Math.min(59, v));
    renderAll();
  };

  q('exam-cal-presets').querySelectorAll('.cal-preset-pill').forEach((btn) => {
    btn.onclick = () => {
      const a = getActive();
      const [h, m] = btn.dataset.time.split(':').map(Number);
      a.hh = h;
      a.mm = m;
      renderAll();
    };
  });

  q('exam-cal-confirm').onclick = () => {
    const openStr = toLocalValueStr(state.open);
    const closeStr = toLocalValueStr(state.close);
    const evalRes = evaluateExamWindow(openStr, closeStr, durationMinutes);
    if (!evalRes.valid) return;
    closeModal();
    onConfirm({ openValue: openStr, closeValue: closeStr });
  };

  if (activeKeydownHandler) {
    document.removeEventListener('keydown', activeKeydownHandler);
  }
  activeKeydownHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', activeKeydownHandler);

  renderAll();
  document.body.classList.add('cal-modal-open');
  backdrop.classList.add('open');
}
