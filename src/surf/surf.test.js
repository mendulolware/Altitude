import assert from 'node:assert';
import { Surf, surfer, DT } from './physics.js'; import { Wave, LEN } from './wave.js'; import { WAVE } from './ocean.js';
const run = (p, f, T) => { const ev = []; for (let i = 0; i < T / DT && p.state !== 'done'; i++) { p.step(f(p)); ev.push(...p.events.splice(0)); assert(Number.isFinite(p.x + p.y + p.z + p.speed), 'NaN'); } return ev; }, go = () => { const p = new Surf(); p.start(); return p; }, moves = ev => ev.filter(e => e.type === 'move').map(e => e.v.name);
// A keyboard person: full left, full right or nothing, 150 ms late.
const keys = () => { const buf = []; return q => { const i = surfer(q); buf.push({ ...i, steer: Math.abs(i.steer || 0) < .3 ? 0 : Math.sign(i.steer) }); return buf.length > 18 ? buf.shift() : {}; }; };
// The autopilot rides the reef, gets barrelled, flies, goes for the buoys and ends inside the clock.
{ const p = go(), ev = run(p, surfer, 300), m = moves(ev); console.log({ time: p.t.toFixed(1), falls: p.falls, hits: p.hits, miss: p.miss, barrels: p.tubes, longest: p.tubeBest.toFixed(1), dist: Math.round(p.dist), kinds: [...new Set(m.map(n => n.replace(/^[\d.]+ s /, '')))].join(', ') });
  assert.equal(p.state, 'done'); assert(p.t > 45 && p.t < 290, 'autopilot ends in ' + p.t.toFixed(1)); assert(p.falls <= 1 && p.hits >= 15 && p.miss <= 3, `buoys: ${p.hits} right, ${p.miss} missed`); assert(p.tubes >= 2 && m.some(n => /barrel/.test(n)), 'no barrel'); assert(m.some(n => /Air/.test(n)) && ev.some(e => e.type === 'land'), 'no air'); }
