// Surfing at a fixed step, no DOM. Same axes as the skiing: yaw 0 faces +z, the rider's right is -x, so the wall is on the left.
// The board only feels the water it moves through, and that water is climbing the wave: holding your place on the face already means planing down it.
import { Wave, sst, grow } from './wave.js';
import { trick, DT, G } from '../physics.js';
export { DT };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const BOARD = { edge: 1.02, tip: 9.5, radius: 2.3, k: 120, d: 17, drag: .0165, glide: .30, hold: 1.0, bite: 1.5 };
export class Surf {
  constructor() { this.wave = new Wave(); this.reset(); }
  reset() {
    this.wave.reset(); Object.assign(this, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, edge: 0, edgeV: 0, skid: 0, speed: 0, rel: 0, lat: 0, N: G, load: 1, leg: .84, cy: 0, air: false, airT: 0, spin: 0, spinV: 0, flip: 0, flipV: 0, grab: 0, grabT: 0, charge: 0, tuck: 0, brake: 0, side: 1, fwd: 0, squash: 0, off: 0,
      state: 'ready', t: 0, crashT: 0, n: [0, 1, 0], events: [], top: 0, falls: 0, style: 0, combo: 1, comboT: 0, tubes: 0, bestMove: null, tubeT: 0, tubeBest: 0, bare: 0, inTube: false, foamT: 0, turn: null, pump: 0, high: 0, moves: 0, hold: -2.6, left: 40, dist: 0, next: 0, hits: 0, miss: 0, warned: false }); this.place(-3.2, 2.5, -.35, 6.5); this.nb = this.wave.buoy(0);
  }
  place(x, z, yaw, v) { const n = this.wave.normal(x, z, this.n), y = this.wave.height(x, z), fx = Math.sin(yaw), fz = Math.cos(yaw), w = this.wave.flow(x, z); Object.assign(this, { x, z, y, yaw, vx: fx * v + w, vz: fz * v, edge: 0, edgeV: 0, air: false, flip: 0, flipV: 0, spinV: 0, leg: .84 - G * n[1] / BOARD.k, turn: null, foamT: 0 }); this.vy = -(n[0] * this.vx + n[2] * this.vz) / n[1]; this.cy = y + this.leg / n[1]; }
  start() { if (this.state === 'ready') this.state = 'run'; }
  get time() { return this.t; }
  emit(type, v) { this.events.push({ type, v }); }
  score(name, pts) { this.moves++; const p = Math.round(pts * this.combo / 10) * 10, add = Math.min(3, .0045 * pts) * clamp(1 - this.dist / 2400, .15, 1); if (!this.wave.ending) this.left += add; this.style += p; if (!/barrel/.test(name) && !(this.bestMove?.points > p)) this.bestMove = { name, points: p }; this.emit('move', { name, points: p, combo: this.combo, add }); this.combo = Math.min(4, this.combo + .5); this.comboT = 5; }
  crash(why = 'Wipeout') { if (this.state !== 'run') return; if (this.inTube) this.leaveTube(false); this.state = 'crash'; this.crashT = 0; this.falls++; this.air = false; this.charge = 0; this.combo = 1; this.turn = null; this.flipV = this.grab = 0; this.emit('crash', why); }
  leaveTube(clean) { this.inTube = false; if (clean && this.tubeT > .5) { this.tubes++; this.tubeBest = Math.max(this.tubeBest, this.tubeT); this.score(`${this.tubeT.toFixed(1)} s barrel`, 500 * this.tubeT * (1 + this.tubeT * .35)); } this.tubeT = 0; }
  /** Held under, then picked up on the face ahead of the curl. */
  tumble(dt) {
    this.crashT += dt; const W = this.wave, h = W.height(this.x, this.z), k = Math.exp(-2.2 * dt); this.vx = this.vx * k + (-6 - this.x) * .8 * dt; this.vz = this.vz * k + 2.2 * dt; this.vy += (this.y > h - .25 ? -G : 9) * dt; if (this.y < h) this.vy *= Math.exp(-5 * dt); this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; this.speed = Math.hypot(this.vx, this.vz); this.cy = this.y + .4;
    if (this.crashT > 2.2) { this.place(-3.0, W.zb + 7, -.35, 7.5); this.passBuoys(false); this.state = 'run'; this.emit('up'); }
  }
  step(inp) {
    const dt = DT, W = this.wave; if (this.state === 'ready') { this.settle(); return; } W.step(dt); if (this.state === 'done' && this.speed < .3) { this.y = W.height(this.x, this.z); return; }
    if (this.state === 'run') { this.t += dt; if ((this.comboT -= dt) < 0) this.combo = 1; }
    if (this.state === 'run' || this.state === 'crash') this.clock(this.state === 'crash' ? dt / 2 : dt);
    if (this.state === 'crash') return this.tumble(dt);
    const done = this.state === 'done', steer = done ? 0 : clamp(inp.steer || 0, -1, 1), s = this.z - W.zb, n = W.normal(this.x, this.z, this.n), size = W.size(s), up = clamp(this.y / size, 0, 1.2), g = grow(W.zb), tubed = W.hol > .45 && s < 1; this.high = up;
    this.brake += ((!done && inp.brake ? 1 : 0) - this.brake) * 7 * dt; this.tuck += ((this.inTube || inp.grab && !this.air ? 1 : 0) - this.tuck) * 6 * dt; this.pump += ((!done && inp.tuck && !this.air ? 1 : 0) - this.pump) * 6 * dt;
    const e1 = steer * BOARD.edge * (this.air ? .3 : 1); this.edgeV += (BOARD.tip ** 2 * (e1 - this.edge) - 1.7 * BOARD.tip * this.edgeV) * dt; this.edge += this.edgeV * dt;
    let pop = 0; if (inp.jump && !this.air && !done) this.charge = Math.min(1, this.charge + dt * 3); else if (this.charge > 0) { if (!this.air) pop = 1.3 + 1.6 * this.charge; this.charge = 0; }
    this.vy -= G * dt;
    if (!this.air) {
      const ae = Math.abs(this.edge), vn = this.vx * n[0] + this.vy * n[1] + this.vz * n[2], beat = Math.sin(this.t * 9.5), rest = .84 - .24 * this.tuck - .16 * this.charge - .07 * ae - .05 * this.brake - .06 * this.pump * (1 + beat);
      const wx = W.flow(this.x, this.z), wy = -wx * n[0] / n[1], N = clamp(BOARD.k * (rest - this.leg) - BOARD.d * vn, 0, 45), dv = N * dt + pop; this.N = N; this.vx += n[0] * dv; this.vy += n[1] * dv; this.vz += n[2] * dv;
      let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), fy = -(n[0] * fx + n[2] * fz) / n[1]; const l = Math.hypot(1, fy); fx /= l; fy /= l; fz /= l; const sx = n[1] * fz - n[2] * fy, sy = n[2] * fx - n[0] * fz, sz = n[0] * fy - n[1] * fx, foam = W.foam(this.x, this.z);
      const rx = this.vx - wx, ry = this.vy - wy, rz = this.vz, vf = rx * fx + ry * fy + rz * fz, vs = rx * sx + ry * sy + rz * sz; this.rel = Math.hypot(vf, vs);
      const grip = N * (BOARD.hold + BOARD.bite * Math.sin(ae)) * (1 - .55 * foam), as = clamp(-vs * 10, -grip, grip); let af = -Math.sign(vf) * Math.min(Math.abs(vf) / dt, BOARD.glide + BOARD.drag * vf * vf * (1 + 1.4 * foam + 1.5 * this.brake) + .012 * Math.abs(as) + 3.2 * this.brake + (done ? 4 : 0) + 1.5 * sst(4.5, 2.5, vf));
      const drive = this.pump * sst(.0, .34, 1 - n[1]) * sst(13.5, 10, vf) * (2.4 + 2.2 * beat); af += drive; if (!tubed && !done) this.vz += clamp((W.peel + 1.4 - this.vz) * 2.4, 0, 7) * sst(7, 1.5, s) * (1 - this.brake) * dt;   // the pocket beside the curl is the steepest water there is: it carries you along with it
      if (s < .5 && W.hol > .45 && !done) af += clamp((W.peel + (inp.brake ? -1.6 : this.pump * 2.4) - this.vz) * 2.6, -8, 4) * sst(.5, -1, s);   // the breath of the tube carries you at its own pace
      if (tubed && !done) this.vz += clamp((W.peel + 3.5 - this.vz) * 5, 0, 14) * sst(-W.reach * .5, -W.reach * .85, s) * (1 - .6 * this.brake) * dt;   // the foam ball at the back of the tube shoves you out
      // compress down the face, extend up it
      this.vx += (fx * af + sx * as) * dt; this.vy += (fy * af + sy * as) * dt; this.vz += (fz * af + sz * as) * dt;
      this.fwd += (clamp(af, -14, 5) - this.fwd) * 10 * dt; this.lat += (-as - this.lat) * 22 * dt; this.load += (Math.hypot(N, as) / G - this.load) * 25 * dt;
      // A short board pivots off its tail: the slower it goes, the tighter it turns.
      const v1 = Math.max(Math.abs(vf), 1), slip = wrap(this.yaw - Math.atan2(rx, rz)), room = 1.25 * Math.max(grip, 5) / v1; let r = Math.sign(this.edge) * Math.min(G * 1.45 * Math.tan(ae) / v1, v1 / (BOARD.radius * Math.cos(ae)), room) + steer * (.45 + 1.1 * sst(.65, .95, up));
      if (this.rel > 2) r += slip * .9; if (Math.abs(steer) > .1) this.hold = clamp(this.x + this.vx * .35, -5.4 * g, -1.7 * g); const to = tubed ? -2.1 * g : this.hold, vx1 = clamp((to - this.x) * 1.5, -3.5, 3.5), trim = Math.atan2(vx1 - wx + (vx1 - this.vx) * .9, Math.max(4, this.vz));
      if (Math.abs(steer) < .1) r += clamp(wrap(this.yaw - trim) * 3.2, -2.6, 2.6) * (1 - Math.min(1, ae * 2));   // hands off, the board holds its height on the face
      if (up > .82 && !inp.jump && this.vx > 0) r += 2.6 * sst(.82, 1, up);   // the lip pushes the nose back down unless you are launching off it
      const turnable = tubed ? 1.0 : 1.35 + 2 * sst(3, 9, s); if (Math.abs(this.yaw) > turnable && !done) r += clamp((this.yaw - Math.sign(this.yaw) * turnable) * 9, -7, 7);   // with the curl right behind there is no room to turn back into it
      this.yaw -= r * dt; this.spinV = -r; this.skid = slip; this.maneuver(-r * dt, up, s);
      this.off = foam; this.foamT = foam > .55 ? this.foamT + dt : Math.max(0, this.foamT - dt * 2); if (foam > .3 && !done) this.vz += Math.max(0, W.peel + 3 - this.vz) * 3.4 * foam * dt; if (this.foamT > 1.7 && !done) return this.crash('Caught by the white water');
    } else {
      this.airT += dt; this.N = 0; this.load += -this.load * 12 * dt; this.lat *= .96; const dir = Math.atan2(this.vx - W.flow(-1.5, this.z), Math.max(3, this.vz)), err = wrap(this.yaw - dir), want = inp.jump && steer ? -steer * 6.4 : -err * 3.6; this.spinV += (want - this.spinV) * (inp.jump && steer ? 10 : 6) * dt; this.yaw += this.spinV * dt; this.spin -= this.spinV * dt; this.skid = err;
      const fw = inp.jump && inp.flip ? inp.flip * 7.6 : 0, u = Math.round(this.flip / (2 * Math.PI)) * 2 * Math.PI; this.flipV += fw ? (fw - this.flipV) * 9 * dt : ((u - this.flip) * 24 - this.flipV * 6) * dt; this.flip += this.flipV * dt; this.grab += ((inp.grab ? 1 : 0) - this.grab) * 9 * dt; if (this.grab > .6) this.grabT += dt;
    }
    this.x += this.vx * dt; this.z += this.vz * dt; this.cy += this.vy * dt; const h = W.height(this.x, this.z), m = W.normal(this.x, this.z, this.n), gap = (this.cy - h) * m[1];
    if (!this.air) {
      this.leg = gap; const out = this.vx * m[0] + this.vy * m[1] + this.vz * m[2], lipped = this.x > -1.5 && this.vy > 1.4 && (inp.jump || pop) && s > -2 && (this.x > -.7 || gap > 1.0 || pop > 0);
      if (lipped) this.launch(pop); else { if (gap > 1.0 && out > 0 && !pop) { this.vx -= m[0] * out; this.vy -= m[1] * out; this.vz -= m[2] * out; } if (gap > 1.12) { if (pop && this.x < -1.5) this.hop(); else { this.cy = h + 1.12 / m[1]; this.leg = 1.12; } } if (gap < .34) { this.cy = h + .34 / m[1]; this.leg = .34; } this.y = this.air ? this.cy - this.leg : h; }   // fins and suction hold the board to the face unless the rider jumps
      if (!this.air) this.vx -= 26 * sst(-1.1, .5, this.x) * dt;   // the lip throws the board back down
      if (this.x > 1.6 && !this.air) this.crash('Over the falls');
    } else { this.leg += (.80 - this.leg) * 6 * dt; this.y = this.cy - this.leg; if (this.y <= h && this.airT > .06) this.land(m); }
    const tube = !this.air && W.tube(this.x, this.y, this.z); if (tube) { this.inTube = true; this.tubeT += dt; this.bare = 0; } else if (this.inTube && (this.bare += dt) > .4) this.leaveTube(true);   // a gap in the curtain is not the way out
    if (this.inTube && s < -W.reach * 1.15) return this.crash('Shut down in the barrel');
    this.dist = Math.max(0, this.z); this.speed = Math.hypot(this.vx - 6.5, this.vz); if (this.state === 'run') this.top = Math.max(this.top, this.speed);
  }
  /** The countdown, the buoys it is passed through, and the end: out of time once you are off the lip and out of the barrel. */
  clock(dt) {
    const W = this.wave; this.left -= dt; if (!this.warned && this.left <= 10) { this.warned = true; this.emit('last'); }
    this.passBuoys(this.state === 'run'); if (this.left <= 0) { this.left = 0; W.ending = true; }
    if (this.state === 'run' && W.ending && !this.air && !this.inTube) { this.state = 'done'; this.dist = Math.max(0, this.z); this.emit('finish', this.dist); }
  }
  /** Buoys the rider has ridden past: a hit or a miss when riding, silently skipped when wiped out or respawned. */
  passBuoys(scored) {
    while (this.nb.z <= this.z) { const b = this.nb; if (scored) { const ok = b.over ? this.x > b.x - .4 : this.x < b.x + .4, add = ok ? 6 * clamp(1 - this.dist / 2600, .2, 1) : -2; ok ? this.hits++ : this.miss++; if (!this.wave.ending) this.left += add; this.emit('buoy', { i: b.i, ok, add }); } this.next = b.i + 1; this.nb = this.wave.buoy(this.next); }
  }
  settle() { const W = this.wave, h = W.height(this.x, this.z); this.y = h; this.cy = h + this.leg; W.normal(this.x, this.z, this.n); this.speed = 0; }
  /** Off the lip: the legs throw the rider back over the face, not out behind the wave. */
  launch(pop) {
    this.hop(); this.vy = clamp(this.vy * .95 + 2.6 + pop, 5.2, 7.6); const T = this.vy / G + Math.sqrt(this.vy * this.vy + 2 * G * 1.1) / G; this.vx = (-1.9 - this.x) / T; this.vz = Math.max(this.vz, this.wave.peel + .8); this.emit('launch', this.vy); }
  hop() { this.air = true; this.airT = 0; this.spin = this.flip = this.flipV = this.grabT = this.grab = 0; this.turn = null; }
  land(m) {
    const vn = -(this.vx * m[0] + this.vy * m[1] + this.vz * m[2]), up = Math.abs(wrap(this.flip)), twist = Math.abs(wrap(this.yaw - Math.atan2(this.vx - this.wave.flow(this.x, this.z), this.vz))), T = trick(this); this.air = false; this.y = this.wave.height(this.x, this.z); this.leg = Math.max(.4, this.leg); this.cy = this.y + this.leg / m[1];
    if (up > 1.05 || twist > 1.5 && twist < 2.2 && this.airT > .5 || this.x > 2.2) return this.crash(up > 1.05 ? 'Landed upside down' : 'Missed the landing'); this.flip = this.flipV = 0; if (twist >= 2.2) this.yaw = wrap(this.yaw + Math.PI);
    if (this.airT > .5) this.score(T.name ? 'Air ' + T.name : 'Air', 260 + T.points * 1.1 + 240 * this.airT); this.emit('land', { vn, t: this.airT }); this.airT = 0;
  }
  /** Names a turn once it is finished, by where on the wave it happened and how far it swung. */
  maneuver(dy, up, s) {
    if (this.state !== 'run') return; let T = this.turn; const w = dy * 120; if (T && (Math.sign(w) !== T.d || Math.abs(w) < .7)) { if ((T.rest += DT) > .12) { const a = Math.abs(T.a), v = T.v / T.n; this.turn = null; if (T.d < 0 && a > 1.0 && T.top > .56) this.score(T.s > 11 ? 'Roundhouse' : T.top > .88 && a > 2.1 ? 'Vertical snap' : T.top > .74 ? 'Off the lip' : 'Cutback', 130 * a * v / 8 * (.5 + T.top)); else if (a > 2.1 && T.s > 9) this.score('Cutback', 110 * a * v / 8); else if (T.d > 0 && a > 1.2 && T.low < .3) this.emit('bottom', v); } return; }
    if (!T) { if (Math.abs(w) > 1.1) this.turn = { d: Math.sign(w), a: dy, v: this.rel, n: 1, top: up, low: up, s, rest: 0 }; return; } T.rest = 0; T.a += dy; T.v += this.rel; T.n++; T.top = Math.max(T.top, up); T.low = Math.min(T.low, up); T.s = Math.max(T.s, s);
  }
}
/** Seconds until the rider comes down on the face below, from the height and climb now. */
function landIn(p) { const d = Math.max(0, p.y - p.wave.height(p.x, p.z)); return (p.vy + Math.sqrt(p.vy * p.vy + 19.62 * d)) / 9.81; }
/** Rides by itself: a turn off the bottom, a turn off the top, now and then an air, and into every barrel. */
export function surfer(p) {
  const W = p.wave, s = p.z - W.zb, tube = W.hol > .30 && !(W.hol < .8 && W.hollowing < 0), w = p.x + p.vx * .16, m = p.brain ||= { up: false, n: 0 }; if (p.air) { if (m.fly === 2 && p.airT < .1 && landIn(p) < 1.1) m.fly = 0; const T = landIn(p); return m.fly ? { jump: m.fly === 2 ? p.flip < 6.1 && (6.1 - p.flip) / 7.6 < T - .15 : p.airT < .96, flip: m.fly === 2 ? 1 : 0, steer: m.fly === 1 ? 1 : 0 } : {}; }
  const line = (x, z, k = 2.2) => { const e = p.yaw - Math.atan2(-W.flow(p.x, p.z) + (x - p.x) * k, clamp(W.peel + (z - s) * .6, 2, 13)); return clamp(wrap(e) * 2.4, -1, 1); };
  const bz = p.nb.z - p.z, T = bz / Math.max(4, p.vz), bx = T < 2.6 ? p.nb.x + (p.nb.over ? .9 : -.9) : null;   // a buoy within reach: be on the side it asks for when it goes by
  if (bx !== null && s > (tube ? 9 : 2.5)) { m.up = false; const vx = clamp((bx - p.x) / Math.max(.35, T * .55), -4.5, 4.5), e = p.yaw - Math.atan2(vx - W.flow(p.x, p.z) + (vx - p.vx) * .6, Math.max(4, p.vz)); return { steer: clamp(wrap(e) * 2.6, -1, 1), tuck: true }; }
  if (tube && s < 14) { m.up = false; const deep = -W.reach * .55; return { steer: s < 0 ? 0 : line(-2.0, deep, 3), tuck: s < deep - .6, brake: s > deep + 1.2 && p.vz > W.peel - 3 }; }
  if (s < 2.5) return { steer: line(-2.7, 9), tuck: true };
  if (m.up && (p.high > .60 || p.vx < -1)) { m.up = false; m.n++; } else if (!m.up && w < -3.9 && p.rel > 7) { m.up = true; m.fly = m.n % 3 === 2 && s > 3.5 ? 1 + (m.n / 3 | 0) % 2 : 0; }
  if (m.up) return { steer: line(1.5, s + 1, 2.6), jump: !!m.fly && p.high > .12, tuck: true };
  return { steer: s > 17 ? 1 : line(-5.2, 6, 2.4), tuck: s < 5 };
}
