import { createScene } from './scene.js';
import { Sim, pilot, DT, MISS } from './physics.js';
import { Rig } from './rig.js';
import { Partner } from './partner.js';
import { Audio } from './audio.js';
import * as W from './world.js';
import { createSurf, printReef } from './surf/index.js'; import { buoyAt } from './surf/wave.js';
const $ = s => document.querySelector(s), body = document.body, KM = 3.6, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const store = { get() { try { return JSON.parse(localStorage.getItem('fall-line-best')); } catch { return null; } }, set(v) { try { localStorage.setItem('fall-line-best', JSON.stringify(v)); } catch { /* private mode: the best time lasts for this visit only */ } } };
const sim = new Sim(), pal = new Partner(), me = { sim, track: [null, null], snap: true }, them = { sim: pal.sim, track: [null, null], snap: true }; let joined = false;
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
let best = store.get(), splits = [], S, rig, audio = new Audio(), mode = 'load', view = 0, manual = false;

// ---------- the ticket, printed from the real mountain ----------
const pathPts = (x0, y0, w, h) => { let d = ''; for (let i = 0; i <= 90; i++) { const z = W.FINISH * i / 90; d += `${i ? 'L' : 'M'}${(x0 + w / 2 - W.centre(z) / 95 * w / 2).toFixed(1)} ${(y0 + h * i / 90).toFixed(1)}`; } return d; };
const mapXY = (g, x0, y0, w, h) => [x0 + w / 2 - g.x / 95 * w / 2, y0 + h * g.z / W.FINISH];
function printTicket() {
  let bars = '', x = 0; for (let i = 0; x < 300; i++) { const w = 1 + Math.round((W.gradeAt(i * 42) - .2) * 13); bars += `<rect x="${x}" width="${Math.max(1, w)}" height="44"/>`; x += Math.max(1, w) + 1.6 + (i % 3 === 0 ? 1.4 : 0); }
  $('#bars').innerHTML = bars;
  let c = ''; for (let k = 0; k < 9; k++) { let d = ''; for (let i = 0; i <= 40; i++) { const y = i * 6, n = W.noise(i / 9 + k * .15, k * .55 + 3) * 13; d += `${i ? 'L' : 'M'}${(k * 19 + n).toFixed(1)} ${y}`; } c += `<path d="${d}"/>`; }
  $('#contours').innerHTML = c; $('#run').setAttribute('d', pathPts(22, 8, 108, 224)); $('#run2').setAttribute('d', pathPts(22, 8, 108, 224));
  $('#tg').innerHTML = W.gates.map(g => { const [a, b] = mapXY(g, 22, 8, 108, 224); return `<circle cx="${a}" cy="${b}" r="1.7"/>`; }).join('');
  $('#fall').setAttribute('d', pathPts(8, 10, 44, 580)); $('#fallBack').setAttribute('d', pathPts(8, 10, 44, 580));
  $('#fg').innerHTML = W.gates.map(g => { const [a, b] = mapXY(g, 8, 10, 44, 580); return `<circle cx="${a}" cy="${b}" r="3.4" class="${g.red ? 'r' : 'b'}"/>`; }).join('');
  $('#gates').textContent = W.gates.length; $('#drop').textContent = Math.round(-W.base(W.FINISH)) + ' m'; $('#date').textContent = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  showBest(); printReef($);
}
const showBest = () => { $('#best').textContent = best ? fmt(best.t) : 'No time yet'; };
const ticket = $('#ticket'); let ang = 0, av = 0, push = 0, mx = null;
addEventListener('pointermove', e => { if (mx !== null) push += (e.clientX - mx) * .0022; mx = e.clientX; });
function swing(dt) {
  if (calm.matches) { ticket.style.rotate = '0deg'; return; } const drive = mode === 'play' ? -(surf && sport === 'surf' ? surf.sim : sim).lat * .016 : 0; av += (-34 * (ang - drive * 1.0) - 2.6 * av) * dt + push; push = 0; ang = clamp(ang + av * dt, -.5, .5); ticket.style.rotate = ang.toFixed(4) + 'rad';
}
function setMode(m) {
  mode = m; body.dataset.mode = m; $('#say').replaceChildren(); const play = m === 'play'; $('#card').inert = play; $('#hud').setAttribute('aria-hidden', String(!play));
  $('#sport').disabled = m === 'play'; $('#go').hidden = m !== 'menu'; $('#resume').hidden = m !== 'pause'; $('#again').hidden = !(m === 'pause' || m === 'end');
  $('#stamp').hidden = m !== 'end'; if (!play) setTimeout(() => $(m === 'menu' ? '#go' : m === 'pause' ? '#resume' : '#again').focus({ preventScroll: true }), 60);
}
function say(t, kind = '', ms = 1500) { const e = document.createElement('div'); e.className = 'tag ' + kind; e.textContent = t; $('#say').replaceChildren(e); clearTimeout(say.t); say.t = setTimeout(() => e.remove(), ms); }
let sport = 'ski', surf = null;
function ride() { if (sport === 'surf') { if (!manual) audio.start(); surf.ride(); return setMode('play'); } sim.reset(); pal.reset(); them.snap = me.snap = true; duel(); splits = []; S.clearTracks(); for (const c of $('#fg').children) c.classList.remove('ok', 'no'); $('#delta').textContent = ''; $('#delta').className = ''; if (!manual) audio.start(); setMode('play'); count = 3; countT = 0; endT = 0; camSnap = true; say('3'); audio.tone(520, .12, .25); }
let count = 0, countT = 0, endT = 0, camSnap = true;
$('#go').onclick = $('#again').onclick = ride; $('#resume').onclick = () => { setMode('play'); audio.c && audio.c.resume(); };
const mute = () => { const m = audio.on; audio.mute(m); $('#snd').textContent = m ? 'Sound off' : 'Sound on'; $('#snd').setAttribute('aria-pressed', String(!m)); }; $('#snd').onclick = mute;
const pause = () => { if (mode === 'play') { setMode('pause'); audio.c && audio.c.suspend(); } };

