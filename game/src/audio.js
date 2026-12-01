// Sound only: every effect is synthesised with WebAudio, no audio files, nothing loaded
// over the network. The context is created on the first user gesture, so the title screen
// stays silent until the player starts; a mute toggle silences everything. A low wind
// loop — looped filtered noise, quieter at night — runs underneath once unlocked, so the
// forest has a sound of its own instead of silence between effects.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;
  let crackleGain = null;
  let crackleTimer = null;
  let windGain = null;
  let windStarted = false;

  /** The AudioContext exists only after a gesture calls unlock(); before that, silence. */
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 1;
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
    if (muted) return;
    const c = ensure();
    if (!c) return;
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

  function noise(dur, vol, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
  }

  /** The wind: two seconds of noise, looped through a low filter, barely there. */
  function startWind() {
    if (windStarted || !ctx) return;
    windStarted = true;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      // Brown-ish noise: each sample leans on the last, so it breathes instead of hissing.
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
    windGain.gain.value = muted ? 0 : 0.035;
    src.connect(filter).connect(windGain).connect(master);
    src.start();
  }

  return {
    unlock,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 1;
      if (windGain) windGain.gain.value = muted ? 0 : 0.035;
      if (crackleGain) crackleGain.gain.value = muted ? 0 : 0.05;
    },
    isMuted() {
      return muted;
    },
    /** Wind follows the clock: a breeze by day, almost still at night. */
    setWind(phase) {
      if (windGain && !muted) windGain.gain.value = phase === 'night' ? 0.012 : 0.035;
    },
    /** Axe hitting wood or stone: a woody thock. */
    chop() {
      noise(0.09, 0.5, 900);
      tone(140, 0.08, 'triangle', 0.25, 70);
    },
    /** Something picked up: a short rising blip. */
    pickup() {
      tone(520, 0.09, 'sine', 0.22, 880);
    },
    /** Eating berries: two soft munches. */
    eat() {
      tone(220, 0.07, 'square', 0.12, 160);
      setTimeout(() => tone(180, 0.08, 'square', 0.12, 130), 90);
    },
    /** Axe swing through the air. */
    swing() {
      noise(0.14, 0.18, 2400);
    },
    /** A wolf bite: a low snarl and a thud. */
    hurt() {
      tone(90, 0.25, 'sawtooth', 0.3, 45);
      noise(0.12, 0.35, 500);
    },
    /** A wolf growl: a low wobbling sawtooth. */
    growl() {
      tone(70, 0.6, 'sawtooth', 0.16, 55);
      tone(105, 0.5, 'sawtooth', 0.1, 80);
    },
    /** A distant howl at nightfall: one long note sliding down. */
    howl() {
      tone(620, 1.1, 'sine', 0.1, 380);
      tone(930, 0.9, 'sine', 0.05, 620);
    },
    /** Building: a wooden knock, twice. */
    build() {
      tone(180, 0.1, 'triangle', 0.3, 120);
      setTimeout(() => tone(150, 0.12, 'triangle', 0.3, 100), 110);
    },
    /** Dawn: a small major arpeggio. */
    chime() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.18), i * 110));
    },
    /** Fire crackle: random pops while any campfire burns; call with how close the fire is. */
    crackle(strength) {
      // Never create the context here: crackle runs every step, and the context
      // exists only after a gesture called unlock(). Before that, silence.
      if (muted || !ctx) return;
      const c = ctx;
      if (!crackleGain) {
        crackleGain = c.createGain();
        crackleGain.gain.value = 0.05;
        crackleGain.connect(master);
        crackleTimer = setInterval(() => {
          if (muted || !crackleGain) return;
          if (Math.random() < 0.5) noise(0.05, 0.12 + Math.random() * 0.2, 3000);
        }, 140);
      }
      crackleGain.gain.value = 0.02 + 0.06 * Math.max(0, Math.min(1, strength));
    },
    stopCrackle() {
      if (crackleTimer) clearInterval(crackleTimer);
      crackleTimer = null;
      crackleGain = null;
    },
  };
}
