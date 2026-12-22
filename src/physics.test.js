import assert from 'node:assert';
import { Sim, pilot, DT } from './physics.js';
import { height, centre, trees, rocks, gates, base, FINISH, normal, kickers } from './world.js';
const run = (s, f, T) => { const ev = []; for (let t = 0; t < T; t += DT) { s.step(f(s)); ev.push(...s.events); s.events.length = 0; assert(Number.isFinite(s.x + s.y + s.z + s.speed), 'NaN'); if (s.state === 'done') break; } return ev; };
let s = new Sim(); s.start(); let ev = run(s, q => pilot(q), 300);
const made = s.res.filter(r => r > 0).length; console.log({ time: s.time.toFixed(1), made, of: gates.length, falls: s.falls, top: (s.top * 3.6).toFixed(0), drop: (-base(FINISH)).toFixed(0), trees: trees.length, rocks: rocks.length });
assert.equal(s.state, 'done'); assert(s.t > 75 && s.t < 200); assert(made > gates.length * .85); assert(ev.some(e => e.type === 'takeoff'), 'no jumps');
// A person on a keyboard: full left, full right or nothing, 150 ms late.
{ const q = new Sim(), buf = []; q.start(); run(q, z => { const p = pilot(z, 25); buf.push({ ...p, steer: Math.abs(p.steer) < .3 ? 0 : Math.sign(p.steer) }); return buf.length > 18 ? buf.shift() : {}; }, 300); const m = q.res.filter(r => r > 0).length; console.log('keyboard', { time: q.time.toFixed(1), made: m, falls: q.falls }); assert(q.state === 'done' && m > gates.length * .8 && q.falls < 3); }
const free = t => { const q = new Sim(); q.start(); run(q, () => ({ tuck: t }), 7); return q.speed; }; assert(free(true) > free(false), 'tuck must be faster');
s = new Sim(); s.start(); const y0 = s.yaw; run(s, () => ({ steer: 1 }), 1); assert(s.yaw < y0 && s.x < 0, 'steer right goes to -x');
s = new Sim(); s.start(); run(s, () => ({}), 6); const v = s.speed; run(s, () => ({ brake: true }), 1.5); assert(s.speed < v - 3, 'brake');
s = new Sim(); s.start(); const tr = trees.find(t => t.z > 200 && t.z < 2000 && t.type === 0); s.place(tr.x, tr.z - 8, 0, 15); run(s, () => ({}), 1); assert.equal(s.falls, 1, 'tree crash'); run(s, () => ({}), 2.5); assert.equal(s.state, 'run', 'gets up');
s = new Sim(); s.start(); const k = kickers[2]; s.place(k.x, k.z - 30, 0, 24); ev = run(s, () => ({}), 4); const l = ev.find(e => e.type === 'land' && e.v.t > .5); assert(l, 'kicker gives air'); console.log('kicker air', l.v.t.toFixed(2), 's, impact', l.v.vn.toFixed(1));
{ const q = new Sim(); q.start(); const k = kickers.find(k => k.h > 3); q.place(k.x, k.z - 30, 0, 24); const ev = run(q, () => { if (q.air) q.flip = Math.PI; return {}; }, 4); assert(ev.some(e => e.type === 'crash') && q.style === 0, 'landing upside down is a fall and scores nothing'); }
for (const t of trees) assert(normal(t.x, t.z)[1] > .2);
// Weight: standing load is gravity; a held turn presses harder, bends the path and stays a carve; a crest goes light.
{ const q = new Sim(); q.start(); q.place(centre(1200), 1200, 0, 20); let N = 0, c = 0; run(q, () => ({}), .8); for (let i = 0; i < 60; i++) { q.step({}); N += q.N; c++; } assert(Math.abs(N / c - 9.2) < 3, 'rest load'); let L = 0, sk = 0; for (let i = 0; i < 110; i++) { q.step({ steer: 1 }); if (i > 60) { L = Math.max(L, q.load); sk = Math.max(sk, Math.abs(q.skid)); } } console.log('turn', { g: +L.toFixed(2), skid: +sk.toFixed(3), lean: +(Math.atan2(q.lat, q.N) * 57.3).toFixed(0) }); assert(L > 1.5 && L < 4 && sk < .2, 'carve'); }
{ const q = new Sim(); q.start(); q.place(centre(1200), 1200, 1.3, 1); const vz = q.vz; run(q, () => ({}), 2); assert(q.vz > vz, 'slope pulls downhill'); }
console.log('ok');
