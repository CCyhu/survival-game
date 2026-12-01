// Procedural WebAudio sound engine: zero external audio assets and zero network
// requests. The AudioContext is created and resumed strictly after the first user
// gesture (`unlock()`), keeping the title screen silent until interaction.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;
  let crackleGain = null;
  let crackleTimer = null;
  let windGain = null;
  let windStarted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    startWind();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !ctx) return;
    const c = ctx;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, filterType = 'lowpass') {
    if (muted || !ctx) return;
    const c = ctx;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
  }

  function startWind() {
    if (windStarted || !ctx) return;
    windStarted = true;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      last = (last + (Math.random() * 2 - 1) * 0.02) * 0.998;
      data[i] = last * 3;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    windGain = ctx.createGain();
    windGain.gain.value = muted ? 0 : 0.032;
    src.connect(filter).connect(windGain).connect(master);
    src.start();
  }

  return {
    unlock,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 1;
      if (windGain) windGain.gain.value = muted ? 0 : 0.032;
      if (crackleGain) crackleGain.gain.value = muted ? 0 : 0.05;
    },
    isMuted() {
      return muted;
    },
    setWind(phase) {
      if (windGain && !muted) windGain.gain.value = phase === 'night' ? 0.015 : phase === 'dusk' ? 0.025 : 0.035;
    },
    chop() {
      noise(0.09, 0.45, 950);
      tone(145, 0.08, 'triangle', 0.24, 72);
    },
    pickup() {
      tone(540, 0.08, 'sine', 0.2, 880);
    },
    eat() {
      tone(220, 0.07, 'square', 0.1, 160);
      setTimeout(() => tone(185, 0.08, 'square', 0.1, 135), 90);
    },
    cook() {
      noise(0.28, 0.22, 3200, 'highpass');
      setTimeout(() => tone(520, 0.16, 'sine', 0.16, 760), 120);
    },
    craft() {
      tone(680, 0.09, 'triangle', 0.22, 920);
      setTimeout(() => tone(880, 0.14, 'sine', 0.16, 1140), 75);
    },
    trap() {
      noise(0.1, 0.45, 1800, 'bandpass');
      tone(210, 0.11, 'sawtooth', 0.22, 85);
    },
    swing() {
      noise(0.14, 0.18, 2400);
    },
    hurt() {
      tone(92, 0.25, 'sawtooth', 0.3, 44);
      noise(0.14, 0.35, 520);
    },
    growl() {
      tone(72, 0.55, 'sawtooth', 0.15, 55);
      tone(108, 0.48, 'sawtooth', 0.09, 78);
    },
    howl() {
      tone(620, 1.15, 'sine', 0.09, 370);
      tone(930, 0.95, 'sine', 0.045, 610);
    },
    build() {
      tone(185, 0.1, 'triangle', 0.28, 120);
      setTimeout(() => tone(152, 0.12, 'triangle', 0.28, 98), 110);
    },
    chime() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.16), i * 110));
    },
    crackle(strength) {
      if (muted || !ctx) return;
      const c = ctx;
      if (!crackleGain) {
        crackleGain = c.createGain();
        crackleGain.gain.value = 0.05;
        crackleGain.connect(master);
        crackleTimer = setInterval(() => {
          if (muted || !crackleGain) return;
          if (Math.random() < 0.5) noise(0.05, 0.12 + Math.random() * 0.18, 3000);
        }, 140);
      }
      crackleGain.gain.value = 0.015 + 0.06 * Math.max(0, Math.min(1, strength));
    },
    stopCrackle() {
      if (crackleTimer) clearInterval(crackleTimer);
      crackleTimer = null;
      crackleGain = null;
    },
  };
}
