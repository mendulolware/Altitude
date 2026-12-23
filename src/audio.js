// All sound is synthesised: wind, edge hiss, gate clack, landing thump, and the surf voices.
export class Audio {
  constructor() { this.on = true; this.surfing = false; }
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), N = c.sampleRate * 3, b = c.createBuffer(1, N, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; this.buf = b;
    this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .003; lim.release.value = .15; this.out.connect(lim).connect(c.destination);   // the one limiter, both sports: peaks stay under -3 dBFS
    this.ch = (type, f, Q, dst = this.out) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = Math.random(); const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = Q; const g = c.createGain(); g.gain.value = 0; s.connect(F).connect(g).connect(dst); s.start(); return { F, g }; };
    this.wind = this.ch('bandpass', 400, .7); this.gust = this.ch('bandpass', 900, 4); this.carve = this.ch('bandpass', 3800, .8); this.glide = this.ch('lowpass', 420, .4);
  }
  /** The surf-only graph, built on the first water() call so a skiing session makes exactly the old graph. Surf sound runs through its own bus and limiter. */
  surfUp() {
    if (this.sb) return; const c = this.c, ch = this.ch, sb = this.sb = c.createGain(), tf = this.tf = c.createBiquadFilter(), tg = this.tg = c.createGain(), dk = this.dk = c.createGain();
    sb.gain.value = .5; tf.type = 'lowpass'; tf.frequency.value = 20000;
    sb.connect(tf).connect(this.out); dk.connect(tg).connect(sb);   // clock ducks dk, a barrel drops tg
    this.sv = { wind: ch('bandpass', 400, .7, sb), gust: ch('bandpass', 900, 4, sb), carve: ch('bandpass', 3800, .8, sb), glide: ch('lowpass', 420, .4, sb), sub: ch('lowpass', 60, .6, sb), roar: ch('bandpass', 520, .9, dk), spray: ch('highpass', 5200, .6, sb), grit: ch('bandpass', 1500, 2.5, sb) };
    const V = this.sv; this.lfo = c.createOscillator(); this.lfoD = c.createGain(); this.lfo.connect(this.lfoD).connect(V.grit.g.gain); this.lfo.start();
    // Barrel echo: a short feedback delay the roar bounces through when the rider is inside the tube.
    const dl = c.createDelay(.2), fb = c.createGain(), lp = c.createBiquadFilter(); dl.delayTime.value = .085; fb.gain.value = .42; lp.type = 'lowpass'; lp.frequency.value = 2200;
    this.echo = c.createGain(); this.echo.gain.value = 0; V.roar.g.connect(this.echo); this.echo.connect(dl); dl.connect(lp); lp.connect(fb).connect(dl); lp.connect(sb);
  }
  dest() { return this.surfing && this.sb ? this.sb : this.out; }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .05); }
  update(s, t) {
    if (!this.c) return; this.surfing = false; const now = this.c.currentTime, v = s.speed / 30, set = (p, x) => p.setTargetAtTime(x, now, .06), g = s.air || s.state === 'ready' ? 0 : 1;
    this.gust.F.Q.value = 4; set(this.wind.g.gain, .02 + .34 * v * v); set(this.wind.F.frequency, 260 + 620 * v); set(this.gust.g.gain, .10 * v * v * (.5 + .5 * Math.sin(t * 1.3))); set(this.gust.F.frequency, 700 + 500 * v + 160 * Math.sin(t * .9));
    set(this.carve.g.gain, g * Math.min(.34, (.04 + Math.abs(s.edge) * .16 + Math.min(1, Math.abs(s.skid) * 1.5 + s.brake) * .30) * Math.min(1, v * 1.4))); set(this.carve.F.frequency, 2300 + 2600 * Math.abs(s.edge)); set(this.glide.g.gain, g * .22 * Math.min(1, v));
    if (this.sb) { for (const k in this.sv) set(this.sv[k].g.gain, 0); set(this.echo.gain, 0); set(this.lfoD.gain, 0); }
  }
  /** The same voices as water: the curl's roar, its rumble, the hiss of the rail, and the wind that the barrel shuts out. */
  water(s, t) {
    if (!this.c) return; this.surfUp(); this.surfing = true; const V = this.sv, now = this.c.currentTime, W = s.wave, set = (p, x, k = .08) => p.setTargetAtTime(x, now, k), near = Math.exp(-Math.max(0, s.z - W.zb) / 9) * W.life, tube = s.inTube ? 1 : 0, wet = s.air || s.state === 'ready' ? 0 : 1, under = s.state === 'crash' ? 1 : 0, v = Math.min(1, s.rel / 14);
    for (const k of ['wind', 'gust', 'carve', 'glide']) set(this[k].g.gain, 0, .02);   // skiing's voices fall silent; the surf copies carry the sound
    // big: 0 at the 3.1 m start, 1 at 5 m, up to 1.6 at 6 m; cl: how close the foam is behind the rider.
    const big = Math.min(1.6, Math.max(0, (W.H - 3.1) / 1.9)), cl = Math.exp(-Math.max(0, s.z - W.zb) / 5) * W.life, wasTube = this._tube; this._tube = tube;
    set(V.gust.g.gain, (.03 + .07 * W.life + .34 * near * (.6 + .4 * W.hol)) * (1 - .75 * under) * (1 + 2.2 * big)); set(V.gust.F.frequency, 620 + 260 * Math.sin(t * .7) * near + 380 * tube); set(V.gust.F.Q, .5 + 2.2 * tube, .3); set(V.glide.g.gain, .05 + .09 * W.life + .50 * near * (1 + 2.2 * big) + .35 * under + .15 * tube); set(V.glide.F.frequency, 170 + 150 * near - 80 * under);
    set(V.wind.g.gain, (.03 + .10 * v * v) * (1 - .5 * tube) * (1 - under), .3); set(V.wind.F.frequency, 340 + 420 * v); set(V.carve.g.gain, wet * (1 - under) * v * (.04 + Math.min(.24, Math.abs(s.lat) * .010) + .12 * s.brake)); set(V.carve.F.frequency, 3000 + 1800 * Math.abs(s.edge));
    // Barrel: the roar drops 8 dB and the surf goes low-passed over about 0.3 s; leaving it, a whoosh.
    if (tube !== wasTube) { set(this.tg.gain, tube ? .4 : 1, .1); set(this.tf.frequency, tube ? 900 : 20000, .1); }
    if (wasTube && !tube && !under) this.whoosh();
    // Heavier with size: a sub rumble under the roar; the roar follows size and how close the foam is.
    set(V.sub.g.gain, W.life * (.06 + .36 * big) * (1 - .5 * under) + .36 * big * near); set(V.sub.F.frequency, 50 + 25 * big);
    set(V.roar.g.gain, cl * (.05 + .16 * big) * (1 - .75 * under) + .02 * big * W.life); set(V.roar.F.frequency, 380 + 700 * cl);
    set(this.echo.gain, .06 * big + .35 * tube * (1 - under) + .05 * W.hol, .3);
    // Spray and rail grit: texture that rises with speed and hard carving, without a constant hiss.
    set(V.spray.g.gain, wet * (1 - under) * (.015 + .045 * v * v) * (.4 + .6 * big) * (1 - .5 * tube)); set(V.spray.F.frequency, 5200 + 1600 * near);
    const grit = wet * (1 - under) * v * Math.min(1, .2 + Math.abs(s.edge) * .8 + .5 * s.brake) * .07;
    set(V.grit.g.gain, grit); set(V.grit.F.frequency, 1100 + 900 * Math.abs(s.edge)); set(this.lfoD.gain, grit * .5); set(this.lfo.frequency, 18 + 22 * v);
  }
  /** The rider leaves the barrel: a short air rush whose pitch sweeps up. */
  whoosh() {
    if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; F.type = 'bandpass'; F.Q.value = 1.2; F.frequency.setValueAtTime(400, t); F.frequency.exponentialRampToValueAtTime(2200, t + .6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .05); g.gain.exponentialRampToValueAtTime(.001, t + .8);
    s.connect(F).connect(g).connect(this.dest()); s.onended = () => { s.disconnect(); F.disconnect(); g.disconnect(); }; s.start(t, Math.random() * 2, .9);
  }
  hit(f, dur, vol, type = 'bandpass') { if (!this.c) return; const c = this.c, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buf; F.type = type; F.frequency.value = f; F.Q.value = 1.4; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur); s.connect(F).connect(g).connect(this.dest()); s.onended = () => { s.disconnect(); F.disconnect(); g.disconnect(); }; s.start(c.currentTime, Math.random() * 2, dur); }
  tone(f, dur, vol) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur); o.connect(g).connect(this.dest()); o.onended = () => { o.disconnect(); g.disconnect(); }; o.start(c.currentTime); o.stop(c.currentTime + dur); }
  /** Struck voice: parts are [frequency ratio, level, decay seconds]. Starts `at` seconds from now and frees itself when done. */
  strike(f, parts, vol, at = 0) {
    if (!this.c) return; const c = this.c, t = c.currentTime + at, g = c.createGain(); g.connect(this.dest()); let end = 0;
    for (const [r, a, d] of parts) { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = f * r; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol * a, t + .004); e.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(e).connect(g); o.onended = () => { o.disconnect(); e.disconnect(); }; o.start(t); o.stop(t + d + .01); end = Math.max(end, d); }
    setTimeout(() => g.disconnect(), (at + end + .2) * 1000);
  }
  /** A buoy passed. Right: a warm bell with inharmonic partials. Wrong: a dull hollow thud with a falling pitch. */
  buoy(ok) {
    if (!this.c) return;
    if (ok) { this.strike(740, [[1, 1, .7], [2.02, .45, .45], [2.76, .3, .35], [4.07, .12, .2]], .34); return; }
    const c = this.c, t = c.currentTime, o = c.createOscillator(), e = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + .35); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.5, t + .01); e.gain.exponentialRampToValueAtTime(.001, t + .45); o.connect(e).connect(this.dest()); o.onended = () => { o.disconnect(); e.disconnect(); }; o.start(t); o.stop(t + .46);
    this.hit(200, .2, .25, 'lowpass');
  }
  /** Once a second in the last 10 s (left = seconds left). Higher, shorter and louder as time runs out; in the last 6 s it ducks the roar. */
  clock(left) {
    if (!this.c) return; const u = 1 - Math.min(10, Math.max(0, left)) / 10;
    this.strike(1300 + 500 * u, [[1, 1, .05 - .02 * u], [2.4, .3, .02]], .14 + .14 * u);
    if (left <= 6 && this.dk) { const d = this.dk.gain, t = this.c.currentTime; d.setTargetAtTime(.5, t, .01); d.setTargetAtTime(1, t + .05, .2); }
  }
  /** The ride is over. A falling pair; a brighter rising arpeggio if it is a new best. */
  over(best) {
    if (!this.c) return;
    if (!best) { this.strike(330, [[1, 1, 1.1], [2, .3, .5], [3, .1, .3]], .2); this.strike(262, [[1, 1, 1.2], [2, .3, .5], [3, .1, .3]], .18, .35); return; }
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.strike(f, [[1, 1, 1.2], [2, .5, .6], [3, .3, .4], [4.2, .2, .3]], .18, i * .12));
  }
}
