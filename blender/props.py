"""Course furniture: gate, finish arch, lift tower, chair, chalet. Procedural materials baked to atlases."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
s=reset();MATS={}
def mat(n,col,r=.5,m=0.,kind=None):
    if n in MATS:return MATS[n]
    k=bpy.data.materials.new(n);k.use_nodes=True;t=k.node_tree;b=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED');b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
    if kind:
        tc=t.nodes.new('ShaderNodeTexCoord');mp=t.nodes.new('ShaderNodeMapping');t.links.new(tc.outputs['Object'],mp.inputs[0]);nz=t.nodes.new('ShaderNodeTexNoise');nz.inputs['Detail'].default_value=8
        mp.inputs['Scale'].default_value={'wood':(1.2,14,14),'woodv':(14,14,1.2),'worn':(3,3,3),'stone':(2,2,2)}[kind];t.links.new(mp.outputs[0],nz.inputs['Vector']);nz.inputs['Scale'].default_value=2.2
        cr=t.nodes.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.32;cr.color_ramp.elements[1].position=.70;d=.35 if kind!='worn' else .72;cr.color_ramp.elements[0].color=(*[c*d for c in col],1);cr.color_ramp.elements[1].color=(*[min(1,c*1.45) for c in col],1)
        t.links.new(nz.outputs[0],cr.inputs[0]);t.links.new(cr.outputs[0],b.inputs['Base Color'])
    MATS[n]=k;return k
def fin(o,m,bev=0.):
    if bev:
        select([o]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);x=o.modifiers.new('b','BEVEL');x.width=bev;x.segments=2;x.limit_method='ANGLE';bpy.ops.object.modifier_apply(modifier='b')
    o.data.materials.clear();o.data.materials.append(m);o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));select([o]);bpy.ops.object.shade_smooth_by_angle(angle=.7);return o
def bx(c,h,m,rot=(0,0,0),bev=.01):
    bpy.ops.mesh.primitive_cube_add(size=2,location=c,rotation=rot);o=bpy.context.object;o.scale=h;return fin(o,m,min(bev,min(h)*.6))
def cy(a,b,r,m,r2=None,n=20):
    a=Vector(a);b=Vector(b);d=b-a;bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2 is None else r2,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler());return fin(bpy.context.object,m)
def tube(pts,r,m,cyc=False,n=10):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=n//4;c.use_fill_caps=True;sp=c.splines.new('POLY');sp.points.add(len(pts)-1);sp.use_cyclic_u=cyc
    for q,p in zip(sp.points,pts):q.co=(*p,1)
    o=bpy.data.objects.new('t',c);s.collection.objects.link(o);select([o]);bpy.ops.object.convert(target='MESH');return fin(bpy.context.object,m)
def text(t,loc,size,m,rot=(np.pi/2,0,0),ex=.01):
    bpy.ops.object.text_add(location=loc,rotation=rot);o=bpy.context.object;o.data.body=t;o.data.size=size;o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.extrude=ex
    f=r'C:\Windows\Fonts\bahnschrift.ttf'
    if os.path.exists(f):o.data.font=bpy.data.fonts.load(f,check_existing=True)
    select([o]);bpy.ops.object.convert(target='MESH');o=bpy.context.object;return fin(o,m)
def grid(f,nu,nv,m):
    v=[f(i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)];F=[(j*(nu+1)+i,j*(nu+1)+i+1,(j+1)*(nu+1)+i+1,(j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)]
    me=bpy.data.meshes.new('g');me.from_pydata([tuple(map(float,q)) for q in v],[],F);o=bpy.data.objects.new('g',me);s.collection.objects.link(o);return fin(o,m)
def lumps(f,lo,hi,vox,m,ratio=.3):
    o=sdf_mesh('snow',f,lo,hi,vox,reach=.3);decimate(o,ratio);return fin(o,m)
def join(name,objs,res,emis=None):
    select(objs);bpy.ops.object.join();o=bpy.context.object;o.name=name;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    while o.data.uv_layers:o.data.uv_layers.remove(o.data.uv_layers[0])
    unwrap([o],.003);src=dup(o,name+'_s')
    C=img(name+'_c',res,color=True);R=img(name+'_r',res//2);A=img(name+'_a',res//2,bg=(1,1,1,1));s.cycles.samples=16
    bake([(src,o)],'DIFFUSE',C,.004,margin=6,pass_filter={'COLOR'});bake([(src,o)],'ROUGHNESS',R,.004,margin=6);bake([(None,o)],'AO',A,margin=6,samples=400)
    bpy.data.objects.remove(src);a=get(C);k=get(A)[...,:1];k=np.repeat(np.repeat(k,2,0),2,1);a[...,:3]*=(.35+.65*k);a[...,3]=1;put(C,a);q=get(R);q[...,1]=q[...,0];q[...,2]=0;q[...,0]=1;q[...,3]=1;put(R,q)
    m=pbr(name,C,None,R);o.data.materials.clear();o.data.materials.append(m);o.data.polygons.foreach_set('material_index',[0]*len(o.data.polygons));print(name,sum(len(p.vertices)-2 for p in o.data.polygons),flush=True);return o
STEEL=mat('steel',(.33,.36,.38),.45,0,'worn');DARK=mat('dark',(.03,.032,.036),.55);YEL=mat('yel',(.93,.56,.008),.45);WHITE=mat('white',(.8,.8,.8),.5);SNOW=mat('snow',(.86,.89,.94),.95);WOOD=mat('wood',(.20,.095,.045),.8,0,'wood');WOODV=mat('woodv',(.13,.06,.03),.85,0,'woodv');STONE=mat('stone',(.24,.23,.22),.9,0,'stone')
OUT=[]
# gates: two sprung poles and a wind-bellied panel, 2.1 m wide
for n,c in(('gate_red',(.72,.018,.012)),('gate_blue',(.008,.10,.62))):
    m=mat(n,c,.42);P=[]
    for x in(-.42,.42):
        P+=[cy((x,0,-.35),(x,0,.16),.021,DARK),cy((x,0,.12),(x,0,.20),.026,STEEL),cy((x,0,.18),(x,0,1.86),.0155,m),ell and cy((x,0,1.86),(x,0,1.875),.0155,m,.006)]
    P.append(grid(lambda u,v:((u-.5)*.84,.055*np.sin(np.pi*u)*(.5+.5*np.sin(3*v+1))+.012*np.sin(u*14+v*5),.98+v*.72+.012*np.sin(u*np.pi)*(1 if v<.5 else -1)),20,14,m))
    b=grid(lambda u,v:((u-.5)*.84,.010+.055*np.sin(np.pi*u)*(.5+.5*np.sin(3*(.42+v*.16)+1))+.012*np.sin(u*14+(.42+v*.16)*5),.98+(.42+v*.16)*.72),20,3,WHITE);P.append(b)
    b=grid(lambda u,v:((u-.5)*.84,-.010+.055*np.sin(np.pi*u)*(.5+.5*np.sin(3*(.42+v*.16)+1))+.012*np.sin(u*14+(.42+v*.16)*5),.98+(.42+v*.16)*.72),20,3,WHITE);P.append(b)
    OUT.append(join(n,P,1024))
# inflatable finish arch, 16 m span; front faces up the hill (+Y)
def arch(P):
    q=np.stack([np.abs(P[:,0]),P[:,2]],-1);b=np.stack([np.clip(q[:,0],0,6.2),np.full(len(q),6.3)],-1);d1=ln(q-b);c=np.stack([np.clip(6.2+(6.3-q[:,1])*.29,6.2,8.),np.clip(q[:,1],-.2,6.3)],-1);d2=ln(q-c);d=smin(d1,d2,.9)
    return np.sqrt(d*d+P[:,1]**2)-.78+.035*np.exp(-((((P[:,0]+50)%1.55)-.775)/.05)**2)*(q[:,1]>5.4)+.035*np.exp(-((((P[:,2]+50)%1.4)-.7)/.05)**2)*(q[:,1]<5.4)
def logo(loc,h,m,rot):   # the studio mark, cut from docs/brand/mark.svg
    import re
    d=open(os.path.join(ROOT,'docs','brand','mark.svg')).read();W_,H_=map(float,re.search(r'viewBox="0 0 (\S+) ([^"]+)"',d).groups());c=bpy.data.curves.new('mark','CURVE');c.dimensions='2D';c.fill_mode='BOTH';c.extrude=.02
    for q in re.findall(r'M([^MZ]+)Z',re.search(r' d="([^"]+)"',d)[1]):
        p=[tuple(map(float,k.split())) for k in q.split('L')];sp=c.splines.new('POLY');sp.points.add(len(p)-1);sp.use_cyclic_u=True
        for a,(x,y) in zip(sp.points,p):a.co=((x-W_/2)*h/H_,(H_/2-y)*h/H_,0,1)
    o=bpy.data.objects.new('mark',c);s.collection.objects.link(o);o.location=loc;o.rotation_euler=rot;select([o]);bpy.ops.object.convert(target='MESH');return fin(bpy.context.object,m)
P=[lumps(arch,(-9.2,-1,-.8),(9.2,1,7.4),.085,YEL,.35)]
for y,r in((.80,(np.pi/2,0,np.pi)),(-.80,(np.pi/2,0,0))):P+=[bx((0,y*.93,6.3),(4.3,.05,.52),DARK,bev=.03),text('FINISH',(0,y*1.0,6.50),.70,WHITE,r,.02),text('COLD SMOKE GAMES',(0,y*1.0,6.01),.46,YEL,r,.02),logo((-3.35,y*1.0,6.27),.80,YEL,r),logo((3.35,y*1.0,6.27),.80,YEL,r)]
for x in(-8,8):P.append(bx((x,0,-.05),(1.2,1.2,.16),DARK,bev=.05))
OUT.append(join('arch',P,2048))
# lift tower, 11 m, cable runs along Y at x=+-2.6
P=[cy((0,0,-1.5),(0,0,10.6),.42,STEEL,.29,28),cy((0,0,-1),(0,0,.45),.85,STONE,.8),bx((0,0,10.7),(3.0,.20,.22),STEEL,bev=.03),bx((0,.0,11.55),(2.7,.05,.05),YEL)]
for x in(-2.6,2.6):
    P+=[bx((x,0,10.98),(.10,1.25,.10),DARK,bev=.02),cy((x*.96,0,10.7),(x*.96,0,11.55),.05,STEEL)]
    P+=[cy((x-.05,y,11.12),(x+.05,y,11.12),.17,DARK,n=18) for y in np.linspace(-1.1,1.1,6)]
P+=[cy((dx,.44-.0125*z,z),(dx,.44-.0125*(z+.1),z+.1),.012,STEEL,n=6) for z in(1,) for dx in(-.16,.16)]
P+=[cy((-.16,.47-.012*z,z),(.16,.47-.012*z,z),.014,STEEL,n=6) for z in np.arange(1.2,10.2,.42)];P+=[cy((dx,.47,1.),(dx,.36,10.3),.016,STEEL,n=6) for dx in(-.17,.17)]
P.append(lumps(lambda q:smax(box(q,(0,0,11.02),(3.0,.22,.13),.1)-.03*fbm(q*3,2,3),-(q[:,2]-10.9),.02),(-3.3,-.5,10.7),(3.3,.5,11.4),.06,SNOW));P.append(bx((0,.36,3.1),(.28,.02,.36),YEL));P.append(text('7',(0,.385,3.1),.5,DARK,(np.pi/2,0,np.pi)))
OUT.append(join('tower',P,1024))
# four-seat chair, hanging from z=0
P=[tube([(0,0,0),(0,.05,-.5),(0,.42,-.95),(0,.50,-1.9)],.032,STEEL),bx((0,0,.02),(.05,.20,.07),DARK),cy((-1.05,.50,-1.9),(1.05,.50,-1.9),.032,STEEL)]
for x in(-1.05,1.05):P.append(tube([(x,.50,-1.9),(x,.48,-2.55),(x,.36,-2.68),(x,-.16,-2.62)],.026,STEEL))
for i in range(4):
    x=-.78+i*.52;P+=[bx((x,.12,-2.58),(.235,.27,.045),DARK,(.10,0,0),.04),bx((x,.47,-2.24),(.235,.045,.30),DARK,(-.12,0,0),.04)]
P+=[tube([(-1.0,.50,-1.96),(-1.0,-.35,-2.05),(1.0,-.35,-2.05),(1.0,.50,-1.96)],.018,YEL),bx((0,.10,-2.52),(.98,.22,.03),SNOW,(.1,0,0),.025)]
OUT.append(join('chair',P,512))
# chalet 10 x 7 m, ridge along X, front to -Y
P=[bx((0,0,.35),(5.15,3.65,1.0),STONE,bev=.06)]
for k in range(9):
    z=1.5+k*.29
    for y in(-3.4,3.4):P.append(cy((-5.35,y,z),(5.35,y,z),.155,WOOD,n=12))
    for x in(-5,5):P.append(cy((x,-3.75,z+.145),(x,3.75,z+.145),.155,WOOD,n=12))
P+=[bx((0,0,2.7),(4.95,3.35,1.4),WOOD,bev=0)]
for sx in(-5,5):
    for k in range(8):
        w=3.4*(1-(k+.5)/8);P.append(bx((sx,0,4.2+k*.29),(.09,w,.14),WOODV,bev=.01))
pt=.612
for sy in(-1,1):
    L=4.75;c=(0,sy*(L/2-.05)*np.cos(pt),6.62-(L/2-.05)*np.sin(pt));P.append(bx(c,(6.3,L/2,.07),WOODV,(-sy*pt,0,0)))
    P+=[bx((x,sy*(L/2)*np.cos(pt),6.46-(L/2)*np.sin(pt)),(.09,L/2-.05,.09),WOOD,(-sy*pt,0,0)) for x in np.linspace(-6,6,9)]
    def rs(q,sy=sy,c=c,L=L):
        Q=rotx(q,c,-np.degrees(-sy*pt)*-1);return box(Q,(c[0],c[1],c[2]+.27),(6.42,L/2+.12,.23),.17)-.10*fbm(q*.9,3,5+sy)
    P.append(lumps(rs,(-6.9,min(0,sy*4.6)-.4,3.2),(6.9,max(0,sy*4.6)+.4,7.5),.12,SNOW,.4))
P.append(lumps(lambda q:cone(q,(-6.25,0,6.62),(6.25,0,6.62),.42,.42)-.08*fbm(q*.9,3,5),(-6.9,-.8,5.9),(6.9,.8,7.4),.11,SNOW,.4))
GL=mat('glass',(.95,.50,.16),.15);FR=mat('frame',(.62,.60,.55),.6)
for x in(-3.4,-1.3,3.2):P+=[bx((x,-3.56,2.75),(.62,.05,.60),FR),bx((x,-3.60,2.75),(.54,.035,.52),GL,bev=0),bx((x,-3.64,2.75),(.02,.02,.52),FR,bev=0),bx((x,-3.64,2.75),(.54,.02,.02),FR,bev=0)]+[bx((x+d,-3.6,2.75),(.27,.03,.64),mat('sh',(.30,.03,.02),.7,0,'woodv')) for d in(-.94,.94)]
for y in(-1.5,1.5):P+=[bx((5.17,y,2.75),(.05,.62,.6),FR),bx((5.21,y,2.75),(.035,.54,.52),GL,bev=0),bx((5.25,y,2.75),(.02,.02,.52),FR,bev=0)]
P+=[bx((1.0,-3.6,2.15),(.52,.05,1.02),WOODV),bx((1.0,-3.56,2.15),(.60,.04,1.10),FR),bx((2.6,.9,6.7),(.45,.45,1.15),STONE,bev=.04),bx((2.6,.9,7.95),(.52,.52,.12),SNOW,bev=.08),bx((0,-4.6,1.2),(5.4,1.15,.06),WOOD)]
P+=[cy((x,-5.65,0),(x,-5.65,2.2),.06,WOODV,n=8) for x in np.linspace(-5.3,5.3,8)]+[bx((0,-5.65,z),(5.4,.035,.05),WOOD) for z in(1.7,2.2)]
OUT.append(join('chalet',P,2048))
export('props',OUT,86)
xs=dict(gate_red=(-13,-3,0),gate_blue=(-11,-3,0),arch=(0,14,0),tower=(12,4,0),chair=(-8,-2,3.2),chalet=(0,0,0))
for o in OUT:o.location=xs[o.name]
bpy.ops.mesh.primitive_plane_add(size=200);bpy.context.object.data.materials.append(SNOW)
preview('props',(7,-27,8),(0,0,3),34,1300,760,32)
