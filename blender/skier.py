import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from body import *
s=reset()
RES=int(os.environ.get('RES','4096'));QUICK=RES<4096;WHO=os.environ.get('WHO','skier');SURF=WHO=='surfer'   # the surfer shares this body, bake and rig; see surfer.py
mir=lambda v,sx:np.asarray(v)*np.array([sx,1,1])
def wrinkle(P,a,b,freq,seed,amp,at,wrap=1.2):
    """Stretch folds around a limb a-b, gathered at the joints given as (place along the limb, reach in metres); left and right differ."""
    a=np.asarray(a,float);b=np.asarray(b,float);L=np.linalg.norm(b-a);d=(b-a)/L;A=absx(P);t=(A-a)@d;Q=A-a-t[:,None]*d;e1=np.cross(d,[0,1,.1]);e1/=np.linalg.norm(e1);e2=np.cross(d,e1);g=np.arctan2(Q@e1,Q@e2);env=0
    for j,w in at:env=env+np.exp(-((t-j*L)/w)**2)
    k=env>.02;o=np.zeros(len(P))
    if not k.any():return o
    s=(P[k,0]<0)*31.7;X=np.stack([t[k]*freq+.7*np.sin(g[k]+seed+s),np.cos(g[k])*wrap+s,np.sin(g[k])*wrap],-1);X=X+.6*np.stack([noise(P[k]*11+s[:,None],seed+5+i) for i in range(3)],-1)
    r_=(1-np.abs(noise(X,seed)))**3;r2=(1-np.abs(noise(X*2.2+3,seed+1)))**3;o[k]=amp*np.clip(env[k],0,1.1)*(r_+.35*r2-.5);return o
def seam(x,w=.0035): return np.exp(-(x/w)**2)
# ---- tailoring: seams, zips and panels as height on the simulated cloth, written in rest coordinates ----
def sewn(x,along,seed,gate=1.):
    """A stitched seam at x=0: a sunk line, two raised allowances and the puckering that stitching pulls into cloth."""
    pk=noise(np.stack([along*85,np.sign(x)*2.,along*0],-1),seed)*np.exp(-(np.abs(x)/.013)**1.5)
    return gate*(-.0022*seam(x,.0016)+.0009*seam(np.abs(x)-.005,.003)+.0009*pk)
def zipper(x,along,gate=1.):return gate*(.0022*sstep(.0062,.0048,np.abs(x))-.0010*sstep(.0024,.0012,np.abs(x))+.0008*sstep(.0024,.0014,np.abs(x))*np.sin(along*2100))
def bend(P,a,b,out):   # limb coordinates: along it, and across it towards `out` and the third axis
    A=absx(P);L=np.linalg.norm(b-a);d=(b-a)/L;o=np.asarray(out,float);o=o-d*(o@d);o/=np.linalg.norm(o);q=np.cross(d,o);v=A-a;return v@d/L,v@o,v@q
def crease(P,sd):r=1-np.abs(noise(P*V(46,46,46)+1.5*noise(P*21,sd)[:,None],sd+1));return .0011*(r**4-.25)+.0006*noise(P*95,sd+2)

OUT=V(1,0,0)
def suit_det(P,d):
    A=absx(P);h,k,a=J['hip'],J['kn'],J['an'];s,e,w=J['sh'],J['el'],J['wr'];z=P[:,2]-U;o=np.zeros(len(P))
    trunk=(A[:,0]<.20)&(z>.86);armz=(A[:,0]>.21)&(z>1.08);lg=(z<.96)&~armz
    back=lambda c,w_:sstep(-.02,.05,(A-c)[:,1])*.75+.25
    o+=wrinkle(P,h,k,30,401,.0062,[(1.0,.060)])*lg*back(k,0)+wrinkle(P,k,a,30,411,.0050,[(0,.050),(.95,.10)])*lg*back(k,0)*(z<.72)+wrinkle(P,h,k,24,421,.0056,[(.06,.055)])*(z<1.0)*~armz+wrinkle(P,h,k,15,425,.0058,[(.20,.060)],.8)*lg*sstep(.0,.05,(A-h)[:,1])
    o+=(wrinkle(P,s,e,30,431,.0036,[(1.,.050),(.05,.045)])*(A[:,1]>-.10)+wrinkle(P,e,w,32,441,.0034,[(0,.050),(.9,.05)])*(A[:,1]<.06))*armz
    o+=wrinkle(P,(0,0,1.0+U),(0,0,1.40+U),20,451,.0056,[(.24,.055)],1.6)*trunk+wrinkle(P,(0,0,1.36+U),(0,0,1.50+U),16,461,.0030,[(.1,.05)],2.)*(A[:,0]>.12)*(A[:,0]<.24)*(z>1.2)
    # flat-locked seams: outside and inside of the leg, knee panel, raglan shoulder, sleeve, zip
    t,u,v=bend(P,h,k,OUT);t2,u2,v2=bend(P,k,a,OUT);th=lg&(t<1);sh=lg&(t>=1);fl=lambda x,al,g:g*(.0009*sstep(.0042,.0030,np.abs(x))-.0011*seam(x,.0008)-.0007*seam(np.abs(x)-.0045,.0008)+.0003*np.sin(al*2600)*sstep(.0042,.0030,np.abs(x)))
    o+=fl(v,P[:,2],th&(u>0))+fl(v2,P[:,2],sh&(u2>0))+fl(v,P[:,2],th&(u<0)&(t>.15))
    o+=fl(raglan(A),A[:,1],(z>1.345)&(A[:,0]>.045)&(A[:,0]<.215));ta,ua,va=bend(P,s,e,OUT);tf,uf,vf=bend(P,e,w,OUT);o+=fl(va,ta*.27,armz&(ta<1)&(ua<0))
    o+=fl((t-.80)*.445+.35*np.abs(u),u,th&(v*0+1>0)&(A[:,1]<(h+(k-h)*np.clip(t,0,1)[:,None])[:,1]))
    rear=(P[:,1]>np.minimum(.025,h[1]+(k-h)[1]*np.clip(t,0,1)+.012))&~armz;o+=fl(yoke(A),A[:,2],rear&(z>.66)&(z<1.10))+fl(P[:,0],P[:,2],rear&(z>.86)&(z<1.10))
    o+=zipper(P[:,0],P[:,2],(P[:,1]<-.03)&(z>.98)&(z<1.5));return o
