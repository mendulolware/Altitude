"""Garments by real cloth simulation. Everything is in 'upper' space (torso upright, pelvis at the origin column); D moves it onto the flexed legs."""
import sys,os,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
U=.05
D=V(0,.105,-.119)                       # upper space -> world: hips back and down over the boots
J=dict(pelvis=(0,0,1.0+U),spine=(0,0,1.10+U),chest=(0,0,1.27+U),neck=(0,.01,1.50+U),head=(0,0,1.60+U),
 sh=(.186,.012,1.412+U),el=(.335,.082,1.18+U),wr=(.322,-.168,1.160+U),hip=(.10,0,.95+U),kn=(.13,-.259,.669),an=(.14,-.105,.289))
J={k:np.array(v,float) for k,v in J.items()}
absx=lambda P:np.stack([np.abs(P[:,0]),P[:,1],P[:,2]],-1)
FA=(J['wr']-J['el'])/np.linalg.norm(J['wr']-J['el']);HAND=J['wr']+FA*.075
def prof(P,zs,a,b,y0,p=2.3):
    z=P[:,2];A=np.interp(z,zs,a);B=np.interp(z,zs,b);y=P[:,1]-np.interp(z,zs,y0)
    k=(np.abs(P[:,0]/A)**p+np.abs(y/B)**p)**(1/p);return smax((k-1)*np.minimum(A,B),np.maximum(zs[0]-z,z-zs[-1]),.02)
TZ=np.array([.895,.96,1.05,1.18,1.32,1.42,1.48,1.53])+U
TA=np.array([.205,.195,.174,.184,.202,.192,.140,.086]);TB=np.array([.160,.150,.130,.136,.146,.128,.103,.086]);TY=[.012,.008,0,0,.004,.010,.012,.008]
def torso(P,g=0.):return prof(P,TZ,TA+g,TB+g,TY)
def arm(P,g=0.):A=absx(P);return smin(cone(A,J['sh'],J['el'],.074+g,.058+g),cone(A,J['el'],J['wr'],.060+g,.044+g),.025)
def leg(P,g=0.):
    A=absx(P);h=smin(cone(A,J['hip'],J['kn'],.098+g,.066+g),cone(A,J['kn']+V(0,.01,0),J['kn']*.45+J['an']*.55,.064+g,.062+g),.03)
    return smin(h,cone(A,J['kn']*.45+J['an']*.55,J['an'],.062+g,.076+g),.03)
def seat(P,g=0.):
    d=prof(P,np.array([.86,.93,1.0,1.08])+U,np.array([.150,.176,.174,.162])+g,np.array([.125,.146,.138,.122])+g,[.02,.03,.018,0]);return smin(d,ell(absx(P),(.075,.070,.955+U),(.098+g,.098+g,.105+g)),.05)
def body(P):return smin(smin(torso(P,-.012),arm(P,-.012),.085),smin(seat(P,-.012),leg(P,-.012),.05),.04)

def attr(o,name):
    a=np.empty(len(o.data.vertices)*3);o.data.attributes[name].data.foreach_get('vector',a);return a.reshape(-1,3)
def set_attr(o,name,v):
    at=o.data.attributes.get(name) or o.data.attributes.new(name,'FLOAT_VECTOR','POINT');at.data.foreach_set('vector',np.asarray(v,np.float32).ravel())
def put_verts(o,v):o.data.vertices.foreach_set('co',np.asarray(v,np.float32).ravel());o.data.update()
def normals(o):
    a=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertex_normals.foreach_get('vector',a);return a.reshape(-1,3).astype(float)
def edges(o):e=np.empty(len(o.data.edges)*2,int);o.data.edges.foreach_get('vertices',e);return e.reshape(-1,2)
def relax(o,it,mask=None,k=.5,only=None):
    v=verts(o);e=edges(o) if only is None else only;n=len(v);c=np.bincount(e.ravel(),minlength=n);c=np.maximum(c,1)
    for _ in range(it):
        s=np.stack([np.bincount(e[:,0],v[e[:,1],i],n)+np.bincount(e[:,1],v[e[:,0],i],n) for i in range(3)],-1)/c[:,None]
        d=(s-v)*k
        if mask is not None:d*=mask[:,None]
        if only is not None:d[np.bincount(e.ravel(),minlength=n)==0]=0
        v=v+d
    put_verts(o,v)
def collide(o,thick=.003):
    o.modifiers.new('c','COLLISION');o.collision.thickness_outer=thick;o.collision.cloth_friction=8;o.collision.damping=.6
