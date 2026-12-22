"""Shared helpers: SDF sculpting (numpy + OpenVDB), baking, export, preview."""
import bpy, bmesh, numpy as np, openvdb, os, sys
from mathutils import Vector
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS=os.path.join(ROOT,'assets'); SHOTS=os.path.join(ROOT,'shots')

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    s.cycles.device='GPU'; s.cycles.samples=32
    return s

# ---------- noise ----------
def _h(i,j,k,seed):
    n=(i*374761393+j*668265263+k*2147483647+seed*1274126177)&0xffffffff
    n=((n^(n>>13))*1274126177)&0xffffffff
    return ((n^(n>>16))&0xffff)/65535.0
def noise(P,seed=0):
    P=np.asarray(P,np.float64); f=np.floor(P); i=f.astype(np.int64); u=P-f; u=u*u*u*(u*(u*6-15)+10)
    r=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1):
                w=(u[:,0] if a else 1-u[:,0])*(u[:,1] if b else 1-u[:,1])*(u[:,2] if c else 1-u[:,2])
                r=r+w*_h(i[:,0]+a,i[:,1]+b,i[:,2]+c,seed)
    return r*2-1
def fbm(P,o=4,seed=0):
    P=np.asarray(P); r=0;a=.5
    for k in range(o): r=r+a*noise(P*2.03**k+k*17.3,seed+k); a*=.5
    return r

# ---------- SDF primitives; P is (N,3) ----------
def ln(v): return np.sqrt((v*v).sum(-1))
def V(*a): return np.array(a,float)
def cone(P,a,b,ra,rb):
    a=np.asarray(a,float);b=np.asarray(b,float);ba=b-a
    t=np.clip(((P-a)@ba)/(ba@ba),0,1)
    return ln(P-a-t[:,None]*ba)-(ra+(rb-ra)*t)
def ell(P,c,r):
    q=(P-np.asarray(c))/np.asarray(r); k=ln(q); return (k-1)*min(r)
def box(P,c,h,r=0.):
    q=np.abs(P-np.asarray(c))-np.asarray(h)+r
    return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def cyl(P,a,b,r,rr=0.):
    a=np.asarray(a,float);b=np.asarray(b,float);L=np.linalg.norm(b-a);d=(b-a)/L
    t=(P-a)@d; rad=ln(P-a-t[:,None]*d)
    q=np.stack([rad-r+rr,np.abs(t-L/2)-L/2+rr],-1)
    return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-rr
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def rotx(P,c,deg):
    c=np.asarray(c,float);a=np.radians(deg);Q=P-c
    return np.stack([Q[:,0],Q[:,1]*np.cos(a)+Q[:,2]*np.sin(a),-Q[:,1]*np.sin(a)+Q[:,2]*np.cos(a)],-1)+c
def sstep(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

def sdf_mesh(name,f,lo,hi,vox,adapt=0.,detail=None,reach=.03):
    """Isosurface of f. `detail(P,d)` is a displacement evaluated only near the surface."""
    lo=np.asarray(lo,float);n=np.ceil((np.asarray(hi)-lo)/vox).astype(int)+1
    # sparse: probe block centres, evaluate only blocks the surface can touch
    B=12;nb=-(-n//B);c=np.stack(np.meshgrid(*[(np.arange(k)+.5)*B*vox+lo[i] for i,k in enumerate(nb)],indexing='ij'),-1).reshape(-1,3)
    dc=f(c);out=np.repeat(np.repeat(np.repeat(np.where(dc<0,-1.,1.).reshape(nb)*3*vox,B,0),B,1),B,2).astype(np.float32)
    act=np.nonzero(np.abs(dc)<B*vox*1.3+reach)[0];S=4;sub=np.stack(np.meshgrid(*[np.arange(0,B,S)]*3,indexing='ij'),-1).reshape(-1,3);off=np.stack(np.meshgrid(*[np.arange(S)]*3,indexing='ij'),-1).reshape(-1,3)
    for s0 in range(0,len(act),4000):      # second probe on 4-voxel cells, then the cells the surface really crosses
        cells=(np.stack(np.unravel_index(act[s0:s0+4000],nb),-1)*B)[:,None]+sub[None];cells=cells.reshape(-1,3);d0=f((cells+(S-1)/2)*vox+lo);sg=np.where(d0<0,-1.,1.)*3*vox
        I=(cells[:,None]+off[None]).reshape(-1,3);out[I[:,0],I[:,1],I[:,2]]=np.repeat(sg,len(off));cells=cells[np.abs(d0)<S*vox*1.6+min(reach,.03)]
        for c0 in range(0,len(cells),10000):
            I=(cells[c0:c0+10000,None]+off[None]).reshape(-1,3);P=I*vox+lo;d=f(P)
            if detail is not None:
                m=np.abs(d)<.045
                if m.any(): d[m]-=detail(P[m],d[m])
            out[I[:,0],I[:,1],I[:,2]]=d
    out=np.clip(out,-3*vox,3*vox)
    g=openvdb.FloatGrid(3*vox); g.copyFromArray(out)
    pts,tris,quads=g.convertToPolygons(0.,adapt)
    pts=np.asarray(pts,float)*vox+lo
    me=bpy.data.meshes.new(name); me.from_pydata(pts.tolist(),[],[list(q) for q in quads]+[list(t) for t in tris]); 
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); clean(ob); return ob

def clean(ob):
    bm=bmesh.new();bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(ob.data);bm.free()
    ob.data.polygons.foreach_set('use_smooth',[True]*len(ob.data.polygons));ob.data.update()

def verts(ob):
    a=np.empty(len(ob.data.vertices)*3);ob.data.vertices.foreach_get('co',a);return a.reshape(-1,3)

def select(objs,active=None):
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=active or objs[0]

def decimate(ob,ratio):
    m=ob.modifiers.new('d','DECIMATE');m.ratio=ratio;select([ob]);bpy.ops.object.modifier_apply(modifier='d')
def dup(ob,name):
    o=ob.copy();o.data=ob.data.copy();o.name=name;bpy.context.scene.collection.objects.link(o);return o

def unwrap(objs,margin=.002,angle=66):
    select(objs);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(angle),island_margin=margin,area_weight=.6)
    bpy.ops.object.mode_set(mode='OBJECT')

