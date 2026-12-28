import {
  tokenizeKeepMathChunks,
  isolateCanvasMathText,
  stripVectorMarkup,
  splitCanvasParagraphs,
  parseSupRuns,
  parseCanvasLineSegments,
  needsSegmentedCanvasDraw
} from '../core/exam-core.js?v=20261227a';

const MAIN_FONT = "700 20px 'Segoe UI', Tahoma, Cairo, sans-serif";
const SUP_FONT = "700 13px 'Segoe UI', Tahoma, Cairo, sans-serif";
const FRAC_FONT = "700 16px 'Segoe UI', Tahoma, Cairo, sans-serif";
const FRAC_SUP_FONT = "700 11px 'Segoe UI', Tahoma, Cairo, sans-serif";
const FRAC_PAD_X = 8;
const FRAC_MARGIN_X = 4;
const FRAC_BAR_OFFSET = 7;
const SQRT_HOOK_W = 14;
const SQRT_PAD_R = 4;

const diagramCache = new Map();
const MAX_PREFETCH_CONCURRENT = 2;
const prefetchQueue = [];
const prefetchQueuedSet = new Set();
let activePrefetchCount = 0;
let activeDirectCount = 0;

function startDiagramFetch(key) {
  const p = new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => {
      diagramCache.delete(key);
      resolve(null);
    };
    im.src = key;
  });
  diagramCache.set(key, p);
  return p;
}

function removeFromPrefetchQueue(key) {
  if (!prefetchQueuedSet.has(key)) return;
  prefetchQueuedSet.delete(key);
  const idx = prefetchQueue.indexOf(key);
  if (idx !== -1) prefetchQueue.splice(idx, 1);
}

function pumpPrefetchQueue() {
  if (activeDirectCount > 0) return;
  while (activePrefetchCount < MAX_PREFETCH_CONCURRENT && prefetchQueue.length > 0) {
    const key = prefetchQueue.shift();
    prefetchQueuedSet.delete(key);
    if (!key || diagramCache.has(key)) continue;
    activePrefetchCount += 1;
    startDiagramFetch(key).then(() => {
      activePrefetchCount = Math.max(0, activePrefetchCount - 1);
      pumpPrefetchQueue();
    });
  }
}

function loadCachedDiagram(url) {
  const key = String(url != null ? url : '').trim();
  if (!key) return Promise.resolve(null);
  if (diagramCache.has(key)) return diagramCache.get(key);
  // High-priority active question diagram gets the full pipe before prefetch resumes
  removeFromPrefetchQueue(key);
  activeDirectCount += 1;
  const p = startDiagramFetch(key);
  p.then(() => {
    activeDirectCount = Math.max(0, activeDirectCount - 1);
    pumpPrefetchQueue();
  });
  return p;
}

export function prefetchExamDiagrams(urls) {
  if (!Array.isArray(urls)) return;
  for (let i = 0; i < urls.length; i++) {
    const key = String(urls[i] != null ? urls[i] : '').trim();
    if (!key || diagramCache.has(key) || prefetchQueuedSet.has(key)) continue;
    prefetchQueuedSet.add(key);
    prefetchQueue.push(key);
  }
  pumpPrefetchQueue();
}

function measureTextWithSup(ctx, text, baseFont, supFont) {
  const runs = parseSupRuns(text);
  let w = 0;
  ctx.save();
  for (const r of runs) {
    ctx.font = r.type === 'sup' ? supFont : baseFont;
    w += ctx.measureText(r.val).width;
  }
  ctx.restore();
  return w;
}

function drawTextWithSup(ctx, text, anchorX, baselineY, baseFont, supFont, supLift, dir) {
  const runs = parseSupRuns(text);
  ctx.save();
  ctx.direction = dir === 'rtl' ? 'rtl' : 'ltr';
  if (dir === 'rtl') {
    ctx.textAlign = 'right';
    let cursorX = anchorX;
    for (const r of runs) {
      if (!r.val) continue;
      ctx.font = r.type === 'sup' ? supFont : baseFont;
      const w = ctx.measureText(r.val).width;
      const y = r.type === 'sup' ? baselineY - supLift : baselineY;
      ctx.fillText(r.val, cursorX, y);
      cursorX -= w;
    }
  } else {
    ctx.textAlign = 'left';
    let cursorX = anchorX;
    for (const r of runs) {
      if (!r.val) continue;
      ctx.font = r.type === 'sup' ? supFont : baseFont;
      const w = ctx.measureText(r.val).width;
      const y = r.type === 'sup' ? baselineY - supLift : baselineY;
      ctx.fillText(r.val, cursorX, y);
      cursorX += w;
    }
  }
  ctx.restore();
}

