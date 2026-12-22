"""Snow-loaded spruce: model a real branch, render it to a card atlas, build trees from cards, then an impostor."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
s=reset();rng=np.random.default_rng(7)
def mesh(name,v,f,c=None):
    me=bpy.data.meshes.new(name);me.from_pydata(np.asarray(v).tolist(),[],f);o=bpy.data.objects.new(name,me);s.collection.objects.link(o)
    if c is not None:
        a=me.attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.concatenate([c,np.ones((len(c),1))],1).astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));return o
def branch(cx,seed,snowy):
    """Branch in the XY plane, base at (cx,0), tip at (cx,1). Returns twig segments."""
    rng=np.random.default_rng(seed);segs=[]
    def grow(p,ang,L,lvl,r):
        n=max(3,int(L/.035));q=np.array(p,float);a=ang
        for i in range(n):
            st=L/n;a+=rng.normal(0,.035);d=np.array([np.sin(a),np.cos(a),rng.normal(0,.03)-.02*lvl]);e=q+d*st
            segs.append((q.copy(),e.copy(),r*(1-i/n*.7),lvl));q=e
            if lvl<2 and i>(0 if lvl else 1):
                rem=L*(1-i/n)
                for sd in(-1,1):
                    if rng.random()<(.72 if lvl==0 else .62):
                        l2=(rem*.50+.05)*rng.uniform(.75,1.1) if lvl==0 else rem*.45*rng.uniform(.6,1.1)+.02
                        if l2>.03:grow(q,a+sd*rng.uniform(.75,1.0),l2,lvl+1,r*.5)
    grow((cx,0,0),0,.93,0,.011);return segs
def build(cx,seed,snowy):
    segs=branch(cx,seed,snowy);r=np.random.default_rng(seed+50);v=[];f=[];c=[]
    for a,b,rad,lvl in segs:
        d=b-a;L=np.linalg.norm(d);d/=L;u=np.cross(d,[0,0,1]);u/=np.linalg.norm(u);w=np.cross(u,d);k=len(v)
        for p in(a,b):
            for t in range(5):an=t*2*np.pi/5;v.append(p+(u*np.cos(an)+w*np.sin(an))*rad);c.append((.075,.045,.028))
        f+=[(k+t,k+(t+1)%5,k+5+(t+1)%5,k+5+t) for t in range(5)]
        nn=int(L*(640 if lvl else 380))
        for _ in range(nn):
            t=r.random();an=r.uniform(-.5,np.pi+.5) if r.random()<.8 else r.uniform(0,6.28);o=u*np.cos(an)+w*np.sin(an);dr=d*r.uniform(.45,.9)+o;dr/=np.linalg.norm(dr);nl=r.uniform(.020,.034);p=a+(b-a)*t+o*rad*.6
            sd=np.cross(dr,[0,0,1.]);sd/=np.linalg.norm(sd)+1e-6;sd*=.00115;g=r.uniform(.6,1.25);col=np.array((.018,.058,.030))*g if r.random()<.93 else np.array((.07,.075,.03))
            k=len(v);v+=[p-sd,p+sd,p+dr*nl*.65+sd*.8,p+dr*nl,p+dr*nl*.65-sd*.8];c+=[col*.6]*2+[col]*3;f.append((k,k+1,k+2,k+3,k+4))
    mesh('br%d'%seed,v,f,np.array(c))
    if snowy>0:
        A=np.array([q[0] for q in segs]);Bb=np.array([q[1] for q in segs]);lv=np.array([q[3] for q in segs]);keep=(lv<=1)|(r.random(len(segs))<.16)
        A=A[keep];Bb=Bb[keep];lv=lv[keep];M=(A+Bb)/2
        amt=noise(M*V(9,9,1)+seed*3.1,4)*.8+.35*(1-np.abs(M[:,0]-cx)*2.2)*(M[:,1]<.85)
        ok=amt>(.35-snowy);A=A[ok];Bb=Bb[ok];lv=lv[ok];amt=amt[ok]
        def f_(P):
            d=np.full(len(P),1.,float)
            for a,b,l,m in zip(A,Bb,lv,amt):
                lo=np.minimum(a,b)-.1;hi=np.maximum(a,b)+.1;i=np.nonzero(((P[:,:2]>lo[:2])&(P[:,:2]<hi[:2])).all(1))[0]
                if len(i):
                    rr=(.031,.018,.009)[l]*(.75+.75*np.clip(m,0,.7));up=V(0,0,.014);d[i]=smin(d[i],cone(P[i]*V(1,1,1.25),(a+up)*V(1,1,1.25),(b+up)*V(1,1,1.25),rr,rr*.8),.016)
            return d
        o=sdf_mesh('sn%d'%seed,f_,(cx-.48,-.05,-.12),(cx+.48,1.08,.10),.0038,0,lambda P,d:.006*fbm(P*38,4,9)+.0035*fbm(P*130,2,19)+.0005)
        me=o.data;a=me.attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.tile([.86,.89,.94,1.],len(me.vertices)).astype(np.float32))
# atlas: 4 branches side by side, each 1 x 1.05 m
for i,sn in enumerate((.62,.45,.75,.12)):build(i*1.0+.5,11+i*7,sn)
def emis(kind):
    m=bpy.data.materials.new('e'+kind);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission');t.links.new(e.outputs[0],o.inputs[0])
    if kind=='c':
        a=t.nodes.new('ShaderNodeAttribute');a.attribute_name='Col';ao=t.nodes.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.06;ao.samples=8
        mx=t.nodes.new('ShaderNodeVectorMath');mx.operation='MULTIPLY';mr=t.nodes.new('ShaderNodeMapRange');mr.inputs[3].default_value=.35;t.links.new(ao.outputs['AO'],mr.inputs[0])
        t.links.new(a.outputs['Color'],mx.inputs[0]);t.links.new(mr.outputs[0],mx.inputs[1]);t.links.new(mx.outputs[0],e.inputs[0])
    else:
        g=t.nodes.new('ShaderNodeNewGeometry');ma=t.nodes.new('ShaderNodeVectorMath');ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=(.5,.5,.5);ma.inputs[2].default_value=(.5,.5,.5);t.links.new(g.outputs['Normal'],ma.inputs[0]);t.links.new(ma.outputs[0],e.inputs[0])
    return m
def shoot(path,w,h,cx,cy,cz,scale,rot,kind,objs,samples=24):
    c=bpy.data.objects.get('oc')
    if not c:c=bpy.data.objects.new('oc',bpy.data.cameras.new('oc'));s.collection.objects.link(c);c.data.type='ORTHO';c.data.clip_end=200
    c.location=(cx,cy,cz);c.rotation_euler=rot;c.data.ortho_scale=scale;s.camera=c
    for o in objs:o.data.materials.clear();o.data.materials.append(EM[kind])
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=True;s.cycles.samples=samples;s.cycles.use_denoising=False;s.cycles.pixel_filter_type='BLACKMAN_HARRIS'
    s.view_settings.view_transform='Standard' if kind=='c' else 'Raw';s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.render.image_settings.color_depth='8';s.render.filepath=path;bpy.ops.render.render(write_still=True)
EM={k:emis(k) for k in'cn'}
def fix(path,color,out,bgc):
    """Bleed colour under the transparent texels so mipmaps do not halo."""
    im=bpy.data.images.load(path);a=get(im);al=a[...,3:].copy();rgb=a[...,:3]*(al>.02);w=(al>.02)*al
    rgb=rgb*al;acc=rgb.copy();ws=w.copy();cur=rgb;cw=w
    for _ in range(9):
        h,wd=cur.shape[:2]
        if min(h,wd)<4:break
        cur=cur.reshape(h//2,2,wd//2,2,3).mean((1,3));cw=cw.reshape(h//2,2,wd//2,2,1).mean((1,3));f=acc.shape[0]//cur.shape[0];U=np.repeat(np.repeat(cur,f,0),f,1);W=np.repeat(np.repeat(cw,f,0),f,1);m=(ws<.02);acc=np.where(m,U,acc);ws=np.where(m,W,ws)
    rgb=np.where(ws>1e-4,acc/np.maximum(ws,1e-4),np.array(bgc));o=img(out,im.size[0],im.size[1],color=color);put(o,np.concatenate([rgb,al],2));return o
T=os.path.join(SHOTS,'')
br=[o for o in s.objects if o.type=='MESH']
for k in'cn':shoot(T+'br_%s.png'%k,4096,1024,2,.5,5,4,(0,0,0),k,br)
BC=fix(T+'br_c.png',True,'branch_c',(.1,.13,.12));BN=fix(T+'br_n.png',False,'branch_n',(.5,.5,1))
for o in br:bpy.data.objects.remove(o)
mb=pbr('branch',BC,BN,None);t=mb.node_tree;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');b.inputs['Roughness'].default_value=.85
ti=next(n for n in t.nodes if n.type=='TEX_IMAGE' and n.image==BC);t.links.new(ti.outputs['Alpha'],b.inputs['Alpha'])
mt=bpy.data.materials.new('bark');mt.use_nodes=True;bb=next(n for n in mt.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bb.inputs['Base Color'].default_value=(.055,.040,.032,1);bb.inputs['Roughness'].default_value=.95

ms=bpy.data.materials.new('cushion');ms.use_nodes=True;bs=next(n for n in ms.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(.86,.89,.94,1);bs.inputs['Roughness'].default_value=.9
CUSH={}
def loaf(C,r,l,wd,at,a,b,w,h):
    """One rounded lump from a to b (each t,s on the bough), w wide and h high in metres; its rim sinks into the needles."""
    n=5;m=4;q0=len(C[0]);a=np.array(a,float);b=np.array(b,float);d=(b-a)*V(l,wd*.5);d/=np.linalg.norm(d);x_=V(-d[1]/l,d[0]/(wd*.5));k=r.uniform(0,9)
    for i in range(n+1):
        u=i/n;c=a+(b-a)*u;e=max(0,1-(2*u-1)**2)**.5;e=.10+.90*e*(1-.25*u);wv=1+.22*np.sin(u*8+k)
        for j in range(m+1):
            g=np.pi*j/m;q=c+x_*(-np.cos(g)*w*.5*e*wv);p=at(float(np.clip(q[0],0,1)),float(np.clip(q[1],-1,1)));C[0].append((p[0],p[1],p[2]+(np.sin(g)**.8*1.25-.30)*h*(.25+.75*e)*(1+.18*np.sin(9*u+2*j+k))-(.02 if i in(0,n) else 0)));C[2].append((0,0))
    for i in range(n):
        for j in range(m):q=q0+i*(m+1)+j;C[1].append((q,q+m+1,q+m+2,q+1))
def cushion(C,name,r,l,wd,at,cov):
    """Snow lying on a bough: a loaf along the spine and fingers out over the side twigs."""
    k=min(1.2,l/1.4)*cov;loaf(C,r,l,wd,at,(r.uniform(.12,.25),r.uniform(-.06,.06)),(r.uniform(.82,.97),r.uniform(-.10,.10)),r.uniform(.20,.29)*k,r.uniform(.075,.11)*k)
    for i in range(r.integers(2,5) if l>.8 else 1):
        sd=1 if (i+int(k*50))%2 else -1;t0=r.uniform(.22,.62);t1=t0+r.uniform(.16,.26);loaf(C,r,l,wd,at,(t0,sd*.10),(t1,sd*r.uniform(.45,.80)*(1-.45*t0)),r.uniform(.13,.20)*k,r.uniform(.05,.08)*k)
def tree(name,H,R,seed,droop,dens=1.):
    C=([],[],[])
    r=np.random.default_rng(seed);v=[];f=[];uv=[];nr=[];mi=[]
    seg=8
    for i in range(7):
        z=H*i/6*.97;rad=.017*H*(1-i/6)**.9+.012+(.06 if i==0 else 0)
        for t_ in range(seg):a=t_*2*np.pi/seg;v.append((np.cos(a)*rad,np.sin(a)*rad,z-.6*(i==0)));nr.append((np.cos(a),np.sin(a),0));uv.append((0,0))
    for i in range(6):
        for t_ in range(seg):f.append((i*seg+t_,i*seg+(t_+1)%seg,(i+1)*seg+(t_+1)%seg,(i+1)*seg+t_));mi.append(1)
    z=.07*H;k=0
    while z<H*.985:
        u=z/H;L=R*(1-u)**.80*(1-.35*np.exp(-(u/.07)**2))+.10*R;n=int(np.clip(round((6.5 if u<.8 else 5)*dens),3,9));off=r.uniform(0,6.28)
        for j in range(n):
            a=off+j*2*np.pi/n+r.normal(0,.13);l=L*r.uniform(.8,1.12);zz=z+r.normal(0,.012*H)
            up=np.interp(u,[0,.55,.85,1],[-.42,-.18,.25,1.05])*1.+r.normal(0,.09);dr=droop*r.uniform(.8,1.25)
            ca,sa=np.cos(a),np.sin(a);nl=5;wd=l*.94;cell=r.choice(4,p=[.31,.29,.33,.07]);base=len(v);roll=r.normal(0,.16)
            for ii in range(nl):
                t_=ii/(nl-1);rr=l*t_*np.cos(up-dr*t_*.5);h=zz+l*(np.sin(up)*t_-dr*.62*t_*t_)
                if u<.3:h=max(h,.10+.05*np.sin(a*5))
                for jj in(-1,0,1):
                    side=jj*wd*.5;hh=h-abs(jj)*wd*(.13+.10*t_)+side*roll
                    x=ca*rr-sa*side;y=sa*rr+ca*side;v.append((x,y,hh));uv.append(((cell+.5+jj*.5*.985)/4,.012+t_*.97))
                    q=np.array([x*.9,y*.9,.55*R*(.5+u)+.25*R]);nr.append(q/np.linalg.norm(q))
            if r.random()<.74 and cell!=3:
                def at(t_,s_,ca=ca,sa=sa,l=l,up=up,dr=dr,zz=zz,wd=wd,roll=roll):
                    rr=l*t_*np.cos(up-dr*t_*.5);h=zz+l*(np.sin(up)*t_-dr*.62*t_*t_);side=s_*wd*.5
                    if u<.3:h=max(h,.10+.05*np.sin(a*5))
                    return ca*rr-sa*side,sa*rr+ca*side,h-abs(s_)*wd*(.13+.10*t_)+side*roll
                cushion(C,name,r,l,wd,at,1-.35*u)
            for ii in range(nl-1):
                for jj in(0,1):p=base+ii*3+jj;f.append((p,p+1,p+4,p+3));mi.append(0)
        z+=H*np.interp(u,[0,.7,1],[.040,.034,.024])/dens
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,q)) for q in v],[],f);o=bpy.data.objects.new(name,me);s.collection.objects.link(o);me.materials.append(mb);me.materials.append(mt);me.polygons.foreach_set('material_index',mi);me.polygons.foreach_set('use_smooth',[True]*len(f))
    ul=me.uv_layers.new(name='UVMap');li=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',li);ul.data.foreach_set('uv',np.array(uv)[li].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices([tuple(q) for q in nr]);cm=bpy.data.meshes.new(name+'_snow');cm.from_pydata([tuple(map(float,q)) for q in C[0]],[],C[1]);co=bpy.data.objects.new(name+'_snow',cm);s.collection.objects.link(co);cm.materials.append(ms);cm.polygons.foreach_set('use_smooth',[True]*len(C[1]));clean(co)
    if sum(p.normal.z for p in cm.polygons)<0:cm.flip_normals()
    co.parent=o;CUSH[name]=co;print(name,'cushions',len(C[1])*2);print(name,sum(len(p.vertices)-2 for p in me.polygons));return o
TR=[tree('tree0',11.,2.45,1,.52,1.18),tree('tree1',8.,2.0,2,.64,1.18),tree('tree2',4.2,1.3,3,.44,1.)]
export('trees',TR+list(CUSH.values()),90)
for i,o in enumerate(TR):o.location.x=i*6
preview('trees',(5,-22,4.5),(5,0,4.6),45,1000,800,48)
# impostors: 3 cells, each square of side 12/9/4.8 m
def emix(kind):
    m=bpy.data.materials.new('i'+kind);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission');tr=t.nodes.new('ShaderNodeBsdfTransparent');mx=t.nodes.new('ShaderNodeMixShader');ti=t.nodes.new('ShaderNodeTexImage');ti.image=BC;gt=t.nodes.new('ShaderNodeMath');gt.operation='GREATER_THAN';gt.inputs[1].default_value=.45
    t.links.new(ti.outputs['Alpha'],gt.inputs[0]);t.links.new(gt.outputs[0],mx.inputs[0]);t.links.new(tr.outputs[0],mx.inputs[1]);t.links.new(e.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],o.inputs[0])
    if kind=='c':
        ao=t.nodes.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.9;ao.samples=8;mr=t.nodes.new('ShaderNodeMapRange');mr.inputs[3].default_value=.30;t.links.new(ao.outputs['AO'],mr.inputs[0]);mm=t.nodes.new('ShaderNodeVectorMath');mm.operation='MULTIPLY';t.links.new(ti.outputs['Color'],mm.inputs[0]);t.links.new(mr.outputs[0],mm.inputs[1]);t.links.new(mm.outputs[0],e.inputs[0])
    else:
        g=t.nodes.new('ShaderNodeNewGeometry');tn=t.nodes.new('ShaderNodeTexImage');tn.image=BN;nm=t.nodes.new('ShaderNodeNormalMap');t.links.new(tn.outputs['Color'],nm.inputs['Color'])
        sg=t.nodes.new('ShaderNodeMapRange');sg.inputs[3].default_value=1;sg.inputs[4].default_value=-1;t.links.new(g.outputs['Backfacing'],sg.inputs[0]);sc=t.nodes.new('ShaderNodeVectorMath');sc.operation='SCALE';t.links.new(nm.outputs[0],sc.inputs[0]);t.links.new(sg.outputs[0],sc.inputs['Scale'])
        sp=t.nodes.new('ShaderNodeSeparateXYZ');cb=t.nodes.new('ShaderNodeCombineXYZ');ng=t.nodes.new('ShaderNodeMath');ng.operation='MULTIPLY';ng.inputs[1].default_value=-1
        t.links.new(sc.outputs[0],sp.inputs[0]);t.links.new(sp.outputs[0],cb.inputs[0]);t.links.new(sp.outputs[2],cb.inputs[1]);t.links.new(sp.outputs[1],ng.inputs[0]);t.links.new(ng.outputs[0],cb.inputs[2])
        ma=t.nodes.new('ShaderNodeVectorMath');ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=(.5,.5,.5);ma.inputs[2].default_value=(.5,.5,.5);t.links.new(cb.outputs[0],ma.inputs[0]);t.links.new(ma.outputs[0],e.inputs[0])
    return m
SZ=[12.,9.,4.8];IM={k:emix(k) for k in'cn'};cells={}
for i,o in enumerate(TR):
    for q in TR:q.hide_render=q is not o;CUSH[q.name].hide_render=q is not o
    for k in'cn':
        o.data.materials[0]=IM[k];o.data.materials[1]=EM['c' if k=='c' else 'n'];cu=CUSH[o.name];cu.data.materials[0]=EM[k]
        if 'Col' not in cu.data.attributes:cu.data.attributes.new('Col','FLOAT_COLOR','POINT').data.foreach_set('color',np.tile([.86,.89,.94,1.],len(cu.data.vertices)).astype(np.float32))
        if 'Col' not in o.data.attributes:
            a=o.data.attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.tile([.05,.038,.03,1.],len(o.data.vertices)).astype(np.float32))
        p=T+'imp%d%s.png'%(i,k);c0=dict(o.data.attributes and {});mats=list(o.data.materials)
        c=bpy.data.objects['oc'];c.location=(i*6,-60,SZ[i]/2);c.rotation_euler=(np.pi/2,0,0);c.data.ortho_scale=SZ[i];s.camera=c;s.render.resolution_x=s.render.resolution_y=1024;s.render.film_transparent=True;s.cycles.samples=32;s.cycles.use_denoising=False;s.cycles.transparent_max_bounces=32
        s.view_settings.view_transform='Standard' if k=='c' else 'Raw';s.render.filepath=p;bpy.ops.render.render(write_still=True)
        cells[(i,k)]=get(fix(p,False,'x%d%s'%(i,k),(.1,.13,.12) if k=='c' else(.5,.5,1)))
q=[]
for k in'cn':
    A=np.concatenate([cells[(i,k)] for i in range(3)]+[np.zeros((1024,1024,4),np.float32)],1);o=img('imp_'+k,4096,1024,color=k=='c');put(o,A);q.append(o)
mi=pbr('impostor',q[0],q[1],None);t=mi.node_tree;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');b.inputs['Roughness'].default_value=.9;ti=next(n for n in t.nodes if n.type=='TEX_IMAGE' and n.image==q[0]);t.links.new(ti.outputs['Alpha'],b.inputs['Alpha'])
IO=[]
for i in range(3):
    h=SZ[i]/2;o=mesh('imp%d'%i,[(-h,0,0),(h,0,0),(h,0,2*h),(-h,0,2*h)],[(0,1,2,3)]);ul=o.data.uv_layers.new(name='UVMap')
    for l,(a,b_) in zip(ul.data,((0,0),(1,0),(1,1),(0,1))):l.uv=((i+.002+a*.996)/4,b_)
    o.data.materials.append(mi);IO.append(o)
export('impostors',IO,88)
