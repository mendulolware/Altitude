// The race course's dressing: blue dye on the snow, B-net fences on the outside of the fast turns, the start wand, banners and the finish timing board.
// Geometry in code, six draw calls in all. Everything reads the same world.js functions as the snow, so it sits on the ground.
import * as THREE from 'three';
import * as W from './world.js';

const BLUE = 0x2457d6, ORANGE = '#ff4a1c';
const tex = (w, h, draw) => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

/** A strip of quads along the course: pts(z) gives [x, z] of the left and right edge at z; keeps every quad whose noise says the paint is still there. */
function strip(out, z0, z1, step, edges, width, y, seed) {
  const r = W.rng(seed); let prev = null;
  for (let z = z0; z <= z1 + 1e-6; z += step) {
    const [xa, xb] = edges(z), keep = r() > .06 && !(z > z0 && r() < .02);   // a few gaps where the dye ran out
    const ya = W.height(xa, z) + y, yb = W.height(xb, z) + y;
    if (prev && keep && prev.keep) { const q = out.v.length / 3; out.v.push(prev.xa, prev.ya, prev.z, prev.xb, prev.yb, prev.z, xb, yb, z, xa, ya, z); const k = 0.82 + .3 * r(); out.c.push(k, k, k, k * .98, k * .98, k * .98, k, k, k, k, k, k); out.i.push(q, q + 1, q + 2, q, q + 2, q + 3); }
    prev = { xa, xb, ya, yb, z, keep };
  }
  void width;
}

