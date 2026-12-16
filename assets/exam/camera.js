function compressCroppedCanvas(sourceCanvas, crop, maxEdge = 1200, quality = 0.72) {
  const scale = Math.min(1, maxEdge / Math.max(crop.w, crop.h));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(crop.w * scale));
  out.height = Math.max(1, Math.round(crop.h * scale));
  const ctx = out.getContext('2d');
  ctx.drawImage(sourceCanvas, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);

  return new Promise((resolve) => {
    out.toBlob(
      (blob) => {
        resolve({
          blob,
          dataUrl: out.toDataURL('image/jpeg', quality),
          sizeKB: Math.round((blob?.size || 0) / 1024)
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
  const chromeHeight = document.getElementById('exam-chrome')?.getBoundingClientRect().height || 58;
  modal.style.top = `${Math.ceil(chromeHeight)}px`;
  modal.innerHTML = `
    <div style="color:#fff;display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong id="cam-title">وجّه الكاميرا نحو خطوات السؤال</strong>
      <button type="button" id="cam-close" class="btn-secondary" style="padding:6px 12px;">إغلاق</button>
    </div>
    <div class="cam-stage">
      <video id="cam-video" autoplay playsinline></video>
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
  let usedFileFallback = false;
  let sourceCanvas = null;
  let crop = { x: 40, y: 40, w: 200, h: 200 };
  let dragMode = null;
  let dragStart = null;

  const onKeyDown = (e) => {
    if (e.key === 'Escape') cleanup();
  };

  const cleanup = () => {
    window.removeEventListener('pointermove', moveDrag);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('keydown', onKeyDown);
    onFallbackStateChange?.(false);
    stream?.getTracks().forEach((t) => t.stop());
    modal.remove();
    onClose?.();
  };

  window.addEventListener('keydown', onKeyDown);
  modal.querySelector('#cam-close').onclick = cleanup;

  const drawCropOverlay = () => {
    const ctx = cropCanvas.getContext('2d');
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
    ctx.drawImage(sourceCanvas, crop.x, crop.y, crop.w, crop.h, crop.x, crop.y, crop.w, crop.h);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);
    ctx.fillStyle = '#10b981';
    for (const [hx, hy] of [
      [crop.x, crop.y],
      [crop.x + crop.w, crop.y],
      [crop.x, crop.y + crop.h],
      [crop.x + crop.w, crop.y + crop.h]
    ]) {
      ctx.fillRect(hx - 10, hy - 10, 20, 20);
    }
  };

  const enterCropMode = (imgWidth, imgHeight, drawSourceFn) => {
    sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = imgWidth;
    sourceCanvas.height = imgHeight;
    drawSourceFn(sourceCanvas.getContext('2d'));

    cropCanvas.width = imgWidth;
    cropCanvas.height = imgHeight;
    crop = {
      x: Math.round(imgWidth * 0.1),
      y: Math.round(imgHeight * 0.15),
      w: Math.round(imgWidth * 0.8),
      h: Math.round(imgHeight * 0.7)
    };

    video.classList.add('hidden');
    fallbackMsg.classList.add('hidden');
    liveBar.classList.add('hidden');
    cropCanvas.classList.remove('hidden');
    cropBar.classList.remove('hidden');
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
    dragMode = corners.find(([, cx, cy]) => Math.hypot(p.x - cx, p.y - cy) <= tol)?.[0] || 'move';
    dragStart = { p, orig: { ...crop } };
  };

  const moveDrag = (e) => {
    if (!dragMode || !dragStart) return;
    e.preventDefault();
    const p = canvasCoords(e);
    const dx = p.x - dragStart.p.x;
    const dy = p.y - dragStart.p.y;
    const o = dragStart.orig;
    const minS = 60;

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

  cropCanvas.addEventListener('pointerdown', startDrag);
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', endDrag);

  modal.querySelector('#cam-snap').onclick = () => {
    if (!video.videoWidth || !video.videoHeight) return;
    enterCropMode(video.videoWidth, video.videoHeight, (ctx) => {
      ctx.drawImage(video, 0, 0);
    });
  };

  modal.querySelector('#cam-retake').onclick = () => {
    cropCanvas.classList.add('hidden');
    cropBar.classList.add('hidden');
    liveBar.classList.remove('hidden');
    if (usedFileFallback) {
      video.classList.add('hidden');
      snapBtn.classList.add('hidden');
      fallbackMsg.classList.remove('hidden');
      titleEl.textContent = 'اختر صورة خطوات الحل من جهازك';
      return;
    }
    fallbackMsg.classList.add('hidden');
    video.classList.remove('hidden');
    snapBtn.classList.remove('hidden');
    titleEl.textContent = 'وجّه الكاميرا نحو خطوات السؤال';
  };

  modal.querySelector('#cam-confirm').onclick = async () => {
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

  fileInput.addEventListener('click', () => onFallbackStateChange?.(true));
  fileInput.addEventListener('cancel', () => onFallbackStateChange?.(false));
  fileInput.addEventListener('change', () => {
    onFallbackStateChange?.(false);
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    usedFileFallback = true;
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      enterCropMode(img.width, img.height, (ctx) => ctx.drawImage(img, 0, 0));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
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

  if (navigator.mediaDevices?.getUserMedia) {
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        stream = s;
        video.srcObject = s;
      })
      .catch(() => showNoCameraFallback());
  } else {
    showNoCameraFallback();
  }
}
