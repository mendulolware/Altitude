// Race buoys on the face: floating marks you pass above (nearer the lip, yellow, two cones up) or below (red, two cones down).
// Built in code. Two instanced draw calls per kind: the hull (with topmark, seams, eye and foam collar) and the lamp on top.
import { buoyAt } from './wave.js';
const UP = [0, 1, 0], PI2 = Math.PI * 2, KINDS = [
  { over: true, base: '#e0ad0c', dark: '#8a6a06', cone: 'up' },
  { over: false, base: '#c42a1e', dark: '#5e1510', cone: 'down' }];
const HULL = 8;          // instances per kind; at most 8 buoys in view at once
const FADE_NEAR = 4.5;   // a buoy this close to the camera dissolves
const BRUSH = .9;        // within this many metres of the rider a buoy is brushed aside

/** Seeded random, so the paint is the same every time. */
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Hull paint: faded enamel, salt on the waterline, a dark scum line, and the COLD SMOKE stencil on both sides. */
function paint(THREE, base, dark, rnd) {
  if (typeof document === 'undefined') return { map: null, rough: null };
  const W = 712, H = 512, wl = H * (1 - .37);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 300; i++) { g.fillStyle = rnd() < .55 ? 'rgba(255,250,230,.07)' : 'rgba(0,0,0,.08)'; g.beginPath(); g.arc(rnd() * W, rnd() * H, 5 + rnd() * 30, 0, PI2); g.fill(); }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16);   // white corner for parts that take no paint (the foam collar, the topmark)
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; for (let i = 0; i < 80; i++) { const x = rnd() * W, y = rnd() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 60, y + (rnd() - .5) * 40); g.stroke(); }
  for (let i = 0; i < 70; i++) { const x = rnd() * W, h = 30 + rnd() * 130; g.strokeStyle = `rgba(240,244,238,${.12 + rnd() * .22})`; g.lineWidth = .6 + rnd() * 1.6; g.beginPath(); g.moveTo(x, wl - 4 + rnd() * 6); g.lineTo(x + (rnd() - .5) * 4, wl - h); g.stroke(); }
  const sc = g.createLinearGradient(0, wl - 46, 0, wl + 4); sc.addColorStop(0, 'rgba(30,55,40,0)'); sc.addColorStop(.7, 'rgba(26,48,36,.55)'); sc.addColorStop(1, 'rgba(14,30,24,.75)'); g.fillStyle = sc; g.fillRect(0, wl - 46, W, 50);
  g.fillStyle = dark; g.globalAlpha = .6; g.fillRect(0, wl + 4, W, H - wl); g.globalAlpha = 1;
  for (const v of [276, 220]) for (let i = 0; i < 26; i++) { const x = rnd() * W, h = 20 + rnd() * 70; g.strokeStyle = `rgba(150,72,30,${.1 + rnd() * .2})`; g.lineWidth = .8 + rnd() * 2.2; g.beginPath(); g.moveTo(x, v); g.lineTo(x + (rnd() - .5) * 3, v + h); g.stroke(); }   // rust running from the seams
  for (let i = 0; i < 40; i++) { const x = rnd() * W, y = rnd() * H, r = 8 + rnd() * 26, d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, 'rgba(20,20,20,.16)'); d.addColorStop(1, 'rgba(20,20,20,0)'); g.fillStyle = d; g.fillRect(x - r, y - r, 2 * r, 2 * r); }   // dents
  g.font = 'bold 30px Arial, sans-serif'; g.fillStyle = 'rgba(246,244,236,.88)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [W * .25, W * .75]) { g.save(); g.translate(x, H * .4); g.scale(.55, 1); g.fillText('COLD SMOKE', 0, 0); g.restore(); }   // squeezed, so it reads from one side
  // roughness: dry enamel rough and patchy, the band at the waterline wet and smooth
  const r = document.createElement('canvas'); r.width = W; r.height = H; const q = r.getContext('2d');
  q.fillStyle = '#d6d6d6'; q.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const v = Math.floor(150 + rnd() * 100); q.fillStyle = `rgb(${v},${v},${v})`; q.beginPath(); q.arc(rnd() * W, rnd() * H, 6 + rnd() * 36, 0, PI2); q.fill(); }
  const wet = q.createLinearGradient(0, wl - 60, 0, wl + 10); wet.addColorStop(0, 'rgba(60,60,60,0)'); wet.addColorStop(.8, 'rgba(60,60,60,.85)'); wet.addColorStop(1, 'rgba(40,40,40,1)'); q.fillStyle = wet; q.fillRect(0, wl - 60, W, 70);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const rough = new THREE.CanvasTexture(r); rough.anisotropy = 4;
  return { map, rough };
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

