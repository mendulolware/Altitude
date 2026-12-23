// One breaking wave as a height function, seen from a frame that travels to shore with it: +x is out to sea, the crest stays near x = 0,
// and the wave peels along +z. The water itself flows through the wave towards +x. src/surf/ocean.js draws the same function in GLSL.
export const C = 6.5, LEN = 760, TUBES = [[150, 34], [318, 40], [505, 34], [660, 46]];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, fr = x => x - Math.floor(x);
export const sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// Barrel sections and buoys come from the pacing proposal (shots/pacing.mjs, World 2): a pure function of the index, generated once in order.
const TB = TUBES.slice();
const hsh = (j, a = 0) => fr(Math.sin(j * 91.7 + a * 37.1 + 17.3) * 43758.5453);
/** Barrel section k (0, 1, 2 ... without end): [centre z, half width]. */
export function tubeAt(k) { for (let j = TB.length; j <= k; j++) { const [pc, pw] = TB[j - 1], q = clamp(150 - 60 * Math.min(1, pc / 2500) + 30 * (hsh(j, 1) - .5), 80, 170), nw = (34 + 12 * hsh(j, 2)) * (1 + .12 * Math.min(1, pc / 2000)); TB.push([pc + pw + q + nw, nw]); } return TB[k]; }
/** How hollow the reef makes the wave when the curl is at z: 1 throws a tube, 0 crumbles. */
export const hollow = z => { let h = 0; for (let k = 0; ; k++) { const [c, w] = tubeAt(k); if (c - w > z) break; h = Math.max(h, sst(w, w * .55, Math.abs(z - c))); } return h; };
/** How much bigger the wave stands at the curl z: 1 at the start, 1.05 at 300 m, 1.9 from 2.2 km on. Width grows with it, so the slope stays. */
export const grow = z => 1 + .75 * sst(0, 2400, z);
// Buoys: first at 34 m, then 28 m apart to 130 m (34, 62, 90), then 36 m closing to 18 m; never in a barrel or the 14 m before one; 12 m after one.
const BU = [], BS = { z: null, run: 0, last: null, j: 0 };
const clearOf = z => { for (let k = 0; ; k++) { const [c, w] = tubeAt(k); if (c - w - 14 > z) return z; if (z < c + w) z = c + w + 12; } };
function pushBuoy(z, over) { BU.push({ z, over, x: ((over ? -3 : -4) + hsh(BU.length, 3)) * grow(z) }); }
function stepBuoys() { // one buoy (or a double from 600 m) per call; the side alternates with no repeating pattern
  const { z, run, last, j } = BS; let over = last === null ? true : (j < 4 ? !last : (hsh(j, 4) < .7 ? !last : last)), r = run;
  if (last !== null && over === last && run >= 2) over = !last; r = last !== null && over === last ? run + 1 : 1; pushBuoy(z, over); let n = j + 1, zz = z;
  if (n > 8 && hsh(n, 5) < .12 && z > 600) { const d = clearOf(z + 12); if (d - z < 20) { pushBuoy(d, !over); zz = d; r = 1; n++; over = !over; } }
  BS.z = clearOf(zz + (zz < 130 ? 28 : 36 - 14 * Math.min(1, zz / 2500) - 4 * clamp((zz - 2500) / 1500, 0, 1))); BS.run = r; BS.last = over; BS.j = n; }
