import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cloth import *
s=reset()
RES=int(os.environ.get('RES','4096'));QUICK=RES<4096
mir=lambda v,sx:np.asarray(v)*np.array([sx,1,1])
def sew(name):
    with bpy.data.libraries.load(os.path.join(ROOT,'blender','garment_%s.blend'%name)) as (f,q):q.objects=[name]
    o=q.objects[0];s.collection.objects.link(o);o.modifiers.clear();o.data.materials.clear();return o
def folds(P,a,b,freq,seed,amp,joints,wrap=1.3):
    a=np.asarray(a,float);b=np.asarray(b,float);L=np.linalg.norm(b-a);d=(b-a)/L;t=(P-a)@d;Q=P-a-t[:,None]*d
    e1=np.cross(d,[0,1,.1]);e1/=np.linalg.norm(e1);e2=np.cross(d,e1);ang=np.arctan2(Q@e1,Q@e2);X=np.stack([t*freq+.5*np.sin(ang+seed),np.cos(ang)*wrap,np.sin(ang)*wrap],-1)
    X=X+.55*np.stack([noise(P*9,seed+5),noise(P*9,seed+6),noise(P*9,seed+7)],-1);r=1-np.abs(noise(X,seed));r=r**3;r2=1-np.abs(noise(X*2.1+3,seed+1));r2=r2**3;env=.22
    for jt,w in joints: env=env+np.exp(-((t-jt*L)/w)**2)
    return 1.35*amp*np.clip(env,0,1.15)*(r+.4*r2-.55)
def seam(x,w=.0035): return np.exp(-(x/w)**2)
# ---- tailoring: seams, zips and panels as height on the simulated cloth, written in rest coordinates ----
def limb_t(A,a,b):d=b-a;return ((A-a)@d)/(d@d)
def sewn(x,along,seed,gate=1.):
    """A stitched seam at x=0: a sunk line, two raised allowances and the puckering that stitching pulls into cloth."""
    pk=noise(np.stack([along*85,np.sign(x)*2.,along*0],-1),seed)*np.exp(-(np.abs(x)/.013)**1.5)
    return gate*(-.0022*seam(x,.0016)+.0009*seam(np.abs(x)-.005,.003)+.0009*pk)
def zipper(x,along,gate=1.):return gate*(.0022*sstep(.0062,.0048,np.abs(x))-.0010*sstep(.0024,.0012,np.abs(x))+.0008*sstep(.0024,.0014,np.abs(x))*np.sin(along*2100))
def crease(P,sd):r=1-np.abs(noise(P*V(46,46,46)+1.5*noise(P*21,sd)[:,None],sd+1));return .0011*(r**4-.25)+.0006*noise(P*95,sd+2)
FLAP=(.155,.062,.62)
def pocket(P):    # cargo flap on the outer thigh
    A=absx(P);t=limb_t(A,J['hip'],J['kn']);y=A[:,1]-(J['hip'][1]+t*(J['kn'][1]-J['hip'][1]));return np.maximum(np.maximum(np.abs(t-.50)-.15,np.abs(y-.010)-.056),.145-A[:,0])
def jacket_det(P):
    A=absx(P);sl=A[:,0]>.225;t=limb_t(A,J['sh'],J['el']);e=(A-J['wr'])@FA;fore=sl&(A[:,1]<.03);o=crease(P,900)
    o+=sewn(A[:,0]-(.205+.02*np.sin(P[:,2]*4)),P[:,2],11,(P[:,2]>1.33+U))                          # armhole
    o+=sewn(P[:,1]-.055,P[:,2],12,~sl&(P[:,2]<1.40+U));o+=sewn((t-.62)*.29,P[:,1],13,sl&(t>.4)&(t<.85))*.8;o+=sewn((t-.78)*.29,P[:,1],14,sl&(t>.4)&(t<.9))*.8
    o+=zipper(P[:,0],P[:,2],P[:,1]<-.04);o+=.0016*sstep(-.052,-.049,e)*fore-.0015*seam(e+.050,.0014)*fore                       # cuff band
    tab=np.maximum(np.abs(e+.030)-.013,np.abs(P[:,2]-J['wr'][2])-.030);o+=.0022*sstep(.001,-.001,tab)*fore*(A[:,0]>J['wr'][0])
    h=P[:,2]-(.952+U);o+=(.0012*np.sin(np.arctan2(P[:,0],P[:,1])*70)*sstep(.004,-.002,h)-.0020*seam(h,.0015))*~sl;return o
def bib_det(P):
    f=crease(P,930)*.8;h=P[:,2]-(BZ0+.024);f+=(.0013*np.sin(np.arctan2(P[:,0],P[:,1])*84)*sstep(.002,-.002,h)-.0014*seam(h,.0012));return f
def pants_det(P):
    A=absx(P);t=limb_t(A,J['hip'],J['kn']);out=A[:,0]>.135;o=crease(P,960);y=A[:,1]-np.interp(P[:,2],[J['an'][2],J['kn'][2],J['hip'][2]],[J['an'][1],J['kn'][1],J['hip'][1]])
    pk=pocket(P);o+=.0028*sstep(.002,-.001,pk)-.0014*seam(pk+.005,.0011);fl=(t<.44)&(pk<0);o+=.0016*fl
    o+=sewn(y-.052,P[:,2],21,out&(P[:,2]<.95+U)&(pk>.004));o+=zipper(y-.030,P[:,2],out&(P[:,2]<J['kn'][2]-.09))
    k=ln((A-(J['kn']+V(0,-.075,.005)))/V(1.05,1,1.55));o+=sewn(k-.078,np.arctan2(A[:,2]-J['kn'][2],A[:,0]-J['kn'][0])*.08,22)*1.2+.0016*sstep(.078,.074,k)
    o+=sewn(P[:,0],P[:,2],23,(P[:,1]>0)|(P[:,2]>.93+U));c=hem_z(P);o+=(.0016*sstep(.046,.043,c)-.0016*seam(c-.045,.0014))
    return o
