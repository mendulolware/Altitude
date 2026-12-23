"""The surfer: the racer's body in winter neoprene, with a hood, a face, open hands, booties and a contest jersey.
Run as WHO=surfer sh run.sh skier; skier.py executes this in place of the racer's parts and keeps its own bake, rig and weights."""
NEO=V(.0125,.0135,.016);RUB=V(.030,.031,.034)
# ---- suit and jersey, one surface: the lycra is a raised layer with its own folds ----
def jersey(P):
    """Edge of the jersey, positive outside: hem, collar and short sleeves."""
    A=absx(P);z=P[:,2]-U;s,e=J['sh'],J['el'];t=(A-s)@(e-s)/((e-s)@(e-s));armz=(A[:,0]>.19)&(z>1.10);hem=.955+.010*np.sin(np.arctan2(P[:,0],P[:,1])*3+1)-z
    neck=.098-ln((P-V(0,.012,1.560+U))/V(1.0,.96,1.0));sl=np.where(armz,(t-.60)*.31+.004*np.sin(np.arctan2(A[:,1]-s[1],A[:,2]-1.35-U)*3),-1.);return np.maximum(np.maximum(hem,neck),sl)
def neo_det(P,d):
    A=absx(P);h,k,a=J['hip'],J['kn'],J['an'];s,e,w=J['sh'],J['el'],J['wr'];z=P[:,2]-U;armz=(A[:,0]>.21)&(z>1.08);lg=(z<.96)&~armz;j=jersey(P);out=sstep(-.001,.002,j)
    back=sstep(-.02,.05,(A-k)[:,1])*.7+.3
    # thick rubber folds: few, round and deep, where a joint closes
    o=wrinkle(P,h,k,17,601,.0056,[(1.0,.060)],.9)*lg*back+wrinkle(P,k,a,17,611,.0050,[(0,.055),(.90,.10)],.9)*lg*(z<.72)*back+wrinkle(P,h,k,14,621,.0062,[(.04,.075)],.9)*(z<1.0)*~armz
    o=o+(wrinkle(P,s,e,19,631,.0046,[(1.,.050)],.9)+wrinkle(P,e,w,20,641,.0044,[(0,.050),(.92,.055)],.9))*armz;o=o+wrinkle(P,(0,0,.86+U),(0,0,1.05+U),14,651,.0050,[(.55,.07)],1.5)*(z<1.0)*~armz
    t,u,v=bend(P,h,k,OUT);t2,u2,v2=bend(P,k,a,OUT);th=lg&(t<1);sh=lg&(t>=1);ta,ua,va=bend(P,s,e,OUT);tf,uf,vf=bend(P,e,w,OUT)
    gl=lambda x,g:g*(.0008*sstep(.0050,.0032,np.abs(x))-.0010*seam(x,.0010))            # glued and taped seams
    o=o+(gl(v-.012,th&(u>0))+gl(v2-.012,sh&(u2>0))+gl(v,th&(u<0)&(t>.15))+gl(vf,armz&(ta>1)&(uf<0))+gl((ta-.985)*.31,armz&(ua>-9)))
    kp=pad(P);bars=np.abs(np.mod((A-k)[:,2]*1.+.35*np.abs(A[:,0]-k[0]),.0135)-.00675)-.0046;o=o+sstep(.001,-.001,kp)*(.0010+.0009*sstep(.0006,-.0006,bars))
    o=o*(.25+.75*out)
    # lycra: thin, pulled tight across the chest, bunched at the waist and gathered under the arm
    g=np.arctan2(P[:,0],P[:,1]);sx=(P[:,0]<0)*13.;fo=lambda X,sd:(1-np.abs(noise(X+.45*noise(P*10,sd+7)[:,None],sd)))**3-.32
    di=fo(np.stack([(z-A[:,0]*.80)*24+sx,A[:,0]*6+sx,P[:,1]*6],-1),661);ho=fo(np.stack([z*38+.9*np.sin(g*2+1),np.cos(g)*1.7,np.sin(g)*1.7],-1),671);ar=fo(np.stack([ta*9.,np.cos(np.arctan2(va,ua))*1.6+sx,np.sin(np.arctan2(va,ua))*1.6],-1),681)
    ly=.0032*di*sstep(1.46,1.36,z)*sstep(1.10,1.2,z)*~armz+.0052*ho*sstep(1.24,1.08,z)*~armz+.0034*ar*armz+.0016
    hemr=.0010*sstep(.0008,-.0008,np.abs(j+.012)-.0118)-.0010*seam(j+.022,.0009);return o+(1-out)*(ly+hemr)
