// Tiny WebAudio synth: engine hum pitched by speed, item jingles, bee buzz.
// Everything is generated — no audio files, no network.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 900;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
      return true;
    } catch { return false; }
  }
  function blip(freq, dur = 0.12, type = 'square', vol = 0.05, slide = 0) {
    if (!ensure()) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  return {
    unlock: ensure,
    setEngine(speedRatio, boosting, heat) {
      if (!ctx || !engine) return;
      engine.frequency.value = 55 + speedRatio * 165 + (boosting ? 40 : 0);
      engineGain.gain.value = 0.012 + speedRatio * 0.02;
      void heat;
    },
    pickup() { blip(880, 0.09); setTimeout(() => blip(1320, 0.12), 70); },
    coin() { blip(1560, 0.07, 'square', 0.035); },
    boost() { blip(300, 0.35, 'sawtooth', 0.05, 700); },
    hit() { blip(220, 0.3, 'sawtooth', 0.07, -150); },
    count(final) { blip(final ? 1046 : 523, final ? 0.45 : 0.18, 'square', 0.06); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.32, 'triangle', 0.07), i * 150)); },
  };
}
