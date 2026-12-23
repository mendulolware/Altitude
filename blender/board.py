"""The surfboard: 1.80 m squash tail with three fins, lofted and painted straight from numbers, no bake. RES=1024 for a draft.  sh run.sh board"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from body import *
s=reset();RES=int(os.environ.get('RES','2048'));Z0,Z1=-.85,.95;L=Z1-Z0
YEL=V(1.0,.565,.004);NIGHT=V(.016,.022,.040);ICE=V(.115,.235,.43);WHT=V(.80,.81,.79);INK=V(.012,.012,.014);WOOD=V(.36,.22,.10)
UK=np.array([0,.012,.05,.14,.30,.48,.66,.80,.90,.96,.99,1.]);WK=np.array([.062,.082,.112,.164,.216,.240,.226,.172,.106,.054,.022,.003])
wid=lambda u:np.maximum(.002,curve(UK,WK,np.clip(u,0,1)))
def rock(z):return np.where(z>0,.128*np.clip(z/Z1,0,1)**2.7,.052*np.clip(z/Z0,0,1)**2.2)      # src/surf/rig.js stands the feet on the same curve
def thick(u):return .010+.053*np.clip(1-np.abs(2*np.clip(u*.97+.015,0,1)-1)**2.6,0,1)**.75
def loft(nu,nv):
    u=.5-.5*np.cos(np.linspace(0,np.pi,nu));u=.55*u+.45*np.linspace(0,1,nu);z=Z0+u*L;w=wid(u);t=thick(u);r=rock(z);a=np.linspace(0,2*np.pi,nv,endpoint=False);P=[]
    for i in range(nu):
        c,q=np.cos(a),np.sin(a);up=q>=0;ex=np.where(up,2/2.25,2/(3.2+2.6*(1-u[i])));x=w[i]*np.sign(c)*np.abs(c)**ex;ap=.40-.12*np.clip(1-u[i]*2.2,0,1);y=np.where(up,t[i]*(ap+(1-ap)*np.abs(q)**(2/2.6)),t[i]*ap*(1-np.abs(q)**(2/2.6)));con=np.where(up,0,.0035*np.clip(1-(x/w[i])**2,0,1)*np.clip(1-np.abs(u[i]-.42)/.4,0,1))
        P.append(np.stack([x,-np.full(nv,z[i]),r[i]+y+con],-1))
    P=np.concatenate(P);F=[(i*nv+j,(i+1)*nv+j,(i+1)*nv+(j+1)%nv,i*nv+(j+1)%nv) for i in range(nu-1) for j in range(nv)];F+= [tuple(range(nv)),tuple(range((nu-1)*nv,nu*nv))[::-1]];return P,F
def obj(name,P,F):me=bpy.data.meshes.new(name);me.from_pydata(P.tolist(),[],F);o=bpy.data.objects.new(name,me);s.collection.objects.link(o);clean(o);return o
def uvs(o,fn):
    uv=o.data.uv_layers.new(name='UVMap');v=verts(o);a=np.empty((len(o.data.loops),2))
    for f in o.data.polygons:
        up=f.normal.z>-.08
        for i in f.loop_indices:a[i]=fn(v[o.data.loops[i].vertex_index],up)
    uv.data.foreach_set('uv',a.ravel())
plan=lambda p,up:((p[0]/.52+.5)*.5+(0 if up else .5),(-p[1]-Z0)/L)
P,F=loft(110,72);B=obj('board',P,F);uvs(B,plan)
# --- tail pad: three pieces of grooved foam with an arch bar and a kick
def pad_h(x,z):return .0045+.0065*np.exp(-(x/.022)**2)+.024*sstep(-.735,-.795,z)
def padm(x0,x1,z0,z1,n=26,m=64):
    X,Z=np.meshgrid(.5-.5*np.cos(np.linspace(0,np.pi,n))**1.,.5-.5*np.cos(np.linspace(0,np.pi,m)));k=.94-.20*(1-Z)**2;zz=z0+(z1-z0)*Z-.018*np.abs(X-.5)*0;xx=(x0+(x1-x0)*X)*k;e=np.minimum(np.minimum(X,1-X)*(x1-x0),np.minimum(Z,1-Z)*(z1-z0));u=(zz-Z0)/L;t=thick(u);w=wid(u);ap=.40-.12*np.clip(1-u*2.2,0,1);dk=rock(zz)+t*(ap+(1-ap)*np.clip(1-np.abs(xx/w)**2.25,0,1)**(1/2.6));y=dk+pad_h(xx,zz)*sstep(-.001,.006,e)-.002*(e<=0)
    P=np.stack([xx.ravel(),-zz.ravel(),y.ravel()],-1);F=[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(m-1) for i in range(n-1)];o=obj('pad',P,F);uvs(o,lambda p,up:plan(p,True));return o
pads=[padm(-.150,-.052,-.800,-.515),padm(-.049,.049,-.812,-.505),padm(.052,.150,-.800,-.515)]
# --- fins: raked foils
def fin(x,z,h,b,cant,toe):
    n,m=22,12;P=[];t=np.linspace(0,1,m)
    for q in t:
        lead=b*.5-b*(1.05*q+.42*q**3)*.95;chord=b*(1-q)**.62*(1-.18*q)+.004;a=np.linspace(0,2*np.pi,n,endpoint=False);c=.5+.5*np.cos(a);th=.0046*np.sqrt(np.clip(c,0,1))*(1-c)*3.6*(1-.72*q)+.0004;zz=lead-chord*(1-c);yy=-h*q;xx=np.sign(np.sin(a))*th
        ca,sa=np.cos(cant),np.sin(cant);X=xx*ca-yy*sa*0+(-yy)*sa;Y=yy*ca+xx*sa;ct,st=np.cos(toe),np.sin(toe);P.append(np.stack([x+X*ct+zz*st,-(z+zz*ct-X*st),rock(np.array(z))+.006+Y],-1))
    P=np.concatenate(P);F=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(m-1) for j in range(n)]+[tuple(range((m-1)*n,m*n))];o=obj('fin',P,F);uvs(o,lambda p,up:(.012+.02*(p[1]-P[:,1].min())/.2,.985));return o
fins=[fin(0,-.735,.112,.108,0,0),fin(.148,-.520,.110,.108,.10,-.05),fin(-.148,-.520,.110,.108,-.10,.05)]
# --- paint: colour, roughness and height for deck (left half) and bottom (right half)
DEC=np.load(os.path.join(ROOT,'blender','decals.npz'));DEC={k:DEC[k].astype(np.float32)/255 for k in DEC.files}
def decal(name,u,v,h):
    a=DEC[name];H_,W_=a.shape;k=H_/h;x=u*k+W_/2-.5;y=H_/2-.5-v*k;i=np.floor(x).astype(int);j=np.floor(y).astype(int);fx,fy=x-i,y-j;g=lambda j,i:np.where((i>=0)&(j>=0)&(i<W_)&(j<H_),a[np.clip(j,0,H_-1),np.clip(i,0,W_-1)],0);return (g(j,i)*(1-fx)+g(j,i+1)*fx)*(1-fy)+(g(j+1,i)*(1-fx)+g(j+1,i+1)*fx)*fy
mix=lambda c,k,m:c*(1-m[:,None])+k*m[:,None];aa=lambda d,w=.0008:sstep(w,-w,d)
g=(np.arange(RES)+.5)/RES;UU,VV=np.meshgrid(g,g);UU=UU.ravel();VV=VV.ravel();bot=UU>=.5;x=((UU%.5)*2-.5)*.52;z=Z0+VV*L;u=VV;w=wid(u);e=w-np.abs(x);Q=np.stack([x,z,bot*3.],-1);n=len(x)
sm=lambda q,sd:np.clip(sstep(.30,.92,q+.42*fbm(Q*V(5.5,3.2,1),5,sd))+sstep(.1,.5,noise(Q*V(520,300,1),sd+3)*.6+noise(Q*V(210,120,1),sd+4)*.4)*sstep(.2,.6,q+.42*fbm(Q*V(5.5,3.2,1),5,sd))*.35,0,1)
deck=np.tile(WHT,(n,1));a=sm(np.clip((z-.38)/.48,-.6,1.3),801);deck=mix(deck,ICE*1.15,a);deck=mix(deck,NIGHT,sm(np.clip((z-.66)/.36,-.6,1.3),811));deck=mix(deck,ICE*1.15,sm(np.clip((-.50-z)/.40,-.6,1.1),821)*.9)
deck=mix(deck,NIGHT,decal('mark',-x,z-.435,.150));deck=mix(deck,NIGHT,aa(np.abs(e-.016)-.0016));deck=mix(deck,WOOD*(1+.3*noise(np.stack([x*900,z*14,x*0],-1),5))[:,None],aa(np.abs(x)-.0020))
btm=np.tile(YEL,(n,1));btm=mix(btm,NIGHT,sm(np.clip((z-.30)/.55,-.6,1.3),831));btm=mix(btm,NIGHT,decal('ski',-(z+.02),x,.150));btm=mix(btm,YEL,decal('mark',x,z-.60,.190));btm=mix(btm,NIGHT,aa(np.abs(e-.016)-.0016))
col=np.where(bot[:,None],btm,deck);rgh=np.full(n,.13);hgt=np.zeros(n)
wax=~bot*sstep(-.50,-.42,z)*sstep(.62,.50,z)*sstep(.030,.055,e)*np.clip(.55+.8*fbm(Q*V(7,5,1),3,841),0,1);bp=np.clip(noise(Q*V(150,150,1),842)*.65+noise(Q*V(330,330,1),843)*.5,0,1);wx=wax*sstep(.02,.4,bp);col=mix(col,V(.70,.70,.66),wx*.38);rgh=rgh+.55*wax*(.4+.6*sstep(0,.3,bp));hgt+=.0011*wx
pd=~bot&(np.abs(x)<.150)&(z>-.812)&(z<-.505);gr=np.maximum(np.abs(np.mod(x+z,.010)-.005),np.abs(np.mod(x-z,.010)-.005));col[pd]=V(.017,.018,.021);rgh[pd]=.72;hgt+=pd*.0011*sstep(.0044,.0034,gr)*sstep(-.755,-.735,z);col=mix(col,YEL,pd*np.clip(decal('cold',-x,z+.560,.013)*1.,0,1))
fz=(UU<.045)&(VV>.97);col[fz]=NIGHT*1.4;rgh[fz]=.10;ding=~pd&(noise(Q*V(38,38,1),851)>.86);rgh=rgh+.10*ding+.05*np.clip(fbm(Q*V(30,8,1),4,852),0,1)
hh=hgt.reshape(RES,RES);gy,gx=np.gradient(hh);gx/=.52*2/RES;gy/=L/RES;nn=np.stack([-gx,-gy,np.ones_like(gx)],-1);nn/=np.linalg.norm(nn,axis=-1,keepdims=True)
one=np.ones((RES,RES,1));srgb=np.where(col<.0031308,col*12.92,1.055*np.clip(col,1e-6,1)**(1/2.4)-.055)
C=img('board_c',RES,color=True);put(C,np.concatenate([srgb.reshape(RES,RES,3),one],-1));N=img('board_n',RES);put(N,np.concatenate([nn*.5+.5,one],-1));O=img('board_orm',RES);put(O,np.concatenate([one,rgh.reshape(RES,RES,1),one*0,one],-1))
M=pbr('board',C,N,O);al=[B,*pads,*fins]
for o in al:o.data.materials.clear();o.data.materials.append(M)
select(al,B);bpy.ops.object.join();print('TRIS',sum(len(p.vertices)-2 for p in B.data.polygons));export('board',[B],84)
if RES<2048:preview('bd_top',(.9,-1.5,1.5),(0,-.05,.05),42,1100,800,24);preview('bd_bot',(-.8,1.5,-1.2),(0,0,0),42,1100,800,24);preview('bd_tail',(.45,1.25,.55),(0,.65,.05),50,1100,800,24)
