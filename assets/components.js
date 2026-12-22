/**
 * Math Balance App - Reusable UI Components
 * Mobile-First Egyptian Dialect Linear Equations Tutor
 */

(function (window) {
  'use strict';

  // -------------------------------------------------------------
  // 1. SCALE RENDERER (Pure CSS/SVG Shapes, No Emojis for Game Objects)
  // -------------------------------------------------------------
  function renderScale(container, state) {
    if (!container) return null;
    if (typeof container === 'string') {
      container = document.querySelector(container);
    }
    if (!container) return null;

    const {
      left = { boxes: 0, loose: 0, label: 'الكفة الشمال' },
      right = { boxes: 0, loose: 0, label: 'الكفة اليمين' },
      tilt = 'balanced',
      splitLines = 0,
      splitActive = false,
      highlightRow = -1,
      dimLowerRows = false,
      onTapLoose = null,
      onTapBox = null,
      is2x2 = false,
      pulseTarget = null
    } = state;

    let rotDeg = 0;
    if (typeof tilt === 'number') {
      rotDeg = tilt;
    } else if (tilt === 'left') {
      rotDeg = -6; // Left down
    } else if (tilt === 'right') {
      rotDeg = 6;  // Right down
    }

    function renderCoinGroup(count, id, isPulse) {
      if (count <= 0) return '';
      let coinsHtml = '';
      for (let i = 0; i < count; i++) {
        coinsHtml += `<span class="coin" data-index="${i}"></span>`;
      }
      return `
        <div id="${id}" class="loose-coins-group ${isPulse ? 'pulse-target' : ''}" style="cursor: pointer;" title="اضغط لحذف العملات الفكة">
          ${coinsHtml}
          <span class="loose-count-badge">(${count} فكة)</span>
        </div>
      `;
    }

    function renderBoxRows(panData, side) {
      const { boxes = 0, rows = null } = panData;
      if (boxes <= 0) return '';

      if (is2x2 && boxes === 4) {
        let items = '';
        for (let i = 0; i < 4; i++) {
          const isHl = highlightRow === 0 && i < 2;
          const isDim = dimLowerRows && i >= 2;
          items += `
            <div class="box ${isHl ? 'highlighted pop-anim' : ''} ${isDim ? 'dimmed' : ''}" data-box-idx="${i}">
              <span class="box-icon"></span>
              <span class="box-var" style="font-size: 0.95rem;">x</span>
              <span style="font-size: 0.65rem; color: #94a3b8; font-weight: 800;">(${i + 1})</span>
            </div>
          `;
        }
        return `<div class="boxes-grid-2x2">${items}</div>`;
      }

      let rowsHtml = '';
      const rowCount = rows ? rows.length : boxes;
      for (let i = 0; i < rowCount; i++) {
        const isHl = highlightRow === i;
        const isDim = dimLowerRows && i > 0;
        rowsHtml += `
          <div class="scale-row box-row ${isHl ? 'highlighted pop-anim' : ''} ${isDim ? 'dimmed' : ''}" data-row-idx="${i}" id="scale-row-${side}-${i}">
            <div class="box" data-box-idx="${i}">
              <span class="box-icon"></span>
              <span>صندوق ${i + 1}</span>
              <span class="box-var">x</span>
            </div>
          </div>
        `;
      }
      return `<div class="scale-rows-list">${rowsHtml}</div>`;
    }

    function renderCoinRows(panData, side) {
      const { rows = null, coinsPerRow = 0, totalCoins = 0 } = panData;
      if (!rows && totalCoins <= 0) return '';

      const rowList = rows ? rows.slice() : [];
      if (rowList.length === 0 && coinsPerRow > 0 && totalCoins > 0) {
        const numRows = Math.ceil(totalCoins / coinsPerRow);
        for (let r = 0; r < numRows; r++) {
          rowList.push(Math.min(coinsPerRow, totalCoins - r * coinsPerRow));
        }
      }

      let rowsHtml = '';
      rowList.forEach((cCount, i) => {
        const isHl = highlightRow === i;
        const isDim = dimLowerRows && i > 0;
        let cHtml = '';
        for (let j = 0; j < cCount; j++) {
          cHtml += `<span class="coin"></span>`;
        }
        rowsHtml += `
          <div class="scale-row coin-row ${isHl ? 'highlighted pop-anim' : ''} ${isDim ? 'dimmed' : ''}" data-row-idx="${i}" id="scale-row-${side}-${i}">
            ${cHtml}
          </div>
        `;
      });
      return `<div class="scale-rows-list">${rowsHtml}</div>`;
    }

    const html = `
      <div class="scale-system">
        <div class="scale-beam-wrapper" id="scale-beam" style="transform: rotate(${rotDeg}deg);">
          <div class="scale-pans-grid" id="scale-pans-grid">
            
            <!-- Right Pan -->
            <div class="scale-pan" id="scale-pan-right">
              <div class="scale-pan-header right">${right.label || 'الكفة اليمين'}</div>
              <div class="pan-items-content" id="pan-items-right">
                ${right.boxes > 0 ? renderBoxRows(right, 'r') : renderCoinRows(right, 'r')}
                ${renderCoinGroup(right.loose || 0, 'scale-loose-r', pulseTarget === 'loose-right')}
              </div>
            </div>

            <!-- Left Pan -->
            <div class="scale-pan" id="scale-pan-left">
              <div class="scale-pan-header left">${left.label || 'الكفة الشمال'}</div>
              <div class="pan-items-content" id="pan-items-left">
                ${left.boxes > 0 ? renderBoxRows(left, 'l') : renderCoinRows(left, 'l')}
                ${renderCoinGroup(left.loose || 0, 'scale-loose-l', pulseTarget === 'loose-left')}
              </div>
            </div>

            <!-- Multi Laser Lines Container -->
            <div id="scale-laser-container" class="scale-laser-container"></div>

          </div>

          <div class="scale-beam-bar"></div>
        </div>

        <div class="scale-pivot-base">
          <div class="scale-triangle"></div>
          <div class="scale-ground"></div>
        </div>
      </div>
    `;

    container.innerHTML = html;

    // Attach Event Listeners
    const looseL = container.querySelector('#scale-loose-l');
    if (looseL && typeof onTapLoose === 'function') {
      looseL.onclick = () => onTapLoose('left');
    }

    const looseR = container.querySelector('#scale-loose-r');
    if (looseR && typeof onTapLoose === 'function') {
      looseR.onclick = () => onTapLoose('right');
    }

    if (typeof onTapBox === 'function') {
      container.querySelectorAll('.box').forEach(b => {
        b.style.cursor = 'pointer';
        b.onclick = () => {
          const idx = Number(b.dataset.boxIdx || 0);
          onTapBox(idx);
        };
      });
    }

    if (splitLines > 0) {
      updateScaleSplitLines(container, splitLines, splitActive);
    }

    return {
      container,
      update: (newState) => renderScale(container, { ...state, ...newState }),
      setTilt: (newTilt) => {
        const beam = container.querySelector('#scale-beam');
        if (beam) {
          let deg = 0;
          if (typeof newTilt === 'number') deg = newTilt;
          else if (newTilt === 'left') deg = -6;
          else if (newTilt === 'right') deg = 6;
          beam.style.transform = `rotate(${deg}deg)`;
        }
      },
      shakeElement: (elSelector) => {
        const el = container.querySelector(elSelector);
        if (el) {
          el.classList.remove('shake-anim');
          void el.offsetWidth;
          el.classList.add('shake-anim');
        }
      }
    };
  }

  function updateScaleSplitLines(container, numLines, isActive) {
    const laserCont = container.querySelector('#scale-laser-container');
    const grid = container.querySelector('#scale-pans-grid');
    if (!laserCont || !grid) return;

    laserCont.innerHTML = '';
    const gridRect = grid.getBoundingClientRect();

    setTimeout(() => {
      for (let i = 0; i < numLines; i++) {
        const topRow = container.querySelector(`[data-row-idx="${i}"]`) || container.querySelector(`[data-box-idx="${i * 2}"]`);
        const botRow = container.querySelector(`[data-row-idx="${i + 1}"]`) || container.querySelector(`[data-box-idx="${(i + 1) * 2}"]`);
        if (topRow && botRow) {
          const topRect = topRow.getBoundingClientRect();
          const botRect = botRow.getBoundingClientRect();
          const midY = Math.round(((topRect.bottom + botRect.top) / 2) - gridRect.top);

          const line = document.createElement('div');
          line.className = `multi-laser-line ${isActive ? 'active' : ''}`;
          line.style.top = `${midY}px`;
          laserCont.appendChild(line);
        }
      }
    }, 40);
  }

  // -------------------------------------------------------------
  // 2. SCISSOR SLIDER (Drag + Tap Fallback, >6px Move Ignores Tap)
  // -------------------------------------------------------------
  class ScissorSlider {
    constructor(container, options = {}) {
      this.container = typeof container === 'string' ? document.querySelector(container) : container;
      this.options = {
        onCut: null,
        targetY: 0,
        label: 'اسحب للقص ⬅',
        ...options
      };
      this.isDragging = false;
      this.hasTriggered = false;
      this.startX = 0;
      this.startY = 0;
      this.dragDistance = 0;
      this.init();
    }

    init() {
      if (!this.container) return;

      this.track = document.createElement('div');
      this.track.className = 'scissor-slider-track';
      this.track.innerHTML = `
        <div class="scissor-slider-rail"></div>
        <div class="scissor-slider-cut" id="sc-cut-progress"></div>
        <div class="scissor-slider-thumb" id="sc-thumb">
          <span>✂️</span>
          <span>${this.options.label}</span>
        </div>
      `;

      this.container.appendChild(this.track);
      this.thumb = this.track.querySelector('#sc-thumb');
      this.cut = this.track.querySelector('#sc-cut-progress');

      if (this.options.targetY > 0) {
        this.track.style.top = `${this.options.targetY}px`;
      }

      this.bindEvents();
    }

    setTargetY(y) {
      if (this.track && y > 0) {
        this.track.style.top = `${Math.round(y)}px`;
      }
    }

    bindEvents() {
      // Tap Fallback: ONLY triggered if pointer didn't move more than 6px
      this.thumb.onclick = (e) => {
        if (this.dragDistance > 6) {
          e.preventDefault();
          return;
        }
        if (!this.hasTriggered) {
          this.triggerCut();
        }
      };

      const updateDrag = (clientX, clientY) => {
        if (!this.isDragging || this.hasTriggered) return;
        this.dragDistance = Math.hypot(clientX - this.startX, clientY - this.startY);

        const trackRect = this.track.getBoundingClientRect();
        const maxDist = trackRect.width - this.thumb.offsetWidth;
        if (maxDist <= 0) return;

        let dist = trackRect.right - clientX - (this.thumb.offsetWidth / 2);
        if (dist < 0) dist = 0;
        if (dist > maxDist) dist = maxDist;

        const progress = dist / maxDist;
        this.thumb.style.right = `${dist}px`;
        this.cut.style.width = `${Math.min(100, Math.round(progress * 100))}%`;

        if (progress >= 0.55) {
          this.isDragging = false;
          this.thumb.style.transition = 'right 0.2s ease';
          this.cut.style.transition = 'width 0.2s ease';
          this.thumb.style.right = `${maxDist}px`;
          this.cut.style.width = '100%';
          setTimeout(() => this.triggerCut(), 80);
        }
      };

      const stopDrag = () => {
        if (!this.isDragging) return;
        this.isDragging = false;
        if (!this.hasTriggered) {
          this.thumb.style.transition = 'right 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
          this.cut.style.transition = 'width 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
          this.thumb.style.right = '0px';
          this.cut.style.width = '0%';
        }
      };

      this.thumb.onpointerdown = (e) => {
        if (this.hasTriggered) return;
        this.isDragging = true;
        this.startX = e.clientX;
        this.startY = e.clientY;
        this.dragDistance = 0;
        try { this.thumb.setPointerCapture(e.pointerId); } catch (_) {}
        this.thumb.style.transition = 'none';
        this.cut.style.transition = 'none';
      };

      this.thumb.onpointermove = (e) => updateDrag(e.clientX, e.clientY);
      this.thumb.onpointerup = (e) => {
        try { this.thumb.releasePointerCapture(e.pointerId); } catch (_) {}
        stopDrag();
      };
      this.thumb.onpointercancel = stopDrag;
    }

    triggerCut() {
      if (this.hasTriggered) return;
      this.hasTriggered = true;
      if (typeof this.options.onCut === 'function') {
        this.options.onCut();
      }
    }

    destroy() {
      if (this.track && this.track.parentNode) {
        this.track.parentNode.removeChild(this.track);
      }
    }
  }

  // -------------------------------------------------------------
  // 3. PROBLEM TYPES REGISTRY
  // -------------------------------------------------------------
  const ProblemTypes = {
    balance: {
      mount: function (container, problem, api) {
        const isExplore = problem.mode === 'explore';

        // In explore mode, show the explicit GOAL card at the top
        if (isExplore) {
          const goalCard = document.createElement('div');
          goalCard.className = 'app-card';
          goalCard.style.cssText = 'padding: 10px 14px; margin-bottom: 10px; background: #f0fdf4; border: 1.5px solid #86efac; display: flex; align-items: center; justify-content: space-between;';
          goalCard.innerHTML = `
            <div style="font-size: 0.92rem; font-weight: 800; color: #166534;">
              🎯 <strong>الهدف:</strong> خلّي صندوق واحد لوحده في الكفة
            </div>
            <div style="font-size: 0.85rem; font-weight: 900; background: #ffffff; border: 1px solid #bbf7d0; padding: 3px 8px; border-radius: var(--radius-sm); color: var(--slate-800); display: flex; align-items: center; gap: 4px;">
              <span class="box-icon"></span> <span>x = ؟</span>
            </div>
          `;
          container.appendChild(goalCard);
        }

        const arena = document.createElement('div');
        arena.className = 'balance-arena';
        arena.style.marginBottom = '8px';
        container.appendChild(arena);

        const statusText = document.createElement('div');
        statusText.style.textAlign = 'center';
        statusText.style.fontSize = '0.88rem';
        statusText.style.fontWeight = '800';
        statusText.style.color = 'var(--slate-700)';
        statusText.style.minHeight = '22px';
        statusText.style.marginBottom = '6px';
        statusText.textContent = 'الميزان متعادل';
        container.appendChild(statusText);

        let looseRemovedL = problem.loose <= 0;
        let looseRemovedR = problem.loose <= 0;
        let isSplitDone = false;
        let activeSlider = null;
        let step = problem.loose <= 0 ? 1 : 0; // 0: loose, 1: split

        const getScaleConfig = (tiltState = 'balanced') => {
          return {
            left: problem.boxesOnRight
              ? { loose: looseRemovedL ? 0 : problem.loose, coinsPerRow: 4, totalCoins: problem.rightTotal - problem.loose, label: problem.leftLabel || 'الكفة الشمال' }
              : { boxes: problem.boxes, loose: looseRemovedL ? 0 : problem.loose, label: problem.leftLabel || 'الكفة الشمال' },
            right: problem.boxesOnRight
              ? { boxes: problem.boxes, loose: looseRemovedR ? 0 : problem.loose, label: problem.rightLabel || 'الكفة اليمين' }
              : { loose: looseRemovedR ? 0 : problem.loose, coinsPerRow: problem.targetPerBox, totalCoins: problem.rightTotal - problem.loose, label: problem.rightLabel || 'الكفة اليمين' },
            tilt: tiltState,
            splitLines: isSplitDone ? (problem.boxes - 1) : 0,
            splitActive: isSplitDone,
            is2x2: !!problem.is2x2,
            pulseTarget: (problem.helpLevel === 'full' && step === 0) ? 'loose-left' : null,
            onTapLoose: (side) => handleLooseTap(side),
            onTapBox: () => handleBoxTap()
          };
        };

        let scale = renderScale(arena, getScaleConfig('balanced'));

        function handleLooseTap(side) {
          if (step !== 0) return;
          App.playSound('tap');

          if (side === 'left' && !looseRemovedL) {
            looseRemovedL = true;
            const el = arena.querySelector('#scale-loose-l');
            if (el) {
              el.classList.add('dissolving');
              setTimeout(() => { el.style.display = 'none'; }, 200);
            }
          } else if (side === 'right' && !looseRemovedR) {
            looseRemovedR = true;
            const el = arena.querySelector('#scale-loose-r');
            if (el) {
              el.classList.add('dissolving');
              setTimeout(() => { el.style.display = 'none'; }, 200);
            }
          }

          if (looseRemovedL && looseRemovedR) {
            step = 1;
            scale.setTilt('balanced');
            statusText.textContent = 'الميزان رجع اتعادل';
            App.playSound('correct');
            api.toast(`شيلنا ${problem.loose} عملات من الكفتين بالتساوي!`, 'success');

            // BUGS Fix: If boxes === 1 (e.g. x + 2 = 5), solve IMMEDIATELY (no scissors!)
            if (problem.boxes === 1) {
              setTimeout(() => {
                api.solved({
                  line: `x = ${problem.targetPerBox} (الصندوق = ${problem.targetPerBox} عملات)`
                });
              }, 400);
              return;
            }

            setupScissor();
          } else if (looseRemovedL && !looseRemovedR) {
            // Left lost coins -> right is heavier -> right goes DOWN
            scale.setTilt('right');
            App.playSound('tilt');
            statusText.textContent = 'الميزان مال لليمين';
            api.slip('شيلت من ناحية واحدة بس.. الميزان مال لليمين!');
            if (problem.helpLevel === 'full') {
              const rEl = arena.querySelector('#scale-loose-r');
              if (rEl) rEl.classList.add('pulse-target');
            }
          } else if (!looseRemovedL && looseRemovedR) {
            // Right lost coins -> left is heavier -> left goes DOWN
            scale.setTilt('left');
            App.playSound('tilt');
            statusText.textContent = 'الميزان مال للشمال';
            api.slip('شيلت من ناحية واحدة بس.. الميزان مال للشمال!');
            if (problem.helpLevel === 'full') {
              const lEl = arena.querySelector('#scale-loose-l');
              if (lEl) lEl.classList.add('pulse-target');
            }
          }
        }

        function handleBoxTap() {
          if (step === 0 && (!looseRemovedL || !looseRemovedR)) {
            scale.shakeElement('.box');
            api.slip('لازم نخلّص الصناديق من العملات الفكة الأول!');
          }
        }

        function setupScissor() {
          if (activeSlider) activeSlider.destroy();
          const pansGrid = arena.querySelector('#scale-pans-grid');
          if (!pansGrid) return;

          setTimeout(() => {
            updateScaleSplitLines(arena, problem.boxes - 1, false);

            const r0 = arena.querySelector('[data-row-idx="0"]') || arena.querySelector('[data-box-idx="0"]');
            const r1 = problem.is2x2
              ? (arena.querySelector('[data-box-idx="2"]') || arena.querySelector('[data-row-idx="2"]'))
              : (arena.querySelector('[data-row-idx="1"]') || arena.querySelector('[data-box-idx="1"]'));
            let midY = 65;
            if (r0 && r1) {
              const gr = pansGrid.getBoundingClientRect();
              const b0 = r0.getBoundingClientRect();
              const b1 = r1.getBoundingClientRect();
              midY = Math.round(((b0.bottom + b1.top) / 2) - gr.top);
            }

            activeSlider = new ScissorSlider(pansGrid, {
              targetY: midY,
              label: problem.boxes > 2 ? `اسحب للقسمة على ${problem.boxes} ✂️` : 'اسحب للقص نصين ✂️',
              onCut: () => {
                App.playSound('snip');
                isSplitDone = true;

                arena.querySelectorAll('.multi-laser-line').forEach(line => {
                  line.classList.add('active');
                });

                arena.querySelectorAll('.scale-row, .box').forEach(el => {
                  const rIdx = Number(el.dataset.rowIdx !== undefined ? el.dataset.rowIdx : el.dataset.boxIdx);
                  if (rIdx === 0 || (problem.is2x2 && rIdx < 2)) {
                    el.classList.add('highlighted', 'pop-anim');
                  } else {
                    el.classList.add('dimmed');
                  }
                });

                if (activeSlider) {
                  setTimeout(() => activeSlider.destroy(), 300);
                }

                setTimeout(() => {
                  api.solved({
                    line: `x = ${problem.targetPerBox} (الصندوق = ${problem.targetPerBox} عملات)`
                  });
                }, 400);
              }
            });
          }, 150);
        }

        // Auto-start step 1 if no loose coins
        if (problem.loose <= 0) {
          if (problem.boxes === 1) {
            setTimeout(() => {
              api.solved({
                line: `x = ${problem.targetPerBox} (الصندوق = ${problem.targetPerBox} عملات)`
              });
            }, 300);
          } else {
            setupScissor();
          }
        }

        return {
          highlightHint: () => {
            if (step === 0) {
              const target = !looseRemovedL ? arena.querySelector('#scale-loose-l') : arena.querySelector('#scale-loose-r');
              if (target) {
                target.classList.add('pulse-target');
                setTimeout(() => target.classList.remove('pulse-target'), 2500);
              }
            } else if (activeSlider && activeSlider.thumb) {
              activeSlider.thumb.classList.add('pulse-target');
              if (activeSlider.thumb) activeSlider.thumb.classList.remove('pulse-target');
            }
          },
          destroy: () => {
            if (activeSlider) activeSlider.destroy();
          }
        };
      }
    },

    // -----------------------------------------------------------
    // TILES PROBLEM TYPE (Lesson 2: Bridge of Symbols)
    // -----------------------------------------------------------
    tiles: {
      mount: function (container, problem, api) {
        const isExplore = problem.mode === 'explore';

        if (isExplore) {
          const goalCard = document.createElement('div');
          goalCard.className = 'app-card';
          goalCard.style.cssText = 'padding: 10px 14px; margin-bottom: 10px; background: #f0fdf4; border: 1.5px solid #86efac; display: flex; align-items: center; justify-content: space-between;';
          goalCard.innerHTML = `
            <div style="font-size: 0.92rem; font-weight: 800; color: #166534;">
              🎯 <strong>الهدف:</strong> اكتب اللي بيحصل على الميزان بالأرقام والعمليات
            </div>
            <div style="font-size: 0.85rem; font-weight: 900; background: #ffffff; border: 1px solid #bbf7d0; padding: 3px 8px; border-radius: var(--radius-sm); color: var(--slate-800);">
              x = ؟
            </div>
          `;
          container.appendChild(goalCard);
        }

        // 1. Compact Scale on Top
        const scaleArena = document.createElement('div');
        scaleArena.className = 'balance-arena';
        scaleArena.style.cssText = 'margin-bottom: 10px; padding: 6px 8px;';
        container.appendChild(scaleArena);

        let scaleLooseL = problem.loose ? Math.abs(problem.loose) : 0;
        let scaleLooseR = problem.loose ? Math.abs(problem.loose) : 0;
        let scaleTotalCoins = problem.rightTotal || 11;
        let scaleBoxes = problem.boxes || 2;

        let looseRemovedL = false;
        let looseRemovedR = false;
        let scaleInst = null;

        if (isExplore) {
          scaleInst = renderScale(scaleArena, {
            left: { boxes: scaleBoxes, loose: scaleLooseL, label: 'الكفة الشمال' },
            right: { loose: scaleLooseR, coinsPerRow: 4, totalCoins: scaleTotalCoins - scaleLooseR, label: 'الكفة اليمين' },
            tilt: 'balanced',
            onTapLoose: (side) => {
              if (step !== 0) return;
              App.playSound('tap');
              if (side === 'left' && !looseRemovedL) {
                looseRemovedL = true;
                const el = scaleArena.querySelector('#scale-loose-l');
                if (el) el.style.display = 'none';
              } else if (side === 'right' && !looseRemovedR) {
                looseRemovedR = true;
                const el = scaleArena.querySelector('#scale-loose-r');
                if (el) el.style.display = 'none';
              }

              if (looseRemovedL && looseRemovedR) {
                scaleInst.setTilt('balanced');
                App.playSound('snip');
                api.toast('شيلنا ٣ من الكفتين: ظهر −٣ في الطرفين بالتساوي! 🎯');

                const line2 = document.createElement('div');
                line2.className = 'notebook-line';
                line2.innerHTML = `2x + 3 <span class="cancelled-term">− 3</span> = 11 <span class="cancelled-term">− 3</span>`;
                notebook.appendChild(line2);

                const line3 = document.createElement('div');
                line3.className = 'notebook-line highlight';
                line3.textContent = '2x = 8';
                notebook.appendChild(line3);

                step = 1;
                renderStepTiles();
              } else if (looseRemovedL && !looseRemovedR) {
                scaleInst.setTilt('right');
                App.playSound('tilt');
                api.slip('شيلت من الشمال بس.. الميزان والمعادلة اختلوا!');
              } else if (!looseRemovedL && looseRemovedR) {
                scaleInst.setTilt('left');
                App.playSound('tilt');
                api.slip('شيلت من اليمين بس.. الميزان والمعادلة اختلوا!');
              }
            }
          });
        } else {
          scaleInst = renderScale(scaleArena, {
            left: problem.boxesOnRight
              ? { loose: 0, coinsPerRow: 4, totalCoins: scaleTotalCoins, label: 'الكفة الشمال' }
              : { boxes: scaleBoxes, loose: scaleLooseL, label: 'الكفة الشمال' },
            right: problem.boxesOnRight
              ? { boxes: scaleBoxes, loose: scaleLooseR, label: 'الكفة اليمين' }
              : { loose: scaleLooseR, coinsPerRow: 4, totalCoins: scaleTotalCoins - scaleLooseR, label: 'الكفة اليمين' },
            tilt: 'balanced'
          });
        }

        // 2. Notebook Board Below
        const notebook = document.createElement('div');
        notebook.className = 'notebook-board';
        notebook.innerHTML = `
          <div class="notebook-line" id="nb-line-1">${problem.eq}</div>
        `;
        container.appendChild(notebook);

        // 3. Tile Tray
        const trayBox = document.createElement('div');
        trayBox.className = 'app-card';
        trayBox.style.cssText = 'padding: 10px; text-align: center;';
        trayBox.innerHTML = `
          <div style="font-size: 0.82rem; font-weight: 800; color: var(--slate-600); margin-bottom: 6px;" id="tray-instruction">
            اختر العملية اللي هتطبقها على الكفتين معاً:
          </div>
          <div class="tile-tray" id="op-tiles-tray"></div>
        `;
        container.appendChild(trayBox);

        const trayEl = trayBox.querySelector('#op-tiles-tray');
        const instructionEl = trayBox.querySelector('#tray-instruction');

        let step = 0; // 0: loose undo, 1: coeff undo
        const looseVal = problem.loose !== undefined ? problem.loose : 3;
        const absLoose = Math.abs(looseVal);
        const isNegLoose = looseVal < 0 || (problem.op === '−');
        const correctLooseOp = isNegLoose ? `+${absLoose}` : `−${absLoose}`;
        const coeffVal = Number(problem.coeff) || 2;
        const correctCoeffOp = `÷${coeffVal}`;
        const remCoins = isNegLoose ? (scaleTotalCoins + absLoose) : (scaleTotalCoins - absLoose);

        function renderStepTiles() {
          trayEl.innerHTML = '';

          if (step === 0) {
            const wrongSignOp = isNegLoose ? `−${absLoose}` : `+${absLoose}`;
            const tiles = App.shuffle([
              { text: correctLooseOp, type: 'correct_loose' },
              { text: wrongSignOp, type: 'wrong_sign' },
              { text: `÷${coeffVal}`, type: 'premature_div' }
            ]);

            tiles.forEach(t => {
              const btn = document.createElement('button');
              btn.className = 'op-tile';
              btn.textContent = t.text;
              if (problem.helpLevel === 'full' && t.type === 'correct_loose') {
                btn.classList.add('pulse-target');
              }
              btn.onclick = () => handleTileClick(t);
              trayEl.appendChild(btn);
            });
          } else if (step === 1) {
            instructionEl.textContent = 'عشان نجيب قيمة صندوق واحد، نقسم الكفتين:';
            const tiles = App.shuffle([
              { text: correctCoeffOp, type: 'correct_div' },
              { text: `−${coeffVal}`, type: 'wrong_sub' },
              { text: `×${coeffVal}`, type: 'wrong_mul' }
            ]);

            tiles.forEach(t => {
              const btn = document.createElement('button');
              btn.className = 'op-tile';
              btn.textContent = t.text;
              if (problem.helpLevel === 'full' && t.type === 'correct_div') {
                btn.classList.add('pulse-target');
              }
              btn.onclick = () => handleTileClick(t);
              trayEl.appendChild(btn);
            });
          }
        }

        function handleTileClick(tile) {
          if (tile.type === 'premature_div') {
            api.slip('قسمة الأول بتخلي الأرقام كسور، جرّب تخلص من الرقم الفكة الأول — هنفهم ليه في الدرس الجاي');
            return;
          }
          if (tile.type === 'wrong_sign') {
            api.slip('لو زودنا نفس الرقم المسألة هتكبر ومش هنخلص من الرقم الفكة!');
            return;
          }
          if (tile.type === 'wrong_sub' || tile.type === 'wrong_mul') {
            api.slip(`عشان نعكس الضرب في ${coeffVal} بنقسم الكفتين على ${coeffVal}`);
            return;
          }

          if (tile.type === 'correct_loose') {
            App.playSound('tap');
            api.toast(`طبّقنا ${correctLooseOp} على الطرفين بالتساوي!`, 'success');

            const line2 = document.createElement('div');
            line2.className = 'notebook-line';
            if (problem.boxesOnRight) {
              line2.innerHTML = `${scaleTotalCoins} <span style="color:var(--primary);">${correctLooseOp}</span> = ${coeffVal}x ${isNegLoose ? '−' : '+'} ${absLoose} <span style="color:var(--primary);">${correctLooseOp}</span>`;
            } else {
              const xPart = coeffVal === 1 ? 'x' : `${coeffVal}x`;
              line2.innerHTML = `${xPart} ${isNegLoose ? '−' : '+'} ${absLoose} <span style="color:var(--primary);">${correctLooseOp}</span> = ${scaleTotalCoins} <span style="color:var(--primary);">${correctLooseOp}</span>`;
            }
            notebook.appendChild(line2);

            setTimeout(() => {
              App.playSound('snip');
              renderScale(scaleArena, {
                left: problem.boxesOnRight
                  ? { loose: 0, coinsPerRow: 4, totalCoins: remCoins, label: 'الكفة الشمال' }
                  : { boxes: scaleBoxes, loose: 0, label: 'الكفة الشمال' },
                right: problem.boxesOnRight
                  ? { boxes: scaleBoxes, loose: 0, label: 'الكفة اليمين' }
                  : { loose: 0, coinsPerRow: 4, totalCoins: remCoins, label: 'الكفة اليمين' },
                tilt: 'balanced'
              });

              const terms = line2.querySelectorAll('span');
              terms.forEach(t => t.classList.add('cancelled-term'));

              const line3 = document.createElement('div');
              line3.className = 'notebook-line highlight';
              const xPart = coeffVal === 1 ? 'x' : `${coeffVal}x`;
              line3.textContent = problem.boxesOnRight ? `${remCoins} = ${xPart}` : `${xPart} = ${remCoins}`;
              notebook.appendChild(line3);

              if (problem.boxes === 1 || coeffVal === 1) {
                trayBox.style.display = 'none';
                setTimeout(() => {
                  api.solved({ line: `x = ${problem.targetPerBox}` });
                }, 400);
              } else {
                step = 1;
                renderStepTiles();
              }
            }, 500);

          } else if (tile.type === 'correct_div') {
            App.playSound('tap');
            api.toast(`قسمنا الطرفين على ${coeffVal}!`, 'success');

            const line4 = document.createElement('div');
            line4.className = 'notebook-line';
            line4.innerHTML = `${coeffVal}x ÷ ${coeffVal} = ${remCoins} ÷ ${coeffVal}`;
            notebook.appendChild(line4);

            setTimeout(() => {
              App.playSound('correct');
              const finalLine = document.createElement('div');
              finalLine.className = 'notebook-line highlight';
              finalLine.style.color = 'var(--success-dark)';
              finalLine.textContent = `x = ${problem.targetPerBox}`;
              notebook.appendChild(finalLine);

              trayBox.style.display = 'none';
              setTimeout(() => {
                api.solved({ line: `x = ${problem.targetPerBox}` });
              }, 400);
            }, 450);
          }
        }

        renderStepTiles();

        return {
          highlightHint: () => {
            const correctBtn = trayEl.querySelector(step === 0 ? '[data-type="correct_loose"]' : '[data-type="correct_div"]')
              || trayEl.children[0];
            if (correctBtn) {
              correctBtn.classList.add('pulse-target');
              setTimeout(() => correctBtn.classList.remove('pulse-target'), 2500);
            }
          },
          destroy: () => {}
        };
      }
    },

    // -----------------------------------------------------------
    // GIFT PROBLEM TYPE (Lesson 3: Order of Undoing)
    // -----------------------------------------------------------
    gift: {
      mount: function (container, problem, api) {
        const isExplore = problem.mode === 'explore';

        if (isExplore) {
          const goalCard = document.createElement('div');
          goalCard.className = 'app-card';
          goalCard.style.cssText = 'padding: 10px 14px; margin-bottom: 10px; background: #f0fdf4; border: 1.5px solid #86efac; display: flex; align-items: center; justify-content: space-between;';
          goalCard.innerHTML = `
            <div style="font-size: 0.92rem; font-weight: 800; color: #166534;">
              🎯 <strong>الهدف:</strong> لف الهدية بالعمليات.. وبعدين فكّها من برّه لجوه!
            </div>
            <div style="font-size: 0.85rem; font-weight: 900; background: #ffffff; border: 1px solid #bbf7d0; padding: 3px 8px; border-radius: var(--radius-sm); color: var(--slate-800);">
              🎁 ⬅ x
            </div>
          `;
          container.appendChild(goalCard);
        }

        const layers = problem.layers ? problem.layers.slice() : [
          { label: '+ 3', undo: '− 3', name: 'جمع ٣', stepResult: '2x = 8' },
          { label: '× 2', undo: '÷ 2', name: 'ضرب ٢', stepResult: 'x = 4' }
        ];

        let currentLayerIdx = 0; // 0 is outer layer
        let wrapPhase = isExplore; // Explore starts with wrap phase
        let wrapStep = 0; // 0: need x2, 1: need +3

        const arena = document.createElement('div');
        arena.className = 'gift-arena';
        container.appendChild(arena);

        const notebook = document.createElement('div');
        notebook.className = 'notebook-board';
        notebook.innerHTML = `<div class="notebook-line" id="gift-nb-start">${isExplore ? 'x' : problem.eq}</div>`;
        container.appendChild(notebook);

        let wrapTray = null;
        if (isExplore) {
          wrapTray = document.createElement('div');
          wrapTray.className = 'app-card';
          wrapTray.style.cssText = 'padding: 10px; text-align: center; margin-top: 8px;';
          wrapTray.innerHTML = `
            <div style="font-size: 0.82rem; font-weight: 800; color: var(--slate-600); margin-bottom: 6px;" id="wrap-instruction">
              اضغط على العملية عشان تلف بيها x:
            </div>
            <div class="tile-tray" id="wrap-tiles-tray"></div>
          `;
          container.appendChild(wrapTray);
          renderWrapTray();
        }

        function renderWrapTray() {
          if (!wrapTray) return;
          const trayEl = wrapTray.querySelector('#wrap-tiles-tray');
          const instEl = wrapTray.querySelector('#wrap-instruction');
          trayEl.innerHTML = '';

          if (wrapStep === 0) {
            instEl.textContent = '١) أول حاجة، اضرب x في ٢ عشان تلف الطبقة الأولى:';
            const btn = document.createElement('button');
            btn.className = 'op-tile pulse-target';
            btn.textContent = '× 2';
            btn.onclick = () => {
              App.playSound('tap');
              api.toast('غلّفنا x بالضرب في ٢! 🎁');
              wrapStep = 1;
              notebook.innerHTML = `<div class="notebook-line">2x</div>`;
              renderGift();
              renderWrapTray();
            };
            trayEl.appendChild(btn);
          } else if (wrapStep === 1) {
            instEl.textContent = '٢) بعد كدة، زوّد ٣ عشان تلف الطبقة الخارجية:';
            const btn = document.createElement('button');
            btn.className = 'op-tile pulse-target';
            btn.textContent = '+ 3';
            btn.onclick = () => {
              App.playSound('tap');
              api.toast('غلّفنا الطبقة الخارجية بـ +٣! 🎁');
              wrapStep = 2;
              wrapPhase = false;
              notebook.innerHTML = `<div class="notebook-line highlight">2x + 3 = 11</div>`;
              wrapTray.style.display = 'none';
              api.toast('المعادلة اكتملت! دلوقتي فك الهدية بالترتيب العكسي (من بره لجوه)');
              renderGift();
            };
            trayEl.appendChild(btn);
          }
        }

        function renderGift() {
          arena.innerHTML = '';

          if (wrapPhase) {
            if (wrapStep === 0) {
              arena.innerHTML = `<div class="gift-core" style="font-size: 1.6rem; padding: 10px 24px;">x</div>`;
              return;
            } else if (wrapStep === 1) {
              arena.innerHTML = `
                <div class="gift-layer inner-locked" style="padding: 10px 16px;">
                  <span class="gift-tag">× 2</span>
                  <div class="gift-core">x</div>
                </div>
              `;
              return;
            }
          }

          if (currentLayerIdx >= layers.length) {
            arena.innerHTML = `
              <div class="gift-core pop-anim" style="font-size: 2rem; padding: 12px 28px; border-color: var(--success); color: var(--success-dark);">
                x = ${problem.targetPerBox} 🎯
              </div>
            `;
            return;
          }

          // Build concentric layers: outer wraps inner, inner wraps core
          let rootEl = document.createElement('div');
          rootEl.className = 'gift-core';
          rootEl.textContent = 'x';

          for (let i = layers.length - 1; i >= currentLayerIdx; i--) {
            const isOuter = (i === currentLayerIdx);
            const layerEl = document.createElement('div');
            layerEl.className = `gift-layer ${isOuter ? 'outer' : 'inner-locked'}`;
            if (isOuter && problem.helpLevel === 'full') {
              layerEl.classList.add('pulse-target');
            }

            const tag = document.createElement('span');
            tag.className = 'gift-tag';
            tag.textContent = layers[i].label;
            layerEl.appendChild(tag);
            layerEl.appendChild(rootEl);

            layerEl.onclick = (e) => {
              e.stopPropagation();
              if (isOuter) {
                handleUnwrap(i);
              } else {
                layerEl.classList.remove('shake-anim');
                void layerEl.offsetWidth;
                layerEl.classList.add('shake-anim');
                api.slip('الهدية ملفوفة! مقدرش أفك اللي جوه قبل ما أفك الطبقة اللي بره الأول 🎁');
              }
            };

            rootEl = layerEl;
          }

          arena.appendChild(rootEl);
        }

        function handleUnwrap(idx) {
          const lyr = layers[idx];
          App.playSound('snip');
          api.toast(`فكّينا الطبقة اللي بره (${lyr.undo})! 🎁`, 'success');

          // Append unwrap step to notebook
          const nextLine = document.createElement('div');
          nextLine.className = 'notebook-line highlight';

          if (lyr.stepResult) {
            nextLine.textContent = lyr.stepResult;
          } else if (idx === layers.length - 1) {
            nextLine.textContent = `x = ${problem.targetPerBox}`;
          } else if (idx === 0 && layers.length === 2) {
            const coeff = layers[1].label.replace(/[^0-9]/g, '') || '2';
            const intermediateVal = problem.targetPerBox * Number(coeff);
            nextLine.textContent = `${coeff}x = ${intermediateVal}`;
          } else {
            nextLine.textContent = `x = ${problem.targetPerBox}`;
          }

          notebook.appendChild(nextLine);

          currentLayerIdx++;
          renderGift();

          if (currentLayerIdx >= layers.length) {
            setTimeout(() => {
              api.solved({ line: `x = ${problem.targetPerBox}` });
            }, 500);
          }
        }

        renderGift();

        return {
          highlightHint: () => {
            const outerLayer = arena.querySelector('.gift-layer.outer');
            if (outerLayer) {
              outerLayer.classList.add('pulse-target');
              setTimeout(() => outerLayer.classList.remove('pulse-target'), 2500);
            }
          },
          destroy: () => {}
        };
      }
    }
  };

  // -------------------------------------------------------------
  // 4. PROBLEM RUNNER (Engine for Stage Try)
  // -------------------------------------------------------------
  class ProblemRunner {
    constructor(config) {
      this.container = typeof config.container === 'string' ? document.querySelector(config.container) : config.container;
      this.problems = config.problems || [];
      this.lessonId = config.lessonId || 1;
      this.ruleText = config.ruleText || 'اعكس آخر حاجة اتعملت في x، واعمل نفس الحاجة في الكفتين.';
      this.onComplete = config.onComplete || null;

      this.currentIndex = 0;
      this.slipsInCurrent = 0;
      this.totalSlips = 0;
      this.earnedXP = 0;
      this.activeMountedProblem = null;

      const saved = App.getLessonState(this.lessonId);
      if (saved && typeof saved.problemIndex === 'number' && saved.problemIndex < this.problems.length) {
        this.currentIndex = saved.problemIndex;
      }

      this.render();
    }

    saveCurrentState() {
      App.saveLessonState(this.lessonId, {
        stage: 'try',
        problemIndex: this.currentIndex
      });
    }

    render() {
      if (this.currentIndex >= this.problems.length) {
        this.finishAll();
        return;
      }

      this.saveCurrentState();
      this.slipsInCurrent = 0;
      const p = this.problems[this.currentIndex];

      if (this.activeMountedProblem && typeof this.activeMountedProblem.destroy === 'function') {
        this.activeMountedProblem.destroy();
      }

      this.container.innerHTML = `
        <div class="problem-runner-card">
          <!-- Top Tracker -->
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom: 8px;">
            <div style="font-size: 0.88rem; font-weight: 900; color: var(--primary);" id="pr-prob-title">
              مسألة ${this.currentIndex + 1} من ${this.problems.length} ${p.isShapeChange ? '(شكل جديد 🌟)' : ''}
            </div>
            <div style="display:flex; gap: 5px;" id="pr-dots">
              ${this.problems.map((_, i) => `
                <span style="width:8px; height:8px; border-radius:50%; background:${i < this.currentIndex ? 'var(--success)' : (i === this.currentIndex ? 'var(--primary)' : 'var(--slate-300)')};"></span>
              `).join('')}
            </div>
          </div>

          <!-- Target Equation -->
          <div class="try-eq-box" style="text-align:center; padding: 6px 10px; background:#f8fafc; border: 2px solid var(--slate-200); border-radius: var(--radius-sm); margin-bottom: 8px;">
            <div style="font-size: 1.35rem; font-weight: 900; color: var(--slate-900);">
              ${App.renderMath(p.eq, p.coeff)}
            </div>
            <div style="font-size: 0.85rem; font-weight: 800; color: var(--slate-700); margin-top: 2px;">
              ${p.prompt || ''}
            </div>
          </div>

          <!-- Hint Button (P2 or after 2 slips) -->
          <div id="pr-hint-box" style="text-align:center; margin-bottom: 6px;" class="hidden">
            <button id="pr-hint-btn" class="btn-touch btn-amber" style="padding: 3px 10px; font-size: 0.75rem;">
              💡 محتاج تلميح للخطوة الجاية؟
            </button>
          </div>

          <!-- Dynamic Mount Arena -->
          <div id="pr-mount-target"></div>
        </div>
      `;

      const mountTarget = this.container.querySelector('#pr-mount-target');
      const hintBox = this.container.querySelector('#pr-hint-box');
      const hintBtn = this.container.querySelector('#pr-hint-btn');

      const api = {
        slip: (reason) => {
          this.slipsInCurrent++;
          this.totalSlips++;
          App.hapticFeedback('wrong');

          if (p.helpLevel === 'hint' && this.slipsInCurrent >= 2 && hintBox) {
            hintBox.classList.remove('hidden');
          }

          App.showToast(reason, 'warn');
        },
        toast: (msg, type) => {
          App.showToast(msg, type);
        },
        solved: (res) => {
          this.handleSolved(p, res);
        }
      };

      const pType = ProblemTypes[p.type || 'balance'];
      if (pType) {
        this.activeMountedProblem = pType.mount(mountTarget, p, api);
      }

      if (hintBtn) {
        hintBtn.onclick = () => {
          if (this.activeMountedProblem && typeof this.activeMountedProblem.highlightHint === 'function') {
            this.activeMountedProblem.highlightHint();
            App.showToast('بص على العنصر اللي بينبض!');
          }
        };
      }
    }

    handleSolved(p, res) {
      const isFirstTry = this.slipsInCurrent === 0;
      const pts = isFirstTry ? 10 : 5;
      const probId = p.id || `l${this.lessonId}_p${this.currentIndex}`;

      const xpResult = App.recordProblemScore(probId, pts);
      const earned = xpResult.earned;
      this.earnedXP += earned;

      if (!isFirstTry) {
        App.addMissedProblem({
          id: probId,
          lessonId: this.lessonId,
          eq: p.eq,
          prompt: p.prompt
        });
      } else {
        App.removeMissedProblem(probId);
      }

      let feedbackTitle = '';
      if (xpResult.isReplay && earned === 0) {
        feedbackTitle = 'مراجعة ممتازة! 👏';
      } else if (xpResult.isReplay && earned > 0) {
        feedbackTitle = `تحسّن رائع! 🏆 (+${earned} XP)`;
      } else {
        feedbackTitle = isFirstTry ? `إتقان من أول مرة! 🎯 (+${pts} XP)` : `تمام كملت صح! 👏 (+${pts} XP)`;
      }

      const isLast = this.currentIndex === this.problems.length - 1;
      const solvedMsg = isLast
        ? `${res.line}\n\nالقاعدة اللي اكتشفتها وطبقتها:\n«${this.ruleText}»`
        : `${res.line}`;

      App.showFeedback({
        isCorrect: true,
        title: feedbackTitle,
        message: solvedMsg,
        buttonText: isLast ? 'عرض النتيجة النهائية 🚀' : 'المسألة التالية ⬅',
        onContinue: () => {
          this.currentIndex++;
          this.render();
        }
      });
    }

    finishAll() {
      App.clearLessonState(this.lessonId);
      const bonusRes = App.addLessonBonusXP(this.lessonId, 20);
      this.earnedXP += bonusRes.earned;

      let stars = 3;
      if (this.totalSlips > 2) stars = 1;
      else if (this.totalSlips > 0) stars = 2;

      App.markLessonDone(this.lessonId);
      App.playSound('win');

      if (typeof this.onComplete === 'function') {
        this.onComplete({
          totalSlips: this.totalSlips,
          earnedXP: this.earnedXP,
          stars: stars,
          isReplay: bonusRes.isReplay
        });
      }
    }
  }

  // -------------------------------------------------------------
  // 5. LESSON FLOW (Clean Declarative Stage Controller)
  // -------------------------------------------------------------
  class LessonFlow {
    constructor(config) {
      this.config = config;
      this.lessonId = config.lessonId || 1;
      this.title = config.title || 'درس المعادلة';
      this.stages = config.stages || ['explore', 'notice', 'rule', 'try', 'end'];
      this.currentStageIdx = 0;
      this.endSummary = null;

      this.isReviewMode = App.isLessonCompleted(this.lessonId);
      const saved = App.getLessonState(this.lessonId);
      if (saved && saved.stage && saved.stage !== 'end') {
        const found = this.stages.indexOf(saved.stage);
        if (found !== -1) {
          this.currentStageIdx = found;
        }
      } else {
        this.currentStageIdx = 0;
      }

      this.initShell();
      this.renderCurrentStage();
    }

    initShell() {
      const headerTitle = document.getElementById('lesson-header-title');
      if (headerTitle) {
        headerTitle.innerHTML = `
          <span>${this.title}</span>
          ${this.isReviewMode ? '<span class="review-badge">راجع الدرس 🔄</span>' : ''}
        `;
      }

      const soundBtn = document.getElementById('lesson-sound-btn');
      if (soundBtn) {
        soundBtn.onclick = () => App.toggleSound();
      }

      const menuBtn = document.getElementById('lesson-menu-btn');
      const menuDropdown = document.getElementById('lesson-dropdown-menu');
      if (menuBtn && menuDropdown) {
        menuBtn.onclick = (e) => {
          e.stopPropagation();
          menuDropdown.classList.toggle('open');
        };
        document.addEventListener('click', () => {
          menuDropdown.classList.remove('open');
        });
      }

      const restartBtn = document.getElementById('lesson-restart-btn');
      if (restartBtn) {
        restartBtn.onclick = () => {
          App.restartLesson(this.lessonId);
        };
      }
    }

    updateProgressBar() {
      const bar = document.getElementById('lesson-progress-bar');
      if (!bar) return;
      const pct = Math.round(((this.currentStageIdx + 1) / this.stages.length) * 100);
      bar.style.width = `${pct}%`;
    }

    saveState(stageName) {
      if (stageName === 'end') {
        App.clearLessonState(this.lessonId);
      } else {
        App.saveLessonState(this.lessonId, { stage: stageName });
      }
    }

    goToStage(stageName) {
      const idx = this.stages.indexOf(stageName);
      if (idx !== -1) {
        this.currentStageIdx = idx;
        this.renderCurrentStage();
      }
    }

    renderCurrentStage() {
      const stageName = this.stages[this.currentStageIdx];
      this.saveState(stageName);
      this.updateProgressBar();

      const main = document.getElementById('lesson-main-content');
      if (!main) return;
      main.innerHTML = '';

      if (stageName === 'explore') {
        this.renderExplore(main);
      } else if (stageName === 'notice') {
        this.renderNotice(main);
      } else if (stageName === 'rule') {
        this.renderRule(main);
      } else if (stageName === 'try') {
        this.renderTry(main);
      } else if (stageName === 'end') {
        this.renderEnd(main);
      }
    }

    // STAGE 1: EXPLORE (Data-driven through ProblemTypes with mode:'explore')
    renderExplore(container) {
      const expConfig = {
        type: 'balance',
        boxes: 2,
        loose: 3,
        targetPerBox: 4,
        rightTotal: 11,
        leftLabel: 'الكفة الشمال (صندوقين + 3 فكة)',
        rightLabel: 'الكفة اليمين (8 عملات + 3 فكة)',
        ...(this.config.explore || {}),
        mode: 'explore'
      };

      const card = document.createElement('div');
      card.className = 'app-card';
      container.appendChild(card);

      const hintBox = document.createElement('div');
      hintBox.id = 'explore-hint-box';
      hintBox.className = 'hidden';
      hintBox.style.cssText = 'text-align:center; margin-bottom: 6px;';
      hintBox.innerHTML = `
        <button id="explore-hint-btn" class="btn-touch btn-amber" style="padding: 3px 10px; font-size: 0.75rem;">
          💡 محتاج تلميح؟
        </button>
      `;
      card.appendChild(hintBox);

      const arenaMount = document.createElement('div');
      card.appendChild(arenaMount);

      let slips = 0;
      const api = {
        slip: (reason) => {
          slips++;
          if (slips >= 2) hintBox.classList.remove('hidden');
          App.showToast(reason, 'warn');
        },
        toast: (msg, type) => App.showToast(msg, type),
        solved: () => {
          setTimeout(() => this.goToStage('notice'), 500);
        }
      };

      const pType = ProblemTypes[expConfig.type || 'balance'];
      const mounted = pType ? pType.mount(arenaMount, expConfig, api) : null;

      const hintBtn = hintBox.querySelector('#explore-hint-btn');
      if (hintBtn && mounted && typeof mounted.highlightHint === 'function') {
        hintBtn.onclick = () => {
          mounted.highlightHint();
          App.showToast('بص على العنصر اللي بينبض!');
        };
      }
    }

    // STAGE 2: NOTICE (Cloze with Plausible Distractors & Inline Fill Animation)
    renderNotice(container) {
      const items = this.config.notice || [
        {
          sentence: '١) في الأول، ____ عشان الصناديق تبقى لوحدها.',
          choices: [
            { text: 'شيلنا ٣ عملات من الكفتين', correct: true, reason: 'صح! لأن لما شيلنا نفس العدد من الكفتين الميزان فضل متعادل.' },
            { text: 'شيلنا ٣ عملات من اليمين بس', correct: false, reason: 'لو شيلنا من اليمين بس، الكفة الشمال هتنزل لتحت والميزان هيختل!' },
            { text: 'شيلنا صندوق من الشمال', correct: false, reason: 'احنا هدفنا نعرف وزن الصندوق، مينفعش نشيله!' }
          ]
        },
        {
          sentence: '٢) بعد كدة، ____ عشان نعرف الصندوق الواحد بكام.',
          choices: [
            { text: 'قسمنا الكفتين على ٢', correct: true, reason: 'صح! قسمنا محتويات كل كفة على عدد الصناديق بالتساوي.' },
            { text: 'قسمنا اليمين بس على ٢', correct: false, reason: 'لازم اللي يتعمل في كفة يتعمل في التانية عشان يفضل متعادل.' },
            { text: 'طرحنا صندوقين من الكفتين', correct: false, reason: 'لو طرحنا الصناديق كلها مش هيتبقى مجهول نعرف قيمته!' }
          ]
        }
      ];

      let currentNoticeIdx = 0;

      const renderQuestion = () => {
        container.innerHTML = '';
        const cur = items[currentNoticeIdx];
        const shuffledChoices = App.shuffle(cur.choices.slice());

        const card = document.createElement('div');
        card.className = 'app-card';
        card.innerHTML = `
          <div style="font-size: 0.88rem; font-weight: 800; color: var(--primary); margin-bottom: 6px;">
            الملاحظة الاستنتاجية (${currentNoticeIdx + 1} من ${items.length})
          </div>
          <div id="notice-sentence-text" style="font-size: 1.05rem; font-weight: 900; color: var(--slate-900); margin-bottom: 16px; line-height: 1.5;">
            ${cur.sentence}
          </div>
          <div class="choices-grid" id="notice-choices-grid">
            ${shuffledChoices.map((_, i) => `
              <button class="choice-btn" data-choice-idx="${i}"></button>
            `).join('')}
          </div>
        `;
        card.querySelectorAll('.choice-btn').forEach((b, i) => {
          b.textContent = String(shuffledChoices[i].text ?? '');
        });
        container.appendChild(card);

        const sentenceEl = card.querySelector('#notice-sentence-text');
        const choiceBtns = card.querySelectorAll('.choice-btn');

        choiceBtns.forEach(btn => {
          btn.onclick = () => {
            const idx = Number(btn.dataset.choiceIdx);
            const ch = shuffledChoices[idx];
            if (ch.correct) {
              App.playSound('correct');
              App.showToast('إجابة مضبوطة! 🎯', 'success');

              // Visibly fill the blank before moving on
              if (sentenceEl) {
                sentenceEl.textContent = '';
                const parts = String(cur.sentence || '').split('____');
                sentenceEl.appendChild(document.createTextNode(parts[0] || ''));
                const filled = document.createElement('span');
                filled.style.cssText = 'color:var(--success); border-bottom: 2px solid var(--success); padding: 0 4px; font-weight: 900;';
                filled.textContent = String(ch.text ?? '');
                sentenceEl.appendChild(filled);
                if (parts.length > 1) {
                  sentenceEl.appendChild(document.createTextNode(parts.slice(1).join('____')));
                }
              }

              choiceBtns.forEach(b => b.style.pointerEvents = 'none');
              btn.classList.add('selected');

              setTimeout(() => {
                currentNoticeIdx++;
                if (currentNoticeIdx < items.length) {
                  renderQuestion();
                } else {
                  this.goToStage('rule');
                }
              }, 700);
            } else {
              App.showFeedback({
                isCorrect: false,
                title: 'فكّر فيها تاني 🤔',
                message: ch.reason,
                buttonText: 'جرّب تاني 🔄'
              });
            }
          };
        });
      };

      renderQuestion();
    }

    // STAGE 3: RULE
    renderRule(container) {
      const rule = this.config.rule || {
        text: 'اعكس آخر حاجة اتعملت في x، واعمل نفس الحاجة في الكفتين.',
        ties: [
          'كان فيه جمع (+٣) ← عكسناه بطرح ٣ من الكفتين.',
          'كان فيه ضرب (×٢) ← عكسناه بقسمة الكفتين على ٢.'
        ]
      };

      const card = document.createElement('div');
      card.className = 'app-card';
      card.innerHTML = `
        <div style="text-align: center; margin-bottom: 14px;">
          <div style="font-size: 1.8rem; margin-bottom: 4px;">⚖️💡</div>
          <div style="font-size: 1.15rem; font-weight: 900; color: var(--slate-900);">
            القاعدة الذهبية للمعادلات
          </div>
        </div>

        <div class="rule-banner" style="margin-bottom: 16px; text-align: center;">
          «${rule.text}»
        </div>

        <div style="background: #f8fafc; border: 1.5px solid var(--slate-200); border-radius: var(--radius-sm); padding: 12px; margin-bottom: 18px;">
          <div style="font-size: 0.88rem; font-weight: 800; color: var(--slate-700); margin-bottom: 8px;">
            اربط باللي عملته بإيدك في الميزان:
          </div>
          <ul style="padding-right: 18px; font-size: 0.85rem; font-weight: 700; color: var(--slate-600); line-height: 1.6;">
            ${(rule.ties || []).map(t => `<li>${t}</li>`).join('')}
          </ul>
        </div>

        <button id="rule-continue-btn" class="btn-touch btn-primary w-full" style="width: 100%;">
          جرّب بنفسك في التحدي ⬅
        </button>
      `;
      container.appendChild(card);

      const btn = card.querySelector('#rule-continue-btn');
      if (btn) {
        btn.onclick = () => {
          App.playSound('tap');
          this.goToStage('try');
        };
      }
    }

    // STAGE 4: TRY
    renderTry(container) {
      new ProblemRunner({
        container: container,
        problems: this.config.problems || [],
        lessonId: this.lessonId,
        ruleText: this.config.rule ? this.config.rule.text : undefined,
        onComplete: (summary) => {
          this.endSummary = summary;
          this.goToStage('end');
        }
      });
    }

    // STAGE 5: END
    renderEnd(container) {
      if (!this.endSummary) {
        window.location.href = '../lessons.html';
        return;
      }

      const summary = this.endSummary;
      const starsHtml = '⭐'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);

      let nextBtnHtml = '';
      if (this.config.nextUrl) {
        nextBtnHtml = `
          <a href="${this.config.nextUrl}" class="btn-touch btn-success w-full" style="width: 100%; text-decoration: none; display: inline-flex; justify-content: center; align-items: center; margin-bottom: 10px;">
            الدرس التالي ⬅
          </a>
        `;
      }

      const card = document.createElement('div');
      card.className = 'app-card';
      card.style.textAlign = 'center';
      card.innerHTML = `
        <div style="font-size: 3rem; margin-bottom: 8px;">🏆</div>
        <div style="font-size: 1.3rem; font-weight: 900; color: var(--slate-900); margin-bottom: 4px;">
          أحسنت يا بطل!
        </div>
        <div style="font-size: 0.88rem; font-weight: 700; color: var(--slate-600); margin-bottom: 14px;">
          ${this.config.endText || 'أتقنت الدرس وحللت المعادلات بمفهوم الميزان والتكافؤ!'}
        </div>

        <div style="font-size: 2rem; margin-bottom: 12px; letter-spacing: 4px;">
          ${starsHtml}
        </div>

        <div style="display:inline-block; background: #fef3c7; border: 1.5px solid #fcd34d; padding: 6px 16px; border-radius: var(--radius-full); font-size: 0.95rem; font-weight: 900; color: #92400e; margin-bottom: 20px;">
          +${summary.earnedXP} XP ⚡
        </div>

        ${nextBtnHtml}

        <a href="../lessons.html" class="btn-touch btn-touch w-full" style="width: 100%; text-decoration: none; display: inline-flex; justify-content: center; align-items: center; background: #f1f5f9; color: var(--slate-800); border: 2px solid var(--slate-300);">
          العودة للرئيسية 🏠
        </a>
      `;
      container.appendChild(card);
    }
  }

  // Export Reusable Components
  window.renderScale = renderScale;
  window.updateScaleSplitLines = updateScaleSplitLines;
  window.ScissorSlider = ScissorSlider;
  window.ProblemTypes = ProblemTypes;
  window.ProblemRunner = ProblemRunner;
  window.LessonFlow = LessonFlow;

})(window);