// The surfing half of the game: one ride on one wave, against a clock that buoys and tricks keep feeding. main.js hands over the frame while this sport is picked.
import * as THREE from 'three';
import { Surf, surfer, DT } from './physics.js';
import { SurfRig } from './rig.js';
import { sst, tubeAt, buoyAt } from './wave.js'; import { createBuoys } from './buoys.js';
import { SUN } from '../scene.js'; import surferGLB from '../../assets/surfer.glb'; import boardGLB from '../../assets/board.glb';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), R = () => Math.random() - .5, KM = 3.6;
const store = { get() { try { return +localStorage.getItem('fall-line-surf-m') || 0; } catch { return 0; } }, set(v) { try { localStorage.setItem('fall-line-surf-m', v); } catch { /* private mode: kept for this visit only */ } } };
const m = v => Math.round(v).toLocaleString('en') + ' m', MAP = 760, AHEAD = 170;   // metres shown on the ticket and on the strip beside the ride
let best = store.get();
const showBest = $ => { $('#wbest').textContent = best ? m(best) : 'None yet'; }, wob = z => 9 * Math.sin(z / 95) + 4 * Math.sin(z / 37 + 1);
const tubes = (a, b) => { const o = []; for (let k = 0; ; k++) { const [z, w] = tubeAt(k); if (z - w * .75 > b) return o; if (z + w * .75 > a) o.push([Math.max(a, z - w * .75), Math.min(b, z + w * .75)]); } }, buoys = (a, b) => { const o = []; for (let i = 0; ; i++) { const q = buoyAt(i); if (q.z > b) return o; if (q.z > a) o.push(q); } }, cone = up => up ? 'M-10 8H10L0 -9Z' : 'M-10 -8H10L0 9Z';
/** The first stretch of the break seen from above, for the ticket: the curl's path, widened where it throws, running off the paper. */
export function printReef($) {
  const line = (x0, k, a = 0, b = MAP * 1.1) => { let d = ''; for (let i = 0; i <= 60; i++) { const z = a + (b - a) * i / 60; d += `${i ? 'L' : 'M'}${(x0 + wob(z) * k).toFixed(1)} ${(8 + 232 * z / MAP).toFixed(1)}`; } return d; };
  let c = ''; for (let i = 0; i < 9; i++) c += `<path d="${line(6 + i * 18, .5 + i * .17, -100)}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".8"/>`;
  $('#reef').innerHTML = c + `<path d="${line(76, 1.5)}" fill="none" stroke="#fff" stroke-width="5"/>` + tubes(0, MAP * 1.1).map(([a, b]) => `<path d="${line(76, 1.5, a, b)}" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"/><path d="${line(76, 1.5, a, b)}" fill="none" stroke="var(--y)" stroke-width="11" stroke-linecap="round"/>`).join('') + buoys(0, MAP).map(q => `<path fill="${q.over ? 'var(--over)' : 'var(--under)'}" stroke="#fff" stroke-width="1.6" transform="translate(${(76 + wob(q.z) * 1.5 + (q.over ? -15 : 15)).toFixed(1)} ${(8 + 232 * q.z / MAP).toFixed(1)})scale(.6)" d="${cone(q.over)}"/>`).join('');
  $('#wline svg').innerHTML = '<path class="b"/><path class="p"/>' + '<path class="t"/><path class="u"/>'.repeat(3) + '<path class="c"/>'.repeat(9) + '<path class="m" d="M-11 -9L11 -9L0 9Z"/>'; showBest($);
}
export async function createSurf({ S, $, say, audio, setMode, calm }) {
  const model = await loadRider(S);
  const sim = new Surf(), W = sim.wave, sea = S.sea, root = model.root, rig = new SurfRig(root, model.foot), rq = new THREE.Quaternion(), board = model.board; const marks = createBuoys(THREE); sea.group.add(root, board, marks.group);
  let acc = 0, clock = 0, count = 0, countT = 0, endT = 0, flash = 0, told = 0, tick = 10, snap = true, camSnap = true, view = 0, shake = 0, fov = 58, roll = 0, wipe = 0, orbit = null, inside = 0; const camP = new THREE.Vector3(), camL = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), eye = new THREE.Vector3(), head = up.clone();
  const mist = (x, y, z, vx, vy, vz, size, a, t) => S.puff(x, y, z, vx, vy, vz, size, a, t);
  const splash = (n, pow) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = (1 + 3.4 * Math.random()) * pow; sea.fan.drop(sim.x + Math.cos(a) * .3, sim.y + .05, sim.z + Math.sin(a) * .5, sim.vx * .4 + Math.cos(a) * q, 1 + Math.random() * 4.6 * pow, sim.vz * .6 + Math.sin(a) * q, .0025 + .008 * Math.random() ** 3, .8, .5 + Math.random() * .7); if (i % 9 === 0) mist(sim.x + R(), sim.y + .1, sim.z + R(), sim.vx * .4 + R() * 3, 1 + Math.random() * 2 * pow, sim.vz * .6 + R() * 3, .15 + Math.random() * .3, .22, .5 + Math.random() * .6); } };
  function ride() { sim.reset(); sea.cut(); snap = camSnap = true; count = 3; countT = acc = endT = flash = told = 0; tick = 10; $('#gain').textContent = ''; say('3'); audio.tone(520, .12, .25); }
  function events() {
    for (const { type, v } of sim.events.splice(0)) {
      if (type === 'move') { say(`${v.name}, +${v.points.toLocaleString('en')}`, '', 1000); gain(v.add); audio.tone(660 + 110 * v.combo, .16, .14); } else if (type === 'launch') { splash(320, 1.1); audio.hit(1600, .35, .4); } else if (type === 'land') { splash(380, .9); shake = Math.min(1, v.vn / 10); audio.hit(140, .4, .8, 'lowpass'); audio.hit(1500, .4, .3); }
      else if (type === 'crash') { say(v, 'bad'); splash(700, 1.5); shake = 1; audio.hit(90, 1.2, 1.2, 'lowpass'); audio.hit(900, 1.1, .6); } else if (type === 'up') { snap = camSnap = true; sea.cut(); } else if (type === 'buoy') { gain(v.add); audio.buoy(v.ok); if (!v.ok) say(`Missed, ${v.add} s`.replace('-', '\u2212'), 'bad'); } else if (type === 'last') say('10 seconds left', 'bad');
      else if (type === 'finish') { endT = 2.6; audio.over(v > best); result(v); }
    }
  }
  function gain(s) { if (!s) return; flash = 1.6; const e = $('#gain'); e.textContent = (s > 0 ? '+' : '\u2212') + Math.abs(s).toFixed(1) + ' s'; e.className = s > 0 ? 'fast' : 'slow'; }
  function result(v) {
    v = Math.round(v); const nb = v > best, tubes = sim.tubes, seen = sim.hits + sim.miss; $('#stampT').textContent = m(v); $('#stampN').textContent = nb ? 'New best' : v === best ? 'Level with your best' : `${m(best - v)} off your best`; $('#duel').hidden = true;
    $('#res').textContent = `${seen ? `${sim.hits} of ${seen} buoys. ` : ''}${tubes ? `${tubes} ${tubes > 1 ? 'barrels' : 'barrel'}, longest ${sim.tubeBest.toFixed(1)} s. ` : ''}${sim.bestMove ? `Best move: ${sim.bestMove.name.toLowerCase()}. ` : ''}Top speed ${Math.round(sim.top * KM)} km/h${sim.falls ? `, ${sim.falls} ${sim.falls > 1 ? 'falls' : 'fall'}` : ''}.`; if (nb) { best = v; store.set(v); showBest($); }
  }
  let shownK = -1, shownM = '', stripT = 0; const strip = [...$('#wline svg').children];
  function hud(dt) {
    const k = sim.state === 'ready' ? 0 : Math.round(sim.speed * KM); if (k !== shownK) $('#kmh').textContent = shownK = k; const left = Math.max(0, sim.left), n = `${left.toFixed(1)}|${sim.dist | 0}|${sim.combo}|${sim.style}`;
    if (n !== shownM) { shownM = n; $('#clock').textContent = left.toFixed(1); $('#clock').className = left < 10 ? 'slow' : ''; $('#dist').textContent = m(sim.dist); $('#pts').textContent = sim.style.toLocaleString('en') + (sim.combo > 1 && sim.comboT > 0 ? ' \u00d7' + sim.combo : ''); $('#wline>span').textContent = m(sim.dist); }
    if (flash > 0 && (flash -= dt) <= 0) $('#gain').textContent = ''; $('#blade').style.rotate = (calm.matches ? 0 : sim.edge * 13).toFixed(2) + 'deg'; if ((stripT -= dt) > 0) return; stripT = .05;
    // the strip scrolls: the rider stays near the top and the water ahead comes up to meet the mark
    const z0 = sim.z - 22, Y = z => 10 + 580 * (z - z0) / AHEAD, line = (a, b) => { let d = ''; for (let i = 0; i <= 16; i++) { const z = a + (b - a) * i / 16; d += `${i ? 'L' : 'M'}${(30 + wob(z)).toFixed(1)} ${Y(z).toFixed(1)}`; } return d; }, z1 = z0 + AHEAD, T = tubes(z0, z1), B = buoys(z0, z1);
    strip[0].setAttribute('d', line(z0, z1)); strip[1].setAttribute('d', line(z0, z1)); for (let i = 0; i < 3; i++) for (const e of [2, 3]) strip[i * 2 + e].setAttribute('d', T[i] ? line(...T[i]) : '');
    for (let i = 0; i < 9; i++) { const q = B[i], e = strip[8 + i]; e.setAttribute('d', q ? cone(q.over) : ''); if (q) { e.setAttribute('class', q.over ? 'c over' : 'c under'); e.setAttribute('transform', `translate(${(30 + wob(q.z) + (q.over ? -17 : 17)).toFixed(1)} ${Y(q.z).toFixed(1)})`); } } strip[17].setAttribute('transform', `translate(${(30 + wob(sim.z)).toFixed(1)} ${Y(sim.z).toFixed(1)})`);
  }
  /** Water thrown by the rail: a sheet from the outside edge, with loose drops torn off it. */
  function spray(dt) {
    const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw), n = W.normal(sim.x, sim.z, []), wet = !sim.inTube && !sim.air && (sim.state === 'run' || sim.state === 'done'), k = wet ? clamp((Math.abs(sim.lat) - 3) / 13, 0, 1.25) * clamp((sim.rel - 3) / 6, 0, 1.3) + sim.brake * .45 * clamp(sim.rel / 9, 0, 1) : 0, sd = -(Math.sign(sim.edge) || 1), side = [c * sd, 0, -s * sd], dn = side[0] * n[0] + side[2] * n[2], l = -.42, tl = Math.hypot(side[0] - n[0] * dn, n[1] * dn, side[2] - n[2] * dn) || 1, o = .20 / tl; let f = null;   // 20 cm along the water, not along the horizon: on a steep face those are far apart

    if (k > .10) { const x = sim.x + (side[0] - n[0] * dn) * o + s * l, z = sim.z + (side[2] - n[2] * dn) * o + c * l, v = 1.6 + 5.2 * k; f = { x, y: W.height(x, z) + .01, z, vx: side[0] * v * .72 + (sim.vx - W.flow(x, z)) * .30 + n[0] * v * .45, vy: v * (.62 - dn * .35), vz: side[2] * v * .72 + sim.vz * .42 + n[2] * v * .3, k: .35 + k }; }
    sea.fan.step(dt, W, f); if (f) for (let m = 420 * k * dt; m > 0 && Math.random() < m; m--) { const q = .35 + Math.random() * .85, b = Math.random() ** 3; sea.fan.drop(f.x, f.y, f.z, f.vx * q + R() * 1.6, f.vy * q * 1.1 + R(), f.vz * q + R() * 1.6, .0025 + .007 * Math.random() ** 3 + .003 * b, .8, .5 + Math.random() * .6); }
  }
  /** A board is 1.8 m of stiff foam on curved water: it lies on nose and tail across a hollow, and on its middle over a hump. */
  function rest() { const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw), h = l => W.height(sim.x + s * l, sim.z + c * l), a = h(-.62), b = h(.55), slope = (b - a) / 1.17, y = Math.max(h(0), a + slope * .62, h(-.3) - slope * -.3, h(.28) - slope * .28); return { slope, y: y + .015 }; }
  function pose(dt) {
    root.position.set(sim.x, sim.y, sim.z); const crash = sim.state === 'crash', lie = sim.air || crash ? null : rest(), n = tmp.set(...W.normal(sim.x, sim.z, [])).lerp(up, sim.air ? .75 : 0).normalize(), f = new THREE.Vector3(Math.sin(sim.yaw), 0, Math.cos(sim.yaw)); if (sim.air) f.y = clamp(sim.vy * .07, -.5, .5); if (lie) { root.position.y = lie.y; f.y = lie.slope; f.normalize(); n.addScaledVector(f, -n.dot(f)).normalize(); } else f.addScaledVector(n, -f.dot(n)).normalize(); const x = new THREE.Vector3().crossVectors(n, f), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, f));
    rq.slerp(q, snap ? 1 : 1 - Math.exp(-(sim.air ? 8 : 18) * dt)); root.quaternion.copy(rq); if (sim.flip && !crash) { const c = new THREE.Vector3(0, .55, 0).applyQuaternion(rq); root.position.add(c); root.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -sim.flip)); root.position.sub(new THREE.Vector3(0, .55, 0).applyQuaternion(root.quaternion)); }
    rig.update(dt, sim); root.updateMatrixWorld(true); board.position.copy(rig.board.p).applyQuaternion(root.quaternion).add(root.position); board.quaternion.copy(root.quaternion).multiply(rig.board.q); board.updateMatrixWorld(true); model.light(W, root.position, snap ? 9 : dt); snap = false;
  }
  function camera(dt, mode, manual) {
    const fp = () => view === 1 && mode === 'play' && sim.state === 'run' && !(calm.matches && sim.air);   // with reduced motion, airs are watched from behind
    const c = S.cam, play = mode === 'play' || mode === 'end'; if (manual && manual.cam) { const m = manual.cam; c.position.set(sim.x + m[0], sim.y + m[1], sim.z + m[2]); c.up.set(0, 1, 0); c.lookAt(sim.x + (m[3] || 0), sim.y + (m[4] ?? 1), sim.z + (m[5] || 0)); c.fov = m[6] || 45; c.updateProjectionMatrix(); return; }
    shake *= Math.exp(-5 * dt); inside += ((sim.inTube ? 1 : 0) - inside) * (1 - Math.exp(-6 * dt)); if (mode !== 'end' && sim.state !== 'done') orbit = null; let want, look, f, r = 0;
    if (mode === 'menu') { const a = calm.matches ? 0 : .08 * Math.sin(clock * .2), wide = innerWidth > 800; want = new THREE.Vector3(sim.x - 6.2, Math.max(1.35, sim.y + .6), sim.z + 5.2 + a * 8); look = new THREE.Vector3(sim.x + .6, sim.y + 1.05, sim.z - (wide ? 2.6 : 0)); f = 46; camSnap = true; }
    else if (mode === 'end' || sim.state === 'done') { orbit ??= (camSnap = true, clock); const a = -.9 - (clock - orbit) * .10; want = new THREE.Vector3(sim.x + Math.sin(a) * 4.2, Math.max(sim.y, .2) + 1.3, sim.z + Math.cos(a) * 4.2); look = new THREE.Vector3(sim.x, sim.y + .9, sim.z); f = 48; }
    else if (fp()) { const h = rig.world('head'), y = Math.atan2(sim.vx - W.flow(sim.x, sim.z) * .5, Math.max(2, sim.vz)), q = root.quaternion, fly = sst(0, .25, sim.air ? sim.airT : 0); eye.set(Math.sin(y) * .16, .08, Math.cos(y) * .16).lerp(tmp.set(0, .10, .20).applyQuaternion(q), fly); want = h.add(eye); eye.set(Math.sin(y), -.30 + .90 * inside, Math.cos(y)).lerp(tmp.set(0, -.30, 1).applyQuaternion(q), fly); look = want.clone().addScaledVector(eye, 10); head.set(0, 1, 0).lerp(tmp.set(0, 1, 0).applyQuaternion(q), fly); f = 88; r = -sim.edge * .25 * (1 - fly); }   // in the air the view turns over with the surfer
    else { const v = clamp(sim.rel, 0, 16), sc = clamp(W.H / 3.3, 1, 1.8), back = (3.9 + v * .05) * sc, k = inside; want = new THREE.Vector3(Math.min(sim.x - 2.3 * sc, (-4.0 - 1.2 * W.hol) * sc), Math.max(1.45, sim.y * .62 + 1.35) * Math.sqrt(sc), Math.max(sim.z - back, Math.min(sim.z - 1.6, W.zb - W.reach * (.95 - .35 * (1 - W.hol))))); look = new THREE.Vector3(sim.x * .72 - .4, sim.y * .72 + 1.0 + 1.4 * (sc - 1), sim.z + 2.8); const tz = clamp(sim.z - 2.5, W.zb - W.reach * .90, sim.z - 1.5), tx = -2.3, roof = W.lip(tx, tz - W.zb) ?? 9; if (k > .01) { want.lerp(tmp.set(tx, Math.min(W.height(tx, tz) + 1.05, roof - .3), tz), k); look.lerp(new THREE.Vector3(sim.x * .8 - .4, sim.y + .55, sim.z + 2.2), k); } f = 58 + clamp((v - 7) * 1.2, 0, 9) + 22 * k; r = -sim.edge * .05; if (sim.state === 'crash') { const j = sst(0, .5, sim.crashT); want.lerp(tmp.set(Math.min(sim.x - 5, -11.5), 2.3, sim.z + 2.5), j); look.lerp(new THREE.Vector3(sim.x, .7, sim.z), j); } }
    if (camSnap) { fov = f; camP.copy(want); camL.copy(look); } else { const k = 1 - Math.exp(-(7 + 30 * inside) * dt), j = 1 - Math.exp(-13 * dt); camP.z += sim.vz * dt * (play ? 1 : 0); camL.z += sim.vz * dt * (play ? 1 : 0); camP.lerp(want, k); camL.lerp(look, j); if (fp()) { camP.copy(want); if (sim.air) camL.copy(look); } } camSnap = false;
    roll += ((calm.matches ? 0 : r) - roll) * (1 - Math.exp(-7 * dt)); fov += (f - fov) * (1 - Math.exp(-4 * dt)); c.position.copy(camP); c.position.y = Math.max(c.position.y, W.height(camP.x, camP.z) + .35); if (!calm.matches) { const j = shake * .10; c.position.x += R() * j; c.position.y += R() * j; } c.up.copy(fp() ? head : up); c.lookAt(camL); c.rotateZ(roll); c.fov = fov; c.updateProjectionMatrix();
    wipe = sim.state === 'crash' && mode === 'play' ? sst(.95, 1.35, sim.crashT) : Math.max(0, wipe - dt * 2.2); S.grade.uniforms.uW.value = 0; S.grade.uniforms.uU.value = wipe; S.grade.uniforms.uB.value = calm.matches || mode !== 'play' ? 0 : clamp((sim.rel - 8) * .004, 0, .035) + .02 * inside;
  }
  return {
    sim, W, rig, root, surfer, ride, home() { sim.reset(); sea.cut(); count = endT = acc = 0; }, toggle() { view = 1 - view; camSnap = true; }, snapCam() { camSnap = snap = true; },
    get counting() { return count > 0; },
    advance(dt, inp, mode, manual) {
      clock += dt; if (mode === 'play') { if (count > 0 && (countT += dt) >= .8) { countT = 0; count--; if (count) { say(String(count)); audio.tone(520, .12, .25); } else { sim.start(); say('Go'); audio.tone(1040, .4, .3); } } acc += dt; while (acc >= DT) { acc -= DT; sim.step(inp()); } if (sim.state === 'ready') { W.t += dt; W.zb += 0; } events(); if (sim.state === 'run') { if (sim.left < tick && tick > 0) audio.clock(tick--); else if (sim.left > tick + 1) tick = Math.min(10, Math.ceil(sim.left)); const q = buoyAt(told); if (told < 2 && q.z - sim.z < 26) { told++; say(q.over ? 'Pass above the buoy' : 'Pass below the buoy'); } } if (endT > 0 && (endT -= dt) <= 0) setMode('end'); }
      else if (mode === 'menu') { W.t += dt; sim.step({}); } else if (mode === 'end') { acc += dt; while (acc >= DT) { acc -= DT; sim.step({}); } }
      if (mode === 'play' || mode === 'end') spray(dt); else sea.fan.step(dt, W, null); sea.u.uPx.value = innerHeight * S.ratio / (2 * Math.tan(S.cam.fov * Math.PI / 360)); sea.trail(W, sim, mode === 'play' && sim.state !== 'ready' ? dt : 0, !sim.air && !sim.inTube && (sim.state === 'run' || sim.state === 'done')); sea.set(W, sim); marks.set(W, sim, dt, S.cam.position); rig.fp = view === 1 && mode === 'play'; pose(dt); camera(dt, mode, manual); hud(dt);
    }
  };
}
/** How much sun reaches a point: the wave itself, and more thinly its lip, stand between the rider and a low sun. */
function sunAt(W, x, y, z) { let l = 1; for (let t = .4; t < 16; t *= 1.28) { const px = x + SUN.x * t, py = y + SUN.y * t, pz = z + SUN.z * t; l = Math.min(l, clamp(.5 + (py - W.height(px, pz)) / (.10 * t + .10), 0, 1)); const a = W.lip(px, pz - W.zb); if (a !== null && Math.abs(a - py) < .3 * t) l = Math.min(l, .45); } return l; }
/** The surfer and the board, loaded the first time the sport is picked. The skis and poles share this skeleton but have no mesh here. */
async function loadRider(S) {
  const T = S.THREE, [a, b] = await Promise.all([S.load(surferGLB), S.load(boardGLB)]), sh = { value: new T.Vector4(1, 1, 0, 1) }, wet = { surfer: [.22, .34], board: [.7, .16], shell: [.55, .16], lens: [1, .03] };
  for (const m of [...S.meshes(a.scene), ...S.meshes(b.scene)]) {
    const o = m.material, w = wet[o.name] || wet.surfer, x = new T.MeshPhysicalMaterial({ name: o.name, map: o.map, normalMap: o.normalMap, normalScale: o.normalScale, roughnessMap: o.roughnessMap, aoMap: o.aoMap, roughness: o.name === 'surfer' ? .66 : 1, metalness: 0, clearcoat: w[0], clearcoatRoughness: w[1], envMapIntensity: o.name === 'surfer' ? 1.9 : 1.35 }); if (o.name === 'board') Object.assign(x, { specularIntensity: .35, clearcoat: .3, clearcoatRoughness: .3 }); if (o.name === 'lens') Object.assign(x, { iridescence: .8, iridescenceIOR: 1.8, envMapIntensity: 1.8 });
    x.onBeforeCompile = s => { s.uniforms.uSh = sh; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWy;').replace('#include <project_vertex>', '#include <project_vertex>\nvWy=(modelMatrix*vec4(transformed,1.)).y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSh;varying float vWy;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{float k=mix(uSh.x,uSh.y,smoothstep(0.,1.,(vWy-uSh.z)/uSh.w));reflectedLight.directDiffuse*=k;reflectedLight.directSpecular*=k;clearcoatSpecularDirect*=k;reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.170,.250,.235)*(1.-k)*(.8-.2*normal.y);}`); };
    m.material = x; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; for (const k of ['map', 'normalMap', 'roughnessMap']) if (x[k]) x[k].anisotropy = 8;
  }
  const light = (W, p, dt) => { const v = sh.value, k = 1 - Math.exp(-14 * dt); v.x += (sunAt(W, p.x, p.y + .15, p.z) - v.x) * k; v.y += (sunAt(W, p.x, p.y + 1.35, p.z) - v.y) * k; v.z = p.y + .15; v.w = 1.2; };
  return { root: a.scene, board: b.scene, light, foot: { ankle: [.115, .085, -.045], sole: [.115, 0, .005] } };
}