# ---- head ----
H=V(0,-.012,1.672+U)
def helmet(P):
    d=ell(P,H+V(0,.012,0),(.122,.150,.128)); d=smin(d,ell(P,H+V(0,.055,-.055),(.108,.098,.085)),.04)
    ears=cone(absx(P),H+V(.098,.015,-.05),H+V(.092,.0,-.095),.036,.030);d=smin(d,ears,.03)
    face=box(P,H+V(0,-.155,-.085),(.088,.12,.105),.04);d=smax(d,-face,.010)
    neck=ell(P,H+V(0,.0,-.15),(.085,.10,.10));d=smax(d,-neck,.01)
    brow=np.maximum(ell(P,H+V(0,.004,.0),(.126,.158,.130)),np.maximum(np.abs(P[:,2]-H[2]-.035-P[:,1]*-.05)-.012,P[:,1]+.06));d=smin(d,brow,.008)
    ax=np.abs(P[:,0])
    for x,y0,y1,z in((.032,-.07,.02,.1),(.032,.05,.12,.08),(.075,-.045,.03,.08),(.072,.055,.105,.055)):
        A=absx(P);d=smax(d,-cone(A,H+V(x,y0,z+.03),H+V(x,y1,z+.028),.0085,.0085)+0*(ax),.006) if 0 else d
        q=np.stack([ax-x-.0,P[:,1]-np.clip(P[:,1],y0+H[1],y1+H[1])],-1);slot=np.maximum(ln(q)-.0075,-(P[:,2]-H[2]-.04))
        d=np.where(P[:,2]>H[2]+.03,smax(d,-np.maximum(slot,-(d+.016)),.004),d)
    d=d+.0022*seam(np.abs(ell(P,H+V(0,.02,-.02),(.2,.135,.118)))/1,.0022)*(P[:,2]>H[2]-.03)
    return d
def gog_c(P):return (P[:,0]/1.18)**2+((P[:,1]-H[1]+.02)/1.0)**2
def goggle_lens(P):
    r=np.sqrt(gog_c(P));z=P[:,2]-(H[2]-.022);x=np.abs(P[:,0]);hz=np.interp(x,[0,.02,.06,.095],[.036,.041,.040,.026])
    return smax(np.abs(r-.127)-.006,np.maximum(np.abs(z+.002)-hz,np.maximum(P[:,1]+.035-H[1]*0,x-.092)),.012)
def goggle_frame(P):
    r=np.sqrt(gog_c(P));z=P[:,2]-(H[2]-.022);x=np.abs(P[:,0]);hz=np.interp(x,[0,.02,.06,.10],[.041,.047,.046,.032])
    o=smax(np.abs(r-.118)-.014,np.maximum(np.abs(z+.002)-hz,np.maximum(P[:,1]+.02,x-.102)),.012)
    return smax(o,-(np.maximum(np.abs(z+.002)-hz+.010,np.maximum(x-.088,.118-r))),.004)
def strap(P):
    h=smin(ell(P,H+V(0,.012,0),(.122,.150,.128)),ell(P,H+V(0,.055,-.055),(.108,.098,.085)),.04)
    zc=H[2]-.02+(P[:,1]-H[1])*.10
    b=smax(np.abs(h-.003)-.0028,np.maximum(np.abs(P[:,2]-zc)-.0195,-(P[:,1]+.055)),.002)
    clip=np.maximum(np.abs(h-.005)-.004,np.maximum(np.abs(P[:,2]-zc)-.023,np.abs(P[:,1]-H[1]-.145)-.0+(-.02)));return smin(b,clip,.002)
def gaiter(P):
    d=smin(cone(P,(0,.008,1.49+U),(0,0,1.60+U),.078,.074),ell(P,H+V(0,-.03,-.085),(.074,.098,.075)),.04)
    return smin(d,ell(P,H+V(0,-.112,-.055),(.02,.022,.026)),.03)
def gaiter_det(P,d):return folds(P,(0,0,1.48+U),(0,-.02,1.68+U),20,201,.007,[(.2,.06),(.5,.05)],1.4)
# ---- gloves (right fist mirrored); pole runs vertically through the fist ----
FING=[(.036,1.),(.0125,1.06),(-.0115,1.02),(-.0345,.88)]
def glove(P):
    Q=P-HAND;d=box(Q,(.004,.006,.001),(.034,.043,.047),.026)
    for z,k in FING:
        a,b,c,e=(.034,-.024,z),(.012,-.051,z),(-.020,-.050,z),(-.036,-.018,z);f=cone(Q,a,b,.0162*k,.0150*k);f=np.minimum(f,cone(Q,b,c,.0147*k,.0143*k));f=np.minimum(f,cone(Q,c,e,.0143*k,.0125*k))
        f=smin(f,ell(Q,(.030,-.034,z),(.0125,.0145,.0112*k)),.004);d=smin(d,f,.0028)                          # padded first joint
    th=smin(cone(Q,(-.020,.026,.036),(-.026,-.004,.054),.0185,.0165),cone(Q,(-.026,-.004,.054),(-.010,-.040,.058),.0160,.0140),.004);d=smin(d,th,.006)
    d=smin(d,cone(Q,(.0,.035,.0),(0,.075,.002),.040,.040),.018);r=np.hypot(Q[:,0],Q[:,2]);g=smax(np.abs(r-np.interp(Q[:,1],[.06,.13],[.045,.056]))-.004,np.maximum(.066-Q[:,1],Q[:,1]-.128),.004);d=smin(d,g,.004)
    st=np.maximum(np.abs(r-np.interp(Q[:,1],[.05,.1],[.0425,.050])-.004)-.0028,np.abs(Q[:,1]-.082)-.0115);d=smin(d,st,.0015)
    guard=box(rotx(Q,(.041,-.012,.0),0),(.0405,-.006,.001),(.0045,.026,.040),.004);guard=smax(guard,-(np.abs(np.mod(Q[:,2]+.012,.024)-.012)-.0013),.0015);return smin(d,guard,.0015)
def glove_det(P,d):
    Q=P-HAND;r=1-np.abs(noise(Q*V(42,75,42),301));o=.0022*(r**3-.3)*sstep(-.02,.03,Q[:,1])+.0007*(1-np.abs(noise(Q*V(210,210,210),305)))**2
    for z in(.0243,.0005,-.023):o=o-.0010*seam(Q[:,2]-z,.0012)*(Q[:,0]>.0)
    return o-.0014*seam(Q[:,1]-.030,.0016)-.0010*seam(Q[:,0]+.006,.0012)*(Q[:,1]>-.02)