def pad(P):
    A=absx(P);k=J['kn'];q=A-k;return np.where(q[:,1]<.02,(np.hypot(q[:,0]/.050,np.maximum(np.abs(q[:,2])-.050,0)/.046)-1)*.046,.05)
def c_neo(P):
    A=absx(P);z=P[:,2]-U;h,k,a=J['hip'],J['kn'],J['an'];s,e,w=J['sh'],J['el'],J['wr'];sg=np.where(P[:,0]>0,1,-1);c,r,m=flat(P,NEO,.50);armz=(A[:,0]>.21)&(z>1.08);lg=(z<.96)&~armz
    t,u,v=bend(P,h,k,OUT);t2,u2,v2=bend(P,k,a,OUT);ta,ua,va=bend(P,s,e,OUT);tf,uf,vf=bend(P,e,w,OUT);c=c*(1+.25*fbm(P*60,3,700))[:,None]
    kp=aa(pad(P));c=mix(c,RUB*.9,kp);r=r+.18*kp
    sd=lambda x,g:aa(np.abs(x)-.0042,.0010)*g;tp=np.clip(sd(v-.012,lg&(t<1)&(u>0))+sd(v2-.012,lg&(t>=1)&(u2>0)),0,1);c=mix(c,ICE*.62,tp);r=r-.12*tp;c=mix(c,NEO*2.2,np.clip(sd(vf,armz&(ta>1)&(uf<0))+sd((ta-.985)*.31,armz),0,1)*.7)
    d=(k-h)/np.linalg.norm(k-h);f=V(.55,-1,0);f=f-d*(f@d);f/=np.linalg.norm(f);ac=np.cross(d,f);L=np.linalg.norm(k-h);p_=A-h;W_=decal('cold',-sg*(t-.50)*L,p_@ac,.030)*((p_@f)>.02)*(t<1)*lg;c=mix(c,V(.55,.58,.60),W_)
    fa=(w-e)/np.linalg.norm(w-e);fb=np.cross(fa,V(0,0,1));fb/=np.linalg.norm(fb);q_=A-e;mk=decal('mark',(q_[:,2]-(w-e)[2]*np.clip(tf,0,1)),-(tf-.45)*np.linalg.norm(w-e)*sg,.046)*armz*(tf>.05)*((q_@fb)*np.sign(fb[0])>.0);c=mix(c,V(.55,.58,.60),mk)
    # jersey
    j=jersey(P);jm=aa(j,.0008);b=P[:,1]>.01;x=np.where(b,-P[:,0],P[:,0]);v_=z-1.235;cj=np.tile(YEL*V(.96,.94,1),(len(P),1));cj=mix(cj,NIGHT*1.2,aa(z-1.045,.0010)*~armz)
    side=aa(.128+.095*sstep(1.20,1.37,z)-A[:,0]+.02*np.sin(z*9),.002)*~armz*(z<1.37);cj=mix(cj,NIGHT*1.2,side);ink=np.where(b,decal('bib_back',x,v_,.40),decal('bib_front',x,v_,.40))*(np.abs(P[:,0])<.128)*~armz*(z>1.075);cj=mix(cj,NIGHT,ink)
    cj=mix(cj,NIGHT*1.2,aa(-(j+.023))*(z>.99));cj=cj*(1+.05*fbm(P*22,3,42))[:,None];c=mix(c,cj,jm);r=r*(1-jm)+.46*jm;return c,r,m
# ---- head ----
E_=V(0,-.012,1.715)
def skull(P):
    Q=P-E_;A=absx(Q);d=smin(ell(Q,(0,.020,.036),(.0745,.094,.081)),ell(Q,(0,-.020,-.046),(.0555,.068,.068)),.045);d=smin(d,ell(Q,(0,-.076,-.0985),(.021,.019,.0165)),.026)
    return smin(d,ell(A,(.045,-.060,-.030),(.024,.022,.020)),.024)
def hood(P):
    """Neoprene hood with a moulded mask: a ridge over the nose, a soft bulge over the mouth, the jaw showing through."""
    Q=P-E_;d=smin(skull(P),smin(cone(P,(0,.018,1.475+U),(0,.004,1.60+U),.0670,.0610),ell(Q,(0,.020,-.080),(.062,.070,.070)),.03),.040);d=smin(d,smin(cone(Q,(0,-.084,.010),(0,-.1045,-.0330),.0085,.0125),ell(Q,(0,-.0830,-.0660),(.0310,.0215,.0230)),.016),.016)-.0056
    pn=panel(P);return d-.0022*sstep(.0012,-.0012,pn)*(Q[:,1]<0)
