import { formatDurationAr, formatAttemptEventAr, escapeHtml } from '../core/exam-core.js?v=20261224a';

const el = (id) => document.getElementById(id);

export function renderTimingsForAttempt(state, attemptId) {
  const att = state.attempts.find((a) => a.id === attemptId);
  const qTbody = el('timing-q-tbody');
  const evTbody = el('timing-ev-tbody');
  qTbody.innerHTML = '';
  evTbody.innerHTML = '';
  if (!att) return;

  for (const [idx, ans] of att.answers.entries()) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>س${escapeHtml(ans.order_index || idx + 1)}</td>
      <td>${escapeHtml(ans.first_opened_at ? new Date(ans.first_opened_at).toLocaleTimeString('ar-EG') : '-')}</td>
      <td>${escapeHtml(ans.last_closed_at ? new Date(ans.last_closed_at).toLocaleTimeString('ar-EG') : '-')}</td>
      <td><strong>${escapeHtml(formatDurationAr(ans.total_seconds))}</strong></td>
      <td>${escapeHtml(ans.reopen_count || 0)}</td>
    `;
    qTbody.appendChild(tr);
  }

  for (const ev of att.events) {
    const qLabel =
      ev.question_order === '-' || ev.question_order === null || ev.question_order === undefined || ev.question_order === ''
        ? '-'
        : `س${ev.question_order}`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(new Date(ev.occurred_at).toLocaleTimeString('ar-EG'))}</td>
      <td>${escapeHtml(formatAttemptEventAr(ev.event_type))}</td>
      <td>${escapeHtml(qLabel)}</td>
      <td>${escapeHtml(ev.duration_away_seconds ? formatDurationAr(ev.duration_away_seconds) : '-')}</td>
    `;
    evTbody.appendChild(tr);
  }
}