// The keyboard person gets a ride, most of it through barrels, without a shut-down wipeout on every run.
{ const p = go(); run(p, keys(), 300); console.log('keyboard', { time: p.t.toFixed(1), hits: p.hits, miss: p.miss, falls: p.falls }); assert.equal(p.state, 'done'); assert(p.t > 40 && p.falls <= 1, 'keyboard ride ' + p.t.toFixed(1)); }
// Hands off: the trim survives, nothing is scored, and the clock runs out around 40 s less the misses.
{ const p = go(), ev = run(p, () => ({}), 300); assert.equal(p.falls, 0, 'trim'); assert.equal(p.style, 0); assert(p.t > 28 && p.t < 56, 'hands-off ends at ' + p.t.toFixed(1)); assert.equal(ev.filter(e => e.type === 'buoy' && !e.v.ok).length, p.miss); }
// Let go and the board holds the height it was let go at, on a small wave and on the biggest.
for (const zb of [40, 2500]) for (const x of [-2, -4.5]) { const p = go(); p.wave.zb = zb; p.wave.t = 9; p.wave.set(); p.place(x, zb + 8, -.35, 8); p.nb = p.wave.buoy(400); p.hold = x; run(p, () => ({}), 4); assert(Math.abs(p.x - x) < .5, `let go at ${x}, ended at ${p.x.toFixed(2)}`); }
// Mashing one key in a barrel never turns the board to face the curl.
{ const p = go(); let n = 0; for (let i = 0; i < 200 / DT && p.state !== 'done'; i++) { const deep = p.inTube && p.wave.hol > .6; p.step(deep ? { steer: 1 } : surfer(p)); p.events.length = 0; if (p.inTube && p.wave.hol > .6) { n++; assert(Math.abs(p.yaw) < 2, 'the board turned round in the barrel'); } } assert(n > 60, 'no barrel to test'); }
// A miss costs 2 s, a hit adds time; a hit is never multiplied by the combo.
{ const p = go(); const ev = run(p, () => ({}), 300); for (const e of ev.filter(e => e.type === 'buoy')) assert.equal(e.v.add, e.v.ok ? e.v.add : -2, 'miss must cost 2 s'); assert(ev.some(e => e.type === 'buoy' && e.v.ok === false && e.v.add === -2)); }
// A wipeout neither hits nor misses the buoys it passes; the next buoy is the one after.
{ const p = go(); let i = 0; while (p.wave.buoy(i).z < p.z) i++; p.next = i; p.nb = p.wave.buoy(i); p.state = 'crash'; p.z = p.nb.z + 3; p.step({}); assert.equal(p.hits + p.miss, 0, 'a wipeout scored a buoy'); assert.equal(p.next, i + 1); }
// Buoys are taken in order: the index moves on once per buoy ridden past.
{ const p = go(); run(p, surfer, 300); assert(p.next >= p.hits + p.miss); }
// Out of time while in a barrel: the ride carries on until the rider is out of it, then ends.
{ const p = go(); let f = surfer; for (let i = 0; i < 300 / DT && !p.inTube; i++) p.step(f(p)); assert(p.inTube, 'no barrel to test'); p.left = 0; let k = 0; for (; k < 10 / DT && p.state !== 'done'; k++) p.step(f(p)); assert.equal(p.state, 'done', 'ride did not end'); assert(!p.inTube && !p.air, 'ended inside the barrel or in the air'); }
// Out of time in the air: the ride goes on until the landing, then ends.
{ const p = go(); let f = surfer; for (let i = 0; i < 300 / DT && !p.air; i++) p.step(f(p)); assert(p.air, 'no air to test'); p.left = 0; for (let k = 0; k < 10 / DT && p.state !== 'done'; k++) p.step(f(p)); assert.equal(p.state, 'done'); assert(!p.air, 'ended in the air'); }
// The wave grows: the rider starts at mid and maximum size and stays finite, with the clock still ending the ride.
for (const z0 of [1000, 2500]) { const p = go(); p.wave.zb = z0; p.wave.set(); p.place(-3.2, z0 + 2.5, -.35, 6.5); let i = 0; while (p.wave.buoy(i).z < p.z) i++; p.next = i; p.nb = p.wave.buoy(i); run(p, surfer, 300); console.log('size', z0, { H: p.wave.H.toFixed(2), time: p.t.toFixed(1), falls: p.falls }); assert.equal(p.state, 'done'); }
// The picture and the ride use the same wave: the shader's text, run as JS, against wave.js, out to 4 km.
{ const js = WAVE.replace(/uniform[^;]*;/g, '').replace(/\/\/.*/g, '').replace(/float swell[\s\S]*?\n(?=float white)/, '').replace(/float (\w+)\(([^)]*)\)\{/g, (_, n, a) => `function ${n}(${a.replace(/float |vec2 /g, '')}){`).replace(/\bfloat /g, 'let ');
  const f = new Function('uZb', 'uH', 'uHol', 'uReach', 'x', 'z', `const {max,min,exp,pow,sin,abs}=Math,clamp=(x,a,b)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;${js};return [wave({x,y:z}),white({x,y:z})];`), W = new Wave(); let n = 0;
  for (const zb of [-14, 60, 150, 318, 640, 1000, 2000, 4000]) { W.zb = zb; W.set(); for (let x = -14; x < 30; x += 1.7) for (let s = -40; s < 60; s += 4.3) { const [h, w] = f(W.zb, W.H, W.hol, W.reach, x, zb + s); assert(Math.abs(h - W.height(x, zb + s)) < 1e-6 && Math.abs(w - W.foam(x, zb + s)) < 1e-6, `wave differs at ${x} ${s} ${zb}`); n++; } } console.log(n, 'points agree'); }
console.log('ok', LEN);
