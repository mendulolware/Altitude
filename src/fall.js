// A fall: the racer's joints as weights tied together, thrown on by their own speed, hitting and sliding on the real snow.
import * as THREE from 'three';
import { height, normal } from './world.js';
import { segs, bow, across } from './rig.js';
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = v(1), Y = v(0, 1), H = 1 / 120, G = 9.81;
const R = { head: .125, neck: .09, chest: .13, pelvis: .13, uparm: .07, foarm: .05, hand: .05, tip: .02, thigh: .11, shin: .065, foot: .125 }, LR = ['L', 'R'];
const M = { head: .6, neck: 1.2, chest: 2, pelvis: 2.4, uparm: .8, foarm: .35, hand: .25, tip: .04, thigh: 1.2, shin: .7, foot: .8 };
const D = v(), N_ = v(), P1 = v(), P2 = v();
export class Fall {
  constructor(rig, sim) {
    this.rig = rig; this.t = 0; this.acc = 0; const B = rig.b, W = rig.root.matrixWorld, P = this.p = {}, bind = n => B[n].p, ank = sx => v(sx * .14, .17, 0);
    const put = (k, local, r, m) => { const p = local.clone().applyMatrix4(W); P[k] = { p, o: p.clone(), r, w: 1 / m }; };
    for (const n of ['pelvis', 'chest', 'neck']) put(n, B[n].dp, R[n], M[n]); put('head', v(0, .08, .01).applyQuaternion(B.head.dq).add(B.head.dp), R.head, M.head);
    for (const n of LR) { for (const k of ['uparm', 'foarm', 'hand', 'thigh', 'shin']) put(k + n, B[k + '_' + n].dp, R[k], M[k]); const f = B['foot_' + n], sx = n === 'L' ? 1 : -1; put('foot' + n, ank(sx).sub(f.p).applyQuaternion(f.dq).add(f.dp), R.foot, M.foot); put('tip' + n, v(0, -1, 0).applyQuaternion(B['pole_' + n].dq).add(B['pole_' + n].dp), R.tip, M.tip); }
    const at = k => k === 'head' ? bind('head').clone().add(v(0, .08, .01)) : k.startsWith('foot') ? ank(k[4] === 'L' ? 1 : -1) : k.startsWith('tip') ? bind('pole_' + k[3]).clone().add(v(0, -1, 0)) : bind(/[LR]$/.test(k) ? k.slice(0, -1) + '_' + k.slice(-1) : k), S = this.s = [];
    const rod = (a, b, lo = 1, hi = lo, k = 1) => { const d = at(a).distanceTo(at(b)); S.push([P[a], P[b], d * lo, d * hi, k]); };
    rod('pelvis', 'chest'); rod('chest', 'neck'); rod('pelvis', 'neck', .84, 1); rod('neck', 'head'); rod('chest', 'head', .86, 1); rod('thighL', 'thighR'); rod('uparmL', 'uparmR', .86, 1);
    for (const n of LR) { const o = n === 'L' ? 'R' : 'L'; rod('pelvis', 'thigh' + n); rod('neck', 'uparm' + n, .95, 1.05); rod('chest', 'uparm' + n, .92, 1.05); rod('chest', 'thigh' + n, .88, 1.06); rod('uparm' + n, 'thigh' + n, .72, 1.12); rod('uparm' + n, 'thigh' + o, .78, 1.10); rod('head', 'uparm' + n, .80, 1.15);
      rod('uparm' + n, 'foarm' + n); rod('foarm' + n, 'hand' + n); rod('thigh' + n, 'shin' + n); rod('shin' + n, 'foot' + n); rod('hand' + n, 'tip' + n); }
    const gap = (a, b, d, far = 9, k = .5) => S.push([P[a], P[b], d, far, k]);
    gap('shinL', 'shinR', .15, .85); gap('footL', 'footR', .17, 1.15); gap('handL', 'handR', .14);
    for (const n of LR) { const o = n === 'L' ? 'R' : 'L'; gap('uparm' + n, 'hand' + n, .24, .53); gap('thigh' + n, 'foot' + n, .38, .84); gap('chest', 'shin' + n, .30); gap('neck', 'shin' + n, .34); gap('head', 'hand' + n, .21); gap('head', 'foarm' + n, .19); gap('chest', 'hand' + n, .21); gap('chest', 'foarm' + n, .19); gap('pelvis', 'hand' + n, .21); gap('chest', 'tip' + n, .32); gap('pelvis', 'tip' + n, .32); gap('shin' + n, 'tip' + n, .16); gap('head', 'tip' + n, .32); gap('foarm' + n, 'tip' + n, .62); gap('shin' + n, 'tip' + o, .16); gap('uparm' + n, 'tip' + n, .40); gap('thigh' + n, 'hand' + n, .17); gap('thigh' + n, 'hand' + o, .17); }
    // limbs, trunk and pole shafts as capsules that may not pass through each other; a shaft is two pieces, bowed outward
    const cap = (a, b, r) => ({ a: P[a], b: P[b], r }), trunk = [cap('thighL', 'uparmL', .105), cap('thighR', 'uparmR', .105), cap('pelvis', 'neck', .12)], skull = cap('neck', 'head', .165), C = this.c = []; this.bows = [];
    const leg = n => [cap('thigh' + n, 'shin' + n, .095), cap('shin' + n, 'foot' + n, .092)], arm = n => [cap('uparm' + n, 'foarm' + n, .055), cap('foarm' + n, 'hand' + n, .055)], legs = [...leg('L'), ...leg('R')];
    for (const n of LR) { const o = n === 'L' ? 'R' : 'L', m = { p: v(), h: P['hand' + n], t: P['tip' + n], l: P['uparm' + n], r: P['uparm' + o] }; this.bows.push(m); const shaft = [{ a: m.h, b: m, r: .030 }, { a: m, b: m.t, r: .030 }], [up, fore] = arm(n);
      for (const q of [...trunk, skull, ...legs]) C.push([fore, q], [shaft[0], q], [shaft[1], q]); for (const q of [up, ...arm(o)]) C.push([shaft[0], q], [shaft[1], q]); for (const q of trunk) C.push([leg(n)[1], q]); C.push([leg(n)[1], leg(o)[0]]); }
    C.push([leg('L')[1], leg('R')[1]], [arm('L')[1], arm('R')[1]]);
    // the skis stop, the body does not: it pitches on over them and rolls to the side it was leaning
    const V = v(sim.vx, sim.vy, sim.vz), u = V.length(), f = v(sim.vx, 0, sim.vz).normalize(), side = v(f.z, 0, -f.x), spin = side.multiplyScalar(Math.min(4.2, 1 + u * .14)).addScaledVector(f, -2.6 * (sim.side || 1)).addScaledVector(Y, 1.6 * (sim.side || 1)), c = P.pelvis.p.clone();
    for (const k in P) { const q = P[k], a = q.p.clone().sub(c).cross(spin).negate().add(V).addScaledVector(Y, Math.min(1.6, .3 + u * .06)); q.o.copy(q.p).addScaledVector(a, -H); }
  }
  /** Which way the chest and the hips face, so knees and elbows only fold the way they can. */
  front(a, b, up, down) { const P = this.p; return P[a].p.clone().sub(P[b].p).cross(P[up].p.clone().sub(P[down].p)).normalize(); }
  step(dt, sim) {
    this.acc = Math.min(this.acc + dt, .1); this.fresh = this.acc >= H; const P = this.p, d = v(), n = v();
    while (this.acc >= H) {
      this.acc -= H; this.t += H; let cx = 0, cz = 0, m = 0; const calm = Math.exp(-(this.t > 1.2 ? 2.2 : .25) * H);
      for (const k in P) { const q = P[k]; (q.l ||= v()).copy(q.p); d.copy(q.p).sub(q.o).multiplyScalar(calm); q.o.copy(q.p); q.p.add(d); q.p.y -= G * H * H; cx += q.p.x / q.w; cz += q.p.z / q.w; m += 1 / q.w; }
      const sx = (sim.x - cx / m) * 5 * H, sz = (sim.z - cz / m) * 5 * H;   // stays with the run the clock and the camera follow
      for (const k in P) { const q = P[k]; q.p.x += sx; q.p.z += sz; q.o.x += sx * .5; q.o.z += sz * .5; }
      for (let i = 0; i < 10; i++) {
        for (const [a, b, lo, hi, k] of this.s) { d.copy(b.p).sub(a.p); const l = d.length() || 1e-6, t = l < lo ? lo : l > hi ? hi : 0; if (!t) continue; d.multiplyScalar(k * (l - t) / l / (a.w + b.w)); a.p.addScaledVector(d, a.w); b.p.addScaledVector(d, -b.w); }
        if (i % 3 === 0) { const hf = this.front('thighL', 'thighR', 'chest', 'pelvis'), cf = this.front('uparmL', 'uparmR', 'neck', 'pelvis'); for (const s of LR) { this.hinge(P['thigh' + s], P['shin' + s], P['foot' + s], hf, .05); this.hinge(P['uparm' + s], P['foarm' + s], P['hand' + s], cf.clone().negate(), .02); } }
        this.part();
        for (const k in P) { const q = P[k], g = height(q.p.x, q.p.z) + q.r; if (q.p.y >= g) continue; n.set(...normal(q.p.x, q.p.z)); q.p.addScaledVector(n, (g - q.p.y) * n.y); if (i === 9) { d.copy(q.p).sub(q.o); const e = d.dot(n); d.addScaledVector(n, -e); q.o.copy(q.p).addScaledVector(d, -(1 - Math.min(1, (k[0] === 't' ? .4 : 2.4) * H))).addScaledVector(n, -Math.max(0, e) * .25); } }
      }
    }
  }
  /** Moves the point s of the way along a capsule. The middle of a shaft is not a weight of its own: it hands its share to the fist and the tip. */
  push(e, s, n, k) { for (const [q, w] of [[e.a, 1 - s], [e.b, s]]) if (q.h) { q.h.p.addScaledVector(n, k * w * .67 * q.h.w); q.t.p.addScaledVector(n, k * w * .33 * q.t.w); q.p.addScaledVector(n, k * w * .5); } else q.p.addScaledVector(n, k * w * q.w); }
  part() {
    for (const m of this.bows) { D.copy(m.t.p).sub(m.h.p).normalize(); m.p.copy(m.h.p).addScaledVector(D, .53).addScaledVector(across(D, N_.copy(m.l.p).sub(m.r.p)), bow(.53)); }
    for (const [e, f] of this.c) {
      D.copy(e.b.p).sub(e.a.p); const L = D.length() || 1e-6; D.divideScalar(L); const s = segs(e.a.p, D, L, f.a.p, f.b.p, P1, P2) / L; N_.copy(P1).sub(P2); const l = N_.length(), pen = e.r + f.r - l; if (pen <= 0 || l < 1e-5) continue; N_.divideScalar(l);
      const u = P2.distanceTo(f.a.p) / (f.a.p.distanceTo(f.b.p) || 1), W = (q, x) => x * x * (q.h ? .45 * q.h.w + .11 * q.t.w : q.w), k = pen * .8 / (W(e.a, 1 - s) + W(e.b, s) + W(f.a, 1 - u) + W(f.b, u) + 1e-6); this.push(e, s, N_, k); this.push(f, u, N_, -k);
    }
  }
  hinge(a, b, c, f, min) { const x = b.p.clone().sub(a.p.clone().lerp(c.p, .5)).dot(f); if (x >= min) return; const k = (min - x) * .35; b.p.addScaledVector(f, k); a.p.addScaledVector(f, -k * .4); c.p.addScaledVector(f, -k * .4); }
  /** Hangs the skeleton on the joints. */
  wear() {
    const g = this.rig, B = g.b, inv = g.root.matrix.clone().compose(g.root.position, g.root.quaternion, v(1, 1, 1)).invert(), L = {}; for (const k in this.p) { const q = this.p[k]; L[k] = (q.l ? q.l.clone().lerp(q.p, this.acc / H) : q.p.clone()).applyMatrix4(inv); } const to = (a, b) => L[b].clone().sub(L[a]);
    B.pelvis.dp.copy(L.pelvis); g.aim('pelvis', B.chest.p.clone().sub(B.pelvis.p), X, to('pelvis', 'chest'), to('thighR', 'thighL')); g.aim('chest', B.neck.p.clone().sub(B.chest.p), X, to('chest', 'neck'), to('uparmR', 'uparmL'));
    g.child('spine', 'pelvis', B.pelvis.dq.clone().slerp(B.chest.dq, .5)); g.child('chest', 'spine', B.chest.dq.clone()); g.aim('head', v(0, .08, .01).add(B.head.p).sub(B.neck.p), X, to('neck', 'head'), to('uparmR', 'uparmL')); g.child('neck', 'chest', B.chest.dq.clone().slerp(B.head.dq, .5)); g.child('head', 'neck', B.head.dq.clone());
    const mid = (n, a, b, c) => L[b + n].clone().sub(L[a + n].clone().lerp(L[c + n], .5)), across_ = to('uparmR', 'uparmL').normalize();
    for (const [n, sx] of [['L', 1], ['R', -1]]) { const an = v(sx * .14, .17, 0), ft = B['foot_' + n]; g.child('thigh_' + n, 'pelvis'); const e = g.limb('thigh_' + n, 'shin_' + n, an, L['foot' + n], mid(n, 'thigh', 'shin', 'foot'), g.hint); ft.dq.copy(B['shin_' + n].dq); ft.dp.copy(ft.p).sub(an).applyQuaternion(ft.dq).add(e); }
    const body = g.solids(); body[0][2] = .165; let other = [];
    for (const [n, sx] of [['L', 1], ['R', -1]]) {
      const hd = B['hand_' + n], b0 = B['foarm_' + n], up = B['uparm_' + n], fore = hd.p.clone().sub(b0.p), wl = fore.length() - .075, wr = b0.p.clone().addScaledVector(fore, wl / fore.length()), T = L['hand' + n].clone().addScaledVector(to('foarm' + n, 'hand' + n).normalize(), -.075), pd = to('hand' + n, 'tip' + n).normalize(), out = across_.clone().multiplyScalar(sx), off = v(); let w, fd;
      for (let i = 0; i < 5; i++) {   // what the weights left touching is cleared by the same rule the skiing racer uses
        const t = T.clone().add(off); g.shoulder(n, sx, t); w = g.limb('uparm_' + n, 'foarm_' + n, wr, t, mid(n, 'uparm', 'foarm', 'hand'), g.elbow[n]); fd = w.clone().sub(b0.dp).normalize();
        const fist = w.clone().addScaledVector(fd, .075), all = [...body, ...other, [up.dp.clone().lerp(b0.dp, .1), b0.dp.clone(), .058, true]], go = g.clear(all, fist, pd, out, fd, -.99, .95); if (i === 2 || i === 4) g.free(all, fist, pd, out, fd, -.99, .95); if (go.length() < .002) break; off.add(go.clampLength(0, .08));
      }
      hd.dp.copy(w).addScaledVector(fd, .075); g.aim('hand_' + n, v(0, -1, 0), v(0, 0, 1), pd, fd); B['pole_' + n].dp.copy(hd.dp); g.aim('pole_' + n, v(0, -1, 0), v(sx, 0, 0), pd, across(pd, out)); if (this.fresh) for (const [k, at] of [['hand' + n, hd.dp.clone()], ['tip' + n, hd.dp.clone().add(pd)]]) { const q = this.p[k], s = at.sub(L[k]).applyQuaternion(g.root.quaternion).multiplyScalar(.5); q.p.add(s); q.o.add(s); q.l?.add(s); }   // and handed back, so the next step starts clear
      other = [[up.dp.clone(), b0.dp.clone(), .055], [b0.dp.clone(), hd.dp.clone(), .055]];
    }
  }
}