def panel(P):
    Q=P-E_;return (np.hypot(Q[:,0]/.0420,(Q[:,2]+.0560)/np.where(Q[:,2]>-.056,.052,.0330))-1)*.038
def pores(P):
    """Breathing holes in rows either side of the middle."""
    Q=P-E_;x=np.abs(Q[:,0]);z=Q[:,2]+.0660;i=np.clip(np.round((x-.0050)/.0062),0,3);k=np.clip(np.round(z/.0068),-1,1);return np.where(Q[:,1]<-.05,np.hypot(x-.0050-i*.0062,z-k*.0068-(i%2)*.0034*np.where(k<1,1,-1)*0)-.00165*(1-.13*i),.05)
def hood_det(P,d):
    Q=P-E_;s_=np.abs(Q[:,0])-.030-.012*np.cos(Q[:,1]*18);o=wrinkle(P,(0,0,1.46+U),(0,-.005,1.66+U),15,731,.0052,[(.12,.05),(.50,.045)],1.3)*np.where(Q[:,1]<-.03,sstep(-.075,-.095,Q[:,2]),1);pn=panel(P)*(Q[:,1]<0)+.05*(Q[:,1]>=0)
    return o+(Q[:,1]>-.055)*(.0008*sstep(.005,.0032,np.abs(s_))-.0010*seam(s_,.0010))*(Q[:,2]>-.03)-.0011*seam(pn-.0030,.0010)-.0040*sstep(.0004,-.0006,pores(P))+.0002*noise(P*160,733)
def c_hood(P):
    Q=P-E_;c,r,m=flat(P,NEO,.50);c=c*(1+.25*fbm(P*60,3,701))[:,None];s_=np.abs(Q[:,0])-.030-.012*np.cos(Q[:,1]*18);c=mix(c,NEO*2.2,aa(np.abs(s_)-.0042)*(Q[:,1]>-.055)*(Q[:,2]>-.03)*.7);k=aa(panel(P))*(Q[:,1]<0);c=mix(c,RUB*.95,k);r=r+.16*k;c=mix(c,NEO*.25,aa(pores(P),.0004))
    sg=np.where(P[:,0]>0,1,-1);c=mix(c,YEL,decal('mark',(Q[:,1]-.030)*sg,Q[:,2]-.030,.030)*(np.abs(Q[:,0])>.045));return c,r,m
# ---- reef helmet: a thin shell with ear cups, and a tinted visor down to the nose ----
def shell_(P):
    Q=P-E_;A=absx(Q);return smin(ell(Q,(0,.012,.030),(.0935,.1160,.0975)),ell(A,(.0665,.014,-.026),(.0290,.048,.056)),.022)
def h_edge(P):
    """Below the rim, positive: high over the brow, down round the ears, up again at the nape."""
    Q=P-E_;y=Q[:,1];return np.interp(y,[-.12,-.070,-.040,-.022,.045,.066,.13],[.036,.034,.014,-.066,-.066,-.046,-.042])-Q[:,2]
def helmet(P):
    d=shell_(P);e=h_edge(P)*.80;return smin(smax(d,e,.0050),np.hypot(d+.0010,e+.0020)-.0042,.0022)
def vents(P):
    Q=P-E_;d=None
    for a,z0 in((.0,.103),(.55,.096),(-.55,.096)):
        c,s_=np.cos(a),np.sin(a);u=Q[:,0]*c+Q[:,1]*s_*0;q=np.hypot(np.maximum(np.abs(Q[:,1]-.018)-.034,0),Q[:,0]-a*.075)-.0052;q=np.where(Q[:,2]>.05,q,.05);d=q if d is None else np.minimum(d,q)
    return d
def helmet_det(P,d):
    Q=P-E_;ear=np.hypot((Q[:,1]-.014),(Q[:,2]+.026));sl=np.abs(np.mod(ear,.0085)-.00425)-.0016;return -.0032*sstep(.0010,-.0010,vents(P))-.0022*sstep(.0006,-.0006,sl)*(ear<.027)*(ear>.007)*(np.abs(Q[:,0])>.05)