def yoke(A):z=A[:,2]-U;return A[:,0]-np.interp(z,[.66,.76,.86,.95,1.02,1.10],[.180,.146,.114,.078,.050,.030])      # seat panel: waist to outer hamstring
def raglan(A):a=V(.052,1.500+U);b=V(.168,1.330+U);d=b-a;d/=np.linalg.norm(d);return (A[:,0]-a[0])*d[1]-(A[:,2]-a[1])*d[0]
def trim(P):
    """Where the bib ends: hem, neck, armholes. Positive is outside."""
    A=absx(P);z=P[:,2]-U;y=P[:,1];hole=(1-np.hypot((y-.022)/.088,(z-1.405)/.108))*.090;arm_=smin(hole,A[:,0]-.112,.02);top=smin(A[:,0]-.128-.05*sstep(1.50,1.42,z),z-1.36,.03)
    neck=.108-ln((P-V(0,.010,1.545+U))/V(1.0,.96,1.1));hem=1.050+.006*np.cos(np.arctan2(P[:,0],y)*2)-z;return smax(smax(smax(hem,neck,.004),arm_,.012),top,.02)
def bib(P):
    z=P[:,2]-U;q=smin(suit(P),smax(prof(P,TZ,TA+.004,TB+.006,TY,TP),np.maximum(1.0-z,z-1.44),.05),.03);return smax(smax(q-.0062-.004*sstep(1.16,1.05,P[:,2]-U),-q-.007,.001),trim(P),.0022)
def bib_det(P,d):
    A=absx(P);z=P[:,2]-U;e=trim(P);g=np.arctan2(P[:,0],P[:,1])
    s=(P[:,0]<0)*13.;di=(1-np.abs(noise(np.stack([(z*1.0-A[:,0]*.75)*21+s,A[:,0]*7+s,P[:,1]*7],-1)+.5*noise(P*9,70)[:,None],71)))**3-.35                      # pulled from the shoulder down to the far hip
    ho=(1-np.abs(noise(np.stack([z*34+.8*np.sin(g*2+1),np.cos(g)*1.6,np.sin(g)*1.6],-1)+.5*noise(P*12,72)[:,None],73)))**3-.35
    o=.0038*di*sstep(1.44,1.34,z)*sstep(1.10,1.2,z)+.0044*ho*sstep(1.23,1.12,z);edge=e+.013;o+=.0009*sstep(-.0006,.0006,edge)-.0009*seam(edge,.0007)
    return o*np.clip((suit(P)+.001)/.004,0,1)
DEC=np.load(os.path.join(ROOT,'blender','decals.npz'));DEC={k:DEC[k].astype(np.float32)/255 for k in DEC.files}
def decal(name,u,v,h,w=None):
    """Ink of a printed graphic centred on u=v=0, h metres tall: u runs the way it reads, v up."""
    a=DEC[name];H_,W_=a.shape;k=H_/h;x=u*k+W_/2-.5;y=H_/2-.5-v*k;i=np.floor(x).astype(int);j=np.floor(y).astype(int);fx,fy=x-i,y-j;g=lambda j,i:np.where((i>=0)&(j>=0)&(i<W_)&(j<H_),a[np.clip(j,0,H_-1),np.clip(i,0,W_-1)],0)
    return (g(j,i)*(1-fx)+g(j,i+1)*fx)*(1-fy)+(g(j+1,i)*(1-fx)+g(j+1,i+1)*fx)*fy
# ---- head ----
H=V(0,-.012,1.672+U)
def helmet(P):
    d=ell(P,H+V(0,.012,0),(.122,.150,.128)); d=smin(d,ell(P,H+V(0,.055,-.055),(.108,.098,.085)),.04)
    ears=cone(absx(P),H+V(.098,.015,-.05),H+V(.092,.0,-.095),.036,.030);d=smin(d,ears,.03)
    face=box(P,H+V(0,-.155,-.085),(.088,.12,.105),.04);d=smax(d,-face,.010)
    neck=ell(P,H+V(0,.0,-.15),(.085,.10,.10));d=smax(d,-neck,.01)
    brow=np.maximum(ell(P,H+V(0,.004,.0),(.126,.158,.130)),np.maximum(np.abs(P[:,2]-H[2]-.035-P[:,1]*-.05)-.012,P[:,1]+.06));d=smin(d,brow,.008)
    for x,z in((.022,.098),(.060,.090)):   # two small front vents a side
        q=(absx(P)-(H+V(x,-.088,z)))@np.array([[1,0,0],[0,.78,-.62],[0,.62,.78]]).T;d=smax(d,-(np.maximum(np.hypot(q[:,0]/1.0,np.maximum(np.abs(q[:,1])-.012,0))-.0055,np.abs(q[:,2])-.02)),.003)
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
    h=smin(smin(ell(P,H+V(0,.012,0),(.122,.150,.128)),ell(P,H+V(0,.055,-.055),(.108,.098,.085)),.04),cone(absx(P),H+V(.098,.015,-.05),H+V(.092,.0,-.095),.036,.030),.03)   # the helmet with its ears, or the shell swallows the strap
    zc=H[2]-.02+(P[:,1]-H[1])*.10
    b=smax(np.abs(h-.003)-.0028,np.maximum(np.abs(P[:,2]-zc)-.0195,-(P[:,1]+.055)),.002)
    clip=np.maximum(np.abs(h-.005)-.004,np.maximum(np.abs(P[:,2]-zc)-.023,np.abs(P[:,1]-H[1]-.145)-.0+(-.02)));return smin(b,clip,.002)
