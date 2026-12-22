// Controls for a player who acts every few seconds (Claude): orders set pace, line and tricks; reflexes here hold the edge between them.
import { Sim, pilot } from './physics.js';
import { gates, kickers, centre, gradeAt, FINISH } from './world.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const DEFAULT = { speed: 92, line: 0, jump: false, spin: 0, flip: 0, grab: false, stop: false };
export class Partner {
  constructor() { this.sim = new Sim(); this.queue = []; this.reset(); }
  reset() { const s = this.sim; s.reset(); s.place(1.9, 0); this.order = { ...DEFAULT }; this.todo = [...this.queue]; }
  /** Change the standing order now: speed km/h, line -1 (right) to 1 (left) inside each gate, jump, spin / flip (whole turns, flip < 0 is forward) and grab at the next kicker, stop. */
  drive(o) { for (const k in o) if (!(k in DEFAULT)) throw new Error(`unknown order "${k}", use ${Object.keys(DEFAULT)}`); Object.assign(this.order, o); return this.order; }
  /** Orders for the whole run: [{ at: metres, ...order }]. Kept for restarts. */
  plan(list) { for (const { at, ...o } of list) { if (!Number.isFinite(at)) throw new Error('each step needs at: metres'); for (const k in o) if (!(k in DEFAULT)) throw new Error(`unknown order "${k}"`); } this.queue = [...list].sort((a, b) => a.at - b.at); this.todo = this.queue.filter(q => q.at >= this.sim.z); return this.queue.length; }
  input() {
    const s = this.sim, o = this.order; while (this.todo.length && s.z >= this.todo[0].at) { const { at, ...n } = this.todo.shift(); this.drive(n); }
    const g = gates[s.next], k = kickers.find(q => q.z > s.z - 1), trick = (o.jump || o.spin || o.flip || o.grab) && k; let tz = g ? g.z : FINISH + 40, tx = g ? g.x + o.line * 2.4 : centre(FINISH); if (trick && (k.z < tz || k.z - s.z < 85)) { tz = k.z; tx = k.x; }
    const inp = pilot(s, o.speed / 3.6, { x: tx, z: tz });
    if (o.stop) return { steer: 0, brake: true };
    if (!s.air) this.ramp = trick && k.z - s.z < 5 && Math.abs(s.x - k.x) < 3;   // no tricks off a bump: only from the jump itself
    if (s.air) { if (!this.ramp) return { ...inp, jump: false }; if (s.airT > .1 && o.spin && Math.abs(s.spin) < o.spin * 6.283 - .1) { inp.jump = true; inp.steer = 1; } else inp.jump = false; if (s.airT > .1 && o.flip && Math.abs(s.flip) < Math.abs(o.flip) * 6.283 - .9) { inp.jump = true; inp.flip = Math.sign(o.flip); } inp.grab = o.grab && s.airT > .15 && s.vy > -7; }
    else if (trick) { const d = k.z - s.z; inp.jump = d > .9 && d < 13; if (d < 13) inp.steer *= .4; }
    return inp;
  }
  /** Called with the sim's events so a trick order is used once. */
  seen(type) { if (type === 'land' || type === 'crash') if (kickers.some(k => this.sim.z > k.z && this.sim.z < k.z + 60)) this.drive({ jump: false, spin: 0, flip: 0, grab: false }); }
  look(you) {
    const f = s => ({ state: s.state, m: Math.round(s.z), kmh: Math.round(s.speed * 3.6), time: +s.time.toFixed(2), gates: s.res.filter(r => r > 0).length, missed: s.res.filter(r => r < 0).length, falls: s.falls, air: s.air }), s = this.sim;
    return { me: f(s), you: f(you), order: this.order, queued: this.todo.length, nextGates: gates.slice(s.next, s.next + 4).map(g => ({ m: Math.round(g.z), shift: +(g.x - s.x).toFixed(1), slope: +gradeAt(g.z).toFixed(2) })), nextKicker: kickers.find(k => k.z > s.z)?.z ?? null };
  }
}
