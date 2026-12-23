// Rendering: sky, snow, forest, course, particles, post.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as W from './world.js';
import { createOcean } from './surf/ocean.js';
import skierGLB from '../assets/skier.glb'; import treesGLB from '../assets/trees.glb'; import impGLB from '../assets/impostors.glb';
import rocksGLB from '../assets/rocks.glb'; import propsGLB from '../assets/props.glb'; import mountGLB from '../assets/mountains.glb';
import { createCourse } from './course.js';

const AZ = 1.22, EL = .34;
export const SUN = new THREE.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL));
const glv = v => `vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`;
const SKYFN = `
vec3 skyCol(vec3 d){float h=max(d.y,0.);float s=max(dot(d,${glv(SUN)}),0.);
 vec3 c=mix(vec3(.52,.70,.95),vec3(.055,.165,.50),pow(clamp(h*1.55,0.,1.),.52));
 c=mix(c,vec3(1.06,.92,.78),.50*pow(s,9.)*(1.-smoothstep(0.,.5,h)));c+=vec3(1.,.82,.58)*(.20*pow(s,24.)+.7*pow(s,260.));return c;}`;
// Aerial perspective plus a cloud sea filling the valley, applied to every fogged material.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogV;\nuniform vec3 fogColor;uniform float fogDensity;${SKYFN}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{vec3 fw=transpose(mat3(viewMatrix))*vFogV;float L=length(fw);vec3 fd=fw/L;
 float y0=cameraPosition.y+1190.,dy=fw.y,H=85.;float a=exp(-y0/H),e=abs(dy)<1.?a:a*(1.-exp(-clamp(dy/H,-30.,30.)))/(dy/H);
 float od=L*(2.1e-5+1.9e-4*exp(-max(y0,0.)/380.))+L*.022*min(e,1.);float f=1.-exp(-od);
 vec3 fc=skyCol(normalize(vec3(fd.x,max(fd.y,.015),fd.z)));fc=mix(fc,vec3(.70,.80,.95),.55*clamp(L*.022*e,0.,1.));gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,f);}
#endif`;

{ const C = THREE.ShaderChunk, a = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const s = i => `getShadow(directionalShadowMap[${i}],directionalLightShadows[${i}].shadowMapSize,directionalLightShadows[${i}].shadowIntensity,directionalLightShadows[${i}].shadowBias,directionalLightShadows[${i}].shadowRadius,vDirectionalShadowCoord[${i}])`;
  if (!C.lights_fragment_begin.includes(a)) throw new Error('three.js shadow code changed');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(a, `
#if UNROLLED_LOOP_INDEX == 0
 if(receiveShadow){vec2 e=abs(vDirectionalShadowCoord[0].xy-.5);float k=smoothstep(.43,.49,max(e.x,e.y));float f=1.;if(k<1.)f=${s(0)};if(k>0.)f=mix(f,${s(1)},k);directLight.color*=f;}
#else
 directLight.color=vec3(0.);
#endif`); }
function detailTexture() {           // tiling fbm: xy = normal, z = height
  const N = 512, h = new Float32Array(N * N), r = W.rng(5);
  for (let o = 0, f = 6, a = 1; o < 6; o++, f *= 2, a *= .55) {
    const g = new Float32Array(f * f).map(() => r() * 2 - 1);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0; let s = u - i, t = v - j; s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t); const k = (i + 1) % f, l = (j + 1) % f; h[y * N + x] += a * ((g[j * f + i] * (1 - s) + g[j * f + k] * s) * (1 - t) + (g[l * f + i] * (1 - s) + g[l * f + k] * s) * t); }
  }
  const d = new Uint8Array(N * N * 4), c = v => Math.max(0, Math.min(255, v * 127 + 128));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (a, b) => h[((b + N) % N) * N + (a + N) % N], k = (y * N + x) * 4; d[k] = c((q(x - 1, y) - q(x + 1, y)) * 2.6); d[k + 1] = c((q(x, y - 1) - q(x, y + 1)) * 2.6); d[k + 2] = c(h[y * N + x] * .6); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const SX = -600, SZ = -220, SW = 1200, SH = 3400;
