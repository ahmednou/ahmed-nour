import {
  tokenizeKeepMathChunks,
  isolateCanvasMathText,
  parseVectorRuns,
  stripVectorMarkup,
  splitCanvasParagraphs
} from '../core/exam-core.js';

function measureVisible(ctx, text) {
  return ctx.measureText(stripVectorMarkup(text)).width;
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
      if (measureVisible(ctx, test) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    };

    for (const tok of tokens) {
      const isPunct = tok === '،' || tok === '؛' || tok === '.' || tok === ':';
      const test = line ? (isPunct ? `${line}${tok}` : `${line} ${tok}`) : tok;
      if (measureVisible(ctx, test) <= maxWidth) {
        line = test;
      } else if (!line && tok.includes(' ') && !tok.includes('(')) {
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
  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent || 15;
  const arrowY = Math.round(baselineY - Math.max(18, Math.min(28, ascent + 6)));
  const pad = Math.min(3, width * 0.12);
  const halfMin = 7;
  const centerX = rightX - width / 2;
  const leftEnd = Math.min(centerX - halfMin, rightX - width + pad);
  const rightEnd = Math.max(centerX + halfMin, rightX - pad);

  ctx.save();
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

function drawRtlLineWithVectors(ctx, line, startRightX, baselineY) {
  const runs = parseVectorRuns(line);
  const hasVec = runs.some((r) => r.type === 'vec');
  if (!hasVec) {
    ctx.fillText(isolateCanvasMathText(line), startRightX, baselineY);
    return;
  }

  // Chromium Canvas 2D aligns textAlign='left' + manual RTL cursor advance accurately on Arabic runs
  ctx.save();
  ctx.textAlign = 'left';
  const spaceW = ctx.measureText('\u00A0').width;
  let cursorX = startRightX;
  for (const run of runs) {
    if (run.type === 'vec') {
      const w = ctx.measureText(run.val).width;
      cursorX -= w;
      ctx.fillText(run.val, cursorX, baselineY);
      drawVectorArrow(ctx, cursorX + w, w, baselineY, run.val);
    } else {
      const lead = (run.val.match(/^\s+/) || [''])[0].length;
      const trail = (run.val.match(/\s+$/) || [''])[0].length;
      const core = run.val.trim();
      cursorX -= lead * spaceW;
      if (core) {
        const safe = isolateCanvasMathText(core);
        const w = ctx.measureText(safe).width;
        cursorX -= w;
        ctx.fillText(safe, cursorX, baselineY);
      }
      cursorX -= trail * spaceW;
    }
  }
  ctx.restore();
}

export async function renderQuestionCanvas(
  canvasEl,
  { promptText, diagramUrl, watermarkText, examNotice }
) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const parent = canvasEl.parentElement;
  const cs = parent ? getComputedStyle(parent) : null;
  const padX = cs ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0;
  const innerW = parent ? parent.clientWidth - padX : 440;
  const cssWidth = Math.max(240, Math.floor(innerW) - 2);
  const ctx = canvasEl.getContext('2d');

  const hasVectors = /\[v:[^\]]+\]/.test(String(promptText ?? ''));
  const textFont = "700 20px 'Segoe UI', Tahoma, Cairo, sans-serif";
  ctx.font = textFont;
  const lines = wrapArabicLines(ctx, promptText, cssWidth - 36);
  const lineHeight = hasVectors ? 46 : 38;
  const blankHeight = 16;
  const topPad = hasVectors ? 42 : 34;
  const linesHeight = lines.reduce((acc, ln) => acc + (ln === '' ? blankHeight : lineHeight), 0);
  const textHeight = Math.max(76, linesHeight + (hasVectors ? 28 : 20));

  let img = null;
  let drawW = 0;
  let drawH = 0;
  let imgHeight = 0;
  if (diagramUrl) {
    img = await new Promise((resolve) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = diagramUrl;
    });
    if (img && img.width > 0) {
      const scale = Math.min(1.35, (cssWidth - 24) / img.width);
      drawW = Math.round(img.width * scale);
      drawH = Math.round(img.height * scale);
      imgHeight = drawH + 16;
    }
  }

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
  ctx.font = textFont;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  let y = topPad;
  for (const ln of lines) {
    if (ln === '') {
      y += blankHeight;
      continue;
    }
    drawRtlLineWithVectors(ctx, ln, cssWidth - 18, y);
    y += lineHeight;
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