# ---- boots: overlapped shell clamped by micro-adjust buckles; the cuff leans with the shin ----
AX=J['an'][0];AXU=AX;LEAN=-22.
def shell(Q):
    y=Q[:,1];x=Q[:,0]-.004*np.clip((-y-.05)/.15,0,1);w=np.interp(y,[-.205,-.17,-.11,-.05,.03,.08,.105],[.030,.043,.0495,.0445,.0375,.0385,.034]);top=np.interp(y,[-.21,-.175,-.13,-.09,-.05,-.01,.1],[.050,.064,.078,.098,.128,.150,.150])
    z=Q[:,2];w=w*(1-.30*sstep(.35,1.05,z/top));q=np.stack([np.abs(x)-w+.020,np.abs(y+.049)-.153+.020,z-top+.020],-1);return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-.020
def boot_lo(P):
    Q=P-V(AX,0,U);d=smax(shell(Q),.006-Q[:,2],.003);b=d;x,y,z=Q.T
    lap=(x+.010+.020*np.sin(y*14))*1.;up=(z>.045)&(y<.02);d=d-.0022*sstep(-.0012,.0012,lap)*sstep(.045,.055,z)*(y<.03)                      # overlap flap
    rib=sstep(.0012,-.0012,np.abs(z-.040-.012*sstep(-.02,.08,y))-.0035);d=d-.0016*rib                                                 # moulded rail around the foot
    toe=box(Q,(0,-.212,.0125),(.0345,.016,.0125),.004);heel=box(Q,(0,.112,.0145),(.0345,.016,.0145),.004);sole=box(Q,(0,-.05,.0075),(.0345,.170,.0075),.003);tr=np.maximum(np.abs(np.mod(y,.018)-.009)-.0018,z-.0045);sole=smax(sole,-tr,.001);d=smin(np.minimum(np.minimum(toe,heel),sole),d,.003)
    for yy,zz in((-.132,.0),(-.078,.0)):
        v=y-yy+ (z-.07)*.42; band=np.abs(v)-.0078
        d=np.minimum(d,smax(np.maximum(np.abs(b-.0042)-.0018,band),np.maximum(-x-.012,.050-z),.001))                               # strap over the top
        d=np.minimum(d,smax(np.maximum(np.abs(b-.0085)-.0026,np.abs(v)-.0092),np.maximum(.012-x,.052-z),.0015))                    # lever
        rk=np.maximum(np.abs(b-.0050-.0012*np.sign(np.sin(np.arctan2(x,z-.03)*70)))-.0022,np.abs(v)-.0062);d=np.minimum(d,smax(rk,np.maximum(x+.012,.055-z),.001))   # ladder
    return np.minimum(d,cyl(Q,(-.047,.030,.122),(.047,.030,.122),.0135,.002))                                                        # cuff pivot
CR=V(AX,.030,.122+U)
def cuffQ(P):return rotx(P,CR,-LEAN)-V(AX,0,U)
def boot_cuff(P):
    Q=cuffQ(P);x,y,z=Q.T;t=np.clip((z-.13)/.215,0,1);cy=.002-.010*t;r=.0535+.0135*t;k=np.hypot(x/.94,(y-cy)/1.10);top=.345+.022*sstep(-.02,.06,y);bot=.118+.055*sstep(.02,-.06,y)-.012*sstep(.0,.06,y)
    b=k-r;d=smax(b,np.maximum(bot-z,z-top),.010);d=smax(d,-np.maximum(k-r+.0065,.29-z),.002);lap=np.where(y<.0,x+.012,-1.);d=d-.0022*sstep(-.0012,.0012,lap)*(y<cy)
    sp=np.maximum(np.abs(x)-.020,-y+.03);d=d-.0030*sstep(.0015,-.0015,sp)*sstep(.15,.16,z)*sstep(.325,.315,z);d=d+.0016*seam(np.abs(x)-.007,.0012)*(y>.03)*(z>.18)*(z<.30)      # spine
    for zz in(.196,.262):
        v=z-zz;a=np.arctan2(x,-(y-cy));d=np.minimum(d,smax(np.maximum(np.abs(b-.0042)-.0018,np.abs(v)-.0085),np.maximum(-a-.25,a-1.5),.001));d=np.minimum(d,smax(np.maximum(np.abs(b-.0090)-.0028,np.abs(v)-.0100),np.maximum(.30-a,a-1.12),.0015))
        rk=np.maximum(np.abs(b-.0050-.0012*np.sign(np.sin(a*62)))-.0022,np.abs(v)-.0068);d=np.minimum(d,smax(rk,np.maximum(-1.05-a,a+.20),.001))
    v=z-.318;st=np.maximum(np.abs(b-.0032-.0008*np.sin(v*900))-.0030,np.abs(v)-.0185);d=np.minimum(d,st);return np.minimum(d,smax(np.maximum(np.abs(b-.0080)-.0022,np.abs(v)-.0165),np.maximum(-.2-np.arctan2(x,-(y-cy)),np.arctan2(x,-(y-cy))-.75),.001))
# ---- bindings / poles ----
def binding(P):
    Q=P-V(AX,0,0)
    d=box(Q,(0,-.045,.030),(.032,.215,.010),.004)
    d=smin(d,box(rotx(Q,(0,-.235,.055),14),(0,-.235,.055),(.029,.042,.022),.010),.006);d=smax(d,-box(Q,(0,-.196,.075),(.05,.012,.020),.003),.003)
    d=np.minimum(d,box(rotx(Q,(0,.155,.062),-20),(0,.155,.062),(.028,.044,.026),.011));d=np.minimum(d,box(rotx(Q,(0,.196,.078),-24),(0,.196,.078),(.016,.036,.007),.004))
    for sx in(1,-1):
        d=np.minimum(d,cone(Q,(sx*.044,.10,.030),(sx*.047,.165,.012),.0035,.003));d=np.minimum(d,cone(Q,(sx*.034,-.255,.058),(sx*.034,-.205,.066),.008,.006))
        for y in(-.1,-.02,.05):d=smax(d,-cyl(Q,(sx*.018,y,.036),(sx*.018,y,.05),.0045),.001)
    return d
PL=1.13
def pole(P):
    Q=P-HAND;z=Q[:,2];r=np.hypot(Q[:,0],Q[:,1])
    d=np.maximum(np.abs(z+PL/2-.06)-PL/2-.0,r-np.interp(z,[-PL,-.1],[.0058,.0088]))
    g=np.maximum(np.abs(z)-.075,r-.0145-.0015*np.sin(z*330));d=smin(d,g,.003);d=smin(d,ell(Q,(0,0,.082),(.021,.024,.013)),.006)
    bz=-PL+.115;bk=np.maximum(np.abs(z-bz-.12*np.clip(r-.01,0,1))-.003,r-.038);hole=np.sin(np.arctan2(Q[:,1],Q[:,0])*5);bk=np.maximum(bk,-np.maximum(np.maximum(.014-r,r-.030),-(hole-.1)*.02));d=np.minimum(d,smin(bk,np.maximum(np.abs(z-bz)-.014,r-.012),.004))
    return np.minimum(d,cone(Q,(0,0,-PL+.10),(0,0,-PL+.055),.0055,.0025))
