// Synthesised sound with the Web Audio API — no audio files. A low engine
// hum follows the player's speed, and short blips mark the countdown,
// checkpoints, boost pads and the finish. Sound starts on the first user
// gesture (a browser rule) and M mutes it.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx || muted) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain.gain.value = 0.0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
  }

  function blip(freq, seconds, type = 'square', volume = 0.12) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    /** speedRatio in [0, 1]; drifting adds a rough edge to the note. */
    engine(speedRatio, drifting) {
      if (!ctx || !engineOsc) return;
      const target = muted ? 0 : 0.028 + speedRatio * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speedRatio * 165 + (drifting ? 18 : 0), ctx.currentTime, 0.06);
    },
    count(final) { blip(final ? 880 : 440, final ? 0.34 : 0.14, 'square', 0.14); },
    checkpoint() { blip(660, 0.09, 'sine', 0.08); },
    boost() { blip(990, 0.16, 'triangle', 0.12); },
    scrape() { blip(140, 0.07, 'sawtooth', 0.05); },
    finish() { blip(784, 0.2, 'square', 0.12); setTimeout(() => blip(1046, 0.34, 'square', 0.12), 130); },
    toggleMute() {
      muted = !muted;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      return muted;
    },
    get muted() { return muted; },
  };
}
