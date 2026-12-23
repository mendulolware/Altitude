import { build } from 'esbuild'; import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
const art = n => readFileSync(`docs/brand/${n}.svg`, 'utf8').trim();
const html = readFileSync('src/index.html', 'utf8').replace('%ICON%', () => encodeURIComponent(art('icon'))).replace('%MARK%', () => art('mark').replace('<svg', '<svg aria-hidden="true"')).replace('%LOGO%', () => art('logo')), opt = { entryPoints: ['src/main.js'], bundle: true, format: 'esm', target: 'es2022', minify: true };
// OUT=dir moves the output (for comparing builds); REPACK=1 packs the GLBs smaller in the single-file build only. assets/ is never written.
const OUT = process.env.OUT || 'dist', REPACK = process.env.REPACK || '', RP = { w: REPACK === '1' || REPACK === 'weights', n: REPACK === '1' || REPACK === 'normals' };
/** Skin weights as u8 (summed to exactly 255) and normals as i16, both normalized. Rebuilds the binary chunk tightly; any other attribute is copied as is. */
function repackGlb(buf, doW = true, doN = true) {
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.toString('utf8', 20, 20 + jl)), bo = 20 + jl, bin = buf.subarray(bo + 8, bo + 8 + buf.readUInt32LE(bo));
  const acc = json.accessors, bv = json.bufferViews, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }, CT = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
  const toW = new Set(), toN = new Set();
  for (const m of json.meshes) for (const p of m.primitives) { const w = p.attributes.WEIGHTS_0, n = p.attributes.NORMAL; if (doW && w !== undefined && acc[w].componentType === 5126) toW.add(w); if (doN && n !== undefined && acc[n].componentType === 5126 && acc[n].type === 'VEC3') toN.add(n); }
  const elemOf = a => CT[a.componentType] * NC[a.type], start = a => { const v = bv[a.bufferView]; return { o: (v.byteOffset || 0) + (a.byteOffset || 0), st: v.byteStride || elemOf(a) }; };
  const out = []; let len = 0; const put = b => { const pad = (4 - len % 4) % 4; if (pad) { out.push(Buffer.alloc(pad)); len += pad; } const at = len; out.push(b); len += b.length; return at; };
  const views = [];
  for (let ai = 0; ai < acc.length; ai++) {
    const a = acc[ai]; if (a.sparse) throw new Error('sparse accessor ' + ai + ' is not repacked');
    const n = a.count, v = bv[a.bufferView], { o, st } = start(a); let data, a2 = { ...a }, stride = 0, byteStride;
    if (toW.has(ai)) {
      data = Buffer.alloc(n * 4); stride = 4;
      for (let i = 0; i < n; i++) { const p = o + i * st, w = [bin.readFloatLE(p), bin.readFloatLE(p + 4), bin.readFloatLE(p + 8), bin.readFloatLE(p + 12)], sum = w[0] + w[1] + w[2] + w[3] || 1, q = w.map(x => Math.floor(x / sum * 255)), fr = w.map((x, c) => x / sum * 255 - q[c]); let rest = 255 - q[0] - q[1] - q[2] - q[3]; while (rest > 0) { let best = 0; for (let c = 1; c < 4; c++) if (fr[c] > fr[best]) best = c; q[best]++; fr[best] = -1; rest--; } for (let c = 0; c < 4; c++) data[i * 4 + c] = q[c]; }
      Object.assign(a2, { componentType: 5121, normalized: true });
    } else if (toN.has(ai)) {
      data = Buffer.alloc(n * 8); stride = 6; byteStride = 8;
      for (let i = 0; i < n; i++) { const p = o + i * st, x = bin.readFloatLE(p), y = bin.readFloatLE(p + 4), z = bin.readFloatLE(p + 8), l = Math.hypot(x, y, z) || 1, d = i * 8; data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x / l * 32767))), d); data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(y / l * 32767))), d + 2); data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(z / l * 32767))), d + 4); }
      Object.assign(a2, { componentType: 5122, normalized: true });
    } else {
      stride = elemOf(a); data = Buffer.alloc(n * stride);
      if (st === stride) bin.copy(data, 0, o, o + n * stride); else for (let i = 0; i < n; i++) bin.copy(data, i * stride, o + i * st, o + i * st + stride);
    }
    const at = put(data); views.push({ buffer: 0, byteOffset: at, byteLength: data.length, ...(byteStride ? { byteStride } : {}), ...(v?.target ? { target: v.target } : {}) });
    Object.assign(a2, { bufferView: views.length - 1, byteOffset: 0 }); acc[ai] = a2;
  }
  (json.images || []).forEach(im => { if (im.bufferView === undefined) return; const v = bv[im.bufferView]; const at = put(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); views.push({ buffer: 0, byteOffset: at, byteLength: v.byteLength }); im.bufferView = views.length - 1; });
  json.bufferViews = views; json.buffers = [{ byteLength: len }];
  const jsonStr = Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, ' ')), binOut = Buffer.concat(out), head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsonStr.length + 8 + binOut.length, 8);
  jh.writeUInt32LE(jsonStr.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(binOut.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, jsonStr, bh, binOut]);
}
// 1. one file that runs from disk by double click
const r = await build({ ...opt, write: false, loader: { '.glb': 'binary' } }); mkdirSync(OUT, { recursive: true });
// the binary loader writes each GLB as base64 text in the bundle: swap that text for the repacked file (esbuild plugins would copy every byte over a pipe and cost ~10 s)
let js = r.outputFiles[0].text; if (REPACK) for (const f of readdirSync('assets').filter(f => f.endsWith('.glb'))) { const orig = readFileSync('assets/' + f); const key = orig.toString('base64'); if (!js.includes(key)) throw new Error(f + ' is not in the bundle as base64'); js = js.replace(key, () => repackGlb(orig, RP.w, RP.n).toString('base64')); }
writeFileSync(`${OUT}/Fall Line.html`, html.replace('/*BUNDLE*/', () => js.replaceAll('</script', '<\\/script')));
// 2. separate files for hosting
await build({ ...opt, outdir: `${OUT}/web`, loader: { '.glb': 'file' }, assetNames: '[name]', publicPath: './' });
writeFileSync(`${OUT}/web/index.html`, html.replace('<script type="module">/*BUNDLE*/</script>', '<script type="module" src="./main.js"></script>'));
