// Race buoys on the face: floating marks you pass above (nearer the lip, yellow, two cones up) or below (red, two cones down).
// Built in code. Two instanced draw calls per kind: the hull (with topmark, seams, eye and foam collar) and the lamp on top.
import { buoyAt } from './wave.js';
const UP = [0, 1, 0], PI2 = Math.PI * 2, KINDS = [
  { over: true, base: '#e0ad0c', dark: '#8a6a06', cone: 'up' },
  { over: false, base: '#c42a1e', dark: '#5e1510', cone: 'down' }];
const HULL = 8;   // instances per kind; at most 8 buoys in view at once


/** Hull paint: faded enamel, salt on the waterline, a dark scum line, and the COLD SMOKE stencil on both sides. */
function paint(THREE, base, dark) {
  if (typeof document === 'undefined') return null;
  const W = 712, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), wl = H * (1 - .37);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < .55 ? 'rgba(255,250,230,.07)' : 'rgba(0,0,0,.08)'; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 5 + Math.random() * 30, 0, PI2); g.fill(); }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16);   // white corner for parts that take no paint (the foam collar)
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; for (let i = 0; i < 80; i++) { const x = Math.random() * W, y = Math.random() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 60, y + (Math.random() - .5) * 40); g.stroke(); }
  for (let i = 0; i < 70; i++) { const x = Math.random() * W, h = 30 + Math.random() * 130; g.strokeStyle = `rgba(240,244,238,${.12 + Math.random() * .22})`; g.lineWidth = .6 + Math.random() * 1.6; g.beginPath(); g.moveTo(x, wl - 4 + Math.random() * 6); g.lineTo(x + (Math.random() - .5) * 4, wl - h); g.stroke(); }
  const sc = g.createLinearGradient(0, wl - 46, 0, wl + 4); sc.addColorStop(0, 'rgba(30,55,40,0)'); sc.addColorStop(.7, 'rgba(26,48,36,.55)'); sc.addColorStop(1, 'rgba(14,30,24,.75)'); g.fillStyle = sc; g.fillRect(0, wl - 46, W, 50);
  g.fillStyle = dark; g.globalAlpha = .6; g.fillRect(0, wl + 4, W, H - wl); g.globalAlpha = 1;
  g.font = 'bold 34px Arial, sans-serif'; g.fillStyle = 'rgba(246,244,236,.9)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [W * .25, W * .75]) g.fillText('COLD SMOKE', x, H * .4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Stacks geometries into one. Each part has a colour and an optional fixed uv (the white corner of the paint). */
function merge(THREE, parts) {
  const pos = [], nor = [], uv = [], col = [], v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const [geo, rgb, m, fixed] of parts) {
    const g = geo.toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
      if (fixed) uv.push(.01, .99); else uv.push(U.getX(i), U.getY(i));
      col.push(...rgb);
    }
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return out;
}