def mirror_ob(o,name):
    c=dup(o,name);v=verts(c);v[:,0]*=-1;c.data.vertices.foreach_set('co',v.ravel());c.data.flip_normals();c.data.update();return c

# ---- skis: sidecut, camber, rockered tip, modelled as a lofted strip ----
SL0,SL1=-.98,.74
def ski(nl,nw):
    y=np.linspace(SL0,SL1,nl);u=(y-SL0)/(SL1-SL0)
    w=np.interp(u,[0,.02,.05,.10,.16,.55,.93,.985,1],[.004,.024,.041,.053,.0575,.0345,.0525,.047,.036])
    k=np.ones(9)/9;wp=np.pad(w,4,mode='edge');w=np.where((u>.12)&(u<.9),np.convolve(wp,k,'valid'),w)
    rise=.115*np.clip((.17-u)/.17,0,1)**2.1+.018*np.clip((u-.94)/.06,0,1)**2
    th=np.interp(u,[0,.1,.35,.5,.7,1],[.004,.006,.014,.018,.014,.005])
    sec=[(-1,0),(-1,.35),(-.93,.75),(-.8,1),*[(q,1+.10*(1-(q/.8)**2)) for q in np.linspace(-.6,.6,nw)],(.8,1),(.93,.75),(1,.35),(1,0),(.5,0),(-.5,0)]
    V_=[];F=[];m=len(sec)
    for i in range(nl):
        for a,b in sec:V_.append((AX+a*w[i],y[i],rise[i]+b*th[i]))
    for i in range(nl-1):
        for j in range(m):F.append((i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j))
    F.append(tuple(range(m)));F.append(tuple(range((nl-1)*m,nl*m)))
    me=bpy.data.meshes.new('ski');me.from_pydata(V_,[],F);o=bpy.data.objects.new('ski',me);s.collection.objects.link(o);clean(o);return o

# ---------- colour as a function of bind-pose position ----------
YEL=V(.93,.56,.008);BLK=V(.016,.018,.022);INK=V(.012,.012,.014);WHT=V(.80,.80,.78);GRY=V(.10,.11,.125);NAV=V(.022,.030,.045);RED=V(.62,.03,.02)
def mix(c,col,m):return c*(1-m[:,None])+col*m[:,None]
def aa(d,w=.0012):return sstep(w,-w,d)
def flat(P,c,r,m=0.):n=len(P);return np.tile(c,(n,1)).astype(float),np.full(n,r),np.full(n,m)
def digits(x,z):
    """'07' as 2D SDF, DIN-like, centred, ~0.2m tall."""
    q=np.stack([np.abs(x+.062)-.043+.036,np.abs(z)-.10+.036],-1);o=np.abs(ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-.036+.013)-.013
    bar=np.maximum(np.abs(x-.062)-.046,np.abs(z-.087)-.0135);t=np.clip((.0735-z)/.1735,0,1);leg=np.maximum(np.abs((x-.062)-(.032-.062*t))-.0142,np.maximum(z-.0999,-.10-z))
    return np.minimum(o,np.minimum(bar,leg))
CHAR=V(.040,.044,.052);SLATE=V(.052,.058,.070);STEEL=V(.52,.53,.55);THREAD=V(.30,.31,.33)
def stitch(x,along,off,gate=1.):return aa(np.abs(np.abs(x)-off)-.0006,.0005)*(np.sin(along*1150)>-.2)*gate
def dust(c,r,P,k,sd,lo=.05):
    """Powder caught on the surface."""
    g=fbm(P*26,3,sd);m=np.clip(sstep(lo+.12,.5,g+.55*fbm(P*150,3,sd+9))*.9+sstep(.42,.60,noise(P*430,sd+3))*sstep(-.1,.3,g)*.5,0,1)*k;return mix(c,V(.80,.84,.90),m),r+(.85-r)*m
def c_jacket(P):
    A=absx(P);c,r,m=flat(P,CHAR,.68);sl=A[:,0]>.225;t=limb_t(A,J['sh'],J['el']);e=(A-J['wr'])@FA;fore=sl&(A[:,1]<.03);c=c*(1+.10*fbm(P*14,3,40))[:,None]
    c=mix(c,SLATE,((P[:,2]>1.33+U)|sl)*1.);c=mix(c,WHT*.85,aa((np.abs(t-.70)-.08)*.29)*sl*(t<1)*(A[:,1]>-.02));c=mix(c,YEL,aa((np.abs(t-.805)-.022)*.29)*sl*(A[:,1]>-.02))
    c=mix(c,INK,aa(-.050-e)*fore);c=mix(c,INK,aa(P[:,2]-(.952+U))*~sl);c=mix(c,INK*1.6,aa(np.abs(P[:,0])-.0055)*(P[:,1]<-.04)*(P[:,2]<1.6+U));c=mix(c,THREAD,stitch(P[:,1]-.055,P[:,2],.0052,~sl&(P[:,2]<1.40+U)))
    c,r=dust(c,r,P,.35*fore*sstep(-.16,-.03,e),44,.15);return c,r,m
GL=dict(F=[(0,0,0,1),(0,1,.55,1),(0,.55,.45,.55)],A=[(0,0,.32,1),(.32,1,.64,0),(.14,.34,.5,.34)],L=[(0,1,0,0),(0,0,.5,0)],I=[(0,0,0,1)],N=[(0,0,0,1),(0,1,.55,0),(.55,0,.55,1)],E=[(0,0,0,1),(0,1,.52,1),(0,.52,.45,.52),(0,0,.52,0)])
def word(x,z,w='FALL LINE'):
    d=np.full(len(x),9.);p=0.
    for ch in w:
        if ch==' ':p+=.55;continue
        for a,b,c,e in GL[ch]:v=np.array([c-a,e-b]);q=np.stack([x-p-a,z-b],-1);h=np.clip(q@v/(v@v),0,1);d=np.minimum(d,ln(q-h[:,None]*v))
        p+=.30 if ch=='I' else .86
    return d-.105
