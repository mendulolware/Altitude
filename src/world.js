// The mountain as pure functions: mesh, physics, props and camera all read the same height().
export const FINISH = 2600, START = 0;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) & 65535) / 65535; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Longitudinal profile: integrate the grade once, then interpolate with a continuous slope.
const Z0 = -400, ZN = 4400, grade = new Float64Array(ZN + 1), drop = new Float64Array(ZN + 1);
for (let i = 0; i <= ZN; i++) {
  const z = i + Z0;
  let g = .355 + .10 * Math.sin(z / 190 + .4) + .055 * Math.sin(z / 83 + 2);
  g *= .35 + .65 * sstep(-10, 70, z);
  g = g * (1 - sstep(FINISH - 30, FINISH + 110, z)) + .62 * sstep(FINISH + 330, FINISH + 520, z);
  grade[i] = g; drop[i] = i ? drop[i - 1] + (grade[i - 1] + g) / 2 : 0;
}
const D0 = drop[-Z0];
export function base(z) { const q = clamp(z - Z0, 0, ZN - 1.001), i = q | 0, f = q - i; return D0 - drop[i] - grade[i] * f - (grade[i + 1] - grade[i]) * f * f / 2; }
export const gradeAt = z => grade[clamp(Math.round(z - Z0), 0, ZN)];
export const centre = z => (60 * Math.sin(z / 260) + 22 * (Math.sin(z / 118 + 1.3) - Math.sin(1.3))) * sstep(20, 260, z) * (1 - .8 * sstep(FINISH - 200, FINISH + 60, z));
export const halfWidth = z => 18 + 4 * Math.sin(z / 140) + 12 * sstep(FINISH - 120, FINISH, z);

export const kickers = [[505, -5], [905, 6], [1330, 0], [1745, -6], [2140, 5], [700, -11, 1], [1120, 11, 1], [1540, 11, 1], [1960, -11, 1]].map(([z, o, big]) => ({ z, x: centre(z) + o, h: big ? 3.1 : 2.2, len: big ? 20 : 16, w: 4.2 })).sort((a, b) => a.z - b.z);   // the big ones sit beside the racing line
export function height(x, z) {
  const c = centre(z), w = halfWidth(z), d = x - c, a = Math.abs(d), e = Math.max(0, a - w);
  let y = base(z), off = sstep(0, 16, e);
  y += .55 * noise(x / 34, z / 34) + .10 * noise(x / 11, z / 11);
  if (e > 0) {
    y += off * (3.4 * noise(x / 46 + 9, z / 46) + 1.3 * noise(x / 17, z / 17 + 5) + .35 * noise(x / 6, z / 6));
    y += .55 * Math.exp(-((e - 2.2) ** 2) / 2.4);                       // groomer berm
    y += e * (.05 + .17 * Math.sin(z / 420 + (d > 0 ? .6 : 3.4))) * off;
    if (a > 300) y -= (a - 300) ** 2 * .0042;                          // the ridge falls away to the valley
  }
  for (const k of kickers) {
    const t = z - k.z; if (t < -k.len || t > 4) continue;
    const s = 1 - sstep(k.w * .75, k.w * 1.25, Math.abs(x - k.x)); if (!s) continue;
    y += s * k.h * (t < 0 ? ((t + k.len) / k.len) ** 1.8 : 1 - sstep(0, 4, t));
  }
  return y;
}
export function normal(x, z, o = [0, 1, 0], h = .6) {
  const a = (height(x - h, z) - height(x + h, z)) / (2 * h), b = (height(x, z - h) - height(x, z + h)) / (2 * h), l = Math.hypot(a, 1, b);
  o[0] = a / l; o[1] = 1 / l; o[2] = b / l; return o;
}
export const GATE_HALF = 3.7;
export const gates = []; {
  const r = rng(4); let s = 1;
  for (let z = 115; z < FINISH - 55; z += 60 + r() * 10) { gates.push({ z, x: centre(z) + s * (4.5 + r() * 4.5), red: s > 0 }); s = -s; }
}
export const LIFT_X = 118;
export const trees = [], rocks = []; {
  const r = rng(21);
  for (let i = 0; i < 19000; i++) {
    const z = -190 + r() * (FINISH + 640), q = r() * 2 - 1, d = Math.sign(q) * (Math.abs(q) ** 1.35) * 330, x = centre(z) + d, e = Math.abs(d) - halfWidth(z);
    const f = noise(x / 70 + 3, z / 70) + .5 * noise(x / 24, z / 24 + 7);
    if (e < 4.5 + 3 * r() || Math.abs(x - LIFT_X) < 8 || f < -.28 + .3 * r() || (z > FINISH - 40 && e < 26) || (z < 12 && z > -60 && Math.abs(d) < 40) || Math.hypot(x - centre(FINISH + 75) - 44, z - FINISH - 75) < 24) continue;
    const type = r() < .14 ? 2 : r() < .55 ? 0 : 1; trees.push({ x, z, type, s: (type === 2 ? .6 : .72) + r() * .62, a: r() * 6.283, y: height(x, z) });
  }
  const o = rng(88); for (let i = 0; i < 7000; i++) {   // past the forest proper the trees thin out to a ragged edge instead of stopping in a line
    const z = -190 + o() * (FINISH + 640), sd = o() < .5 ? -1 : 1, a = 318 + o() * 190, x = centre(z) + sd * a, f = noise(x / 70 + 3, z / 70) + .5 * noise(x / 24, z / 24 + 7);
    if (Math.abs(x - LIFT_X) < 8 || f < -.28 + .3 * o() + 1.1 * sstep(330, 500, a + 90 * noise(x / 90, z / 90 + 40))) continue;
    const type = o() < .14 + .3 * sstep(340, 480, a) ? 2 : o() < .55 ? 0 : 1; trees.push({ x, z, type, s: (type === 2 ? .6 : .72) + o() * .55, a: o() * 6.283, y: height(x, z) });
  }
  for (let i = 0; i < 900 && rocks.length < 190; i++) {
    const z = 20 + r() * (FINISH - 80), sd = r() < .5 ? -1 : 1, e = 5 + r() * r() * 90, x = centre(z) + sd * (halfWidth(z) + e); if (Math.abs(x - LIFT_X) < 6) continue;
    rocks.push({ x, z, type: r() * 3 | 0, s: .55 + r() * 1.25, a: r() * 6.283, y: height(x, z) });
  }
}
const cell = 8, solid = new Map(), key = (i, j) => i * 100003 + j;
const RR = [1.2, 1.05, 1.8];
for (const [list, rad, top] of [[trees, t => (t.type === 2 ? .3 : .42) * t.s, t => 5 * t.s], [rocks, t => RR[t.type] * t.s * .85, t => RR[t.type] * t.s * .7]])
  for (const t of list) { const k = key(Math.floor(t.x / cell), Math.floor(t.z / cell)); (solid.get(k) || solid.set(k, []).get(k)).push({ x: t.x, z: t.z, r: rad(t), top: t.y + top(t) }); }
export function hit(x, y, z, pad = .28) {
  const i = Math.floor(x / cell), j = Math.floor(z / cell);
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of solid.get(key(i + a, j + b)) || []) if (y < s.top && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + pad) ** 2) return s;
  return null;
}