function billowTexture(n = 512) {     // cloud tops: domes on domes, tiling, 0..1
  const h = new Float32Array(n * n), r = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (const [c, w] of [[7, .50], [17, .27], [41, .14], [97, .09]]) { const px = [], py = [], ps = []; for (let i = 0; i < c * c; i++) { const x = i % c, y = i / c | 0; px.push(x + r(x, y, c)); py.push(y + r(x, y, c + 1)); ps.push(.62 + .38 * r(x, y, c + 2)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n * c, y = j / n * c, X = x | 0, Y = y | 0; let m = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = (X + a + c) % c, v = (Y + b + c) % c, k = v * c + u, dx = px[k] - u + X + a - x, dy = py[k] - v + Y + b - y; m = Math.max(m, ps[k] * (1 - (dx * dx + dy * dy) * .82)); } h[j * n + i] += w * Math.sqrt(m); } }
  const d = new Uint16Array(n * n); let lo = 9, hi = 0; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < h.length; i++) d[i] = THREE.DataUtils.toHalfFloat((h[i] - lo) / (hi - lo));
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function shadeTexture() {            // far-field tree shadows (red) and contact occlusion (green), 1 m per texel
  const c = document.createElement('canvas'); c.width = SW; c.height = SH; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, SW, SH); g.globalCompositeOperation = 'lighter';
  const L = Math.hypot(SUN.x, SUN.z), dx = -SUN.x / L, dz = -SUN.z / L, H = [10, 7.4, 3.9], R = [2.1, 1.8, 1.1];
  for (const t of W.trees) {
    const x = t.x - SX, z = t.z - SZ, h = H[t.type] * t.s / Math.tan(EL), r = R[t.type] * t.s;
    g.fillStyle = 'rgba(200,0,0,.8)'; g.beginPath(); g.moveTo(x - dz * r, z + dx * r); g.lineTo(x + dx * h, z + dz * h); g.lineTo(x + dz * r, z - dx * r); g.fill();
    const q = g.createRadialGradient(x, z, 0, x, z, r * 1.7); q.addColorStop(0, 'rgba(0,150,0,1)'); q.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = q; g.beginPath(); g.arc(x, z, r * 1.7, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return t;
}
function snowMaterial(detail, shade, U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tD: { value: detail }, tS: { value: shade }, uP: U.focus });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aD;varying vec2 vD;varying vec3 vW;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=aD;vW=(modelMatrix*vec4(position,1.)).xyz;vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vD;varying vec3 vW;varying vec3 vWN;uniform sampler2D tD,tS;uniform vec3 uP;float gSun=1.,gGroom=0.;
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 vec2 suv=(vW.xz-vec2(${SX}.,${SZ}.))/vec2(${SW}.,${SH}.);vec4 sh=texture2D(tS,suv);float far=smoothstep(96.,112.,distance(vW.xz,uP.xz));
 gSun=1.-sh.r*far*.92;vec3 wn=normalize(vWN);gGroom=smoothstep(-1.5,1.5,vD.y)*(1.-smoothstep(.24,.48,abs(wn.x)))*(1.-smoothstep(.60,.80,wn.z));   // no snowcat drives the side of a jump: those are shovelled

 float big=texture2D(tD,vW.xz*.013).z,mid=texture2D(tD,vW.xz*.11).z;
 vec3 alb=mix(vec3(.80,.845,.90),vec3(.86,.885,.92),big);alb*=.94+.12*mid;alb=mix(alb,alb*vec3(.955,.965,.985),gGroom);alb*=1.-sh.g*.55;diffuseColor.rgb=alb;`)
      .replace('#include <normal_fragment_maps>', `
 {vec2 p=vW.xz;float dist=length(vViewPosition);vec3 a=texture2D(tD,p*.045).xyz*2.-1.,b=texture2D(tD,p*.31).xyz*2.-1.,c=texture2D(tD,p*2.3+a.xy*.03).xyz*2.-1.;
 vec3 dr=texture2D(tD,mat2(.86,.5,-.5,.86)*p*vec2(.034,.125)+a.xy*.05).xyz*2.-1.;
 vec2 g=a.xy*mix(.46,.13,gGroom)+dr.xy*.44*(1.-gGroom)+b.xy*mix(.30,.13,gGroom)+c.xy*mix(.22,.17,gGroom)*(1.-smoothstep(8.,45.,dist));
 // corduroy: 6 cm ridges running down the piste, worn away in patches, with a seam every machine width
 float ph=(vD.x+.030*(texture2D(tD,p*.0065).z-.5)+.012*(texture2D(tD,p*.041).z-.5))*6.2832/.062,fw=fwidth(ph);float wear=smoothstep(.30,.62,texture2D(tD,p*.021+.3).z+.25*b.z);float am=gGroom*(1.-smoothstep(.9,2.6,fw))*mix(.03,.27,wear)*mix(.45,1.15,smoothstep(.25,.7,texture2D(tD,p*.0047+.6).z));
 g.x+=cos(ph)*am;float lane=fract(vD.x/5.4+.5)-.5;g.x+=gGroom*lane*exp(-lane*lane*900.)*9.;
 // long scraped arcs left by earlier skiers
 float arc=vD.x+4.5*sin(p.y*.085+floor(vD.x/7.)*2.1);float tr=fract(arc/3.1)-.5;g.x+=gGroom*(1.-wear*.6)*exp(-tr*tr*1400.)*tr*14.*(1.-smoothstep(30.,90.,dist));
 vec3 wn=normalize(vWN+vec3(g.x,0.,g.y));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );directLight.color*=gSun;'))
      .replace('#include <opaque_fragment>', `
 {float dist=length(vViewPosition);vec3 V=normalize(cameraPosition-vW),Hh=normalize(V+${glv(SUN)});float lit=clamp(dot(reflectedLight.directDiffuse,vec3(.4)),0.,1.);
 for(int i=0;i<2;i++){float sc=i==0?46.:17.;vec3 cel=floor(vW*sc);vec3 r=h33(cel);vec3 q=fract(vW*sc)-.5-(r-.5)*.5;vec3 fn=normalize(h33(cel+7.)*2.-1.+vec3(0.,.8,0.));
  float gl=smoothstep(.986,.999,dot(fn,Hh))*smoothstep(.34,.10,length(q));outgoingLight+=vec3(1.,.95,.88)*gl*lit*(i==0?9.:7.)*(i==0?1.-smoothstep(5.,16.,dist):smoothstep(6.,14.,dist)*(1.-smoothstep(24.,55.,dist)));}
 // light bleeding through the snowpack at the shadow line
 outgoingLight+=vec3(.05,.09,.16)*(1.-lit)*.35;}
#include <opaque_fragment>`);
  };
  return m;
}
function buildTerrain(mat) {
  const T = 64, g = new THREE.Group(), index = {}, X0 = -640, NX = 20, Z0 = -320, NZ = 55;
  const fine = (i, j) => { const x = X0 + (i + .5) * T, z = Z0 + (j + .5) * T; return Math.abs(x - W.centre(z)) < 100 && z > -120 && z < W.FINISH + 230; };
  for (const n of [8, 64]) { const a = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * (n + 1) + i; a.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); } index[n] = new THREE.BufferAttribute(new Uint32Array(a), 1); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const n = fine(i, j) ? 64 : 8, s = T / n, x0 = X0 + i * T, z0 = Z0 + j * T, M = n + 3, H = new Float32Array(M * M);
    for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) H[b * M + a] = W.height(x0 + (a - 1) * s, z0 + (b - 1) * s);
    const C = (n + 1) ** 2, pos = new Float32Array(C * 3), nor = new Float32Array(C * 3), ad = new Float32Array(C * 2), L = n === 64 && !fine(i - 1, j), R = n === 64 && !fine(i + 1, j), U = n === 64 && !fine(i, j - 1), D = n === 64 && !fine(i, j + 1);
    for (let b = 0, k = 0; b <= n; b++) for (let a = 0; a <= n; a++, k++) {
      const x = x0 + a * s, z = z0 + b * s, q = (b + 1) * M + a + 1; let y = H[q];
      if ((L && a === 0) || (R && a === n)) { const e = b - b % 8, f = b % 8 / 8; if (f) y = W.height(x, z0 + e) * (1 - f) + W.height(x, z0 + e + 8) * f; }
      if ((U && b === 0) || (D && b === n)) { const e = a - a % 8, f = a % 8 / 8; if (f) y = W.height(x0 + e, z) * (1 - f) + W.height(x0 + e + 8, z) * f; }
      const nx = (H[q - 1] - H[q + 1]) / (2 * s), nz = (H[q - M] - H[q + M]) / (2 * s), l = Math.hypot(nx, 1, nz), c = x - W.centre(z);
      pos.set([x, y, z], k * 3); nor.set([nx / l, 1 / l, nz / l], k * 3); ad.set([c, W.halfWidth(z) - Math.abs(c)], k * 2);
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setAttribute('aD', new THREE.BufferAttribute(ad, 2)); o.setIndex(index[n]); o.computeBoundingSphere();
    const m = new THREE.Mesh(o, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(m);
  }
  return g;
}
// Embedded bytes in the single-file build, a relative URL in the web build. Textures go through <img> because a page CSP may block fetch(blob:).
const load = async b => { const l = new GLTFLoader(); l.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img-textures' }; });
  if (typeof b === 'string') { const r = await fetch(b); if (!r.ok) throw new Error(`${b}: ${r.status}`); return l.parseAsync(await r.arrayBuffer(), ''); }
  return l.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
const meshes = o => { const a = []; o.traverse(m => m.isMesh && a.push(m)); return a; };

// Ambient occlusion (red) and sun shafts (green) at half size, blurred along surfaces and multiplied into the picture.
class DepthLight extends Pass {
  constructor(cam) {
    super(); this.cam = cam; this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const u = this.u = { tZ: { value: null }, tC: { value: null }, tA: { value: this.rt.texture }, uI: { value: cam.projectionMatrixInverse }, uK: { value: 1 }, uSun: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() } };
    const pos = `varying vec2 v;uniform sampler2D tZ,tC,tA;uniform mat4 uI;uniform float uK;uniform vec3 uSun;uniform vec2 uPx;
vec3 P(vec2 q){vec4 a=uI*vec4(vec3(q,texture2D(tZ,q).r)*2.-1.,1.);return a.xyz/a.w;}`;
    const mat = f => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: pos + f, depthTest: false, depthWrite: false });
    this.a = new FullScreenQuad(mat(`
void main(){vec2 m=v+.5*uPx;vec3 p=P(m);float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),o=0.;
 if(-p.z<70.){vec3 r=P(m+vec2(uPx.x,0.)),l=P(m-vec2(uPx.x,0.)),t=P(m+vec2(0.,uPx.y)),b=P(m-vec2(0.,uPx.y));vec3 X=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,Y=abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b;vec3 N=normalize(cross(X,Y));
  float R=mix(.38,1.5,smoothstep(3.,30.,-p.z)),px=min(R*uK/-p.z,.14);for(int i=0;i<12;i++){float a=(float(i)+n)*2.399963,q=sqrt((float(i)+.5)/12.);vec2 d=vec2(cos(a)*uPx.x/uPx.y,sin(a))*q*px;vec3 w=P(m+d)-p;float L=length(w);o+=max(0.,dot(w,N)/(L+1e-4)-.10-.0006*-p.z)*(1.-smoothstep(R*.6,R*1.8,L));}
  o=o/12.*(1.-smoothstep(45.,70.,-p.z));}
 float s=0.;if(uSun.z>0.){vec2 d=(uSun.xy-v)/20.,q=v+d*n;for(int i=0;i<20;i++){vec2 c=clamp(q,0.,1.);s+=step(.99999,texture2D(tZ,c).r)*step(distance(c,q),.25)*(1.-float(i)/26.);q+=d;}vec2 e=(uSun.xy-v)*vec2(uPx.y/uPx.x,1.);s=s/20.*exp(-dot(e,e)*2.2)*uSun.z;}
 gl_FragColor=vec4(clamp(1.-o*2.1,0.,1.),s,0.,1.);}`));
    this.b = new FullScreenQuad(mat(`
void main(){float z=-P(v).z,w=0.;vec2 s=vec2(0.);for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 q=v+(vec2(x,y)-.5)*uPx*2.;float k=exp(-abs(-P(q).z-z)/(.04*z+.05)*3.)+1e-4;s+=texture2D(tA,q).rg*k;w+=k;}s/=w;
 vec3 c=texture2D(tC,v).rgb;c*=mix(vec3(.40,.50,.68),vec3(1.),s.r);c+=vec3(1.,.83,.60)*s.g*.34;gl_FragColor=vec4(c,1.);}`));
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.u.uPx.value.set(1 / w, 1 / h); }
  render(r, write, read) {
    const u = this.u, s = u.uSun.value.copy(this.cam.position).addScaledVector(SUN, 1000).project(this.cam); const f = SUN.dot(this.cam.getWorldDirection(new THREE.Vector3()));
    u.uSun.value.set(s.x * .5 + .5, s.y * .5 + .5, THREE.MathUtils.smoothstep(f, .25, .7)); u.uK.value = this.cam.projectionMatrix.elements[5] / 2; u.tZ.value = read.depthTexture; u.tC.value = read.texture;
    r.setRenderTarget(this.rt); this.a.render(r); r.setRenderTarget(this.renderToScreen ? null : write); this.b.render(r);
  }
}
export async function createScene(canvas, progress) {
  const tick = async (p, t) => { progress(p, t); await new Promise(r => setTimeout(r, 0)); };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .80; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 1);
  const cam = new THREE.PerspectiveCamera(60, 1, .12, 26000), U = { focus: { value: new THREE.Vector3() }, time: { value: 0 } };
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${SKYFN}
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float r=0.,a=.5;for(int i=0;i<6;i++){r+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return r;}
void main(){vec3 v=normalize(d);vec3 c=skyCol(v);if(v.y>.01){vec2 p=v.xz/(v.y+.14);p=mat2(.8,.6,-.6,.8)*p;p*=vec2(.55,1.9);float q=fb(p+fb(p*1.7)*1.3);float cl=smoothstep(.50,.86,q)*smoothstep(.02,.22,v.y);float s=pow(max(dot(v,${glv(SUN)}),0.),6.);vec2 tp=(${glv(SUN)}.xz/(${glv(SUN)}.y+.14));tp=mat2(.8,.6,-.6,.8)*tp*vec2(.55,1.9);float q2=fb(p+(tp-p)*.035+fb(p*1.7)*1.3);float sh=clamp(.62+(q-q2)*4.5-.45*smoothstep(.62,.95,q),0.,1.);c=mix(c,mix(vec3(.46,.56,.76),vec3(1.06,1.02,.98),sh)+vec3(.8,.55,.3)*s*sh,cl*.80);}
 c+=vec3(1.,.88,.7)*60.*smoothstep(.99990,.99996,dot(v,${glv(SUN)}));gl_FragColor=vec4(c,1.);}` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  { const e = new THREE.Scene(), s = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), skyMat); e.add(s); const f = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(.62, .66, .74) })); f.rotation.x = -Math.PI / 2; f.position.y = -2; e.add(f); const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(e, .02, .1, 100).texture; scene.environmentIntensity = .82; }

  const sun = new THREE.DirectionalLight(new THREE.Color(1, .87, .70), 6.6); sun.castShadow = true; const SR = 38, SM = 4096; Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 10, far: 420 }); sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -.0002; sun.shadow.normalBias = .022; sun.shadow.radius = 2; scene.add(sun, sun.target);
  const sun2 = sun.clone(), SR2 = 124; sun2.shadow.camera = new THREE.OrthographicCamera(-SR2, SR2, SR2, -SR2, 10, 760); sun2.shadow.mapSize.set(SM, SM); sun2.shadow.bias = -.0004; sun2.shadow.normalBias = .07; sun2.shadow.radius = 3.2; sun2.shadow.autoUpdate = false; scene.add(sun2, sun2.target);
  const sq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), SUN), sqi = sq.clone().invert(), tmp = new THREE.Vector3();
  function placeSun(c) { const t = SR * 2 / SM; tmp.copy(c).applyQuaternion(sqi); tmp.x = Math.round(tmp.x / t) * t; tmp.y = Math.round(tmp.y / t) * t; tmp.applyQuaternion(sq); sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(SUN, 210); sun.target.updateMatrixWorld(); }

  await tick(.1, 'Grooming the piste');
  scene.add(buildTerrain(snowMaterial(detailTexture(), shadeTexture(), U)));
  await tick(.4, 'Waking the forest');
  const [sk, tr, im, rk, pr, mt] = await Promise.all([skierGLB, treesGLB, impGLB, rocksGLB, propsGLB, mountGLB].map(load));
  await tick(.8, 'Setting gates');
  for (const g of [sk, tr, im, rk, pr, mt]) for (const m of meshes(g.scene)) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m.material[k]) m.material[k].anisotropy = Math.min(8, maxAniso);

  const det = detailTexture(), mount = meshes(mt.scene)[0]; mount.position.set(0, -820, 1300); mount.material.roughness = 1; mount.material.metalness = 0; { const m = mount.material; m.normalMapType = THREE.ObjectSpaceNormalMap; m.map.colorSpace = THREE.NoColorSpace; m.normalScale.set(1, 1); m.onBeforeCompile = s => { s.uniforms.tD = { value: det }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;uniform sampler2D tD;').replace('#include <color_fragment>', 'vec3 wn=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;vec2 ax=abs(wn.x)>abs(wn.y)?vM.zy:vM.xy;float st=wn.z;\n vec3 m4=texture2D(tD,vM.xz*.00033).xyz*2.-1.,m5=texture2D(tD,ax*.00011+.4).xyz*2.-1.;vec2 wq=m4.xy*.10+m5.xy*.16;vec3 m1=texture2D(tD,ax*vec2(.00095,.00022)+wq).xyz*2.-1.,m2=texture2D(tD,vec2(ax.x*.00041+ax.y*.0003,ax.y*.0021)+wq*1.7).xyz*(2.*(.55+.6*m5.z))-(.55+.6*m5.z),m3=texture2D(tD,ax*mat2(.8,.6,-.6,.8)*vec2(.0052,.0034)+wq).xyz*2.-1.;\n // snow holds where the face lies back: broad fields, then gullies, then ledges\n vec3 m6=texture2D(tD,vec2(ax.x*.0135+ax.y*.004,ax.y*.0062)+wq*2.3).xyz*2.-1.,m7=texture2D(tD,ax*vec2(.034,.021)+wq).xyz*2.-1.;float hold=st*1.55-.84+m1.z*.24+m2.z*.24+m3.z*.36+m6.z*.42+m7.z*.26+m4.z*.30+clamp((vM.y-700.)/2600.,-.3,.3)+(sampledDiffuseColor.b-.5)*.9;float px=max(fwidth(hold)*.7,.018);float sn=smoothstep(-px,px,hold);float dustS=smoothstep(-.42,.05,hold)*.30;\n vec3 rk=mix(vec3(.050,.052,.062),vec3(.165,.150,.140),clamp(.5+m2.z*.75+m3.z*.55,0.,1.))*(1.+.5*m1.z+.45*m6.z);\n // iron-stained and slate country, in tilted beds\n float bed=texture2D(tD,vec2(.31,(vM.y+.22*vM.x+.12*vM.z)*.00062)).z*2.-1.;rk*=mix(vec3(.62,.72,.90),vec3(1.75,1.32,.98),smoothstep(-.30,.42,m4.z*.8+m5.z*.4+bed*.55))*(1.+.35*bed);diffuseColor.rgb=mix(mix(rk,vec3(.55,.60,.68),dustS),vec3(.82,.86,.92),sn);').replace('#include <normal_fragment_maps>', 'float kb=mix(1.,.30,sn);vec3 wb=normalize(vec3(wn.x*1.2+(m1.x*.35+m3.x*.55)*kb*(abs(wn.x)>abs(wn.y)?.3:1.),wn.y*1.2+(m1.x*.35+m3.x*.55)*kb*(abs(wn.x)>abs(wn.y)?1.:.3),wn.z+(m2.y*.55+m3.y*.35)*kb));normal=normalize((viewMatrix*vec4(wb.x,wb.z,-wb.y,0.)).xyz);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=sampledDiffuseColor.r;reflectedLight.directSpecular*=sampledDiffuseColor.r;reflectedLight.indirectDiffuse*=mix(.6,1.15,sampledDiffuseColor.g);reflectedLight.indirectSpecular*=sampledDiffuseColor.g;').replace('#include <opaque_fragment>', 'float mi=smoothstep(35.,-135.,vM.y+150.*(texture2D(tD,vM.xz*.00016).z-.5)+60.*(texture2D(tD,vM.xz*.0007).z-.5));outgoingLight=mix(outgoingLight,vec3(.74,.82,.94),mi*mi*(3.-2.*mi));\n#include <opaque_fragment>'); }; } scene.add(mount);   // the lower snowfields sink into the cloud's mist

  // cloud sea filling the valley below the finish: rounded tops, marched as relief so near billows hide the ones behind
  const sea = new THREE.Mesh(new THREE.CircleGeometry(15000, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.time, tC: { value: billowTexture() } }, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float uT;uniform sampler2D tC;${SKYFN}
const float T=420.;const vec3 S=${glv(SUN)};
float H(vec2 p,float l){vec2 q=p/6400.+vec2(uT*.0005,0.);float b=textureLod(tC,q,l).r,c=textureLod(tC,mat2(.8,.6,-.6,.8)*q*.31+.37,max(l-1.6,0.)).r;float e=textureLod(tC,q.yx*.11+.71,0.).r;float x=b*(.26+.50*c+.40*e)+.42*(c-.45)+.62*(e-.42)+.10,y=x-.16;x=.12*b+.5*(y+sqrt(y*y+.012));x*=.92;return (x<.6?x:1.-.4*exp((.6-x)*2.5))*T-T;}
void main(){vec3 v=w-cameraPosition;float L=length(v);vec3 d=v/L;float dy=min(d.y,-.012);float l=clamp(log2(L*.0012*512./6400.*2./max(-dy*3.,.25)),0.,5.);
 float R=min(T/-dy,5200.),st=R/42.,t=0.,pt=0.,g=1.,pg=0.;for(int i=0;i<43;i++){vec2 q=w.xz+d.xz*t;g=dy*t-H(q,l);if(g<0.)break;pt=t;pg=g;t+=st;}
 float a0=pt,b0=t;for(int i=0;i<5;i++){float m=.5*(a0+b0);if(dy*m-H(w.xz+d.xz*m,l)<0.)b0=m;else a0=m;}t=b0;
 vec2 q=w.xz+d.xz*t;float h=H(q,l),e=26.*exp2(l*.8);vec3 N=normalize(vec3(h-H(q+vec2(e,0.),l),e*.9,h-H(q+vec2(0.,e),l)));
 float sh=1.;for(int i=1;i<7;i++){float s=float(i*i)*22.;sh=min(sh,1.-smoothstep(-20.,90.,H(q+normalize(S.xz)*s,l+.5)-h-s*S.y/length(S.xz)));}
 float k=(h+T)/T,df=clamp(dot(N,S)*.75+.25,0.,1.);
 vec3 c=mix(vec3(.17,.27,.50),vec3(.44,.56,.80),smoothstep(.05,.8,k)*(.55+.45*N.y))+vec3(1.,.86,.70)*df*mix(.10,1.,sh)*.74;c+=vec3(1.,.82,.6)*.22*pow(max(dot(d,S),0.),5.)*sh;
 float D=L+t;c=mix(c,skyCol(normalize(vec3(v.x,60.,v.z))),1.-exp(-D/17000.));
 gl_FragColor=vec4(c,smoothstep(15000.,10500.,length(w.xz-vec2(0.,1300.)))*smoothstep(120.,900.,L));}` }));
  sea.position.set(0, -940, 1300); sea.renderOrder = 1; scene.add(sea);

  // --- skiers: woven, coated, leather and mirrored materials over one shared texture set; Claude's copy has the yellow dyed orange
  function bibNumber(s) {   // printed over the baked 07; fills the middle half of the square
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 1024; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.font = '700 700px Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center';
    const m = g.measureText(s), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, k = 512 / h; g.setTransform(k * .92, 0, 0, k, 512, 512 + 256 - m.actualBoundingBoxDescent * k); g.fillText(s, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
  }
  function dress(root, dye) {
    const wind = { value: 0 }, made = {};
    for (const m of meshes(root)) {
      const o = m.material, k = o.name; m.material = made[k] ||= (() => {
        const x = new THREE.MeshPhysicalMaterial({ name: k, map: o.map, normalMap: o.normalMap, normalScale: o.normalScale, roughnessMap: o.roughnessMap, metalnessMap: o.metalnessMap, roughness: 1, metalness: 1, envMapIntensity: 1.1 });
        if (k === 'cloth') { x.sheen = .55; x.sheenRoughness = .45; x.sheenColor.setRGB(.30, .33, .40); } if (k === 'suit') { x.sheen = .5; x.sheenRoughness = .4; x.sheenColor.setRGB(.34, .40, .52); } if (k === 'shell') { x.clearcoat = .55; x.clearcoatRoughness = .16; } if (k === 'lens') { x.clearcoat = 1; x.clearcoatRoughness = .03; x.iridescence = .8; x.iridescenceIOR = 1.8; x.envMapIntensity = 1.6; }
        const cloth = k === 'cloth', suit = k === 'suit', skin = k === 'leather'; if (cloth || suit) { x.side = THREE.DoubleSide; x.shadowSide = THREE.BackSide; }   // loose edges show a dark lining, never daylight
        x.onBeforeCompile = s => {
          s.uniforms.uT = U.time; s.uniforms.uW = wind; s.uniforms.tD = { value: det }; if (dye && cloth) s.uniforms.tN = { value: bibNumber('12') };
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB,vBN;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvB=position;vBN=normal;${cloth ? 'transformed+=normal*uW*.0022*(1.+sin(position.y*36.+uT*47.)*sin(position.x*23.-position.z*19.+uT*31.));' : ''}`).replace('void main() {', 'uniform float uT,uW;\nvoid main() {');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB,vBN;uniform float uT,uW;uniform sampler2D tD,tN;')
            .replace('#include <map_fragment>', `#include <map_fragment>\n${cloth || suit ? 'if(!gl_FrontFacing)diffuseColor.rgb=vec3(.012,.014,.02);' : ''}${dye && cloth ? `vec2 nb=vec2(vB.z<-.10?-vB.x:vB.x,vB.y-1.190)/(vB.z<-.10?.149:.115)-vec2(0.,vB.z<-.10?.054:-.023);float no=0.;if(abs(nb.x)<.68&&abs(nb.y)<.56){diffuseColor.rgb=mix(vec3(.97,.548,.004),diffuseColor.rgb,smoothstep(.12,.75,diffuseColor.r));no=texture2D(tN,nb*.5+.5).r;}` : ''}${dye ? '{vec3 c=diffuseColor.rgb;float y=smoothstep(.25,.6,(min(c.r,c.g*1.5)-c.b)/(c.r+.001));diffuseColor.rgb=mix(c,c.r*vec3(.92,.17,.055),y);}' : ''}${dye && cloth ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.022,.040),no);' : ''}
vec3 bn=abs(vBN);vec2 fu=bn.x>bn.y&&bn.x>bn.z?vB.zy:bn.y>bn.z?vB.xz:vB.xy;vec3 fd=texture2D(tD,fu*3.1).xyz*2.-1.;diffuseColor.rgb*=1.+${cloth ? '.16' : '.05'}*fd.z;`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 g=vec3(0.);vec3 dx=normalize(dFdx(vViewPosition)),dy=normalize(dFdy(vViewPosition));${cloth ? `
 // twill lines, faded out before they can alias, and wind ripples running down the loose cloth
 vec2 f1=vec2(dot(fu,vec2(.8,.6)),0.)*6.2832/.0021;float w1=fwidth(f1.x);g.x+=cos(f1.x)*.16*(1.-smoothstep(.8,2.4,w1));
 g.xy+=uW*.20*vec2(cos(vB.y*36.+uT*47.)*sin(vB.x*23.-vB.z*19.+uT*31.),sin(vB.y*36.+uT*47.)*cos(vB.x*23.-vB.z*19.+uT*31.));g.xy+=fd.xy*.05;` : suit ? `
 // the knit of a race suit: fine wales crossed by courses, gone before they can alias
 vec2 kp=fu*6.2832/.0017;float w1=max(fwidth(kp.x),fwidth(kp.y)),kf=1.-smoothstep(.7,2.2,w1);g.xy+=vec2(cos(kp.x)*.14,cos(kp.y*.5+sin(kp.x)*.9)*.10)*kf+fd.xy*.03;` : skin ? 'vec3 lg=texture2D(tD,fu*14.).xyz*2.-1.;g.xy+=lg.xy*.30;' : 'g.xy+=fd.xy*.012;'}
 normal=normalize(normal+g.x*dx+g.y*dy);}`);
        }; x.customProgramCacheKey = () => k + !!dye; return x;
      })();
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    }
    return wind;
  }
  const partner = clone(sk.scene), wind = [dress(sk.scene, false), dress(partner, true)]; partner.visible = false; scene.add(partner);

  // --- forest: card trees near, normal-mapped billboards beyond
  const FACE = 'gl_FrontFacing ? 1.0 : - 1.0', noFlip = s => s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(FACE, '1.0'));
  const near = [], far = [], domes = [], NEAR = 112, DOME = 48; const mats = [0, 1, 2].map(() => new Float32Array(16));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), L = new THREE.Quaternion(), V = new THREE.Vector3();
  for (const t of W.trees) { M.compose(P.set(t.x, t.y - .12, t.z), Q.setFromAxisAngle(UP, t.a).premultiply(L.setFromAxisAngle(V.set(Math.cos(t.a * 7), 0, Math.sin(t.a * 7)), .035 * Math.sin(t.a * 31))), S.setScalar(t.s * (1 + .15 * Math.sin(t.a * 53))).setY(t.s)); t.m = new Float32Array(M.elements); if (Math.sin(t.a * 97) > 0) { S.x *= -1; S.z *= -1; } M.compose(P, Q.identity(), S); t.b = new Float32Array(M.elements); }   // each tree its own girth and lean; half the distant ones are mirrored
  const SWAY = '#include <begin_vertex>\nfloat wp=uT*1.3+instanceMatrix[3].x*.7+instanceMatrix[3].z*.3;transformed.xz+=vec2(sin(wp),cos(wp*.8))*.0016*position.y*position.y*.5+sin(wp*3.+position.x*3.)*.008*length(position.xz);', cushion = s => { s.uniforms.uT = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;varying vec3 vC,vN,vL;varying float vH;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(position.x,.55,position.z));vN=objectNormal;').replace('#include <begin_vertex>', SWAY + 'vC=position+instanceMatrix[3].xyz;vL=position;vH=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);'); s.uniforms.tD = { value: det };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC,vN,vL;varying float vH;uniform sampler2D tD;').replace('#include <color_fragment>', `#include <color_fragment>
{float ao=mix(.42,1.,smoothstep(0.,1.7,length(vL.xz)))*mix(.55,1.,smoothstep(0.,3.5,vL.y));vec3 sky=mix(vec3(.50,.62,.86),vec3(1.),smoothstep(-.3,.8,vN.y));diffuseColor.rgb*=ao*(.93+.12*vH);diffuseColor.rgb*=mix(vec3(1.),sky,.45);}`).replace('#include <normal_fragment_maps>', `{vec3 a=texture2D(tD,vC.xz*.9).xyz*2.-1.,b=texture2D(tD,vC.xy*2.7).xyz*2.-1.;normal=normalize(normal+normalize(dFdx(vViewPosition))*(a.x*.30+b.x*.22)+normalize(dFdy(vViewPosition))*(a.y*.30+b.y*.22));}`); };
  const leaf = {}; for (let i = 0; i < 3; i++) {
    const node = tr.scene.getObjectByName('tree' + i), cap = 700, set = []; let shared = null;
    for (const m of meshes(node)) {
      const mat = m.material; if (mat.name === 'cushion' && !leaf[mat.uuid]) { leaf[mat.uuid] = 1; mat.metalness = 0; mat.onBeforeCompile = cushion; } if (mat.map && !leaf[mat.uuid]) {
        leaf[mat.uuid] = 1; mat.alphaTest = .42; mat.transparent = false; mat.depthWrite = true; mat.alphaToCoverage = true; mat.side = THREE.DoubleSide; mat.metalness = 0; mat.roughness = .85;
        mat.onBeforeCompile = s => { s.uniforms.uT = U.time; noFlip(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 V=normalize(vViewPosition);float bk=pow(max(dot(-V,(viewMatrix*vec4(${glv(SUN)},0.)).xyz),0.),4.);outgoingLight+=diffuseColor.rgb*vec3(1.,.80,.55)*bk*.30;}\n#include <opaque_fragment>`); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', SWAY); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'vec2 tx=vMapUv*vec2(2048.,512.);float lod=.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx))));diffuseColor.a*=1.+max(0.,lod)*.28;\n#include <alphatest_fragment>'); };
      }
      if (mat.name === 'cushion') { const I = domes[i] = new THREE.InstancedMesh(m.geometry, mat, 260); I.receiveShadow = true; I.frustumCulled = false; scene.add(I); continue; }   // rounded snow, only where its thickness shows
      const I = new THREE.InstancedMesh(m.geometry, mat, cap); if (shared) I.instanceMatrix = shared; else shared = I.instanceMatrix; I.castShadow = I.receiveShadow = true; I.frustumCulled = false; scene.add(I); set.push(I);
    }
    near.push(set);
    const m = meshes(im.scene.getObjectByName('imp' + i))[0], mat = m.material; mat.alphaTest = .5; mat.color.setScalar(1.4); mat.transparent = false; mat.depthWrite = true; mat.alphaToCoverage = true; mat.metalness = 0; mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = s => { noFlip(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 V=normalize(vViewPosition);float bk=pow(max(dot(-V,(viewMatrix*vec4(${glv(SUN)},0.)).xyz),0.),4.);outgoingLight+=diffuseColor.rgb*vec3(1.,.80,.55)*bk*.30;}\n#include <opaque_fragment>`); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec2 bd=normalize(cameraPosition.xz-instanceMatrix[3].xz);vec3 objectNormal=vec3(bd.x,0.,bd.y)*sign(instanceMatrix[0][0]);').replace('#include <begin_vertex>', 'vec3 transformed=vec3(position.x*bd.y,position.y,-position.x*bd.x);'); };
    const I = new THREE.InstancedMesh(m.geometry, mat, W.trees.length); I.frustumCulled = false; scene.add(I); far.push(I);
  }
  const last = new THREE.Vector3(1e9, 0, 0);
  function updateForest(c) {
    if (last.distanceToSquared(c) < 25) return; last.copy(c); if (sun2.target.position.distanceToSquared(c) > 100) { sun2.target.position.copy(c); sun2.position.copy(c).addScaledVector(SUN, 380); sun2.target.updateMatrixWorld(); sun2.shadow.needsUpdate = true; } const a = [0, 0, 0], b = [0, 0, 0], e = [0, 0, 0];
    for (const t of W.trees) { const i = t.type, d2 = (t.x - c.x) ** 2 + (t.z - c.z) ** 2; if (d2 < DOME * DOME && e[i] < 260) domes[i].instanceMatrix.array.set(t.m, 16 * e[i]++); if (d2 < NEAR * NEAR && a[i] < 700) near[i][0].instanceMatrix.array.set(t.m, 16 * a[i]++); else if (t.z > c.z - 160) far[i].instanceMatrix.array.set(t.b, 16 * b[i]++); }
    for (let i = 0; i < 3; i++) { domes[i].count = e[i]; domes[i].instanceMatrix.needsUpdate = true; for (const I of near[i]) { I.count = a[i]; I.instanceMatrix.needsUpdate = true; } far[i].count = b[i]; far[i].instanceMatrix.needsUpdate = true; }
  }
  const inst = (src, list, shadow = true) => meshes(src).map(m => { const I = new THREE.InstancedMesh(m.geometry, m.material, list.length); m.material.metalness = 0; list.forEach((q, i) => I.setMatrixAt(i, q)); I.castShadow = I.receiveShadow = shadow; I.computeBoundingSphere(); scene.add(I); return I; });
  const mk = (x, y, z, a = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, a), new THREE.Vector3(s, s, s));
  for (let i = 0; i < 3; i++) inst(rk.scene.getObjectByName('rock' + i), W.rocks.filter(r => r.type === i).map(r => mk(r.x, r.y - .12 * r.s, r.z, r.a, r.s)));
  // glTF turns Blender's -Y front into +z; course furniture must face up the hill.
  const pairs = []; const gateI = {}; for (const red of [true, false]) { const l = []; W.gates.forEach((g, i) => { if (g.red === red) for (const s of [-1, 1]) { const x = g.x + s * (W.GATE_HALF + .45); pairs.push({ i, x, z: g.z, red, k: l.length, a: 0, v: 0, y: W.height(x, g.z) }); l.push(mk(x, W.height(x, g.z), g.z, Math.PI)); } }); gateI[red] = inst(pr.scene.getObjectByName(red ? 'gate_red' : 'gate_blue'), l)[0]; { const m = gateI[red].material; m.emissive.setScalar(1); m.emissiveMap = m.map; m.emissiveIntensity = red ? .40 : .58;
    m.onBeforeCompile = s => { s.uniforms.uT = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
 {float k=max(0.,1.-pow(position.x/.41,2.))*smoothstep(.75,.95,position.y)*sign(normal.z),q=instanceMatrix[3].x*3.+instanceMatrix[3].z,a=cos(position.y*6.+position.x*7.+uT*8.+q),b=cos(position.y*13.-position.x*11.+uT*13.+q);objectNormal.xy-=k*vec2(.30*a-.22*b,.26*a+.26*b);}`).replace('#include <begin_vertex>', `#include <begin_vertex>
 {float k=pow(max(0.,1.-pow(position.x/.41,2.)),.7)*smoothstep(.75,.95,position.y),q=instanceMatrix[3].x*3.+instanceMatrix[3].z;transformed.z+=k*(.030+.026*sin(position.y*6.+position.x*7.+uT*8.+q)+.014*sin(position.y*13.-position.x*11.+uT*13.+q));}`); }; } }   // sun through the fabric
 
  const arch = pr.scene.getObjectByName('arch'); { const x = W.centre(W.FINISH); arch.position.set(x, W.height(x, W.FINISH), W.FINISH); }
  const chalet = pr.scene.getObjectByName('chalet'), start = chalet.clone(); { const z = W.FINISH + 75, x = W.centre(z) + 44; chalet.position.set(x, W.height(x, z) - .3, z); chalet.rotation.y = Math.PI * .86; start.position.set(24, W.height(24, -14) - .1, -14); start.rotation.y = -1.15; }
  const course = createCourse(THREE, W).group; scene.add(course);   // blue lines, safety nets, banners and the finish board
  for (const o of [arch, chalet, start]) { scene.add(o); for (const m of meshes(o)) { m.castShadow = m.receiveShadow = true; m.material.metalness = 0; if (o !== arch) m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*smoothstep(.30,.55,diffuseColor.r-diffuseColor.b)*smoothstep(.2,.4,diffuseColor.r)*1.6;'); }; } }   // lamplight behind the windows
  const tw = []; for (let z = -60; z <= W.FINISH + 120; z += 92) tw.push({ z, y: W.height(W.LIFT_X, z) }); inst(pr.scene.getObjectByName('tower'), tw.map(t => mk(W.LIFT_X, t.y, t.z)));
  const cableY = z => { const q = Math.min(tw.length - 1.001, Math.max(0, (z + 60) / 92)), i = q | 0, f = q - i; return tw[i].y * (1 - f) + tw[i + 1].y * f + 11.28 - 7 * f * (1 - f); };
  for (const s of [-2.6, 2.6]) { const p = []; for (let z = -60; z <= tw.at(-1).z; z += 7.6667) p.push(new THREE.Vector3(W.LIFT_X + s, cableY(z), z)); const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), p.length * 2, .032, 5), new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: .6 })); scene.add(c); }
  const chN = 112, chI = inst(pr.scene.getObjectByName('chair'), Array.from({ length: chN }, () => mk(0, 0, 0)))[0]; chI.frustumCulled = false; const LZ = tw.at(-1).z + 60;
  function updateLift(t) { for (let i = 0; i < chN; i++) { let q = (i / chN * 2 * LZ + t * 2.6) % (2 * LZ); const up = q < LZ, z = up ? LZ - 60 - q : q - LZ - 60; chI.setMatrixAt(i, M.compose(P.set(W.LIFT_X + (up ? 2.6 : -2.6), cableY(z) - .05, z), Q.setFromAxisAngle(UP, up ? Math.PI : 0), S.setScalar(1))); } chI.instanceMatrix.needsUpdate = true; }

  // --- spray, powder puffs and drifting crystals
  const N = 2600, pp = new Float32Array(N * 3), pa = new Float32Array(N * 3), pv = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N).fill(1), pg = new THREE.BufferGeometry(); let head = 0;
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aP', new THREE.BufferAttribute(pa, 3));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 900 }, uS: { value: new THREE.Vector3() }, uB: { value: [new THREE.Vector3(), new THREE.Vector3()] } },
    // spray between the lens and a racer thins out, or it reads as white paint on the suit
    vertexShader: 'attribute vec3 aP;uniform float uH;uniform vec3 uB[2];varying vec2 vP;void main(){vec4 m=modelViewMatrix*vec4(position,1.);float c=1.;for(int i=0;i<2;i++){vec3 b=(viewMatrix*vec4(uB[i],1.)).xyz;float e=length(m.xy/max(.3,-m.z)-b.xy/max(.3,-b.z))*-b.z;c*=mix(1.,.12+.88*smoothstep(.30,1.15,e),smoothstep(-.5,.2,m.z-b.z)*smoothstep(.8,1.6,-b.z));}vP=vec2(aP.y*c*smoothstep(.9,3.4,-m.z),aP.z);gl_Position=projectionMatrix*m;gl_PointSize=min(aP.x*uH/max(.3,-m.z),420.)*smoothstep(.25,1.4,-m.z);}',
    fragmentShader: 'varying vec2 vP;uniform vec3 uS;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;float s=n(q*5.+vP.y*50.)*.5+n(q*13.+vP.y*90.)*.3+n(q*34.+vP.y*70.)*.2;float a=smoothstep(1.,.05,r+1.15*(s-.5))*vP.x;if(a<.004)discard;float l=clamp(.52+dot(vec2(q.x,-q.y),uS.xy)*1.25+(s-.5)*.5,0.,1.);float b=pow(max(-uS.z,0.),3.);gl_FragColor=vec4(mix(vec3(.40,.53,.78),vec3(1.12,1.06,.98),l)+vec3(1.,.86,.66)*b*.28*(1.-a),a);}' });
  const puffs = new THREE.Points(pg, pm); puffs.frustumCulled = false; puffs.renderOrder = 5; scene.add(puffs);
  function puff(x, y, z, vx, vy, vz, size, a, t) { const i = head = (head + 1) % N; pp.set([x, y, z], i * 3); pv.set([vx, vy, vz], i * 3); pa.set([size, a, Math.random()], i * 3); life[i] = max[i] = t; puffs.geometry.userData[i] = a; }
  function updatePuffs(dt) { for (let i = 0; i < N; i++) { if (life[i] <= 0) { pa[i * 3 + 1] = 0; continue; } life[i] -= dt; const k = Math.exp(-2.4 * dt), j = i * 3; pv[j] = pv[j] * k + .5 * dt; pv[j + 1] = pv[j + 1] * k - 3.6 * dt; pv[j + 2] *= k; pp[j] += pv[j] * dt; pp[j + 1] += pv[j + 1] * dt; pp[j + 2] += pv[j + 2] * dt; pa[j] += dt * 1.1 * pa[j]; const f = Math.max(0, life[i] / max[i]); pa[j + 1] = pg.userData[i] * f * Math.min(1, (1 - f) * 9 + .35); } pg.attributes.position.needsUpdate = pg.attributes.aP.needsUpdate = true; }
  { const n = 1400, a = new Float32Array(n * 3).map(() => Math.random() * 40), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const f = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.time, uH: pm.uniforms.uH }, vertexShader: 'uniform float uT,uH;varying float a;void main(){vec3 p=position+vec3(sin(uT*.6+position.y)*.6+uT*.5,-uT*.7,cos(uT*.5+position.x)*.6);p=mod(p-cameraPosition,40.)-20.+cameraPosition;vec4 m=viewMatrix*vec4(p,1.);float d=-m.z;a=smoothstep(20.,8.,d)*smoothstep(.6,2.,d)*(.25+.75*pow(.5+.5*sin(uT*3.+position.x*9.),6.));gl_Position=projectionMatrix*m;gl_PointSize=max(1.4,.014*uH/max(d,.5));}', fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.95,.85),a*.8*smoothstep(1.,.2,r));}' })); f.frustumCulled = false; scene.add(f); }

  // --- ski tracks: independent quads whose edge normals tilt inward so they light as grooves
  const TN = 2400, tp = new Float32Array(TN * 12), tn = new Float32Array(TN * 12), tu = new Float32Array(TN * 8), tg = new THREE.BufferGeometry(); let th = 0; { const ix = []; for (let i = 0; i < TN; i++) { const p = i * 4; ix.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } tg.setIndex(ix); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('normal', new THREE.BufferAttribute(tn, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(tu, 2)); }
  const tc = document.createElement('canvas'); tc.width = 64; tc.height = 256; { const g = tc.getContext('2d'), im = g.createImageData(64, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) { const u = x / 63 * 2 - 1, st = W.noise(x / 2.6, Math.sin(y / 256 * 6.283) * 1.6 + 9) * .6 + W.noise(x / 1.1, Math.sin(y / 256 * 6.283) * 3 + 40) * .4, gr = W.noise(x / 2, y / 2) * .3, a = 1 - W.sstep(.62, 1, Math.abs(u) + gr * .4), rim = Math.exp(-(((Math.abs(u) - .74) / .1) ** 2)), k = 1.0 + st * .05 + gr * .06 + rim * .05; im.data.set([Math.min(255, 222 * k), Math.min(255, 231 * k), Math.min(255, 246 * k), a * (205 + 40 * Math.abs(st) + 10 * rim)], (y * 64 + x) * 4); } g.putImageData(im, 0, 0); }
  const tt = new THREE.CanvasTexture(tc); tt.wrapT = THREE.MirroredRepeatWrapping; tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8;
  const tracks = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: tt, transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide, onBeforeCompile: s => { s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', `worldPosition.xyz+=${glv(SUN)}*.16;\n#include <shadowmap_vertex>`);   // the snow just above a groove must not shadow it
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `{if(dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)<0.)normal=-normal;float u=vMapUv.x*2.-1.,q=abs(u);vec2 du=vec2(dFdx(u),dFdy(u));vec3 X=dFdx(vViewPosition),Y=dFdy(vViewPosition);vec3 T=normalize(-(X*du.x+Y*du.y)+1e-7);
 float w=exp(-pow((q-.52)/.13,2.))*1.05-exp(-pow((q-.90)/.09,2.))*.8;normal=normalize(normal-T*sign(u)*w*(1.-smoothstep(.25,.9,fwidth(u))));}`); } })); tracks.receiveShadow = true; tracks.frustumCulled = false; scene.add(tracks);
  function track(a, b, live) { const i = live === undefined ? th = (th + 1) % (TN - 4) : TN - 4 + live; let k = i * 12, m = i * 8; a.v ??= 0; b.v = a.v + Math.hypot(b.x - a.x, b.z - a.z) / 2.2;   // each ski keeps its own run of texture
    for (const e of [a, b]) for (const s of [-1, 1]) { const x = e.x + e.rx * s * e.w, z = e.z + e.rz * s * e.w; tp.set([x, W.height(x, z) + e.up, z], k); const tl = Math.min(.2, .008 / e.w), l = Math.hypot(tl, 1); tn.set([-e.rx * s * tl / l, 1 / l, -e.rz * s * tl / l], k); k += 3; tu.set([(s + 1) / 2, e === a ? a.v : b.v], m); m += 2; } tg.attributes.uv.needsUpdate = true; tg.attributes.position.needsUpdate = tg.attributes.normal.needsUpdate = true; }
  function clearTracks() { tp.fill(0); tg.attributes.position.needsUpdate = true; }
  function updateGates(dt) { let ch = false; for (const p of pairs) { if (Math.abs(p.a) + Math.abs(p.v) < .002) continue; p.v += (-90 * p.a - 5 * p.v) * dt; p.a += p.v * dt; ch = true; M.makeRotationY(Math.PI).premultiply(new THREE.Matrix4().makeRotationX(p.a)).setPosition(p.x, p.y, p.z); gateI[p.red].setMatrixAt(p.k, M); gateI[p.red].instanceMatrix.needsUpdate = true; } }

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }));
  composer.addPass(new RenderPass(scene, cam)); composer.addPass(new DepthLight(cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .10, .55, 1.7); composer.addPass(bloom);
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uB: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) }, uT: { value: 0 }, uW: { value: 0 }, uU: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float uB,uT,uW,uU;uniform vec2 uC;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 d=v-uC;float r=length(d*vec2(1.5,1.));vec3 c=vec3(0.);float k=uB*smoothstep(.28,1.05,r);float j=h(gl_FragCoord.xy+uT);if(k<.002)c=texture2D(tDiffuse,v).rgb;else{for(int i=0;i<10;i++)c+=min(texture2D(tDiffuse,v-d*k*(float(i)+j)/10.).rgb,vec3(6.));c/=10.;}
 float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.14);c=.55*pow(max(c,0.)/.55,vec3(1.22));c*=mix(vec3(.96,.99,1.05),vec3(1.03,1.,.96),smoothstep(.1,.9,l));vec2 q=v-.5;c*=1.-.50*dot(q,q)*1.35;if(uW>0.){vec2 w=v*vec2(3.2,2.)+vec2(uT*.5,-uT*.9);float n=vn(w)*.5+vn(w*2.3+7.)*.28+vn(w*5.1+3.)*.15+vn(w*11.)*.07;c=mix(c,mix(vec3(.60,.68,.80),vec3(.86,.90,.95),n),smoothstep(0.,.45,uW*1.5-.75*n-.30*v.y));}   // powder over the lens
 if(uU>0.){vec2 w=v*vec2(3.4,2.)+vec2(sin(uT*1.7)*.35,-uT*1.3);float n=vn(w+vn(w*1.3-uT*.8)*1.6)*.55+vn(w*2.7+vn(w*2.1+uT)*1.2)*.30+vn(w*6.3-uT*2.)*.15,b=0.;for(int i=0;i<3;i++){float k=9.+float(i)*8.;vec2 q=vec2(v.x*1.78+.06*sin(uT*3.+v.y*9.+float(i)*2.),v.y-uT*(.55-.12*float(i)))*k,g=floor(q),f=fract(q)-.5-.3*vec2(h(g)-.5,h(g+7.)-.5);float r=.03+.13*pow(h(g+3.),3.),e=length(f);b+=step(.74,h(g+11.))*(smoothstep(r,r*.4,e)*.35+smoothstep(r*.45,0.,length(f-vec2(-.3,.4)*r))*.7)*smoothstep(.2,.7,n+.25);}
  float up=smoothstep(-.1,1.1,v.y+.25*(n-.5));vec3 u=mix(vec3(.004,.030,.036),vec3(.045,.27,.26),up*up)+vec3(.30,.44,.42)*smoothstep(.50,.80,n)*(.25+.75*up)+vec3(.55,.75,.72)*b*(.35+.65*up);c=mix(c,u,smoothstep(0.,.5,uU*1.5-.6*n-.3*(1.-v.y)));}   // held under: green murk, torn foam and rising bubbles
 c*=1.+(h(gl_FragCoord.xy*.7+uT*61.)-.5)*.035;gl_FragColor=vec4(c,1.);}` });
  composer.addPass(grade); composer.addPass(new OutputPass()); composer.addPass(new FXAAPass()); let pr_ = Math.min(devicePixelRatio, 1.5);
  function resize(q = pr_) { pr_ = q; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(q); renderer.setSize(w, h, false); composer.setPixelRatio(q); composer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); pm.uniforms.uH.value = h * q / (2 * Math.tan(cam.fov * Math.PI / 360)); }
  resize(); addEventListener('resize', () => resize());
  // --- the other sport: everything on the mountain steps aside for the sea, the peaks stay
  const snowy = scene.children.filter(o => !o.isLight && ![sky, mount, puffs, sun.target, sun2.target].includes(o)), aim2 = c => { sun2.target.position.copy(c); sun2.position.copy(c).addScaledVector(SUN, 380); sun2.target.updateMatrixWorld(); sun2.shadow.needsUpdate = true; }; let surfing = false, ocean = null;
  function sport(surf) { if (surf && !ocean) scene.add((ocean = createOcean({ SKYFN, SUN, U, det })).group); surfing = surf; last.set(1e9, 0, 0); aim2(new THREE.Vector3(0, 0, surf ? -5000 : 0)); for (const o of snowy) if (surf) { o.userData.was = o.visible; o.visible = false; } else o.visible = o.userData.was ?? o.visible; if (ocean) ocean.group.visible = surf; sk.scene.visible = !surf; mount.position.set(0, surf ? -120 : -820, 1300); for (let i = 0; i < N; i++) life[i] = 0; }
  const focus = new THREE.Vector3();
  function render(dt, center, fwd) {
    if (surfing) { U.time.value += dt; grade.uniforms.uT.value = U.time.value % 10; focus.copy(center); placeSun(focus); mount.position.z = 1300 + .9 * center.z; /* peaks drift with the rider at 90% speed, so the ride never passes them */ updatePuffs(dt); sky.position.copy(cam.position); cam.updateMatrixWorld(); pm.uniforms.uB.value[0].copy(center).y += .7; pm.uniforms.uB.value[1].set(0, -9999, 0); pm.uniforms.uS.value.copy(SUN).transformDirection(cam.matrixWorldInverse); renderer.info.reset(); composer.render(dt); return; }
    U.time.value += dt; grade.uniforms.uT.value = U.time.value % 10; focus.copy(center).addScaledVector(fwd, 25); U.focus.value.copy(focus); placeSun(focus); updateForest(focus); updateLift(U.time.value); updatePuffs(dt); updateGates(dt); sky.position.copy(cam.position); cam.updateMatrixWorld(); [sk.scene, partner].forEach((g, i) => { const b = pm.uniforms.uB.value[i]; if (g.visible) g.getWorldPosition(b).y += .7; else b.set(0, -9999, 0); }); pm.uniforms.uS.value.copy(SUN).transformDirection(cam.matrixWorldInverse); renderer.info.reset(); composer.render(dt);
  }
  return { THREE, scene, cam, renderer, sport, get sea() { return ocean; }, cloneSkier: () => { const c = clone(sk.scene); c.visible = true; return c; }, load, meshes, dress, skier: sk.scene, partner, wind, render, resize, puff, track, clearTracks, pairs, grade, get ratio() { return pr_; } };
}
