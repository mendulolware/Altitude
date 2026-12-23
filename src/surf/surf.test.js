import assert from 'node:assert';
import { Surf, surfer, DT } from './physics.js'; import { Wave, LEN } from './wave.js'; import { WAVE } from './ocean.js';
const run = (p, f, T) => { const ev = []; for (let i = 0; i < T / DT && p.state !== 'done'; i++) { p.step(f(p)); ev.push(...p.events.splice(0)); assert(Number.isFinite(p.x + p.y + p.z + p.speed), 'NaN'); } return ev; }, go = () => { const p = new Surf(); p.start(); return p; }, moves = ev => ev.filter(e => e.type === 'move').map(e => e.v.name);
// The autopilot rides the whole reef, gets barrelled, flies, and varies what it does.
{ const p = go(), ev = run(p, surfer, 150), m = moves(ev); console.log({ time: p.t.toFixed(1), mark: p.mark, falls: p.falls, barrels: p.tubes, longest: p.tubeBest.toFixed(1), kinds: [...new Set(m.map(n => n.replace(/^[\d.]+ s /, '')))].join(', ') });
  assert.equal(p.state, 'done'); assert(p.falls <= 1 && p.mark > 7 && p.mark <= 10); assert(p.tubes >= 2 && m.some(n => /barrel/.test(n)), 'no barrel'); assert(m.some(n => /Air/.test(n)) && ev.some(e => e.type === 'land'), 'no air'); }
// Left alone, the board trims and survives, and scores nothing for it.
{ const p = go(); run(p, () => ({}), 30); assert.equal(p.falls, 0, 'trim'); assert.equal(p.style, 0); }
{ const v = t => { const p = go(); run(p, () => ({}), 3); p.place(-3, p.wave.zb + 5, -.35, 6.5); const z = p.z; run(p, () => ({ tuck: t }), 4); return p.z - z; }; const a = v(0), b = v(1); assert(b > a + 2, `pumping on the face must be faster: ${a.toFixed(1)} against ${b.toFixed(1)} m`); }
{ const p = go(); let top = 0; run(p, () => { top = Math.max(top, p.high); return { steer: p.t < 1.2 ? 1 : -1 }; }, 5); assert(top > .7, 'a bottom turn climbs to the lip: ' + top.toFixed(2)); }
// Full lock held forever ends badly but never sticks.
{ const p = go(); run(p, () => ({ steer: 1 }), 40); assert(p.t > 5); }
// A person on a keyboard: full left, full right or nothing, 150 ms late.
{ const p = go(), buf = []; run(p, q => { const i = surfer(q); buf.push({ ...i, steer: Math.abs(i.steer || 0) < .3 ? 0 : Math.sign(i.steer) }); return buf.length > 18 ? buf.shift() : {}; }, 170); console.log('keyboard', { mark: p.mark, falls: p.falls }); assert.equal(p.state, 'done'); assert(p.falls < 6); }
// The picture and the ride use the same wave: the shader's text, run as JS, against wave.js.
{ const js = WAVE.replace(/uniform[^;]*;/g, '').replace(/\/\/.*/g, '').replace(/float swell[\s\S]*?\n(?=float white)/, '').replace(/float (\w+)\(([^)]*)\)\{/g, (_, n, a) => `function ${n}(${a.replace(/float |vec2 /g, '')}){`).replace(/\bfloat /g, 'let ');
  const f = new Function('uZb', 'uH', 'uHol', 'uReach', 'x', 'z', `const {max,min,exp,pow,sin,abs}=Math,clamp=(x,a,b)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;${js};return [wave({x,y:z}),white({x,y:z})];`), W = new Wave(); let n = 0;
  for (const zb of [-14, 60, 150, 318, 640]) { W.zb = zb; W.set(); for (let x = -14; x < 30; x += 1.7) for (let s = -40; s < 60; s += 4.3) { const [h, w] = f(W.zb, W.H, W.hol, W.reach, x, zb + s); assert(Math.abs(h - W.height(x, zb + s)) < 1e-6 && Math.abs(w - W.foam(x, zb + s)) < 1e-6, `wave differs at ${x} ${s}`); n++; } } console.log(n, 'points agree'); }
console.log('ok', LEN);
