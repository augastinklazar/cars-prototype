/**
 * Procedural Web Audio Stock-Car V8 Engine, Drift Screech/Gravel, Nitro Whoosh & Collision Synth.
 * Zero external audio files; gracefully unlocks on first user gesture and supports mute/pause.
 */
export function createEngineAudio() {
  let ctx = null;
  let masterGain = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let slideFilter = null;
  let slideGain = null;
  let isUnlocked = false;
  let isMuted = false;
  let isPaused = false;

  function unlock() {
    if (isUnlocked) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();

      masterGain = ctx.createGain();
      masterGain.gain.value = isMuted ? 0 : 0.24;
      masterGain.connect(ctx.destination);

      // Warm stock-car V8 rumble: dual detuned oscillators into resonant lowpass filter
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 180;
      engineFilter.Q.value = 2.4;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 52;

      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 104.5;

      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      engineOsc1.start();
      engineOsc2.start();

      // Filtered noise buffer for tire drift screech / red-desert dirt gravel spray
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      slideFilter = ctx.createBiquadFilter();
      slideFilter.type = 'bandpass';
      slideFilter.frequency.value = 950;
      slideFilter.Q.value = 2.2;

      slideGain = ctx.createGain();
      slideGain.gain.value = 0;

      noiseSrc.connect(slideFilter);
      slideFilter.connect(slideGain);
      slideGain.connect(masterGain);
      noiseSrc.start();

      isUnlocked = true;
    } catch {
      // Ignore audio errors in headless environments
    }
  }

  function playCollisionThud(intensity = 0.6) {
    if (!isUnlocked || !ctx || isMuted || isPaused) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115 + intensity * 40, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
      gain.gain.setValueAtTime(0.45 * Math.min(1, intensity), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // Ignore
    }
  }

  function playTone(freq, startOffset, duration, type = 'triangle', peakGain = 0.24, endFreq = null) {
    if (!isUnlocked || !ctx || isMuted || isPaused) return;
    try {
      const t0 = ctx.currentTime + startOffset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
      }
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // Ignore
    }
  }

  // Crisp ascending dual-tone bell for passing a checkpoint gate
  function playCheckpointChime() {
    playTone(659.25, 0.0, 0.14, 'triangle', 0.28); // E5
    playTone(987.77, 0.07, 0.24, 'sine', 0.30); // B5
  }

  // Warm 3-note retro arcade brass/synth arpeggio for lap completion or race finish
  function playLapCompleteFanfare() {
    playTone(523.25, 0.0, 0.18, 'sawtooth', 0.18); // C5
    playTone(659.25, 0.11, 0.20, 'sawtooth', 0.20); // E5
    playTone(783.99, 0.22, 0.36, 'triangle', 0.28); // G5
    playTone(1046.5, 0.24, 0.42, 'sine', 0.22); // C6 shimmer
  }

  // Snappy upbeat confirmation ping for cleanly banking a drift combo
  function playDriftBankChime() {
    playTone(587.33, 0.0, 0.11, 'sine', 0.24, 880.0); // D5 -> A5 glide
    playTone(1174.66, 0.06, 0.18, 'triangle', 0.22); // D6 sparkle
  }

  function update(state, activePlaying) {
    if (!isUnlocked || !ctx) return;
    const now = ctx.currentTime;
    const audible = activePlaying && !isPaused && !isMuted;

    if (!audible) {
      engineGain.gain.setTargetAtTime(0, now, 0.06);
      slideGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const speedRatio = Math.min(1.3, state.speed / 44);
    const boostAdd = state.isBoosting ? 0.28 : 0;
    const baseHz = 46 + speedRatio * 112 + boostAdd * 45;

    engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.05);
    engineOsc2.frequency.setTargetAtTime(baseHz * 1.995, now, 0.05);
    engineFilter.frequency.setTargetAtTime(170 + speedRatio * 740 + boostAdd * 520, now, 0.06);
    engineGain.gain.setTargetAtTime(0.18 + speedRatio * 0.14 + boostAdd * 0.08, now, 0.07);

    // Tire screech on asphalt drift vs gravel spray on dirt
    const isDirt = state.surface !== 'asphalt';
    const slideIntensity = state.isDrifting
      ? Math.min(1, state.slipRatio * 1.2 + 0.3)
      : isDirt && state.speed > 6
        ? Math.min(0.45, state.speed / 60)
        : 0;

    slideFilter.frequency.setTargetAtTime(isDirt ? 620 : 1650, now, 0.08);
    slideFilter.Q.setTargetAtTime(isDirt ? 0.9 : 4.2, now, 0.08);
    slideGain.gain.setTargetAtTime(slideIntensity * (isDirt ? 0.18 : 0.14), now, 0.06);
  }

  function setMuted(muted) {
    isMuted = muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(isMuted ? 0 : 0.24, ctx.currentTime, 0.04);
    }
  }

  function setPaused(paused) {
    isPaused = paused;
  }

  function dispose() {
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    isUnlocked = false;
  }

  return {
    unlock,
    update,
    playCollisionThud,
    playCheckpointChime,
    playLapCompleteFanfare,
    playDriftBankChime,
    setMuted,
    setPaused,
    getMuted: () => isMuted,
    dispose,
  };
}
