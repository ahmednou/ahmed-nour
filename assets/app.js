/**
 * Math Balance App - Shared Application Core
 * Mobile-First Egyptian Dialect Linear Equations Tutor
 */

(function (window) {
  'use strict';

  // Safe In-Memory Storage Fallback
  const memoryStore = {};

  const safeStorage = {
    getItem: function (key) {
      try {
        return window.localStorage.getItem(key);
      } catch (e) {
        return memoryStore[key] || null;
      }
    },
    setItem: function (key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (e) {
        memoryStore[key] = String(value);
      }
    },
    removeItem: function (key) {
      try {
        window.localStorage.removeItem(key);
      } catch (e) {
        delete memoryStore[key];
      }
    }
  };

  const STORAGE_KEYS = {
    PROGRESS: 'eq_math_progress',
    REVIEW: 'eq_math_review_queue',
    XP: 'eq_math_user_xp',
    LESSON_STATE_PREFIX: 'eq_math_lesson_state_',
    SOUND_MUTED: 'eq_math_sound_muted'
  };

  // Client-side teacher PIN removed; use authenticated teacher dashboard (teacher.html)

  // Sound muted by default for classrooms
  const SOUND_DEFAULT = false;

  const App = {
    // -------------------------------------------------------------
    // PROGRESS & STORAGE
    // -------------------------------------------------------------
    getProgress: function () {
      const raw = safeStorage.getItem(STORAGE_KEYS.PROGRESS);
      const defaultState = {
        completedLessons: [],
        currentLesson: 1,
        teacherMode: false,
        problemScores: {}, // Stores max XP earned per problem: { 'L1_P1': 10 }
        awardedLessons: []  // Stores lessons whose +20 bonus has been awarded: [1]
      };
      if (!raw) return defaultState;
      try {
        const p = JSON.parse(raw);
        if (!p.problemScores || typeof p.problemScores !== 'object') p.problemScores = {};
        if (!Array.isArray(p.awardedLessons)) p.awardedLessons = [];
        return p;
      } catch (e) {
        return defaultState;
      }
    },

    saveProgress: function (data) {
      safeStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(data));
    },

    isTeacherMode: function () {
      return !!this.getProgress().teacherMode;
    },

    setTeacherMode: function (enabled) {
      const p = this.getProgress();
      p.teacherMode = !!enabled;
      this.saveProgress(p);
      this.updateTeacherModeUI();
    },

    verifyTeacherPin: function () {
      return false;
    },

    isLessonCompleted: function (lessonNum) {
      const p = this.getProgress();
      return p.completedLessons && p.completedLessons.includes(Number(lessonNum));
    },

    isLessonUnlocked: function (lessonNum) {
      if (this.isTeacherMode()) return true;
      const num = Number(lessonNum);
      if (num === 1) return true;
      const p = this.getProgress();
      return p.completedLessons && p.completedLessons.includes(num - 1);
    },

    markLessonDone: function (lessonNum) {
      const p = this.getProgress();
      const num = Number(lessonNum);
      if (!p.completedLessons.includes(num)) {
        p.completedLessons.push(num);
      }
      if (p.currentLesson <= num && num < 5) {
        p.currentLesson = num + 1;
      }
      this.saveProgress(p);
      this.clearLessonState(num);
    },

    resetAllProgress: function () {
      safeStorage.removeItem(STORAGE_KEYS.PROGRESS);
      safeStorage.removeItem(STORAGE_KEYS.REVIEW);
      safeStorage.removeItem(STORAGE_KEYS.XP);
      for (let i = 1; i <= 5; i++) {
        safeStorage.removeItem(STORAGE_KEYS.LESSON_STATE_PREFIX + i);
      }
      this.updateXPUI();
    },

    // -------------------------------------------------------------
    // RESUME STATE PER LESSON
    // -------------------------------------------------------------
    saveLessonState: function (lessonNum, state) {
      try {
        safeStorage.setItem(STORAGE_KEYS.LESSON_STATE_PREFIX + lessonNum, JSON.stringify(state));
      } catch (e) {}
    },

    getLessonState: function (lessonNum) {
      try {
        const raw = safeStorage.getItem(STORAGE_KEYS.LESSON_STATE_PREFIX + lessonNum);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },

    clearLessonState: function (lessonNum) {
      safeStorage.removeItem(STORAGE_KEYS.LESSON_STATE_PREFIX + lessonNum);
    },

    // -------------------------------------------------------------
    // XP & GAMIFICATION
    // -------------------------------------------------------------
    getXP: function () {
      const val = safeStorage.getItem(STORAGE_KEYS.XP);
      return val ? Math.max(0, parseInt(val, 10) || 0) : 0;
    },

    addXP: function (amount) {
      const current = this.getXP();
      const updated = current + Math.max(0, amount);
      safeStorage.setItem(STORAGE_KEYS.XP, String(updated));
      this.updateXPUI();
      return updated;
    },

    /**
     * Prevents XP farming on replayed problems:
     * Awards only the difference if score improved (e.g. 5 -> 10 = +5 XP),
     * or 0 XP if already achieved full score or lower on replay.
     */
    recordProblemScore: function (problemId, pts) {
      const p = this.getProgress();
      const prev = p.problemScores[problemId] || 0;
      const diff = Math.max(0, pts - prev);
      if (diff > 0) {
        p.problemScores[problemId] = Math.max(prev, pts);
        this.saveProgress(p);
        this.addXP(diff);
        return { earned: diff, isReplay: prev > 0, totalForProb: p.problemScores[problemId] };
      }
      return { earned: 0, isReplay: true, totalForProb: prev };
    },

    /**
     * Prevents lesson bonus farming:
     * Only awards +20 XP on the very first completion of that lesson.
     */
    addLessonBonusXP: function (lessonNum, bonusAmount) {
      const p = this.getProgress();
      const num = Number(lessonNum);
      if (!p.awardedLessons.includes(num)) {
        p.awardedLessons.push(num);
        this.saveProgress(p);
        const earned = Math.max(0, bonusAmount);
        this.addXP(earned);
        return { earned: earned, isReplay: false };
      }
      return { earned: 0, isReplay: true };
    },

    updateXPUI: function () {
      const xp = this.getXP();
      document.querySelectorAll('.app-xp-counter').forEach(el => {
        el.textContent = `${xp} XP ⚡`;
      });
    },

    // -------------------------------------------------------------
    // REVIEW QUEUE (MISSED PROBLEMS ONLY)
    // -------------------------------------------------------------
    getReviewQueue: function () {
      const raw = safeStorage.getItem(STORAGE_KEYS.REVIEW);
      if (!raw) return [];
      try {
        return JSON.parse(raw);
      } catch (e) {
        return [];
      }
    },

    addMissedProblem: function (problem) {
      const queue = this.getReviewQueue();
      const exists = queue.some(item => item.id === problem.id || item.eq === problem.eq);
      if (!exists) {
        queue.push({
          id: problem.id || 'p_' + Date.now(),
          lessonId: problem.lessonId || 1,
          eq: problem.eq,
          prompt: problem.prompt || '',
          data: problem.data || {},
          addedAt: Date.now()
        });
        safeStorage.setItem(STORAGE_KEYS.REVIEW, JSON.stringify(queue));
      }
    },

    removeMissedProblem: function (id) {
      let queue = this.getReviewQueue();
      queue = queue.filter(item => item.id !== id && item.eq !== id);
      safeStorage.setItem(STORAGE_KEYS.REVIEW, JSON.stringify(queue));
    },

    // -------------------------------------------------------------
    // TOAST (Non-Blocking Micro-Feedback, Auto-hide ~2.2s)
    // -------------------------------------------------------------
    _toastTimeout: null,

    showToast: function (message, type = 'success') {
      let toast = document.getElementById('app-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'app-toast';
        toast.className = 'app-toast';
        document.body.appendChild(toast);
      }

      if (this._toastTimeout) {
        clearTimeout(this._toastTimeout);
      }

      toast.className = `app-toast ${type} show`;
      const icon = type === 'success' ? '✔' : '⚠️';
      toast.textContent = '';
      const iconEl = document.createElement('span');
      iconEl.textContent = icon;
      const msgEl = document.createElement('span');
      msgEl.textContent = String(message == null ? '' : message);
      toast.appendChild(iconEl);
      toast.appendChild(document.createTextNode(' '));
      toast.appendChild(msgEl);

      this._toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
      }, 2200);
    },

    // -------------------------------------------------------------
    // CALM DUOLINGO-STYLE FEEDBACK DRAWER
    // (Used strictly for wrong moves and completing problems/lessons)
    // -------------------------------------------------------------
    _activeFeedbackCallback: null,

    showFeedback: function (opts) {
      const {
        isCorrect = true,
        title = isCorrect ? 'ممتاز! إجابة صحيحة 🎯' : 'مش صح أوي.. ركّز معايا 🤔',
        message = '',
        buttonText = isCorrect ? 'كمّل ⬅' : 'جرّب تاني 🔄',
        onContinue = null
      } = opts;

      this.playSound(isCorrect ? 'correct' : 'wrong');
      this.hapticFeedback(isCorrect ? 'correct' : 'wrong');

      let drawer = document.getElementById('app-feedback-drawer');
      if (!drawer) {
        drawer = document.createElement('div');
        drawer.id = 'app-feedback-drawer';
        drawer.className = 'feedback-drawer';
        document.body.appendChild(drawer);
      }

      this._activeFeedbackCallback = onContinue;

      drawer.className = `feedback-drawer ${isCorrect ? 'success' : 'wrong'} open`;
      drawer.textContent = '';
      const content = document.createElement('div');
      content.className = 'feedback-content';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'feedback-title';
      const titleIcon = document.createElement('span');
      titleIcon.textContent = isCorrect ? '✔' : '⚠️';
      const titleText = document.createElement('span');
      titleText.textContent = String(title == null ? '' : title);
      titleWrap.appendChild(titleIcon);
      titleWrap.appendChild(titleText);

      const desc = document.createElement('div');
      desc.className = 'feedback-desc';
      desc.style.whiteSpace = 'pre-line';
      desc.textContent = String(message == null ? '' : message);

      const btn = document.createElement('button');
      btn.id = 'feedback-continue-btn';
      btn.type = 'button';
      btn.className = `btn-touch ${isCorrect ? 'btn-success' : 'btn-amber'} w-full`;
      btn.style.width = '100%';
      btn.textContent = String(buttonText == null ? '' : buttonText);

      content.appendChild(titleWrap);
      content.appendChild(desc);
      content.appendChild(btn);
      drawer.appendChild(content);

      btn.focus();
      btn.onclick = () => {
        this.hideFeedback();
        if (typeof this._activeFeedbackCallback === 'function') {
          this._activeFeedbackCallback();
        }
      };
    },

    hideFeedback: function () {
      const drawer = document.getElementById('app-feedback-drawer');
      if (drawer) {
        drawer.classList.remove('open');
      }
    },

    // -------------------------------------------------------------
    // UTILITIES
    // -------------------------------------------------------------
    shuffle: function (array) {
      const arr = array.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = arr[i];
        arr[i] = arr[j];
        arr[j] = temp;
      }
      return arr;
    },

    renderMath: function (mathString, coeff) {
      let str = String(mathString).replace(/-/g, '−');
      if (coeff) {
        const regex = new RegExp(`(^|[\\s+\\−\\=\\-])(${coeff})x\\b`, 'g');
        str = str.replace(regex, `$1<span class="coeff-badge">$2</span>x`);
      } else {
        str = str.replace(/(^|[\s+\−\=\-])(\d+)x\b/g, `$1<span class="coeff-badge">$2</span>x`);
      }
      return `<span class="math-ltr">${str}</span>`;
    },

    // -------------------------------------------------------------
    // SOUND & MUTE SETTINGS
    // -------------------------------------------------------------
    isSoundMuted: function () {
      const val = safeStorage.getItem(STORAGE_KEYS.SOUND_MUTED);
      if (val === null) return !SOUND_DEFAULT;
      return val === 'true';
    },

    setSoundMuted: function (muted) {
      safeStorage.setItem(STORAGE_KEYS.SOUND_MUTED, String(!!muted));
      this.updateSoundUI();
    },

    toggleSound: function () {
      const next = !this.isSoundMuted();
      this.setSoundMuted(next);
      return next;
    },

    updateSoundUI: function () {
      const muted = this.isSoundMuted();
      document.querySelectorAll('.sound-toggle-btn').forEach(btn => {
        btn.textContent = muted ? '🔇' : '🔊';
        btn.title = muted ? 'تشغيل الصوت' : 'كتم الصوت';
        btn.setAttribute('aria-label', btn.title);
      });
    },

    restartLesson: function (lessonNum) {
      this.clearLessonState(lessonNum);
      window.location.reload();
    },

    // -------------------------------------------------------------
    // TACTILE WEB AUDIO SYNTHESIZER (Pure Native Browser Sound)
    // -------------------------------------------------------------
    _audioCtx: null,

    _getAudioContext: function () {
      if (this.isSoundMuted()) return null;
      if (!this._audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this._audioCtx = new AudioCtx();
        }
      }
      if (this._audioCtx && this._audioCtx.state === 'suspended') {
        this._audioCtx.resume();
      }
      return this._audioCtx;
    },

    playSound: function (type) {
      if (this.isSoundMuted()) return;
      const ctx = this._getAudioContext();
      if (!ctx) return;

      const t = ctx.currentTime;

      if (type === 'tap' || type === 'coin') {
        // Pleasant bubble/water-drop pop
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(450, t);
        osc.frequency.exponentialRampToValueAtTime(780, t + 0.08);
        gain.gain.setValueAtTime(0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.09);

      } else if (type === 'snip') {
        // Crisp physical scissors cut
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1400, t);
        osc.frequency.exponentialRampToValueAtTime(250, t + 0.07);
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.08);

      } else if (type === 'tilt') {
        // Soft wooden pivot thud
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, t);
        osc.frequency.exponentialRampToValueAtTime(90, t + 0.12);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.13);

      } else if (type === 'correct') {
        // Cheerful major chord arpeggio (C5 -> E5 -> G5)
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t + idx * 0.06);
          gain.gain.setValueAtTime(0.2, t + idx * 0.06);
          gain.gain.exponentialRampToValueAtTime(0.01, t + idx * 0.06 + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t + idx * 0.06);
          osc.stop(t + idx * 0.06 + 0.19);
        });

      } else if (type === 'wrong') {
        // Soft, non-punishing low wobble
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.2);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.21);

      } else if (type === 'win') {
        // Fanfare flourish (C5 - E5 - G5 - C6)
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t + idx * 0.08);
          gain.gain.setValueAtTime(0.25, t + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.01, t + idx * 0.08 + 0.3);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t + idx * 0.08);
          osc.stop(t + idx * 0.08 + 0.32);
        });
      }
    },

    hapticFeedback: function (type) {
      if (typeof window.navigator.vibrate === 'function') {
        try {
          if (type === 'wrong') {
            window.navigator.vibrate([40, 60, 40]);
          } else {
            window.navigator.vibrate(35);
          }
        } catch (e) {}
      }
    },

    updateTeacherModeUI: function () {
      const isTeacher = this.isTeacherMode();
      document.querySelectorAll('.teacher-mode-pill').forEach(pill => {
        pill.classList.toggle('active', isTeacher);
        const label = pill.querySelector('.teacher-mode-label');
        if (label) {
          label.textContent = isTeacher ? 'وضع المعلم (مفتوح)' : 'وضع المعلم';
        }
      });
    },

    init: function () {
      this.updateTeacherModeUI();
      this.updateXPUI();
      this.updateSoundUI();
    }
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());

})(window);