def c_bib(P):
    c,r,m=flat(P,YEL,.62);z=P[:,2]-(1.20+U);sx=np.where(P[:,1]>0,-1,1)   # readable from behind and in front
    sc=1.18;c=mix(c,INK,aa(digits(P[:,0]*sx/sc,z/sc)))
    c=mix(c,INK,aa(np.abs(P[:,2]-(.985+U))-.0125));c=mix(c,WHT,aa(np.abs(P[:,2]-(1.012+U))-.003))
    c=mix(c,INK,aa(word((P[:,0]*sx+.105)/.030,(P[:,2]-(1.352+U))/.030)*.030));return c,r,m
def c_pants(P):
    A=absx(P);c,r,m=flat(P,CHAR*.80,.70);out=A[:,0]>.135;t=limb_t(A,J['hip'],J['kn']);y=A[:,1]-np.interp(P[:,2],[J['an'][2],J['kn'][2],J['hip'][2]],[J['an'][1],J['kn'][1],J['hip'][1]]);pk=pocket(P);c=c*(1+.10*fbm(P*14,3,41))[:,None]
    k=ln((A-(J['kn']+V(0,-.075,.005)))/V(1.05,1,1.55));c=mix(c,SLATE*.75,aa(k-.078));c=mix(c,THREAD,stitch(k-.078,np.arctan2(A[:,2]-J['kn'][2],A[:,0]-J['kn'][0])*.08,.0045))
    z=P[:,2];c=mix(c,YEL,aa(np.abs(y-.030)-.0062)*out*(z<J['kn'][2]-.085));c=mix(c,INK,aa(np.abs(y-.030)-.0026)*out*(z<J['kn'][2]-.085));c=mix(c,THREAD,stitch(pk,z+A[:,1],.0035)*(pk<0)*out);c=mix(c,THREAD,stitch(y-.052,z,.0050,out&(z<.95+U)&(pk>.004)))
    lb=np.maximum(np.abs(t-.36)-.022,np.abs(A[:,1]-(J['hip'][1]+t*(J['kn'][1]-J['hip'][1]))-.010)-.016);c=mix(c,YEL,aa(lb)*out)
    h=hem_z(P);c=mix(c,INK,aa(h-.045));r=np.where(h<.045,.5,r);c,r=dust(c,r,P,.75*sstep(.17,-.01,h),45,.10);return c,r,m
def c_helmet(P):
    c,r,m=flat(P,WHT,.30);x=np.abs(P[:,0]);top=P[:,2]>H[2]-.02
    c=mix(c,YEL,aa(np.abs(x-.0)-.0165)*top);c=mix(c,INK,aa(np.abs(x-.021)-.0035)*top)
    low=P[:,2]-(H[2]-.052);c=mix(c,INK,aa(low));r=np.where(low<0,.75,r);inn=(smin(ell(P,H+V(0,.012,0),(.122,.150,.128)),ell(P,H+V(0,.055,-.055),(.108,.098,.085)),.04)<-.0062)&(P[:,2]>H[2]+.03);c[inn]=INK;r[inn]=.8;return c,r,m
def c_lens(P):
    c,r,m=flat(P,V(.95,.42,.10),.05,.92);t=sstep(H[2]-.06,H[2]+.02,P[:,2]);return mix(c,V(.62,.10,.32),t),r,m
def c_strap(P):
    c,r,m=flat(P,INK,.8);zc=H[2]-.02+(P[:,1]-H[1])*.10;c=mix(c,YEL,aa(np.abs(P[:,2]-zc)-.0065));cl=np.abs(P[:,1]-H[1]-.145)<.02;c[cl]=INK*1.5;return c,np.where(cl,.4,r),m
def c_glove(P):
    Q=P-HAND;c,r,m=flat(P,V(.030,.031,.034),.50);palm=Q[:,0]<-.014;c=mix(c,V(.062,.047,.034),palm*(Q[:,1]<.05)*1.);g=(Q[:,0]>.0405)&(np.abs(Q[:,1]+.006)<.026)&(np.abs(Q[:,2])<.041);c[g]=INK;r=np.where(g,.30,r)
    c=mix(c,YEL,aa(np.abs(Q[:,1]-.082)-.0125)*(np.abs(Q[:,2])<.022)*(Q[:,0]>0));gz=Q[:,1]>.096;c[gz]=CHAR;r=np.where(gz,.72,r);c,r=dust(c,r,P,.30,46,.2);return c,r,m
def buckles(c,r,m,k):c[k]=STEEL;return c,np.where(k,.30,r),np.where(k,1.,m)
def c_boot(P):
    Q=P-V(AX,0,U);x,y,z=Q.T;c,r,m=flat(P,WHT*.90,.30);b=shell(Q);c=mix(c,INK*1.3,aa(z-.0405-.012*sstep(-.02,.08,y)));c=mix(c,YEL,aa(np.abs(z-.046-.012*sstep(-.02,.08,y))-.0022))
    k=np.zeros(len(P),bool)
    for yy in(-.132,-.078):
        v=y-yy+(z-.07)*.42;st=(np.abs(v)<.0095)&(b>.0018)&(z>.047);c[st]=INK*1.5;k|=st&((x>.010)|(x<-.010))
    k|=(np.hypot(y-.030,z-.122)<.0142)&(np.abs(x)>.0405);c,r,m=buckles(c,r,m,k);c,r=dust(c,r,P,.65*sstep(.10,.02,z)*(b<.0018),47,.10);return c,r,m
def c_cuff(P):
    Q=cuffQ(P);x,y,z=Q.T;c,r,m=flat(P,WHT*.90,.30);t=np.clip((z-.13)/.215,0,1);cy=.002-.010*t;k=np.hypot(x/.94,(y-cy)/1.10);b=k-(.0535+.0135*t);a=np.arctan2(x,-(y-cy));bk=np.zeros(len(P),bool)
    sp=(np.abs(x)<.0205)&(y>.03)&(z>.15)&(z<.325);c[sp]=INK*1.5;c=mix(c,YEL,aa(np.abs(np.abs(x)-.026)-.0022)*(y>.03)*(z>.15)*(z<.30))
    for zz in(.196,.262):st=(np.abs(z-zz)<.0105)&(b>.0018)&(y<cy+.02);c[st]=INK*1.5;bk|=st&(((a>.28)&(a<1.14))|(a<-.18))
    c,r,m=buckles(c,r,m,bk);p=(np.abs(z-.318)<.0195)&(b>-.002);c[p]=INK*1.3;r=np.where(p,.8,r);m=np.where(p,0.,m);inn=(b<-.0055)&(z>.29);c[inn]=INK;r=np.where(inn,.9,r)
    c=mix(c,YEL,p*aa(np.abs(z-.318)-.0035)*1.);return c,r,m
