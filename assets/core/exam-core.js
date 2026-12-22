const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toAsciiDigits(input) {
  return String(input != null ? input : '').replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function normalizeEgyptPhone(raw) {
  let digits = toAsciiDigits(raw).replace(/[\s\-().+]/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20') && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('1')) digits = '0' + digits;
  return /^01[0125]\d{8}$/.test(digits) ? digits : null;
}

export function computeEffectiveDeadline(startedAtIso, durationMinutes, windowCloseIso) {
  const startedMs = Date.parse(startedAtIso);
  const timerEndMs = startedMs + Number(durationMinutes) * 60000;
  const closeMs = windowCloseIso ? Date.parse(windowCloseIso) : Number.POSITIVE_INFINITY;
  return new Date(Math.min(timerEndMs, closeMs)).toISOString();
}

export function isWithinAvailabilityWindow(nowIso, openAtIso, closeAtIso) {
  const nowMs = Date.parse(nowIso);
  const openMs = openAtIso ? Date.parse(openAtIso) : Number.NEGATIVE_INFINITY;
  const closeMs = closeAtIso ? Date.parse(closeAtIso) : Number.POSITIVE_INFINITY;
  return nowMs >= openMs && nowMs < closeMs;
}

export function partitionGradingBatches(items, maxBatches = 3) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const photoCount = items.filter((it) => it && it.has_photo).length;
  const desired = photoCount <= 6 ? 1 : photoCount <= 12 ? 2 : maxBatches;
  const batchCount = Math.min(Math.max(1, desired), maxBatches, items.length);
  const size = Math.ceil(items.length / batchCount);
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function validateSubmissionReadiness(questions, answersMap) {
  const missing = [];
  for (const q of questions || []) {
    const ans = (answersMap && answersMap[q.id]) || {};
    const needsMcq = q.question_type === 'mcq' || q.question_type === 'mcq_with_steps';
    const needsBoxes = q.question_type === 'written_steps' && Array.isArray(q.answer_template);

    const missingChoice = needsMcq && !String(ans.selected_choice != null ? ans.selected_choice : '').trim();
    const boxIds = needsBoxes ? q.answer_template.filter((p) => p.type === 'box').map((p) => p.id) : [];
    const missingBox = boxIds.some((id) => !String((ans.template_values && ans.template_values[id] != null ? ans.template_values[id] : '')).trim());
    const missingPhoto = Boolean(q.require_photo) && !String(ans.photo_path != null ? ans.photo_path : '').trim() && !ans.has_local_photo;

    if (missingChoice || missingBox || missingPhoto) {
      missing.push({ questionId: q.id, missingChoice, missingBox, missingPhoto });
    }
  }
  return { ok: missing.length === 0, missing };
}

export function getQuestionMissingReasonAr(question, answer) {
  if (!question) return '';
  const res = validateSubmissionReadiness([question], { [question.id]: answer || {} });
  if (res.ok) return '';
  const m = res.missing[0];
  if (!m) return '';
  const parts = [];
  if (m.missingChoice) parts.push('اختيار الإجابة');
  if (m.missingBox) parts.push('استكمال الخانات');
  if (m.missingPhoto) parts.push('تصوير خطوات الحل');
  return parts.length ? `متبقي: ${parts.join(' و')}` : '';
}

export function formatDurationAr(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins} د ${rem} ث` : `${rem} ث`;
}

export function buildGeminiGradingPrompt(batchItems) {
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

export function escapeHtml(str) {
  return String(str != null ? str : '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseGeminiJson(rawText) {
  const cleaned = String(rawText != null ? rawText : '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && Array.isArray(parsed.results) ? parsed : { results: [] };
  } catch (_e) {
    return { results: [] };
  }
}

export function validateStudentPin(pin, confirmPin) {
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

const MATH_TOKEN_RE = /[=+\-−×÷\/·:(){}[\]△∠⊥~∈∩√πθ²³0-9٠-٩]/;
const GEOM_VAR_RE = /^[أ-ي]ـ?$/;
const UNIT_RE = /^سم[²³]?$/;
const VEC_TAG_RE = /^\[v:[^\]]+\]$/;
const TOKEN_SPLIT_RE = /\[v:[^\]]+\]|\S+/g;
const LRI = '\u2066';
const PDI = '\u2069';

function matchBalanced(str, openIdx, openChar, closeChar) {
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === openChar) depth += 1;
    else if (str[i] === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function matchBalancedBackward(str, closeIdx, openChar, closeChar) {
  let depth = 0;
  for (let i = closeIdx; i >= 0; i--) {
    if (str[i] === closeChar) depth += 1;
    else if (str[i] === openChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevelSep(expr, sep) {
  let dp = 0;
  let db = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') dp += 1;
    else if (ch === ')') dp = Math.max(0, dp - 1);
    else if (ch === '[') db += 1;
    else if (ch === ']') db = Math.max(0, db - 1);
    else if (ch === sep && dp === 0 && db === 0) {
      return [expr.slice(0, i).trim(), expr.slice(i + 1).trim()];
    }
  }
  return null;
}

function splitAtomicTokens(text) {
  const s = String(text != null ? text : '').trim();
  const out = [];
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (i >= s.length) break;
    if (s[i] === LRI) {
      const end = s.indexOf(PDI, i + 1);
      if (end !== -1) {
        out.push(s.slice(i, end + 1));
        i = end + 1;
        continue;
      }
    }
    if (s.startsWith('[v:', i)) {
      const end = s.indexOf(']', i + 3);
      if (end !== -1) {
        out.push(s.slice(i, end + 1));
        i = end + 1;
        continue;
      }
    }
    if (s.startsWith('[frac(', i)) {
      const closeParen = matchBalanced(s, i + 5, '(', ')');
      if (closeParen !== -1 && s[closeParen + 1] === ']') {
        out.push(s.slice(i, closeParen + 2));
        i = closeParen + 2;
        continue;
      }
    }
    if (s.startsWith('[sqrt(', i)) {
      const closeParen = matchBalanced(s, i + 5, '(', ')');
      if (closeParen !== -1 && s[closeParen + 1] === ']') {
        out.push(s.slice(i, closeParen + 2));
        i = closeParen + 2;
        continue;
      }
    }
    let j = i;
    while (j < s.length && !/\s/.test(s[j])) {
      if (
        s[j] === LRI ||
        s.startsWith('[v:', j) ||
        s.startsWith('[frac(', j) ||
        s.startsWith('[sqrt(', j)
      ) break;
      j += 1;
    }
    if (j === i) {
      out.push(s[i]);
      i += 1;
    } else {
      out.push(s.slice(i, j));
      i = j;
    }
  }
  return out;
}

export function stripVectorMarkup(text) {
  return String(text != null ? text : '')
    .replace(/[\u2066\u2069]/g, '')
    .replace(/\[v:([^\]]+)\]/g, '$1');
}

export function parseVectorRuns(line) {
  const s = String(line != null ? line : '');
  const runs = [];
  let last = 0;
  const re = /\[v:([^\]]+)\]/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) runs.push({ type: 'text', val: s.slice(last, m.index) });
    runs.push({ type: 'vec', val: m[1] });
    last = m.index + m[0].length;
  }
  if (last < s.length) runs.push({ type: 'text', val: s.slice(last) });
  return runs;
}

export function parseSupRuns(text) {
  const s = String(text != null ? text : '');
  const runs = [];
  let buf = '';
  let i = 0;
  const flush = () => {
    if (buf) {
      runs.push({ type: 'text', val: buf });
      buf = '';
    }
  };
  while (i < s.length) {
    if (s[i] === '^') {
      if (s[i + 1] === '{') {
        const end = matchBalanced(s, i + 1, '{', '}');
        if (end !== -1 && end > i + 2) {
          flush();
          runs.push({ type: 'sup', val: s.slice(i + 2, end) });
          i = end + 1;
          continue;
        }
      } else {
        const rest = s.slice(i + 1);
        const m = rest.match(/^([+\-−]?[0-9٠-٩]+|[a-zA-Zن])/);
        if (m) {
          flush();
          runs.push({ type: 'sup', val: m[1] });
          i += 1 + m[1].length;
          continue;
        }
      }
    }
    buf += s[i];
    i += 1;
  }
  flush();
  return runs;
}

const SIMPLE_FRAC_BEFORE_RE = /([+\-−]?(?:√[0-9٠-٩]+|[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?|π))$/;
const SIMPLE_FRAC_AFTER_RE = /^(√[0-9٠-٩]+|[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?|π)/;

function isYearOrDateSlash(num, den, slashIdx, str) {
  const afterDenMatch = str.slice(slashIdx + 1).match(/^\s*([^\s]+)/);
  const afterDen = afterDenMatch ? afterDenMatch[1] : '';
  if (/^[0-9٠-٩]{4}$/.test(num) || /^[0-9٠-٩]{4}$/.test(den)) return true;
  if (/^[0-9٠-٩]+[\/]/.test(afterDen)) return true;
  const beforeNum = str.slice(0, Math.max(0, slashIdx - num.length));
  if (/[0-9٠-٩]\/\s*$/.test(beforeNum)) return true;
  return false;
}

export function parseMathTokens(text) {
  const s = String(text != null ? text : '');
  const tokens = [];
  let buf = '';
  let i = 0;

  const pushText = (t) => {
    if (!t) return;
    if (tokens.length && tokens[tokens.length - 1].type === 'text') {
      tokens[tokens.length - 1].val += t;
    } else {
      tokens.push({ type: 'text', val: t });
    }
  };
  const flushBuf = () => {
    if (buf) {
      pushText(buf);
      buf = '';
    }
  };

  while (i < s.length) {
    if (s.startsWith('[v:', i)) {
      const end = s.indexOf(']', i + 3);
      if (end !== -1) {
        flushBuf();
        tokens.push({ type: 'vec', val: s.slice(i + 3, end) });
        i = end + 1;
        continue;
      }
    }
    if (s.startsWith('[frac(', i)) {
      const closeParen = matchBalanced(s, i + 5, '(', ')');
      if (closeParen !== -1 && s[closeParen + 1] === ']') {
        const inner = s.slice(i + 6, closeParen);
        const parts = splitTopLevelSep(inner, ';') || splitTopLevelSep(inner, ',');
        if (parts) {
          flushBuf();
          tokens.push({ type: 'frac', num: parts[0], den: parts[1] });
          i = closeParen + 2;
          continue;
        }
      }
    }
    if (s.startsWith('[sqrt(', i)) {
      const closeParen = matchBalanced(s, i + 5, '(', ')');
      if (closeParen !== -1 && s[closeParen + 1] === ']') {
        flushBuf();
        tokens.push({ type: 'sqrt', val: s.slice(i + 6, closeParen).trim() });
        i = closeParen + 2;
        continue;
      }
    }
    if (s[i] === '√' && s[i + 1] === '(') {
      const closeParen = matchBalanced(s, i + 1, '(', ')');
      if (closeParen !== -1) {
        flushBuf();
        tokens.push({ type: 'sqrt', val: s.slice(i + 2, closeParen).trim() });
        i = closeParen + 1;
        continue;
      }
    }
    if (s[i] === '/') {
      const prevCh = s[i - 1];
      const nextCh = s[i + 1];
      // Strictly skip // (e.g., AE // BC or https://)
      if (prevCh === '/' || nextCh === '/' || prevCh === ':') {
        buf += s[i];
        i += 1;
        continue;
      }
      // Check balanced parenthesized fraction: (<num>) / (<den>)
      const leftTrim = buf.replace(/\s+$/, '');
      if (leftTrim.endsWith(')')) {
        const openLeft = matchBalancedBackward(leftTrim, leftTrim.length - 1, '(', ')');
        if (openLeft !== -1 && (openLeft === 0 || !/[a-zA-Z]/.test(leftTrim[openLeft - 1]))) {
          const afterSlash = s.slice(i + 1);
          const wsMatch = afterSlash.match(/^\s*/);
          const denStart = i + 1 + (wsMatch ? wsMatch[0].length : 0);
          if (s[denStart] === '(') {
            const closeRight = matchBalanced(s, denStart, '(', ')');
            if (closeRight !== -1) {
              const num = leftTrim.slice(openLeft + 1, leftTrim.length - 1).trim();
              const den = s.slice(denStart + 1, closeRight).trim();
              const prefix = leftTrim.slice(0, openLeft);
              buf = '';
              pushText(prefix);
              tokens.push({ type: 'frac', num, den });
              i = closeRight + 1;
              continue;
            }
          }
        }
      }
      // Check simple inline fraction: 3/5, -1/3, ٢/٣, √3/2, π/3
      const rightPart = s.slice(i + 1);
      const rightWsMatch = rightPart.match(/^\s*/);
      const rightWs = rightWsMatch ? rightWsMatch[0].length : 0;
      const rightAfterWs = rightPart.slice(rightWs);
      const numMatch = leftTrim.match(SIMPLE_FRAC_BEFORE_RE);
      const denMatch = rightAfterWs.match(SIMPLE_FRAC_AFTER_RE);
      if (numMatch && denMatch) {
        const num = numMatch[1];
        const den = denMatch[1];
        const charAfterDen = rightAfterWs[den.length] || '';
        const charBeforeNum = leftTrim[leftTrim.length - num.length - 1] || '';
        if (
          charAfterDen !== '/' &&
          charBeforeNum !== '/' &&
          !isYearOrDateSlash(num, den, i, s)
        ) {
          const prefix = leftTrim.slice(0, leftTrim.length - num.length);
          buf = '';
          pushText(prefix);
          tokens.push({ type: 'frac', num, den });
          i = i + 1 + rightWs + den.length;
          continue;
        }
      }
    }
    buf += s[i];
    i += 1;
  }
  flushBuf();
  return tokens;
}

export function parseCanvasLineSegments(line) {
  const s = String(line != null ? line : '');
  const segs = [];
  let i = 0;
  while (i < s.length) {
    const start = s.indexOf(LRI, i);
    if (start === -1) {
      const rest = s.slice(i);
      if (rest) segs.push({ dir: 'rtl', tokens: parseMathTokens(rest) });
      break;
    }
    if (start > i) {
      segs.push({ dir: 'rtl', tokens: parseMathTokens(s.slice(i, start)) });
    }
    const end = s.indexOf(PDI, start + 1);
    if (end === -1) {
      segs.push({ dir: 'rtl', tokens: parseMathTokens(s.slice(start + 1)) });
      break;
    }
    const inner = s.slice(start + 1, end);
    if (inner) segs.push({ dir: 'ltr', tokens: parseMathTokens(inner) });
    i = end + 1;
  }
  return segs;
}

export function hasCanvasRichMath(line) {
  const s = String(line != null ? line : '');
  if (/\[v:|\[frac\(|\[sqrt\(/.test(s)) return true;
  const segs = parseCanvasLineSegments(s);
  for (const seg of segs) {
    for (const tok of seg.tokens) {
      if (tok.type === 'frac' || tok.type === 'vec' || tok.type === 'sqrt') return true;
      if (tok.type === 'text' && parseSupRuns(tok.val).some((r) => r.type === 'sup')) return true;
    }
  }
  return false;
}

export function splitCanvasParagraphs(text) {
  return String(text != null ? text : '').replace(/\r\n?/g, '\n').split('\n');
}

function isMathAtom(word) {
  return VEC_TAG_RE.test(word) || MATH_TOKEN_RE.test(word) || GEOM_VAR_RE.test(word) || UNIT_RE.test(word);
}

function countOpenDelta(word) {
  if (VEC_TAG_RE.test(word) || word.startsWith(LRI) || word.startsWith('[frac(') || word.startsWith('[sqrt(')) return 0;
  const opens = (word.match(/[(\[{]/g) || []).length;
  const closes = (word.match(/[)\]}]/g) || []).length;
  return opens - closes;
}

export function tokenizeKeepMathChunks(text) {
  const raw = String(text != null ? text : '');
  const words = raw.includes(LRI) || raw.includes('[frac(') || raw.includes('[sqrt(')
    ? splitAtomicTokens(raw)
    : (raw.trim().match(TOKEN_SPLIT_RE) || []);
  const chunks = [];
  let buf = [];
  let parenDepth = 0;

  const flush = () => {
    if (buf.length) {
      chunks.push(buf.join(' '));
      buf = [];
    }
  };

  for (const w of words) {
    const insideParens = parenDepth > 0;
    const isPunct = w === '،' || w === '؛' || w === '.' || w === ':';

    if (insideParens) {
      buf.push(w);
      parenDepth = Math.max(0, parenDepth + countOpenDelta(w));
      continue;
    }

    if (isPunct) {
      if (buf.length) {
        buf.push(w);
        flush();
      } else if (chunks.length) {
        chunks[chunks.length - 1] += ` ${w}`;
      } else {
        chunks.push(w);
      }
      continue;
    }

    const delta = countOpenDelta(w);
    const endsBreak = /[،؛.:]$/.test(w);
    const core = endsBreak ? w.slice(0, -1) : w;

    if ((core && isMathAtom(core)) || core.startsWith(LRI) || core.startsWith('[frac(') || core.startsWith('[sqrt(') || delta > 0) {
      buf.push(w);
      parenDepth = Math.max(0, parenDepth + delta);
      if (endsBreak && parenDepth === 0) flush();
    } else {
      flush();
      chunks.push(w);
    }
  }
  flush();
  return chunks;
}

export function shouldCountTabExit(awayMs, minAwayMs = 1500) {
  return Number(awayMs) >= minAwayMs;
}

export function shouldCountLeaveEvent(
  awayMs,
  { minAwayMs = 1500, usedPicker = false, pickerGraceMs = 15000 } = {}
) {
  const ms = Number(awayMs);
  return usedPicker ? ms >= pickerGraceMs : ms >= minAwayMs;
}

export function mergeAnswerWithDraft(serverAns, draftAns) {
  const sChoice = serverAns && serverAns.selected_choice != null ? serverAns.selected_choice : null;
  const sTpl = serverAns && serverAns.template_values != null ? serverAns.template_values : {};
  const dChoice = draftAns && draftAns.selected_choice != null ? draftAns.selected_choice : null;
  const dTpl = draftAns && draftAns.template_values != null ? draftAns.template_values : {};

  if (draftAns && draftAns.dirty) {
    return {
      selected_choice: dChoice != null ? dChoice : sChoice,
      template_values: Object.assign({}, sTpl, dTpl),
      needsSync: true
    };
  }

  let needsSync = false;
  const mergedChoice = sChoice || dChoice || null;
  if (!sChoice && dChoice) needsSync = true;

  const mergedTpl = Object.assign({}, dTpl, sTpl);
  for (const [k, v] of Object.entries(dTpl)) {
    if (!String(sTpl[k] != null ? sTpl[k] : '').trim() && String(v != null ? v : '').trim()) {
      mergedTpl[k] = v;
      needsSync = true;
    }
  }

  return { selected_choice: mergedChoice, template_values: mergedTpl, needsSync };
}

export function validateFullNameAr(name) {
  const words = String(name != null ? name : '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;
  return words.every((w) => {
    if (!/^[\u0621-\u064A\u064B-\u065F\u0670\u0640\u0671-\u06D3A-Za-z]+$/.test(w)) return false;
    return w.replace(/[\u064B-\u065F\u0670\u0640]/g, '').length >= 2;
  });
}

export function formatPointsAr(points) {
  const n = Number(points);
  if (n === 1) return 'درجة واحدة';
  if (n === 2) return 'درجتان';
  return `${n} درجات`;
}

export function sanitizeMathInput(raw) {
  return String(raw != null ? raw : '').replace(/[^0-9٠-٩\-−.,٫\/√π]/g, '');
}

export function normalizeMathInput(raw) {
  return toAsciiDigits(sanitizeMathInput(raw))
    .replace(/٫/g, '.')
    .replace(/−/g, '-')
    .trim();
}

export function parseFractionChoice(text) {
  const s = String(text != null ? text : '').trim();
  const m = s.match(/^([^\/\s]+(?:\s+[^\/\s]+)?)\s*\/\s*([^\/\s]+(?:\s+[^\/\s]+)?)$/);
  if (!m) return null;
  return { num: m[1].trim(), den: m[2].trim() };
}

export function isArabicMathChoice(text) {
  return /[\u0621-\u064A،]/.test(String(text != null ? text : ''));
}

const INLINE_FRAC_RE = /([0-9٠-٩√π]+)\s*\/\s*([0-9٠-٩√π]+)/g;

export function splitInlineFractions(text) {
  const s = String(text != null ? text : '');
  const parts = [];
  let last = 0;
  const re = new RegExp(INLINE_FRAC_RE.source, 'g');
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) parts.push({ type: 'text', val: s.slice(last, m.index) });
    parts.push({ type: 'frac', num: m[1], den: m[2] });
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push({ type: 'text', val: s.slice(last) });
  return parts;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FRAC_OR_RADICAL_RE =
  /(?:[−\-+]?(?:[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?|π|√[0-9٠-٩]+)+)\s*\/\s*(?:[−\-+]?(?:[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?|π|√[0-9٠-٩]+)+)|√[0-9٠-٩]+/g;

export function isolateCanvasMathText(line) {
  // Use LRO (\u202D) + PDF (\u202C) so Arabic-Indic digits (BiDi class AN) do not flip `/` or `√` in RTL canvas
  return String(line != null ? line : '').replace(FRAC_OR_RADICAL_RE, '\u202D$&\u202C');
}

const IN_APP_UA_RE =
  /WhatsApp|FBAN|FBAV|Instagram|TikTok|BytedanceWebview|Snapchat|Line\/|Telegram|; wv\)|\bWebView\b/i;

export function isInAppBrowser(userAgent, referrer = '') {
  const ua = String(userAgent != null ? userAgent : '');
  const ref = String(referrer != null ? referrer : '').trim().toLowerCase();
  if (ref.startsWith('android-app://')) return true;
  return IN_APP_UA_RE.test(ua);
}

export function buildChromeIntentUrl(pageUrl) {
  try {
    const u = new URL(String(pageUrl != null ? pageUrl : ''));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const scheme = u.protocol.slice(0, -1);
    return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch (_e) {
    return '';
  }
}

export function gradeMcqChoice(studentChoice, correctAnswer, maxPoints = 1) {
  const norm = (v) =>
    toAsciiDigits(v)
      .replace(/−/g, '-')
      .replace(/\s+/g, '')
      .trim();
  const s = norm(studentChoice);
  const c = norm(correctAnswer);
  if (!s || !c) return 0;
  return s === c ? Number(maxPoints) || 0 : 0;
}

export function isValidAttemptPhotoPath(photoPath, examId, attemptId) {
  const p = String(photoPath != null ? photoPath : '');
  const eid = String(examId != null ? examId : '');
  const aid = String(attemptId != null ? attemptId : '');
  if (!UUID_RE.test(eid) || !UUID_RE.test(aid)) return false;
  if (!p || p.includes('..') || p.includes('\\')) return false;
  const parts = p.split('/');
  if (parts.length !== 3) return false;
  if (parts[0].toLowerCase() !== eid.toLowerCase()) return false;
  if (parts[1].toLowerCase() !== aid.toLowerCase()) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i.test(parts[2]);
}

export function filterReviewAnswers(answers = [], mode = 'flagged_or_written') {
  const list = Array.isArray(answers) ? answers : [];
  if (mode === 'all') return list.slice();
  return list.filter(
    (a) => Boolean(a && a.ai_uncertain) || Boolean(a && a.photo_path) || Boolean(a && a.question_type && a.question_type !== 'mcq')
  );
}

export function buildHalfPointSteps(maxPoints) {
  const n = Number(maxPoints);
  if (!Number.isFinite(n) || n <= 0) return [0];
  if (n > 10) return [];
  const halfUnits = Math.round(n * 2);
  const steps = [];
  for (let h = 0; h <= halfUnits; h++) {
    steps.push(h / 2);
  }
  return steps;
}

export function computeAttemptTotalScore(answers = []) {
  const list = Array.isArray(answers) ? answers : [];
  const sum = list.reduce((acc, a) => {
    const t = a && a.teacher_score != null ? a.teacher_score : null;
    const ai = a && a.ai_score != null ? a.ai_score : 0;
    return acc + Number(t != null ? t : ai);
  }, 0);
  return Math.round(sum * 100) / 100;
}

export function findNextUnconfirmedAttemptId(attempts = [], currentAttemptId) {
  const list = Array.isArray(attempts) ? attempts : [];
  if (list.length === 0) return null;
  const idx = list.findIndex((a) => (a ? a.id : undefined) === currentAttemptId);
  const start = idx >= 0 ? idx + 1 : 0;
  for (let offset = 0; offset < list.length; offset++) {
    const candidate = list[(start + offset) % list.length];
    if (candidate && candidate.id !== currentAttemptId && candidate.status !== 'confirmed') {
      return candidate.id;
    }
  }
  return null;
}

export function classifyAnswerOutcome(earnedScore, maxPoints) {
  const earned = Number(earnedScore) || 0;
  const max = Number(maxPoints) || 0;
  if (max > 0 && earned >= max) return 'correct';
  if (earned > 0) return 'partial';
  return 'wrong';
}

export function buildQuickScoreOptions(maxPoints) {
  const max = Number(maxPoints);
  if (!Number.isFinite(max) || max <= 0) return { full: 0, half: 0, zero: 0 };
  const half = Math.round((max / 2) * 2) / 2;
  return { full: max, half, zero: 0 };
}

export function isModelAnswerUnlocked(serverNowIso, closeAtIso) {
  if (!serverNowIso || !closeAtIso) return false;
  const nowMs = Date.parse(serverNowIso);
  const closeMs = Date.parse(closeAtIso);
  if (!Number.isFinite(nowMs) || !Number.isFinite(closeMs)) return false;
  return nowMs >= closeMs;
}

export function computeOutputImageSize(cropW, cropH, maxEdge = 2200) {
  const w = Math.max(1, Number(cropW) || 0);
  const h = Math.max(1, Number(cropH) || 0);
  const cap = Math.max(1, Number(maxEdge) || 2200);
  const scale = Math.min(1, cap / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale
  };
}

export function rotateCropRect90CW(crop, srcWidth, srcHeight) {
  const sw = Math.max(1, Number(srcWidth) || 1);
  const sh = Math.max(1, Number(srcHeight) || 1);
  const x = Math.max(0, Number(crop ? crop.x : 0) || 0);
  const y = Math.max(0, Number(crop ? crop.y : 0) || 0);
  const w = Math.max(1, Math.min(sw - x, Number(crop ? crop.w : 1) || 1));
  const h = Math.max(1, Math.min(sh - y, Number(crop ? crop.h : 1) || 1));
  return {
    x: Math.max(0, Math.round(sh - (y + h))),
    y: Math.max(0, Math.round(x)),
    w: Math.max(1, Math.round(h)),
    h: Math.max(1, Math.round(w))
  };
}

export function isAnswerSolved(item) {
  if (!item) return false;
  if (String(item.selected_choice != null ? item.selected_choice : '').trim() !== '') return true;
  if (item.template_values && typeof item.template_values === 'object') {
    if (Object.values(item.template_values).some((v) => String(v != null ? v : '').trim() !== '')) return true;
  }
  return Boolean(item.photo_path || item.photo_preview_url || item.has_local_photo);
}

export function filterQuestionsUnified(items = [], { typeFilter = 'all', statusFilter = 'all' } = {}) {
  const list = Array.isArray(items) ? items : [];
  return list.filter((item) => {
    if (!item) return false;
    const qType = item.question_type || 'mcq';
    if (typeFilter === 'mcq' && qType !== 'mcq') return false;
    if (typeFilter === 'written' && qType === 'mcq') return false;

    if (statusFilter === 'all') return true;
    if (statusFilter === 'flagged') {
      return Boolean(item.ai_uncertain) || Boolean(item.photo_path) || qType !== 'mcq';
    }
    if (statusFilter === 'solved') return isAnswerSolved(item);
    if (statusFilter === 'unanswered' || statusFilter === 'unsolved') return !isAnswerSolved(item);

    const isUngraded = !item.outcome && item.earned_score == null && item.teacher_score == null && item.ai_score == null;
    if (isUngraded && (statusFilter === 'correct' || statusFilter === 'partial' || statusFilter === 'wrong')) {
      return false;
    }
    const earned = item.earned_score != null ? item.earned_score : (item.teacher_score != null ? item.teacher_score : (item.ai_score != null ? item.ai_score : 0));
    const maxPts = item.max_points != null ? item.max_points : 1;
    const outcome = item.outcome || classifyAnswerOutcome(earned, maxPts);
    if (statusFilter === 'correct') return outcome === 'correct';
    if (statusFilter === 'partial') return outcome === 'partial';
    if (statusFilter === 'wrong') return outcome === 'wrong';
    return true;
  });
}

export function maskApiKey(rawKey) {
  const k = String(rawKey != null ? rawKey : '').trim();
  if (k.length < 12) return '••••';
  return `${k.slice(0, 6)}•••${k.slice(-4)}`;
}

export function getPacificDayKey(now = new Date()) {
  const dt = now instanceof Date ? now : new Date(now);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(dt);
  } catch (_e) {
    return new Date(dt.getTime() - 8 * 3600000).toISOString().slice(0, 10);
  }
}

export function validateApiKeyFormInput(label, apiKey, dailyLimit = 20) {
  const cleanLabel = String(label != null ? label : '').trim();
  if (!cleanLabel) {
    return { ok: false, label: '', apiKey: '', dailyLimit: 20, error: 'اكتب اسم المعلم أو التسمية أولاً.' };
  }
  const cleanKey = String(apiKey != null ? apiKey : '').trim();
  if (!cleanKey) {
    return { ok: false, label: cleanLabel, apiKey: '', dailyLimit: 20, error: 'الصق مفتاح \u2066Gemini API\u2069 أولاً.' };
  }
  if (cleanKey.length < 20 || /\s/.test(cleanKey)) {
    return { ok: false, label: cleanLabel, apiKey: '', dailyLimit: 20, error: 'مفتاح \u2066Gemini API\u2069 غير صحيح (تأكد من نسخه كاملاً).' };
  }
  const parsedLimit = Math.round(Number(toAsciiDigits(dailyLimit)));
  const cleanLimit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(10000, parsedLimit) : 20;
  return { ok: true, label: cleanLabel, apiKey: cleanKey, dailyLimit: cleanLimit, error: '' };
}

const SHORT_CODE_RE = /^[a-z0-9][a-z0-9-]{1,23}$/;

export function normalizeExamShortCode(raw) {
  const s = toAsciiDigits(raw).trim().toLowerCase();
  return SHORT_CODE_RE.test(s) ? s : null;
}

export function parseExamLinkParams(search) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(String(search != null ? search : ''));
  const rawExam = String(params.get('exam') != null ? params.get('exam') : '').trim();
  const rawCode = String(params.get('c') != null ? params.get('c') : '').trim();
  const isTeacherPreview = params.get('teacher_preview') === '1';

  if (UUID_RE.test(rawExam)) {
    const normCode = normalizeExamShortCode(rawCode);
    return { examId: rawExam, examCode: normCode != null ? normCode : '', isTeacherPreview };
  }
  const code = normalizeExamShortCode(rawCode || rawExam);
  return { examId: '', examCode: code != null ? code : '', isTeacherPreview };
}

export function normalizeArabicName(raw) {
  return String(raw != null ? raw : '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function classifyAttemptLifecycle(attempt, nowMs = Date.now()) {
  const status = String(attempt && attempt.status != null ? attempt.status : '');
  if (status === 'confirmed') return 'confirmed';
  if (status === 'awaiting_teacher') return 'awaiting_teacher';
  if (status === 'grading') return 'grading';
  if (status === 'in_progress') {
    const deadlineMs = attempt && attempt.effective_deadline ? Date.parse(attempt.effective_deadline) : NaN;
    if (Number.isFinite(deadlineMs) && Number(nowMs) >= deadlineMs) {
      return 'expired_unsubmitted';
    }
    return 'live_solving';
  }
  return 'awaiting_teacher';
}

export function detectLoginIdentifierKind(raw) {
  const s = String(raw != null ? raw : '').trim();
  if (!s) return 'unknown';
  if (s.includes('@')) return 'teacher';
  if (normalizeEgyptPhone(s)) return 'student';
  return 'unknown';
}

export function findFirstUngradedIndex(deck, gradedIds = new Set()) {
  if (!Array.isArray(deck) || deck.length === 0) return 0;
  const idx = deck.findIndex(
    (ans) => !ans || ans.teacher_score === null || ans.teacher_score === undefined || Boolean(ans.ai_uncertain)
  );
  if (idx !== -1) return idx;
  const seen = gradedIds instanceof Set ? gradedIds : new Set(Array.isArray(gradedIds) ? gradedIds : []);
  if (seen.size > 0) {
    const unseenIdx = deck.findIndex((ans) => !seen.has(ans ? ans.id : undefined));
    if (unseenIdx !== -1) return unseenIdx;
  }
  return 0;
}

const ATTEMPT_EVENT_LABELS_AR = {
  warning_shown: '⚠️ ظهر تحذير أول للطالب (أول خروج من الامتحان)',
  tab_hidden: '🚪 خرج من شاشة الامتحان (بدّل تطبيق أو الشاشة قفلت)',
  tab_visible: '↩️ رجع لشاشة الامتحان',
  rapid_exits: '⚡ تبديل سريع متكرر (خرج ورجع ٣ مرات بسرعة)',
  session_resume: '🔄 أعاد فتح الامتحان (تحديث صفحة أو دخول من جهاز آخر)',
  camera_fallback_open: '📷 فتح الكاميرا أو معرض الصور لرفع خطوات الحل',
  window_blur: '🚪 خرج من نافذة الامتحان',
  window_focus: '↩️ رجع لنافذة الامتحان',
  fullscreen_exit: '⛶ خرج من وضع ملء الشاشة',
  split_screen: '🪟 فتح تقسيم الشاشة أو نافذة عائمة',
  copy_paste: '📋 محاولة نسخ أو لصق أو قائمة يمنى',
  screenshot_key: '📸 محاولة لقطة شاشة (PrintScreen)',
  devtools_key: '🛠️ محاولة فتح أدوات المطور',
  auto_submit_cheat: '🚨 تم التسليم التلقائي الإجباري بسبب تجاوز حد مخالفات الخروج'
};

export function formatAttemptEventAr(eventType) {
  const key = String(eventType != null ? eventType : '').trim();
  const label = ATTEMPT_EVENT_LABELS_AR[key];
  return label != null ? label : (key || '-');
}

export function safeStorageGet(storage, key, fallback = null) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return fallback;
    const val = storage.getItem(key);
    return val !== null && val !== undefined ? val : fallback;
  } catch (_e) {
    return fallback;
  }
}

export function safeStorageSet(storage, key, value) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(key, value);
    return true;
  } catch (_e) {
    return false;
  }
}

export function safeStorageRemove(storage, key) {
  try {
    if (!storage || typeof storage.removeItem !== 'function') return false;
    storage.removeItem(key);
    return true;
  } catch (_e) {
    return false;
  }
}

export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'idemp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const hasAbort = typeof AbortController !== 'undefined';
  const controller = hasAbort ? new AbortController() : null;
  let timer = null;
  const fetchOpts = controller ? Object.assign({}, options, { signal: controller.signal }) : options;
  const fetchPromise = fetch(url, fetchOpts);
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (controller) controller.abort();
      reject(new Error('TIMEOUT'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export function computeAttemptDurationSeconds(attempt) {
  if (attempt && attempt.started_at && attempt.submitted_at) {
    const startMs = Date.parse(attempt.started_at);
    const endMs = Date.parse(attempt.submitted_at);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      return Math.max(1, Math.round((endMs - startMs) / 1000));
    }
  }
  if (attempt && Array.isArray(attempt.answers)) {
    let total = 0;
    for (let i = 0; i < attempt.answers.length; i++) {
      const a = attempt.answers[i];
      total += Math.max(0, Number(a && a.total_seconds) || 0);
    }
    return Math.round(total);
  }
  return 0;
}

export function summarizeAttemptQuestionOutcomes(answers) {
  const out = { correctNums: [], partialNums: [], wrongNums: [] };
  if (!Array.isArray(answers) || answers.length === 0) return out;
  const sorted = answers
    .filter((a) => Boolean(a))
    .slice()
    .sort((a, b) => (Number(a.order_index) || 0) - (Number(b.order_index) || 0));
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const earned = a.teacher_score != null ? a.teacher_score : (a.ai_score != null ? a.ai_score : 0);
    const maxPts = a.max_points != null ? a.max_points : 1;
    const outcome = classifyAnswerOutcome(earned, maxPts);
    const num = Number(a.order_index) || i + 1;
    if (outcome === 'correct') out.correctNums.push(num);
    else if (outcome === 'partial') out.partialNums.push(num);
    else out.wrongNums.push(num);
  }
  return out;
}

export function buildWhatsAppPhoneUrl(rawPhone, messageText) {
  const normalized = normalizeEgyptPhone(rawPhone);
  if (!normalized) return '';
  const intl = '2' + normalized;
  return 'https://wa.me/' + intl + '?text=' + encodeURIComponent(String(messageText != null ? messageText : ''));
}

function formatCheatCountAr(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 1) return 'مرة واحدة';
  if (n === 2) return 'مرتين';
  return n + ' مرات';
}

export function buildWhatsAppExamReport(opts) {
  const o = opts || {};
  const recipient = o.recipient === 'student' ? 'student' : 'guardian';
  const studentName = String(o.studentName != null ? o.studentName : '').trim() || 'الطالب';
  const examTitle = String(o.examTitle != null ? o.examTitle : '').trim() || 'امتحان الرياضيات';
  const totalScore = Number(o.totalScore) || 0;
  const maxTotalScore = Number(o.maxTotalScore) || 0;
  const pct = maxTotalScore > 0 ? Math.round((totalScore / maxTotalScore) * 100) : 0;
  const durationSeconds = Number(o.durationSeconds) || 0;
  const durationStr = durationSeconds > 0 ? formatDurationAr(durationSeconds) : 'غير محددة';
  const cheatCount = Math.max(0, Math.floor(Number(o.cheatExitCount) || 0));
  const includeCheatNote = Boolean(o.includeCheatNote) && cheatCount > 0;
  const modelUnlocked = o.modelUnlocked !== false;
  const dashboardUrl = String(o.dashboardUrl != null ? o.dashboardUrl : 'https://ahmednou.github.io/ahmed-nour/my/').trim();

  if (recipient === 'student') {
    const lines = [
      'أهلاً يا بطل: ' + studentName,
      '',
      'نتيجة امتحان: ' + examTitle,
      '• الدرجة: ' + totalScore + ' / ' + maxTotalScore + ' (' + pct + '%)',
      '• مدة الحل: ' + durationStr
    ];
    const summary = summarizeAttemptQuestionOutcomes(o.answers);
    if (summary.correctNums.length > 0) {
      lines.push('• الأسئلة الصحيحة (' + summary.correctNums.length + '): ' + summary.correctNums.join('، '));
    }
    if (summary.partialNums.length > 0) {
      lines.push('• أسئلة بدرجة جزئية (' + summary.partialNums.length + '): ' + summary.partialNums.join('، '));
    }
    if (summary.wrongNums.length > 0) {
      lines.push('• الأسئلة الخاطئة (' + summary.wrongNums.length + '): ' + summary.wrongNums.join('، '));
    }
    if (includeCheatNote) {
      lines.push('• تنبيه: تم رصد خروجك من شاشة الامتحان ' + formatCheatCountAr(cheatCount) + ' أثناء الحل.');
    }
    lines.push('');
    if (modelUnlocked) {
      lines.push('افتح الموقع لمراجعة إجاباتك ونموذج الإجابة بالخطوات:');
    } else {
      lines.push('افتح الموقع لمتابعة تفاصيل درجتك (نموذج الإجابة يظهر تلقائياً بعد انتهاء موعد الامتحان):');
    }
    lines.push(dashboardUrl);
    lines.push('');
    lines.push('أ/ أحمد نورالدين');
    return lines.join('\n');
  }

  const gLines = [
    'السلام عليكم ورحمة الله وبركاته',
    'ولي أمر الطالب: ' + studentName,
    '',
    'تقرير نتيجة امتحان: ' + examTitle,
    '• الدرجة: ' + totalScore + ' / ' + maxTotalScore + ' (' + pct + '%)',
    '• مدة الحل: ' + durationStr
  ];
  if (includeCheatNote) {
    gLines.push('• تنبيه متابعة: تم رصد خروج الطالب من شاشة الامتحان ' + formatCheatCountAr(cheatCount) + ' أثناء الحل.');
  }
  gLines.push('');
  gLines.push('مع خالص التمنيات بالتوفيق،');
  gLines.push('أ/ أحمد نورالدين');
  return gLines.join('\n');
}

export function isFrameMostlyBlack(rgbaData, opts) {
  if (!rgbaData || typeof rgbaData.length !== 'number' || rgbaData.length < 4) {
    return false;
  }
  const o = opts || {};
  const maxAvgLuma = typeof o.maxAvgLuma === 'number' ? o.maxAvgLuma : 14;
  const maxBrightRatio = typeof o.maxBrightRatio === 'number' ? o.maxBrightRatio : 0.02;
  const brightPixelThreshold = typeof o.brightPixelThreshold === 'number' ? o.brightPixelThreshold : 28;

  let sumLuma = 0;
  let brightCount = 0;
  let pixelCount = 0;
  for (let i = 0; i + 3 < rgbaData.length; i += 4) {
    const r = Number(rgbaData[i]) || 0;
    const g = Number(rgbaData[i + 1]) || 0;
    const b = Number(rgbaData[i + 2]) || 0;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    sumLuma += luma;
    if (luma >= brightPixelThreshold) brightCount += 1;
    pixelCount += 1;
  }
  if (pixelCount === 0) return false;
  return (sumLuma / pixelCount) < maxAvgLuma && (brightCount / pixelCount) < maxBrightRatio;
}

export function normalizeRotationDeg(deg) {
  const n = Math.round((Number(deg) || 0) / 90) * 90;
  return ((n % 360) + 360) % 360;
}

export function computeRotatedBoxSize(width, height, angleDeg) {
  const w = Math.max(0, Number(width) || 0);
  const h = Math.max(0, Number(height) || 0);
  const deg = normalizeRotationDeg(angleDeg);
  if (deg === 90 || deg === 270) {
    return { width: h, height: w };
  }
  return { width: w, height: h };
}

export function normalizeMaxCheatExits(raw) {
  const s = toAsciiDigits(raw).trim();
  if (!s) return 0;
  const n = Math.floor(Number(s));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 20 ? 20 : n;
}

export function shouldAutoSubmitForCheating(cheatExitCount, maxCheatExits) {
  const limit = normalizeMaxCheatExits(maxCheatExits);
  if (limit <= 0) return false;
  const count = Math.max(0, Math.floor(Number(cheatExitCount) || 0));
  return count >= limit;
}

export function isLikelySplitScreen(metrics) {
  const m = metrics || {};
  const innerW = Number(m.innerWidth) || 0;
  const innerH = Number(m.innerHeight) || 0;
  const baseW = Number(m.baselineWidth) || 0;
  const baseH = Number(m.baselineHeight) || 0;
  if (!innerW || !innerH || !baseW || !baseH) return false;
  if (innerW < baseW * 0.75) return true;
  if (innerH < baseH * 0.70) return !Boolean(m.isInputFocused);
  return false;
}
