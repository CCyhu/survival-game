// Emberwood Survival — every sound, synthesized, no audio files.
// One job: the Web Audio graph. The context is created only after the first
// user gesture (browsers block autoplay before one), and M toggles mute.

// A tiny synth voice: an oscillator through a gain envelope, or a burst of
// filtered noise. Nothing here allocates during play except the nodes a
// one-shot needs, which the browser reclaims when they end.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crackleTimer = null;
    this.windGain = null;
  }

  // Call from the first click or keypress. Safe to call twice.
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
    this._startWind();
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

  // Wind: a looped, low-passed noise bed whose gain follows the night.
  _startWind() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.02;
    src.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.master);
    src.start();
  }

  setWind(level) {
    if (this.windGain) this.windGain.gain.setTargetAtTime(0.01 + level * 0.05, this.ctx.currentTime, 0.5);
  }

  // Fire crackle: random soft pops while any campfire burns, via a timer
  // that only runs while the game is playing.
  _startCrackle() {
    this.crackleTimer = setInterval(() => {
      if (!this.ctx || this.muted || document.hidden) return;
      if (Math.random() < 0.6) this._noise(0.05, 0.05 + Math.random() * 0.06, 1800 + Math.random() * 1200, 'bandpass');
    }, 140);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'chop': // axe into wood: a thock of noise plus a low knock
        this._noise(0.07, 0.25, 900);
        this._tone(140, 0.08, 'triangle', 0.2, 70);
        break;
      case 'pickup': // two bright notes, up
        this._tone(660, 0.07, 'sine', 0.16);
        setTimeout(() => this._tone(880, 0.09, 'sine', 0.16), 60);
        break;
      case 'eat': // a soft munch
        this._noise(0.09, 0.2, 500);
        break;
      case 'cook': // sizzle
        this._noise(0.35, 0.14, 3200, 'highpass');
        break;
      case 'craft': // hammer knock, twice
        this._tone(220, 0.07, 'square', 0.1, 160);
        setTimeout(() => this._tone(220, 0.07, 'square', 0.1, 160), 110);
        break;
      case 'swing': // whoosh
        this._noise(0.14, 0.16, 1400, 'bandpass');
        break;
      case 'repel': // a yelp as the wolf flees
        this._tone(700, 0.22, 'sawtooth', 0.1, 240);
        break;
      case 'snarl': // low warning growl
        this._tone(90, 0.35, 'sawtooth', 0.12, 70);
        break;
      case 'howl': // a long sine glide, up and falling away
        this._tone(420, 0.9, 'sine', 0.12, 720);
        setTimeout(() => this._tone(660, 0.7, 'sine', 0.08, 380), 500);
        break;
      case 'hurt': // a hard low hit
        this._tone(110, 0.25, 'sawtooth', 0.22, 55);
        this._noise(0.12, 0.18, 600);
        break;
      case 'bell': // dawn bell: a struck sine with harmonics
        this._tone(523, 1.4, 'sine', 0.16);
        this._tone(784, 1.1, 'sine', 0.07);
        break;
      case 'deny': // a dull flat note for "not enough"
        this._tone(180, 0.16, 'square', 0.08, 150);
        break;
      default:
        break;
    }
  }
}
