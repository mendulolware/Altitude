// Runs inside the game page: records physics takes, then replays them for free cameras with motion blur and lens blur.
(() => {
  const { S, W, sim } = __fl, T = S.THREE, V = (...a) => new T.Vector3(...a), HZ = 60, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
  const real = { render: S.render, puff: S.puff, track: S.track }, takes = {}, bones = g => { const l = [g]; g.traverse(o => { if (o.isBone) l.push(o); }); return l; }, BM = bones(S.skier), BP = bones(S.partner);
  const seed = s => { let a = s; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const grab = (l, out) => { for (const o of l) out.push(o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w); };
  /** Plays the game without drawing and keeps every pose, snow particle, ski track and gate knock. */
  function record(name, setup, sec, inp, sf) {   // sf: the surf module, for a surf take (its sim, rider, board and wave)
    const sm = sf ? sf.sim : sim, bm = sf ? bones(sf.root).concat(sf.root.parent.children[sf.root.parent.children.indexOf(sf.root) + 1]) : BM; /* surf.js adds root, then board, to the sea group */ seed(7); const k = takes[name] = { n: 0, me: [], pal: [], st: [], log: [], ev: [], bm, sf, W: sf && sf.W, sea: sf && S.sea }; let t = 0, on = false; S.render = () => {}; S.puff = (...a) => { if (on) k.log.push([t, 0, a]); }; S.track = (a, b) => { if (on && Math.hypot(a.x - b.x, a.z - b.z) < 3) k.log.push([t, 1, [a, b]]); };
    __fl.manual({}); for (const p of S.pairs) p.a = p.v = 0; __fl.ride(); setup(); on = true; const push = sm.events.push; sm.events.push = function (...e) { for (const x of e) k.ev.push([t, x.type, x.v && x.v.vn]); return push.apply(this, e); };
    for (let i = 0; i < sec * HZ; i++) { t = i / HZ; __fl.play(1 / 60, inp && (() => inp(sm, t))); S.pairs.forEach((p, j) => { if (p.v) { k.log.push([t, 2, j]); p.v = 0; } }); grab(bm, k.me); grab(BP, k.pal); k.st.push({ x: sm.x, y: sm.y, z: sm.z, yaw: sm.yaw || 0, wt: sf ? sf.W.t : 0, wzb: sf ? sf.W.zb : 0, wlife: sf ? sf.W.life : 1, v: sm.speed, lat: sm.lat, edge: sm.edge, skid: sm.skid, brake: sm.brake, air: sm.air ? 1 : 0, state: sm.state, flip: sm.flip, spin: sm.spin, wind: S.wind[0].value, px: S.partner.position.x, py: S.partner.position.y, pz: S.partner.position.z }); k.n++; }
    delete sm.events.push; S.render = real.render; S.puff = real.puff; S.track = real.track; return k.n;
  }
  const qa = new T.Quaternion(), qb = new T.Quaternion();
  function put(l, d, t) { const n = d.length / (l.length * 7), f = clamp(t * HZ, 0, n - 1.001), i = f | 0, u = f - i, w = l.length * 7; l.forEach((o, j) => { const a = i * w + j * 7, b = a + w; o.position.set(lerp(d[a], d[b], u), lerp(d[a + 1], d[b + 1], u), lerp(d[a + 2], d[b + 2], u)); qa.fromArray(d, a + 3); qb.fromArray(d, b + 3); o.quaternion.copy(qa.slerp(qb, u)); }); l[0].updateMatrixWorld(true); }
  const at = (k, t, f) => { const x = clamp(t * HZ, 0, k.n - 1.001), i = x | 0; return lerp(k.st[i][f], k.st[i + 1][f], x - i); };
  /** Position smoothed over +-s seconds, with the direction of travel: a camera crew does not feel every bump. */
  const smooth = (k, t, s = .25, p = '') => { let x = 0, y = 0, z = 0, w = 0; for (let i = -6; i <= 6; i++) { const g = Math.exp(-((i / 3.2) ** 2)), q = t + i / 6 * s; x += g * at(k, q, p + 'x'); y += g * at(k, q, p + 'y'); z += g * at(k, q, p + 'z'); w += g; } return V(x / w, y / w, z / w); };
  const head = (k, t, p = '') => { const a = smooth(k, t - .25, .3, p), b = smooth(k, t + .25, .3, p); return Math.atan2(b.x - a.x, b.z - a.z); };
  const shake = (t, a) => V(W.noise(t * 1.7, 3) + .4 * W.noise(t * 6, 9), W.noise(t * 1.9, 21) + .4 * W.noise(t * 7, 5), W.noise(t * 1.5, 40)).multiplyScalar(a);
  const api = { T, V, W, S, takes, clamp, lerp, smooth, head, at, shake, bone: n => { const o = S.skier.getObjectByName(n); return o.getWorldPosition(V()); }, ss: (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); },
    /** Offset from the smoothed skier: metres forward, to the skier's right, and up. */
    off(k, t, f, r, u, s = .25, p = '') { const c = smooth(k, t, s, p), h = head(k, t, p); return V(c.x + Math.sin(h) * f - Math.cos(h) * r, c.y + u, c.z + Math.cos(h) * f + Math.sin(h) * r); } };
  const view = document.querySelector('#view'), acc = document.createElement('canvas'), out = document.createElement('canvas'); let ac, oc, cur = null;
  function size() { for (const c of [acc, out]) { c.width = view.width; c.height = view.height; } ac = acc.getContext('2d', { colorType: 'float16' }); oc = out.getContext('2d', { willReadFrequently: true }); }
  const upv = V(0, 1, 0), rt = V(), dir = V(), foc = V(), PHI = 2.399963;
  function begin(sh) {
    const k = takes[sh.take], t0 = sh.t0 || 0; cur = { sh, k, t: Math.max(0, t0 - 1.6), i: 0 }; S.clearTracks(); for (const p of S.pairs) { p.a = .0021; p.v = 0; } seed(3);
    S.partner.visible = !!(sh.pal || sh.second); if (!k.sf) S.skier.visible = !sh.nobody; put(k.bm, k.me, t0); const c = sh.cam(api, k, t0, 0, 0); S.cam.fov = c.fov; S.resize(sh.ratio || 1); size();
    while (cur.i < k.log.length && k.log[cur.i][0] < cur.t) { const e = k.log[cur.i++]; if (e[1] === 1) S.track(...e[2]); } const pre = sh.t0 - cur.t; for (let i = 0; i < pre * 40; i++) step(cur.t + 1 / 40, c, 0, 0, true);
  }
  /** A surf take: the wave and the water are not in the pose data, so put back the wave state and the sea's view of the rider. */
  const wave = (k, t) => { const W = k.W; W.t = at(k, t, 'wt'); W.zb = at(k, t, 'wzb'); W.life = at(k, t, 'wlife'); W.set(); k.sea.set(W, { x: at(k, t, 'x'), y: at(k, t, 'y'), z: at(k, t, 'z'), yaw: at(k, t, 'yaw') }); };
  function step(t, c, j, n, warm) {
    const { sh, k } = cur, dt = Math.max(0, t - cur.t); while (cur.i < k.log.length && k.log[cur.i][0] <= t) { const e = k.log[cur.i++]; e[1] === 0 ? S.puff(...e[2]) : e[1] === 1 ? S.track(...e[2]) : S.pairs[e[2]].v = 9; } cur.t = t;
    put(k.bm, k.me, t); if (k.sf) wave(k, t); if (sh.second) put(BP, takes[sh.second.take].me, t + sh.second.dt); else if (sh.pal) put(BP, k.pal, t); S.wind[0].value = S.wind[1].value = at(k, t, 'wind');
    const cam = S.cam, p = c.p.clone(); if (!c.free) p.y = Math.max(p.y, W.height(p.x, p.z) + (c.low || .22)); dir.copy(c.l).sub(p); const fd = c.focus || dir.length(); dir.normalize(); rt.crossVectors(dir, upv).normalize(); const u2 = V().crossVectors(rt, dir); foc.copy(p).addScaledVector(dir, fd);
    if (n) { const r = (c.ap || 0) * Math.sqrt((j * .618 % 1 * n + .5) / n), a = j * PHI; p.addScaledVector(rt, r * Math.cos(a)).addScaledVector(u2, r * Math.sin(a)); }
    cam.position.copy(p); cam.up.copy(upv); cam.lookAt(foc); cam.rotateZ(c.roll || 0); cam.fov = c.fov; const w = view.width, h = view.height; if (n) cam.setViewOffset(w, h, (j * .7549 % 1) - .5, (j * .5698 % 1) - .5, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); S.grade.uniforms.uB.value = c.rush || 0; S.grade.uniforms.uW.value = 0;
    const g = c.center || V(at(k, t, 'x'), at(k, t, 'y'), at(k, t, 'z')); real.render(dt, g, c.lead || V(dir.x, 0, dir.z).multiplyScalar(c.center ? 0 : .5)); if (warm) return;
  }
  /** One film frame: n moments inside a half-open shutter, each through a different point of the lens. */
  function frame(f, n = 16, fps = 24) {
    const { sh, k } = cur, N = Math.round(sh.dur * fps), sp = sh.speed || 1, time = u => sh.t0 + (typeof sp === 'function' ? sp(u) : sp * u); for (let j = 0; j < n; j++) { const tv = (f + .5 * (j + .5) / n) / fps, t = time(tv); put(k.bm, k.me, t); step(t, sh.cam(api, k, t, tv / sh.dur, tv), j, n); ac.globalAlpha = 1 / (j + 1); ac.drawImage(view, 0, 0); }
    oc.globalAlpha = 1; oc.drawImage(acc, 0, 0); if (sh.over) sh.over(oc, (f + .5) / fps, out.width, out.height); return N;
  }
  /** What the skier is doing on every film frame, for the sound effects. */
  const meta = sh => { const k = takes[sh.take], tm = q => sh.t0 + (typeof sh.speed === 'function' ? sh.speed(q) : (sh.speed || 1) * q), a = []; for (let f = 0; f < sh.dur * 24; f++) { const t = tm(f / 24), c = sh.cam(api, k, t, f / 24 / sh.dur, f / 24).p; a.push([t, ...['v', 'edge', 'skid', 'brake', 'air'].map(n => +at(k, t, n).toFixed(3)), +c.distanceTo(V(at(k, t, 'x'), at(k, t, 'y') + .9, at(k, t, 'z'))).toFixed(2), +((tm(f / 24 + .05) - tm(f / 24 - .05)) / .1).toFixed(3)]); } return { id: sh.id, dur: sh.dur, nobody: !!sh.nobody, f: a, ev: k.ev.filter(e => ['land', 'crash', 'takeoff'].includes(e[1])) }; };
  window.film = { record, meta, begin, frame, out, takes, api, async still(sh, u, n = 8) { begin({ ...sh, t0: sh.t0 }); const N = Math.round(sh.dur * 24); const f = Math.min(N - 1, u * N | 0); const { k } = cur; const time = q => sh.t0 + (typeof sh.speed === 'function' ? sh.speed(q) : (sh.speed || 1) * q); while (cur.t < time(f / 24) - .03) step(cur.t + 1 / 40, sh.cam(api, k, cur.t, u, f / 24), 0, 0, true); frame(f, n); return out.toDataURL('image/jpeg', .9); },
    async roll(sh, a, b, n, url) { if (a === 0) begin(sh); for (let f = a; f < b; f++) { frame(f, n); const d = oc.getImageData(0, 0, out.width, out.height); await fetch(url, { method: 'POST', mode: 'no-cors', body: d.data.buffer }); } return b; } };
})();
