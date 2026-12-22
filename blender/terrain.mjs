// The mountain range as a landscape that eroded: uplift, rivers cutting down (stream power, solved implicitly), cliffs failing to a stable slope.
// node blender/terrain.mjs <outdir> [size] -> height.f32, light.u8 (sun, sky, snow, 255). Rows run along Blender +y; run before mountains.py.
import { writeFileSync, mkdirSync } from 'node:fs';
const AZ = 1.22, EL = .34, SUN = { x: Math.sin(AZ) * Math.cos(EL), y: Math.sin(EL), z: Math.cos(AZ) * Math.cos(EL) };   // as in src/scene.js
const out = process.argv[2] || 'shots/terrain', TOP = +(process.argv[3] || 2048), S = 28000, BASE = -330; mkdirSync(out, { recursive: true });
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10), g = (I, J, X, Y) => { const t = hash(I, J, s) * 6.2831853; return Math.cos(t) * X + Math.sin(t) * Y; }; return 1.5 * ((g(i, j, u, v) * (1 - a) + g(i + 1, j, u - 1, v) * a) * (1 - b) + (g(i, j + 1, u, v - 1) * (1 - a) + g(i + 1, j + 1, u - 1, v - 1) * a) * b); };
const fbm = (x, y, s, o) => { let r = 0, a = .55; for (let i = 0; i < o; i++) { r += a * noise(x, y, s + i); [x, y] = [1.62 * x - 1.21 * y + 5.2, 1.21 * x + 1.62 * y + 1.7]; a *= .5; } return r; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// named summits (metres, Blender axes: the run looks along -y), each lifting the ground around it
const PEAKS = [[900, -8200, 2500, 1250], [2300, -9000, 1500, 1000], [-2500, -9300, 1750, 1100], [-3500, -8800, 1650, 800], [5000, -8600, 1450, 1300], [-6900, -7000, 1650, 1600], [8300, -5300, 1700, 1700], [-8800, -2400, 1500, 1700], [9300, 700, 1400, 1800], [-8400, 3500, 1500, 1900], [6500, 6800, 1500, 1900], [-2500, 9200, 1600, 1900], [300, -11500, 1900, 1800], [-5600, -11300, 1700, 1700], [7600, -10800, 1700, 1800]];
const uplift = (x, y) => { const X = x + 700 * noise(x / 2600, y / 2600, 1), Y = y + 700 * noise(x / 2600, y / 2600, 2), R = Math.hypot(X, Y); let u = .13 + .30 * fbm(X / 3800, Y / 3800, 5, 3); for (const [a, b, h, r] of PEAKS) { const d = Math.hypot(X - a, Y - b) / r; u += h / 2050 * .95 * Math.exp(-d * d * 1.1); } return Math.max(.05, u) * ss(5000, 6900, R) * (1 - .55 * ss(12200, 14000, R)); };
const shore = (x, y) => Math.hypot(x, y) < 5000 + 520 * noise(x / 1500, y / 1500, 8) + 200 * noise(x / 500, y / 500, 9);

const K = +(process.env.K || .125);
function erode(h, n, steps, dt) {
  const dx = S / (n - 1), N = n * n, fix = new Uint8Array(N), U = new Float32Array(N), T = new Float32Array(N), f = new Float32Array(N), A = new Float32Array(N), rc = new Int32Array(N), ord = new Int32Array(N), hp = new Int32Array(N + 1), seen = new Uint8Array(N);
  const D = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], W = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = i * dx - S / 2, y = j * dx - S / 2; fix[k] = i < 1 || j < 1 || i > n - 2 || j > n - 2 || shore(x, y) ? 1 : 0; U[k] = 34 * uplift(x, y); T[k] = 1.28 + .85 * ss(-.15, .45, fbm(x / 1700, y / 1700, 30, 3)) + .30 * noise(x / 260, y / 260, 34); if (fix[k]) h[k] = BASE; }
  for (let s = 0; s < steps; s++) {
    // flood from the fixed base outwards: gives every cell a way down and an order to solve in
    let m = 0, c = 0; seen.fill(0); const push = k => { let i = ++m; const v = f[k]; while (i > 1 && f[hp[i >> 1]] > v) { hp[i] = hp[i >> 1]; i >>= 1; } hp[i] = k; }, pop = () => { const r = hp[1], k = hp[m--], v = f[k]; let i = 1; for (;;) { let j = i * 2; if (j > m) break; if (j < m && f[hp[j + 1]] < f[hp[j]]) j++; if (f[hp[j]] >= v) break; hp[i] = hp[j]; i = j; } hp[i] = k; return r; };
    for (let k = 0; k < N; k++) if (fix[k]) { f[k] = h[k]; seen[k] = 1; rc[k] = k; let edge = 0; const i = k % n, j = k / n | 0; if (i < 1 || j < 1 || i > n - 2 || j > n - 2) edge = 1; else for (const d of D) if (!fix[k + d]) { edge = 1; break; } if (edge) push(k); }
    while (m) { const k = pop(); ord[c++] = k; const i = k % n, j = k / n | 0; if (i < 1 || j < 1 || i > n - 2 || j > n - 2) { for (let q = 0; q < 8; q++) { const e = k + D[q], a = e % n; if (e >= 0 && e < N && Math.abs(a - i) < 2 && !seen[e]) { seen[e] = 1; f[e] = Math.max(h[e], f[k] + 1e-3); push(e); } } continue; } for (let q = 0; q < 8; q++) { const e = k + D[q]; if (!seen[e]) { seen[e] = 1; f[e] = Math.max(h[e], f[k] + 1e-3); push(e); } } }
    for (let o = 0; o < c; o++) { const k = ord[o]; A[k] = dx * dx; if (fix[k]) continue; let b = 0, r = k; for (let q = 0; q < 8; q++) { const g = (f[k] - f[k + D[q]]) / W[q]; if (g > b) { b = g; r = k + D[q]; } } rc[k] = r; }
    for (let o = c - 1; o >= 0; o--) { const k = ord[o]; if (!fix[k]) A[rc[k]] += A[k]; }
    for (let o = 0; o < c; o++) { const k = ord[o]; if (fix[k]) continue; const r = rc[k], L = dx * ((Math.abs(k - r) === 1 || Math.abs(k - r) === n) ? 1 : 1.4142), F = K * dt * A[k] ** .40 / L; h[k] = Math.min((h[k] + U[k] * dt + F * h[r]) / (1 + F), h[r] + T[k] * L); }
  }
  return A;
}
const up = (h, n) => { const m = n * 2, o = new Float32Array(m * m), r = (n - 1) / (m - 1), dx = S / (m - 1); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * r, y = j * r, a = Math.min(n - 2, x | 0), b = Math.min(n - 2, y | 0), u = x - a, v = y - b, k = b * n + a; o[j * m + i] = (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v + dx * .55 * noise(i * .37 + 3, j * .37, 60 + n); } return o; };
let n = 256, h = new Float32Array(n * n), A; for (let k = 0; k < n * n; k++) h[k] = BASE + 60 + 60 * hash(k, 1, 3);
for (const [steps, dt] of [[260, 1], [70, 1], [24, .8], [9, .6]]) { const t = Date.now(); A = erode(h, n, steps, dt); let hi = -1e9; for (const v of h) hi = Math.max(hi, v); console.log(n, 'top', hi | 0, 'm', ((Date.now() - t) / 1000).toFixed(1) + 's'); if (n >= TOP) break; h = up(h, n); n *= 2; }
const dx = S / (n - 1), N = n * n;
// tilted beds of harder and softer rock break the steep faces into ledges; screes and valley floors fill with snow
const at = (x, y) => { const i = Math.min(n - 2, Math.max(0, x | 0)), j = Math.min(n - 2, Math.max(0, y | 0)), u = x - i, v = y - j, k = j * n + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v; };
{ const o = h.slice(); for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const k = j * n + i, x = i * dx, y = j * dx, g = Math.hypot(o[k + 1] - o[k - 1], o[k + n] - o[k - n]) / (2 * dx), z = o[k] + .22 * x + .09 * y + 190 * noise(x / 1300, y / 1300, 70) + 40 * noise(x / 210, y / 210, 71), p = 135, q = z / p, w = q - Math.floor(q), e = ss(.15, .85, w) - w; h[k] += ss(.8, 1.35, g) * p * .30 * e * ss(.0, .6, noise(x / 700, y / 700, 75) + .4 * noise(z / 160, x / 2500, 76)) + ss(.7, 1.3, g) * (34 * fbm(x / 170, y / 170, 72, 4)); }
  for (let s = 0; s < 14; s++) { o.set(h); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, a = (o[k - 1] + o[k + 1] + o[k - n] + o[k + n]) / 4, g = Math.hypot(o[k + 1] - o[k - 1], o[k + n] - o[k - n]) / (2 * dx); h[k] = o[k] + (a - o[k]) * (a > o[k] ? .75 * (1 - ss(.55, 1.15, g)) : .22 * (1 - ss(.35, .8, g))); } } }
