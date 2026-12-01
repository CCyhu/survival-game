// Emberwood Survival — synthesized sound. One clear job: WebAudio effects.
// No audio files: every sound is built from oscillators and filtered noise.
// The AudioContext is created only after the first user gesture.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._rainNodes = null;
    this._fireTimer = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this._rainNodes) this._rainNodes.gain.gain.value = this.muted ? 0 : 0.05;
    return this.muted;
  }

  _tone(freq, dur, type = 'sine', vol = 0.15, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise(dur, vol = 0.2, filterFreq = 1200) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(t);
  }

  chop() { this._noise(0.08, 0.25, 900); this._tone(140, 0.07, 'triangle', 0.12, 70); }
  pickup() { this._tone(620, 0.09, 'sine', 0.14, 940); }
  eat() { this._tone(300, 0.12, 'sine', 0.12, 420); this._tone(420, 0.1, 'sine', 0.1, 560); }
  cook() { this._tone(520, 0.15, 'triangle', 0.12, 780); }
  craft() { this._tone(440, 0.1, 'square', 0.08); this._tone(660, 0.12, 'square', 0.08); }
  swing() { this._noise(0.12, 0.12, 2400); }
  parry() { this._tone(980, 0.18, 'triangle', 0.16, 1400); this._tone(1470, 0.12, 'sine', 0.1); }
  hit() { this._noise(0.1, 0.2, 700); }
  hurt() { this._tone(220, 0.25, 'sawtooth', 0.14, 110); }
  howl() { this._tone(520, 0.7, 'sine', 0.07, 780); this._tone(780, 0.5, 'sine', 0.05, 520); }
  dawn() { this._tone(523, 0.3, 'sine', 0.12); this._tone(659, 0.3, 'sine', 0.12); this._tone(784, 0.5, 'sine', 0.12); }
  build() { this._tone(330, 0.1, 'triangle', 0.12); this._tone(495, 0.14, 'triangle', 0.12); }
  roar() { this._tone(110, 0.5, 'sawtooth', 0.18, 70); this._noise(0.4, 0.15, 400); }
  // Looping ambience, driven by update(): rain patter and fire crackle.
  updateAmbience(dt, raining, nearFire) {
    if (!this.ctx || this.muted) return;
    if (raining && !this._rainNodes) {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800;
      const g = this.ctx.createGain();
      g.gain.value = 0.05;
      src.connect(f).connect(g).connect(this.ctx.destination);
      src.start();
      this._rainNodes = { src, gain: g };
    }
    if (!raining && this._rainNodes) {
      this._rainNodes.src.stop();
      this._rainNodes = null;
    }
    if (nearFire) {
      this._fireTimer -= dt;
      if (this._fireTimer <= 0) {
        this._fireTimer = 0.12 + Math.random() * 0.3;
        this._noise(0.05, 0.06, 2600);
      }
    }
  }
}
