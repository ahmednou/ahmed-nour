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
  const cssWidth = Math.max(240, Math.floor(innerW) - 2);
  const ctx = canvasEl.getContext('2d');

  const textFont = "700 20px 'Segoe UI', Tahoma, Cairo, sans-serif";
  ctx.font = textFont;
  const lines = wrapArabicLines(ctx, promptText, cssWidth - 36);
  const lineHeight = 36;
  const textHeight = Math.max(68, lines.length * lineHeight + 28);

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

  const totalHeight = textHeight + imgHeight + 48;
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
  let y = 32;
  for (const ln of lines) {
    const safeLine = isolateCanvasMathText(ln);
    ctx.fillText(safeLine, cssWidth - 18, y);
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