def c_bind(P):
    c,r,m=flat(P,INK*1.4,.38);Q=P-V(AX,0,0);mt=(np.abs(Q[:,0])>.041)&(Q[:,1]>.08);c[mt]=V(.6,.6,.62);m=np.where(mt,1.,m);c=mix(c,YEL,aa(np.abs(Q[:,1]-.205)-.03)*(Q[:,2]>.08));c=mix(c,WHT,aa(np.abs(Q[:,1]+.245)-.006)*(Q[:,2]>.06));return c,r,m
def c_pole(P):
    Q=P-HAND;c,r,m=flat(P,V(.70,.71,.72),.24,.9);z=Q[:,2];rr=np.hypot(Q[:,0],Q[:,1]);g=(z>-.078)|(rr>.0105);c[g]=INK;r=np.where(g,.7,r);m=np.where(g,0.,m)
    for a,b in((-.34,.10),(-.62,.03)):
        k=np.abs(z-a)<b;c[k]=YEL;m=np.where(k,0.,m);r=np.where(k,.3,r)
    return c,r,m
def c_ski(P):
    c,r,m=flat(P,YEL,.16);y=P[:,1];x=P[:,0]-AX;u=(y-SL0)/(SL1-SL0);d=(u+x*1.6)
    for a,b in((.30,.018),(.345,.008),(.375,.004),(.76,.02)):c=mix(c,INK,aa((np.abs(d-a)-b)*1.7))
    c=mix(c,INK,aa((.80-d)*1.7));c=mix(c,INK,aa((np.abs(d-.045)-.05)*1.7))
    t=np.interp(u,[0,.1,.35,.5,.7,1],[.004,.006,.014,.018,.014,.005]);rise=.115*np.clip((.17-u)/.17,0,1)**2.1+.018*np.clip((u-.94)/.06,0,1)**2;h=P[:,2]-rise
    e=h<t*.38;c[e]=V(.55,.56,.58);m=np.where(e,1.,m);r=np.where(e,.25,r);b=h<.0006;c[b]=INK;m=np.where(b,0.,m);return c,r,m

PARTS=[]   # high, low, colour fn, bone rule, material slot
def part(name,f,lo,hi,vh,vl,col,bone,det=None,dec=None,slot='shell',up=True):
    q=1.6 if QUICK else 1.;h=sdf_mesh(name+'_hi',f,lo,hi,vh*q,0,det);l=sdf_mesh(name,f,lo,hi,vl);set_attr(h,'rest',verts(h))
    if dec:decimate(l,dec)
    if up:
        for o in(h,l):put_verts(o,verts(o)+D)
    PARTS.append([h,l,col,bone,slot]);print(name,len(h.data.polygons),len(l.data.polygons),flush=True)
def covered(P):   # under the bib cloth itself and at least 2 cm inside its edge
    from mathutils.kdtree import KDTree
    b=sew('bib');v=verts(b);ec=np.zeros(len(b.data.edges),int);li=np.empty(len(b.data.loops),int);b.data.loops.foreach_get('edge_index',li);np.add.at(ec,li,1);rim=v[np.unique(edges(b)[ec==1])]
    def near(Q):
        k=KDTree(len(Q))
        for i,q in enumerate(Q):k.insert(q,i)
        k.balance();return np.array([k.find(p)[2] for p in P])
    d,e=near(v),near(rim);bpy.data.objects.remove(b);c=(d<.030)&(e>.020);print('covered',c.sum(),'of',len(P),'rim',len(rim),flush=True);return c
def garment(name,det,col,tris,solid=0,hide=None):
    from mathutils.kdtree import KDTree
    o=sew(name);R0=attr(o,'rest').copy()
    if solid:
        m=o.modifiers.new('t','SOLIDIFY');m.thickness=solid;m.offset=-1;m.use_rim=True;select([o]);bpy.ops.object.modifier_apply(modifier='t');R0=attr(o,'rest').copy()
    h=refine(o,1 if QUICK else 2);bump(h,det);l=o;relax(l,1,k=.3);S0=verts(l).copy();kd=KDTree(len(S0))
    for i,v in enumerate(S0):kd.insert(v,i)
    kd.balance();decimate(l,tris/(2*len(l.data.polygons)));N0=normals(l);rest=np.array([R0[kd.find(v)[1]] for v in verts(l)])
    if solid:   # inner and outer sheets rest apart
        rest=rest
    if hide is not None:
        k=hide(rest)&covered(verts(l));bm=bmesh.new();bm.from_mesh(l.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[v for v in bm.verts if k[v.index]],context='VERTS');bm.to_mesh(l.data);bm.free();rest=rest[~k]
    set_attr(l,'rest',rest)
    if hide is not None:   # tuck the jacket's edge in beneath the bib
        for q in(h,l):R=attr(q,'rest');z=R[:,2];b=((z>BZ0-.004)&(z<BZ1)&(np.abs(R[:,0])<np.interp(z,[BZ0,1.2+U,1.36+U,1.47+U],[.30,.30,.162,.128])-.004)&(torso(R)<.035)&~sleeve_in(R,normals(q)));put_verts(q,verts(q)-normals(q)*(.016*b)[:,None])
    for q in(h,l):put_verts(q,verts(q)+D)
    PARTS.append([h,l,col,'skin','cloth']);print(name,len(h.data.polygons),len(l.data.polygons),flush=True)
def sleeve_in(P,N):return (np.abs(P[:,0])>.13)&(N[:,0]*np.sign(P[:,0])<-.05)   # inner sleeve: beside the ribs, facing them
def under_bib(P):
    z=P[:,2];lim=np.interp(z,[BZ0,1.2+U,1.36+U,1.47+U],[.30,.30,.162,.128])-.018;return (z>BZ0+.018)&(z<BZ1-.03)&(np.abs(P[:,0])<lim)&(torso(P)<.035)&(ln(P-V(0,0,1.56+U))>.16)