/** One buoy in its own frame: origin at the water, y up. The hull hangs 0.6 m under; the lamp sits about 1.6 m up. */
function hullGeo(THREE, cone) {
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), R = (a, x, y, z) => new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(x, y, z), a), I = new THREE.Matrix4(), steel = [.55, .57, .6], white = [1, 1, 1], black = [.03, .03, .03], grey = [.75, .75, .75];
  const prof = [[0, -.6], [.12, -.58], [.2, -.45], [.23, -.2], [.235, .05], [.225, .4], [.2, .8], [.19, .95], [.2, 1.02], [.15, 1.06], [0, 1.07]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    [new THREE.LatheGeometry(prof, 24), white, I],
    [new THREE.CylinderGeometry(.237, .237, .06, 24, 1, true), white, T(0, .02, 0), 1],                                      // foam collar at the waterline
    [new THREE.TorusGeometry(.232, .008, 6, 12), grey, T(0, .28, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],                    // seams
    [new THREE.TorusGeometry(.226, .008, 6, 12), grey, T(0, .72, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],
    [new THREE.TorusGeometry(.2, .011, 6, 16), steel, T(0, 1.03, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],                   // grab ring
    [new THREE.TorusGeometry(.035, .008, 4, 8), steel, T(0, 1.1, 0), 1],                                                      // lifting eye
    [new THREE.CylinderGeometry(.016, .016, .46, 8, 1, true), steel, T(0, 1.3, 0), 1]];                                         // mast
  // topmark: two black cones, both points up (north) or both points down (south), one above the other
  const flip = cone === 'down' ? R(Math.PI, 1, 0, 0) : I;
  for (const y of [1.18, 1.42]) parts.push([new THREE.ConeGeometry(.16, .22, 16, 1, false), black, T(0, y, 0).multiply(flip), 1]);
  return merge(THREE, parts);
}

export function createBuoys(THREE) {
  const group = new THREE.Group(), up = new THREE.Vector3(...UP), q = new THREE.Quaternion(), qn = new THREE.Quaternion(), ql = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), nv = [0, 1, 0], N = new THREE.Vector3(), lm = new THREE.Matrix4(), lampAt = new THREE.Matrix4().makeTranslation(0, 1.6, 0), col = new THREE.Color();
  const lampGeo = new THREE.SphereGeometry(.065, 10, 6), dim = new THREE.Color(.05, .05, .06);
  const kinds = KINDS.map(k => {
    const hull = new THREE.InstancedMesh(hullGeo(THREE, k.cone), new THREE.MeshStandardMaterial({ map: paint(THREE, k.base, k.dark), vertexColors: true, roughness: .42, metalness: .04 }), HULL);
    const lamp = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial(), HULL);
    hull.frustumCulled = lamp.frustumCulled = false; hull.count = lamp.count = 0;
    for (let i = 0; i < HULL; i++) lamp.setColorAt(i, dim);
    group.add(hull, lamp); return { over: k.over, hull, lamp, n: 0 };
  });
  const flash = new Map(); let last = { next: 0, hits: 0, miss: 0 }, clock = 0;
  return {
    group,
    /** wave: the Wave; sim: the Surf; dt in seconds. Call once a frame. */
    set(wave, sim, dt) {
      clock += dt;
      if (sim.next < last.next) { flash.clear(); last = { next: 0, hits: sim.hits, miss: sim.miss }; }   // a new ride
      for (let i = last.next; i < sim.next; i++) flash.set(i, { t: 0, ok: sim.hits > last.hits && !(sim.miss > last.miss) });   // passed: right side lights green, else red
      last = { next: sim.next, hits: sim.hits, miss: sim.miss };
      for (const K of kinds) K.n = 0;
      for (let i = Math.max(0, sim.next - 1); ; i++) {
        const b = buoyAt(i); if (b.z > sim.z + 260) break;
        const f = flash.get(i); if (b.z < sim.z - 14 && !(f && f.t < 2)) continue;
        const K = kinds[b.over ? 0 : 1]; if (K.n >= HULL) continue;
        const x = b.x, z = b.z, y = wave.height(x, z), nrm = wave.normal(x, z, nv);
        N.set(nrm[0], nrm[1], nrm[2]); qn.setFromUnitVectors(up, N); q.identity().slerp(qn, .6);   // tilts partly with the slope
        ql.setFromAxisAngle(ax, .06 * Math.sin(clock * .9 + i * 1.3) - .04 * Math.min(1.5, wave.flow(x, z) / 6.5)); q.multiply(ql);   // leans with the water going past, and sways
        p.set(x, y + .025 * Math.sin(clock * 1.9 + i * 2.1), z); m.compose(p, q, s); K.hull.setMatrixAt(K.n, m);
        K.lamp.setMatrixAt(K.n, lm.multiplyMatrices(m, lampAt));
        if (f) { f.t += dt; const on = f.t < 1.6 && Math.sin(f.t * Math.PI * 5) > 0; if (f.ok) col.setRGB(on ? .25 : .05, on ? 1 : .06, on ? .35 : .05); else col.setRGB(on ? 1 : .06, .08, .06); } else col.copy(dim);
        K.lamp.setColorAt(K.n, col); K.n++;
      }
      for (const K of kinds) { K.hull.count = K.lamp.count = K.n; K.hull.instanceMatrix.needsUpdate = true; K.lamp.instanceMatrix.needsUpdate = true; K.lamp.instanceColor.needsUpdate = true; }
    }
  };
}
