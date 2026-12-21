import { computeOutputImageSize, rotateCropRect90CW } from '../core/exam-core.js';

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

  cropCanvas.addEventListener('pointerdown', startDrag);
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', endDrag);

  modal.querySelector('#cam-snap').onclick = async () => {
    if (!video.videoWidth || !video.videoHeight) return;
    snapBtn.disabled = true;
    try {
      const track = stream?.getVideoTracks?.()?.[0];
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
            enterCropMode(w, h, (ctx) => ctx.drawImage(photoImg, 0, 0, w, h));
            return;
          }
        } catch {
          // Fall back to high-res video frame if takePhoto is unsupported on this device
        }
      }
      enterCropMode(video.videoWidth, video.videoHeight, (ctx) => {
        ctx.drawImage(video, 0, 0);
      });
    } finally {
      snapBtn.disabled = false;
    }
  };

  modal.querySelector('#cam-rotate').onclick = () => {
    if (!sourceCanvas) return;
    const oldW = sourceCanvas.width;
    const oldH = sourceCanvas.height;
    const rot = document.createElement('canvas');
    rot.width = oldH;
    rot.height = oldW;
    const rctx = rot.getContext('2d');
    rctx.translate(rot.width / 2, rot.height / 2);
    rctx.rotate(Math.PI / 2);
    rctx.drawImage(sourceCanvas, -oldW / 2, -oldH / 2);
    crop = rotateCropRect90CW(crop, oldW, oldH);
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
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      enterCropMode(w, h, (ctx) => ctx.drawImage(img, 0, 0, w, h));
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
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1920 }
        },
        audio: false
      })
      .then((s) => {
        stream = s;
        video.srcObject = s;
      })
      .catch(() => showNoCameraFallback());
  } else {
    showNoCameraFallback();
  }
}
