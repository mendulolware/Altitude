"""Alpine ring around the run: takes the eroded terrain from terrain.mjs, builds an adaptive mesh with an object-space normal map and a light map (sun, sky, snow)."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
D_=os.path.join(ROOT,'shots','terrain');S=28000.;s=reset()
H=np.fromfile(os.path.join(D_,'height.f32'),np.float32);N=int(len(H)**.5);H=H.reshape(N,N);L=np.fromfile(os.path.join(D_,'light.u8'),np.uint8).reshape(N,N,4).astype(np.float32)/255
dx=S/(N-1);gy,gx=np.gradient(H,dx);l=np.sqrt(gx*gx+gy*gy+1);C=img('mt_c',N);put(C,L)
B=np.ones((N,N,4),np.float32);B[...,0]=-gx/l*.5+.5;B[...,1]=-gy/l*.5+.5;B[...,2]=.5/l+.5;Nn=img('mt_n',N);put(Nn,B)
M=N//2;Hq=(H[::2,::2]+H[1::2,::2]+H[::2,1::2]+H[1::2,1::2])/4;g=((np.arange(M)*2+.5)/(N-1)-.5)*S;X,Y=np.meshgrid(g,g);R=np.hypot(X,Y)
keep=(R[:-1,:-1]>4150)&(R[:-1,:-1]<13600);j,i=np.nonzero(keep);k=j*M+i;F=np.stack([k,k+1,k+M+1,k+M],1);u,inv=np.unique(F,return_inverse=True);F=inv.reshape(F.shape);v=np.stack([X,Y,Hq],-1).reshape(-1,3)[u]
me=bpy.data.meshes.new('mountains');me.vertices.add(len(v));me.vertices.foreach_set('co',v.astype(np.float32).ravel());me.loops.add(F.size);me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32));me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype=np.int32));me.update(calc_edges=True)
o=bpy.data.objects.new('mountains',me);s.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True)
d=o.modifiers.new('d','DECIMATE');d.ratio=330000/(2*len(F));bpy.ops.object.modifier_apply(modifier='d');me=o.data;print('tris',sum(len(p.vertices)-2 for p in me.polygons),flush=True)
me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',v);v=v.reshape(-1,3)
ul=me.uv_layers.new(name='UVMap');li=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',li);uv=(v[:,:2]/S+.5)*(N-1)/N+.5/N;ul.data.foreach_set('uv',uv[li].astype(np.float32).ravel())
me.materials.append(pbr('mountains',C,Nn,None));export('mountains',[o],88)