def img(name,w,h=None,color=False,flt=False,bg=(0,0,0,0)):
    im=bpy.data.images.new(name,w,h or w,alpha=True,float_buffer=flt)
    im.colorspace_settings.name='sRGB' if color else 'Non-Color'
    im.generated_color=bg; return im
def get(im):
    a=np.empty(im.size[0]*im.size[1]*4,np.float32);im.pixels.foreach_get(a);return a.reshape(im.size[1],im.size[0],4)
def put(im,a):
    im.pixels.foreach_set(np.ascontiguousarray(a,np.float32).ravel());im.update();im.pack()

def bake_target(ob,im):
    """Give ob a material whose active node is the bake target."""
    m=bpy.data.materials.get('_bk') or bpy.data.materials.new('_bk'); m.use_nodes=True
    t=m.node_tree; n=t.nodes.get('T') or t.nodes.new('ShaderNodeTexImage'); n.name='T';n.image=im; t.nodes.active=n
    ob.data.materials.clear();ob.data.materials.append(m)

def bake(pairs,kind,im,ext=.02,margin=12,samples=16,**k):
    """pairs: [(high,low)] each low baked from its own high into one shared image."""
    s=bpy.context.scene;s.cycles.samples=samples
    allo=[o for p in pairs for o in p if o]
    for i,(hi,lo) in enumerate(pairs):
        for o in allo:o.hide_render=o not in(hi,lo)
        bake_target(lo,im); select([hi,lo] if hi else [lo],lo)
        e=ext*(.5 if 'rest' in lo.data.attributes else 1)   # tight cage in cloth folds
        bpy.ops.object.bake(type=kind,use_selected_to_active=bool(hi),cage_extrusion=e,max_ray_distance=e*2.5,
            margin=margin,use_clear=i==0,**k)
    for o in allo:o.hide_render=False

def pbr(name,col,nrm,orm):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    def tex(i):
        n=t.nodes.new('ShaderNodeTexImage');n.image=i;return n
    t.links.new(tex(col).outputs[0],b.inputs['Base Color'])
    if nrm:
        nm=t.nodes.new('ShaderNodeNormalMap');t.links.new(tex(nrm).outputs[0],nm.inputs['Color']);t.links.new(nm.outputs[0],b.inputs['Normal'])
    if orm:
        sp=t.nodes.new('ShaderNodeSeparateColor');t.links.new(tex(orm).outputs[0],sp.inputs[0])
        t.links.new(sp.outputs['Green'],b.inputs['Roughness']);t.links.new(sp.outputs['Blue'],b.inputs['Metallic'])
    return m

def export(name,objs,q=88):
    select(objs)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ASSETS,name+'.glb'),use_selection=True,export_format='GLB',
        export_image_format='WEBP',export_image_quality=q,export_animations=False,export_yup=True,export_apply=False)
    print('EXPORTED',name,round(os.path.getsize(os.path.join(ASSETS,name+'.glb'))/1e6,2),'MB')

def preview(name,loc,target,lens=50,w=900,h=900,samples=48,transparent=False):
    s=bpy.context.scene
    if not s.world:
        s.world=bpy.data.worlds.new('w');s.world.use_nodes=True
        bg=next((n for n in s.world.node_tree.nodes if n.type=='BACKGROUND'),None)
        bg.inputs[0].default_value=(.45,.6,.85,1);bg.inputs[1].default_value=.8
        l=bpy.data.lights.new('sun','SUN');l.energy=4;l.angle=.01;l.color=(1,.9,.75);o=bpy.data.objects.new('sun',l);o.rotation_euler=(.9,.2,.7);s.collection.objects.link(o)
    c=bpy.data.objects.get('cam')
    if not c: c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));s.collection.objects.link(c)
    c.data.lens=lens;c.location=loc;c.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler();s.camera=c
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=transparent;s.cycles.samples=samples;s.cycles.use_denoising=True
    s.render.image_settings.file_format='PNG';s.render.filepath=os.path.join(SHOTS,name+'.png');bpy.ops.render.render(write_still=True)
