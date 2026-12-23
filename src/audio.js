// All sound is synthesised: wind, edge hiss, gate clack, landing thump.
export class Audio {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), N = c.sampleRate * 3, b = c.createBuffer(1, N, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; this.buf = b;
    this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0; const lim = c.createDynamicsCompressor(); this.out.connect(lim).connect(c.destination);
    const ch = (type, f, Q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = Math.random(); const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = Q; const g = c.createGain(); g.gain.value = 0; s.connect(F).connect(g).connect(this.out); s.start(); return { F, g }; };
    this.wind = ch('bandpass', 400, .7); this.gust = ch('bandpass', 900, 4); this.carve = ch('bandpass', 3800, .8); this.glide = ch('lowpass', 420, .4);
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .05); }
  update(s, t) {
    if (!this.c) return; const now = this.c.currentTime, v = s.speed / 30, set = (p, x) => p.setTargetAtTime(x, now, .06), g = s.air || s.state === 'ready' ? 0 : 1;
    this.gust.F.Q.value = 4; set(this.wind.g.gain, .02 + .34 * v * v); set(this.wind.F.frequency, 260 + 620 * v); set(this.gust.g.gain, .10 * v * v * (.5 + .5 * Math.sin(t * 1.3))); set(this.gust.F.frequency, 700 + 500 * v + 160 * Math.sin(t * .9));
    set(this.carve.g.gain, g * Math.min(.34, (.04 + Math.abs(s.edge) * .16 + Math.min(1, Math.abs(s.skid) * 1.5 + s.brake) * .30) * Math.min(1, v * 1.4))); set(this.carve.F.frequency, 2300 + 2600 * Math.abs(s.edge)); set(this.glide.g.gain, g * .22 * Math.min(1, v));
  }
  /** The same four voices as water: the curl's roar, its rumble, the hiss of the rail, and the wind that the barrel shuts out. */
  water(s, t) {
    if (!this.c) return; const now = this.c.currentTime, W = s.wave, set = (p, x, k = .08) => p.setTargetAtTime(x, now, k), near = Math.exp(-Math.max(0, s.z - W.zb) / 9) * W.life, tube = s.inTube ? 1 : 0, wet = s.air || s.state === 'ready' ? 0 : 1, under = s.state === 'crash' ? 1 : 0, v = Math.min(1, s.rel / 14);
    set(this.gust.g.gain, (.03 + .07 * W.life + .34 * near * (.6 + .4 * W.hol)) * (1 - .75 * under)); set(this.gust.F.frequency, 620 + 260 * Math.sin(t * .7) * near + 380 * tube); set(this.gust.F.Q, .5 + 2.2 * tube, .2); set(this.glide.g.gain, .05 + .09 * W.life + .50 * near + .35 * under + .15 * tube); set(this.glide.F.frequency, 170 + 150 * near - 80 * under);
    set(this.wind.g.gain, (.03 + .10 * v * v) * (1 - .8 * tube) * (1 - under)); set(this.wind.F.frequency, 340 + 420 * v); set(this.carve.g.gain, wet * (1 - under) * v * (.04 + Math.min(.24, Math.abs(s.lat) * .010) + .12 * s.brake)); set(this.carve.F.frequency, 3000 + 1800 * Math.abs(s.edge));
  }
  hit(f, dur, vol, type = 'bandpass') { if (!this.c) return; const c = this.c, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buf; F.type = type; F.frequency.value = f; F.Q.value = 1.4; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur); s.connect(F).connect(g).connect(this.out); s.start(0, Math.random() * 2, dur); }
  tone(f, dur, vol) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur); o.connect(g).connect(this.out); o.start(); o.stop(c.currentTime + dur); }
}
