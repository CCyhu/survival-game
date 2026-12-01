// Synthesized WebAudio sound bank: every sound is built from oscillators and
// filtered noise, so the game loads zero audio files. The AudioContext is
// only created after the first user gesture (web-gamedev autoplay rule).
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crackleNodes = null;
    this.windNodes = null;
    this.rainNodes = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  _noise(dur, vol, filterFreq, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt).connect(g).connect(this.master);
    src.start(t0);
  }

  chop() { this._noise(0.08, 0.35, 900, 'lowpass'); this._tone(140, 0.07, 'triangle', 0.25, 70); }
  pickup() { this._tone(660, 0.09, 'sine', 0.2, 990); }
  eat() { this._tone(320, 0.12, 'sine', 0.22, 240); this._tone(520, 0.1, 'sine', 0.14, 700); }
  cook() { this._noise(0.25, 0.2, 1400, 'bandpass'); this._tone(440, 0.15, 'sine', 0.15, 660); }
  craft() { this._tone(523, 0.12, 'triangle', 0.22); this._tone(784, 0.18, 'triangle', 0.2); }
  hurt() { this._tone(220, 0.18, 'sawtooth', 0.25, 90); this._noise(0.12, 0.2, 500, 'lowpass'); }
  swing() { this._noise(0.12, 0.18, 2400, 'bandpass'); }
  parry() { this._tone(880, 0.1, 'square', 0.16, 1320); this._tone(1320, 0.14, 'sine', 0.18); }
  howl() { this._tone(420, 0.9, 'sine', 0.12, 640); this._tone(640, 0.7, 'sine', 0.08, 380); }
  dawnBell() { this._tone(880, 0.5, 'sine', 0.2); this._tone(1318, 0.7, 'sine', 0.14); }
  thunder() { this._noise(1.4, 0.4, 120, 'lowpass'); this._tone(55, 1.2, 'sine', 0.3, 38); }
  bearRoar() { this._tone(140, 0.5, 'sawtooth', 0.25, 70); this._noise(0.4, 0.25, 300, 'lowpass'); }

  // Looping ambience: fire crackle, wind, rain. One shared noise source each.
  _startLoop(kind, filterFreq, vol, type = 'lowpass') {
    if (!this.ctx || this.muted) return null;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(flt).connect(g).connect(this.master);
    src.start();
    return { src, gain: g, target: vol };
  }

  setAmbience({ fire, rain, wind }) {
    if (!this.ctx) return;
    if (fire > 0 && !this.crackleNodes) this.crackleNodes = this._startLoop('fire', 900, 0.12, 'bandpass');
    if (rain > 0 && !this.rainNodes) this.rainNodes = this._startLoop('rain', 1800, 0.1, 'highpass');
    if (wind > 0 && !this.windNodes) this.windNodes = this._startLoop('wind', 400, 0.06);
    const set = (nodes, v) => { if (nodes) nodes.gain.gain.linearRampToValueAtTime(this.muted ? 0 : v, this.ctx.currentTime + 0.5); };
    set(this.crackleNodes, fire ? 0.1 : 0);
    set(this.rainNodes, rain ? 0.09 : 0);
    set(this.windNodes, wind ? 0.05 : 0);
  }
}
