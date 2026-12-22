"""Alpine backdrop ring: eroded heightfield with baked albedo + normals."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
s=reset();N=1024;S=30000.
def n2(X,Y,sd):return noise(np.stack([X.ravel(),Y.ravel(),np.full(X.size,sd*7.31)],-1),sd).reshape(X.shape)
g=(np.arange(N)/(N-1)-.5)*S;X,Y=np.meshgrid(g,g)
wx=n2(X/5200,Y/5200,1)*900+n2(X/1900,Y/1900,3)*260;wy=n2(X/5200,Y/5200,2)*900+n2(X/1900,Y/1900,4)*260
x,y=X+wx,Y+wy;h=np.zeros_like(X);a=1.;fr=1/4300.;w=np.ones_like(X);c,sn=np.cos(.6),np.sin(.6)
for o in range(9):
    r=1-np.abs(n2(x*fr,y*fr,10+o));r=r*r*w;h+=a*r;w=np.clip(r*1.7,0,1);a*=.47;fr*=2.07;x,y=c*x-sn*y,sn*x+c*y
h=h/h.max();R=np.hypot(X,Y);ring=sstep(4200,9500,R)
H=ring*(h**1.3*3300+250)*(1-.25*sstep(12500,15000,R))-900*(1-sstep(3000,6500,R))
# hydraulic-style carving: droplets routed down the heightfield, vectorised
H0=H.copy();rg=np.random.default_rng(1);dx=S/(N-1)
for it in range(26):
    n=60000;px=rg.uniform(2,N-3,n);py=rg.uniform(2,N-3,n);sed=np.zeros(n);vx_=np.zeros(n);vy_=np.zeros(n)
    for st in range(34):
        i=px.astype(int);j=py.astype(int);gx=(H[j,i+1]-H[j,i-1])/(2*dx);gy=(H[j+1,i]-H[j-1,i])/(2*dx)
        vx_=vx_*.55-gx;vy_=vy_*.55-gy;l=np.hypot(vx_,vy_)+1e-6;sl=np.hypot(gx,gy)
        cap=np.minimum(sl*5.,7.)*(st+3)/14;dq=(cap-sed)*.22;np.add.at(H,(j,i),-dq);sed+=dq
        px=np.clip(px+vx_/l,2,N-3);py=np.clip(py+vy_/l,2,N-3)
    k=(H[:-2,1:-1]+H[2:,1:-1]+H[1:-1,:-2]+H[1:-1,2:])/4;H[1:-1,1:-1]+=.12*(k-H[1:-1,1:-1])
m_=sstep(5200,9000,R);H=H0*(1-m_)+H*m_
print('eroded',H.min(),H.max(),flush=True)
rd=lambda f,k:1-np.abs(n2(X*f,Y*f,k));H+=ring*np.clip(H/900,0,1)*(rd(1/700.,60)**2*170+rd(1/300.,61)**2*85+n2(X/110,Y/110,62)*22-120)
gy,gx=np.gradient(H,dx);sl=np.hypot(gx,gy);nx,ny,nz=-gx,-gy,np.ones_like(H);l=np.sqrt(nx*nx+ny*ny+1);nx/=l;ny/=l;nz/=l
f1=n2(X/420,Y/420,40)*.5+n2(X/150,Y/150,41)*.3+n2(X/60,Y/60,42)*.2;st=n2(X/900,H/38,44)
snow=sstep(.98,.66,sl+f1*.55+st*.22)
curv=(np.roll(H,3,0)+np.roll(H,-3,0)+np.roll(H,3,1)+np.roll(H,-3,1))/4-H;snow=np.clip(snow+np.clip(curv/22,-.4,.5)*.9,0,1)
rock=V(.105,.105,.115)*(1+.45*st+.35*f1)[...,None];tree=V(.022,.040,.034)
c=rock*(1-snow[...,None])+V(.80,.84,.90)*snow[...,None];tl=sstep(520,260,H+f1*260)*sstep(1.1,.7,sl)*sstep(-.25,.05,n2(X/500,Y/500,50)+f1*.6);c=c*(1-tl[...,None]*.9)+tree*tl[...,None]*.9
occ=np.clip(1-np.clip(curv/60,0,.45),.5,1);c*=occ[...,None]
A=np.ones((N,N,4));A[...,:3]=np.where(c<.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055);C=img('mt_c',N,color=True);put(C,A)
M=384;q=np.linspace(0,N-1,M).round().astype(int)
Hb=H.copy()
for _ in range(3):Hb[1:-1,1:-1]=(Hb[:-2,1:-1]+Hb[2:,1:-1]+Hb[1:-1,:-2]+Hb[1:-1,2:]+Hb[1:-1,1:-1])/5
B=np.ones((N,N,4));B[...,0]=nx*.5+.5;B[...,1]=ny*.5+.5;B[...,2]=nz*.5+.5;Nn=img('mt_n',N);put(Nn,B)
Hq=Hb[np.ix_(q,q)];v=np.stack([X[np.ix_(q,q)],Y[np.ix_(q,q)],Hq],-1).reshape(-1,3)
F=[(j*M+i,j*M+i+1,(j+1)*M+i+1,(j+1)*M+i) for j in range(M-1) for i in range(M-1) if max(Hq[j,i],Hq[j+1,i+1])>-899]
me=bpy.data.meshes.new('mountains');me.from_pydata(v.tolist(),[],F);o=bpy.data.objects.new('mountains',me);s.collection.objects.link(o);me.polygons.foreach_set('use_smooth',[True]*len(F))
ul=me.uv_layers.new(name='UVMap');li=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',li);uv=(v[:,:2]/S+.5)*(N-1)/N+.5/N;ul.data.foreach_set('uv',uv[li].astype(np.float32).ravel())
me.materials.append(pbr('mountains',C,Nn,None));export('mountains',[o],90)
s.cycles.samples=8;preview('mountains',(0,-1500,900),(0,8000,1300),28,1200,600,16)
