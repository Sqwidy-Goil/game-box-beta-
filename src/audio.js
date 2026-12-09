let ctx = null;
let master = null;
let ambGain = null;
let started = false;
let birdTimer = 0;
let music = null;

export const audio = {
  muted: localStorage.getItem('brainrot-muted') === '1',

  init() {
    if (started) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.9;
    master.connect(ctx.destination);
    started = true;
    this.startAmbience();
    this.startMusic();
  },

  startMusic() {
    if (music) return;
    music = new Audio('assets/savana-sprint.m4a');
    music.loop = true;
    music.volume = 0.5;
    music.muted = this.muted;
    music.play().catch(() => {});
  },

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('brainrot-muted', m ? '1' : '0');
    if (master) master.gain.linearRampToValueAtTime(m ? 0 : 0.9, ctx.currentTime + 0.15);
    if (music) music.muted = m;
  },

  startAmbience() {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 420;
    ambGain = ctx.createGain();
    ambGain.gain.value = 0.05;
    src.connect(filt).connect(ambGain).connect(master);
    src.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.02;
    lfo.connect(lfoG).connect(ambGain.gain);
    lfo.start();
  },

  tick(dt) {
    if (!started || this.muted) return;
    birdTimer -= dt;
    if (birdTimer <= 0) {
      birdTimer = 4 + Math.random() * 7;
      this.bird();
    }
  },

  env(g, t0, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
  },

  noise(dur, filterType, f0, f1, peak, t0) {
    if (!started) return;
    t0 = t0 || ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(f0, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    const g = ctx.createGain();
    this.env(g, t0, 0.008, peak, dur);
    src.connect(filt).connect(g).connect(master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  },

  tone(type, f0, f1, dur, peak, t0) {
    if (!started) return;
    t0 = t0 || ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    const g = ctx.createGain();
    this.env(g, t0, 0.01, peak, dur);
    o.connect(g).connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },

  bird() {
    const t = ctx.currentTime;
    const base = 1800 + Math.random() * 1200;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
      this.tone('sine', base, base * 1.4, 0.09, 0.025, t + i * 0.13);
      this.tone('sine', base * 1.2, base * 0.9, 0.07, 0.018, t + i * 0.13 + 0.05);
    }
  },

  hoof(intensity = 1) {
    this.noise(0.07, 'lowpass', 300, 120, 0.16 * intensity);
    this.noise(0.05, 'lowpass', 220, 90, 0.1 * intensity, ctx ? ctx.currentTime + 0.09 : 0);
  },

  jump() { this.noise(0.3, 'bandpass', 400, 2200, 0.22); this.tone('sine', 260, 520, 0.22, 0.1); },
  lasso() { this.tone('sawtooth', 320, 980, 0.16, 0.07); this.noise(0.14, 'highpass', 1200, 3000, 0.08); },
  mount(pitch = 1) {
    this.noise(0.12, 'lowpass', 500, 150, 0.3);
    const t = ctx.currentTime;
    this.tone('triangle', 392 * pitch, 392 * pitch, 0.12, 0.14, t + 0.03);
    this.tone('triangle', 523 * pitch, 523 * pitch, 0.16, 0.14, t + 0.12);
  },
  coin() {
    const t = ctx.currentTime;
    this.tone('square', 1318, 1318, 0.07, 0.06, t);
    this.tone('square', 1760, 1760, 0.16, 0.06, t + 0.07);
  },
  rage() { this.tone('square', 220, 220, 0.12, 0.09); this.tone('square', 185, 185, 0.14, 0.09, ctx.currentTime + 0.15); },
  buck() { this.tone('sine', 150, 600, 0.3, 0.22); this.noise(0.2, 'lowpass', 800, 200, 0.2); },
  crash() {
    this.noise(0.45, 'lowpass', 1600, 100, 0.5);
    this.tone('sawtooth', 200, 45, 0.5, 0.22);
    this.tone('square', 110, 40, 0.4, 0.12, ctx.currentTime + 0.08);
  },
  click() { this.tone('triangle', 660, 880, 0.07, 0.1); },
  record() {
    const t = ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.12, t + i * 0.11));
  },
};

document.addEventListener('visibilitychange', () => {
  if (!music) return;
  if (document.hidden) music.pause();
  else if (!audio.muted) music.play().catch(() => {});
});