def gaiter(P):
    q=(P-HC)/HS+HC;d=smin(cone(P,(0,.020,1.495+U),(0,.004,1.60+U),.0665,.062),ell(q,H+V(0,-.03,-.085),(.074,.098,.075))*HS,.035)
    return smin(d,ell(q,H+V(0,-.112,-.055),(.02,.022,.026))*HS,.03)
def gaiter_det(P,d):return wrinkle(P,(0,0,1.48+U),(0,-.02,1.68+U),24,201,.006,[(.15,.05),(.45,.04)],1.4)
# ---- gloves (right fist mirrored); pole runs vertically through the fist ----
FING=[(.036,1.),(.0125,1.06),(-.0115,1.02),(-.0345,.88)]
def glove(P):
    """A closed fist round the grip: leather palm, padded back, fingers that press together, a snug gauntlet with an inner cuff."""
    Q=P-HAND;d=box(Q,(.004,.008,.001),(.0335,.043,.047),.024);F=np.full(len(P),9.)
    for z,k in FING:
        a,b,c,e=(.033,-.022,z*1.02),(.013,-.0500,z),(-.017,-.0495,z*.98),(-.0305,-.014,z*.97)
        f=smin(cone(Q,a,b,.0163*k,.0152*k),cone(Q,b,c,.0152*k,.0146*k),.003);f=smin(f,cone(Q,c,e,.0146*k,.0122*k),.003);F=smin(F,f,.0042)
    d=smin(d,F,.007)
    th=smin(cone(Q,(-.017,.030,.034),(-.0275,.000,.052),.0195,.0165),cone(Q,(-.0275,.000,.052),(-.012,-.040,.0575),.0160,.0138),.006);d=smin(d,th,.009)
    d=smin(d,cone(Q,(.0,.035,.0),(0,.080,.002),.0385,.0375),.018);r=np.hypot(Q[:,0],Q[:,2]);y=Q[:,1];rc=np.interp(y,[.060,.080,.098,.128],[.0425,.0405,.0445,.0500])
    g=smax(np.abs(r-rc)-.0032,np.maximum(.062-y,y-.126),.003);d=smin(d,g,.004);d=smin(d,np.maximum(np.abs(y-.112-.10*(.045-r))-.0022,np.abs(r-.036)-.013),.003)      # knitted inner cuff, so the sleeve never sits in a hole
    d=smin(d,np.hypot(r-.0503,(y-.1255)*.8)-.0040,.0015)                                                                                                             # bound edge
    st=np.maximum(np.abs(r-.0432)-.0026,np.abs(y-.081)-.0110);tab=np.maximum(np.maximum(np.abs(r-.0462)-.0024,np.abs(y-.081)-.0125),np.abs(np.arctan2(Q[:,2]-.0,Q[:,0])-1.15)-.55);d=smin(np.minimum(d,st),tab,.0012)
    for i,y0 in enumerate((-.012,.006,.024)):d=smin(d,smax(box(Q,(.0385,y0,.0),(.0035,.0066,.037-.003*i),.003),-(np.abs(np.mod(Q[:,2]+.012,.024)-.012)-.0011),.0012),.0016)                            # ribbed guard over the back
    return d
def glove_det(P,d):
    Q=P-HAND;x,y,z=Q.T;r=1-np.abs(noise(Q*V(55,60,55),301));o=.0016*(r**3-.3)*np.exp(-((y-.055)/.022)**2)+.0004*(1-np.abs(noise(Q*V(260,260,260),305)))**2-.0002
    for a,b in((.024,-.040),(-.002,-.052),(-.029,-.034)):o=o-.0011*seam((x-a)*.8+(y-b)*(.6 if a>0 else -.6 if a<-.01 else 0),.0014)*(y<-.012)      # the glove folds where a finger bends
    return o-.0013*seam(gseam(Q),.0013)*(y<.062)-.0012*seam(y-.099,.0013)
def gseam(Q):return Q[:,0]-.013-.10*np.clip(Q[:,1]+.02,-.03,.1)      # where the back panel meets the palm leather

# ---- boots: overlapped shell clamped by micro-adjust buckles; the cuff leans with the shin ----
AX=J['an'][0];AXU=AX;LEAN=-25.3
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
def bow(t):return .035*np.sin(np.pi*np.clip(t/1.06,0,1))      # downhill poles curve gently round the hips; src/rig.js collides with the same curve
def pole(P):
    Q=P-HAND;Q[:,0]-=bow(-Q[:,2]);z=Q[:,2];r=np.hypot(Q[:,0],Q[:,1])
    d=np.maximum(np.abs(z+PL/2-.06)-PL/2-.0,r-np.interp(z,[-PL,-.1],[.0078,.0108]))
    g=np.maximum(np.abs(z)-.075,r-.0145-.0015*np.sin(z*330));d=smin(d,g,.003);d=smin(d,ell(Q,(0,0,.080),(.0175,.020,.011)),.006)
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
CHAR=V(.040,.044,.052);SLATE=V(.052,.058,.070);STEEL=V(.52,.53,.55);THREAD=V(.30,.31,.33)
def stitch(x,along,off,gate=1.):return aa(np.abs(np.abs(x)-off)-.0006,.0005)*(np.sin(along*1150)>-.2)*gate
def dust(c,r,P,k,sd,lo=.05):
    """Powder caught on the surface."""
    g=fbm(P*26,3,sd);m=np.clip(sstep(lo+.12,.5,g+.55*fbm(P*150,3,sd+9))*.9+sstep(.42,.60,noise(P*430,sd+3))*sstep(-.1,.3,g)*.5,0,1)*k;return mix(c,V(.80,.84,.90),m),r+(.85-r)*m
YEL=V(1.0,.565,.004);NIGHT=V(.016,.022,.040);ICE=V(.115,.235,.43)
def smoke(P,q,sd):
    """Night to glacier blue, breaking up like cold smoke. Kept dark: a pale leg reads as a hole against snow."""
    n=fbm(P*V(9,9,6),4,sd);g=noise(P*V(620,620,380),sd+7)*.6+noise(P*V(240,240,150),sd+8)*.4;w=sstep(-.15,.45,fbm(P*V(26,26,15),3,sd+9));m=q+.34*n;return np.clip(sstep(.34,.95,m)+sstep(.12,.55,g)*w*sstep(.22,.62,m)*.42,0,1)