def tailor(name,f,lo,hi,vox,pin,grow,cols,frames=45,keep=None,stiff=8.,bend=.35,mass=.25,wind=0.,quality=7):
    """Cut a garment from an SDF, grow its cloth by `grow` and let it settle over the colliders. Returns the settled mesh with its 'rest' shape stored."""
    t0=time.time();s=bpy.context.scene;o=sdf_mesh(name,f,lo,hi,vox);relax(o,6)
    if keep is not None:
        bm=bmesh.new();bm.from_mesh(o.data);P=np.array([v.co for v in bm.verts]);k=keep(P);bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm,geom=[v for v,q in zip(bm.verts,k) if not q],context='VERTS');bm.to_mesh(o.data);
        be=[(e.verts[0].index,e.verts[1].index) for e in bm.edges if e.is_boundary] if not bm.verts.index_update() else 0;bm.free();o.data.update();relax(o,25,only=np.array(be))
    set_attr(o,'rest',verts(o));P=verts(o);w=np.clip(pin(P),0,1);g=o.vertex_groups.new(name='pin')
    for i in np.nonzero(w>.01)[0]:g.add([int(i)],float(w[i]),'REPLACE')
    m=o.modifiers.new('cl','CLOTH');c=m.settings;c.quality=quality;c.mass=mass;c.tension_stiffness=c.compression_stiffness=stiff;c.shear_stiffness=stiff*.6;c.bending_stiffness=bend;c.bending_damping=.5
    c.tension_damping=c.compression_damping=5;c.air_damping=1.5;c.vertex_group_mass='pin';c.pin_stiffness=1;c.shrink_min=-grow;c.shrink_max=-grow;c.time_scale=.7
    k=m.collision_settings;k.collision_quality=3;k.distance_min=.003;k.use_self_collision=True;k.self_distance_min=.003;k.self_friction=4
    m.point_cache.frame_start=1;m.point_cache.frame_end=frames;s.frame_end=frames
    for q in range(1,frames+1):s.frame_set(q)
    dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();old=o.data;o.data=me;s.frame_set(1)
    lim=.2
    d=ln(verts(o)-P);print(name,'cloth',len(P),'verts moved',d.mean().round(4),d.max().round(3),'%.0fs'%(time.time()-t0),flush=True);assert np.isfinite(d).all() and d.max()<lim
    return o
def refine(o,levels):
    """High-poly copy: subdivided, still knowing every point's rest position."""
    h=dup(o,o.name+'_hi');m=h.modifiers.new('s','SUBSURF');m.levels=m.render_levels=levels;select([h]);bpy.ops.object.modifier_apply(modifier='s');return h
def bump(h,det):put_verts(h,verts(h)+normals(h)*det(attr(h,'rest'))[:,None])

BZ0,BZ1=.965+U,1.475+U
def gar_jacket(P):
    d=smin(torso(P,.016),arm(P,.010),.085);q=P-V(0,.008,1.545+U);r=np.hypot(q[:,0]/1.02,q[:,1]);return smin(d,np.maximum(np.abs(r-.080)-.013,np.abs(q[:,2])-.045)-.006,.02)
def cuff_t(P):return (absx(P)-J['wr'])@FA
def pin_jacket(P):
    A=absx(P);z=P[:,2];w=sstep(.955+U,.925+U,z)*(A[:,0]<.24)+sstep(1.48+U,1.52+U,z);return np.maximum(w,sstep(-.035,-.012,cuff_t(P))*(A[:,0]>.24)*(P[:,1]<0))
def hem_z(P):return P[:,2]+(P[:,1]-J['an'][1])*.35-(J['an'][2]+.055)      # trouser hem follows the leaning boot
def gar_pants(P):return smax(smin(seat(P,.012),leg(P,.021),.06),-hem_z(P),.006)
def pin_pants(P):return np.maximum(sstep(1.03+U,1.06+U,P[:,2]),sstep(.028,.012,hem_z(P)))
def gar_bib(P):A=absx(P);return smin(torso(P,.027),cone(A,J['sh'],J['sh']*.72+J['el']*.28,.095,.091),.085)
def keep_bib(P):
    z=P[:,2];lim=np.interp(z,[BZ0,1.2+U,1.36+U,1.47+U],[.30,.30,.162,.128]);return (z>BZ0)&(z<BZ1+.03)&(np.abs(P[:,0])<lim)&(ln(P-V(0,0,1.56+U))>.125)
def pin_bib(P):return sstep(1.43+U,1.465+U,P[:,2])
if __name__=='__main__':
    s=reset();b=sdf_mesh('body',body,(-.6,-.45,.2),(.6,.3,1.68),.012);collide(b);which=os.environ.get('G','jacket')
    if which=='jacket':o=[tailor('jacket',gar_jacket,(-.52,-.38,.83),(.52,.26,1.68),.0095,pin_jacket,.065,[b],38,stiff=14,bend=4.,mass=.35)]
    elif which=='bib':
        with bpy.data.libraries.load(os.path.join(ROOT,'blender','garment_jacket.blend')) as (f,q):q.objects=['jacket']
        k=q.objects[0];s.collection.objects.link(k);collide(k,.004);o=[tailor('bib',gar_bib,(-.36,-.28,.9),(.36,.28,1.62),.0095,pin_bib,.022,[b],34,keep=keep_bib,stiff=10,bend=1.2,mass=.18)];k.modifiers.clear()
    else:o=[tailor('pants',gar_pants,(-.32,-.44,.2),(.32,.28,1.2),.0095,pin_pants,.07,[b],38,stiff=14,bend=4.,mass=.35)]
    bpy.data.libraries.write(os.path.join(ROOT,'blender','garment_%s.blend'%which),set(o),fake_user=True,compress=True)
    m=bpy.data.materials.new('m');m.use_nodes=True;n=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(.35,.36,.38,1);n.inputs['Roughness'].default_value=.75
    for q in o:q.data.materials.append(m);sm=q.modifiers.new('s','SUBSURF');sm.render_levels=1
    b.hide_render=True;preview('cloth_%s_a'%which,(1.3,-2.4,1.5),(0,-.05,1.28 if which!='pants' else .75),75,600,600,16);preview('cloth_%s_b'%which,(1.5,2.1,1.6),(0,-.05,1.28 if which!='pants' else .75),75,600,600,16)
