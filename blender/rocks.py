import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
s=reset();O=[];T=2048
for i,(r,sd) in enumerate((((1.5,1.1,1.0),3),((1.0,1.35,.75),14),((2.4,1.7,1.9),25))):
    if os.environ.get('ONE') not in(None,str(i)):continue
    rg=np.random.default_rng(sd);r=np.array(r);M=r.max();BL=[]
    for b in range(5):      # several broken blocks of the same outcrop, sharing bedding and joint directions
        c=np.zeros(3) if b==0 else V(*rg.uniform(-.62,.62,2),rg.uniform(-.35,.15))*r;q=r*(1. if b==0 else rg.uniform(.38,.62));a=rg.uniform(-.25,.25)+.3*b*(b>0);ca,sa=np.cos(a),np.sin(a);pl=[]
        for n in ((1,.15,.1),(-1,-.2,.12),(.1,1,.05),(-.15,-1,.15),(.18,.12,1),(-.1,.1,-1)):
            n=np.array(n)+rg.normal(size=3)*.13;n=V(n[0]*ca-n[1]*sa,n[0]*sa+n[1]*ca,n[2]);n/=np.linalg.norm(n);pl.append((n,rg.uniform(.70,.86)*np.linalg.norm(n*q)))
        for _ in range(9):n=rg.normal(size=3);n/=np.linalg.norm(n);pl.append((n,rg.uniform(.74,.95)*np.linalg.norm(n*q)))
        BL.append((c,q,pl))
    def rock(P):
        Q=P+.07*M*np.stack([fbm(P/M*1.8,2,sd),fbm(P/M*1.8,2,sd+3),fbm(P/M*1.8,2,sd+6)],-1);out=np.full(len(P),9.)
        for c,q,pl in BL:
            d=ell(Q,c,q*1.05)
            for n,o in pl:d=smax(d,(Q-c)@n-o,.018*M)
            out=smin(out,d,.012*M)
        return smax(out,ell(P,(0,0,0),r*1.22),.03*M)
    def bed(q):w=fbm(q*3,3,sd+9);return w,q@V(.22,.14,1)*6.5+w*.9
    def det(P):
        q=P/M;w,st=bed(q);f=st-np.floor(st);led=sstep(0,.18,f)*sstep(1,.72,f)       # stepped bedding
        cr=1-np.abs(noise(q*V(3.2,3.2,4)+w[:,None]*.8,sd+20));cr2=1-np.abs(noise(q*V(8,8,10)+w[:,None],sd+21))
        return M*(.055*fbm(q*4.5,6,sd+30)+.026*(led-.6)*np.clip(.6+w*1.6,0,1)-.24*np.maximum(cr-.93,0)-.084*np.maximum(cr2-.93,0)+.010*fbm(q*30,3,sd))
    def snow(P):
        k=.055+.045*fbm(P/M*2.2,3,sd+50);return smax(smin(rock(P-V(0,0,.05*M)),rock(P-V(0,0,.10*M)),.05*M)+M*(.108-k),-(P[:,2]+.10*M-.10*M*fbm(P/M*2,2,sd+51)),.05*M)
    def fine(P,d):return det(P)*sstep(-.015*M,.03*M,snow(P)-rock(P))     # relief on bare stone only, evaluated only near the surface
    h=sdf_mesh('h',lambda P:smin(rock(P),snow(P),.022*M),-r*1.32-.1,r*1.32+V(.1,.1,.3),M/125,0,fine,reach=.06*M);l=dup(h,'rock%d'%i);decimate(l,5200/len(l.data.polygons)/2);unwrap([l],.004)
    print('rock',i,len(h.data.polygons),len(l.data.polygons),flush=True)
    g=bpy.data.materials.new('g');h.data.materials.append(g)
    N=img('rk_n%d'%i,T,bg=(.5,.5,1,1));bake([(h,l)],'NORMAL',N,.05*M);A=img('ao',T,bg=(1,1,1,1));bake([(h,l)],'AO',A,.05*M,samples=32);PO=img('p',T,flt=True);bake([(h,l)],'POSITION',PO,.05*M,samples=1)
    a=get(PO).reshape(-1,4);k=np.nonzero(a[:,3]>.5)[0];P=a[k,:3].astype(float);ao=get(A)[...,0].ravel()[k]
    q=P/M;w,st=bed(q);band=fbm(np.stack([st*1.6,q[:,0]*.4,q[:,1]*.4],-1),4,sd+3);t=np.clip(.5+band*1.1+.5*fbm(q*7,4,sd+5),0,1)[:,None]
    c=V(.060,.058,.060)*(1-t)+V(.215,.200,.185)*t;c=c*(1+.55*fbm(q*46,3,sd)+.25*noise(q*170,sd+2))[:,None];rust=sstep(.18,.5,fbm(q*5,4,sd+60))[:,None];c=c*(1-rust*.35)+V(.20,.12,.065)*rust*.30
    li=(sstep(.22,.42,fbm(q*11,4,sd+70))*sstep(-.2,.2,noise(q*60,sd+71)))[:,None];c=c*(1-li*.6)+V(.21,.21,.13)*li*.6
    _,fi,iv=np.unique((k//T//2)*T+k%T//2,return_index=True,return_inverse=True);ds=(lambda p:snow(p)-(rock(p)-det(p)))(P[fi])[iv.ravel()]+.004*M*noise(q*130,sd+90);k_=sstep(.010*M,-.004*M,ds)[:,None];frost=(sstep(.05,.42,fbm(q*12,4,sd+80)+.35*noise(q*90,sd+81))*sstep(.10*M,.0,ds)*.75)[:,None]
    c=c*(1-frost)+V(.74,.79,.87)*frost;c=c*(1-k_)+V(.86,.89,.94)*k_;c=np.clip(c*(.35+.65*ao)[:,None],0,1)
    im=np.zeros((T*T,4),np.float32);im[:,3]=1;im[:,:3]=.3;im[k,:3]=np.where(c<.0031308,c*12.92,1.055*c**(1/2.4)-.055);C=img('rk_c%d'%i,T,color=True);put(C,im);N.pack()
    m=pbr('rock%d'%i,C,N,None);next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Roughness'].default_value=.88;l.data.materials.clear();l.data.materials.append(m);bpy.data.objects.remove(h);O.append(l)
one=os.environ.get('ONE')
if one:bpy.data.libraries.write(os.path.join(ROOT,'blender','rock%s.blend'%one),set(O),fake_user=True);sys.exit()
export('rocks',O,80)
for i,o in enumerate(O):o.location.x=i*4.2-4
preview('rocks',(0,-13,5),(0,0,.3),50,1100,600,32)