def c_suit(P):
    A=absx(P);z=P[:,2]-U;h,k,a=J['hip'],J['kn'],J['an'];s,e,w=J['sh'],J['el'],J['wr'];c,r,m=flat(P,NIGHT,.70);sg=np.where(P[:,0]>0,1,-1);armz=(A[:,0]>.21)&(z>1.08);lg=(z<.96)&~armz
    t,u,v=bend(P,h,k,OUT);t2,u2,v2=bend(P,k,a,OUT);ta,ua,va=bend(P,s,e,OUT);tf,uf,vf=bend(P,e,w,OUT)
    q=np.where(t<1,t*.52,.52+np.clip(t2,0,1)*.6)*lg;sm=smoke(P,q,500)*lg;fa=np.where(A[:,1]<.02,np.clip(tf,0,1),0)*armz;sm=np.maximum(sm,smoke(P,fa*.74,520)*armz);c=mix(c,ICE,sm);r=r+.10*sm
    yk=yoke(A);rear=(P[:,1]>np.minimum(.025,h[1]+(k-h)[1]*np.clip(t,0,1)+.012))&~armz&(z<1.10);c=mix(c,NIGHT*.45+ICE*.42,aa(-yk)*rear*sstep(.68,.82,z)*.75);c=mix(c,YEL,aa(np.abs(yk-.0062)-.0017)*rear*(z>.66))
    # yellow piping down the outside, broken where the knee panel starts
    vv=np.where(t<1,v,v2);uu=np.where(t<1,u,u2);pipe=aa(np.abs(vv-.013)-.0052)*lg*(uu>0)*(z<1.0);c=mix(c,YEL,pipe);c=mix(c,INK,aa(np.abs(vv-.0215)-.0016)*lg*(uu>0))
    rg=raglan(A);c=mix(c,YEL,aa(np.abs(rg-.009)-.0045)*(z>1.345)*(z<1.462)*(A[:,0]>.045)*(A[:,0]<.215))
    # wordmark down the front of the thigh, the mark on each upper arm
    d=(k-h)/np.linalg.norm(k-h);f=V(.55,-1,0);f=f-d*(f@d);f/=np.linalg.norm(f);ac=np.cross(d,f);L=np.linalg.norm(k-h);p_=A-h;front=(p_@f)>.02;W_=decal('cold',-sg*(t-.47)*L,p_@ac,.036)*front*(t<1)*lg;c=mix(c,V(.86,.87,.88),W_)
    da=(e-s)/np.linalg.norm(e-s);fa_=np.cross(da,V(0,1,0));fa_/=np.linalg.norm(fa_);fa_=fa_*np.sign(fa_[2]);y_=A[:,1]-(s+(e-s)*np.clip(ta,0,1)[:,None])[:,1];mk=decal('mark',y_*sg,-(ta-.46)*np.linalg.norm(e-s),.062)*armz*(((A-s)@fa_)>0)*(ta<.9);c=mix(c,YEL,mk)
    c=mix(c,INK*1.6,aa(np.abs(P[:,0])-.0050)*(P[:,1]<-.03)*(z>.98)*(z<1.5));c=c*(1+.10*fbm(P*18,3,40))[:,None];c,r=dust(c,r,P,.16*sstep(.50,.30,P[:,2])*lg,45,.2);return c,r,m
def c_bib(P):
    c,r,m=flat(P,YEL,.60);z=P[:,2]-U;b=P[:,1]>.01;u=np.where(b,-P[:,0],P[:,0]);v=z-1.235;band=aa(z-1.150);c=mix(c,V(.84,.85,.84),band);c=mix(c,INK,aa(np.abs(z-1.150)-.0016))
    ink=np.where(b,decal('bib_back',u,v,.40),decal('bib_front',u,v,.40))*(np.abs(P[:,0])<.150);c=mix(c,NIGHT,ink);r=r-.12*ink;c=mix(c,INK,aa(-(trim(P)+.0113)));return c*(1+.05*fbm(P*22,3,42))[:,None],r,m
def c_helmet(P):
    c,r,m=flat(P,V(.80,.81,.80),.20);x=np.abs(P[:,0]);z=P[:,2]-H[2];y=P[:,1]-H[1];sg=np.where(P[:,0]>0,1,-1)
    sw=z-.020-.42*(y+.02);c=mix(c,NIGHT,aa(sw));c=mix(c,YEL,aa(np.abs(sw-.0062)-.0016));c=mix(c,YEL,aa(x-.0125)*(z>.0))   # night swept up into white, edged with a yellow pinstripe
    c=mix(c,YEL,decal('mark',(y-.098)*sg,z-.054,.046)*(x>.05));fr=decal('mark',P[:,0],z-.088,.030)*(y<-.05)*0;c=mix(c,NIGHT,fr)
    low=z+.052;c=mix(c,INK,aa(low));r=np.where(low<0,.75,r);return c,r,m
def c_lens(P):
    c,r,m=flat(P,V(.95,.42,.10),.05,.92);t=sstep(H[2]-.06,H[2]+.02,P[:,2]);return mix(c,V(.62,.10,.32),t),r,m
def c_strap(P):
    c,r,m=flat(P,INK,.8);zc=H[2]-.02+(P[:,1]-H[1])*.10;sg=np.where(P[:,0]>0,1,-1);c=mix(c,YEL,decal('cold',(P[:,1]-H[1]-.03)*sg,P[:,2]-zc,.017)*(np.abs(P[:,0])>.05));c=mix(c,YEL,aa(np.abs(np.abs(P[:,2]-zc)-.0165)-.0012));cl=np.abs(P[:,1]-H[1]-.145)<.02;c[cl]=INK*1.5;return c,np.where(cl,.4,r),m