/** One buoy in its own frame: origin at the water, y up. The hull hangs 0.6 m under; the topmark ends at 1.62 m, the lamp sits at 1.72 m. */
function hullGeo(THREE, cone) {
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), R = (a, x, y, z) => new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(x, y, z), a), I = new THREE.Matrix4(), steel = [.55, .57, .6], white = [1, 1, 1], worn = [.07, .07, .075], grey = [.75, .75, .75];
  const prof = [[0, -.6], [.12, -.58], [.2, -.45], [.23, -.2], [.235, .05], [.225, .4], [.2, .8], [.19, .95], [.2, 1.02], [.15, 1.06], [0, 1.07]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    [new THREE.LatheGeometry(prof, 24), white, I],
    [new THREE.RingGeometry(.236, .29, 24), [.6, .7, .7], T(0, .002, 0).multiply(R(-Math.PI / 2, 1, 0, 0)), 1],              // foam at the waterline, thin and grey, not a plate
    [new THREE.RingGeometry(.222, .236, 24), [.1, .17, .17], T(0, .001, 0).multiply(R(-Math.PI / 2, 1, 0, 0)), 1],          // wet dark line where the hull meets the water
    [new THREE.TorusGeometry(.25, .03, 6, 16), [.08, .08, .08], T(0, .3, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],            // rubber fender ring at the waist
    [new THREE.TorusGeometry(.232, .008, 6, 12), grey, T(0, .28, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],                    // seams
    [new THREE.TorusGeometry(.226, .008, 6, 12), grey, T(0, .72, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],
    [new THREE.TorusGeometry(.2, .011, 6, 16), steel, T(0, 1.03, 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1],                   // grab ring
    [new THREE.TorusGeometry(.04, .009, 4, 8), steel, T(.11, 1.1, 0), 1], [new THREE.TorusGeometry(.04, .009, 4, 8), steel, T(-.11, 1.1, 0), 1],   // two lifting eyes on the cap
    [new THREE.CylinderGeometry(.016, .016, .55, 8, 1, true), steel, T(0, 1.345, 0), 1]];                                      // mast
  // topmark: two black cones, both points up (north) or both points down (south), one above the other, big enough to read at 40 m
  const flip = cone === 'down' ? R(Math.PI, 1, 0, 0) : I;
  for (const y of [1.2, 1.49]) {
    parts.push([new THREE.ConeGeometry(.19, .26, 16, 1, false), worn, T(0, y, 0).multiply(flip), 1]);
    parts.push([new THREE.TorusGeometry(.19, .012, 6, 16), grey, T(0, y + (cone === 'up' ? -.13 : .13), 0).multiply(R(Math.PI / 2, 1, 0, 0)), 1]);   // a rim round each cone's open end
  }
  return merge(THREE, parts);
}

/** Dithered discard for one instanced mesh: each instance carries its own fade, read from an instance attribute. No transparency sorting. */
function dither(mat, fade) {
  mat.onBeforeCompile = s => {
    s.vertexShader = 'attribute float aFade;varying float vF;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aFade;');
    s.fragmentShader = 'varying float vF;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(vF<1.){float h=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);if(h>vF)discard;}');
  };
  return fade;
}

export function createBuoys(THREE) {
  const group = new THREE.Group(), up = new THREE.Vector3(...UP), q = new THREE.Quaternion(), qn = new THREE.Quaternion(), ql = new THREE.Quaternion(), qb = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), nv = [0, 1, 0], N = new THREE.Vector3(), lm = new THREE.Matrix4(), lampAt = new THREE.Matrix4().makeTranslation(0, 1.72, 0), col = new THREE.Color();
  const dim = new THREE.Color(.05, .05, .06), seeds = [7, 11];
  const kinds = KINDS.map((k, ki) => {
    const rnd = rng(seeds[ki]), { map, rough } = paint(THREE, k.base, k.dark, rnd);
    const hull = new THREE.InstancedMesh(hullGeo(THREE, k.cone), new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, vertexColors: true, metalness: .04 }), HULL);
    const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 10, 6), new THREE.MeshBasicMaterial(), HULL);
    hull.frustumCulled = lamp.frustumCulled = false; hull.count = lamp.count = 0;
    const fa = new Float32Array(HULL).fill(1);
    hull.geometry.setAttribute('aFade', new THREE.InstancedBufferAttribute(fa, 1)); lamp.geometry.setAttribute('aFade', new THREE.InstancedBufferAttribute(fa, 1));
    dither(hull.material, fa); dither(lamp.material, fa);
    for (let i = 0; i < HULL; i++) lamp.setColorAt(i, dim);
    group.add(hull, lamp); return { over: k.over, hull, lamp, fa, n: 0 };
  });
  const flash = new Map(), brush = new Map(); let last = { next: 0, hits: 0, miss: 0 }, clock = 0;
  return {
    group,
    /** wave: the Wave; sim: the Surf; dt in seconds; cam: the camera's Vector3, for the near fade (optional). Call once a frame. */
    set(wave, sim, dt, cam) {
      clock += dt;
      if (sim.next < last.next) { flash.clear(); brush.clear(); last = { next: 0, hits: sim.hits, miss: sim.miss }; }   // a new ride
      for (let i = last.next; i < sim.next; i++) flash.set(i, { t: 0, ok: sim.hits > last.hits && !(sim.miss > last.miss) });   // passed: right side lights green, else red
      last = { next: sim.next, hits: sim.hits, miss: sim.miss };
      for (const K of kinds) K.n = 0;
      for (let i = Math.max(0, sim.next - 1); ; i++) {
        const b = buoyAt(i); if (b.z > sim.z + 260) break;
        const f = flash.get(i); if (b.z < sim.z - 14 && !(f && f.t < 2)) continue;
        const K = kinds[b.over ? 0 : 1]; if (K.n >= HULL) continue;
        // a brush: the buoy is shoved away from the rider and swings back on a damped spring. Visual only; the judging stays at buoyAt.
        let bs = brush.get(i); if (!bs) brush.set(i, bs = { x: 0, z: 0, vx: 0, vz: 0, l: 0, vl: 0 });
        const dx = b.x - sim.x, dz = b.z - sim.z, dd = Math.hypot(dx, dz), near = dd < BRUSH, push = near ? BRUSH - dd + .15 : 0, ux = dd ? dx / dd : 0, uz = dd ? dz / dd : 1;
        const tx = near ? ux * push : 0, tz = near ? uz * push : 0, tl = near ? (BRUSH - dd) * .9 : 0;
        for (const [k, t] of [['x', tx], ['z', tz]]) { const v = 'v' + k; bs[v] += ((t - bs[k]) * 90 - bs[v] * 9) * dt; bs[k] += bs[v] * dt; }
        bs.vl += ((tl - bs.l) * 60 - bs.vl * 6) * dt; bs.l += bs.vl * dt;
        const x = b.x + bs.x, z = b.z + bs.z, y = wave.height(x, z), nrm = wave.normal(x, z, nv);
        N.set(nrm[0], nrm[1], nrm[2]); qn.setFromUnitVectors(up, N); q.identity().slerp(qn, .6);   // tilts partly with the slope
        ql.setFromAxisAngle(ax, .06 * Math.sin(clock * .9 + i * 1.3) - .04 * Math.min(1.5, wave.flow(x, z) / 6.5)); q.multiply(ql);   // leans with the water going past, and sways
        qb.setFromAxisAngle(new THREE.Vector3(uz, 0, -ux), bs.l); q.premultiply(qb);   // the brush lean, about the axis across the rider
        p.set(x, y + .025 * Math.sin(clock * 1.9 + i * 2.1), z); m.compose(p, q, s); K.hull.setMatrixAt(K.n, m);
        K.lamp.setMatrixAt(K.n, lm.multiplyMatrices(m, lampAt));
        // near the camera, or passed and standing between camera and rider: dissolve it
        let fade = 1; if (cam) { const cd = Math.hypot(x - cam.x, z - cam.z); fade = Math.min(fade, Math.max(0, (cd - 3) / (FADE_NEAR - 3))); if (i < sim.next) { const ax2 = sim.x - cam.x, az2 = sim.z - cam.z, L2 = ax2 * ax2 + az2 * az2 || 1, t = Math.max(0, Math.min(1, ((x - cam.x) * ax2 + (z - cam.z) * az2) / L2)), dx2 = cam.x + ax2 * t - x, dz2 = cam.z + az2 * t - z; if (Math.hypot(dx2, dz2) < 1.2) fade = Math.min(fade, .15); } }
        K.fa[K.n] = fade;
        if (f) { f.t += dt; const on = f.t < 1.6 && Math.sin(f.t * Math.PI * 5) > 0; if (f.ok) col.setRGB(on ? .25 : .05, on ? 1 : .06, on ? .35 : .05); else col.setRGB(on ? 1 : .06, .08, .06); } else col.copy(dim);
        K.lamp.setColorAt(K.n, col); K.n++;
      }
      for (const K of kinds) { K.hull.count = K.lamp.count = K.n; K.hull.instanceMatrix.needsUpdate = true; K.lamp.instanceMatrix.needsUpdate = true; K.lamp.instanceColor.needsUpdate = true; K.hull.geometry.attributes.aFade.needsUpdate = true; K.lamp.geometry.attributes.aFade.needsUpdate = true; }
    }
  };
}