function measureFractionWidth(ctx, tok) {
  const numW = measureTextWithSup(ctx, tok.num, FRAC_FONT, FRAC_SUP_FONT);
  const denW = measureTextWithSup(ctx, tok.den, FRAC_FONT, FRAC_SUP_FONT);
  return Math.max(numW, denW) + FRAC_PAD_X * 2 + FRAC_MARGIN_X * 2;
}

function measureToken(ctx, tok) {
  if (tok.type === 'frac') return measureFractionWidth(ctx, tok);
  if (tok.type === 'sqrt') {
    return SQRT_HOOK_W + measureTextWithSup(ctx, tok.val, MAIN_FONT, SUP_FONT) + SQRT_PAD_R;
  }
  if (tok.type === 'vec') {
    ctx.save();
    ctx.font = MAIN_FONT;
    const w = ctx.measureText(tok.val).width;
    ctx.restore();
    return w;
  }
  return measureTextWithSup(ctx, tok.val, MAIN_FONT, SUP_FONT);
}

function measureLine(ctx, line) {
  const s = String(line != null ? line : '');
  if (!needsSegmentedCanvasDraw(s)) {
    ctx.save();
    ctx.font = MAIN_FONT;
    const w = ctx.measureText(stripVectorMarkup(s)).width;
    ctx.restore();
    return w;
  }
  const segs = parseCanvasLineSegments(s);
  let total = 0;
  for (const seg of segs) {
    for (const tok of seg.tokens) {
      total += measureToken(ctx, tok);
    }
  }
  return total;
}

function getLineMetrics(line) {
  if (line === '') return { height: 16, baselineOffset: 0 };
  const segs = parseCanvasLineSegments(line);
  let hasFrac = false;
  let hasVec = false;
  let hasSqrt = false;
  for (const seg of segs) {
    for (const tok of seg.tokens) {
      if (tok.type === 'frac') hasFrac = true;
      else if (tok.type === 'vec') hasVec = true;
      else if (tok.type === 'sqrt') hasSqrt = true;
    }
  }
  if (hasFrac) return { height: 68, baselineOffset: 38 };
  if (hasVec) return { height: 46, baselineOffset: 32 };
  if (hasSqrt) return { height: 42, baselineOffset: 28 };
  return { height: 38, baselineOffset: 26 };
}