def c_glove(P):
    Q=P-HAND;x,y,z=Q.T;c,r,m=flat(P,V(.058,.058,.062),.50);s=gseam(Q);hand=y<.064;c=mix(c,V(.78,.80,.81),aa(-s)*hand*aa(-.0035-y));c=mix(c,INK*1.2,aa(-s)*aa(y+.0035));r=np.where(s>0,.46,r)
    c=mix(c,YEL,aa(np.abs(s-.0035)-.0021)*hand*aa(-.0035-y));c=mix(c,THREAD*1.6,stitch(s+.0035,y*.9+z*.6,.0,hand*(y>-.004)));bar=(x>.0385)&(np.abs(z)<.0385)&(y>-.021)&(np.abs(np.mod(y+.003,.018)-.009)<.0074)&(y<.0325);c[bar]=INK;r=np.where(bar,.30,r)
    th=(z>.030)&(s<-.004)&(y<.022)&(y>-.020);c=mix(c,YEL,th*aa(np.abs(y-.001)-.0115)*aa(.034-z));cuff=y>.064;c[cuff]=NIGHT*1.3;r=np.where(cuff,.62,r);an=np.arctan2(z,x);rr=np.hypot(x,z)
    c=mix(c,V(.84,.85,.86),aa(np.abs(y-.1105)-.0022)*(rr>.043));tab=(np.abs(y-.081)<.0128)&(rr>.0445)&(np.abs(an-1.15)<.56);c[tab]=YEL;c=mix(c,INK,tab*aa(np.abs(np.abs(y-.081)-.0098)-.0005))
    c=mix(c,YEL,aa(np.abs(y-.1255)-.0046)*(rr>.0455));inn=(rr<.0462)&(y>.104);c[inn]=CHAR*.8;r=np.where(inn,.9,r);c,r=dust(c,r,P,.10,46,.25);return c,r,m
def buckles(c,r,m,k):c[k]=STEEL;return c,np.where(k,.30,r),np.where(k,1.,m)
def c_boot(P):
    Q=P-V(AX,0,U);x,y,z=Q.T;c,r,m=flat(P,NIGHT*1.5,.26);b=shell(Q);c=mix(c,INK*1.3,aa(z-.0405-.012*sstep(-.02,.08,y)));c=mix(c,YEL,aa(np.abs(z-.046-.012*sstep(-.02,.08,y))-.0022))
    k=np.zeros(len(P),bool)
    for yy in(-.132,-.078):
        v=y-yy+(z-.07)*.42;st=(np.abs(v)<.0095)&(b>.0018)&(z>.047);c[st]=INK*1.5;k|=st&((x>.010)|(x<-.010))
    k|=(np.hypot(y-.030,z-.122)<.0142)&(np.abs(x)>.0405);c,r,m=buckles(c,r,m,k);c,r=dust(c,r,P,.65*sstep(.10,.02,z)*(b<.0018),47,.10);return c,r,m
def c_cuff(P):
    Q=cuffQ(P);x,y,z=Q.T;c,r,m=flat(P,NIGHT*1.5,.26);t=np.clip((z-.13)/.215,0,1);cy=.002-.010*t;k=np.hypot(x/.94,(y-cy)/1.10);b=k-(.0535+.0135*t);a=np.arctan2(x,-(y-cy));bk=np.zeros(len(P),bool)
    sp=(np.abs(x)<.0205)&(y>.03)&(z>.15)&(z<.325);c[sp]=INK*1.5;c=mix(c,YEL,aa(np.abs(np.abs(x)-.026)-.0022)*(y>.03)*(z>.15)*(z<.30))
    for zz in(.196,.262):st=(np.abs(z-zz)<.0105)&(b>.0018)&(y<cy+.02);c[st]=INK*1.5;bk|=st&(((a>.28)&(a<1.14))|(a<-.18))
    c,r,m=buckles(c,r,m,bk);p=(np.abs(z-.318)<.0195)&(b>-.002);c[p]=INK*1.3;r=np.where(p,.8,r);m=np.where(p,0.,m);inn=(b<-.0055)&(z>.29);c[inn]=INK;r=np.where(inn,.9,r)
    c=mix(c,YEL,p*aa(np.abs(z-.318)-.0035)*1.);return c,r,m
def c_bind(P):
    c,r,m=flat(P,INK*1.4,.38);Q=P-V(AX,0,0);mt=(np.abs(Q[:,0])>.041)&(Q[:,1]>.08);c[mt]=V(.6,.6,.62);m=np.where(mt,1.,m);c=mix(c,YEL,aa(np.abs(Q[:,1]-.205)-.03)*(Q[:,2]>.08));c=mix(c,WHT,aa(np.abs(Q[:,1]+.245)-.006)*(Q[:,2]>.06));return c,r,m
def c_pole(P):
    Q=P-HAND;Q[:,0]-=bow(-Q[:,2]);c,r,m=flat(P,V(.045,.05,.06),.26,.35);z=Q[:,2];rr=np.hypot(Q[:,0],Q[:,1]);g=(z>-.078)|(rr>.0135);c[g]=INK;r=np.where(g,.7,r);m=np.where(g,0.,m)
    for a,b in((-.34,.10),(-.62,.03)):
        k=np.abs(z-a)<b;c[k]=YEL;m=np.where(k,0.,m);r=np.where(k,.3,r)
    return c,r,m
def c_ski(P):
    c,r,m=flat(P,YEL,.16);y=P[:,1];x=P[:,0]-AX;u=(y-SL0)/(SL1-SL0);d=(u+x*1.6)
    for a,b in((.30,.018),(.345,.008),(.375,.004),(.76,.02)):c=mix(c,INK,aa((np.abs(d-a)-b)*1.7))
    c=mix(c,INK,aa((.80-d)*1.7));c=mix(c,INK,aa((np.abs(d-.045)-.05)*1.7))
    t=np.interp(u,[0,.1,.35,.5,.7,1],[.004,.006,.014,.018,.014,.005]);rise=.115*np.clip((.17-u)/.17,0,1)**2.1+.018*np.clip((u-.94)/.06,0,1)**2;h=P[:,2]-rise
    e=h<t*.38;c[e]=V(.55,.56,.58);m=np.where(e,1.,m);r=np.where(e,.25,r);b=h<.0006;c[b]=INK;m=np.where(b,0.,m);return c,r,m

