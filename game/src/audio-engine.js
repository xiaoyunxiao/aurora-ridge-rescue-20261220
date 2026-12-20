// audio-engine.js — all sound is synthesised with WebAudio oscillators:
// a puttering piston engine and wind that follow the throttle, plus chimes
// for gates, delivered pods, warnings and the end of a sortie. No samples.

export function createAudio() {
  let ctx = null, engineOsc = null, engineOsc2 = null, engineGain = null;
  let windGain = null, master = null, muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    // Piston engine: two detuned saws through a lowpass, pitch from throttle.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 62;
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'square'; engineOsc2.frequency.value = 31;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    engineOsc.connect(filter); engineOsc2.connect(g2); g2.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); engineOsc2.start();
    // Wind: filtered noise, louder with airspeed.
    const noiseLen = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    noise.start();
  }

  function updateEngine(throttle, speed, flying) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const rpm = flying ? 46 + throttle * 74 : 0;
    engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.05 : 0, t, 0.12);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.11, speed / 900) : 0, t, 0.2);
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  return {
    ensureStarted, updateEngine,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    get muted() { return muted; },
    gateChime() { tone(880, 0.35, 'sine', 0.14); tone(1318, 0.5, 'sine', 0.12, 0.09); },
    podDelivered() { [659, 880, 1174].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, i * 0.1)); },
    podMissed() { tone(220, 0.4, 'triangle', 0.12, 0, 150); },
    podDropped() { tone(520, 0.5, 'sine', 0.08, 0, 190); },
    scrape() { tone(90, 0.35, 'sawtooth', 0.2, 0, 55); tone(1400, 0.12, 'square', 0.05); },
    landed() { tone(392, 0.4, 'triangle', 0.15); tone(587, 0.6, 'triangle', 0.15, 0.14); },
    warning() { tone(1046, 0.14, 'square', 0.06); },
    fanfare(win) {
      const notes = win ? [523, 659, 784, 1046] : [392, 330, 262, 196];
      notes.forEach((f, i) => tone(f, 0.65, 'triangle', 0.17, i * 0.16));
    },
  };
}