function wrapArabicLines(ctx, text, maxWidth) {
  const paragraphs = splitCanvasParagraphs(text);
  const lines = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const tokens = tokenizeKeepMathChunks(trimmed);
    let line = '';

    const pushWrapped = (word) => {
      const test = line ? `${line} ${word}` : word;
      if (measureLine(ctx, test) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    };

    for (const tok of tokens) {
      const isPunct = tok === '،' || tok === '؛' || tok === '.' || tok === ':';
      const test = line ? (isPunct ? `${line}${tok}` : `${line} ${tok}`) : tok;
      if (measureLine(ctx, test) <= maxWidth) {
        line = test;
      } else if (!line && tok.includes(' ') && !tok.includes('(') && !tok.includes('\u2066') && !tok.includes('[frac(') && !tok.includes('[sqrt(')) {
        for (const w of tok.match(/\[v:[^\]]+\]|\S+/g) || []) pushWrapped(w);
      } else {
        if (line) lines.push(line);
        line = tok;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawVectorArrow(ctx, rightX, width, baselineY, text) {
  ctx.save();
  ctx.font = MAIN_FONT;
  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent || 15;
  const arrowY = Math.round(baselineY - Math.max(18, Math.min(28, ascent + 6)));
  const pad = Math.min(3, width * 0.12);
  const halfMin = 7;
  const centerX = rightX - width / 2;
  const leftEnd = Math.min(centerX - halfMin, rightX - width + pad);
  const rightEnd = Math.max(centerX + halfMin, rightX - pad);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // Left-pointing vector arrow matching Egyptian Arabic RTL textbooks
  ctx.moveTo(rightEnd, arrowY);
  ctx.lineTo(leftEnd, arrowY);
  ctx.moveTo(leftEnd + 4.5, arrowY - 3.8);
  ctx.lineTo(leftEnd, arrowY);
  ctx.lineTo(leftEnd + 4.5, arrowY + 3.8);
  ctx.stroke();
  ctx.restore();
}

function drawFraction(ctx, leftX, width, baselineY, tok, dir) {
  const barLeft = leftX + FRAC_MARGIN_X;
  const barRight = leftX + width - FRAC_MARGIN_X;
  const barY = baselineY - FRAC_BAR_OFFSET;
  const centerX = leftX + width / 2;

  const numW = measureTextWithSup(ctx, tok.num, FRAC_FONT, FRAC_SUP_FONT);
  const denW = measureTextWithSup(ctx, tok.den, FRAC_FONT, FRAC_SUP_FONT);

  if (dir === 'rtl') {
    drawTextWithSup(ctx, tok.num, centerX + numW / 2, barY - 7, FRAC_FONT, FRAC_SUP_FONT, 6, 'rtl');
    drawTextWithSup(ctx, tok.den, centerX + denW / 2, barY + 19, FRAC_FONT, FRAC_SUP_FONT, 6, 'rtl');
  } else {
    drawTextWithSup(ctx, tok.num, centerX - numW / 2, barY - 7, FRAC_FONT, FRAC_SUP_FONT, 6, 'ltr');
    drawTextWithSup(ctx, tok.den, centerX - denW / 2, barY + 19, FRAC_FONT, FRAC_SUP_FONT, 6, 'ltr');
  }

  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(barLeft, barY);
  ctx.lineTo(barRight, barY);
  ctx.stroke();
  ctx.restore();
}

function drawSqrt(ctx, leftX, width, baselineY, innerVal, dir) {
  const rightX = leftX + width;
  const topY = baselineY - 19;
  const botY = baselineY + 2;
  const midY = baselineY - 7;

  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (dir === 'rtl') {
    // Egyptian Arabic RTL radical hook on the right, vinculum extending left
    ctx.moveTo(rightX - 1, midY);
    ctx.lineTo(rightX - 5, botY);
    ctx.lineTo(rightX - 11, topY);
    ctx.lineTo(leftX + 2, topY);
  } else {
    // Standard LTR radical hook on the left, vinculum extending right
    ctx.moveTo(leftX + 1, midY);
    ctx.lineTo(leftX + 5, botY);
    ctx.lineTo(leftX + 11, topY);
    ctx.lineTo(rightX - 2, topY);
  }
  ctx.stroke();
  ctx.restore();

  if (dir === 'rtl') {
    drawTextWithSup(ctx, innerVal, rightX - SQRT_HOOK_W, baselineY, MAIN_FONT, SUP_FONT, 8, 'rtl');
  } else {
    drawTextWithSup(ctx, innerVal, leftX + SQRT_HOOK_W, baselineY, MAIN_FONT, SUP_FONT, 8, 'ltr');
  }
}

function drawRichRtlLine(ctx, line, startRightX, baselineY, maxWidth) {
  if (!needsSegmentedCanvasDraw(line)) {
    ctx.save();
    ctx.font = MAIN_FONT;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    const safeText = '\u202B' + isolateCanvasMathText(line) + '\u202C';
    ctx.fillText(safeText, startRightX, baselineY, maxWidth > 0 ? maxWidth : undefined);
    ctx.restore();
    return;
  }

  const segs = parseCanvasLineSegments(line);
  const totalW = measureLine(ctx, line);
  const scale = maxWidth > 0 && totalW > maxWidth ? maxWidth / totalW : 1;

  ctx.save();
  if (scale < 1) {
    ctx.translate(startRightX, baselineY);
    ctx.scale(scale, scale);
    ctx.translate(-startRightX, -baselineY);
  }

  let cursorX = startRightX;
  for (const seg of segs) {
    if (seg.dir === 'ltr') {
      const segW = seg.tokens.reduce((acc, tok) => acc + measureToken(ctx, tok), 0);
      cursorX -= segW;
      let lx = cursorX;
      for (const tok of seg.tokens) {
        const tw = measureToken(ctx, tok);
        if (tok.type === 'frac') {
          drawFraction(ctx, lx, tw, baselineY, tok, 'ltr');
        } else if (tok.type === 'sqrt') {
          drawSqrt(ctx, lx, tw, baselineY, tok.val, 'ltr');
        } else if (tok.type === 'vec') {
          ctx.save();
          ctx.font = MAIN_FONT;
          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.fillText(tok.val, lx, baselineY);
          ctx.restore();
          drawVectorArrow(ctx, lx + tw, tw, baselineY, tok.val);
        } else {
          drawTextWithSup(ctx, tok.val, lx, baselineY, MAIN_FONT, SUP_FONT, 8, 'ltr');
        }
        lx += tw;
      }
    } else {
      for (const tok of seg.tokens) {
        const tw = measureToken(ctx, tok);
        if (tok.type === 'frac') {
          cursorX -= tw;
          drawFraction(ctx, cursorX, tw, baselineY, tok, 'rtl');
        } else if (tok.type === 'sqrt') {
          cursorX -= tw;
          drawSqrt(ctx, cursorX, tw, baselineY, tok.val, 'rtl');
        } else if (tok.type === 'vec') {
          cursorX -= tw;
          ctx.save();
          ctx.font = MAIN_FONT;
          ctx.direction = 'rtl';
          ctx.textAlign = 'left';
          ctx.fillText(tok.val, cursorX, baselineY);
          ctx.restore();
          drawVectorArrow(ctx, cursorX + tw, tw, baselineY, tok.val);
        } else {
          drawTextWithSup(ctx, tok.val, cursorX, baselineY, MAIN_FONT, SUP_FONT, 8, 'rtl');
          cursorX -= tw;
        }
      }
    }
  }
  ctx.restore();
}

export async function renderQuestionCanvas(
  canvasEl,
  { promptText, diagramUrl, watermarkText, examNotice, isStale }
) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const parent = canvasEl.parentElement;
  const cs = parent ? getComputedStyle(parent) : null;
  const padX = cs ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0;
  const innerW = parent ? parent.clientWidth - padX : 440;
  const cssWidth = Math.max(240, Math.floor(innerW) - 2);
  const ctx = canvasEl.getContext('2d');

  const maxTextWidth = cssWidth - 36;
  ctx.font = MAIN_FONT;
  const lines = wrapArabicLines(ctx, promptText, maxTextWidth);
  const lineMetrics = lines.map((ln) => getLineMetrics(ln));
  const linesHeight = lineMetrics.reduce((acc, m) => acc + m.height, 0);
  const topPad = 14;
  const textHeight = Math.max(76, linesHeight + topPad + 16);

  let img = null;
  let drawW = 0;
  let drawH = 0;
  let imgHeight = 0;
  if (diagramUrl) {
    img = await loadCachedDiagram(diagramUrl);
    if (isStale && isStale()) return;
    if (img && img.width > 0) {
      const scale = Math.min(1.35, (cssWidth - 24) / img.width);
      drawW = Math.round(img.width * scale);
      drawH = Math.round(img.height * scale);
      imgHeight = drawH + 16;
    }
  }
  if (isStale && isStale()) return;

  const totalHeight = textHeight + imgHeight + 44;
  canvasEl.width = cssWidth * dpr;
  canvasEl.height = totalHeight * dpr;
  canvasEl.style.width = `${cssWidth}px`;
  canvasEl.style.height = `${totalHeight}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cssWidth, totalHeight);

  // Faint diagonal watermark clipped above the bottom notice
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, cssWidth, Math.max(0, totalHeight - 24));
  ctx.clip();
  ctx.globalAlpha = 0.045;
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 13px Cairo, sans-serif';
  ctx.translate(cssWidth / 2, totalHeight / 2);
  ctx.rotate(-0.35);
  for (let y = -totalHeight; y <= totalHeight; y += 96) {
    for (let x = -cssWidth; x <= cssWidth; x += 260) {
      ctx.fillText(watermarkText || 'نموذج امتحان', x, y);
    }
  }
  ctx.restore();

  // Subtle notice at bottom for external photo inspection
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#475569';
  ctx.font = '600 10px Cairo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(examNotice || 'Live Exam — Do Not Solve Externally', 10, totalHeight - 8);
  ctx.restore();

  // Arabic RTL prompt text
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.font = MAIN_FONT;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  let y = topPad;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const m = lineMetrics[i];
    if (ln !== '') {
      drawRichRtlLine(ctx, ln, cssWidth - 18, y + m.baselineOffset, maxTextWidth);
    }
    y += m.height;
  }
  ctx.restore();

  if (img && drawW > 0) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (cssWidth - drawW) / 2, textHeight, drawW, drawH);
    ctx.restore();
  }
}