HS=.93;HC=V(0,.004,1.60+U)
def small(f):return lambda P,*a:f((P-HC)/HS+HC,*a)*HS
def smallc(f):return lambda P:f((P-HC)/HS+HC)
PARTS=[]   # high, low, colour fn, bone rule, material slot
def part(name,f,lo,hi,vh,vl,col,bone,det=None,dec=None,slot='shell',up=True):
    q=1. if not QUICK else 1.6 if RES>=1024 else 2.6;h=sdf_mesh(name+'_hi',f,lo,hi,vh*q,0,det);l=sdf_mesh(name,f,lo,hi,vl);set_attr(h,'rest',verts(h))
    if dec:decimate(l,dec)
    if up:
        for o in(h,l):put_verts(o,verts(o)+D)
    PARTS.append([h,l,col,bone,slot]);print(name,len(h.data.polygons),len(l.data.polygons),flush=True)
def pair(name,*a,bone,**k):
    part(name,*a,bone,**k);h,l,c,b,sl=PARTS[-1];l.name=name+'_L';PARTS[-1][3]=bone+'_L';PARTS.append([None,mirror_ob(l,name+'_R'),c,bone+'_R',sl])
if SURF:exec(open(os.path.join(ROOT,'blender','surfer.py'),encoding='utf8').read())
else:
    part('suit',suit,(-.50,-.42,.25),(.50,.26,1.66),.0014,.0062,c_suit,'skin',suit_det,.62,slot='suit')
    part('bib',bib,(-.26,-.24,1.06),(.26,.26,1.60),.0014,.0036,c_bib,'skin',bib_det,.40,slot='cloth')
    for o in PARTS[-1][:2]:   # only the outer face of the bib and its edge, which runs on under the suit so its cut end never shows
        P=verts(o)-D;s_=suit(P);k=np.where(trim(P)>-.010,s_<-.0058,s_<.0004);bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[v for v in bm.verts if k[v.index]],context='VERTS')
        left=set(bm.faces);isl=[]   # keep the bib, drop scraps that form on the inner arm
        while left:
            st=[left.pop()];c=set(st)
            while st:
                for e_ in st.pop().edges:
                    for g_ in e_.link_faces:
                        if g_ in left:left.discard(g_);c.add(g_);st.append(g_)
            isl.append(c)
        isl.sort(key=len);bmesh.ops.delete(bm,geom=[g_ for c in isl[:-1] for g_ in c],context='FACES');bm.to_mesh(o.data);bm.free();o.data.update();print('bib islands',[len(c) for c in isl][-4:])
    print('bib',len(PARTS[-1][1].data.polygons))
    part('helmet',small(helmet),(-.16,-.21,1.51),(.16,.20,1.90),.0016,.0040,smallc(c_helmet),'head',None,.35)
    part('lens',small(goggle_lens),(-.13,-.18,1.61),(.13,0,1.80),.0018,.0034,smallc(c_lens),'head',None,.35,slot='lens')
    part('frame',small(goggle_frame),(-.13,-.18,1.61),(.13,0,1.80),.0018,.0034,lambda P:flat(P,INK*1.3,.45),'head',None,.35)
    part('strap',small(strap),(-.16,-.21,1.59),(.16,.22,1.81),.0016,.0032,smallc(c_strap),'head',None,.35,slot='cloth')
    part('gaiter',gaiter,(-.12,-.17,1.44),(.12,.12,1.78),.0024,.007,lambda P:flat(P,NIGHT*1.5,.85),'neckhead',gaiter_det,slot='cloth')
    hx=HAND
    pair('glove',glove,hx-V(.09,.10,.09),hx+V(.09,.18,.11),.0014,.0036,c_glove,bone='hand',det=glove_det,dec=.42,slot='leather')
    pair('pole',pole,hx-V(.06,.06,PL+.02),hx+V(.19,.06,.12),.0018,.0030,c_pole,bone='pole',dec=.18)
    pair('boot',boot_lo,(AX-.085,-.25,.04),(AX+.085,.15,.26),.0014,.0036,c_boot,bone='foot',dec=.36,up=False)
    pair('cuff',boot_cuff,(AX-.11,-.20,.14),(AX+.11,.13,.45),.0014,.0036,c_cuff,bone='shin',dec=.36,up=False)
    pair('bind',binding,(AX-.07,-.31,0),(AX+.07,.27,.14),.0016,.0034,c_bind,bone='ski',dec=.3,up=False)
    def skis():
        h=ski(400,9);set_attr(h,'rest',verts(h));l=ski(80,3);PARTS.append([h,l,c_ski,'ski_L','shell']);PARTS.append([None,mirror_ob(l,'ski_R'),c_ski,'ski_R','shell'])
    skis()

# UVs: mirrored parts share their twin's texels
base=[p for p in PARTS if p[0]]
for p in base:set_attr(p[0],'rest',attr(p[0],'rest') if 'rest' in p[0].data.attributes else verts(p[0]))
unwrap([p[1] for p in base],.0012)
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
MASK=np.zeros((RES,RES),bool);col=np.tile(NIGHT,(RES*RES,1));PIT=np.zeros(RES*RES);rm=np.zeros((RES*RES,3));rm[:,0]=1;rm[:,1]=.7
for h,l,f,_,_ in base:
    im=img('rest',RES,flt=True);bake([(h,l)],'EMIT',im,.012,margin=0,samples=1);a=get(im).reshape(-1,4);k=np.nonzero(a[:,3]>.5)[0];MASK.ravel()[k]=True
    c,r,m=f(a[k,:3].astype(float));col[k]=c;rm[k,1]=r;rm[k,2]=m;bpy.data.images.remove(im)
    if l.name.startswith('suit'):PIT[k]=sstep(.115,.055,ln(absx(a[k,:3].astype(float))-J['sh']+V(0,0,.075)))   # the armpit opens when the arms reach forward: shade baked into the closed fold would show
