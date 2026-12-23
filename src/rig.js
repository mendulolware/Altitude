// Poses the Blender skeleton from the simulation's forces: the lean is the balance angle, the legs are its suspension, and the upper body trails on springs.
import * as THREE from 'three';
import { gates, height, normal } from './world.js';
import { Fall } from './fall.js';
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion(), X = v(1), Y = v(0, 1), Z = v(0, 0, 1);
const basis = (d, p) => { const y = d.clone().normalize(), z = p.clone().addScaledVector(y, -p.dot(y)).normalize(); return new THREE.Matrix4().makeBasis(v().crossVectors(y, z), y, z); };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), bell = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
/** A damped spring: snappy but never teleports, and overshoots a little when z < 1. */
class Spring { constructor(x, w, z = 1) { Object.assign(this, { x, w, z, v: 0 }); } to(t, dt, a = 0) { const n = Math.ceil(dt * 90), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((t - this.x) * this.w * this.w - 2 * this.z * this.w * this.v + a) * h; this.x += this.v * h; } return this.x; } }
const POLE = 1.075, TUCK = { hand: [.086, .411, .110], elbow: [.15, -1.046, .70], pit: [.160, .021, .180] };   // the tuck in the chest's frame: wrists under the chin, elbows low, shafts under the chest and out past the thighs
/** Closest points of the pole h + d t (0..L) and the segment a-b: writes them to p and k, returns t. Runs thousands of times a frame, so it allocates nothing. */
export function segs(h, d, L, a, b, p, k) {
  const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, wx = h.x - a.x, wy = h.y - a.y, wz = h.z - a.z, E = ex * ex + ey * ey + ez * ez, f = ex * wx + ey * wy + ez * wz, c = d.x * wx + d.y * wy + d.z * wz, g = d.x * ex + d.y * ey + d.z * ez, D = E - g * g;
  let t = D > 1e-6 ? clamp((g * f - c * E) / D, 0, L) : 0; t = clamp(g * clamp((g * t + f) / E, 0, 1) - c, 0, L); const s = clamp((g * t + f) / E, 0, 1);
  p.set(h.x + d.x * t, h.y + d.y * t, h.z + d.z * t); k.set(a.x + ex * s, a.y + ey * s, a.z + ez * s); return t;
}
const P_ = v(), K_ = v();
// Downhill poles are bent to wrap the hips: how far the shaft bows off its axis, t metres below the fist, and the same curve as four straight pieces for collisions. blender/skier.py models it.
export const sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, bow = t => .13 * sst(.05, .42, t) * (1 - sst(.50, 1.06, t)), NODE = [0, .20, .40, .68, POLE], BIT = NODE.slice(1).map(() => ({ o: v(), d: v(), L: 0 }));
function bend(h, d, o) { for (let i = 0; i < 4; i++) { const a = NODE[i], b = NODE[i + 1], q = BIT[i]; q.o.copy(h).addScaledVector(d, a).addScaledVector(o, bow(a)); q.d.copy(d).multiplyScalar(b - a).addScaledVector(o, bow(b) - bow(a)); q.L = q.d.length(); q.d.divideScalar(q.L); } return BIT; }
const O_ = v(); export const across = (d, out) => O_.copy(out).addScaledVector(d, -out.dot(d)).normalize();
export class Rig {
  constructor(root) {
    this.root = root; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); this.b = {};
root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; } if (o.isBone) { const m = inv.clone().multiply(o.matrixWorld), p = v(), r = q(); m.decompose(p, r, v()); this.b[o.name] = { o, p, r, dp: p.clone(), dq: q() }; } });
    this.first = this.b.pelvis.o.parent; this.base = inv.clone().multiply(this.first.matrixWorld);
    const B = this.b, mid = (a, b, c) => { const d = B[c].p.clone().sub(B[a].p).normalize(), k = B[b].p.clone().sub(B[a].p); return k.addScaledVector(d, -k.dot(d)).normalize(); };   // which way each joint already bends in the bind pose
    this.hint = v(0, .1, 1).normalize(); this.elbow = { L: mid('uparm_L', 'foarm_L', 'hand_L'), R: mid('uparm_R', 'foarm_R', 'hand_R') };
    const S = (x, w, z) => new Spring(x, w, z); this.s = { lean: S(0, 15), ski: S(0, 20), h: S(.8, 26, .85), tuck: S(0, 8), brake: S(0, 8), air: S(0, 8), bend: S(.6, 13, .5), tw: S(0, 9, .75), look: S(0, 7, .9), pitch: S(0, 9, .8), fa: S(0, 9, .6) };
    this.aimed = { L: null, R: null }; this.shift = { L: v(), R: v() }; this.hand = { L: [S(.4, 17, .52), S(.1, 17, .5), S(.45, 17, .52)], R: [S(-.4, 17, .52), S(.1, 17, .5), S(.45, 17, .52)] }; this.t = 0; this.plant = { side: 1, t: 9 }; this.was = 0; this.rise = 9; this.loose = null; this.seen = 'ready';
  }
  /** The bindings let go: each ski flies, bounces and slides on its own. */
  release(sim) { if (!this.b.ski_L) return; this.root.updateMatrixWorld(true); this.loose = {}; for (const [n, sx] of [['L', 1], ['R', -1]]) { const p = v(), r = q(), b = this.b['ski_' + n]; p.copy(b.dp).applyMatrix4(this.root.matrixWorld); r.copy(this.root.quaternion).multiply(b.dq); const R = () => Math.random() - .5; this.loose[n] = { p, r, v: v(sim.vx * (.98 + R() * .12) + sx * 1.3, sim.vy + .8 + Math.random() * 1.4, sim.vz * (.98 + R() * .12)), w: v(R() * 9, sx * 5 + R() * 6, R() * 12) }; } }
  fly(dt) {
    const inv = this.root.matrixWorld.clone(); inv.compose(this.root.position, this.root.quaternion, v(1, 1, 1)).invert(); const iq = this.root.quaternion.clone().invert();
    for (const n in this.loose) { const k = this.loose[n], b = this.b['ski_' + n]; k.v.y -= 9.81 * dt; k.p.addScaledVector(k.v, dt); const a = k.w.length(); if (a > .01) k.r.premultiply(q().setFromAxisAngle(k.w.clone().divideScalar(a), a * dt)); const g = height(k.p.x, k.p.z) + .015;
      if (k.p.y < g) { k.p.y = g; const m = v(...normal(k.p.x, k.p.z)), vn = k.v.dot(m); if (vn < 0) k.v.addScaledVector(m, -vn * (vn < -1.5 ? 1.35 : 1)); const f = Math.exp(-.75 * dt); k.v.multiplyScalar(f); k.w.multiplyScalar(Math.exp(-6 * dt)); const upv = v(0, 1, 0).applyQuaternion(k.r); k.r.premultiply(q().slerp(q().setFromUnitVectors(upv, m), 1 - Math.exp(-7 * dt))); }
      b.dp.copy(k.p).applyMatrix4(inv); b.dq.copy(iq).multiply(k.r); }
  }
  put(n, pos, dq) { const b = this.b[n]; b.dp.copy(pos); b.dq.copy(dq); }
  child(n, parent, dq) { const p = this.b[parent], b = this.b[n]; b.dp.copy(b.p).sub(p.p).applyQuaternion(p.dq).add(p.dp); b.dq.copy(dq || p.dq); }
  aim(n, d0, p0, d1, p1) { this.b[n].dq.setFromRotationMatrix(basis(d1, p1).multiply(basis(d0, p0).transpose())); }
  limb(a, b, end, target, hint, hint0) {
    const A = this.b[a], B = this.b[b], l1 = A.p.distanceTo(B.p), l2 = B.p.distanceTo(end), to = target.clone().sub(A.dp); let L = Math.min(to.length(), (l1 + l2) * .998); to.normalize();
    const ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), h = hint.clone().addScaledVector(to, -hint.dot(to)).normalize(), k = A.dp.clone().addScaledVector(to, l1 * ca).addScaledVector(h, l1 * Math.sqrt(Math.max(0, 1 - ca * ca))), e = A.dp.clone().addScaledVector(to, L);
    this.aim(a, B.p.clone().sub(A.p), hint0, k.clone().sub(A.dp), h); B.dp.copy(k); this.aim(b, end.clone().sub(B.p), hint0, e.clone().sub(k), h); return e;
  }
  /** The body as capsules, so poles and fists can be kept out of it: [a, b, radius]. */
  solids() {
    const at = (n, x, y, z) => { const b = this.b[n]; return v(x, y, z).applyQuaternion(b.dq).add(b.dp); }, S = [], l = n => this.b[n].dp.clone();
    S.push([at('head', 0, .03, .02), at('head', 0, .13, 0), .140]);
    for (const sx of [1, -1]) { const n = sx > 0 ? 'L' : 'R'; S.push([at('chest', sx * .062, -.06, 0), at('chest', sx * .062, .12, .01), .094, false, 2], [at('spine', sx * .045, -.02, 0), at('chest', sx * .055, -.06, 0), .100, false, 2], [at('pelvis', sx * .068, -.07, -.03), at('pelvis', sx * .060, .03, 0), .112, false, 2], [at('thigh_' + n, sx * .01, 0, 0), l('shin_' + n), .100], [at('thigh_' + n, sx * .01, 0, 0), at('thigh_' + n, sx * .01, 0, 0).lerp(l('shin_' + n), .5), .148], [l('shin_' + n), at('foot_' + n, 0, .15, .02), .078], [at('foot_' + n, 0, .15, .02), at('foot_' + n, 0, .05, .10), .062]); }
    return S;
  }
  /** The collarbone follows the arm: up when it is raised, forward when it reaches. */
  shoulder(n, sx, to) {
    const c = this.b.chest, l = to.clone().sub(c.dp).applyQuaternion(c.dq.clone().invert()), s = this.b['uparm_' + n].p.clone().sub(c.p), up = clamp((l.y - s.y + .05) / .50, 0, 1), fw = clamp((l.z - s.z - .10) / .45, 0, 1);
    this.child('clav_' + n, 'chest', c.dq.clone().multiply(q().setFromAxisAngle(Y, -sx * .30 * fw)).multiply(q().setFromAxisAngle(Z, sx * .55 * up))); this.child('uparm_' + n, 'clav_' + n);
  }
  /** Turns the pole d (from fist h) away from every solid it would cut through; returns how far the fist itself still has to move. */
  clear(S, h, d, out, fd, lim) {
    const push = v(), n = v(), p = v(), k = v();
    for (let i = 0; i < 16; i++) {
      push.set(0, 0, 0); let worst = 0; const B = bend(h, d, across(d, out));
      for (const [a, b, r, arm, trunk] of S) {
        const R = r + .022; let dist = 9, e = 0; for (let j = 0; j < 4; j++) { const q = B[j], t = segs(q.o, q.d, q.L, a, b, P_, K_), l = P_.distanceTo(K_); if (l < dist) { dist = l; e = NODE[j] + t; p.copy(P_); k.copy(K_); } } if (dist >= R) continue; n.copy(p).sub(k);
        const o = arm ? 0 : Math.min(0, n.dot(out)); if (!arm) n.addScaledVector(out, .02 + Math.max(0, r - dist) * .5 - 2 * o + (trunk || 0) * dist); n.normalize(); const pen = R - dist - o; worst = Math.max(worst, pen);   // always out on its own side
        if (e > .16) d.addScaledVector(n, pen / e * .9); else push.addScaledVector(n, pen);
      }
      d.normalize(); const c = d.dot(fd); if (c < lim || c > .45) { const q = d.clone().addScaledVector(fd, -c).normalize(), e = clamp(c, lim, .45); d.copy(q).multiplyScalar(Math.sqrt(1 - e * e)).addScaledVector(fd, e); }   // a wrist only bends so far
      if (worst < .002) break; if (i > 5) push.addScaledVector(out, worst * .35);
    }
    return push;
  }
  /** How deep the pole h + d t is in the solids: summed, so one deep cut never hides behind another. */
  depth(S, h, d, out) { let s = 0; const B = bend(h, d, across(d, out)); for (let i = 0; i < S.length; i++) { const q = S[i]; let l = 9; for (let j = 0; j < 4; j++) { segs(B[j].o, B[j].d, B[j].L, q[0], q[1], P_, K_); l = Math.min(l, P_.distanceTo(K_)); } s += Math.max(0, q[2] + .012 - l); } return s; }
  /** When turning step by step gets stuck between two solids, look at the whole cone the wrist can reach. */
  free(S, h, d, out, fd, lim) {
    let best = this.depth(S, h, d, out); if (best < .004) return; const e1 = v().crossVectors(fd, Math.abs(fd.y) < .9 ? Y : X).normalize(), e2 = v().crossVectors(fd, e1), c = v(), d0 = d.clone(); best += .004;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 20; j++) { const e = lerp(lim, .1, i / 4), a = j * Math.PI / 10, m = Math.sqrt(1 - e * e); c.copy(fd).multiplyScalar(e).addScaledVector(e1, m * Math.cos(a)).addScaledVector(e2, m * Math.sin(a)); const s = this.depth(S, h, c, out) + .03 * (1 - c.dot(d0)); if (s < best) { best = s; d.copy(c); } }
  }
  update(dt, sim) {
    const s = this.s; this.t += dt; const T0 = this.t, crash = sim.state === 'crash', c = crash ? Math.min(1, sim.crashT * 4) : 0, done = sim.state === 'done' && sim.speed < 9, idle = sim.state === 'ready', u = sim.speed;
    if (this.seen === 'crash' && !crash) { this.rise = 0; this.loose = null; for (const n of ['L', 'R']) for (const k of this.hand[n]) k.v = 0; } if (crash && this.seen !== 'crash') this.release(sim); this.seen = sim.state;
    if (crash) { (this.fallen ||= new Fall(this, sim)).step(dt, sim); this.fallen.wear(); this.fold = 0; this.aimed.L = this.aimed.R = null; return this.write(dt); } this.fallen = null; this.rise += dt; const up = 1 - clamp(this.rise / 1.1, 0, 1) ** .6;
    const tuck = s.tuck.to(sim.tuck * (sim.air ? .35 : 1), dt), brake = s.brake.to(sim.brake * Math.min(1, u / 5), dt), air = s.air.to(sim.air ? 1 : 0, dt), sb = sim.side * brake, G = 9.81;
    // Lean = where gravity and the turning force balance. A hockey stop leans back against the slide.
    const lean = s.lean.to(clamp(Math.atan2(sim.lat, Math.max(sim.N, 5)), -1.08, 1.08) * (sim.air ? .3 : 1) * (1 - brake) - sb * .50 * Math.min(1, u / 9), dt), al = Math.abs(lean), side = Math.sign(lean) || 1, ski = s.ski.to(sim.air ? lean * .5 : lerp(lean, sim.edge, .4) * (1 - brake) - sb * .62, dt), jolt = clamp(sim.load - 1, -1, 2.5);
    // Pole plant: starts as the edges change, on the inside of the new turn.
    if (!sim.air && !crash && u > 5 && Math.sign(sim.edge) !== this.was && Math.abs(sim.edge) > .10) { if (this.was && sim.tuck < .5) this.plant = { side: sim.edge > 0 ? -1 : 1, t: 0 }; this.was = Math.sign(sim.edge); } this.plant.t += dt; const pt = this.plant.t, reach = bell(pt, .13, .11), sweep = bell(pt, .34, .13);
    const buzz = clamp((u - 5) / 25, 0, 1) * (1 - air) * (1 + sim.off + brake), n1 = (Math.sin(T0 * 43) + Math.sin(T0 * 67 + 2)) * .0035 * buzz, n2 = (Math.sin(T0 * 51 + 1) + Math.sin(T0 * 37)) * .0045 * buzz, breath = Math.sin(T0 * (idle || done ? 2.1 : 3.4)) * (idle || done ? .010 : .005);
    const ball = clamp(Math.abs(sim.flipV) / 6, 0, 1), grab = sim.grab; const h = s.h.to(clamp(sim.leg - .20 * ball - .16 * grab + .085 + .035 * reach + (idle ? .035 : 0) + (done ? .10 : 0) - .14 * tuck - .22 * up - .17 * air * (1 - ball), .48, 1.01), dt) * (1 - c) + .84 * c + n1 * .6;
    const rz = a => q().setFromAxisAngle(Z, a), rx = a => q().setFromAxisAngle(X, a), ry = a => q().setFromAxisAngle(Y, a);
    // --- skis and boots: wider and staggered as the lean grows, tips following the flight path in the air
    const st = lerp(.140 + .085 * Math.sin(al) + .03 * brake, .17, air), split = side * .15 * Math.sin(al) * (1 - brake), pit = s.pitch.to(sim.air ? clamp(-Math.atan2(sim.vy, Math.hypot(sim.vx, sim.vz)) * .55 - .10, -.35, .45) : 0, dt);
    for (const [n, sx] of [['L', 1], ['R', -1]]) {
      const inn = sx * side < 0, a = ski * (inn ? .95 : 1.02), pos = v(sx * st, .036 * Math.abs(Math.sin(a)) - .003 * (1 - air) + air * (.04 + sx * .025) + n1 * sx * .5 + (inn ? .012 * al : 0), sx * split * -1 + air * sx * .05), dq = rz(a).multiply(rx(pit + n2 * .5 + air * sx * .05)).multiply(ry(sx * (-.010 - .035 * air) + side * (inn ? -.035 : 0) * al));
      if (crash) { const f = sim.crashT * 6 + sx * 1.3, k = Math.min(1, sim.tumbleV / 4); pos.add(v(sx * .10 * c, c * (.02 + .20 * k * Math.sin(f)), c * (sx * .16 + .18 * k * Math.cos(f)))); dq.multiply(ry(sx * -.5 * c)).multiply(rx(c * (.35 + .3 * k * Math.sin(f)))); }
      const f = this.b['foot_' + n]; f.dq.copy(dq); f.dp.copy(pos); const b = this.b['ski_' + n]; if (b) { b.dq.copy(dq); b.dp.copy(pos); }
    }
    // --- trunk: hips drop inside, the spine angles back over the outside ski, shoulders stay toward the fall line
    const fold = clamp((.86 - h) / .42, 0, 1), fa = s.fa.to(clamp(sim.fwd * .012, -.12, .05), dt), P = v(0, h, -.085 - .10 * fold - .05 * tuck + fa * .4).applyQuaternion(rz(lean * .94));
    const fall = clamp(wrap(-sim.yaw), -1, 1) * .34 * (1 - brake) * (1 - air) * (idle || done ? 0 : 1), tw = s.tw.to(fall + lean * .20 - sb * .92 + (this.plant.side * -.10 * sweep), dt);
    const pq = rz(lean * .80).multiply(ry(tw * .38)).multiply(rx(.22 + .34 * fold + .10 * tuck + (done ? .04 : 0) + .12 * air)); this.put('pelvis', P, pq);
    const bend = s.bend.to(lerp(.50 + .42 * fold, 1.32, tuck) + .10 * al + .34 * air + .55 * ball + .30 * grab - .10 * brake - fa * .8 - (idle ? .20 : 0) - (done ? .34 : 0) + .35 * up + .05 * reach, dt, jolt * 14) + (crash ? c * (.15 + .3 * Math.sin(sim.crashT * 5)) : 0);
    const cq = rz(lean * .44).multiply(ry(tw)).multiply(rx(bend + n2 + breath)); this.child('spine', 'pelvis', pq.clone().slerp(cq, .5)); this.child('chest', 'spine', cq);
    // Eyes go to the next gate well before the body does, and the head stays nearly level.
    const g = gates[sim.next], gy = g && !idle ? clamp(wrap(Math.atan2(g.x - sim.x, Math.max(6, g.z - sim.z)) - sim.yaw - sb * 1.12), -1, 1) : done ? .55 * Math.sin(T0 * .8) : .25 * Math.sin(T0 * .5), look = s.look.to(gy, dt);
    const hq = rz(lean * .12).multiply(ry(crash ? tw : lerp(tw, look, .85))).multiply(rx(lerp(.10, .02, tuck) + n1 + breath * .5 + (crash ? .3 : 0))); this.child('neck', 'chest', cq.clone().slerp(hq, .5)); this.child('head', 'neck', hq);
    // --- limbs: a hard turn opens the tuck, as it does on a real racer
    this.folded = !this.fp && !crash && this.rise > 1.1 && tuck > (this.folded ? .25 : .40) && al < (this.folded ? .55 : .35); this.fold = clamp((this.fold || 0) + (this.folded ? 1 : crash ? -3 : -1) * dt / .50, 0, 1);   // all in or all out: a half tuck drags the poles across the legs
    const tk = this.fold * this.fold * (3 - 2 * this.fold), mid = rz(lean * .50).multiply(ry(tw * .9));
    for (const [n, sx] of [['L', 1], ['R', -1]]) {
      const an = v(sx * .14, .17, 0), ft = this.b['foot_' + n], inn = sx * side < 0 ? 1 : 0; this.child('thigh_' + n, 'pelvis'); const ankle = an.clone().sub(ft.p).applyQuaternion(ft.dq).add(ft.dp);
      this.limb('thigh_' + n, 'shin_' + n, an, ankle, v(sx * (.10 - .10 * tuck) - lean * .55, .10, 1), this.hint);
    }
    const solids = this.solids(), pad = this.fold * (1 - this.fold) * 4;
    if (pad) for (const q of solids) if (q[4]) q[2] += .05 * pad ** .5;   // folding, the shafts slide along the ribs: keep them off
    const midI = mid.clone().invert();
    for (const [n, sx] of [['L', 1], ['R', -1]]) {
      const ft = this.b['foot_' + n], inn = sx * side < 0 ? 1 : 0, out = v(sx, 0, 0).applyQuaternion(mid);
      const pl = this.plant.side === sx ? 1 : 0, bal = air * (.05 * Math.sin(T0 * 5.3 + sx) + .04 * Math.sin(T0 * 3.1 + sx * 2));
      const T = v(sx * lerp(lerp(.36 + .05 * al, .118, tk), lerp(.52, .43, air), Math.max(air, brake * .8)), lerp(lerp(.16, .225, tk), .16, air) + inn * al * .15 - (1 - inn) * al * .06 + bal, lerp(lerp(.40, .622, tk), .44, air) + (inn ? .06 : -.03) * al);
      T.x -= sx * .05 * pl * reach; T.y += pl * (.10 * bell(pt, .04, .08) - .05 * sweep); T.z += pl * (.17 * reach - .16 * sweep); if (idle) T.set(sx * .30, .05 + breath, .36); if (done) T.set(sx * (.44 + .03 * Math.sin(T0 * 5)), .84 + .07 * Math.sin(T0 * 5.4 + sx), .10);
      if (crash) { const k = .4 + .6 * Math.min(1, sim.tumbleV / 4); T.lerp(v(sx * (.42 + .16 * k * Math.sin(sim.crashT * 9 + sx)), .30 + .32 * k * Math.sin(sim.crashT * 7 + sx * 2), .18 + .28 * k * Math.cos(sim.crashT * 8 + sx)), c); }
      const H = this.hand[n]; T.set(H[0].to(T.x, dt, sim.lat * 1.6 * (sim.air ? 0 : 1)), H[1].to(T.y, dt, -jolt * 20), H[2].to(T.z, dt, -sim.fwd * 1.2)); T.applyQuaternion(mid).add(P); if (sx < 0 && grab > .02) T.lerp(v(-.13, .20, -.10).applyQuaternion(ft.dq).add(ft.dp), grab); if (ball > .02 && !grab) T.lerp(v(sx * .20, .02, .42).applyQuaternion(mid).add(P), ball * .8);
      const b0 = this.b['foarm_' + n], hd = this.b['hand_' + n], fore = hd.p.clone().sub(b0.p), wl = fore.length() - .075, wr = b0.p.clone().addScaledVector(fore, wl / fore.length());
      const hint = v(sx * lerp(.75, .494, tk), lerp(-.62, -.679, tk), lerp(-.42, -1.184, tk)).applyQuaternion(mid);
      const pd = v(sx * .14, -.70, -.70 - .02 * u * (1 - air)).lerp(v(sx * .16, -.16, -1), tk).lerp(v(sx * .45, -.42, -.80), air * .8); if (pl) pd.lerp(v(sx * .10, -.95, .34), Math.min(1, reach * 1.1)).lerp(v(sx * .12, -.80, -.62), sweep * .5);
      pd.add(v(H[0].v * -.05, 0, H[2].v * -.09)); if (idle) pd.set(sx * .10, -.985, -.06); if (done) pd.set(sx * .30, .80, -.5 + .1 * Math.sin(T0 * 5)); if (crash) pd.lerp(v(sx, .4 * Math.sin(sim.crashT * 8), .5 * Math.cos(sim.crashT * 6)), c);
      pd.applyQuaternion(mid).normalize();
      const k = clamp((tk - .3) / .55, 0, 1) ** 2 * (3 - 2 * clamp((tk - .3) / .55, 0, 1)), ch = this.b.chest;   // tucked hands ride on the chest, whatever the hips do
      const wide = 4 * k * (1 - k); if (k) { T.lerp(v(sx * TUCK.hand[0], TUCK.hand[1], TUCK.hand[2]).applyQuaternion(ch.dq).add(ch.dp), k).addScaledVector(out, .20 * wide); hint.lerp(v(sx * TUCK.elbow[0], TUCK.elbow[1], TUCK.elbow[2]).applyQuaternion(ch.dq), k); }
      if (this.fp && !crash && !done) T.set(sx * (.28 - .11 * tuck), -.29 + .06 * tuck, .43).add(this.b.head.dp);   // seen through the goggles, hands are held out where the racer can see them
      // Ease the wrist, then let the solids have the last word; what the wrist cannot give, the arm does.
      const was = this.aimed[n], ease = 1 - Math.exp(-26 * dt), off = this.shift[n].multiplyScalar(Math.exp(-6 * dt)); if (was) pd.lerp(was.clone().applyQuaternion(mid), 1 - ease).normalize(); let w, fd;
      let thread = null; for (let i = 0; i < 7; i++) {
        const to = T.clone().add(off.clone().applyQuaternion(mid)); this.shoulder(n, sx, to);
        w = this.limb('uparm_' + n, 'foarm_' + n, wr, to, hint, this.elbow[n]); fd = w.clone().sub(b0.dp).normalize(); const fist = w.clone().addScaledVector(fd, .075);
        if (k && !i) { const c = ch; thread = v(sx * (TUCK.pit[0] + .20 * wide), TUCK.pit[1], TUCK.pit[2]).applyQuaternion(c.dq).add(c.dp).sub(fist).normalize(); pd.lerp(thread, k).normalize(); }
        const own = [this.b['uparm_' + n].dp.clone().lerp(b0.dp, .20 * (1 - pad)), b0.dp.clone(), .050 + .005 * pad, true], all = [...solids, own], lim = lerp(-.80, -.94, Math.min(1, tk * 2.5)), go = this.clear(all, fist, pd, out, fd, lim); if (i === 3 || i === 6) this.free(all, fist, pd, out, fd, lim); if (go.length() < .002) break; off.add(go.applyQuaternion(midI).clampLength(0, .10));
      }
      if (was) { const from = was.clone().applyQuaternion(mid), g = from.angleTo(pd), top = 14 * dt; if (g > top && dt) pd.copy(from.applyAxisAngle(v().crossVectors(from, pd).normalize(), top)); }   // no wrist snaps
      this.aimed[n] = pd.clone().applyQuaternion(midI);
      hd.dp.copy(w).addScaledVector(fd, .075); this.aim('hand_' + n, v(0, -1, 0), v(0, 0, 1), pd, fd);
      this.b['pole_' + n].dp.copy(hd.dp); this.aim('pole_' + n, v(0, -1, 0), v(sx, 0, 0), pd, across(pd, out));
    }
    this.write(dt);
  }
  write(dt) {
    for (const n of ['L', 'R']) for (const [h, a, b] of [['hipj_', 'pelvis', 'thigh_' + n], ['knee_', 'thigh_' + n, 'shin_' + n], ['shj_', 'clav_' + n, 'uparm_' + n], ['elbow_', 'uparm_' + n, 'foarm_' + n]]) { const k = this.b[h + n]; k.dp.copy(this.b[b].dp); k.dq.copy(this.b[a].dq).slerp(this.b[b].dq, .5); }
    if (this.loose) this.fly(dt);
    // --- write local matrices
    const W = {}, M = n => { const b = this.b[n]; return W[n] || (W[n] = new THREE.Matrix4().compose(b.dp, b.dq.clone().multiply(b.r), v(1, 1, 1))); };
    for (const n in this.b) { const b = this.b[n], p = b.o.parent.isBone ? M(b.o.parent.name) : this.base; new THREE.Matrix4().copy(p).invert().multiply(M(n)).decompose(b.o.position, b.o.quaternion, b.o.scale); }
  }
  world(n, out = v()) { return this.b[n].o.getWorldPosition(out); }
}
