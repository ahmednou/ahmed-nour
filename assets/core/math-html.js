import { escapeHtml } from './exam-core.js?v=20261226n';

const AR_SQRT_SVG =
  '<svg class="sqrt-svg" viewBox="0 0 14 26" preserveAspectRatio="none" aria-hidden="true">' +
  '<path d="M13,14 L9.5,24 L3.5,1 L0,1" fill="none" stroke="currentColor" ' +
  'stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';

function replaceBalanced(str, openToken, closeChar, renderInner) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    const idx = str.indexOf(openToken, i);
    if (idx === -1) {
      out += str.slice(i);
      break;
    }
    out += str.slice(i, idx);
    let pos = idx + openToken.length;
    let depth = 1;
    const openChar = openToken.endsWith('(') ? '(' : '[';
    while (pos < str.length && depth > 0) {
      const ch = str[pos];
      if (ch === openChar) depth += 1;
      else if (ch === closeChar) depth -= 1;
      if (depth === 0) break;
      pos += 1;
    }
    if (depth !== 0) {
      out += str.slice(idx, idx + openToken.length);
      i = idx + openToken.length;
      continue;
    }
    const innerRaw = str.slice(idx + openToken.length, pos);
    const trailingClose = openToken.startsWith('[') && openToken.endsWith('(') && str[pos + 1] === ']' ? 1 : 0;
    if (openToken.startsWith('[') && openToken.endsWith('(') && trailingClose === 0) {
      out += str.slice(idx, idx + openToken.length);
      i = idx + openToken.length;
      continue;
    }
    out += renderInner(innerRaw);
    i = pos + 1 + trailingClose;
  }
  return out;
}

function splitTopLevelSeparator(expr, sep) {
  let depthParen = 0;
  let depthBracket = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
    else if (ch === sep && depthParen === 0 && depthBracket === 0) {
      return [expr.slice(0, i).trim(), expr.slice(i + 1).trim()];
    }
  }
  return null;
}

function matchBalancedParen(str, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === '(') depth += 1;
    else if (str[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function matchBalancedParenBackward(str, closeIdx) {
  let depth = 0;
  for (let i = closeIdx; i >= 0; i--) {
    if (str[i] === ')') depth += 1;
    else if (str[i] === '(') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function convertParenFractions(raw) {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === '/' && raw[i - 1] !== '/' && raw[i + 1] !== '/' && raw[i - 1] !== ':') {
      const leftTrim = out.replace(/\s+$/, '');
      if (leftTrim.endsWith(')')) {
        const openLeft = matchBalancedParenBackward(leftTrim, leftTrim.length - 1);
        if (openLeft !== -1 && (openLeft === 0 || !/[a-zA-Z]/.test(leftTrim[openLeft - 1]))) {
          const wsLen = (raw.slice(i + 1).match(/^\s*/) || [''])[0].length;
          const denStart = i + 1 + wsLen;
          if (raw[denStart] === '(') {
            const closeRight = matchBalancedParen(raw, denStart);
            if (closeRight !== -1) {
              const num = leftTrim.slice(openLeft + 1, leftTrim.length - 1).trim();
              const den = raw.slice(denStart + 1, closeRight).trim();
              out = `${leftTrim.slice(0, openLeft)}[frac(${num}; ${den})]`;
              i = closeRight + 1;
              continue;
            }
          }
        }
      }
    }
    out += raw[i];
    i += 1;
  }
  return out;
}

function expandEscapedShortcodes(escaped) {
  let s = escaped;
  s = replaceBalanced(s, '[v:', ']', (inner) => `<span class="math-vec">${expandEscapedShortcodes(inner.trim())}</span>`);
  s = replaceBalanced(s, '[sqrt(', ')', (inner) =>
    `<span class="ar-sqrt">${AR_SQRT_SVG}<span class="sqrt-body">${expandEscapedShortcodes(inner.trim())}</span></span>`
  );
  s = replaceBalanced(s, '[frac(', ')', (inner) => {
    const parts = splitTopLevelSeparator(inner, ';') || splitTopLevelSeparator(inner, ',');
    if (!parts) return `[frac(${expandEscapedShortcodes(inner)})]`;
    const plain = inner.replace(/\[sup\([^)]*\)\]|<[^>]+>/g, '');
    const isLatin = /[a-zA-Z]/.test(plain) && !/[\u0621-\u064A]/.test(plain);
    const numHtml = expandEscapedShortcodes(parts[0]);
    const denHtml = expandEscapedShortcodes(parts[1]);
    if (isLatin) {
      return `<span class="ar-frac" dir="ltr" style="unicode-bidi:isolate;"><span class="num" dir="ltr">${numHtml}</span><span class="den" dir="ltr">${denHtml}</span></span>`;
    }
    return `<span class="ar-frac"><span class="num">${numHtml}</span><span class="den">${denHtml}</span></span>`;
  });
  s = replaceBalanced(s, '[sup(', ')', (inner) => `<sup>${expandEscapedShortcodes(inner.trim())}</sup>`);
  s = s.replace(/\u2066([^\u2069]+)\u2069/g, '<span class="math-expr" dir="ltr">$1</span>');
  return s;
}

function normalizeBareMathShortcodes(raw) {
  let s = String(raw != null ? raw : '');
  if (!s) return '';
  s = s.replace(/<=/g, '≤').replace(/>=/g, '≥');
  // Convert bare √(expr) and √14 / √٢٣٨ into [sqrt(...)] when not already inside [sqrt(...)]
  s = s.replace(/√\(([^()]+)\)/g, '[sqrt($1)]');
  s = s.replace(/√([٠-٩0-9]+(?:[.,٫][٠-٩0-9]+)?|[أ-يa-zA-Z])/g, '[sqrt($1)]');
  // Convert balanced parenthesized fractions like (x^2 - 1) / (x^2 - 3x + 2) into [frac(...; ...)]
  s = convertParenFractions(s);
  // Convert superscripts ^{...} and ^2 / ^-1 / ^٢ / ^ن / ^n into [sup(...)]
  s = s.replace(/\^\{([^}]+)\}/g, '[sup($1)]');
  s = s.replace(/\^([+\-−]?[0-9٠-٩]+|[a-zA-Zن])/g, '[sup($1)]');
  // Convert pure math inline fractions like −٧/√٢٣٨ or ٣√١٤/٢ or ١/٩ or ⁦sin θ = 3/5⁩ (skip URLs & dates)
  s = s.replace(
    /(^|[\s(=+\-−×÷،:\u2066])([−\-]?(?:[٠-٩0-9]+(?:[.,٫][٠-٩0-9]+)?|π|\[sqrt\([^\]]+\)\])+)\s*\/\s*([−\-]?(?:[٠-٩0-9]+(?:[.,٫][٠-٩0-9]+)?|π|\[sqrt\([^\]]+\)\])+)(?=$|[\s).,،:;+\-−×÷\]\u2069])/g,
    (_, lead, num, den) => `${lead}[frac(${num}; ${den})]`
  );
  return s;
}