def c_helmet(P):
    Q=P-E_;c,r,m=flat(P,V(.78,.79,.78),.16);s_=smoke(P,np.clip((Q[:,1]+.030)/.10-.35*Q[:,2]/.1,-.6,1.3),770);c=mix(c,NIGHT*1.2,s_);rim=aa(np.abs(h_edge(P))-.0062)*(shell_(P)>-.004);c=mix(c,RUB*.7,rim);r=r+.35*rim;v=aa(vents(P));c=mix(c,RUB*.3,v);r=r+.5*v
    ear=np.hypot((Q[:,1]-.014),(Q[:,2]+.026));sl=aa(np.abs(np.mod(ear,.0085)-.00425)-.0016)*(ear<.027)*(ear>.007)*(np.abs(Q[:,0])>.05);c=mix(c,RUB*.3,sl);sg=np.where(P[:,0]>0,1,-1);k=decal('mark',(Q[:,1]-.026)*sg,Q[:,2]-.052,.046)*(np.abs(Q[:,0])>.045);c=mix(c,YEL,k);st=aa(np.abs(Q[:,0])-.0070)*(Q[:,2]>.02)*(vents(P)>.004);c=mix(c,YEL,st);return c,r,m
def visor(P):
    Q=P-E_;d=np.abs(ell(Q,(0,.004,-.022),(.0990,.1350,.1185)))-.0024;ang=np.arctan2(np.abs(Q[:,0]),-Q[:,1]);lo=-.0460+.010*sstep(.35,1.25,ang)+.004*np.exp(-(Q[:,0]/.014)**2);hi=.0480-.016*sstep(.7,1.4,ang);z=Q[:,2];b=np.maximum(np.maximum(lo-z,z-hi),(ang-1.42)*.09)
    d=smax(d,b,.0016);piv=smax(np.hypot(Q[:,1]+.010,Q[:,2]-.004)-.0105,np.abs(np.abs(Q[:,0])-.0985)-.0030,.0015);return np.minimum(d,piv)
def c_visor(P):
    Q=P-E_;c,r,m=flat(P,V(.020,.024,.030),.05);ang=np.arctan2(np.abs(Q[:,0]),-Q[:,1]);k=(ang>1.30)*1.;c=mix(c,RUB*.6,k);r=r+.35*k;return c,r,m
# ---- open hands: relaxed, a little cupped, fingers apart as they are when the arms do the balancing ----
def hand_(P):
    Q=P-HAND;d=box(Q,(.002,-.004,.001),(.0148,.046,.0405),.0140);dg=np.pi/180
    for z0,sp,L,cu,r in((.0300,7,.96,0,1.),(.0105,2,1.05,2,1.03),(-.0095,-3,.99,6,1.),(-.0285,-10,.80,11,.90)):
        p=V(.003,-.040,z0);F=None
        for a,l,ra,rb in((8,.050,.0128,.0118),(28,.030,.0118,.0108),(44,.024,.0108,.0088)):
            c=(a+cu)*dg;q=p+V(-np.sin(c),-np.cos(c)*np.cos(sp*dg),np.sin(sp*dg)*np.cos(c))*l*L;f=cone(Q,p,q,ra*r,rb*r);F=f if F is None else smin(F,f,.003);p=q
        d=smin(d,F,.0052)
    d=smin(d,ell(Q,(-.0110,.014,.026),(.0170,.034,.0180)),.012);d=smin(d,ell(Q,(-.0080,.012,-.026),(.0140,.034,.0150)),.012)
    th=smin(cone(Q,(-.010,.032,.028),(-.019,.002,.055),.0170,.0142),cone(Q,(-.019,.002,.055),(-.024,-.029,.0665),.0142,.0122),.004);th=smin(th,cone(Q,(-.024,-.029,.0665),(-.0275,-.050,.0690),.0122,.0098),.003);d=smin(d,th,.0085)
    r=np.sqrt((Q[:,0]/.92)**2+(Q[:,2]/1.06)**2);d=smin(d,smax(r-np.interp(Q[:,1],[.030,.062,.085,.128],[.0345,.0320,.0350,.0395]),np.maximum(.020-Q[:,1],Q[:,1]-.127),.004),.018);return smin(d,np.hypot(r-.0392,(Q[:,1]-.1255)*.8)-.0026,.0015)
def hand_det(P,d):
    Q=P-HAND;x,y,z=Q.T;o=wrinkle(P,HAND+V(0,.11,0),HAND+V(0,-.02,0),30,751,.0024,[(.40,.03)],1.);o=o+.0016*fbm(P*70,3,752)*sstep(.01,-.03,y)*.5
    fr=np.abs(np.abs(z-.001)-np.interp(-y,[.02,.10],[.0195,.022]))
    for y0 in(-.088,-.115):o=o-.0011*seam(y-y0-.004*np.cos(z*60),.0016)*(x<.004)
    palm=(x<-.006)&(y<.03);gr=np.maximum(np.abs(np.mod(x*.3+y+z*.58,.0052)-.0026),np.abs(np.mod(y-z*.58,.0052)-.0026));o=o+palm*.0004*sstep(.0021,.0014,gr);return o-.0008*seam(y-.095,.0012)
