import { computeOutputImageSize, rotateCropRect90CW, isFrameMostlyBlack } from '../core/exam-core.js';

function isDrawRegionMostlyBlack(drawFn) {
  let scratch = null;
  try {
    scratch = document.createElement('canvas');
    scratch.width = 64;
    scratch.height = 64;
    const sctx = scratch.getContext('2d');
    if (!sctx) return false;
    sctx.fillStyle = '#000000';
    sctx.fillRect(0, 0, 64, 64);
    drawFn(sctx, 64, 64);
    const imgData = sctx.getImageData(0, 0, 64, 64);
    return isFrameMostlyBlack(imgData && imgData.data ? imgData.data : null);
  } catch (_e) {
    return false;
  } finally {
    if (scratch) {
      scratch.width = 0;
      scratch.height = 0;
    }
  }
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

  return new Promise((resolve) => {
    out.toBlob(
      (blob) => {
        const previewUrl = blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(blob)
          : out.toDataURL('image/jpeg', quality);
        resolve({
          blob,
          dataUrl: previewUrl,
          sizeKB: Math.round(((blob && blob.size) ? blob.size : 0) / 1024)
        });
      },
      'image/jpeg',
      quality
    );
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
    <div class="cam-actions" id="cam-live-bar">
      <button type="button" id="cam-snap" class="btn-primary" style="flex:1;" disabled>التقاط الصورة 📸</button>
      <label for="cam-file-input" id="cam-file-label" class="btn-secondary" style="flex:1;text-align:center;cursor:pointer;">
        📁 اختيار صورة من الجهاز
      </label>
      <input id="cam-file-input" type="file" accept="image/*" capture="environment" class="sr-only">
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
  const fileInput = modal.querySelector('#cam-file-input');
  const cropCanvas = modal.querySelector('#cam-crop-canvas');
  const liveBar = modal.querySelector('#cam-live-bar');
  const cropBar = modal.querySelector('#cam-crop-bar');
  const titleEl = modal.querySelector('#cam-title');

  let stream = null;
  let closed = false;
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

  window.addEventListener('keydown', onKeyDown);
  modal.querySelector('#cam-close').onclick = cleanup;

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
    titleEl.style.color = '';
    titleEl.textContent = 'اسحب المربع لتحديد إجابة هذا السؤال فقط';
    drawCropOverlay();
  };

  const canvasCoords = (e) => {
    const rect = cropCanvas.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    return {
      x: ((pt.clientX - rect.left) * cropCanvas.width) / rect.width,
      y: ((pt.clientY - rect.top) * cropCanvas.height) / rect.height
    };
  };

  const startDrag = (e) => {
    if (!sourceCanvas) return;
    e.preventDefault();
    const p = canvasCoords(e);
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
    e.preventDefault();
    const p = canvasCoords(e);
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
  } else {
    cropCanvas.addEventListener('touchstart', startDrag, { passive: false });
    window.addEventListener('touchmove', moveDrag, { passive: false });
    window.addEventListener('touchend', endDrag);
    window.addEventListener('touchcancel', endDrag);
  }

  modal.querySelector('#cam-snap').onclick = async () => {
    if (!video.videoWidth || !video.videoHeight) return;
    snapBtn.disabled = true;
    try {
      const tracks = stream && typeof stream.getVideoTracks === 'function' ? stream.getVideoTracks() : null;
      const track = tracks && tracks.length ? tracks[0] : null;
      if (track && typeof ImageCapture !== 'undefined') {
        try {
          const photoBlob = await new ImageCapture(track).takePhoto();
          const objUrl = URL.createObjectURL(photoBlob);
          const photoImg = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => { URL.revokeObjectURL(objUrl); resolve(img); };
            img.onerror = (err) => { URL.revokeObjectURL(objUrl); reject(err); };
            img.src = objUrl;
          });
          const w = photoImg.naturalWidth || photoImg.width;
          const h = photoImg.naturalHeight || photoImg.height;
          if (w > 0 && h > 0) {
            const photoIsBlack = isDrawRegionMostlyBlack((sctx, sw, sh) => {
              sctx.drawImage(photoImg, 0, 0, sw, sh);
            });
            if (!photoIsBlack) {
              enterCropMode(w, h, (ctx, sw, sh) => ctx.drawImage(photoImg, 0, 0, sw, sh));
              return;
            }
          }
        } catch (_e) {
          // Fall back to high-res video frame if takePhoto is unsupported on this device
        }
      }
      enterCropMode(video.videoWidth, video.videoHeight, (ctx, sw, sh) => {
        ctx.drawImage(video, 0, 0, sw, sh);
      });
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
    cropCanvas.classList.add('hidden');
    cropBar.classList.add('hidden');
    liveBar.classList.remove('hidden');
    if (usedFileFallback) {
      video.classList.add('hidden');
      snapBtn.classList.add('hidden');
      fallbackMsg.classList.remove('hidden');
      titleEl.style.color = '';
      titleEl.textContent = 'اختر صورة خطوات الحل من جهازك';
      return;
    }
    fallbackMsg.classList.add('hidden');
    video.classList.remove('hidden');
    snapBtn.classList.remove('hidden');
    titleEl.style.color = '';
    titleEl.textContent = 'وجّه الكاميرا نحو خطوات السؤال';
  };

  const confirmBtn = modal.querySelector('#cam-confirm');
  confirmBtn.onclick = async () => {
    if (confirmBtn.disabled) return;
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'جاري تجهيز الصورة...';
    const cropIsBlack = isDrawRegionMostlyBlack((sctx, sw, sh) => {
      sctx.drawImage(sourceCanvas, crop.x, crop.y, crop.w, crop.h, 0, 0, sw, sh);
    });
    if (cropIsBlack) {
      titleEl.textContent = '⚠️ الصورة سوداء أو مظلمة جداً — اضغط «إعادة الاختيار» وصوّر في إضاءة واضحة أو اختر صورة من الجهاز.';
      titleEl.style.color = '#fde68a';
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'اعتماد القص والحفظ ✓';
      return;
    }
    const result = await compressCroppedCanvas(sourceCanvas, crop);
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

  fileInput.addEventListener('click', () => {
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(true);
  });
  fileInput.addEventListener('cancel', () => {
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(false);
  });
  fileInput.addEventListener('change', () => {
    if (typeof onFallbackStateChange === 'function') onFallbackStateChange(false);
    const file = fileInput.files && fileInput.files.length ? fileInput.files[0] : null;
    fileInput.value = '';
    if (!file) return;
    usedFileFallback = true;
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      enterCropMode(w, h, (ctx, sw, sh) => ctx.drawImage(img, 0, 0, sw, sh));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      titleEl.textContent = 'تعذر قراءة هذه الصورة — اختر صورة بصيغة JPG أو PNG.';
    };
    img.src = objUrl;
  });

  const showNoCameraFallback = () => {
    usedFileFallback = true;
    snapBtn.disabled = true;
    snapBtn.classList.add('hidden');
    video.classList.add('hidden');
    fallbackMsg.classList.remove('hidden');
    titleEl.textContent = 'رفع صورة خطوات الحل';
  };

  if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1920 }
        },
        audio: false
      })
      .then((s) => {
        if (closed) {
          if (s && typeof s.getTracks === 'function') {
            s.getTracks().forEach((t) => t.stop());
          }
          return;
        }
        stream = s;
        try {
          video.srcObject = s;
        } catch (_e) {
          videoObjectUrl = URL.createObjectURL(s);
          video.src = videoObjectUrl;
        }
        if (typeof video.play === 'function') {
          try {
            const p = video.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_e) {
            /* ignore */
          }
        }
      })
      .catch(() => showNoCameraFallback());
  } else {
    showNoCameraFallback();
  }
}
