import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
s=reset();O=[]
for i in range(3):
    with bpy.data.libraries.load(os.path.join(ROOT,'blender','rock%d.blend'%i)) as (f,q):q.objects=['rock%d'%i]
    s.collection.objects.link(q.objects[0]);O.append(q.objects[0])
export('rocks',O,80)
for i,o in enumerate(O):o.location.x=i*4.6-4.4
preview('rocks',(0,-13,5),(0,0,.3),50,1300,650,32)
