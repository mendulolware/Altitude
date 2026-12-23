// Water in the air: the burst where the lip lands, spindrift off the crest, and the sheet a rail throws in a turn.
import * as THREE from 'three';
const clamp01 = v => Math.min(1, Math.max(0, v));
const hash = `float hs(float n){return fract(sin(n)*43758.5453);}`;
/** Everything the wave throws up by itself. Each drop's flight is worked out from the clock alone, so nothing is stored or updated. */
export function createBurst({ u, WAVE, N2, LIGHT }) {
  const N = 3400, id = new Float32Array(N * 3).map((_, i) => i % 3 ? Math.random() : i / 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(id, 3));
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `${WAVE}${N2}${hash}
uniform float uPx,uPeel;varying vec4 vS;varying vec3 vP;varying vec2 vG;
void main(){float k=position.x/${N}.,T=mix(.75,1.75,position.y),c=uT/T+position.z,age=fract(c)*T,q=floor(c)*7.13+position.x*1.37;vec4 h=vec4(hs(q),hs(q+1.7),hs(q+3.1),hs(q+5.9));
 float fall=sqrt(2.*uH/9.81),pw=mix(.42,1.,uHol),zb=uZb-uPeel*age,a=age/T;vec3 p,v;float size,al,mist=step(.72,h.w);
 if(k<.50){float s=-uReach*(.93+.55*h.x*h.x);p=vec3(-mix(2.,4.6,uHol)*fall*(.70+.40*h.y)-.4,0.,zb+s);p.y=.35*uH*h.z*pw;v=vec3((h.y-.62)*5.,(1.2+6.4*pow(h.z,1.6))*pw,(h.w-.35)*3.4);size=mix(.22,.95,h.x*h.y)*(.5+pw*.6);al=.95*mix(.5,1.,pw);
  if(uHol<.5&&h.w<.8){s=mix(1.,-uReach*1.05,h.x);float l=clamp((1.4-s)/(uReach*.95+1.4),0.,1.);p=vec3(-5.2*(1.-pow(max(.02,1.-l*sqrt(h.y)*1.02),.42))-.1,0.,zb+s);p.y=wave(p.xz)+.12;v=vec3(-1.6-2.4*h.z,.5+2.*h.w,-.4+h.z)*(.5+l);size=mix(.07,.34,h.z*h.z)*(.6+.6*l);al=.55*sst(0.,.2,l);mist=step(.66,h.w);}}
 else if(k<.80){float s=-uReach-1.-52.*h.x*h.x;p=vec3(mix(-8.6,-1.5,h.y),0.,zb+s);p.y=wave(p.xz)-.1;v=vec3(-1.8+h.z*2.,1.+3.6*h.z*h.w,h.w-.5);size=mix(.14,.55,h.w);al=.95*exp(s*.022);if(h.w>.55){mist=1.;size=mix(.5,1.5,h.x);al*=1.25;}}
 else{float s=mix(-uReach*.7,16.,h.x);p=vec3(.15-.3*h.y,0.,zb+s);p.y=wave(p.xz)-.02;v=vec3(2.6+3.4*h.y,.9+1.7*h.z,.6*(h.w-.5));size=mix(.06,.34,h.z);al=.34*sst(17.,4.,s)*(.35+.65*step(.45,n2(vec2(p.z*.9,uT*.6))));mist=step(.12,h.w);size*=mix(.6,1.5,mist);al*=mix(.8,1.5,mist);}
 v.y=mix(v.y,v.y*.7,mist);p+=v*age*(1.-.18*age);p.y-=(mist>.5?1.6:4.6)*age*age;float ground=wave(p.xz);al*=sst(-.15,.12,p.y-ground)*sst(0.,.10,a)*sst(1.,.45,a)*sst(.6,2.4,distance(p,cameraPosition))*uLife;size*=1.+age*(mist>.5?1.7:.55);
 al*=mix(1.,.34,mist);vP=p;vG=vec2(p.y-ground,size);vS=vec4(al,mist,h.x*7.+h.y,a);vec4 e=viewMatrix*vec4(p,1.);gl_Position=al<.004?vec4(2.,2.,2.,1.):projectionMatrix*e;gl_PointSize=min(size*2.*uPx/max(.3,-e.z),380.);}`,
    fragmentShader: `${N2}${LIGHT}
varying vec4 vS;varying vec3 vP;varying vec2 vG;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q),an=vS.z*6.28;mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an));vec2 w=R*q;float a,n=n2(w*2.2+vS.z*31.)*.6+n2(w*5.5+vS.z*17.)*.4;
 if(vS.y>.5)a=sst_(1.,.0,r+.9*(n-.5))*.8;else{vec3 t=texture2D(tF,w*.21+vS.z*3.3).rgb,b=texture2D(tF,w*.62+vS.z*5.1).rgb,e=texture2D(tF,w*1.15+vS.z*1.7).rgb;float f=t.r*.42+b.r*.30+e.r*.16+max(b.b,e.b)*.34,c=r*.95+vS.w*.40+(n-.5)*.8;a=sst_(c-.12,c+.34,f)*(.72+.28*e.r);}
 a*=sst_(-.02,.04+.35*vG.y,vG.x-q.y*vG.y);if(a*vS.x<.01)discard;vec3 v=vP-cameraPosition;float L=length(v),bk=pow(max(dot(v/L,S),0.),3.);vec3 col=mix(vec3(.40,.50,.60),vec3(.86,.90,.93),clamp(.55-q.y*.45+(n-.5)*.7,0.,1.))+vec3(1.,.84,.62)*(.16+.75*bk);gl_FragColor=vec4(haze(col,v,L),a*vS.x);}` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; return p;
}
/** The sheet of water that a rail peels off in a turn: columns thrown one after another, each stretching and tearing as it flies. */
export function createFan({ u, N2, LIGHT }) {
  const C = 90, R = 11, pos = new Float32Array(C * R * 3), at = new Float32Array(C * R * 4), ix = [], q = []; for (let i = 0; i < C - 1; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j; ix.push(a, a + 1, a + R, a + 1, a + R + 1, a + R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(at, 4)); g.setIndex(ix); g.setDrawRange(0, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aQ;varying vec4 vQ;varying vec3 vP;void main(){vP=position;vQ=aQ;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: `${N2}${LIGHT}
uniform float uLife;varying vec4 vQ;varying vec3 vP;void main(){float r=vQ.x,age=vQ.z;vec2 w=vec2(vQ.y+r*.25,r*(1.1+age*.6));vec3 a=texture2D(tF,w*vec2(1.5,.30)).rgb,b=texture2D(tF,w*vec2(3.8,.80)+.37).rgb,e=texture2D(tF,w*vec2(7.,2.2)+.1).rgb;float n=n2(w*vec2(3.,2.))*.6+n2(w*vec2(8.,4.))*.4;
 float f=a.r*.40+b.r*.34+e.r*.14+max(b.b,e.b)*.36,tear=.10+r*.60+age*.75+(n-.5)*.7;float al=sst_(tear-.16,tear+.50,f+.34*(1.-r)*(1.-age))*sst_(1.,.55,r+.5*(n-.5))*min(1.,vQ.w)*(.50+.50*sst_(.2,.8,f))*sst_(.62,.30,age)*sst_(-.02,.10,r-.14*n*min(1.,age*6.));if(al<.01)discard;
 vec3 v=vP-cameraPosition;float L=length(v),bk=pow(max(dot(v/L,S),0.),3.);vec3 c=mix(vec3(.30,.42,.48),vec3(.82,.88,.91),clamp(1.5*f-.15+.2*r,0.,1.))+vec3(1.,.84,.62)*(.06+.60*bk)*(.4+f);gl_FragColor=vec4(haze(c,v,L),al*sst_(.5,1.8,L)*uLife);}` })); m.frustumCulled = false; m.renderOrder = 3;
  // loose drops, hard and bright
  const D = 2600, dp = new Float32Array(D * 3).fill(-99), dv = new Float32Array(D * 3), da = new Float32Array(D * 3), dl = new Float32Array(D), dg = new THREE.BufferGeometry(); let head = 0; dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('aQ', new THREE.BufferAttribute(da, 3));
dg.setAttribute('aV', new THREE.BufferAttribute(dv, 3));
  const drops = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `attribute vec3 aQ,aV;uniform float uPx,uLife;varying vec4 vQ;varying vec3 vP;
void main(){vP=position;vec4 e=viewMatrix*vec4(position,1.),f=viewMatrix*vec4(position-(aV-vec3(0.,0.,6.6))*.011,1.);float s=aQ.x*2.*uPx/max(.3,-e.z);vec2 d=(e.xy/-e.z-f.xy/max(.3,-f.z))*uPx;float l=min(length(d),s*2.6+1.5),w=max(s,1.5);vQ=vec4(aQ.y*min(1.,s*.6)*smoothstep(1.2,3.2,-e.z)*uLife,w/(w+l),d/max(1e-3,length(d)));gl_Position=projectionMatrix*e;gl_PointSize=min(w+l,120.);}`, fragmentShader: `${N2}${LIGHT}
varying vec4 vQ;varying vec3 vP;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;q=vec2(dot(q,vQ.zw),dot(q,vec2(-vQ.w,vQ.z)));float k=vQ.y,r=length(vec2(max(0.,abs(q.x)-(1.-k)),q.y))/k,a=sst_(1.,.1,r)*vQ.x*mix(.6,1.,k)*mix(1.,.30,clamp(.5-q.x*.6,0.,1.)*(1.-k));if(a<.01)discard;vec3 v=vP-cameraPosition;float L=length(v),bk=pow(max(dot(v/L,S),0.),3.);gl_FragColor=vec4(mix(vec3(.46,.58,.64),vec3(.92,.95,.97),.5+.5*q.y)+vec3(1.,.84,.62)*(.10+.8*bk),a);}` })); drops.frustumCulled = false; drops.renderOrder = 4;
  function drop(x, y, z, vx, vy, vz, size, a, t) { const i = head = (head + 1) % D; dp.set([x, y, z], i * 3); dv.set([vx, vy, vz], i * 3); da.set([size, a, Math.random()], i * 3); dl[i] = t; }
  let run = 0, rise = 0, cut = null;
  return { mesh: m, drops, drop, clear() { q.length = 0; dl.fill(0); g.setDrawRange(0, 0); },
    /** o: where the rail cuts and how hard it throws, or null while nothing is thrown. */
    step(dt, W, o) {
      for (const c of q) c.age += dt; if (cut && !o) cut.over += dt; while (q.length && q[0].age > 1.05) q.shift(); const l = q.at(-1);
      if (o) { if (!l || l.end || Math.hypot(o.x - l.x0, o.z - l.z0) > .07 || l.age > .05) { run += l && !l.end ? Math.min(.4, Math.hypot(o.x - l.x0, o.z - l.z0)) : .5; const jit = .74 + .34 * Math.sin(run * 3.1) * Math.sin(run * 1.27 + 1) + .08 * Math.random(); o.vx *= jit; o.vy *= jit; o.vz *= jit; rise = !l || l.end ? 0 : Math.min(1, rise + .085); o.k *= rise * rise; const c = { x0: o.x, y0: o.y, z0: o.z, vx: o.vx, vy: o.vy, vz: o.vz, k: o.k, w: W.flow(o.x, o.z) * .35, v: run, age: 0 }; if (!l || l.end) { cut = { n: 0, over: 0 }; q.push({ ...c, k: 0, cut, i: 0 }); } c.cut = cut; c.i = ++cut.n; q.push(c); while (q.length > C) q.shift(); } } else if (l) l.end = true;
      // a flick of the rail throws drops, not a scrap of sheet
      let c = 0, n = 0; for (const e of q) { const T = e.age, dr = 1 - .22 * T, whole = clamp01((e.cut.n - 8) / 16) * (1 - clamp01(e.cut.over / .15) * (1 - clamp01((e.cut.n - e.i) / 5))) * (1 - clamp01((e.cut.over - .12) / .38)); for (let j = 0; j < R; j++) { const r = j / (R - 1), s = r ** .8; pos[c * 3] = e.x0 + (e.vx * s * dr + e.w * (1 - s)) * T; const y = e.y0 + e.vy * s * T * dr - 4.9 * T * T * (.35 + .65 * s), g0 = W.height(pos[c * 3], e.z0 + e.vz * s * T), dry = clamp01((y - g0 + .10) / .16); pos[c * 3 + 1] = Math.max(y, g0 - .02); pos[c * 3 + 2] = e.z0 + e.vz * s * dr * T; at[c * 4] = r; at[c * 4 + 1] = e.v; at[c * 4 + 2] = T / 1.05; at[c * 4 + 3] = e.end ? 0 : Math.min(1, e.k) * whole * (T < .12 ? 1 : dry); c++; } n++; }
      g.setDrawRange(0, Math.max(0, n - 1) * (R - 1) * 6); g.attributes.position.needsUpdate = g.attributes.aQ.needsUpdate = true;
      for (let i = 0; i < D; i++) { if (dl[i] <= 0) { da[i * 3 + 1] = 0; continue; } dl[i] -= dt; const j = i * 3, k = Math.exp(-.5 * dt); dv[j] *= k; dv[j + 1] = dv[j + 1] * k - 9 * dt; dv[j + 2] *= k; dp[j] += dv[j] * dt; dp[j + 1] += dv[j + 1] * dt; dp[j + 2] += dv[j + 2] * dt; if (dl[i] < .15) da[j + 1] *= .85; } dg.attributes.position.needsUpdate = dg.attributes.aQ.needsUpdate = dg.attributes.aV.needsUpdate = true;
    } };
}
