// One breaking wave as a height function, seen from a frame that travels to shore with it: +x is out to sea, the crest stays near x = 0,
// and the wave peels along +z. The water itself flows through the wave towards +x. src/surf/ocean.js draws the same function in GLSL.
export const C = 6.5, LEN = 760, TUBES = [[150, 34], [318, 40], [505, 34], [660, 46]];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** How hollow the reef makes the wave when the curl is at z: 1 throws a tube, 0 crumbles. */
export const hollow = z => { let h = 0; for (const [c, w] of TUBES) h = Math.max(h, sst(w, w * .55, Math.abs(z - c))); return h; };
export class Wave {
  constructor() { this.reset(); }
  reset() { this.zb = -14; this.t = 0; this.life = 1; this.set(); }
  set() { const z = this.zb; this.hol = hollow(z) * this.life; this.hollowing = hollow(z + 1) - this.hol; this.H = 3.1 + .38 * Math.sin(z / 47) + .22 * Math.sin(z / 19 + 1) + .55 * this.hol; this.H *= .22 + .78 * this.life; this.peel = 6.6 + .7 * Math.sin(z / 38 + 2) + 1.1 * this.hol; this.fall = Math.sqrt(2 * this.H / 9.81); this.reach = this.fall * this.peel; }
  step(dt) { this.t += dt; if (this.zb > LEN) this.life = Math.max(0, this.life - dt / 3.5);   // past the reef the water is deep again and the wave lies down
    this.zb += this.peel * dt * sst(0, 1.5, this.t); this.set(); }
  /** 1 where the wave stands up at the curl, easing to 0 on the shoulder. */
  steep(s) { return s < 3 ? 1 : Math.exp(-(((s - 3) / 22) ** 1.5)); }
  size(s) { return this.H * (.24 + .76 * this.steep(s * .72)); }
  height(x, z) {
    const s = z - this.zb, k = this.steep(s), h = this.size(s), w = mix(12.5, mix(5.4, 4.7, this.hol), k), p = mix(1.75, mix(2.35, 3.0, this.hol), k);
    const u = Math.max(0, 1 + x / w), a = h * u ** p, b = h * (1.03 + .018 * Math.sin(z * .83 + 1) + .014 * Math.sin(z * 1.71) + .012 * Math.sin(z * .37 + this.zb * .21)) * Math.exp(-(Math.max(0, x) ** 2) / 128), q = clamp(.5 + .5 * (b - a) / .5, 0, 1); let y = b * (1 - q) + a * q - .5 * q * (1 - q);
    const f = sst(-this.reach * mix(.55, .92, this.hol), -this.reach - 5, s); if (f) y = mix(y, .60 * this.H * sst(-8.6, -5.0, x + .5 * Math.sin(z * .7)) * Math.exp(-Math.max(0, x + 4) / 15) * mix(.45, 1, sst(-90, -14, s)), f); return y;
  }
  normal(x, z, o = []) { const e = .06, a = (this.height(x - e, z) - this.height(x + e, z)) / (2 * e), b = (this.height(x, z - e) - this.height(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b); o[0] = a / l; o[1] = 1 / l; o[2] = b / l; return o; }
  /** Speed of the water towards the crest: it slows as it climbs, which is why the top of a breaking wave can overtake its own base. */
  flow(x, z) { const s = z - this.zb; return C * (1 - .60 * clamp(this.height(x, z) / this.size(s), 0, 1) * this.steep(s)); }
  /** How far the falling lip has got at s metres from the curl: 0 not thrown, 1 at the trough. */
  thrown(s) { return clamp(-s / this.reach, 0, 1.4); }
  /** Where the lip is above x (or null): the sheet left the crest a moment ago and falls freely. */
  lip(x, s) { const a = this.thrown(s) * this.fall; if (!a || this.hol < .3) return null; const v = mix(2, 4.6, this.hol), q = x > -.25 * v ? (.35 - x) / (v + 1.4) : -x / v; if (q < 0 || q > a) return null; return this.height(.35, s + this.zb) - .03 + .5 * q - 4.905 * q * q; }
  /** Covered: the lip hangs over the rider, or its tip is within an arm's length in front. */
  tube(x, y, z) { const s = z - this.zb, l = this.hol > .5 && s < -.6 && s > -this.reach * .95 && x < -.4 ? this.lip(Math.min(-.4, x + 1.1), s) : null; return l !== null && l > y + .55; }
  /** White water, 0 to 1: the collapsed wave behind the curl. */
  foam(x, z) { const s = z - this.zb, a = -this.reach * mix(.30, .88, this.hol); return sst(a, a - 3, s) * sst(-9.5, -7, x) * sst(26, 8, x); }
}