export function renderMathInlineHtml(rawText) {
  const normalized = normalizeBareMathShortcodes(rawText);
  const escaped = escapeHtml(normalized);
  return expandEscapedShortcodes(escaped).replace(/\r?\n/g, '<br>');
}

export function formatCorrectAnswerValue(ca) {
  if (ca === null || ca === undefined || ca === '') return '';
  if (typeof ca === 'string' || typeof ca === 'number') return String(ca);
  if (Array.isArray(ca)) return ca.join(' | ');
  if (typeof ca === 'object') return Object.values(ca).join(' | ');
  return '';
}

function parseStepHeading(line) {
  const m = line.match(/^(?:الخطوة\s*([٠-٩0-9]+)\s*[:：\-]?|([٠-٩0-9]+)\s*[\.\-\)])\s*(.+)$/);
  if (!m) return null;
  const num = m[1] || m[2];
  const title = m[3].trim();
  return { num, title };
}

export function renderModelAnswerBlocksHtml(correctAnswer, referenceSteps) {
  const caStr = formatCorrectAnswerValue(correctAnswer).trim();
  const stepsStr = String(referenceSteps != null ? referenceSteps : '').trim();
  const sections = [];

  if (caStr) {
    const splitParts = caStr.replace(/\s+(?=\(\s*[٢٣٤٥]\s*\))/g, '\n');
    sections.push(`<div class="model-final">${renderMathInlineHtml(splitParts)}</div>`);
  }

  if (stepsStr) {
    const lines = stepsStr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const lawLines = [];
    const stepCards = [];
    let currentStep = null;

    const pushCurrentStep = () => {
      if (currentStep) {
        stepCards.push(currentStep);
        currentStep = null;
      }
    };

    for (const line of lines) {
      if (/^(\[law\]|القانون\s*[:：])/i.test(line)) {
        pushCurrentStep();
        lawLines.push(line.replace(/^(\[law\]|القانون\s*[:：])\s*/i, '').trim());
        continue;
      }
      if (/^(\[note\]|ملاحظة\s*[:：])/i.test(line)) {
        const noteText = line.replace(/^(\[note\]|ملاحظة\s*[:：])\s*/i, '').trim();
        if (currentStep) {
          currentStep.notes.push(noteText);
        } else {
          stepCards.push({ num: '', title: '', eqs: [], notes: [noteText] });
        }
        continue;
      }
      const heading = parseStepHeading(line);
      if (heading) {
        pushCurrentStep();
        currentStep = { num: heading.num, title: heading.title, eqs: [], notes: [] };
        continue;
      }
      if (!currentStep) {
        currentStep = { num: '', title: '', eqs: [], notes: [] };
      }
      currentStep.eqs.push(line);
    }
    pushCurrentStep();

    if (lawLines.length > 0) {
      const itemsHtml = lawLines
        .map((l) => `<div class="law-item">• ${renderMathInlineHtml(l)}</div>`)
        .join('');
      sections.push(`<div class="law-box"><span class="law-tag">تذكّر القانون</span>${itemsHtml}</div>`);
    }

    if (stepCards.length > 0) {
      const cardsHtml = stepCards
        .map((st) => {
          const headHtml = st.num || st.title
            ? `<div>${st.num ? `<span class="step-num">${escapeHtml(st.num)}</span>` : ''}<strong>${renderMathInlineHtml(st.title)}</strong></div>`
            : '';
          const eqsHtml = st.eqs.map((eq) => `<div class="eq-line">${renderMathInlineHtml(eq)}</div>`).join('');
          const notesHtml = st.notes
            .map((nt) => `<div class="whisper-box">ملاحظة: ${renderMathInlineHtml(nt)}</div>`)
            .join('');
          return `<div class="step-item">${headHtml}${eqsHtml}${notesHtml}</div>`;
        })
        .join('');
      sections.push(`<div class="model-steps">${cardsHtml}</div>`);
    }
  }

  if (sections.length === 0) {
    return '<span style="color:var(--slate-500);">لا يوجد نموذج إجابة مسجل لهذا السؤال.</span>';
  }
  return `<div class="model-box">${sections.join('')}</div>`;
}