// ---------- input ----------
const keys = {}, map = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 't', KeyW: 't', ArrowDown: 'b', KeyS: 'b', Space: 'j', ShiftLeft: 'g', ShiftRight: 'g' };
addEventListener('keydown', e => { if (map[e.code] && mode === 'play') { keys[map[e.code]] = true; e.preventDefault(); } if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') mode === 'play' ? pause() : mode === 'pause' && $('#resume').click(); if (e.code === 'KeyR' && (mode === 'play' || mode === 'pause' || mode === 'end')) ride(); if (e.code === 'KeyC') { if (sport === 'surf') surf.toggle(); else { view = (view + 1) % 2; camSnap = true; } } if (e.code === 'KeyM') mute(); });
addEventListener('keyup', e => { if (map[e.code]) keys[map[e.code]] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; pause(); });
const input = () => ({ steer: (keys.r ? 1 : 0) - (keys.l ? 1 : 0), tuck: keys.t, brake: keys.b && !keys.j, jump: keys.j, push: keys.t, flip: keys.b ? 1 : keys.t ? -1 : 0, grab: keys.g });

// ---------- frame ----------
let V3, up, fwd, camP, camL, fov = 60, camRoll = 0, acc = 0, clock = 0, shake = 0, wipe = 0, orbit = null, body3;
function events() {
  for (const { type, v } of sim.events) {
    if (type === 'gate' || type === 'miss') {
      splits[v] = sim.time; $('#fg').children[v].classList.add(type === 'gate' ? 'ok' : 'no'); audio.tone(type === 'gate' ? 880 : 190, .16, type === 'gate' ? .14 : .3); if (type === 'miss') say(`Missed gate, ${MISS} seconds added`, 'bad');
      if (best && best.s[v] !== undefined) { const d = +(sim.time - best.s[v]).toFixed(2); $('#delta').textContent = (d < 0 ? '\u2212' : '+') + Math.abs(d).toFixed(2); $('#delta').className = d > 0 ? 'slow' : d < 0 ? 'fast' : ''; }
    } else if (type === 'land') { if (v.vn > 2.5) { audio.hit(110, .35, .9, 'lowpass'); audio.hit(1800, .3, .3); shake = Math.min(1, v.vn / 9); for (let i = 0; i < 60; i++) snow(1.4, .30); } if (v.name) say(`${v.name}, +${v.points.toLocaleString('en')}`); else if (v.t > .9) say(`${v.t.toFixed(1)} seconds of air`); }
    else if (type === 'crash') { audio.hit(160, .7, 1.2, 'lowpass'); audio.hit(1200, .8, .5); shake = 1; say('Fall', 'bad'); for (let i = 0; i < 160; i++) snow(2.2, .4); }
    else if (type === 'up') { camSnap = me.snap = true; endTrack(me); }
    else if (type === 'finish') finish(v);
  }
  sim.events.length = 0;
}
// ---------- the second player ----------
function palEvents() {
  const s = pal.sim; for (const { type, v } of s.events) {
    pal.seen(type); if (type === 'crash') { say('Claude fell', 'pal'); for (let i = 0; i < 120; i++) snow(2.2, .4, s); } else if (type === 'land' && v.vn > 2.5) { for (let i = 0; i < 40; i++) snow(1.4, .3, s); if (v.name) say(`Claude: ${v.name}, +${v.points.toLocaleString('en')}`, 'pal'); } else if (type === 'up') { them.snap = true; endTrack(them); for (let i = 0; i < 160; i++) snow(1.2, .8, s); } else if (type === 'finish') duel();
  } s.events.length = 0;
}
function duel() {
  const a = sim.state === 'done', b = pal.sim.state === 'done', d = Math.abs(sim.time - pal.sim.time).toFixed(2); $('#duel').hidden = !joined;
  $('#duel').textContent = !a ? '' : !b ? 'Claude is still on the course' : d === '0.00' ? 'Dead heat with Claude' : `${sim.time < pal.sim.time ? 'You beat Claude' : 'Claude beat you'} by ${d} s (${fmt(pal.sim.time)})`;
}
function chat(t) { $('#chat').textContent = t; $('#chat').hidden = !t; clearTimeout(chat.t); chat.t = setTimeout(() => $('#chat').hidden = true, 6000); }
function join(on) { joined = on; S.partner.visible = on; $('#gap').hidden = !on; if (mode !== 'play') { pal.reset(); them.snap = true; } duel(); }
/** What Claude calls from outside the page. */
window.partner = { join(plan = []) { if (sport === 'surf') return { joined: false, reason: 'Claude can only ride along on the ski run. Pick Ski first.' }; pal.plan(plan); join(true); return this.look(); }, leave() { join(false); }, plan: l => pal.plan(l), drive: o => pal.drive(o), say: chat, look: () => sport === 'surf' ? { mode, sport, joined, me: { state: surf.sim.state, m: Math.round(surf.W.zb), kmh: Math.round(surf.sim.speed * KM), time: +surf.sim.t.toFixed(2), left: +surf.sim.left.toFixed(1), dist: Math.round(surf.sim.dist), hits: surf.sim.hits, missed: surf.sim.miss, x: +surf.sim.x.toFixed(1), falls: surf.sim.falls, air: surf.sim.air, barrel: surf.sim.inTube }, nextBuoys: [0, 1, 2].map(k => { const q = buoyAt(surf.sim.next + k); return { m: Math.round(q.z - surf.sim.z), x: +q.x.toFixed(1), pass: q.over ? 'above' : 'below' }; }) } : { mode, sport, joined, ...pal.look(sim) } };
function finish(t) {
  duel();
  const nb = !best || t < best.t; $('#stampT').textContent = fmt(t); const miss = sim.res.filter(r => r < 0).length; $('#stampN').textContent = nb ? 'New best' : `${(t - best.t).toFixed(2)} s off your best`;
  $('#res').textContent = `${miss ? `${miss} missed, +${miss * MISS} s` : 'Clean run'}. Style ${sim.style.toLocaleString('en')}. Top speed ${Math.round(sim.top * KM)} km/h${sim.falls ? `, ${sim.falls} ${sim.falls > 1 ? 'falls' : 'fall'}` : ''}.`;
  if (nb) { best = { t, s: [...splits] }; store.set(best); showBest(); } audio.tone(660, .25, .25); setTimeout(() => audio.tone(990, .5, .25), 160); endT = 2.6;
}
const R = () => Math.random() - .5;
function snow(pow, a, sim = me.sim) { const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw), o = R() * .7, l = R() * 1.6; S.puff(sim.x + c * o + s * l, sim.y + .05, sim.z - s * o + c * l, sim.vx * .45 + R() * 3.2 * pow, Math.random() * 2.6 * pow, sim.vz * .45 + R() * 3.2 * pow, .10 + Math.random() * .30, a * Math.random(), .5 + Math.random() * .9); }
function spray(dt, sim = me.sim) {
  if (sim.air || sim.state === 'ready' || sim.speed < 2) return; const v = sim.speed, k = Math.min(1, Math.abs(sim.lat) / 22) * .9 + Math.min(1, Math.abs(sim.skid) * 2.2) + sim.brake * 1.2 + sim.off * .8 + (sim.state === 'crash' ? .45 : 0), n = Math.min(sim.brake > .5 ? 38 : 26, (k * v * 1.5 + v * .05) * dt * 26), sd = Math.sign(sim.edge) || 1, c = Math.cos(sim.yaw), s = Math.sin(sim.yaw);
  for (let i = 0; i < n || Math.random() < n - i; i++) { if (i > 40) break; const l = -.75 + Math.random() * 1.2, o = sd * (.12 + Math.random() * .16), stop = sim.brake > .5 || sim.state === 'crash', out = stop ? (Math.random() - .5) * (3 + v * .55) : sd * (.6 + Math.random() * 2.6) * k * (.5 + v * .06), f = stop ? .95 + Math.random() * .85 : .42 + Math.random() * .3;   // a hockey stop throws a fan ahead of the skis
    S.puff(sim.x + c * o + s * l, sim.y + .04, sim.z - s * o + c * l, sim.vx * f + c * out + R(), .4 + Math.random() * (.8 + v * (sim.state === 'crash' ? .10 : stop ? .22 : .058)) * (stop ? Math.min(1, k) : k), sim.vz * f - s * out + R(), .05 + (stop ? Math.random() ** 2.2 * .55 : Math.random() * .27), (stop ? .62 : .30) + (stop ? .38 : .45) * Math.random(), (stop ? .5 : .30) + Math.random() * .75); }
}
const NIL = { x: 0, z: 0, rx: 0, rz: 0, w: 1e-6, up: -9 };
function endTrack({ track: t }) { for (const i of [0, 1]) { const p = t[i]; if (p) S.track(p, { ...p, x: p.x - p.rz * .7, z: p.z + p.rx * .7, w: .02 }); t[i] = null; } }   // where the body stopped, the trough closes
function trackSkis(who = me) {
  const { sim, track: prevTrack } = who;
  const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw); const w = .036 + Math.abs(Math.sin(sim.skid)) * .42 + sim.brake * .5 + Math.abs(sim.edge) * .02 + (sim.state === 'crash' ? .5 : 0), one = clamp((w - .10) / .08, 0, 1);   // sideways skis sweep one shared band, not two
  for (const i of [0, 1]) { const o = (i ? -.155 : .155) * (1 - one); if (i && one === 1 || sim.air || sim.state === 'ready') { if (prevTrack[i]) S.track(NIL, { ...NIL }, i + (who === me ? 0 : 2)); prevTrack[i] = null; continue; }
    const d = Math.atan2(sim.vx, sim.vz), e = { x: sim.x + c * o - s * .3, z: sim.z - s * o - c * .3, rx: Math.cos(d), rz: -Math.sin(d), w: Math.min(.6, w, (prevTrack[i]?.w ?? .036) + .09), up: .008 + .035 * one }, p = prevTrack[i];
    if (!p) prevTrack[i] = e; else if (Math.hypot(e.x - p.x, e.z - p.z) > .3) { S.track(p, e); prevTrack[i] = e; }
    const l = prevTrack[i]; S.track(l, { ...e, x: e.x + s * .42, z: e.z + c * .42, w: e.w * .72 }, i + (who === me ? 0 : 2)); }   // the newest stretch is redrawn each frame, right up to the boots
}
function pose(dt, w = me) {
  const T = S.THREE, { sim, g, rig, q: rootQ } = w; g.position.set(sim.x, sim.y + .010, sim.z); const n = V3.set(...sim.n).lerp(up.set(0, 1, 0), sim.air ? .55 : 0).normalize(), crash = sim.state === 'crash', hd = sim.yaw + (crash ? 0 : sim.side * sim.brake * 1.12 * Math.min(1, sim.speed / 5));
  const f = new T.Vector3(Math.sin(hd), 0, Math.cos(hd)); f.addScaledVector(n, -f.dot(n)).normalize(); const x = new T.Vector3().crossVectors(n, f), q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, n, f)), ax = (a, r) => new T.Quaternion().setFromAxisAngle(a, r);
  rootQ.slerp(q, w.snap ? 1 : 1 - Math.exp(-(sim.air ? 7 : 20) * dt)); g.quaternion.copy(rootQ);
  if (sim.flip) { const c = new T.Vector3(0, .78, 0).applyQuaternion(rootQ); g.position.add(c); g.quaternion.multiply(ax(new T.Vector3(1, 0, 0), -sim.flip)); g.position.sub(new T.Vector3(0, .78, 0).applyQuaternion(g.quaternion)); }   // flips turn about the hips
  rig.fp = w === me && view === 1 && mode === 'play'; rig.update(dt, sim); w.wind.value = calm.matches ? 0 : clamp((sim.speed - 4) / 24, 0, 1.2); g.updateMatrixWorld(true); w.snap = false;
}
function camera(dt) {
  if (sim.state !== 'done' && mode !== 'end') orbit = null;   // the finish cuts to a slow circle that starts at the racer's face
  const T = S.THREE, c = S.cam, v = sim.speed, d = v > 1 ? Math.atan2(sim.vx, sim.vz) : sim.yaw; let want, look, f, r = 0; shake *= Math.exp(-5 * dt);
  if (manual && manual.cam) { const m = manual.cam; c.position.set(sim.x + m[0], sim.y + m[1], sim.z + m[2]); c.up.set(0, 1, 0); c.lookAt(sim.x + (m[3] || 0), sim.y + (m[4] ?? 1), sim.z + (m[5] || 0)); c.fov = m[6] || 45; c.updateProjectionMatrix(); return; }
  if (mode === 'menu' || mode === 'load') { const a = calm.matches ? .4 : .4 + .10 * Math.sin(clock * .12), wide = innerWidth > 800; want = new T.Vector3(sim.x - Math.sin(a) * 3.1 - .3, sim.y + 1.12, sim.z - Math.cos(a) * 3.5); look = new T.Vector3(sim.x + (wide ? 1.5 : 0), sim.y + 1.02, sim.z + 1.2); f = 48; c.position.copy(want); camP.copy(want); camL.copy(look); }
  else if (mode === 'end' || sim.state === 'done' && sim.z > W.FINISH + 10) { orbit ??= (camSnap = true, clock); const a = .60 + (clock - orbit) * .10; want = new T.Vector3(sim.x + Math.sin(a) * 4.6, sim.y + 1.5, sim.z + Math.cos(a) * 4.6); look = new T.Vector3(sim.x, sim.y + .72, sim.z); f = 48; }
  else if (view === 1 && sim.state !== 'crash') { const h = rig.world('head'); want = h.add(new T.Vector3(Math.sin(sim.yaw) * .15, .07, Math.cos(sim.yaw) * .15)); const sl = (W.height(sim.x + Math.sin(d) * 12, sim.z + Math.cos(d) * 12) - sim.y) / 12; look = want.clone().add(new T.Vector3(Math.sin(sim.yaw * .5 + d * .5) * 10, sl * 9 - 2.5, Math.cos(sim.yaw * .5 + d * .5) * 10)); f = 84 + v * .22; r = -sim.edge * .42; c.position.copy(want); camP.copy(want); }
  else { const back = 3.05 + v * .022, ax = sim.x - Math.sin(d) * back, az = sim.z - Math.cos(d) * back, sl = sim.air ? sim.vy / Math.max(8, v) * .6 - .1 : (W.height(sim.x + Math.sin(d) * 10, sim.z + Math.cos(d) * 10) - sim.y) / 10; want = new T.Vector3(ax, Math.max(sim.y + 1.55 - sl * back * .62, W.height(ax, az) + .9), az); look = new T.Vector3(sim.x + Math.sin(d) * 7, sim.y + .72 + sl * 7, sim.z + Math.cos(d) * 7); f = 57 + clamp((v - 8) * .75, 0, 16); r = -sim.edge * .085; }
  const k = camSnap ? 1 : 1 - Math.exp(-9 * dt); if (camSnap) { camP.copy(want); camL.copy(look); } else { camP.x += sim.vx * dt * (mode === 'play' || mode === 'end' ? 1 : 0); camP.y += sim.vy * dt * (mode === 'play' || mode === 'end' ? 1 : 0); camP.z += sim.vz * dt * (mode === 'play' || mode === 'end' ? 1 : 0); camP.lerp(want, k); camL.x += (look.x - camL.x) * Math.min(1, k * 2.4); camL.y += (look.y - camL.y) * Math.min(1, k * 2.4); camL.z += (look.z - camL.z) * Math.min(1, k * 2.4); }
  if (view === 1 && mode === 'play' && sim.state !== 'crash' && sim.state !== 'done') camP.copy(want);   // the goggles stay on the head
  camSnap = false; camRoll += ((calm.matches ? 0 : r) - camRoll) * (1 - Math.exp(-7 * dt)); fov += (f - fov) * (1 - Math.exp(-4 * dt)); c.position.copy(camP); c.position.y = Math.max(c.position.y, W.height(camP.x, camP.z) + .45); if (!calm.matches) { const j = shake * .10 + Math.max(0, v - 18) * .0007; c.position.x += R() * j; c.position.y += R() * j; }
  c.up.set(0, 1, 0); c.lookAt(camL); c.rotateZ(camRoll); if (Math.abs(c.fov - fov) > .02) { c.fov = fov; c.updateProjectionMatrix(); }
  wipe = sim.state === 'crash' && mode === 'play' ? W.sstep(1.95, 2.36, sim.crashT) : Math.max(0, wipe - dt * 1.7); S.grade.uniforms.uW.value = wipe;   // a cloud of powder covers the jump from lying down to being back on skis
  S.grade.uniforms.uB.value = calm.matches || mode !== 'play' ? 0 : clamp((v - 14) * .0035, 0, .055);
}
let shown = -1, bend = 0;
function hud(dt) {
  const k = Math.round(sim.speed * KM); if (k !== shown) { $('#kmh').textContent = shown = k; } $('#time').textContent = fmt(sim.time); $('#count').textContent = `${sim.res.filter(r => r > 0).length} of ${W.gates.length}`; $('#style').textContent = sim.style.toLocaleString('en');
  bend += (clamp(-sim.lat * 1.15, -26, 26) - bend) * (1 - Math.exp(-10 * dt)); const tilt = calm.matches ? 0 : sim.edge * 15; $('#blade').style.rotate = tilt.toFixed(2) + 'deg'; const b = Math.abs(bend) + 3 * sim.squash * 6;
  $('#ski').setAttribute('d', `M14 ${20 - b * .1}Q22 ${27 + b * .2} 44 ${30}Q190 ${30 + b * 1.1} 340 30Q352 30 358 25L359 30Q352 38 340 38Q190 ${36 + b * 1.1} 44 38Q18 36 14 ${20 - b * .1}Z`);
  const u = clamp(sim.z / W.FINISH, 0, 1), [x, y] = mapXY({ x: W.centre(u * W.FINISH), z: u * W.FINISH }, 8, 10, 44, 580); $('#me').setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); $('#fall').style.strokeDashoffset = 1 - u; if (joined) { const g = Math.round(pal.sim.z - sim.z); $('#gap').textContent = `Claude ${g ? `${Math.abs(g)} m ${g > 0 ? 'ahead' : 'behind'}` : 'level'}`; const w = clamp(pal.sim.z, 0, W.FINISH), [a, b] = mapXY({ x: W.centre(w), z: w }, 8, 10, 44, 580); $('#pal').setAttribute('transform', `translate(${a.toFixed(1)} ${b.toFixed(1)})`); } $('#pal').style.display = joined ? '' : 'none';
  $('#left').textContent = Math.max(0, Math.round(W.FINISH - sim.z)) + ' m';
}
function knock(s) { let h = false; for (const p of S.pairs) if (Math.abs(p.z - s.z) < .35 && Math.abs(p.x - s.x) < .78 && !s.air && Math.abs(p.a) < .3) { p.v = 9; h = true; } return h; }
function advance(dt, inp) {
  clock += dt; if (sport === 'surf') { surf.advance(dt, inp, mode, manual); if (mode === 'play' || mode === 'end') audio.water(surf.sim, clock); return swing(dt); }
  if (mode === 'play') {
    if (count > 0) { countT += dt; if (countT >= .8) { countT = 0; count--; if (count) { say(String(count)); audio.tone(520, .12, .25); } else { sim.start(); if (joined) pal.sim.start(); say('Go'); audio.tone(1040, .4, .3); } } }
    acc += dt; while (acc >= DT) { acc -= DT; sim.step(inp()); if (joined) { pal.sim.step(pal.input()); knock(pal.sim); } if (knock(sim)) { audio.hit(1500, .12, .7); audio.hit(500, .2, .5); shake = .5; } }
    events(); if (endT > 0 && (endT -= dt) <= 0) setMode('end'); spray(dt); trackSkis(); audio.update(sim, clock);
  } else if (mode === 'end' && joined) { acc += dt; while (acc >= DT) { acc -= DT; pal.sim.step(pal.input()); } }
  if (joined) { palEvents(); if (mode === 'play' || mode === 'end') { spray(dt, pal.sim); trackSkis(them); } pose(dt, them); }
  pose(dt); camera(dt); hud(dt); swing(dt);
}
const lead = () => fwd.set(Math.sin(sim.yaw), 0, Math.cos(sim.yaw)).multiplyScalar(mode === 'end' || sim.state === 'done' ? .1 : 1); // shadow focus leads the skier
const centre = () => sport === 'surf' ? surf.root.position : S.skier.position;
let dirty = false; addEventListener('resize', () => dirty = true);
let prev = 0, slow = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame); if (manual) return; const dt = Math.min(.05, (t - prev) / 1000 || .016), raw = t - prev; prev = t; if (mode === 'pause') { swing(dt); if (dirty) { dirty = false; S.render(0, centre(), lead()); } return; } advance(dt, input); S.render(dt, centre(), lead());
  // shortcut: resolution only steps down, never back up; add recovery if players report blur after a brief stall
  if (raw < 200) { frames++; slow += raw; } if (frames >= 90) { if (slow / frames > 22 && S.ratio > .7) S.resize(Math.max(.7, S.ratio * .82)); frames = slow = 0; }
}
const frames2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
async function pick(name) {
  if (name === sport) return; const from = sport, was = mode; if (joined) join(false);
  if (name === 'surf' && !surf) {   // the sea is built the first time somebody asks for it
    mode = body.dataset.mode = 'load'; body.dataset.sport = 'surf'; $('#loadT').textContent = 'Waiting for a set'; $('#load').style.setProperty('--p', .15); await frames2();
    try { S.sport(true); $('#load').style.setProperty('--p', .4); await frames2(); surf = await createSurf({ S, $, say, audio, setMode, calm }); }
    catch (e) { console.error(e); S.sport(false); body.dataset.sport = from; $('#sport [value=ski]').checked = true; setMode(was); say('The wave did not finish loading. Reload the page to try again.', 'bad'); return; }
  } else S.sport(name === 'surf');
  sport = body.dataset.sport = name; $(`#sport [value=${name}]`).checked = true; if (surf) { surf.home(); surf.snapCam(); } sim.reset(); me.snap = camSnap = true; S.clearTracks(); count = endT = 0; S.grade.uniforms.uW.value = S.grade.uniforms.uU.value = S.grade.uniforms.uB.value = 0; if (audio.c) audio.c.suspend(); mode = 'menu'; advance(.016, input); S.render(.016, centre(), lead()); setMode('menu');
}
$('#sport').onchange = e => pick(e.target.value);
(async () => {
  printTicket(); $('#card').inert = true;
  try { S = await createScene($('#view'), (p, t) => { $('#load').style.setProperty('--p', p); $('#loadT').textContent = t; }); }
  catch (e) { console.error(e); $('#loadT').textContent = document.createElement('canvas').getContext('webgl2') ? 'The mountain did not finish loading. Reload the page to try again.' : 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.'; body.dataset.mode = 'error'; return; }
  const T = S.THREE; V3 = new T.Vector3(); up = new T.Vector3(); fwd = new T.Vector3(0, 0, 1); camP = new T.Vector3(); camL = new T.Vector3(); S.scene.add(S.skier); for (const [w, g] of [[me, S.skier], [them, S.partner]]) { w.g = g; w.wind = S.wind[w === me ? 0 : 1]; w.q = new T.Quaternion(); w.rig = new Rig(g); } rig = me.rig;
  advance(.016, input); S.render(.016, S.skier.position, fwd); $('#load').style.setProperty('--p', 1); setMode('menu'); requestAnimationFrame(frame);
  // Debug hook: __fl.play(seconds) runs the autopilot without real time passing.
  window.__fl = { sim, S, W, audio, get surf() { return surf; }, pick, get mode() { return mode; }, ride, setMode, view: v => { view = v; camSnap = true; }, manual: v => { manual = v; prev = performance.now(); }, play(sec, inp) { manual = manual || {}; for (let t = 0; t < sec; t += 1 / 60) advance(1 / 60, inp || (() => sport === 'surf' ? surf.surfer(surf.sim) : pilot(sim))); this.draw(); return { z: sim.z | 0, kmh: Math.round(sim.speed * KM), state: sim.state, t: sim.time.toFixed(2), next: sim.next }; }, until(ok, max = 140) { manual = manual || {}; let t = 0; for (; t < max && !ok(surf && surf.sim, mode); t += 1 / 60) advance(1 / 60, () => sport === 'surf' ? surf.surfer(surf.sim) : pilot(sim)); this.draw(); return +t.toFixed(2); }, stepOnly(dt) { manual = manual || {}; advance(dt, () => sport === 'surf' ? surf.surfer(surf.sim) : pilot(sim)); }, draw() { S.render(1 / 60, centre(), lead()); return S.renderer.info.render; } };
})();