GAP=max(4,RES//340);ao=spread(get(AO)[:,:,0],MASK[::2,::2]&MASK[1::2,::2]&MASK[::2,1::2]&MASK[1::2,1::2],GAP);ao=np.repeat(np.repeat(ao,2,0),2,1).ravel()
PIT=spread(PIT.reshape(RES,RES),MASK,GAP);ao=ao+(1-ao)*.9*PIT.ravel();nn_=get(N);nn_=nn_+(np.array([.5,.5,1,1])[:nn_.shape[-1]]-nn_)*PIT[:,:,None];put(N,spread(nn_,MASK,GAP));col=spread(col.reshape(RES,RES,3),MASK,GAP).reshape(-1,3);rm=spread(rm.reshape(RES,RES,3),MASK,GAP).reshape(-1,3)
rm[:,0]=ao;col=np.clip(col,0,1)*(.55+.45*ao)[:,None]
srgb=np.where(col<.0031308,col*12.92,1.055*col**(1/2.4)-.055)
C=img('skier_c',RES,color=True);put(C,np.concatenate([srgb,np.ones((RES*RES,1))],1))
O=img('skier_orm',RES//2);o2=rm.reshape(RES,RES,3)[::2,::2].reshape(-1,3);put(O,np.concatenate([o2,np.ones((len(o2),1))],1));N.pack()
MAT={n:pbr(n,C,N,O) for n in dict.fromkeys(p[4] for p in PARTS)}

# ---------- rig ----------
arm_=bpy.data.armatures.new('rig');rig=bpy.data.objects.new('rig',arm_);s.collection.objects.link(rig);select([rig]);bpy.ops.object.mode_set(mode='EDIT')
def bone(n,a,b,parent=None):
    e=arm_.edit_bones.new(n);e.head=a;e.tail=b;e.parent=arm_.edit_bones[parent] if parent else None
u=lambda k:J[k]+D
bone('pelvis',u('pelvis'),u('spine'));bone('spine',u('spine'),u('chest'),'pelvis');bone('chest',u('chest'),u('neck'),'spine');bone('neck',u('neck'),u('head'),'chest');bone('head',u('head'),u('head')+V(0,0,.2),'neck')
for n,sx in(('L',1),('R',-1)):
    m=lambda v:mir(v,sx)
    bone('clav_'+n,m(u('clav')),m(u('sh')),'chest');bone('uparm_'+n,m(u('sh')),m(u('el')),'clav_'+n);bone('foarm_'+n,m(u('el')),m(u('wr')),'uparm_'+n);bone('hand_'+n,m(HAND+D),m(HAND+D)+V(0,0,-.1),'foarm_'+n);bone('pole_'+n,m(HAND+D),m(HAND+D)+V(0,0,-.1),'hand_'+n)   # a bone of its own: the bend turns in the fist
    
    bone('thigh_'+n,m(u('hip')),m(u('kn')),'pelvis');bone('shin_'+n,m(u('kn')),m(u('an')),'thigh_'+n);bone('foot_'+n,(sx*AX,0,0),(sx*AX,-.2,0));bone('ski_'+n,(sx*AX,0,0),(sx*AX,.2,0))
    for h_,j,par in(('hipj_','hip','pelvis'),('knee_','kn','thigh_'+n),('shj_','sh','clav_'+n),('elbow_','el','uparm_'+n)):bone(h_+n,m(u(j)),m(u(j))+V(0,0,.05),par)   # half-way joints keep a bent limb round
bpy.ops.object.mode_set(mode='OBJECT')
segs={b.name:(np.array(b.head_local),np.array(b.tail_local)) for b in arm_.bones}
HEAT=['pelvis','spine','chest','neck']+[a+'_'+b for a in('clav','uparm','foarm','thigh','shin') for b in'LR'];HALF=[(h+b,p if p=='pelvis' else p+b,c+b) for h,p,c in(('hipj_','pelvis','thigh_'),('knee_','thigh_','shin_'),('shj_','clav_','uparm_'),('elbow_','uparm_','foarm_')) for b in'LR']
def heat(o):
    """Weights by diffusion through the body's volume, then the half-way joints take the overlap."""
    for b in arm_.bones:b.use_deform=b.name in HEAT
    select([o,rig],rig);bpy.ops.object.parent_set(type='ARMATURE_AUTO');W=np.zeros((len(HEAT)+len(HALF),len(o.data.vertices)));ix={g.index:HEAT.index(g.name) for g in o.vertex_groups if g.name in HEAT}
    for v in o.data.vertices:
        for g in v.groups:
            if g.group in ix:W[ix[g.group],v.index]=g.weight
    print('unweighted',(W.sum(0)<.01).sum());o.vertex_groups.clear();o.modifiers.clear();o.parent=None;W/=np.maximum(W.sum(0),1e-6);e=edges(o);nn=np.maximum(np.bincount(e.ravel(),minlength=W.shape[1]),1)
    for _ in range(4):W=.5*W+.5*np.array([(np.bincount(e[:,0],w[e[:,1]],len(nn))+np.bincount(e[:,1],w[e[:,0]],len(nn)))/nn for w in W])
    for i,(h_,p_,c_) in enumerate(HALF):a,b=HEAT.index(p_),HEAT.index(c_);k=np.minimum(W[a],W[b])*.9;W[a]-=k;W[b]-=k;W[len(HEAT)+i]+=2*k
    q=np.sort(W,0)[-4];W[W<q]=0;return W/W.sum(0)
from mathutils.kdtree import KDTree
SUIT=next(p[1] for p in PARTS if p[1].name.startswith('suit'));WS=heat(SUIT);SKIN=HEAT+[h[0] for h in HALF];KD=KDTree(len(SUIT.data.vertices))
for i,v in enumerate(SUIT.data.vertices):KD.insert(v.co,i)
KD.balance()
def worn(P):   # anything worn over the suit moves exactly with it
    W=np.zeros((len(SKIN),len(P)))
    for i,p in enumerate(P):
        for _,j,d in KD.find_n(p,6):W[:,i]+=WS[:,j]/(d*d+1e-7)
    W/=W.sum(0);q=np.sort(W,0)[-4];W[W<q]=0;return W/W.sum(0)
def prune(W):q=np.sort(W,0)[-4];W=np.where(W<q,0,W);return W/W.sum(0)
BIB_=None
if not SURF:
    # the bib is stretched cloth: it rides on the trunk and collarbones, evenly, and the suit around its edge moves with it
    BIB_=next(p[1] for p in PARTS if p[1].name.startswith('bib'));kb=KDTree(len(BIB_.data.vertices))
    for i,v_ in enumerate(BIB_.data.vertices):kb.insert(v_.co,i)
    kb.balance()
    def spread(W,o,n):
        e=edges(o);nn=np.maximum(np.bincount(e.ravel(),minlength=W.shape[1]),1)
        for _ in range(n):W=.5*W+.5*np.array([(np.bincount(e[:,0],w[e[:,1]],len(nn))+np.bincount(e[:,1],w[e[:,0]],len(nn)))/nn for w in W])
        return W
    WB=worn(verts(BIB_));arms=[i for i,b in enumerate(SKIN) if b[:-1] in('uparm_','shj_','foarm_','elbow_')]
    for i in arms:j=SKIN.index('clav_'+SKIN[i][-1]);WB[j]+=WB[i];WB[i]=0   # at most four bones compete at the armhole: a fifth would be cut off vertex by vertex, and the edge would step
    WB[SKIN.index('chest')]+=WB[SKIN.index('neck')];WB[SKIN.index('neck')]=0
    WB=spread(WB,BIB_,60);ps=verts(SUIT);near=[kb.find_n(q,4) for q in ps];dn=np.array([q[0][2] for q in near]);bl=sstep(.050,.0,trim(ps-D))*sstep(.060,.020,dn)*sstep(.97,.6,sum(WS[i] for i in arms if SKIN[i][:4]!='shj_'))
    WN=np.array([np.average(WB[:,[q[1] for q in ns]],axis=1,weights=[1/(q[2]**2+1e-7) for q in ns]) for ns in near]).T;WS=prune(spread(WS*(1-bl)+WN*bl,SUIT,2));WB=prune(WB);print('rim follows bib',(bl>.5).sum())
for h,l,f,rule,slot in PARTS:
    P=verts(l)
    if rule=='skin':
        names=SKIN;W=WS if l is SUIT else worn(P)
        if l is BIB_:W=WB
    elif rule=='neckhead':
        q=sstep(1.515+U,1.60+U,P[:,2]-D[2]);names=SKIN+['head'];W=np.concatenate([worn(P)*(1-q),[q]])
    elif rule.startswith('bootie'):q=sstep(-.010,.055,(P-V(np.sign(P[:,0]).mean()*AX,0,.17))@(np.array([np.sign(P[:,0]).mean(),1,1])*SD));names=['foot_'+rule[-1],'shin_'+rule[-1]];W=np.array([1-q,q])   # the shaft follows the shin
    elif rule.startswith('hand') and l.name.startswith('glove'):q=sstep(.040,.078,P[:,1]-(HAND+D)[1]);names=[rule,'foarm_'+rule[-1]];W=np.array([1-q,q])   # the gauntlet stays on the wrist
    else:names=[rule];W=np.ones((1,len(P)))
    for n,w in zip(names,W):
        g=l.vertex_groups.new(name=n)
        for i in np.nonzero(w>0)[0]:g.add([int(i)],float(w[i]),'REPLACE')
    l.data.materials.clear();l.data.materials.append(MAT[slot])
    for a in('rest',):
        if a in l.data.attributes:l.data.attributes.remove(l.data.attributes[a])
if not SURF:
    ps=verts(SUIT);nb=np.array([kb.find(q)[2] for q in ps]);ts=trim(ps-D);k=(ts<-.060)&(nb<.013);n_=normals(SUIT);sink=.006*sstep(.004,-.006,ts)*(nb<.013);put_verts(SUIT,ps-n_*sink[:,None])
    bm=bmesh.new();bm.from_mesh(SUIT.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[v for v in bm.verts if k[v.index]],context='VERTS');bm.to_mesh(SUIT.data);bm.free();SUIT.data.update();print('suit under bib cut',k.sum())   # hidden, and could only poke through; its rim tucks in beneath the hem
lows=[p[1] for p in PARTS]
for p in base:bpy.data.objects.remove(p[0])
select(lows);bpy.ops.object.join();body_=bpy.context.view_layer.objects.active;body_.name=WHO
body_.parent=rig;md=body_.modifiers.new('rig','ARMATURE');md.object=rig
print('TRIS',sum(len(p.vertices)-2 for p in body_.data.polygons))
if not QUICK:bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender',WHO+'.blend'),compress=True)
export(WHO+('_draft' if QUICK else ''),[rig,body_],76)
if QUICK and SURF:
    preview('sf_front',(1.3,-2.5,1.5),(0,-.05,.92),50,900,1100,24);preview('sf_back',(1.6,2.3,1.6),(0,-.05,.92),50,900,1100,24);preview('sf_face',(.30,-.75,1.68),(0,-.0,1.61),70,900,900,48);preview('sf_hand',(1.0,-.9,1.35),(.32,-.17,1.12),75,900,700,24);preview('sf_boot',(.75,-.75,.45),(.14,-.05,.17),60,900,700,24)
elif QUICK:
    preview('sk_front',(1.3,-2.5,1.5),(0,-.05,.92),50,900,1100,24);preview('sk_back',(1.6,2.3,1.6),(0,-.05,.92),50,900,1100,24);preview('sk_boot',(.95,-.75,.55),(.14,-.05,.2),50,900,700,24);preview('sk_hand',(1.0,-.9,1.35),(.30,-.15,1.10),65,900,700,24)