// light that a heightfield can know about itself: soft sun shadow, open sky, and where snow gathers
const L = new Uint8Array(N * 4), sx = SUN.x, sy = -SUN.z, sh = Math.hypot(sx, sy), sl = SUN.y / sh, ux = sx / sh, uy = sy / sh, dirs = 12;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, z = h[k]; let m = 9, d = 1.5; for (let q = 0; q < 70; q++) { const X = i + ux * d, Y = j + uy * d; if (X < 1 || Y < 1 || X > n - 2 || Y > n - 2) break; m = Math.min(m, (z + 4 + sl * d * dx - at(X, Y)) / (d * dx)); d = d * 1.045 + .6; }
  let sky = 0; for (let a = 0; a < dirs; a++) { const c = Math.cos(a * 6.2832 / dirs), s = Math.sin(a * 6.2832 / dirs); let t = 0; for (let e = 1.5; e < 130; e *= 1.75) { const X = i + c * e, Y = j + s * e; if (X < 1 || Y < 1 || X > n - 2 || Y > n - 2) break; t = Math.max(t, (at(X, Y) - z) / (e * dx)); } sky += 1 - t / Math.sqrt(1 + t * t); }
  let cv = 0; for (const e of [2, 5]) cv += ((at(i - e, j) + at(i + e, j) + at(i, j - e) + at(i, j + e)) / 4 - z) / (e * dx); L[k * 4] = 255 * ss(-.012, .030, m); L[k * 4 + 1] = 255 * Math.min(1, sky / dirs); L[k * 4 + 2] = 255 * Math.min(1, Math.max(0, .5 + cv * 1.1)); L[k * 4 + 3] = 255; }
writeFileSync(out + '/height.f32', Buffer.from(h.buffer)); writeFileSync(out + '/light.u8', L); console.log('wrote', n);