garment('jacket',jacket_det,c_jacket,22000,hide=under_bib);garment('bib',bib_det,c_bib,12000,.0025);garment('pants',pants_det,c_pants,20000)
part('helmet',helmet,(-.16,-.21,1.51),(.16,.20,1.90),.0016,.0040,c_helmet,'head',None,.35)
part('lens',goggle_lens,(-.13,-.18,1.61),(.13,0,1.80),.0018,.0034,c_lens,'head',None,.35,slot='lens')
part('frame',goggle_frame,(-.13,-.18,1.61),(.13,0,1.80),.0018,.0034,lambda P:flat(P,INK*1.3,.45),'head',None,.35)
part('strap',strap,(-.16,-.21,1.59),(.16,.22,1.81),.0016,.0032,c_strap,'head',None,.35,slot='cloth')
part('gaiter',gaiter,(-.12,-.17,1.44),(.12,.12,1.78),.0024,.007,lambda P:dust(*flat(P,CHAR*.8,.85)[:2],P,.45*sstep(-.09,-.125,P[:,1]),49,.05)+(np.zeros(len(P)),),'neckhead',gaiter_det,slot='cloth')
def pair(name,*a,bone,**k):
    part(name,*a,bone,**k);h,l,c,b,sl=PARTS[-1];l.name=name+'_L';PARTS[-1][3]=bone+'_L';PARTS.append([None,mirror_ob(l,name+'_R'),c,bone+'_R',sl])
hx=HAND
pair('glove',glove,hx-V(.09,.10,.09),hx+V(.09,.18,.11),.0014,.0036,c_glove,bone='hand',det=glove_det,dec=.42,slot='leather')
pair('pole',pole,hx-V(.06,.06,PL+.02),hx+V(.06,.06,.12),.0018,.0030,c_pole,bone='hand',dec=.12)
pair('boot',boot_lo,(AX-.085,-.25,.04),(AX+.085,.15,.26),.0014,.0036,c_boot,bone='foot',dec=.36,up=False)
pair('cuff',boot_cuff,(AX-.11,-.20,.14),(AX+.11,.13,.45),.0014,.0036,c_cuff,bone='shin',dec=.36,up=False)
pair('bind',binding,(AX-.07,-.31,0),(AX+.07,.27,.14),.0016,.0034,c_bind,bone='ski',dec=.3,up=False)
def skis():
    h=ski(400,9);set_attr(h,'rest',verts(h));l=ski(80,3);PARTS.append([h,l,c_ski,'ski_L','shell']);PARTS.append([None,mirror_ob(l,'ski_R'),c_ski,'ski_R','shell'])
skis()

# UVs: mirrored parts share their twin's texels
base=[p for p in PARTS if p[0]]
G=[p for p in base if 'rest' in p[1].data.attributes];settled=[verts(p[1]).copy() for p in G]
for p in G:put_verts(p[1],attr(p[1],'rest'))
unwrap([p[1] for p in base],.0012)
for p,v in zip(G,settled):put_verts(p[1],v)
twin=None
for p in PARTS:
    if p[0]:twin=p[1]
    else:
        a=np.empty(len(twin.data.loops)*2);twin.data.uv_layers[0].data.foreach_get('uv',a);a=a.reshape(-1,2);o=p[1];uv=o.data.uv_layers.new(name='UVMap') if not o.data.uv_layers else o.data.uv_layers[0];out=np.empty_like(a)
        for f,g in zip(twin.data.polygons,o.data.polygons):
            q={twin.data.loops[i].vertex_index:a[i] for i in f.loop_indices}
            for i in g.loop_indices:out[i]=q[o.data.loops[i].vertex_index]
        uv.data.foreach_set('uv',out.ravel())
for p in PARTS:p[1].data.uv_layers[0].name='UVMap'

