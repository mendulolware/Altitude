"""The racer: a trained body in a skin-tight downhill suit, as one signed distance field, with the skeleton it is posed by.
Everything is in 'upper' space (torso upright, pelvis on the origin column, front is -y); D moves it onto the flexed legs."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
U=.05
D=V(0,.09,-.095)
def ik(a,b,l1,l2,bend):   # middle joint of a two-bone limb
    d=b-a;L=np.linalg.norm(d);d/=L;c=(l1*l1+L*L-l2*l2)/(2*l1*L);h=bend-d*(bend@d);h/=np.linalg.norm(h);return a+d*l1*c+h*l1*np.sqrt(1-c*c)
_hip=V(.095,.004,1.0);_an=V(.14,0,.17)-D
J=dict(pelvis=V(0,0,1.0+U),spine=V(0,.004,1.115+U),chest=V(0,.006,1.27+U),neck=V(0,.018,1.505+U),head=V(0,.008,1.60+U),
 clav=V(.022,-.010,1.440+U),sh=V(.188,.018,1.440+U),el=V(.386,.054,1.245+U),wr=V(.380,-.205,1.237+U),hip=_hip,kn=ik(_hip,_an,.445,.43,V(.05,-1,0)),an=_an)
def attr(o,name):
    a=np.empty(len(o.data.vertices)*3);o.data.attributes[name].data.foreach_get('vector',a);return a.reshape(-1,3)
def set_attr(o,name,v):
    at=o.data.attributes.get(name) or o.data.attributes.new(name,'FLOAT_VECTOR','POINT');at.data.foreach_set('vector',np.asarray(v,np.float32).ravel())
def put_verts(o,v):o.data.vertices.foreach_set('co',np.asarray(v,np.float32).ravel());o.data.update()
def normals(o):
    a=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertex_normals.foreach_get('vector',a);return a.reshape(-1,3).astype(float)
def edges(o):e=np.empty(len(o.data.edges)*2,int);o.data.edges.foreach_get('vertices',e);return e.reshape(-1,2)
absx=lambda P:np.stack([np.abs(P[:,0]),P[:,1],P[:,2]],-1)
FA=(J['wr']-J['el'])/np.linalg.norm(J['wr']-J['el']);HAND=J['wr']+FA*.075
def limb_t(A,a,b):d=b-a;return ((A-a)@d)/(d@d)
def curve(x,y,q):   # smooth curve through the stations
    m=np.gradient(y,x);i=np.clip(np.searchsorted(x,q)-1,0,len(x)-2);h=x[i+1]-x[i];t=(q-x[i])/h
    return y[i]*(1+2*t)*(1-t)**2+h*m[i]*t*(1-t)**2+y[i+1]*t*t*(3-2*t)+h*m[i+1]*t*t*(t-1)
def prof(P,zs,a,b,y0,p):
    z=np.clip(P[:,2],zs[0],zs[-1]);A=curve(zs,a,z);B=curve(zs,b,z);y=P[:,1]-curve(zs,y0,z);q=curve(zs,p,z)
    k=((np.abs(P[:,0])/A)**q+(np.abs(y)/B)**q)**(1/q);return smax((k-1)*np.minimum(A,B),np.maximum(zs[0]-P[:,2],P[:,2]-zs[-1]),.03)
#            crotch hips  iliac  waist  ribs   chest  armpit upper  neck
TZ=np.array([.875, .945, 1.045, 1.125, 1.215, 1.320, 1.400, 1.470, 1.520])+U
TA=np.array([.110, .147, .148,  .142,  .152,  .170,  .172,  .128,  .062])
TB=np.array([.070, .104, .104,  .098,  .110,  .121,  .112,  .086,  .062])
TY=np.array([.018, .014, .002,  -.004, .000,  .004,  .010,  .016,  .016])
TP=np.array([2.0,  2.2,  2.3,   2.3,   2.3,   2.35,  2.3,   2.1,   2.0])
def mus(A,a,b,ra,rm,rb,at=.5):
    """A spindle: a muscle belly between two tendons."""
    a=np.asarray(a,float);b=np.asarray(b,float);d=b-a;t=np.clip(((A-a)@d)/(d@d),0,1);u=np.where(t<at,t/at,(1-t)/(1-at));u=u*u*(3-2*u);e=np.where(t<at,ra,rb);return ln(A-a-t[:,None]*d)-(e+(rm-e)*u)
def torso(P):
    A=absx(P);d=prof(P,TZ,TA,TB,TY,TP);z=P[:,2]-U
    d=smin(d,ell(A,(.082,-.052,1.392+U),(.096,.050,.064)),.060)                                    # chest
    d=smin(d,mus(A,(.158,.036,1.400+U),(.100,.060,1.130+U),.040,.060,.022,.25),.045)               # back muscle, armpit to waist
    d=smin(d,mus(A,(.036,.074,1.080+U),(.034,.082,1.440+U),.026,.036,.022,.35),.025)                # along the spine
    d=smin(d,mus(A,(.030,.036,1.530+U),(.172,.026,1.476+U),.034,.044,.036,.40),.030)                # neck to shoulder
    d=smin(d,ell(A,(.110,.070,1.375+U),(.066,.040,.082)),.030)                                      # shoulder blade
    d=smin(d,cone(P,(0,.018,1.48+U),(0,.002,1.60+U),.056,.054),.030)                                 # neck
    d=smin(d,ell(A,(.070,.062,.958+U),(.076,.070,.086)),.040)                                       # glutes
    pl=box(P,(0,.094,1.290+U),(.078,.030,.165),.029);d=smin(d,pl,.034)                                # spine protector under the suit
    d=smin(d,ell(P,(0,.052,.970+U),(.070,.070,.070)),.030)                                            # the suit spans the seat
    d=d+.0014*seam_(P[:,0],.012)*(P[:,1]<-.03)*sstep(1.30,1.34,z)*sstep(1.43,1.38,z)                  # breastbone
    return d
def seam_(x,w):return np.exp(-(x/w)**2)
def arm(P):
    A=absx(P);s,e,w=J['sh'],J['el'],J['wr'];d_=(e-s)/np.linalg.norm(e-s);up=np.cross(d_,V(0,1,0));up/=np.linalg.norm(up);f=V(0,-1,0)
    d=cone(A,s,e,.050,.037);d=smin(d,mus(A,s+V(-.022,.002,.014),s+d_*.165+V(.012,0,.012),.046,.068,.026,.34),.028)        # shoulder cap
    d=smin(d,mus(A,s+d_*.070+f*.018,e-d_*.020+f*.012,.024,.042,.022,.55),.02);d=smin(d,mus(A,s+d_*.055-f*.020,e-d_*.030-f*.016,.028,.045,.024,.42),.02)
    g=(w-e);d=smin(d,smin(cone(A,e,w,.038,.0285),mus(A,e-g*.12+V(.010,0,.008),e+g*.72,.024,.047,.026,.38),.020),.022);d=smin(d,mus(A,e+V(-.012,-.01,-.006),e+g*.70+V(-.004,0,-.004),.022,.040,.022,.32),.018)
    return smin(d,ell(A,e+V(.012,.026,-.012),(.021,.018,.021)),.022)                                     # elbow
def leg(P):
    A=absx(P);h,k,a=J['hip'],J['kn'],J['an'];T=k-h;S=a-k;f=V(0,-1,0)-T/np.linalg.norm(T)*(V(0,-1,0)@T/np.linalg.norm(T));f/=np.linalg.norm(f);o=V(1,0,0);b=-V(0,-1,0)+S/np.linalg.norm(S)*(V(0,-1,0)@S/np.linalg.norm(S));b/=np.linalg.norm(b)
    d=cone(A,h,k,.074,.050)
    d=smin(d,mus(A,h+T*.02+o*.030+f*.020,h+T*.94+o*.018+f*.022,.056,.078,.032,.40),.03)                  # outer quad
    d=smin(d,mus(A,h+T*.05+f*.034-o*.006,h+T*.95+f*.030,.050,.070,.032,.42),.03)                         # front quad
    d=smin(d,mus(A,h+T*.35-o*.030+f*.020,h+T*.95-o*.022+f*.016,.036,.056,.030,.72),.026)                  # inner quad, a teardrop above the knee
    d=smin(d,mus(A,h+T*.02-f*.034,h+T*.98-f*.026,.060,.070,.032,.38),.035)                                # hamstrings
    d=smin(d,mus(A,h+T*.02-o*.030,h+T*.60-o*.026,.054,.062,.032,.30),.035)                                # adductors
    d=smin(d,ell(A,k+f*.032+V(0,-.004,-.006),(.034,.028,.040)),.028)                                      # kneecap
    d=smin(d,cone(A,k,k+S*.97,.048,.038),.026);d=smin(d,mus(A,k+S*.04+b*.022+o*.018,k+S*.62+b*.012+o*.010,.030,.052,.026,.42),.022)
    d=smin(d,mus(A,k+S*.04+b*.022-o*.022,k+S*.66+b*.012-o*.010,.030,.054,.026,.45),.022);return smin(d,mus(A,k+S*.10+o*.018-b*.012,k+S*.80+o*.006-b*.008,.026,.036,.024,.35),.02)
def suit(P):
    """Skin plus the suit's few millimetres; the crotch, the armpits and the seat blend like stretched fabric."""
    A=absx(P);z=P[:,2]-U;P=P.copy();P[:,0]=np.sqrt(A[:,0]**2+(.016*sstep(.79,.87,z)*sstep(1.08,.98,z)*sstep(-.03,.04,P[:,1]))**2)   # stretch cloth bridges the seat instead of following it
    t=torso(P);a=arm(P);d=smin(t,a,.040);l=leg(P);w=.045*sstep(.80,.98,P[:,2]-U)+.012;h=np.clip(.5+.5*(l-d)/w,0,1);d=l*(1-h)+d*h-w*h*(1-h);return d-.0035
if __name__=='__main__':
    s=reset();o=sdf_mesh('b',suit,(-.62,-.45,.22),(.62,.30,1.72),.005,reach=.09);put=verts(o)
    m=bpy.data.materials.new('m');m.use_nodes=True;n=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(.32,.33,.35,1);n.inputs['Roughness'].default_value=.45;o.data.materials.append(m)
    def sun(l):
        o=bpy.data.objects.get('sun')
        if o:o.rotation_euler=(V_(l)-V_((0,0,-1.6))+V_((l[1],-l[0],0))*.55).to_track_quat('Z','Y').to_euler()
    from mathutils import Vector as V_
    preview('body_f',(1,-4,1.2),(0,0,1),85,64,64,1)
    for k,l in dict(f=(.5,-4,1.2),b=(-.7,4,1.4),s=(4,-.3,1.2),q=(2.6,-3,1.6)).items():sun(l);preview('body_'+k,l,(0,-.03,.98),85,620,900,20)
    print('KNEE',J['kn'].round(3),'lean',np.degrees(np.arctan2(-(J['kn']-J['an'])[1],(J['kn']-J['an'])[2])).round(1))