export function createCourse(THREE_, world = W) {
  const g = new THREE.Group(), r = W.rng(612);
  // ---- 1. dye: a line either side of the racing line, short cross lines before the jumps and at the drops
  const dye = { v: [], c: [], i: [] };
  for (const s of [-1, 1]) strip(dye, 60, world.FINISH - 40, 2.5, z => { const c = world.centre(z) + s * 2.2; return [c - .14, c + .14]; }, .28, .035, 100 + s);
  for (const k of world.kickers) strip(dye, k.z - 16, k.z - 9, 1.5, z => [k.x - 2.8 - .3 * Math.sin(z), k.x + 2.8 + .3 * Math.sin(z)], .5, .035, 200 + k.z);   // crossing lines before each jump
  for (let z = 300; z < world.FINISH - 200; z += 330) strip(dye, z, z + 2, 1.5, zz => { const c = world.centre(zz); return [c - 2.6, c + 2.6]; }, .5, .035, 300 + z);   // a cross line at the drop
  if (dye.v.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(dye.v, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(dye.c, 3)); geo.setIndex(dye.i); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: BLUE, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.frustumCulled = false; g.add(m);
  }
  // ---- 2. B-net fences on the outside of the fast turns (where the course bends hardest), each side on its own
  const net = { v: [], uv: [], i: [] }, post = [];
  const curv = z => (world.centre(z + 3) - 2 * world.centre(z) + world.centre(z - 3)) / 9;
  for (const side of [-1, 1]) {
    let run = null;
    for (let z = 60; z <= world.FINISH - 10; z += 1) {
      const outside = -Math.sign(curv(z)) === side && Math.abs(curv(z)) > .0013 || (z > world.FINISH - 90 && z < world.FINISH + 60);
      if (!outside) { run = null; continue; }
      const x = world.centre(z) + side * (world.halfWidth(z) + 6), y = world.height(x, z);
      if (!run) { run = { n: net.v.length / 3, len: 0 }; }
      const f = (z % 6) / 6, sag = .45 * 4 * f * (1 - f);
      net.v.push(x, y - .18, z, x, y + 1.25 + sag, z);
      net.uv.push(run.len * .5, 0, run.len * .5, 1);   // tile: one B-net square every half metre along, the full height is 1.25 m
      if (run.n !== null && net.v.length / 3 > run.n + 2) { const q = net.v.length / 3 - 2; net.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      run.len += 1;
      if (z % 6 < 1) post.push({ x, y, z });
    }
  }
  if (net.v.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(net.v, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(net.uv, 2)); geo.setIndex(net.i); geo.computeVertexNormals();
    const map = tex(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = ORANGE; c.lineWidth = 9; for (let k = -1; k <= 2; k++) { c.beginPath(); c.moveTo(k * 64, 0); c.lineTo(k * 64 + 128, 128); c.stroke(); c.beginPath(); c.moveTo(k * 64 + 128, 0); c.lineTo(k * 64, 128); c.stroke(); } });
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, alphaTest: .5, side: THREE.DoubleSide, roughness: .85, metalness: 0 }));
    m.receiveShadow = true; m.frustumCulled = false; g.add(m);
  }
  if (post.length) {   // steel posts, one instanced draw call
    const pg = new THREE.CylinderGeometry(.04, .05, 1.5, 5, 1), I = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: .5, metalness: .6 }), post.length), M = new THREE.Matrix4();
    post.forEach((p, i) => { M.makeTranslation(p.x, p.y + .6, p.z); I.setMatrixAt(i, M); }); I.castShadow = true; I.receiveShadow = true; I.frustumCulled = false; g.add(I);
  }
  // ---- 3. the start: a wand pair on the line, two banners on the fence, the finish timing board
  const banner = { v: [], uv: [], i: [] };
  const plane = (o, x0, z0, x1, z1, h, y0) => { const q = o.v.length / 3; const ya = world.height(x0, z0) + y0, yb = world.height(x1, z1) + y0; o.v.push(x0, ya, z0, x1, yb, z1, x1, yb + h, z1, x0, ya + h, z0); o.uv.push(0, 0, 1, 0, 1, 1, 0, 1); o.i.push(q, q + 1, q + 2, q, q + 2, q + 3); };
  const sx = world.centre(0);
  plane(banner, sx - 30, -10, sx - 22, -10, 2.2, 1.6);   // COLD SMOKE, left of the start
  plane(banner, sx + 22, -10, sx + 30, -10, 2.2, 1.6);   // and right
  if (banner.v.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(banner.v, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(banner.uv, 2)); geo.setIndex(banner.i); geo.computeVertexNormals();
    const map = tex(512, 128, (c, w, h) => { c.fillStyle = '#1b2330'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.font = '900 84px Arial Black, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('COLD SMOKE', w / 2, h / 2 + 4); c.fillStyle = '#ff4a1c'; c.fillRect(0, h - 14, w, 14); });
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .8 }));
    m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; g.add(m);
  }
  { const pg = new THREE.CylinderGeometry(.035, .035, 1.6, 5, 1), I = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: 0xff4a1c, roughness: .6 }), 4), M = new THREE.Matrix4(); [[-4.5, -2], [-4.5, 2], [4.5, -2], [4.5, 2]].forEach(([dx, dz], i) => { const x = world.centre(0) + dx, z = dz; M.makeTranslation(x, world.height(x, z) + .8, z); I.setMatrixAt(i, M); }); I.castShadow = true; I.frustumCulled = false; g.add(I); }   // start wands
  const fx = world.centre(world.FINISH), fy = world.height(fx, world.FINISH);
  const boardMap = tex(256, 128, (c, w, h) => { c.fillStyle = '#111418'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.font = '900 40px Arial Black, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FINISH', w / 2, h * .35); c.font = '700 26px Arial, sans-serif'; c.fillStyle = '#ff4a1c'; c.fillText('COLD SMOKE', w / 2, h * .75); });
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, .12), new THREE.MeshStandardMaterial({ color: 0xffffff, map: boardMap, roughness: .6 }));
  board.position.set(fx - 13, fy + 2.1, world.FINISH - 6); board.rotation.y = .25; board.castShadow = true; g.add(board);
  g.userData = { posts: post.length, dyeSegments: dye.i.length / 6, netQuads: net.i.length / 6 };
  return { group: g };
}