def c_hand(P):
    Q=P-HAND;x,y,z=Q.T;c,r,m=flat(P,NEO*1.05,.52);c=c*(1+.25*fbm(P*60,3,702))[:,None];p=sstep(-.002,-.007,x)*(y<.03);c=mix(c,RUB*.85,p);r=r+.14*p;rr=np.hypot(x/.92,z/1.06);c=mix(c,ICE*.62,aa(np.abs(y-.095)-.0030)*(rr>.028));k=decal('mark',z*np.where(P[:,0]>0,-1,1),-(y-.015),.026)*(x>.008);c=mix(c,V(.55,.58,.60),k);return c,r,m
# ---- booties: split toe, rubber sole; the ankle sits 85 mm above the sole ----
SOLE=.085;SD=J['kn']+D-V(AX,0,.17);SD/=np.linalg.norm(SD)
def bootq(P):return P-V(AX,0,.17-SOLE)
def btop(Q):return (Q-V(0,.004,.085))@SD
def bootie(P):
    Q=bootq(P);x,y,z=Q.T;a=V(0,.004,.085);d=ell(Q,(0,.037,.036),(.0350,.0350,.0420));d=smin(d,cone(Q,a,a+SD*.17,.0420,.0520),.030);d=smin(d,cone(Q,(0,.012,.052),(.003,-.085,.036),.0385,.0330),.032);d=smin(d,ell(Q,(.005,-.112,.026),(.0480,.052,.0290)),.026);d=smin(d,ell(Q,(.000,-.160,.021),(.0415,.040,.0225)),.020)
    d=smin(d,ell(np.stack([np.abs(x),y,z],-1),(.031,.004,.083),(.014,.016,.018)),.014);d=d+.0042*np.exp(-((x+.013)/.0028)**2)*sstep(-.138,-.156,y);d=smax(d,-z,.007);rd=sstep(.0012,-.0012,z-.0150-.010*sstep(-.14,-.19,y)-.006*sstep(.03,.06,y));d=d-.0016*rd;t=btop(Q)
    st=sstep(.001,-.001,np.abs(t-.030+.25*(y-.004))-.0115);d=d-.0022*st;return smax(d,t-.150,.0040)
def bootie_det(P,d):
    Q=bootq(P);x,y,z=Q.T;a=V(AX,0,.17);o=wrinkle(P,a-SD*.03,a+SD*.15,24,761,.0044,[(.35,.035),(.95,.04)],1.)+.0012*fbm(P*45,3,762);tr=(z<.004)*(.0012*sstep(.0008,-.0008,np.abs(np.mod(y+.4*np.abs(x),.011)-.0055)-.0032));return o*sstep(.018,.03,z)*sstep(.004,.012,np.abs(btop(Q)-.030+.25*(y-.004))-.008)-tr-.0010*seam(btop(Q)-.143,.0010)
def c_bootie(P):
    Q=bootq(P);x,y,z=Q.T;c,r,m=flat(P,NEO,.52);c=c*(1+.25*fbm(P*60,3,703))[:,None];s_=aa(z-.0150-.010*sstep(-.14,-.19,y)-.006*sstep(.03,.06,y));c=mix(c,RUB*1.1,s_);r=r+.20*s_;st=aa(np.abs(btop(Q)-.030+.25*(y-.004))-.0112);c=mix(c,RUB*.6,st);c=mix(c,YEL,st*(np.abs(y+.02)<.014)*(x>0)*.9);return c,r,m
part('suit',suit,(-.50,-.42,.25),(.50,.26,1.66),.0014,.0062,c_neo,'skin',neo_det,.70,slot='neo')
part('hood',small(hood),(-.13,-.17,1.44),(.13,.15,1.86),.0013,.0046,smallc(c_hood),'neckhead',small(hood_det),.55,slot='neo')
part('helmet',small(helmet),(-.13,-.14,1.60),(.13,.16,1.88),.0014,.0040,smallc(c_helmet),'head',small(helmet_det),.6,slot='shell')
part('visor',small(visor),(-.13,-.16,1.64),(.13,.05,1.80),.0009,.0020,smallc(c_visor),'head',slot='lens')
hx=HAND
pair('glove',hand_,hx-V(.07,.19,.07),hx+V(.07,.16,.10),.0011,.0032,c_hand,bone='hand',det=hand_det,dec=.55,slot='neo')
pair('bootie',bootie,(AX-.075,-.225,.075),(AX+.075,.15,.36),.0013,.0040,c_bootie,bone='bootie',det=bootie_det,dec=.55,up=False,slot='neo')
