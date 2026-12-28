import { computeOutputImageSize, rotateCropRect90CW, isFrameMostlyBlack } from '../core/exam-core.js?v=20261227a';

function isCanvasMostlyBlack(canvas) {
  if (!canvas || !canvas.width || !canvas.height) return false;
  var probe = null;
  try {
    probe = document.createElement('canvas');
    probe.width = 48;
    probe.height = 48;
    var pctx = probe.getContext('2d');
    if (!pctx) return false;
    pctx.drawImage(canvas, 0, 0, 48, 48);
    var imgData = pctx.getImageData(0, 0, 48, 48);
    return isFrameMostlyBlack(imgData.data);
  } catch (_e) {
    return false;
  } finally {
    if (probe) {
      probe.width = 0;
      probe.height = 0;
    }
  }
}

function dataUrlToBlob(dataUrl) {
  try {
    var parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    var byteStr = atob(parts[1]);
    var bytes = new Uint8Array(byteStr.length);
    for (var i = 0; i < byteStr.length; i++) {
      bytes[i] = byteStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'image/jpeg' });
  } catch (_e) {
    return null;
  }
}

function getAdaptiveCompressionOptions() {
  var conn = typeof navigator !== 'undefined' && navigator
    ? (navigator.connection || navigator.mozConnection || navigator.webkitConnection || null)
    : null;
  var eff = conn && conn.effectiveType ? String(conn.effectiveType).toLowerCase() : '';
  var slow = Boolean(conn && (conn.saveData === true || eff === 'slow-2g' || eff === '2g'));
  if (slow) {
    return { maxEdge: 1200, quality: 0.68 };
  }
  return { maxEdge: 1500, quality: 0.76 };
}

function compressCroppedCanvas(sourceCanvas, crop, maxEdge = 1500, quality = 0.76) {
  const { width, height } = computeOutputImageSize(crop.w, crop.h, maxEdge);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);

  if (isCanvasMostlyBlack(out)) {
    out.width = 0;
    out.height = 0;
    return Promise.resolve({
      ok: false,
      error: 'الصورة المقصوصة سوداء أو فارغة — أعد التصوير في إضاءة واضحة أو اختر صورة من الجهاز.'
    });
  }

  return new Promise((resolve) => {
    const finishWithBlob = (rawBlob) => {
      let finalBlob = rawBlob && rawBlob.size > 0 ? rawBlob : null;
      let fallbackDataUrl = null;
      if (!finalBlob) {
        try {
          fallbackDataUrl = out.toDataURL('image/jpeg', quality);
          finalBlob = dataUrlToBlob(fallbackDataUrl);
        } catch (_e) {
          finalBlob = null;
        }
      }
      if (!finalBlob || !finalBlob.size) {
        out.width = 0;
        out.height = 0;
        resolve({
          ok: false,
          error: 'تعذر تجهيز الصورة على هذا الجهاز — حاول مرة أخرى أو اختر صورة من المعرض.'
        });
        return;
      }
      let previewUrl = '';
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        try {
          previewUrl = URL.createObjectURL(finalBlob);
        } catch (_e) {
          previewUrl = '';
        }
      }
      if (!previewUrl) {
        try {
          previewUrl = fallbackDataUrl || out.toDataURL('image/jpeg', quality);
        } catch (_e) {
          previewUrl = '';
        }
      }
      out.width = 0;
      out.height = 0;
      resolve({
        ok: true,
        blob: finalBlob,
        dataUrl: previewUrl,
        sizeKB: Math.round(finalBlob.size / 1024)
      });
    };

    if (typeof out.toBlob === 'function') {
      try {
        out.toBlob((blob) => finishWithBlob(blob), 'image/jpeg', quality);
      } catch (_e) {
        finishWithBlob(null);
      }
    } else {
      finishWithBlob(null);
    }
  });
}

