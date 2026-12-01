// Emberwood Survival — procedural Web Audio sound bank, zero external audio assets.
// One job: synthesize SFX and ambient beds after the first user gesture, and toggle mute.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crackleTimer = null;
    this.windGain = null;
    this.rainGain = null;
  }

  /** Lazily initialize or resume AudioContext on the player's first gesture. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this._startAmbientBeds();
    this._startCrackle();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, vol, filterFreq, type) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  _createLoopingNoise(filterType, filterFreq, initialGain) {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = initialGain;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    return gain;
  }

  _startAmbientBeds() {
    this.windGain = this._createLoopingNoise('lowpass', 320, 0.02);
    this.rainGain = this._createLoopingNoise('bandpass', 1800, 0.0);
  }

  setWind(level) {
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.01 + level * 0.05, this.ctx.currentTime, 0.5);
    }
  }

  /** Smoothly cross-fade rain audio when rainstorm begins or ends. */
  setRain(active, sheltered) {
    if (!this.rainGain) return;
    const target = active ? (sheltered ? 0.035 : 0.08) : 0.0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  _startCrackle() {
    this.crackleTimer = setInterval(() => {
      if (!this.ctx || this.muted || document.hidden) return;
      if (Math.random() < 0.6) {
        this._noise(0.05, 0.05 + Math.random() * 0.06, 1800 + Math.random() * 1200, 'bandpass');
      }
    }, 140);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'chop':
        this._noise(0.07, 0.25, 900);
        this._tone(140, 0.08, 'triangle', 0.2, 70);
        break;
      case 'pickup':
        this._tone(660, 0.07, 'sine', 0.15);
        setTimeout(() => this._tone(880, 0.09, 'sine', 0.15), 60);
        break;
      case 'eat':
        this._noise(0.09, 0.2, 500);
        break;
      case 'cook':
        this._noise(0.35, 0.14, 3200, 'highpass');
        break;
      case 'heal':
        this._tone(523, 0.14, 'sine', 0.14);
        setTimeout(() => this._tone(659, 0.18, 'sine', 0.12), 70);
        break;
      case 'craft':
        this._tone(220, 0.07, 'square', 0.1, 160);
        setTimeout(() => this._tone(220, 0.07, 'square', 0.1, 160), 110);
        break;
      case 'swing':
        this._noise(0.14, 0.16, 1400, 'bandpass');
        break;
      case 'spear':
        this._noise(0.11, 0.18, 2200, 'bandpass');
        this._tone(280, 0.08, 'triangle', 0.12, 160);
        break;
      case 'parry':
        this._tone(520, 0.16, 'triangle', 0.18, 780);
        this._noise(0.06, 0.15, 2400, 'highpass');
        break;
      case 'repel':
        this._tone(700, 0.22, 'sawtooth', 0.1, 240);
        break;
      case 'snarl':
        this._tone(90, 0.35, 'sawtooth', 0.12, 70);
        break;
      case 'bear':
        this._tone(95, 0.55, 'sawtooth', 0.2, 46);
        this._noise(0.35, 0.22, 360, 'lowpass');
        break;
      case 'howl':
        this._tone(420, 0.9, 'sine', 0.12, 720);
        setTimeout(() => this._tone(660, 0.7, 'sine', 0.08, 380), 500);
        break;
      case 'hurt':
        this._tone(110, 0.25, 'sawtooth', 0.22, 55);
        this._noise(0.12, 0.18, 600);
        break;
      case 'wallBreak':
        this._noise(0.22, 0.26, 650);
        this._tone(130, 0.16, 'square', 0.12, 60);
        break;
      case 'bell':
        this._tone(523, 1.4, 'sine', 0.16);
        this._tone(784, 1.1, 'sine', 0.07);
        break;
      case 'deny':
        this._tone(180, 0.16, 'square', 0.08, 150);
        break;
      default:
        break;
    }
  }
}
