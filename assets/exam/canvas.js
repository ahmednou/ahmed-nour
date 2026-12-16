import { tokenizeKeepMathChunks, isolateCanvasMathText } from '../core/exam-core.js';

function wrapArabicLines(ctx, text, maxWidth) {
  const tokens = tokenizeKeepMathChunks(text);
  const lines = [];
  let line = '';

  const pushWrapped = (word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  };

  for (const tok of tokens) {
    const isPunct = tok === '،' || tok === '؛' || tok === '.' || tok === ':';
    const test = line ? (isPunct ? `${line}${tok}` : `${line} ${tok}`) : tok;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else if (!line && tok.includes(' ')) {
      for (const w of tok.split(' ')) pushWrapped(w);
    } else {
      if (line) lines.push(line);
      line = tok;
    }
  }
  if (line) lines.push(line);
  return lines;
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
  const cssWidth = Math.max(260, Math.floor(innerW) - 2);
  const ctx = canvasEl.getContext('2d');

  ctx.font = '700 18px Cairo, sans-serif';
  const lines = wrapArabicLines(ctx, promptText, cssWidth - 36);
  const lineHeight = 32;
  const textHeight = Math.max(60, lines.length * lineHeight + 28);

  let img = null;
  let imgHeight = 0;
  if (diagramUrl) {
    img = await new Promise((resolve) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = diagramUrl;
    });
    if (img) {
      const scale = Math.min(1, (cssWidth - 36) / img.width);
      imgHeight = Math.round(img.height * scale) + 16;
    }
  }

  const totalHeight = textHeight + imgHeight + 48;
  canvasEl.width = cssWidth * dpr;
  canvasEl.height = totalHeight * dpr;
  canvasEl.style.width = `${cssWidth}px`;
  canvasEl.style.height = `${totalHeight}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cssWidth, totalHeight);

  // Faint diagonal watermark (student name + phone)
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 13px Cairo, sans-serif';
  ctx.translate(cssWidth / 2, totalHeight / 2);
  ctx.rotate(-0.35);
  for (let y = -totalHeight; y <= totalHeight; y += 64) {
    for (let x = -cssWidth; x <= cssWidth; x += 220) {
      ctx.fillText(watermarkText || 'نموذج امتحان', x, y);
    }
  }
  ctx.restore();

  // Subtle notice at bottom for external photo inspection
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = '#475569';
  ctx.font = '600 10px Cairo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(examNotice || 'Live Exam — Do Not Solve Externally', 10, totalHeight - 8);
  ctx.restore();

  // Arabic RTL prompt text
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 18px Cairo, sans-serif';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  let y = 30;
  for (const ln of lines) {
    const safeLine = isolateCanvasMathText(ln);
    ctx.fillText(safeLine, cssWidth - 18, y);
    y += lineHeight;
  }
  ctx.restore();

  if (img) {
    const drawW = Math.min(img.width, cssWidth - 36);
    const drawH = (img.height / img.width) * drawW;
    ctx.drawImage(img, (cssWidth - drawW) / 2, textHeight, drawW, drawH);
  }
}
