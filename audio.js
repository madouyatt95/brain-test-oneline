/**
 * Brain Test — One Line
 * Synthesized tactile audio (Web Audio API) + gentle haptics
 */

(function (global) {
  'use strict';

  // Warm C-major pentatonic scale spanning 2+ octaves (soothing rising combo!)
  const SCALE = [
    261.63, 293.66, 329.63, 392.0, 440.0,
    523.25, 587.33, 659.25, 783.99, 880.0,
    1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
  ];

  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function vibrate(pattern) {
    if (muted) return;
    if (navigator && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  // Subtle filtered chalk tap noise burst
  function chalkScratch(audioCtx, now, gainVal = 0.045) {
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.032);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 1.8;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(now);
  }

  function playStep(stepIndex, totalSteps) {
    vibrate(8);
    const audioCtx = ensureCtx();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const progress = totalSteps > 1 ? stepIndex / (totalSteps - 1) : 0;
    const noteIdx = Math.min(SCALE.length - 1, Math.floor(progress * (SCALE.length - 1)));
    const freq = SCALE[noteIdx];

    // Soft marimba-like sine + subtle harmonic
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    chalkScratch(audioCtx, now, 0.035);
  }

  function playBack(stepIndex, totalSteps) {
    vibrate(5);
    const audioCtx = ensureCtx();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const progress = totalSteps > 1 ? Math.max(0, stepIndex) / (totalSteps - 1) : 0;
    const noteIdx = Math.min(SCALE.length - 1, Math.floor(progress * (SCALE.length - 1)));
    const freq = SCALE[noteIdx] * 0.88;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.08);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function playBlocked() {
    vibrate([18, 25, 18]);
    const audioCtx = ensureCtx();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function playWin() {
    vibrate([18, 40, 24, 40, 45]);
    const audioCtx = ensureCtx();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((freq, i) => {
      const start = now + i * 0.065;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  function playHint() {
    vibrate(12);
    const audioCtx = ensureCtx();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    [659.25, 880.0].forEach((freq, i) => {
      const start = now + i * 0.08;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  global.BrainTestAudio = {
    setMuted(val) {
      muted = Boolean(val);
    },
    isMuted() {
      return muted;
    },
    playStep,
    playBack,
    playBlocked,
    playWin,
    playHint,
  };
})(window);
