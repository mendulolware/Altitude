import sys;from PIL import Image,ImageDraw
import glob,os
ids=sys.argv[2].split(',');us=sys.argv[3].split(',');w=640;h=268;im=Image.new('RGB',(w*len(us)*2,h*((len(ids)+1)//2)))
for n,i in enumerate(ids):
    for m,u in enumerate(us):
        f=f'trailer/out/s_{i}_{u}.jpg'
        if os.path.exists(f):
            t=Image.open(f).resize((w,h));ImageDraw.Draw(t).text((8,6),i+' '+u,fill=(255,0,0));im.paste(t,((n%2*len(us)+m)*w,n//2*h))
im.save(sys.argv[1])