/** Buoy i: { i, z, x, over }. over: pass above it, nearer the lip; under: pass below it. Same i, same buoy. */
export function buoyAt(i) { if (BS.z === null) BS.z = clearOf(34); while (BU.length <= i) stepBuoys(); return { i, ...BU[i] }; }
export class Wave {
  constructor() { this.reset(); }
  reset() { this.zb = -14; this.t = 0; this.life = 1; this.ending = false; this.set(); }
  // the base grows, the wobble stays small so the lowest wave past 2 km is still 5.3 m or more
  set() { const z = this.zb; this.hol = hollow(z) * this.life; this.hollowing = hollow(z + 1) - this.hol; this.H = 3.1 * grow(z) + .19 * Math.sin(z / 47) + .11 * Math.sin(z / 19 + 1) + .55 * this.hol * grow(z); this.H *= .22 + .78 * this.life; this.peel = 6.6 + .7 * Math.sin(z / 38 + 2) + 1.1 * this.hol; this.fall = Math.sqrt(2 * this.H / 9.81); this.reach = this.fall * this.peel; }
  /** The buoy i in this wave: y is the face height under it. */
  buoy(i) { const b = buoyAt(i); return { ...b, y: this.height(b.x, b.z) }; }
  step(dt) { this.t += dt; if (this.ending) this.life = Math.max(0, this.life - dt / 3.5);   // the time is up: the wave lies down
    this.zb += this.peel * dt * sst(0, 1.5, this.t); this.set(); }
  /** 1 where the wave stands up at the curl, easing to 0 on the shoulder. */
  steep(s) { return s < 3 ? 1 : Math.exp(-(((s - 3) / 22) ** 1.5)); }
  size(s) { return this.H * (.24 + .76 * this.steep(s * .72)); }
  height(x, z) {
    const s = z - this.zb, g = grow(this.zb), k = this.steep(s), h = this.size(s), w = mix(12.5, mix(5.4, 4.7, this.hol), k) * g, p = mix(1.75, mix(2.35, 3.0, this.hol), k);
    const u = Math.max(0, 1 + x / w), a = h * u ** p, b = h * (1.03 + .018 * Math.sin(z * .83 + 1) + .014 * Math.sin(z * 1.71) + .012 * Math.sin(z * .37 + this.zb * .21)) * Math.exp(-(Math.max(0, x) ** 2) / (128 * g * g)), q = clamp(.5 + .5 * (b - a) / .5, 0, 1); let y = b * (1 - q) + a * q - .5 * q * (1 - q);
    const f = sst(-this.reach * mix(.55, .92, this.hol), -this.reach - 5, s); if (f) y = mix(y, .60 * this.H * sst(-8.6 * g, -5.0 * g, x + .5 * Math.sin(z * .7)) * Math.exp(-Math.max(0, x + 4 * g) / (15 * g)) * mix(.45, 1, sst(-90, -14, s)), f); return y;
  }
  normal(x, z, o = []) { const e = .06, a = (this.height(x - e, z) - this.height(x + e, z)) / (2 * e), b = (this.height(x, z - e) - this.height(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b); o[0] = a / l; o[1] = 1 / l; o[2] = b / l; return o; }
  /** Speed of the water towards the crest: it slows as it climbs, which is why the top of a breaking wave can overtake its own base. */
  flow(x, z) { const s = z - this.zb; return C * (1 - .60 * clamp(this.height(x, z) / this.size(s), 0, 1) * this.steep(s)); }
  /** How far the falling lip has got at s metres from the curl: 0 not thrown, 1 at the trough. */
  thrown(s) { return clamp(-s / this.reach, 0, 1.4); }
  /** Where the lip is above x (or null): the sheet left the crest a moment ago and falls freely. */
  lip(x, s) { const a = this.thrown(s) * this.fall; if (!a || this.hol < .3) return null; const v = mix(2, 4.6, this.hol) * grow(this.zb), q = x > -.25 * v ? (.35 - x) / (v + 1.4) : -x / v; if (q < 0 || q > a) return null; return this.height(.35, s + this.zb) - .03 + .5 * q - 4.905 * q * q; }
  /** Covered: the lip hangs over the rider, or its tip is within an arm's length in front. */
  tube(x, y, z) { const s = z - this.zb, l = this.hol > .5 && s < -.6 && s > -this.reach * .95 && x < -.4 ? this.lip(Math.min(-.4, x + 1.1), s) : null; return l !== null && l > y + .55; }
  /** White water, 0 to 1: the collapsed wave behind the curl. */
  foam(x, z) { const s = z - this.zb, a = -this.reach * mix(.30, .88, this.hol); const g = grow(this.zb); return sst(a, a - 3 * g, s) * sst(-9.5 * g, -7 * g, x) * sst(26 * g, 8 * g, x); }
}