pairs=[(p[0],p[1]) for p in base]
gm=bpy.data.materials.new('g');gm.use_nodes=True;nt=gm.node_tree;at=nt.nodes.new('ShaderNodeAttribute');at.attribute_name='rest';em=nt.nodes.new('ShaderNodeEmission');nt.links.new(at.outputs['Vector'],em.inputs['Color']);nt.links.new(em.outputs[0],next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL').inputs['Surface'])
for p in base:p[0].data.materials.clear();p[0].data.materials.append(gm)
N=img('skier_n',RES,bg=(.5,.5,1,1));bake(pairs,'NORMAL',N,.012,margin=0);print('normal baked',flush=True)
AO=img('ao',RES//2,bg=(1,1,1,1));bake(pairs,'AO',AO,.012,margin=0,samples=16 if QUICK else 48);print('ao baked',flush=True)
def spread(a,m,it):
    """Grow each island's edge colour outward, so one part never bleeds over its neighbour."""
    a=a.copy();m=m.copy()
    for _ in range(it):
        for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):
            am=np.roll(m,sh,ax)&~m;a[am]=np.roll(a,sh,ax)[am];m|=am
    return a
MASK=np.zeros((RES,RES),bool);col=np.zeros((RES*RES,3));rm=np.zeros((RES*RES,3));rm[:,0]=1;rm[:,1]=.7
for h,l,f,_,_ in base:
    im=img('rest',RES,flt=True);bake([(h,l)],'EMIT',im,.012,margin=0,samples=1);a=get(im).reshape(-1,4);k=np.nonzero(a[:,3]>.5)[0];MASK.ravel()[k]=True
    c,r,m=f(a[k,:3].astype(float));col[k]=c;rm[k,1]=r;rm[k,2]=m;bpy.data.images.remove(im)
GAP=max(4,RES//340);ao=spread(get(AO)[:,:,0],MASK[::2,::2]&MASK[1::2,::2]&MASK[::2,1::2]&MASK[1::2,1::2],GAP);ao=np.repeat(np.repeat(ao,2,0),2,1).ravel()
nn_=get(N);put(N,spread(nn_,MASK,GAP));col=spread(col.reshape(RES,RES,3),MASK,GAP).reshape(-1,3);rm=spread(rm.reshape(RES,RES,3),MASK,GAP).reshape(-1,3)
rm[:,0]=ao;col=np.clip(col,0,1)*(.55+.45*ao)[:,None]
srgb=np.where(col<.0031308,col*12.92,1.055*col**(1/2.4)-.055)
C=img('skier_c',RES,color=True);put(C,np.concatenate([srgb,np.ones((RES*RES,1))],1))
O=img('skier_orm',RES//2);o2=rm.reshape(RES,RES,3)[::2,::2].reshape(-1,3);put(O,np.concatenate([o2,np.ones((len(o2),1))],1));N.pack()
MAT={n:pbr(n,C,N,O) for n in('cloth','shell','leather','lens')}

# ---------- rig ----------
arm_=bpy.data.armatures.new('rig');rig=bpy.data.objects.new('rig',arm_);s.collection.objects.link(rig);select([rig]);bpy.ops.object.mode_set(mode='EDIT')
def bone(n,a,b,parent=None):
    e=arm_.edit_bones.new(n);e.head=a;e.tail=b;e.parent=arm_.edit_bones[parent] if parent else None
u=lambda k:J[k]+D
bone('pelvis',u('pelvis'),u('spine'));bone('spine',u('spine'),u('chest'),'pelvis');bone('chest',u('chest'),u('neck'),'spine');bone('neck',u('neck'),u('head'),'chest');bone('head',u('head'),u('head')+V(0,0,.2),'neck')
for n,sx in(('L',1),('R',-1)):
    m=lambda v:mir(v,sx)
    bone('uparm_'+n,m(u('sh')),m(u('el')),'chest');bone('foarm_'+n,m(u('el')),m(u('wr')),'uparm_'+n);bone('hand_'+n,m(HAND+D),m(HAND+D)+V(0,0,-.1),'foarm_'+n)
    bone('thigh_'+n,m(u('hip')),m(u('kn')),'pelvis');bone('shin_'+n,m(u('kn')),m(u('an')),'thigh_'+n);bone('foot_'+n,(sx*AX,0,0),(sx*AX,-.2,0));bone('ski_'+n,(sx*AX,0,0),(sx*AX,.2,0))
bpy.ops.object.mode_set(mode='OBJECT')
segs={b.name:(np.array(b.head_local),np.array(b.tail_local)) for b in arm_.bones}
RAD=dict(pelvis=.13,spine=.13,chest=.12,uparm=.08,foarm=.06,thigh=.095,shin=.080,neck=.07)
for h,l,f,rule,slot in PARTS:
    P=verts(l)
    if rule=='skin':
        legs=l.name.startswith('pants');names=(['pelvis']+[a+'_'+b for a in('thigh','shin') for b in'LR']) if legs else (['pelvis','spine','chest']+([] if l.name.startswith('bib') else [a+'_'+b for a in('uparm','foarm') for b in'LR']))
        DD=[]
        for n in names:
            a,b=segs[n];d=cone(P,a,b,0,0)-RAD[n.split('_')[0]]
            if n.endswith('_L'):d=d+np.where(P[:,0]<(-.03 if legs else 0),.5,0)
            if n.endswith('_R'):d=d+np.where(P[:,0]>(.03 if legs else 0),.5,0)
            DD.append(d)
        DD=np.array(DD);W=np.exp(-(DD-DD.min(0))/.030)
        if legs:
            sidew=sstep(-.035,.035,P[:,0]);z=P[:,2]-D[2]
            for i,n in enumerate(names):
                if n!='pelvis':a,b=segs[n];W[i]=np.exp(-(cone(P,a,b,0,0)-RAD[n.split('_')[0]]-DD.min(0))/.030)*(sidew if n.endswith('L') else 1-sidew)
            W[0]*=sstep(.93+U,1.03+U,z)*3+.03
        if l.name.startswith('jacket'):
            R=attr(l,'rest');z=R[:,2];lim=np.interp(z,[BZ0,1.2+U,1.36+U,1.47+U],[.30,.30,.162,.128]);free=np.maximum(np.maximum(sstep(lim+.01,lim+.055,np.abs(R[:,0])),sstep(.035,.075,torso(R))),np.maximum(sstep(BZ0,BZ0-.05,z),sstep(BZ1,BZ1+.03,z)))
            # the inside of a sleeve lies against the ribs but faces away from its own arm bone: that still belongs to the arm
            best=np.full(len(P),9.);face=np.zeros(len(P));nl=normals(l)
            for n in names:
                if 'arm' not in n:continue
                a,b=segs[n];q=a+limb_t(P,a,b).clip(0,1)[:,None]*(b-a);v=P-q;d=ln(v)+np.where((P[:,0]<0)==n.endswith('L'),9,0);k=d<best;best=np.where(k,d,best);face=np.where(k,(v*nl).sum(1)/np.maximum(ln(v),1e-6),face)
            zs=segs['uparm_L'][0][2];free=np.maximum(free,sstep(.1,.45,face)*sstep(zs-.02,zs-.09,P[:,2])*sstep(.14,.10,best))
            W[[i for i,n in enumerate(names) if 'arm' in n]]*=free
            W[2]+=1e-6
        W/=W.sum(0);e=edges(l);nn=np.maximum(np.bincount(e.ravel(),minlength=len(P)),1)
        for _ in range(6):W=.5*W+.5*np.array([(np.bincount(e[:,0],w[e[:,1]],len(P))+np.bincount(e[:,1],w[e[:,0]],len(P)))/nn for w in W])
        W[W<.02]=0;W/=W.sum(0)
    elif rule=='neckhead':
        q=sstep(1.52+U,1.62+U,P[:,2]-D[2]);names=['neck','head'];W=np.array([1-q,q])
    elif rule.startswith('hand') and l.name.startswith('glove'):q=sstep(.040,.078,P[:,1]-(HAND+D)[1]);names=[rule,'foarm_'+rule[-1]];W=np.array([1-q,q])   # the gauntlet stays on the wrist
    else:names=[rule];W=np.ones((1,len(P)))
    for n,w in zip(names,W):
        g=l.vertex_groups.new(name=n)
        for i in np.nonzero(w>0)[0]:g.add([int(i)],float(w[i]),'REPLACE')
    l.data.materials.clear();l.data.materials.append(MAT[slot])
    for a in('rest',):
        if a in l.data.attributes:l.data.attributes.remove(l.data.attributes[a])
lows=[p[1] for p in PARTS]
for p in base:bpy.data.objects.remove(p[0])
select(lows);bpy.ops.object.join();body_=bpy.context.view_layer.objects.active;body_.name='skier'
body_.parent=rig;md=body_.modifiers.new('rig','ARMATURE');md.object=rig
print('TRIS',sum(len(p.vertices)-2 for p in body_.data.polygons))
if not QUICK:bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','skier.blend'),compress=True)
export('skier_draft' if QUICK else 'skier',[rig,body_],76)
if QUICK:
    preview('sk_front',(1.3,-2.5,1.5),(0,-.05,.85),50,900,1100,24);preview('sk_back',(1.6,2.3,1.6),(0,-.05,.85),50,900,1100,24);preview('sk_boot',(.95,-.75,.55),(.14,-.05,.2),50,900,700,24);preview('sk_hand',(1.0,-.9,1.35),(.30,-.15,1.10),65,900,700,24)
