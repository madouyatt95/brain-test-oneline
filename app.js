/**
 * Brain Test — One Line
 * Interactive Blackboard Canvas, Buttery Touch Gestures, Chalk Particles & Daily Challenge
 */

(function () {
  'use strict';

  const Engine = window.BrainTestEngine;
  const AudioFX = window.BrainTestAudio;
  const STORAGE_KEY = 'braintest_oneline_save_v1';

  // DOM Elements
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const boardFrame = document.getElementById('board-frame');
  const toastEl = document.getElementById('toast');

  const tabAdventure = document.getElementById('tab-adventure');
  const tabDaily = document.getElementById('tab-daily');
  const badgeLevel = document.getElementById('badge-level');
  const badgeStreak = document.getElementById('badge-streak');
  const levelTitleEl = document.getElementById('level-title');
  const levelSubtitleEl = document.getElementById('level-subtitle');
  const btnPrevLevel = document.getElementById('btn-prev-level');
  const btnNextLevel = document.getElementById('btn-next-level');
  const timerEl = document.getElementById('timer-display');
  const progressTextEl = document.getElementById('progress-text');
  const progressFillEl = document.getElementById('progress-fill');

  const btnUndo = document.getElementById('btn-undo');
  const btnReset = document.getElementById('btn-reset');
  const btnHint = document.getElementById('btn-hint');
  const btnTheme = document.getElementById('btn-theme');
  const themeIcon = document.getElementById('theme-icon');
  const btnSound = document.getElementById('btn-sound');
  const soundIcon = document.getElementById('sound-icon');
  const btnHelp = document.getElementById('btn-help');

  const winModal = document.getElementById('win-modal');
  const winEmoji = document.getElementById('win-emoji');
  const winHeading = document.getElementById('win-heading');
  const winSub = document.getElementById('win-sub');
  const winTime = document.getElementById('win-time');
  const winCircles = document.getElementById('win-circles');
  const winHints = document.getElementById('win-hints');
  const btnWinNext = document.getElementById('btn-win-next');
  const btnShareDaily = document.getElementById('btn-share-daily');

  const helpModal = document.getElementById('help-modal');
  const btnCloseHelp = document.getElementById('btn-close-help');

  // Persistent Save State
  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      maxLevel: 1,
      currentLevel: 1,
      dailyStreak: 0,
      lastDailyWon: null,
      dailyCompleted: {},
      theme: 'chalk',
      muted: false,
    };
  }

  let save = loadSave();

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  // Runtime State
  const state = {
    mode: 'adventure', // 'adventure' | 'daily'
    level: null,
    cellSet: new Set(),
    wallSet: new Set(),
    path: [], // [[r, c], ...]
    visited: new Set(), // Set of 'r,c'
    dragging: false,
    activePointerId: null,
    pointerPos: null, // {x, y} in CSS px
    hintSteps: [], // [[r, c], ...] previewed hint path
    hintAnchor: null, // [r, c] start of hint preview
    hintsUsed: 0,
    won: false,
    startTimeMs: 0,
    elapsedSec: 0,
    timerInterval: null,
    // Layout metrics
    width: 300,
    height: 300,
    dpr: 1,
    cellSize: 56,
    offsetX: 0,
    offsetY: 0,
    radius: 18,
    // Visual juice
    particles: [],
    pulseCell: null, // { key, untilMs, color }
    shakeUntilMs: 0,
    wobbleCache: new Map(),
    toastTimer: null,
    animTime: 0,
  };

  // --- Theme & Sound Init ---
  function applyTheme(theme) {
    save.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    themeIcon.textContent = theme === 'chalk' ? '🌙' : '🖍️';
    const edgeColor = theme === 'chalk' ? '#121a17' : '#070a12';
    document.documentElement.style.backgroundColor = edgeColor;
    document.body.style.backgroundColor = edgeColor;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', edgeColor);
    persistSave();
  }

  function applySound(muted) {
    save.muted = muted;
    AudioFX.setMuted(muted);
    soundIcon.textContent = muted ? '🔇' : '🔊';
    persistSave();
  }

  applyTheme(save.theme || 'chalk');
  applySound(Boolean(save.muted));

  // --- Toast Helper ---
  function showToast(msg, duration = 1900) {
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('visible');
    }, duration);
  }

  // --- Timer ---
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function startTimer() {
    stopTimer();
    state.startTimeMs = Date.now();
    state.elapsedSec = 0;
    timerEl.textContent = '0:00';
    state.timerInterval = setInterval(() => {
      if (!state.won) {
        state.elapsedSec = Math.floor((Date.now() - state.startTimeMs) / 1000);
        timerEl.textContent = formatTime(state.elapsedSec);
      }
    }, 500);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  // --- Level Loading ---
  function loadLevel() {
    winModal.classList.add('hidden');
    state.won = false;
    state.path = [];
    state.visited.clear();
    state.dragging = false;
    state.pointerPos = null;
    state.hintSteps = [];
    state.hintAnchor = null;
    state.hintsUsed = 0;
    state.pulseCell = null;
    state.wobbleCache.clear();

    if (state.mode === 'daily') {
      const today = Engine.getDailyDateKey();
      state.level = Engine.getDailyLevel(today);
      tabDaily.classList.add('active');
      tabAdventure.classList.remove('active');
      btnPrevLevel.classList.add('hidden');
      btnNextLevel.classList.add('hidden');
    } else {
      state.level = Engine.getLevel(save.currentLevel);
      tabAdventure.classList.add('active');
      tabDaily.classList.remove('active');
      btnPrevLevel.classList.remove('hidden');
      btnNextLevel.classList.remove('hidden');
      btnPrevLevel.disabled = save.currentLevel <= 1;
      btnNextLevel.disabled = save.currentLevel >= save.maxLevel;
    }

    state.cellSet = new Set(state.level.cells.map(([r, c]) => Engine.cellKey(r, c)));
    state.wallSet = new Set(state.level.walls || []);

    // Precompute deterministic slight hand-drawn chalk offsets per circle
    for (const [r, c] of state.level.cells) {
      const k = Engine.cellKey(r, c);
      const seed = (r * 31 + c * 17 + (state.level.id || 7) * 13) % 97;
      state.wobbleCache.set(k, {
        rot: ((seed % 11) - 5) * 0.05,
        rx: 0.96 + ((seed % 7) / 70),
        ry: 0.96 + (((seed * 3) % 7) / 70),
      });
    }

    levelTitleEl.textContent = state.level.title;
    levelSubtitleEl.textContent = state.level.subtitle || 'Relie tous les cercles en un seul trait';
    updateBadges();
    updateProgress();
    computeLayout();
    startTimer();
  }

  function updateBadges() {
    badgeLevel.textContent = `Niv. ${save.currentLevel}`;
    badgeStreak.textContent = `🔥 ${save.dailyStreak}`;
  }

  function updateProgress() {
    const total = state.level.cells.length;
    const count = state.path.length;
    progressTextEl.textContent = `${count} / ${total}`;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    progressFillEl.style.width = `${pct}%`;
  }

  // --- Layout & Coordinate Conversion ---
  function computeLayout() {
    const rect = boardFrame.getBoundingClientRect();
    state.width = Math.max(200, rect.width);
    state.height = Math.max(200, rect.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, 3);

    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    if (!state.level) return;

    const padX = 20;
    const padY = 22;
    const availW = state.width - padX * 2;
    const availH = state.height - padY * 2;
    const size = Math.floor(Math.min(availW / state.level.cols, availH / state.level.rows, 96));

    state.cellSize = Math.max(36, size);
    state.offsetX = (state.width - state.cellSize * state.level.cols) / 2;
    state.offsetY = (state.height - state.cellSize * state.level.rows) / 2;
    state.radius = Math.max(13, Math.min(30, state.cellSize * 0.32));
  }

  function cellCenter(r, c) {
    return {
      x: state.offsetX + (c + 0.5) * state.cellSize,
      y: state.offsetY + (r + 0.5) * state.cellSize,
    };
  }

  function hitTestCell(x, y) {
    const col = Math.floor((x - state.offsetX) / state.cellSize);
    const row = Math.floor((y - state.offsetY) / state.cellSize);
    if (row < 0 || row >= state.level.rows || col < 0 || col >= state.level.cols) return null;
    const k = Engine.cellKey(row, col);
    if (!state.cellSet.has(k)) return null;

    const center = cellCenter(row, col);
    const dist = Math.hypot(x - center.x, y - center.y);
    // Generous hitbox for thumb comfort
    if (dist <= state.cellSize * 0.48) {
      return [row, col];
    }
    return null;
  }

  // --- Game Rules & Path Mutation ---
  function getExpectedNextCheckpoint() {
    const cps = state.level.checkpoints || {};
    let nextCp = 1;
    for (const [r, c] of state.path) {
      const v = cps[Engine.cellKey(r, c)];
      if (v === nextCp) nextCp++;
    }
    return nextCp;
  }

  function canStepTo(r, c) {
    const k = Engine.cellKey(r, c);
    if (!state.cellSet.has(k) || state.visited.has(k)) return { ok: false, reason: 'visited' };

    const cps = state.level.checkpoints || {};
    const expectedCp = getExpectedNextCheckpoint();
    if (cps[k] !== undefined && cps[k] !== expectedCp) {
      return { ok: false, reason: 'checkpoint', expected: expectedCp };
    }

    if (state.path.length === 0) {
      if (state.level.forcedStart) {
        const [sr, sc] = state.level.forcedStart;
        if (r !== sr || c !== sc) {
          return { ok: false, reason: 'start' };
        }
      }
      return { ok: true };
    }

    const [hr, hc] = state.path[state.path.length - 1];
    const dist = Math.abs(r - hr) + Math.abs(c - hc);
    if (dist !== 1) return { ok: false, reason: 'not-adjacent' };
    if (state.wallSet.has(Engine.wallKey(hr, hc, r, c))) {
      return { ok: false, reason: 'wall' };
    }
    return { ok: true };
  }

  function pushStep(r, c) {
    const k = Engine.cellKey(r, c);
    state.path.push([r, c]);
    state.visited.add(k);

    // Clear hint preview once player advances past it
    if (state.hintSteps.length > 0) {
      const nextHint = state.hintSteps[0];
      if (nextHint[0] === r && nextHint[1] === c) {
        state.hintSteps.shift();
        state.hintAnchor = [r, c];
      } else {
        state.hintSteps = [];
        state.hintAnchor = null;
      }
    }

    const center = cellCenter(r, c);
    spawnChalkBurst(center.x, center.y, 7);
    AudioFX.playStep(state.path.length - 1, state.level.cells.length);
    updateProgress();

    if (state.path.length === state.level.cells.length) {
      handleWin();
    }
  }

  function popStep(silent = false) {
    if (state.path.length === 0) return;
    const [r, c] = state.path.pop();
    state.visited.delete(Engine.cellKey(r, c));
    state.hintSteps = [];
    state.hintAnchor = null;
    if (!silent) {
      AudioFX.playBack(state.path.length, state.level.cells.length);
    }
    updateProgress();
  }

  function truncateTo(index) {
    if (index < 0 || index >= state.path.length - 1) return;
    while (state.path.length - 1 > index) {
      const [r, c] = state.path.pop();
      state.visited.delete(Engine.cellKey(r, c));
    }
    state.hintSteps = [];
    state.hintAnchor = null;
    AudioFX.playBack(state.path.length, state.level.cells.length);
    updateProgress();
  }

  function triggerBlockedFeedback(reason, targetCell) {
    const now = performance.now();
    if (now < state.shakeUntilMs) return; // debounce rapid drag feedback
    state.shakeUntilMs = now + 220;
    AudioFX.playBlocked();

    if (reason === 'start' && state.level.forcedStart) {
      const sk = Engine.cellKey(state.level.forcedStart[0], state.level.forcedStart[1]);
      state.pulseCell = { key: sk, untilMs: now + 900 };
      const hasCp = Object.keys(state.level.checkpoints || {}).length > 0;
      showToast(hasCp ? 'Commence sur le numéro 1' : 'Commence sur l’étoile ★', 1500);
    } else if (reason === 'checkpoint') {
      const expected = getExpectedNextCheckpoint();
      const cps = state.level.checkpoints || {};
      const expKey = Object.keys(cps).find((k) => cps[k] === expected);
      if (expKey) state.pulseCell = { key: expKey, untilMs: now + 900 };
      showToast(`Passe d’abord par le numéro ${expected} !`, 1600);
    } else if (reason === 'wall' && targetCell) {
      state.pulseCell = { key: Engine.cellKey(targetCell[0], targetCell[1]), untilMs: now + 450 };
    }
  }

  /**
   * Smart movement handler:
   * - Single adjacent step
   * - Fast straight-line swipe interpolation (e.g., jumping 2-3 cells in one fast flick)
   * - Gentle 90° corner assist when thumb cuts slightly diagonally
   * - Smooth backtracking onto previous cell
   */
  function handleDragToward(r, c, pointerX, pointerY) {
    if (state.won) return;

    const k = Engine.cellKey(r, c);

    // 1. Backtrack onto immediately previous circle
    if (state.path.length >= 2) {
      const prev = state.path[state.path.length - 2];
      if (prev[0] === r && prev[1] === c) {
        popStep();
        return;
      }
    }

    // Ignore hovering over current head
    if (state.path.length > 0) {
      const head = state.path[state.path.length - 1];
      if (head[0] === r && head[1] === c) return;
    }

    // 2. Starting fresh
    if (state.path.length === 0) {
      const check = canStepTo(r, c);
      if (check.ok) {
        pushStep(r, c);
      } else {
        triggerBlockedFeedback(check.reason, [r, c]);
      }
      return;
    }

    const [hr, hc] = state.path[state.path.length - 1];
    const dr = r - hr;
    const dc = c - hc;
    const manhattan = Math.abs(dr) + Math.abs(dc);

    // 3. Direct orthogonal neighbor
    if (manhattan === 1) {
      const check = canStepTo(r, c);
      if (check.ok) {
        pushStep(r, c);
      } else if (check.reason === 'wall' || check.reason === 'checkpoint') {
        triggerBlockedFeedback(check.reason, [r, c]);
      }
      return;
    }

    // 4. Fast straight-line swipe interpolation (same row or same col)
    if ((dr === 0 || dc === 0) && manhattan > 1) {
      const stepR = Math.sign(dr);
      const stepC = Math.sign(dc);
      const steps = [];
      let cr = hr;
      let cc = hc;
      let allValid = true;

      // Simulate sequentially
      const tempVisited = new Set(state.visited);
      let tempNextCp = getExpectedNextCheckpoint();
      const cps = state.level.checkpoints || {};

      for (let i = 0; i < manhattan; i++) {
        const nr = cr + stepR;
        const nc = cc + stepC;
        const nk = Engine.cellKey(nr, nc);
        if (!state.cellSet.has(nk) || tempVisited.has(nk) || state.wallSet.has(Engine.wallKey(cr, cc, nr, nc))) {
          allValid = false;
          break;
        }
        if (cps[nk] !== undefined) {
          if (cps[nk] !== tempNextCp) {
            allValid = false;
            break;
          }
          tempNextCp++;
        }
        tempVisited.add(nk);
        steps.push([nr, nc]);
        cr = nr;
        cc = nc;
      }

      if (allValid && steps.length > 0) {
        for (const [sr, sc] of steps) {
          if (state.won) break;
          pushStep(sr, sc);
        }
      }
      return;
    }

    // 5. Gentle 90° corner cut assist (diagonal distance 1,1)
    if (Math.abs(dr) === 1 && Math.abs(dc) === 1 && !state.visited.has(k)) {
      const cornerA = [hr, c];
      const cornerB = [r, hc];

      const validCorner = (mid) => {
        const c1 = canStepTo(mid[0], mid[1]);
        if (!c1.ok) return false;
        const mk = Engine.cellKey(mid[0], mid[1]);
        if (state.wallSet.has(Engine.wallKey(mid[0], mid[1], r, c))) return false;
        const cps = state.level.checkpoints || {};
        let nextCp = getExpectedNextCheckpoint();
        if (cps[mk] === nextCp) nextCp++;
        if (cps[k] !== undefined && cps[k] !== nextCp) return false;
        return true;
      };

      const okA = validCorner(cornerA);
      const okB = validCorner(cornerB);

      if (okA && !okB) {
        pushStep(cornerA[0], cornerA[1]);
        if (!state.won) pushStep(r, c);
      } else if (okB && !okA) {
        pushStep(cornerB[0], cornerB[1]);
        if (!state.won) pushStep(r, c);
      } else if (okA && okB) {
        // Pick the corner closer to the finger
        const pA = cellCenter(cornerA[0], cornerA[1]);
        const pB = cellCenter(cornerB[0], cornerB[1]);
        const dA = Math.hypot(pointerX - pA.x, pointerY - pA.y);
        const dB = Math.hypot(pointerX - pB.x, pointerY - pB.y);
        const pick = dA <= dB ? cornerA : cornerB;
        pushStep(pick[0], pick[1]);
        if (!state.won) pushStep(r, c);
      }
    }
  }

  // --- Victory Handling ---
  function handleWin() {
    state.won = true;
    state.dragging = false;
    state.pointerPos = null;
    stopTimer();
    AudioFX.playWin();

    // Big chalk confetti celebration!
    spawnWinConfetti();

    const finalSec = Math.max(1, Math.round((Date.now() - state.startTimeMs) / 1000));
    state.elapsedSec = finalSec;
    timerEl.textContent = formatTime(finalSec);

    if (state.mode === 'daily') {
      const today = state.level.dateKey;
      if (!save.dailyCompleted[today]) {
        // Check if yesterday was completed to maintain streak
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yKey = Engine.getDailyDateKey(yesterday);
        save.dailyStreak = save.lastDailyWon === yKey ? save.dailyStreak + 1 : 1;
        save.lastDailyWon = today;
        save.dailyCompleted[today] = { time: finalSec, hints: state.hintsUsed };
        persistSave();
      }
      winEmoji.textContent = '🏆';
      winHeading.textContent = 'Défi du jour réussi !';
      winSub.textContent = `Série en cours : 🔥 ${save.dailyStreak} jour${save.dailyStreak > 1 ? 's' : ''}`;
      btnShareDaily.classList.remove('hidden');
      btnWinNext.textContent = 'Retour à l’aventure →';
    } else {
      if (save.currentLevel >= save.maxLevel) {
        save.maxLevel = save.currentLevel + 1;
        persistSave();
      }
      winEmoji.textContent = save.currentLevel === 4 ? '🔥' : '✨';
      winHeading.textContent = `Niveau ${save.currentLevel} réussi !`;
      winSub.textContent =
        state.hintsUsed === 0
          ? 'Sans aucun indice, chapeau !'
          : 'Tous les cercles reliés en un seul trait.';
      btnShareDaily.classList.add('hidden');
      btnWinNext.textContent = `Niveau ${save.currentLevel + 1} →`;
    }

    updateBadges();
    winTime.textContent = formatTime(finalSec);
    winCircles.textContent = String(state.level.cells.length);
    winHints.textContent = String(state.hintsUsed);

    setTimeout(() => {
      if (state.won) {
        winModal.classList.remove('hidden');
      }
    }, 520);
  }

  // --- Smart Hint ---
  function triggerHint() {
    if (state.won) return;
    const hint = Engine.getSmartHint(state.level, state.path);
    state.hintsUsed++;
    AudioFX.playHint();

    if (hint.deadEnd) {
      if (hint.goodPrefixLen > 0) {
        truncateTo(hint.goodPrefixLen - 1);
        showToast('Impasse détectée ! Retour sur la bonne voie', 2100);
      } else {
        state.path = [];
        state.visited.clear();
        updateProgress();
        showToast('Impasse ! Essaye depuis ce départ', 2100);
      }
    } else {
      showToast('Suis le tracé en pointillés', 1600);
    }

    state.hintAnchor = state.path.length > 0 ? state.path[state.path.length - 1] : null;
    state.hintSteps = hint.nextSteps || [];
  }

  // --- Particle System (Chalk Dust & Confetti) ---
  function spawnChalkBurst(x, y, count = 8) {
    const isNeon = save.theme === 'neon';
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 2.1;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.5 + Math.random() * 2.6,
        alpha: 0.9,
        decay: 0.028 + Math.random() * 0.025,
        color: isNeon ? '#38e8ff' : '#f9d976',
      });
    }
  }

  function spawnWinConfetti() {
    const colors =
      save.theme === 'neon'
        ? ['#38e8ff', '#b28dff', '#ff5c8a', '#64ffda']
        : ['#f9d976', '#7de2c4', '#ff9e80', '#f5f1e4'];
    for (let i = 0; i < 48; i++) {
      const cx = state.width * (0.2 + Math.random() * 0.6);
      const cy = state.height * (0.25 + Math.random() * 0.45);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 4.2;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.4,
        size: 2.5 + Math.random() * 3.5,
        alpha: 1,
        decay: 0.014 + Math.random() * 0.012,
        gravity: 0.06,
        color: colors[i % colors.length],
      });
    }
  }

  // --- Canvas Rendering ---
  function drawFrame(ts) {
    state.animTime = ts;
    ctx.clearRect(0, 0, state.width, state.height);

    if (!state.level) {
      requestAnimationFrame(drawFrame);
      return;
    }

    const isNeon = save.theme === 'neon';
    const r = state.radius;

    ctx.save();
    // Subtle board shake on blocked move
    if (ts < state.shakeUntilMs) {
      const intensity = ((state.shakeUntilMs - ts) / 220) * 4;
      ctx.translate(Math.sin(ts * 0.08) * intensity, 0);
    }

    // 1. Draw Hint preview (dashed glowing path)
    if (state.hintSteps.length > 0) {
      const pts = [];
      if (state.hintAnchor) pts.push(cellCenter(state.hintAnchor[0], state.hintAnchor[1]));
      for (const [hr, hc] of state.hintSteps) {
        pts.push(cellCenter(hr, hc));
      }
      if (pts.length >= 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = isNeon ? 'rgba(178, 141, 255, 0.78)' : 'rgba(125, 226, 196, 0.85)';
        ctx.lineWidth = Math.max(5, r * 0.34);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([7, 8]);
        ctx.lineDashOffset = -(ts * 0.03);
        ctx.stroke();
        ctx.restore();
      } else if (pts.length === 1) {
        // Highlight starting hint circle
        const pulse = 0.5 + 0.5 * Math.sin(ts * 0.008);
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, r + 6 + pulse * 4, 0, Math.PI * 2);
        ctx.strokeStyle = isNeon ? 'rgba(178, 141, 255, 0.8)' : 'rgba(125, 226, 196, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 2. Draw Red Chalk Walls (barriers between adjacent cells)
    for (const wk of state.wallSet) {
      const [a, b] = wk.split('|');
      const [r1, c1] = a.split(',').map(Number);
      const [r2, c2] = b.split(',').map(Number);
      const p1 = cellCenter(r1, c1);
      const p2 = cellCenter(r2, c2);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const halfLen = state.cellSize * 0.32;

      ctx.save();
      ctx.beginPath();
      if (r1 === r2) {
        // Vertical wall between left/right neighbors
        ctx.moveTo(mx, my - halfLen);
        ctx.lineTo(mx, my + halfLen);
      } else {
        // Horizontal wall between top/bottom neighbors
        ctx.moveTo(mx - halfLen, my);
        ctx.lineTo(mx + halfLen, my);
      }
      ctx.strokeStyle = isNeon ? '#ff5c8a' : '#ff7b72';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      if (isNeon) {
        ctx.shadowColor = '#ff5c8a';
        ctx.shadowBlur = 10;
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Draw Connected Chalk Path
    if (state.path.length >= 2) {
      const pts = state.path.map(([pr, pc]) => cellCenter(pr, pc));

      ctx.save();
      const firstPt = pts[0];
      const lastPt = pts[pts.length - 1];
      const grad = ctx.createLinearGradient(firstPt.x, firstPt.y, lastPt.x, lastPt.y);
      if (isNeon) {
        grad.addColorStop(0, '#38e8ff');
        grad.addColorStop(0.55, '#8b7dff');
        grad.addColorStop(1, '#ff73b3');
      } else {
        grad.addColorStop(0, '#f5f1e4');
        grad.addColorStop(1, '#f9d976');
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(7, r * 0.44);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (isNeon) {
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 14;
      } else {
        ctx.shadowColor = 'rgba(249, 217, 118, 0.35)';
        ctx.shadowBlur = 8;
      }
      ctx.stroke();

      // Subtle inner chalk texture highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = Math.max(2, r * 0.13);
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Live Rubber-band Finger Preview
    if (state.dragging && state.pointerPos && state.path.length > 0 && !state.won) {
      const head = state.path[state.path.length - 1];
      const hp = cellCenter(head[0], head[1]);
      const dx = state.pointerPos.x - hp.x;
      const dy = state.pointerPos.y - hp.y;
      const dist = Math.hypot(dx, dy);
      const maxStretch = state.cellSize * 0.72;
      if (dist > r * 0.5) {
        const scale = Math.min(1, maxStretch / dist);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(hp.x, hp.y);
        ctx.lineTo(hp.x + dx * scale, hp.y + dy * scale);
        ctx.strokeStyle = isNeon ? 'rgba(56, 232, 255, 0.42)' : 'rgba(249, 217, 118, 0.45)';
        ctx.lineWidth = Math.max(5, r * 0.32);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Draw Circles (Nodes)
    const headKey =
      state.path.length > 0
        ? Engine.cellKey(state.path[state.path.length - 1][0], state.path[state.path.length - 1][1])
        : null;
    const startKey = state.level.forcedStart
      ? Engine.cellKey(state.level.forcedStart[0], state.level.forcedStart[1])
      : null;
    const cps = state.level.checkpoints || {};

    for (const [cr, cc] of state.level.cells) {
      const k = Engine.cellKey(cr, cc);
      const { x, y } = cellCenter(cr, cc);
      const isVisited = state.visited.has(k);
      const isHead = k === headKey;
      const isStart = k === startKey;
      const cpNum = cps[k];
      const wob = state.wobbleCache.get(k) || { rot: 0, rx: 1, ry: 1 };

      // Pulsing halo for forced start when board empty, or active alert pulse
      const isAlertPulse = state.pulseCell && state.pulseCell.key === k && ts < state.pulseCell.untilMs;
      if ((isStart && state.path.length === 0) || isAlertPulse) {
        const wave = 0.5 + 0.5 * Math.sin(ts * 0.009);
        ctx.beginPath();
        ctx.arc(x, y, r + 4 + wave * 6, 0, Math.PI * 2);
        ctx.strokeStyle = isAlertPulse
          ? 'rgba(255, 123, 114, 0.78)'
          : isNeon
            ? `rgba(56, 232, 255, ${0.25 + wave * 0.45})`
            : `rgba(249, 217, 118, ${0.28 + wave * 0.48})`;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      // Circle body
      ctx.save();
      ctx.translate(x, y);
      if (!isNeon) {
        ctx.rotate(wob.rot);
        ctx.scale(wob.rx, wob.ry);
      }

      const drawR = isHead ? r * 1.12 : r;
      ctx.beginPath();
      ctx.arc(0, 0, drawR, 0, Math.PI * 2);

      if (isHead) {
        ctx.fillStyle = isNeon ? '#38e8ff' : '#f9d976';
        ctx.shadowColor = isNeon ? '#38e8ff' : 'rgba(249, 217, 118, 0.55)';
        ctx.shadowBlur = isNeon ? 16 : 10;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      } else if (isVisited) {
        ctx.fillStyle = isNeon ? '#13243b' : '#26382f';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = isNeon ? '#38e8ff' : '#f9d976';
        ctx.stroke();
      } else {
        ctx.fillStyle = isNeon ? 'rgba(20, 28, 48, 0.9)' : 'rgba(20, 29, 25, 0.85)';
        ctx.fill();
        ctx.lineWidth = cpNum !== undefined || isStart ? 3.2 : 2.8;
        ctx.strokeStyle =
          cpNum !== undefined
            ? isNeon
              ? '#b28dff'
              : '#7de2c4'
            : isStart
              ? isNeon
                ? '#38e8ff'
                : '#f9d976'
              : isNeon
                ? 'rgba(200, 220, 255, 0.55)'
                : 'rgba(245, 241, 228, 0.82)';
        ctx.stroke();
      }
      ctx.restore();

      // Label inside circle (checkpoint number or forced start star)
      if (cpNum !== undefined) {
        ctx.save();
        ctx.font = `800 ${Math.round(r * 0.95)}px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isHead
          ? isNeon
            ? '#06121b'
            : '#1a211d'
          : isVisited
            ? isNeon
              ? '#38e8ff'
              : '#f9d976'
            : isNeon
              ? '#e4d8ff'
              : '#9ff0d6';
        ctx.fillText(String(cpNum), x, y + 1);
        ctx.restore();
      } else if (isStart) {
        ctx.save();
        ctx.font = `700 ${Math.round(r * 0.95)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isHead
          ? isNeon
            ? '#06121b'
            : '#1a211d'
          : isNeon
            ? '#38e8ff'
            : '#f9d976';
        ctx.fillText('★', x, y + 1);
        ctx.restore();
      } else if (isVisited && !isHead) {
        // Subtle center dot on visited circles
        ctx.beginPath();
        ctx.arc(x, y, r * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = isNeon ? '#38e8ff' : '#f9d976';
        ctx.fill();
      }
    }

    // 6. Particles (Chalk dust & Confetti)
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.gravity) p.vy += p.gravity;
      p.alpha -= p.decay;
      if (p.alpha <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    requestAnimationFrame(drawFrame);
  }

  // --- Pointer Events (Touch & Mouse) ---
  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state.won) return;
    e.preventDefault();
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    }

    const pos = getCanvasCoords(e);
    state.activePointerId = e.pointerId;
    state.pointerPos = pos;

    const hit = hitTestCell(pos.x, pos.y);
    if (!hit) return;

    const [r, c] = hit;
    const k = Engine.cellKey(r, c);

    // If path already started and player taps an earlier circle in path -> jump back & drag from there!
    if (state.visited.has(k)) {
      const idx = state.path.findIndex(([pr, pc]) => pr === r && pc === c);
      if (idx !== -1) {
        if (idx < state.path.length - 1) {
          truncateTo(idx);
        }
        state.dragging = true;
      }
      return;
    }

    // If path is empty -> start here
    if (state.path.length === 0) {
      const check = canStepTo(r, c);
      if (check.ok) {
        state.dragging = true;
        pushStep(r, c);
      } else {
        triggerBlockedFeedback(check.reason, hit);
      }
      return;
    }

    // If path exists and user taps an adjacent unvisited circle -> step there and begin dragging!
    const check = canStepTo(r, c);
    if (check.ok) {
      state.dragging = true;
      pushStep(r, c);
    } else if (check.reason === 'wall' || check.reason === 'checkpoint') {
      triggerBlockedFeedback(check.reason, hit);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.dragging || state.won || e.pointerId !== state.activePointerId) return;
    e.preventDefault();
    const pos = getCanvasCoords(e);
    state.pointerPos = pos;

    const hit = hitTestCell(pos.x, pos.y);
    if (hit) {
      handleDragToward(hit[0], hit[1], pos.x, pos.y);
    }
  });

  function endPointer(e) {
    if (e.pointerId !== state.activePointerId) return;
    state.dragging = false;
    state.activePointerId = null;
    state.pointerPos = null;
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  // Prevent iOS Safari scroll bounce on canvas
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // --- Button Wiring ---
  btnUndo.addEventListener('click', () => {
    if (!state.won) popStep();
  });

  btnReset.addEventListener('click', () => {
    if (state.path.length > 0 && !state.won) {
      state.path = [];
      state.visited.clear();
      state.hintSteps = [];
      state.hintAnchor = null;
      AudioFX.playBack(0, 10);
      updateProgress();
    }
  });

  btnHint.addEventListener('click', triggerHint);

  btnTheme.addEventListener('click', () => {
    applyTheme(save.theme === 'chalk' ? 'neon' : 'chalk');
  });

  btnSound.addEventListener('click', () => {
    applySound(!save.muted);
    if (!save.muted) AudioFX.playStep(4, 10);
  });

  btnHelp.addEventListener('click', () => helpModal.classList.remove('hidden'));
  btnCloseHelp.addEventListener('click', () => helpModal.classList.add('hidden'));
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.classList.add('hidden');
  });

  tabAdventure.addEventListener('click', () => {
    if (state.mode !== 'adventure') {
      state.mode = 'adventure';
      loadLevel();
    }
  });

  tabDaily.addEventListener('click', () => {
    if (state.mode !== 'daily') {
      state.mode = 'daily';
      loadLevel();
    }
  });

  btnPrevLevel.addEventListener('click', () => {
    if (state.mode === 'adventure' && save.currentLevel > 1) {
      save.currentLevel--;
      persistSave();
      loadLevel();
    }
  });

  btnNextLevel.addEventListener('click', () => {
    if (state.mode === 'adventure' && save.currentLevel < save.maxLevel) {
      save.currentLevel++;
      persistSave();
      loadLevel();
    }
  });

  btnWinNext.addEventListener('click', () => {
    if (state.mode === 'daily') {
      state.mode = 'adventure';
      loadLevel();
    } else {
      save.currentLevel++;
      if (save.currentLevel > save.maxLevel) save.maxLevel = save.currentLevel;
      persistSave();
      loadLevel();
    }
  });

  btnShareDaily.addEventListener('click', async () => {
    const today = state.level.dateKey;
    const text = `🖍️ Brain Test — Défi du ${today.split('-').reverse().join('/')}\n⏱️ ${formatTime(state.elapsedSec)} • ⭕ ${state.level.cells.length} cercles • 💡 ${state.hintsUsed} indice${state.hintsUsed > 1 ? 's' : ''}\n🔥 Série : ${save.dailyStreak}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast('Score copié !', 1600);
      }
    } catch (_) {
      showToast('Score prêt à partager !', 1400);
    }
  });

  // Keyboard support for desktop testing
  window.addEventListener('keydown', (e) => {
    if (!helpModal.classList.contains('hidden')) {
      if (e.key === 'Escape') helpModal.classList.add('hidden');
      return;
    }
    if (state.won) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        btnWinNext.click();
      }
      return;
    }
    const dirMap = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    if (dirMap[e.key]) {
      e.preventDefault();
      if (state.path.length === 0) {
        const s = state.level.forcedStart || state.level.cells[0];
        pushStep(s[0], s[1]);
        return;
      }
      const [hr, hc] = state.path[state.path.length - 1];
      const [dr, dc] = dirMap[e.key];
      handleDragToward(hr + dr, hc + dc, 0, 0);
    } else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') {
      popStep();
    } else if (e.key.toLowerCase() === 'r') {
      btnReset.click();
    } else if (e.key.toLowerCase() === 'h') {
      triggerHint();
    }
  });

  // Resize observer for responsive layout
  const ro = new ResizeObserver(() => computeLayout());
  ro.observe(boardFrame);
  window.addEventListener('resize', computeLayout);

  // Register Service Worker for offline PWA play
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Boot!
  loadLevel();
  requestAnimationFrame(drawFrame);
})();
