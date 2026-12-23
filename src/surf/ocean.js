// Draws the wave of wave.js: the water surface out to the horizon, the thrown lip, white water and the board's wake.
import * as THREE from 'three';
import { C } from './wave.js';
import { createBurst, createFan } from './splash.js';
export const WAVE = `
uniform float uZb,uH,uHol,uReach,uT;uniform vec4 uR;uniform float uLife;
float sst(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float gro(float z){return 1.+.75*sst(0.,2400.,z);}
float steep(float s){return s<3.?1.:exp(-pow((s-3.)/22.,1.5));}
float size(float s){return uH*(.24+.76*steep(s*.72));}
float wave(vec2 p){float x=p.x,s=p.y-uZb,k=steep(s),h=size(s),gw=gro(uZb),w=mix(12.5,mix(5.4,4.7,uHol),k)*gw,e=mix(1.75,mix(2.35,3.,uHol),k);
 float u=max(0.,1.+x/w),a=min(h*pow(u,e),h*4.),b=h*(1.03+.018*sin(p.y*.83+1.)+.014*sin(p.y*1.71)+.012*sin(p.y*.37+uZb*.21))*exp(-pow(max(0.,x),2.)/(128.*gw*gw)),q=clamp(.5+.5*(b-a)/.5,0.,1.),y=b*(1.-q)+a*q-.5*q*(1.-q);
 float f=sst(-uReach*mix(.55,.92,uHol),-uReach-5.,s);if(f>0.)y=mix(y,.60*uH*sst(-8.6*gw,-5.*gw,x+.5*sin(p.y*.7))*exp(-max(0.,x+4.*gw)/(15.*gw))*mix(.45,1.,sst(-90.,-14.,s)),f);return y;}
// the rest of the set, standing still in the wave's own frame, and wind chop well away from the rider
float swell(vec2 p){float m=1.-exp(-pow(max(0.,abs(p.x+2.)-13.)/14.,2.)),z=p.y;float l=0.;for(int i=1;i<6;i++){float c=float(i)*78.+9.*sin(z/90.+float(i)*2.1),d=p.x-c;l+=1.9*(.62+.38*sin(z/130.+float(i)*1.7))*exp(-d*d/(d<0.?70.:190.));}
 for(int i=1;i<4;i++){float d=p.x+float(i)*66.;l+=.7*exp(-d*d/90.);}return m*(l+.10*sin(p.x*.31+z*.17+uT*.8)+.07*sin(z*.43-p.x*.22+uT*1.1))*smoothstep(4200.,600.,length(p-vec2(0.,uZb)));}
float white(vec2 p){float gw=gro(uZb),s=p.y-uZb,a=-uReach*mix(.30,.88,uHol);return sst(a,a-3.*gw,s)*sst(-9.5*gw,-7.*gw,p.x)*sst(26.*gw,8.*gw,p.x);}
`;
const N2 = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}`;
/** Sea foam: a net of thin films round open cells, torn at three sizes. Tiles. r = net, g = fine bubbles. */
function lace(n = 1024) {
  const o = new Uint8Array(n * n * 4), r = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); }, sum = new Float32Array(n * n), fine = new Float32Array(n * n);
  for (const [c, w] of [[7, .50], [17, .34], [43, .26]]) { const px = new Float32Array(c * c), py = new Float32Array(c * c); for (let i = 0; i < c * c; i++) { px[i] = r(i % c, i / c | 0, c); py[i] = r(i % c, i / c | 0, c + 1); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let x = i / n * c, y = j / n * c; x += .16 * Math.sin(j / n * 12.566 * 3 + c); y += .16 * Math.sin(i / n * 12.566 * 4 + c * 2); const X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((Y + q) % c + c) % c * c + ((X + p) % c + c) % c, dx = X + p + px[k] - x, dy = Y + q + py[k] - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } const e = Math.sqrt(b) - Math.sqrt(a); sum[j * n + i] += w * Math.max(0, 1 - e * 2.6); if (c === 43) fine[j * n + i] = 1 - Math.sqrt(a); } }
  for (let i = 0; i < n * n; i++) { o[i * 4] = Math.min(255, sum[i] * 255); o[i * 4 + 1] = Math.max(0, Math.min(255, fine[i] * 255)); o[i * 4 + 3] = 255; }
  for (let k = 0; k < 5200; k++) { const x = r(k, 1, 9) * n | 0, y = r(k, 2, 9) * n | 0, s = 2 + 9 * r(k, 3, 9) ** 5 + 3 * r(k, 4, 9), c = Math.ceil(s); for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const v = 255 * Math.min(1, Math.max(0, (s - Math.hypot(i, j)) / 1.6)), a = (((y + j + n) % n) * n + (x + i + n) % n) * 4 + 2; if (v > o[a]) o[a] = v; } }
  const t = new THREE.DataTexture(o, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const steps = (a, b, d, far) => { const v = []; for (let x = a; x <= b + 1e-6; x += d) v.push(x); for (let x = b, e = d; x < far;) v.push(x += e *= 1.16); for (let x = a, e = d; x > -far;) v.unshift(x -= e *= 1.16); return v; };
export function createOcean({ SKYFN, SUN, U, det }) {
  const g = new THREE.Group(), glv = v => `vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`, u = { uZb: { value: 0 }, uH: { value: 3 }, uHol: { value: 0 }, uReach: { value: 6 }, uT: { value: 0 }, uR: { value: new THREE.Vector4() }, uLife: { value: 1 }, uPeel: { value: 6.6 }, uPx: { value: 600 }, tD: { value: det }, tF: { value: lace() } };
  const LIGHT = `${SKYFN}
