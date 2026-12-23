// Poses the surfer from the ride: feet on the board, hips over them, shoulders leading every turn. Right foot forward, so the chest faces the wall.
import * as THREE from 'three';
import { Rig, sst } from '../rig.js';
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion(), X = v(1), Y = v(0, 1), Z = v(0, 0, 1), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rx = a => q().setFromAxisAngle(X, a), ry = a => q().setFromAxisAngle(Y, a), rz = a => q().setFromAxisAngle(Z, a);
/** Height of the deck above the board's flattest point, z metres ahead of the middle, and how it slopes: blender/board.py lofts the same curve. */
export const deck = z => { const u = (z + .85) / 1.8, r = z > 0 ? .128 * (z / .95) ** 2.7 : .052 * (-z / .85) ** 2.2; return r + .010 + .053 * Math.max(0, 1 - Math.abs(2 * (u * .97 + .015) - 1) ** 2.6) ** .75 + (z < -.5 ? .006 : 0); };
const slope = z => (deck(z + .05) - deck(z - .05)) / .1;
export class SurfRig extends Rig {
  constructor(root, sole) { super(root); this.sole = sole; const K = this.s.h.constructor, S = (x, w, z) => new K(x, w, z); Object.assign(this.s, { roll: S(0, 16), lead: S(0, 7, .8), rise: S(0, 6), tube: S(0, 5), fly: S(0, 9, .8), knee: S(0, 7) }); this.arm = { L: [S(.3, 11, .55), S(.2, 11, .55), S(-.5, 11, .55)], R: [S(.3, 11, .55), S(.2, 11, .55), S(.5, 11, .55)] }; this.bq = q(); }
  update(dt, sim) {
    const s = this.s, T0 = this.t += dt, crash = sim.state === 'crash', idle = sim.state === 'ready', G = 9.81; if (crash) return this.tumble(dt, sim);
    if (this.wasAir && !sim.air) { this.landT = 0; this.landK = clamp(this.airLast / .8, .35, 1); } this.wasAir = sim.air; if (sim.air) this.airLast = sim.airT; this.landT = Math.min(9, (this.landT ?? 9) + dt);
    const lt = this.landT, land = (this.landK || 0) * sst(0, .1, lt) * (1 - sst(.1, .6, lt));   // absorbs the touchdown: hips drop, chest over the knee, arms out
    const air = s.air.to(sim.air ? 1 : 0, dt), tube = s.tube.to(sim.inTube ? 1 : 0, dt), brake = s.brake.to(sim.brake, dt), pump = sim.pump * (1 - air), beat = Math.sin(sim.t * 9.5), jolt = clamp(sim.load - 1, -1, 2.5), held = Math.abs(sim.flip), grab = Math.max(sim.grab, air * sst(.5, 1.5, held) * (1 - sst(4.6, 5.9, held)));   // a flip is ridden folded up, with a hand on the rail
    const lean = s.lean.to(clamp(Math.atan2(sim.lat, Math.max(sim.N, 5)), -1.0, 1.0) * (sim.air ? .2 : 1), dt), al = Math.abs(lean), roll = s.roll.to(sim.edge * (sim.air ? .35 : .62), dt), lead = s.lead.to(clamp(sim.spinV * .22, -.75, .75), dt), buzz = clamp(sim.rel / 14, 0, 1) * (1 - air), n1 = (Math.sin(T0 * 31) + Math.sin(T0 * 47 + 2)) * .003 * buzz, breath = Math.sin(T0 * 2.4) * .008;
    // --- board: nose just clear of the water, tail pressed down to stall, rail set into the turn
    const nose = s.pitch.to(-.055 - .16 * brake - .05 * clamp(sim.fwd * .2, -1, 1) - .10 * air, dt); const bq = this.bq = rz(roll).multiply(rx(nose + n1)); this.board = { q: bq, p: v(0, -.015 + n1, 0) };
    const on = (x, y, z) => v(x, y, z).applyQuaternion(bq).add(this.board.p), comp = clamp(sim.squash + .05 * jolt, -.1, .25);
    // --- hips: low when the turn loads up, folded right down in the tube, extending off the top
    const fold = clamp(.17 * al + .30 * tube + .10 * brake + .17 * sim.charge + .22 * grab + .24 * air + .055 * pump * (1 + beat), 0, .36), h = s.h.to(clamp(.715 - fold - comp - .22 * land + (idle ? .02 : 0), .36, .82), dt, -jolt * 5) + breath * .4, deep = clamp((.72 - h) / .32, 0, 1);
    const P = v(-.10 + .05 * deep, h, -.17 - .07 * brake - .05 * tube + .04 * pump * beat).applyQuaternion(rz(lerp(roll, lean, .85))).add(v(0, .055, 0)), face = 1.02 + lead * .30 - .22 * tube;
    const pq = rz(lean * .75).multiply(ry(face)).multiply(rx(.34 + .34 * deep)); this.put('pelvis', P, pq);
    const bend = s.bend.to(.66 + .52 * deep + .14 * al + .10 * pump * beat + .40 * land, dt, jolt * 8), chest = .66 + lead * .85 - .10 * tube;
    const cq = rz(lean * .45).multiply(ry(chest)).multiply(rx(bend + breath)); this.child('spine', 'pelvis', pq.clone().slerp(cq, .5)); this.child('chest', 'spine', cq);
    const look = s.look.to(clamp(lead * .9 + .10 + .08 * Math.sin(T0 * .7), -1, 1.1), dt), hq = rz(lean * .12).multiply(ry(look)).multiply(rx(.10 + .12 * tube + n1)); this.child('neck', 'chest', cq.clone().slerp(hq, .5)); this.child('head', 'neck', hq);
    // --- legs: front foot angled across the stringer, back foot square on the pad, its knee tucked in and dropped to the deck in the tube
    for (const [n, sx, fz, fy] of [['R', -1, .27, .92], ['L', 1, -.58, 1.34]]) {
      const an = v(sx * .14, .17, 0), ft = this.b['foot_' + n]; ft.dq.copy(bq).multiply(rx(-Math.atan(slope(fz)))).multiply(ry(fy)); const at = on(-.02, deck(fz), fz), local = v(sx * .14, this.sole, .062).applyQuaternion(ft.dq); ft.dp.copy(at).sub(local);
      this.child('thigh_' + n, 'pelvis'); const ankle = an.clone().sub(ft.p).applyQuaternion(ft.dq).add(ft.dp), kn = sx < 0 ? v(.80, .25, .62) : v(.30 - .25 * tube, .02 - .75 * tube, .80), tilt = rz(lean * .6), free = bq.clone().invert();
      // the knee may brush the deck, never sink into it: swing it up only as far as needed
      const solve = k => { this.limb('thigh_' + n, 'shin_' + n, an, ankle, kn.clone().applyQuaternion(tilt).lerp(v(1.0, .8, .3).applyQuaternion(bq), k), this.hint); const p = this.b['shin_' + n].dp.clone().sub(this.board.p).applyQuaternion(free); return p.y - deck(clamp(p.z, -.8, .9)) - .075; };
      const ready = sx < 0 ? 0 : s.knee.to(sim.air && sim.vy < 0 || lt < .6 ? .62 : 0, dt);   // the back knee is already lifted when the board touches down, so it never has to jump there
      // The lift follows its wanted value at a limited speed, so it never jumps when the clearance crosses zero; Newton steps then lift it the rest of the way to clear the deck.
      const K = this.kl ||= {}; K[n] = (K[n] ?? ready) + clamp(ready - (K[n] ?? ready), -2.5 * dt, 2.5 * dt); let r = solve(K[n]);
      for (let i = 0; i < 4 && r < 0; i++) { const g = (solve(Math.min(1, K[n] + .02)) - r) / .02; K[n] = clamp(K[n] - r / Math.max(g, .1), ready, 1); r = solve(K[n]); }
    }
    // --- arms: low and wide, winding up with the shoulders; in the tube the front hand points the way and the back hand strokes the wall
    const mid = rz(lean * .45), turn = clamp(lead * 1.4, -1, 1), wide = 1 - .25 * deep;
    for (const [n, sx] of [['R', -1], ['L', 1]]) {
      const F = sx < 0, A = this.arm[n]; let T = F ? v(.30 + .20 * turn, .06 - .12 * turn + .08 * pump * beat, .58) : v(.40 - .26 * turn, .14 + .16 * turn - .07 * pump * beat, -.46);
      if (tube > .02) T.lerp(F ? v(.22, .02, .66) : v(.60, .30, -.30), tube); if (air > .02) T.lerp(F ? v(.40, .40, .50) : v(.0, .52, -.62), air * .85); if (this.fp && F) { T.y = Math.min(T.y, .10); T.z += .12; } T.z += (F ? .2 : -.2) * land; if (idle) T.set(F ? .30 : .34, F ? .10 : .12, F ? .48 : -.38); T.y *= wide;
      T.set(A[0].to(T.x, dt, sim.lat * .8), A[1].to(T.y + breath, dt, -jolt * 9), A[2].to(T.z, dt, -sim.fwd * 1.0)); T.applyQuaternion(mid).add(P); if (!F && grab > .02) T.lerp(on(.25, .05, -.05), grab);
      const b0 = this.b['foarm_' + n], hd = this.b['hand_' + n], wr = hd.p.clone().sub(b0.p).multiplyScalar(.99).add(b0.p); this.shoulder(n, sx, T); const hint = F ? v(-.35, -.60, -.45) : v(-.40, -.45, -.10); const e = this.limb('uparm_' + n, 'foarm_' + n, wr, T, hint.applyQuaternion(mid), this.elbow[n]); hd.dp.copy(e);
      hd.dq.copy(b0.dq).multiply(q().setFromAxisAngle(Z, sx * (F ? -.55 : -.75))).multiply(rx(-.18 + .10 * Math.sin(T0 * 1.7 + sx)));   // palms turned to the water
    }
    this.write(dt);
  }
  /** Thrown off and rolled over by the wave: a loose curl of limbs, the board on its leash. */
  tumble(dt, sim) {
    const t = sim.crashT, T0 = this.t, o = (a, b = 0) => Math.sin(T0 * a + b), P = v(0, .55, 0), roll = q().setFromEuler(new THREE.Euler(t * 5.2 + .4, t * 2.1, .5 * o(3))), pq = roll.clone(); this.put('pelvis', P, pq); const cq = pq.clone().multiply(rx(.7 + .3 * o(5))).multiply(ry(.4 * o(4, 1))); this.child('spine', 'pelvis', pq.clone().slerp(cq, .5)); this.child('chest', 'spine', cq); const hq = cq.clone().multiply(rx(.2 + .2 * o(6))); this.child('neck', 'chest', hq); this.child('head', 'neck', hq);
    for (const [n, sx] of [['R', -1], ['L', 1]]) {
      const at = (x, y, z) => v(x, y, z).applyQuaternion(roll).add(P), an = v(sx * .14, .17, 0), ft = this.b['foot_' + n]; this.child('thigh_' + n, 'pelvis'); const e = this.limb('thigh_' + n, 'shin_' + n, an, at(sx * (.18 + .1 * o(5, sx)), -.52 + .14 * o(6, sx * 2), .28 + .22 * o(4.4, sx * 3)), v(sx * .3, 0, 1).applyQuaternion(roll), this.hint); ft.dq.copy(this.b['shin_' + n].dq); ft.dp.copy(ft.p).sub(an).applyQuaternion(ft.dq).add(e);
      const T = at(sx * (.50 + .12 * o(6, sx)), .52 + .25 * o(5.2, sx * 2), .26 + .2 * o(4, sx)), b0 = this.b['foarm_' + n], hd = this.b['hand_' + n]; this.shoulder(n, sx, T); const w = this.limb('uparm_' + n, 'foarm_' + n, hd.p.clone(), T, v(sx * .5, -.6, -.3).applyQuaternion(roll), this.elbow[n]); hd.dp.copy(w); hd.dq.copy(b0.dq);
    }
    this.board = { p: v(-.5 - t * .5, .2 + .5 * Math.sin(t * 3), -.9 - t * .3), q: q().setFromEuler(new THREE.Euler(t * 3.1, t * 1.7, t * 4.3)) }; this.write(dt);
  }
}