export function openCameraCropModal({ onCropped, onFallbackStateChange, onClose }) {
  const modal = document.createElement('div');
  modal.className = 'cam-modal';
  const chromeEl = document.getElementById('exam-chrome');
  const chromeHeight = (chromeEl ? chromeEl.getBoundingClientRect().height : 0) || 58;
  modal.style.top = `${Math.ceil(chromeHeight)}px`;
  modal.innerHTML = `
    <div style="color:#fff;display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong id="cam-title">وجّه الكاميرا نحو خطوات السؤال</strong>
      <button type="button" id="cam-close" class="btn-secondary" style="padding:6px 12px;">إغلاق</button>
    </div>
    <div class="cam-stage">
      <video id="cam-video" autoplay playsinline muted></video>
      <div id="cam-fallback-msg" class="cam-fallback-msg hidden">
        لا توجد كاميرا متاحة على هذا الجهاز — اضغط «اختيار صورة من الجهاز» لرفع صورة خطوات الحل.
      </div>
      <canvas id="cam-crop-canvas" class="hidden"></canvas>
    </div>
    <div id="cam-inline-error" class="cam-error-banner hidden" role="alert"></div>
    <div class="cam-actions" id="cam-live-bar">
      <button type="button" id="cam-snap" class="btn-primary" style="flex:1;" disabled>التقاط الصورة 📸</button>
      <label for="cam-file-input" id="cam-file-label" class="btn-secondary" style="flex:1;text-align:center;cursor:pointer;">
        📁 اختيار صورة من الجهاز
      </label>
      <input id="cam-file-input" type="file" accept="image/*" class="sr-only">
    </div>
    <div class="cam-actions hidden" id="cam-crop-bar">
      <button type="button" id="cam-retake" class="btn-secondary" style="flex:1;">إعادة الاختيار</button>
      <button type="button" id="cam-rotate" class="btn-secondary" style="flex:1;">↻ تدوير ٩٠°</button>
      <button type="button" id="cam-confirm" class="btn-primary" style="flex:2;">اعتماد القص والحفظ ✓</button>
    </div>
  `;
  document.body.appendChild(modal);

  const video = modal.querySelector('#cam-video');
  const fallbackMsg = modal.querySelector('#cam-fallback-msg');
  const snapBtn = modal.querySelector('#cam-snap');
  const fileLabel = modal.querySelector('#cam-file-label');
  const fileInput = modal.querySelector('#cam-file-input');
  const cropCanvas = modal.querySelector('#cam-crop-canvas');
  const liveBar = modal.querySelector('#cam-live-bar');
  const cropBar = modal.querySelector('#cam-crop-bar');
  const titleEl = modal.querySelector('#cam-title');
  const inlineErrorEl = modal.querySelector('#cam-inline-error');

  const setCamError = (msg) => {
    if (!inlineErrorEl) return;
    if (msg) {
      inlineErrorEl.textContent = msg;
      inlineErrorEl.classList.remove('hidden');
    } else {
      inlineErrorEl.textContent = '';
      inlineErrorEl.classList.add('hidden');
    }
  };

  let stream = null;
  let closed = false;
  let cameraAvailable = false;
  let usedFileFallback = false;
  let sourceCanvas = null;
  let crop = { x: 40, y: 40, w: 200, h: 200 };
  let dragMode = null;
  let dragStart = null;

  const hasPointer = typeof window.PointerEvent !== 'undefined';
  let videoObjectUrl = null;

  const onKeyDown = (e) => {
    if (e.key === 'Escape') cleanup();
  };

  const cleanup = () => {
    closed = true;
    if (hasPointer) {
      window.removeEventListener('pointermove', moveDrag);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    } else {
      window.removeEventListener('touchmove', moveDrag);
      window.removeEventListener('touchend', endDrag);
      window.removeEventListener('touchcancel', endDrag);
    }
    window.removeEventListener('keydown', onKeyDown);
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(false);
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (videoObjectUrl) {
      try { URL.revokeObjectURL(videoObjectUrl); } catch (_e) { /* ignore */ }
      videoObjectUrl = null;
    }
    if (sourceCanvas) {
      sourceCanvas.width = 0;
      sourceCanvas.height = 0;
      sourceCanvas = null;
    }
    cropCanvas.width = 0;
    cropCanvas.height = 0;
    modal.remove();
    if (typeof onClose === 'function') onClose();
  };

  const closeBtn = modal.querySelector('#cam-close');
  let closeWarnedInCrop = false;
  window.addEventListener('keydown', onKeyDown);
  closeBtn.onclick = () => {
    if (sourceCanvas && !cropBar.classList.contains('hidden') && !closeWarnedInCrop) {
      closeWarnedInCrop = true;
      closeBtn.textContent = 'إغلاق بدون حفظ';
      setCamError('⚠️ لم يتم حفظ الصورة بعد — اضغط «اعتماد القص والحفظ ✓» بالأسفل لحفظها، أو اضغط «إغلاق بدون حفظ» للإلغاء.');
      return;
    }
    cleanup();
  };

  const drawCropOverlay = () => {
    const ctx = cropCanvas.getContext('2d');
    const unit = Math.max(1, Math.round(Math.max(cropCanvas.width, cropCanvas.height) / 360));
    const halfHandle = Math.max(10, unit * 7);
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
    ctx.drawImage(sourceCanvas, crop.x, crop.y, crop.w, crop.h, crop.x, crop.y, crop.w, crop.h);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = Math.max(3, unit * 2);
    ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);
    ctx.fillStyle = '#10b981';
    for (const [hx, hy] of [
      [crop.x, crop.y],
      [crop.x + crop.w, crop.y],
      [crop.x, crop.y + crop.h],
      [crop.x + crop.w, crop.y + crop.h]
    ]) {
      ctx.fillRect(hx - halfHandle, hy - halfHandle, halfHandle * 2, halfHandle * 2);
    }
  };

  const enterCropMode = (imgWidth, imgHeight, drawSourceFn) => {
    const sized = computeOutputImageSize(imgWidth, imgHeight, 1600);
    const stageW = sized.width;
    const stageH = sized.height;
    sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = stageW;
    sourceCanvas.height = stageH;
    drawSourceFn(sourceCanvas.getContext('2d'), stageW, stageH);

    cropCanvas.width = stageW;
    cropCanvas.height = stageH;
    crop = {
      x: Math.round(stageW * 0.1),
      y: Math.round(stageH * 0.15),
      w: Math.round(stageW * 0.8),
      h: Math.round(stageH * 0.7)
    };

    video.classList.add('hidden');
    fallbackMsg.classList.add('hidden');
    liveBar.classList.add('hidden');
    cropCanvas.classList.remove('hidden');
    cropBar.classList.remove('hidden');
    closeWarnedInCrop = false;
    closeBtn.textContent = 'إغلاق';
    titleEl.textContent = 'اسحب المربع لتحديد إجابة هذا السؤال فقط';
    drawCropOverlay();
  };

  const canvasCoords = (e) => {
    const rect = cropCanvas.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const pt = e.touches ? e.touches[0] : e;
    if (!pt) return null;
    return {
      x: ((pt.clientX - rect.left) * cropCanvas.width) / rect.width,
      y: ((pt.clientY - rect.top) * cropCanvas.height) / rect.height
    };
  };

  const startDrag = (e) => {
    if (!sourceCanvas) return;
    const p = canvasCoords(e);
    if (!p) return;
    e.preventDefault();
    if (hasPointer && e.pointerId != null && typeof cropCanvas.setPointerCapture === 'function') {
      try { cropCanvas.setPointerCapture(e.pointerId); } catch (_e) { /* ignore */ }
    }
    const tol = Math.max(24, cropCanvas.width * 0.05);
    const corners = [
      ['tl', crop.x, crop.y],
      ['tr', crop.x + crop.w, crop.y],
      ['bl', crop.x, crop.y + crop.h],
      ['br', crop.x + crop.w, crop.y + crop.h]
    ];
    const matchedCorner = corners.find(([, cx, cy]) => Math.hypot(p.x - cx, p.y - cy) <= tol);
    dragMode = matchedCorner ? matchedCorner[0] : 'move';
    dragStart = { p, orig: Object.assign({}, crop) };
  };

  const moveDrag = (e) => {
    if (!dragMode || !dragStart) return;
    const p = canvasCoords(e);
    if (!p) return;
    e.preventDefault();
    const dx = p.x - dragStart.p.x;
    const dy = p.y - dragStart.p.y;
    const o = dragStart.orig;
    const minS = Math.max(60, Math.round(Math.min(cropCanvas.width, cropCanvas.height) * 0.08));

    if (dragMode === 'move') {
      crop.x = Math.max(0, Math.min(cropCanvas.width - o.w, o.x + dx));
      crop.y = Math.max(0, Math.min(cropCanvas.height - o.h, o.y + dy));
    } else if (dragMode === 'br') {
      crop.w = Math.max(minS, Math.min(cropCanvas.width - o.x, o.w + dx));
      crop.h = Math.max(minS, Math.min(cropCanvas.height - o.y, o.h + dy));
    } else if (dragMode === 'tl') {
      const nx = Math.max(0, Math.min(o.x + o.w - minS, o.x + dx));
      const ny = Math.max(0, Math.min(o.y + o.h - minS, o.y + dy));
      crop.w = o.w + (o.x - nx);
      crop.h = o.h + (o.y - ny);
      crop.x = nx;
      crop.y = ny;
    } else if (dragMode === 'tr') {
      const ny = Math.max(0, Math.min(o.y + o.h - minS, o.y + dy));
      crop.w = Math.max(minS, Math.min(cropCanvas.width - o.x, o.w + dx));
      crop.h = o.h + (o.y - ny);
      crop.y = ny;
    } else if (dragMode === 'bl') {
      const nx = Math.max(0, Math.min(o.x + o.w - minS, o.x + dx));
      crop.w = o.w + (o.x - nx);
      crop.h = Math.max(minS, Math.min(cropCanvas.height - o.y, o.h + dy));
      crop.x = nx;
    }
    drawCropOverlay();
  };

  const endDrag = () => {
    dragMode = null;
  };

  if (hasPointer) {
    cropCanvas.addEventListener('pointerdown', startDrag);
    window.addEventListener('pointermove', moveDrag);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  } else {
    cropCanvas.addEventListener('touchstart', startDrag, { passive: false });
    window.addEventListener('touchmove', moveDrag, { passive: false });
    window.addEventListener('touchend', endDrag);
    window.addEventListener('touchcancel', endDrag);
  }

  const revertToLiveOrFallback = () => {
    if (sourceCanvas) {
      sourceCanvas.width = 0;
      sourceCanvas.height = 0;
      sourceCanvas = null;
    }
    cropCanvas.classList.add('hidden');
    cropBar.classList.add('hidden');
    liveBar.classList.remove('hidden');
    closeWarnedInCrop = false;
    closeBtn.textContent = 'إغلاق';
    if (cameraAvailable) {
      fallbackMsg.classList.add('hidden');
      video.classList.remove('hidden');
      snapBtn.classList.remove('hidden');
      titleEl.textContent = 'وجّه الكاميرا نحو خطوات السؤال';
      return;
    }
    video.classList.add('hidden');
    snapBtn.classList.add('hidden');
    fallbackMsg.classList.remove('hidden');
    titleEl.textContent = 'اختر صورة خطوات الحل من جهازك';
  };

  modal.querySelector('#cam-snap').onclick = () => {
    if (!video.videoWidth || !video.videoHeight) return;
    setCamError('');
    snapBtn.disabled = true;
    try {
      enterCropMode(video.videoWidth, video.videoHeight, (ctx, sw, sh) => {
        ctx.drawImage(video, 0, 0, sw, sh);
      });
      if (isCanvasMostlyBlack(sourceCanvas)) {
        revertToLiveOrFallback();
        setCamError('ظهرت الصورة سوداء — وجّه الكاميرا نحو الورقة في إضاءة جيدة وحاول مرة أخرى أو اضغط «اختيار صورة من الجهاز».');
      }
    } finally {
      snapBtn.disabled = false;
    }
  };

  modal.querySelector('#cam-rotate').onclick = () => {
    if (!sourceCanvas) return;
    const oldCanvas = sourceCanvas;
    const oldW = oldCanvas.width;
    const oldH = oldCanvas.height;
    const rot = document.createElement('canvas');
    rot.width = oldH;
    rot.height = oldW;
    const rctx = rot.getContext('2d');
    rctx.translate(rot.width / 2, rot.height / 2);
    rctx.rotate(Math.PI / 2);
    rctx.drawImage(oldCanvas, -oldW / 2, -oldH / 2);
    crop = rotateCropRect90CW(crop, oldW, oldH);
    oldCanvas.width = 0;
    oldCanvas.height = 0;
    sourceCanvas = rot;
    cropCanvas.width = sourceCanvas.width;
    cropCanvas.height = sourceCanvas.height;
    drawCropOverlay();
  };

  modal.querySelector('#cam-retake').onclick = () => {
    setCamError('');
    revertToLiveOrFallback();
  };

  const confirmBtn = modal.querySelector('#cam-confirm');
  confirmBtn.onclick = async () => {
    if (confirmBtn.disabled) return;
    setCamError('');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'جاري تجهيز الصورة...';
    const comp = getAdaptiveCompressionOptions();
    const result = await compressCroppedCanvas(sourceCanvas, crop, comp.maxEdge, comp.quality);
    if (!result || !result.ok) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'اعتماد القص والحفظ ✓';
      setCamError((result && result.error) || 'تعذر تجهيز الصورة — حاول مرة أخرى.');
      return;
    }
    cleanup();
    onCropped(result);
  };

  const enableSnapIfReady = () => {
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      snapBtn.disabled = false;
    }
  };
  video.addEventListener('loadeddata', enableSnapIfReady);
  video.addEventListener('playing', enableSnapIfReady);

  const notifyPickerOpen = () => {
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(true);
  };
  if (fileLabel) {
    fileLabel.addEventListener('pointerdown', notifyPickerOpen);
    fileLabel.addEventListener('click', notifyPickerOpen);
  }
  fileInput.addEventListener('click', notifyPickerOpen);
  fileInput.addEventListener('cancel', () => {
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(false);
  });

  const handleDecodedSource = (w, h, drawFn, afterDraw) => {
    enterCropMode(w, h, drawFn);
    if (typeof afterDraw === 'function') afterDraw();
    if (isCanvasMostlyBlack(sourceCanvas)) {
      revertToLiveOrFallback();
      setCamError('الصورة المختارة سوداء أو فارغة — اختر صورة أخرى واضحة أو أعد التصوير.');
    }
  };

  const loadFileWithImage = (file) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      if (closed) return;
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        setCamError('تعذر قراءة هذه الصورة — اختر صورة أخرى بصيغة JPG أو PNG.');
        return;
      }
      handleDecodedSource(w, h, (ctx, sw, sh) => ctx.drawImage(img, 0, 0, sw, sh));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      if (closed) return;
      setCamError('تعذر قراءة هذه الصورة (صيغة غير مدعومة مثل HEIC) — التقط الصورة بالكاميرا أو اختر صورة JPG/PNG.');
    };
    img.src = objUrl;
  };

  fileInput.addEventListener('change', async () => {
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(false);
    setCamError('');
    const file = fileInput.files && fileInput.files.length ? fileInput.files[0] : null;
    fileInput.value = '';
    if (!file) return;
    usedFileFallback = !cameraAvailable;

    if (typeof createImageBitmap === 'function') {
      let bitmap = null;
      try {
        bitmap = await createImageBitmap(file, { resizeWidth: 1600 });
      } catch (_e1) {
        try {
          bitmap = await createImageBitmap(file);
        } catch (_e2) {
          bitmap = null;
        }
      }
      if (bitmap) {
        if (closed) {
          if (typeof bitmap.close === 'function') {
            try { bitmap.close(); } catch (_eClosed) { /* ignore */ }
          }
          return;
        }
        const bw = bitmap.width || 0;
        const bh = bitmap.height || 0;
        if (bw > 0 && bh > 0) {
          handleDecodedSource(
            bw,
            bh,
            (ctx, sw, sh) => ctx.drawImage(bitmap, 0, 0, sw, sh),
            () => {
              if (typeof bitmap.close === 'function') {
                try { bitmap.close(); } catch (_e3) { /* ignore */ }
              }
            }
          );
          return;
        }
        if (typeof bitmap.close === 'function') {
          try { bitmap.close(); } catch (_e4) { /* ignore */ }
        }
      }
    }

    loadFileWithImage(file);
  });

  const showNoCameraFallback = (err) => {
    cameraAvailable = false;
    usedFileFallback = true;
    snapBtn.disabled = true;
    snapBtn.classList.add('hidden');
    video.classList.add('hidden');
    const errName = err && err.name ? String(err.name) : '';
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      fallbackMsg.textContent =
        'تم رفض إذن الكاميرا — فعّل الإذن من أيقونة القفل بجانب رابط الموقع ثم أعد الفتح، أو اضغط «اختيار صورة من الجهاز».';
    } else if (errName === 'NotReadableError' || errName === 'TrackStartError' || errName === 'AbortError') {
      fallbackMsg.textContent =
        'الكاميرا مشغولة بتطبيق آخر حالياً — أغلق التطبيق الآخر ثم حاول مجدداً، أو اضغط «اختيار صورة من الجهاز».';
    } else {
      fallbackMsg.textContent =
        'لا توجد كاميرا متاحة على هذا الجهاز — اضغط «اختيار صورة من الجهاز» لرفع صورة خطوات الحل.';
    }
    fallbackMsg.classList.remove('hidden');
    titleEl.textContent = 'رفع صورة خطوات الحل';
  };

  if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
    let timedOut = false;
    const camTimeout = setTimeout(() => {
      if (closed || stream) return;
      timedOut = true;
      showNoCameraFallback(new Error('CameraTimeout'));
    }, 6000);
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1440 }
        },
        audio: false
      })
      .then((s) => {
        clearTimeout(camTimeout);
        if (closed || timedOut) {
          if (s && typeof s.getTracks === 'function') {
            s.getTracks().forEach((t) => t.stop());
          }
          return;
        }
        stream = s;
        cameraAvailable = true;
        try {
          video.srcObject = s;
        } catch (_e) {
          videoObjectUrl = URL.createObjectURL(s);
          video.src = videoObjectUrl;
        }
        try {
          const playRes = video.play();
          if (playRes && typeof playRes.catch === 'function') {
            playRes.catch(() => {});
          }
        } catch (_e2) { /* ignore */ }
      })
      .catch((err) => {
        clearTimeout(camTimeout);
        if (closed || timedOut) return;
        showNoCameraFallback(err);
      });
  } else {
    showNoCameraFallback(null);
  }
}
