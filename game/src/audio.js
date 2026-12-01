// Procedural WebAudio + ZzFX sound bank & atmospheric day/dusk/night ambient music pads (zero network, zero files).
// Lazy AudioContext creation after first user gesture; DynamicsCompressor master bus; mute toggle (M); never throws.
import { ZZFX, zzfx } from './zzfx.js';

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.muted = false;
    this._rainNodes = null;
    this._padNodes = null;
    this._padPhase = null;
    this._fireTimer = 0;
    this._heartTimer = 0;
  }

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.85;
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14;
        this.comp.ratio.value = 6;
        this.master.connect(this.comp).connect(this.ctx.destination);
        ZZFX.bindContext(this.ctx, this.master);
      }
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch {
      // Audio blocked or unavailable — stay silent with zero console errors.
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
      }
    } catch {}
    return this.muted;
  }

  _canPlay() {
    return Boolean(this.ctx && !this.muted && this.ctx.state !== 'closed');
  }

  _play(...params) {
    if (!this._canPlay()) return;
    zzfx(...params);
  }

  _noise(dur, vol = 0.16, filterFreq = 1200) {
    if (!this._canPlay()) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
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
      src.connect(f).connect(g).connect(this.master);
      src.start(t);
    } catch {}
  }

  // Synthesized ZzFX sound effects for every action in Emberwood Survival.
  chop() { this._play(0.95, 0.08, 170, 0.005, 0.02, 0.09, 1, 1.4, -7, 0, 0, 0, 0, 0.8, 0, 0.1, 0, 0.7, 0.02); }
  mine() { this._play(0.85, 0.1, 680, 0.004, 0.02, 0.14, 3, 1.8, -5, 0, 220, 0.02, 0, 0.4, 0, 0.05, 0, 0.65, 0.03); }
  forage() { this._play(0.6, 0.1, 420, 0.01, 0.02, 0.1, 0, 1, 9, 0, 120, 0.04, 0, 0.3); }
  pickup() { this._play(0.75, 0.04, 580, 0.005, 0.03, 0.11, 0, 1, 8, 0, 240, 0.04, 0, 0, 0, 0, 0, 0.75, 0.02); }
  eat() { this._play(0.7, 0.08, 310, 0.01, 0.04, 0.11, 1, 1.2, 6, 0, 90, 0.05, 0, 0.25); }
  cook() { this._play(0.85, 0.06, 480, 0.01, 0.06, 0.18, 1, 1.1, 4, 0, 200, 0.06, 0, 0.35, 0, 0, 0.05); }
  craft() { this._play(0.9, 0.03, 440, 0.01, 0.05, 0.22, 1, 1.2, 0, 0, 220, 0.06, 0.08, 0, 0, 0, 0.04, 0.8); }
  build() { this._play(0.95, 0.08, 190, 0.005, 0.04, 0.14, 2, 1.4, -6, 0, 120, 0.04, 0, 0.45, 0, 0.08); }
  stoke() { this._play(0.95, 0.07, 260, 0.02, 0.08, 0.24, 4, 1.2, 12, 0, 140, 0.08, 0, 0.7, 0, 0, 0.04); }
  swing() { this._play(0.65, 0.09, 260, 0.005, 0.02, 0.11, 4, 0.8, -14, 0, 0, 0, 0, 0.9); }
  spearThrow() { this._play(0.8, 0.06, 520, 0.004, 0.03, 0.16, 4, 1.0, -18, 0, 0, 0, 0, 0.65); }
  hit() { this._play(1.0, 0.08, 150, 0.005, 0.02, 0.13, 3, 1.6, -9, 0, 0, 0, 0, 0.75, 0, 0.12); }
  parry() {
    this._play(1.05, 0.03, 980, 0.004, 0.06, 0.28, 1, 1.4, 4, 0, 490, 0.04, 0, 0.12, 0, 0, 0.07, 0.85, 0.04);
  }
  hurt() { this._play(1.0, 0.06, 185, 0.006, 0.06, 0.24, 2, 1.5, -8, 0, -60, 0.08, 0, 0.35, 0, 0.15); }
  howl() { this._play(0.55, 0.05, 480, 0.12, 0.22, 0.42, 0, 1.1, 3.5, -0.35, 0, 0, 0, 0.05, 4, 0, 0.06, 0.75); }
  roar() { this._play(0.95, 0.06, 98, 0.04, 0.2, 0.44, 2, 1.7, -2.5, 0, 0, 0, 0, 0.65, 9, 0.2, 0.04, 0.8); }
  thunder() { this._play(0.9, 0.08, 62, 0.05, 0.25, 0.68, 4, 1.6, -1.2, 0, 0, 0, 0, 1.0, 3, 0.15, 0.12, 0.75); }
  dawn() { this._play(0.85, 0.02, 523, 0.02, 0.1, 0.42, 0, 1, 0, 0, 136, 0.11, 0.11, 0, 0, 0, 0.08, 0.8); }
  goal() { this._play(0.9, 0.02, 587, 0.01, 0.07, 0.32, 1, 1, 0, 0, 196, 0.08, 0.08, 0, 0, 0, 0.06, 0.85); }
  gameOver() { this._play(0.85, 0.02, 294, 0.03, 0.16, 0.55, 1, 1.1, -3, 0, -74, 0.16, 0, 0.05, 0, 0, 0.08, 0.75); }
  uiClick() { this._play(0.45, 0.04, 660, 0.004, 0.01, 0.05, 0, 1, 4); }
  heartbeat() { this._play(0.65, 0.03, 68, 0.01, 0.03, 0.14, 0, 1.2, -3, 0, 0, 0, 0, 0.05); }

  _ensureAmbientPad() {
    if (this._padNodes || !this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 540;
      const padGain = this.ctx.createGain();
      padGain.gain.value = 0.024;

      // Gentle slow LFO breathing on pad filter for organic forest wind-pad feel
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain).connect(filter.frequency);
      lfo.start(t);

      const freqs = [146.83, 220.0, 293.66]; // warm D-major/minor adaptable triad
      const oscs = freqs.map((f, idx) => {
        const o = this.ctx.createOscillator();
        o.type = idx === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.connect(filter);
        o.start(t);
        return o;
      });
      filter.connect(padGain).connect(this.master);
      this._padNodes = { oscs, filter, padGain, lfo };
    } catch {}
  }

  updateAmbience(dt, raining, nearFire, phase = 'day', lowHp = false) {
    if (!this._canPlay()) return;
    try {
      // 1. Subtle ambient music pad crossfading Day (warm major) ↔ Dusk (suspended) ↔ Night (cool minor)
      this._ensureAmbientPad();
      if (this._padNodes && this._padPhase !== phase) {
        this._padPhase = phase;
        const t = this.ctx.currentTime;
        const chords = {
          day: [146.83, 220.0, 369.99],   // D3 - A3 - F#4 (warm autumn major)
          dusk: [146.83, 220.0, 329.63],  // D3 - A3 - E4 (amber sus2)
          night: [110.0, 174.61, 261.63], // A2 - F3 - C4 (brooding twilight minor)
        };
        const target = chords[phase] || chords.day;
        this._padNodes.oscs.forEach((o, i) => o.frequency.setTargetAtTime(target[i], t, 1.4));
        this._padNodes.padGain.gain.setTargetAtTime(phase === 'night' ? 0.028 : 0.021, t, 1.2);
      }

      // 2. Continuous filtered rain loop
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
        f.frequency.value = 1750;
        const g = this.ctx.createGain();
        g.gain.value = 0.055;
        src.connect(f).connect(g).connect(this.master);
        src.start();
        this._rainNodes = { src, gain: g };
      }
      if (!raining && this._rainNodes) {
        this._rainNodes.src.stop();
        this._rainNodes = null;
      }

      // 3. Campfire crackle pops when standing near a lit fire
      if (nearFire) {
        this._fireTimer -= dt;
        if (this._fireTimer <= 0) {
          this._fireTimer = 0.11 + Math.random() * 0.28;
          this._noise(0.045, 0.06, 2800);
        }
      }

      // 4. Low-HP heartbeat thump
      if (lowHp) {
        this._heartTimer -= dt;
        if (this._heartTimer <= 0) {
          this._heartTimer = 0.78;
          this.heartbeat();
        }
      }
    } catch {}
  }
}
