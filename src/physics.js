// Ski dynamics, fixed step, no DOM. +z is downhill, yaw 0 faces +z, and the skier's right is -x.
import { height, normal, centre, halfWidth, gates, GATE_HALF, FINISH, hit } from './world.js';
export const DT = 1 / 120, G = 9.81, MISS = 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Forces per kilogram, so everything below is an acceleration. The body is a mass on a sprung, damped leg over a ski that can only
// push sideways as hard as the leg presses it into the snow; carving, skidding, light crests, take-off and landing all follow from that.
export const SKI = { edge: 1.1, tip: 8.5, radius: 11, k: 135, d: 19, max: .95, min: .40, hold: .72, bite: 1.32, brake: .85, glide: .035 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** What a landed jump was and what it scores: each different element multiplies the rest. */
export function trick(s) {
  const turns = Math.round(Math.abs(s.spin) / 6.283), flips = Math.round(Math.abs(s.flip) / 6.283), hold = s.grabT > .25, N = ['', '', 'Double ', 'Triple '], parts = [];
  if (flips) parts.push((N[flips] ?? flips + ' x ') + (s.flip > 0 ? 'backflip' : 'frontflip')); if (turns) parts.push(String(turns * 360)); if (hold) parts.push('grab');
  const raw = 700 * flips * (flips + 1) / 2 + 500 * turns * (turns + 1) / 2 + (hold ? 150 + 300 * Math.min(1.5, s.grabT) : 0) + (s.airT > .6 ? 100 * s.airT : 0); return { turns, flips, name: parts.join(' + '), points: Math.round(raw * Math.max(1, parts.length) / 10) * 10 };
}
export class Sim {
  constructor() { this.reset(); }
  reset() {
    Object.assign(this, { x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, yaw: 0, edge: 0, edgeV: 0, skid: 0, speed: 0, lat: 0, N: G, load: 1, leg: .84, cy: 0, air: false, airT: 0, spin: 0, spinV: 0, flip: 0, flipV: 0, grab: 0, grabT: 0, style: 0, charge: 0, tuck: 0, brake: 0, side: 1, squash: 0, fwd: 0,
      state: 'ready', t: 0, pen: 0, next: 0, res: gates.map(() => 0), crashT: 0, tumble: 0, tumbleV: 0, off: 0, n: [0, 1, 0], events: [], top: 0, falls: 0 }); this.place(0, 0);
  }
  /** Stand at x, z facing yaw and moving at v along the snow. */
  place(x, z, yaw = 0, v = 0) {
    const n = normal(x, z, this.n), fx = Math.sin(yaw), fz = Math.cos(yaw), fy = -(n[0] * fx + n[2] * fz) / n[1], l = Math.hypot(1, fy); Object.assign(this, { x, z, yaw, y: height(x, z), leg: .84 - G * n[1] / SKI.k, vx: fx * v / l, vy: fy * v / l, vz: fz * v / l, speed: v, edge: 0, edgeV: 0, skid: 0, lat: 0, spinV: 0, air: false });
    this.cy = this.y + this.leg / n[1];
  }
  start() { if (this.state === 'ready') { this.state = 'run'; this.place(this.x, this.z, 0, 4.5); } }
  get time() { return this.t + this.pen; }
  emit(type, v) { this.events.push({ type, v }); }
  crash() { if (this.state !== 'run') return; this.state = 'crash'; this.crashT = 0; this.falls++; this.air = false; this.charge = 0; this.tumble = 0; this.tumbleV = Math.min(11, this.speed * .55); this.cy = this.y + .35; this.flip = this.flipV = this.grab = 0; this.emit('crash', this.speed); }
  respawn() { const z = Math.max(0, this.z - 6), c = centre(z); this.place(clamp(this.x, c - 9, c + 9), z, Math.atan2(centre(z + 10) - c, 10), 5); this.state = 'run'; this.emit('up'); }
  /** A thrown body: gravity, bounces, then snow friction. `tumble` is how far it has rolled. */
  slide(dt) {
    this.crashT += dt; this.vy -= G * dt; const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (hit(nx, this.y, nz, .5)) { this.vx *= -.25; this.vz *= -.25; } else { this.x = nx; this.z = nz; }
    this.y += this.vy * dt; const h = height(this.x, this.z), n = normal(this.x, this.z, this.n);
    if (this.y <= h) {
      this.y = h; const vn = this.vx * n[0] + this.vy * n[1] + this.vz * n[2], b = vn < -1.5 ? -1.28 * vn : -vn, N = G * n[1] + Math.max(0, -vn) * 1.2; if (vn < 0) { this.vx += n[0] * b; this.vy += n[1] * b; this.vz += n[2] * b; }
      const u = Math.hypot(this.vx, this.vy, this.vz), k = u > .05 ? Math.max(0, 1 - (.62 * N + .05 * u * u) * dt / u) : 0; this.vx *= k; this.vy *= k; this.vz *= k; this.tumbleV += (Math.min(9, u * .5) * (u > 6 ? 1 : 0) - this.tumbleV) * 2.4 * dt;
    }
    if (this.speed < 6) { const rest = this.side * Math.PI / 2; this.tumble += (rest + Math.round((this.tumble - rest) / (2 * Math.PI)) * 2 * Math.PI - this.tumble) * 3.2 * dt; }   // ends up on the back
    this.tumble += this.tumbleV * dt; this.speed = Math.hypot(this.vx, this.vy, this.vz); this.cy = this.y + .35; this.gate(); if (this.crashT > 2.4) this.respawn();
  }
  step(inp) {
    const dt = DT; if (this.state === 'ready') return;
    if (this.state !== 'done') this.t += dt;
    if (this.state === 'crash') return this.slide(dt);
    const done = this.state === 'done', steer = done ? 0 : clamp(inp.steer || 0, -1, 1), wantBrake = done || inp.brake ? 1 : 0;
    if (wantBrake && this.brake < .1) this.side = this.edge < -.05 ? -1 : 1;
    this.tuck += ((!done && inp.tuck && !inp.brake ? 1 : 0) - this.tuck) * 5 * dt; this.brake += (wantBrake - this.brake) * 7 * dt;
    const px = this.x, pz = this.z, d = Math.abs(this.x - centre(this.z)); this.off = clamp((d - halfWidth(this.z)) / 3, 0, 1);
    // Tipping onto the edge takes time, like a pendulum falling into the turn.
    const e1 = steer * SKI.edge * (1 - .22 * this.tuck) * (this.air ? .3 : 1); this.edgeV += (SKI.tip * SKI.tip * (e1 - this.edge) - 1.8 * SKI.tip * this.edgeV) * dt; this.edge += this.edgeV * dt;
    const n = normal(this.x, this.z, this.n), u = this.speed, drag = (.0044 - .0024 * this.tuck) * u; let pop = 0;
    if (done) this.charge = 0; else if (inp.jump && !this.air) this.charge = Math.min(1, this.charge + dt * 2.4); else if (this.charge > 0) { if (!this.air) pop = 2 + 2.2 * this.charge; this.charge = 0; }
    this.vy -= G * dt; this.vx -= this.vx * drag * dt; this.vy -= this.vy * drag * dt; this.vz -= this.vz * drag * dt;
    if (!this.air) {
      const ae = Math.abs(this.edge), rest = .84 - .17 * this.tuck - .20 * this.charge - .05 * Math.min(1, ae) - .05 * this.brake, vn = this.vx * n[0] + this.vy * n[1] + this.vz * n[2];
      let N = clamp(SKI.k * (rest - this.leg) - SKI.d * vn, 0, 48); if (this.leg < SKI.min && vn < 0) N = Math.max(N, -vn / dt * .5);
      this.N = N; const dv = N * dt + pop; this.vx += n[0] * dv; this.vy += n[1] * dv; this.vz += n[2] * dv;
      // Ski axes lying in the slope: f runs along the ski, s across it to the skier's left.
      let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), fy = -(n[0] * fx + n[2] * fz) / n[1]; const l = Math.hypot(1, fy); fx /= l; fy /= l; fz /= l;
      const sx = n[1] * fz - n[2] * fy, sy = n[2] * fx - n[0] * fz, sz = n[0] * fy - n[1] * fx; let vf = this.vx * fx + this.vy * fy + this.vz * fz; const vs = this.vx * sx + this.vy * sy + this.vz * sz;
      const grip = N * (SKI.hold + SKI.bite * Math.sin(ae)) * (1 - .3 * this.off) * (1 - .55 * this.brake), as = clamp(-vs * 11, -grip, grip), df = as * dt; this.vx += sx * df; this.vy += sy * df; this.vz += sz * df;
      const F = (SKI.glide + .05 * this.off) * N + (.0035 * u * u + .3) * this.off + .010 * Math.abs(as) + SKI.brake * N * this.brake, spd = Math.hypot(vf, vs + df), cut = spd > .01 ? Math.min(1, F * dt / spd) : 1;
      const k = 1 - cut, w = this.vx * n[0] + this.vy * n[1] + this.vz * n[2]; this.vx = (this.vx - w * n[0]) * k + w * n[0]; this.vy = (this.vy - w * n[1]) * k + w * n[1]; this.vz = (this.vz - w * n[2]) * k + w * n[2]; vf *= k;
      if (inp.push && vf < 6 && !done) { this.vx += fx * 2.2 * dt; this.vy += fy * 2.2 * dt; this.vz += fz * 2.2 * dt; }
      this.fwd += (clamp(-F - drag * u, -14, 0) - this.fwd) * 10 * dt; this.lat += (-as - this.lat) * 22 * dt; this.load += (Math.hypot(N, as) / G - this.load) * 25 * dt;
      // The arc is the one whose centrifugal force balances the lean, never tighter than the ski's sidecut allows.
      const v1 = Math.max(Math.abs(vf), .5), bal = G * Math.tan(ae) / v1, cut2 = v1 / (SKI.radius * Math.cos(ae)), slip = wrap(this.yaw - Math.atan2(this.vx, this.vz)), room = 1.15 * Math.max(grip, 2) / v1;
      let r = Math.sign(this.edge) * Math.min(bal, cut2, room) + steer * 1.5 * clamp(1 - v1 / 9, 0, 1); if (u > 2) r += slip * .8 * (1 - this.brake) + this.edgeV * .09 * (1 - this.brake);
      if (!steer && u > 3) r -= .10 * G * n[0] / u * (1 - ae);                       // a flat ski drifts back toward the fall line
      this.yaw -= r * dt; this.skid = u > .5 ? slip : 0; this.spinV = -r;
    } else {
      this.airT += dt; this.N = 0; this.load += (0 - this.load) * 12 * dt; this.lat *= .96; const dir = Math.atan2(this.vx, this.vz), err = wrap(this.yaw - dir);
      const want = inp.jump && steer ? -steer * 5.6 : -err * 3.2; this.spinV += (want - this.spinV) * (inp.jump && steer ? 9 : 5.5) * dt; this.yaw += this.spinV * dt; this.spin -= this.spinV * dt; this.skid = err;
      // Flips: throw with Space, then opening up slows the rotation and the skier reaches for the nearest upright.
      const fw = inp.jump && inp.flip ? inp.flip * 6.6 : 0, up = Math.round(this.flip / (2 * Math.PI)) * 2 * Math.PI; this.flipV += fw ? (fw - this.flipV) * 8 * dt : ((up - this.flip) * 22 - this.flipV * 6) * dt; this.flip += this.flipV * dt;
      this.grab += ((inp.grab ? 1 : 0) - this.grab) * 9 * dt; if (this.grab > .6) this.grabT += dt;
    }
    this.x += this.vx * dt; this.z += this.vz * dt; this.cy += this.vy * dt; const h = height(this.x, this.z), m = normal(this.x, this.z, this.n), gap = (this.cy - h) * m[1];
    if (!this.air) {
      this.leg = gap; this.y = h; if (this.leg < SKI.min - .04) { this.leg = SKI.min - .04; this.cy = h + this.leg / m[1]; }
      if (gap > SKI.max || pop) { if (!pop && this.charge > .15) this.vy += 1.6 + 1.8 * this.charge; this.air = true; this.charge = 0; this.flip = this.flipV = this.grabT = 0; this.airT = 0; this.spin = 0; this.emit('takeoff'); }
    } else {
      this.leg += (.73 - this.leg) * 4 * dt; this.y = this.cy - this.leg;
      if (this.y <= h && this.airT > .03) {
        const vn = -(this.vx * m[0] + this.vy * m[1] + this.vz * m[2]), err = Math.abs(this.skid), over = Math.abs(wrap(this.flip)); this.air = false; this.charge = 0; this.y = h; this.leg = Math.max(SKI.min, gap); this.spinV = 0;
        if (this.state === 'run' && (vn > 12.5 || err > .95 || over > .75)) this.crash(); else { const a = trick(this); this.style += a.points; this.emit('land', { t: this.airT, vn, ...a }); this.flip = this.flipV = this.grab = 0; }
      }
    }
    this.speed = Math.hypot(this.vx, this.vy, this.vz); if (done && this.speed < .25) this.vx = this.vy = this.vz = this.speed = 0;
    this.squash = clamp((.76 - this.leg - .17 * this.tuck) / .30, 0, 1); this.top = Math.max(this.top, this.speed); this.gate(px, pz);
    const s = !done && this.state === 'run' && hit(this.x, this.y, this.z); if (s) { if (this.speed > 4) this.crash(); else { const q = Math.hypot(this.x - s.x, this.z - s.z) || 1, r = s.r + .3; this.x = s.x + (this.x - s.x) / q * r; this.z = s.z + (this.z - s.z) / q * r; this.vx *= .5; this.vz *= .5; } }
    if (this.state === 'run' && d > 150) { this.crash(); this.crashT = 1.9; }
    if (this.state === 'run' && this.z >= FINISH) { this.state = 'done'; this.emit('finish', this.time); }
  }
  gate(px = this.x, pz = this.z) {
    const g = gates[this.next]; if (!g || this.z < g.z) return;
    const f = this.z > pz ? (g.z - pz) / (this.z - pz) : 1, o = Math.abs(px + (this.x - px) * clamp(f, 0, 1) - g.x), ok = o < GATE_HALF + .5;
    this.res[this.next] = ok ? 1 : -1; if (!ok) this.pen += MISS; this.emit(ok ? 'gate' : 'miss', this.next); this.next++;
  }
}
/** Steers for the next gate, leading the edge lag and scrubbing speed when the turn is too tight; used by the tests, the debug hook and Claude's skier. */
export function pilot(s, v = 27, aim) {
  const g = gates[s.next], tz = aim ? aim.z : g ? g.z : FINISH + 40, tx = aim ? aim.x : g ? g.x : centre(FINISH), L = Math.max(14, tz - s.z), dir = s.speed > 2 ? Math.atan2(s.vx, s.vz) : s.yaw, e = wrap(dir - Math.atan2(tx - s.x, L));
  const need = 2 * Math.abs(Math.sin(e)) * s.speed * s.speed / Math.hypot(tx - s.x, L);   // sideways pull the arc to the gate asks for
  return { steer: clamp((e + s.spinV * .10) * 4.2, -1, 1), tuck: s.speed < v - 4 && need < 9, brake: s.speed > v || need > 17 && s.speed > 18, jump: false, push: s.speed < 5 };
}