const vec3 S=${glv(SUN)};uniform sampler2D tD,tF;
vec3 haze(vec3 c,vec3 v,float L){vec3 d=v/L;return mix(c,skyCol(normalize(vec3(d.x,max(d.y,.012),d.z))),1.-exp(-L*1.1e-4-pow(L/5200.,2.)));}
vec3 foamCol(float a,vec3 N,float ao){float d=clamp(dot(N,S)*.6+.4,0.,1.);return (mix(vec3(.26,.36,.46),vec3(.60,.70,.78),clamp(N.y*.5+.5,0.,1.))*.95+mix(vec3(.10,.17,.26),vec3(1.,.86,.68),d*d)*.62)*mix(.30,1.,ao);}
float sst_(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
/** Water seen along d: a rough mirror of the sky, dark sea through it, and sunlight coming through where it is thin. */
vec3 water(vec3 d,vec3 N,float thin,float lee,float rough){float c=max(dot(-d,N),0.);float F=.02+.98*pow(1.-c,5.*exp(-2.69*rough))/(1.+22.7*pow(rough,1.5));vec3 r=reflect(d,N);r.y=abs(r.y)+.02+rough*.6;vec3 sky=skyCol(normalize(r));float down=smoothstep(.12,-.30,reflect(d,N).y);sky=mix(sky,vec3(.020,.060,.070),down*.9);
 vec3 deep=mix(vec3(.0085,.0245,.0300),vec3(.0210,.0600,.0630),clamp(c*1.1,0.,1.));float back=pow(clamp(dot(d,S)*.5+.5,0.,1.),2.5);vec3 glow=mix(vec3(.022,.090,.082),vec3(.150,.385,.325),clamp(thin,0.,1.))*thin*(.34+2.1*back);
 vec3 q=reflect(d,N);float sp=pow(max(dot(q,S),0.),420.)*9.+pow(max(dot(q,S),0.),70.)*.16;return mix(deep+glow,sky*.95,F)+vec3(1.,.85,.62)*sp*lee;}`;
  // --- surface
  const xs = steps(-8.4, 3, .15, 9000), zs = steps(-12, 30, .28, 9000), pos = new Float32Array(xs.length * zs.length * 3), ix = []; let k = 0;
  for (const z of zs) for (const x of xs) { pos[k++] = x; pos[k++] = 0; pos[k++] = z; } const nx = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; ix.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(ix);
  const mat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `${WAVE}${N2}
varying vec3 vP,vN;varying float vW,vH;varying vec2 vC;
float bil(vec2 q){return abs(n2(q)*2.-1.);}
float churn(vec2 p){float f=white(p);if(f<=0.)return 0.;f*=sst(.30,.95,f);float s=p.y-uZb;vec2 q=vec2(p.x*.62-uT*.9,p.y*.55);q+=.5*vec2(n2(q*1.3+uT*.5),n2(q*1.3-uT*.4+9.));float b=bil(q*.9+uT*.25);b=b*(1.5-.75*b)*.46+bil(q*2.3-uT*.5)*.36+bil(q*5.1+uT*.8)*.22;return uLife*uLife*f*(b-.36)*1.5*uH*.33*sst(24.,1.,p.x)*sst(-8.6,-4.6,p.x)*mix(.30,1.,sst(-60.,-8.,s))*sst(-uReach*.72,-uReach-1.6,s);}
float chop(vec2 p){vec2 w=vec2(p.x-uT*6.5,p.y);return .045*(n2(w*vec2(.75,.42))+.55*n2(w*vec2(1.7,1.05)+7.)-.77);}
// the foam that tumbles down a crumbling face: x its mask, y its height
vec2 crumb(vec2 p){float s=p.y-uZb;if(s>2.||s<-uReach*2.||uHol>.9)return vec2(0.);float l=clamp((1.4-s)/(uReach*.95+1.4),0.,1.)*(1.-.85*uHol)*sst(-uReach*2.,-uReach*.6,s),up=clamp(wave(p)/size(s),0.,1.);vec2 q=vec2(p.x*1.1+up*2.-uT*2.2,p.y*.9);q+=.45*vec2(n2(q*1.6+uT*.7),n2(q*1.6-uT*.5+9.));float b=bil(q*1.7)*.42+bil(q*3.7-uT*.6)*.34+bil(q*7.3+uT)*.24,m=sst(1.10-l*1.2,1.30-l*1.2,up+(b-.4)*.5+.12)*sst(1.8,-.2,p.x)*sst(-14.,-9.,p.x);return vec2(m,m*m*sst(.35,.8,m)*(.05+.46*b)*(1.-.7*white(p)))*uLife;}
float Y(vec2 p){return wave(p)+swell(p)+churn(p)+crumb(p).y+chop(p)*(1.-white(p));}
void main(){vec2 p=vec2(position.x,position.z+uZb);float e=max(.07,length(position.xz)*.012),y=Y(p);vN=normalize(vec3(Y(p-vec2(e,0.))-Y(p+vec2(e,0.)),2.*e,Y(p-vec2(0.,e))-Y(p+vec2(0.,e))));vP=vec3(p.x,y,p.y);vW=wave(p);vH=churn(p)/(uH*.33);vC=crumb(p);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader: `${WAVE}${N2}${LIGHT}
varying vec3 vP,vN;varying float vW,vH;varying vec2 vC;
void main(){vec3 v=vP-cameraPosition;float L=length(v);vec3 d=v/L,N=normalize(vN);float s=vP.z-uZb,h=size(s),k=steep(s),up=clamp(vW/h,0.,1.),face=sst(1.5,-.6,vP.x)*sst(-14.,-9.,vP.x);
 // the water's own coordinates: it slides in from the front, stretches up the face and goes over
 vec2 w=vec2(vP.x+up*up*uH*.75*k-uT*${C.toFixed(2)},vP.z);float near=exp(-L*.012);
 vec2 a=texture2D(tD,w*vec2(.060,.085)+uT*.01).xy-.5,b=texture2D(tD,w*vec2(.23,.31)-uT*.018).xy-.5,c=texture2D(tD,w*vec2(.62,1.25)+vec2(uT*.03,0.)).xy-.5,far=texture2D(tD,vP.xz*.0045+uT*.004).xy-.5;
 float calm=mix(1.,.50,face*k);vec2 st=vec2(0.,n2(vec2(w.x*.35,vP.z*3.1))-n2(vec2(w.x*.35,vP.z*3.1+.35)));vec2 e=texture2D(tD,w*vec2(1.6,1.1)-uT*.03).xy-.5;vec2 r=(a*.55+b*.46+c*.26*near+e*.20*exp(-L*.05))*mix(1.,.62,face*k)+st*.26*face*k*up*near+far*.60*(1.-near);vec3 T=normalize(vec3(N.y,-N.x,0.)),B=cross(T,N);vec3 M=normalize(N+(T*r.x+B*r.y)*mix(1.,.45,sst(60.,900.,L)));
 float streak=n2(vec2(w.x*.22,vP.z*2.6))*.6+n2(vec2(w.x*.5,vP.z*6.5)+4.)*.4;float thin=pow(up,mix(6.5,4.6,uHol))*k*face*(.35+.95*streak+.4*a.x)+.045*up*k;float lee=sst(-.05,.25,dot(N,S))*sst(-8.,-14.,vP.x)+sst(.5,3.,vP.x);vec3 col=water(d,M,thin,lee,mix(.02,.24,sst(6.,140.,L)));
 col+=vec3(.024,.345,.300)*sst(.20,.85,up)*k*(.35+.65*sst(-.3,.5,dot(N,S)))*(1.-clamp(col.g*2.6,0.,.75));
 // foam: old lace drawn up the face, spill from a crumbling lip, and the white water itself
 vec2 wq=w+(a+b)*.9;float sp=1.+(1.-uLife)*1.6,l1=texture2D(tF,wq*vec2(.060,.17)/sp).r,l2=texture2D(tF,wq*vec2(.20,.55)/sp+.3).r,l3=texture2D(tF,wq*vec2(.55,1.40)+.6).r,bub=texture2D(tF,w*.9).g,patch_=n2(w*vec2(.055,.10)+7.);
 float cover=.03+.30*sst(.45,.90,patch_)+.26*sst(5.,-5.,s)*k*(1.-.45*uHol)+.30*sst(1.,14.,vP.x)*sst(8.,-8.,s);cover*=exp(-pow(max(0.,abs(vP.x)-6.)/34.,2.))*.85+.15;float net=l1*.72+l2*.42;float fm=sst(.98-cover,1.46-cover,net)*(.30+.70*sst(.12,.62,l3+.25*bub))*(.5+.5*sst(.15,.75,streak))+.10*sst(.30,.62,cover)*sst(.3,.8,l1);
 float edge=n2(w*vec2(.8,1.6))*.5+n2(w*vec2(2.6,4.)+3.)*.3+n2(w*8.)*.2,lvl=sst(.30,.62,vC.x+(edge-.5)*.55+(net+.35*l3-.55)*.45*(1.-vC.x));fm=max(fm,lvl*sst(0.,.04,vC.x));
 fm=max(fm,sst(.955,1.01,up+(edge-.5)*.10)*sst(12.,2.,s)*face*.9);
 fm*=.25+.75*uLife;float wh=white(vP.xz);float bore=sst(.22,.55,wh+(edge-.5)*.6*(1.-wh));bore*=mix(1.,.35+.65*sst(.30,.62,net+.35*edge),sst(2.,16.,vP.x));bore*=1.-.55*sst(-.12,-.42,vH)*sst(.36,.62,edge);float gone=sst(-10.,-46.,s);bore*=1.-gone*sst(.36+.22*(1.-gone),.70,n2(vP.xz*vec2(.33,.17)+uT*.12)*.55+n2(vP.xz*vec2(.95,.6)-uT*.2)*.30+(1.-net)*.22)*.96;bore*=sst(-9.8,-6.6,vP.x+(n2(vec2(vP.z*.55,uT*.7))-.5)*3.4+(edge-.5)*2.2);bore*=uLife;fm=max(fm,bore);
 for(int i=1;i<6;i++){float q=vP.x-float(i)*78.-9.*sin(vP.z/90.+float(i)*2.1);fm=max(fm,sst(.60,.80,n2(vec2(vP.z*.016+float(i)*9.,float(i))))*exp(-pow((q+1.5)/2.2,2.))*sst(.2,.6,edge)*.9);}for(int i=1;i<4;i++){float q=vP.x+float(i)*66.;fm=max(fm,exp(-pow((q-7.)/13.,2.))*sst(.30,.62,net+edge*.3)*.85);}
 float wt=max(bore,lvl);vec2 wf=w+vec2(uT*2.4,0.)*lvl;vec3 FN=normalize(N+(vec3(texture2D(tD,wf*.55).xy-.5,0.).xzy*1.6+vec3(texture2D(tD,wf*1.7).xy-.5,0.).xzy*1.6+vec3(texture2D(tD,wf*4.1).xy-.5,0.).xzy*1.2*near)*(.35+.65*wt));float grit=texture2D(tF,(wf+a*3.)*vec2(.5,.45)).r*.5+texture2D(tF,(wf+b*1.5)*1.3+.2).r*.5;float ao=clamp(.35+.9*edge+.3*bub,0.,1.)*mix(1.,.58+.62*sst(.08,.75,grit),wt*.85);
 ao*=mix(1.,.40+.60*sst(-.42,.30,vH),bore)*mix(1.,.25+.75*sst(.05,.42,vC.y),lvl*(1.-bore))*(.55+.45*sst(.25,.7,n2(w*vec2(.5,.8)+uT*.3)*.6+n2(w*vec2(1.6,2.3)-uT*.4)*.4));vec3 fc=foamCol(1.,FN,mix(1.,ao,.92));fc=mix(fc*vec3(.62,.92,.90),fc,clamp(fm*1.3-.2+bore,0.,1.));col=mix(col,fc,fm*mix(.62,.96,max(bore,lvl)));
 // the board and rider darken the water under them
 vec2 o=vP.xz-uR.xy;vec2 bd=vec2(cos(uR.z),sin(uR.z));vec2 bp=vec2(o.x*bd.x-o.y*bd.y,o.x*bd.y+o.y*bd.x);float sh=exp(-pow(length(vec2(bp.x/.42,bp.y/1.05)),2.)*1.1)*uR.w;col*=1.-.72*sh;
 gl_FragColor=vec4(haze(col,v,L),1.);}` });
  const surf = new THREE.Mesh(geo, mat); surf.frustumCulled = false; g.add(surf);
  // --- the lip: every slice left the crest when the curl passed it and has been falling since
  const A = 96, Bn = 40, lp = new Float32Array((A + 1) * (Bn + 1) * 3), li = []; for (let j = 0, q = 0; j <= A; j++) for (let i = 0; i <= Bn; i++) { lp[q++] = i / Bn; lp[q++] = 0; lp[q++] = j / A; } for (let j = 0; j < A; j++) for (let i = 0; i < Bn; i++) { const a = j * (Bn + 1) + i; li.push(a, a + 1, a + Bn + 1, a + 1, a + Bn + 2, a + Bn + 1); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setIndex(li);
  const lip = new THREE.Mesh(lg, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, vertexShader: `${WAVE}${N2}
varying vec3 vP,vN;varying vec2 vQ;varying float vA;
vec3 L(float b,float s){float a=clamp(-s/uReach,0.,1.25)*sqrt(2.*uH/9.81),t=a*b,v=mix(2.,4.6,uHol)*gro(uZb);float w=(n2(vec2(s*1.3+uZb*1.3,t*3.))-.5)*.35*b;float y=wave(vec2(.35,s+uZb))-.03+.5*t-4.905*t*t;float x=.35-v*t-.35*min(1.,t*4.);return vec3(x+w*.6,max(y+w*.4,wave(vec2(x,s+uZb))+.05),s);}
void main(){float s=mix(1.2,-uReach-2.2,position.z),b=position.x;vec3 p=L(b,s),e=L(b+.02,s)-L(b-.02,s),f=L(b,s-.1)-L(b,s+.1);vN=normalize(cross(f,e)+vec3(0.,1e-5,0.));vP=vec3(p.x,p.y,p.z+uZb);vQ=vec2(b,s);vA=clamp(-s/uReach,0.,1.25);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader: `${WAVE}${N2}${LIGHT}
varying vec3 vP,vN;varying vec2 vQ;varying float vA;
void main(){if(vA<.004||uHol<.12)discard;vec3 v=vP-cameraPosition;float L=length(v);vec3 d=v/L,N=normalize(vN);if(dot(N,d)>0.)N=-N;float t=vA*vQ.x;vec2 w=vec2(t*3.4-uT*3.4,vP.z);
 float n=n2(w*vec2(.9,2.6))*.55+n2(w*vec2(2.3,7.))*.3+n2(w*vec2(5.,17.))*.15,tip=max(vQ.x+(n-.5)*.5,sst(.80,1.,vQ.x+.12*(n-.5))*1.3);float al=1.-sst(.86,1.0,tip);vec3 tq=texture2D(tF,w*vec2(.16,.62)).rgb,tz=texture2D(tF,w*vec2(.42,1.5)+.3).rgb;float str=max(tq.r*.6+tz.r*.4,max(tq.b,tz.b)*.85);al=max(al,sst(tip*2.2-1.62,tip*2.2-1.35,str)*sst(1.2,1.0,tip)*.9);al*=sst(-uReach-2.1,-uReach-.8,vQ.y+.9*(n-.5))*sst(.45,1.5,L)*sst(.02,.10,vA)*sst(.12,.4,uHol)*uLife;if(al<.02)discard;
 vec2 r=texture2D(tD,w*vec2(.12,.50)).xy-.5,q=texture2D(tD,w*vec2(.4,1.5)).xy-.5;vec3 M=normalize(N+vec3(r.x+q.x*.5,r.y*.4,r.y+q.y*.5)*.55);vec3 col=water(d,M,.80+.55*r.x+.35*n,1.,.05);
 float f=max(sst(.66,.97,tip*.9+.10*vA),sst(.86,1.15,texture2D(tF,w*vec2(.16,.62)).r+.42*n+.30*vA*vA)*.75);f=max(f,sst(.98,1.15,vA)*.9);col=mix(col,foamCol(1.,normalize(N+vec3(q,0.).xzy),.55+.6*n),f*.95);gl_FragColor=vec4(haze(col,v,L),al);}` })); lip.frustumCulled = false; lip.renderOrder = 2; g.add(lip);
  // --- wake: the board's track, carried up the face with the water
  const WN = 72, wp = new Float32Array(WN * 6), wa = new Float32Array(WN * 6), wi = [], pts = []; for (let i = 0; i < WN - 1; i++) { const a = i * 2; wi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setAttribute('aQ', new THREE.BufferAttribute(wa, 3)); wg.setIndex(wi);
  const wake = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute vec3 aQ;varying vec3 vP,vQ;void main(){vP=position;vQ=aQ;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: `${N2}${LIGHT}
varying vec3 vP,vQ;void main(){float e=1.-abs(vQ.x);float n=n2(vP.xz*2.6)*.6+n2(vP.xz*6.+3.)*.4,f=texture2D(tF,vec2(vQ.x*.12,vQ.z*.16)).r;float g=texture2D(tF,vec2(vQ.x*.30,vQ.z*.45)+.4).r;float a=sst_(.30,.95,e*1.05+n*.7-.35-vQ.y*.5)*pow(1.-vQ.y,1.4)*sst_(0.,.10,vQ.y)*(.15+.85*sst_(.25+vQ.y*.4,.85+vQ.y*.3,f*.7+g*.6+n*.35));vec3 v=vP-cameraPosition;gl_FragColor=vec4(haze(foamCol(1.,vec3(0.,1.,0.),.35+.65*n*f*2.),v,length(v)),a*.72);}` })); wake.frustumCulled = false; wake.renderOrder = 1; g.add(wake);
  let run = 0; const cut = () => { pts.length = 0; fan.clear(); wg.setDrawRange(0, 0); };
  /** p: the rider; laid: whether the board is touching water. */
  function trail(W, p, dt, laid) {
    for (const q of pts) { q.x += W.flow(q.x, q.z) * dt; q.age += dt * (p.inTube ? 2.6 : 1); } while (pts.length && (pts[0].age > 1.5 || pts[0].x > 1.2)) pts.shift(); if (!laid) { if (pts.length) pts.at(-1).end = true; } else { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), l = pts.at(-1), n = { x: p.x - s * .62, z: p.z - c * .62, rx: c, rz: -s, w: (.08 + .15 * Math.min(1, Math.abs(p.edge)) + .08 * p.brake) * (p.inTube ? .6 : 1), age: 0 }; if (!l || l.end || Math.hypot(n.x - l.x, n.z - l.z) > .16) { run += l ? Math.hypot(n.x - l.x, n.z - l.z) : 0; n.v = run; n.head = !l || l.end; pts.push(n); if (pts.length > WN) pts.shift(); } }
    let c = 0; for (let i = 0; i < pts.length; i++) { const q = pts[i], A = pts[Math.max(0, i - 2)], B = pts[Math.min(pts.length - 1, i + 2)], tl = Math.hypot(B.x - A.x, B.z - A.z), rx = tl > .05 ? (B.z - A.z) / tl : q.rx, rz = tl > .05 ? (A.x - B.x) / tl : q.rz, w = q.w * (1 + q.age * 3.2), a = q.end || q.head ? 1 : Math.min(1, q.age / 1.5); for (const e of [-1, 1]) { const x = q.x + rx * w * e, z = q.z + rz * w * e; wp.set([x, W.height(x, z) + .035, z], c); wa.set([e, a, q.v], c); c += 3; } } wg.setDrawRange(0, Math.max(0, pts.length - 1) * 6); wg.attributes.position.needsUpdate = wg.attributes.aQ.needsUpdate = true;
  }
  const kit = { u, WAVE, N2, LIGHT }, burst = createBurst(kit), fan = createFan(kit); g.add(burst, fan.mesh, fan.drops);
  // sea smoke: freezing air over warmer water, lying along the foot of the mountains
  for (const [R, h, a, o] of [[2600, 230, .80, 0], [900, 60, .34, 5]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 96, 1, true), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vP;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `${N2}${LIGHT}
uniform float uT;varying vec3 vP;varying vec2 vU;void main(){float x=vU.x*${(R / 18).toFixed(1)},n=n2(vec2(x+uT*.02,vU.y*3.-uT*.03+${o}.))*.55+n2(vec2(x*2.7-uT*.03,vU.y*7.))*.3+n2(vec2(x*7.,vU.y*14.+uT*.05))*.15;float a=sst_(1.,.0,vU.y*1.25+(.5-n)*1.1)*sst_(0.,.10,vU.y);vec3 d=normalize(vP-cameraPosition);vec3 c=mix(skyCol(normalize(vec3(d.x,.05,d.z))),vec3(.74,.81,.90),.35);gl_FragColor=vec4(c,a*${a.toFixed(2)});}` })); m.position.y = h / 2 - h * .10; m.frustumCulled = false; m.renderOrder = -.5; m.userData.follow = true; g.add(m); }
  const smoke = g.children.filter(c => c.userData.follow);
  g.visible = false; return { group: g, fan, trail, cut, set(W, p) { u.uR.value.set(p.x, p.z, p.yaw, Math.exp(-Math.max(0, p.y - W.height(p.x, p.z)) * 1.1)); u.uZb.value = W.zb; u.uH.value = W.H; u.uHol.value = W.hol; u.uReach.value = W.reach; u.uT.value = W.t; u.uPeel.value = W.peel; u.uLife.value = W.life; for (const s of smoke) s.position.z = W.zb; }, u };
}
