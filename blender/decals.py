"""Prints the studio graphics the models wear: python blender/decals.py  (needs Pillow and Windows' Bahnschrift). Each decal is ink coverage, 0 to 255."""
import os,re;import numpy as np;from PIL import Image,ImageDraw,ImageFont,ImageChops
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def font(px,w=700,wd=75):f=ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf',px);f.set_variation_by_axes([w,wd]);return f
def text(s,h,w=700,wd=75,gap=0):
    f=font(int(h*1.4),w,wd);xs=[f.getlength(c)+gap for c in s];im=Image.new('L',(int(sum(xs))+20,int(h*2)));d=ImageDraw.Draw(im);x=5
    for c,q in zip(s,xs):d.text((x,0),c,255,font=f);x+=q
    im=im.crop(im.getbbox());return im.resize((max(1,round(im.width*h/im.height)),h),Image.LANCZOS)
def mark(h):
    d=open(R+'/docs/brand/mark.svg').read();W,H=map(float,re.search(r'viewBox="0 0 (\S+) ([^"]+)"',d).groups());k=h*4/H;im=Image.new('L',(round(W*k),h*4))
    for q in re.findall(r'M([^MZ]+)Z',re.search(r' d="([^"]+)"',d)[1]):ImageDraw.Draw(im).polygon([tuple(float(v)*k for v in p.split()) for p in q.split('L')],fill=255)
    return im.resize((round(W*k/4),h),Image.LANCZOS)
def page(w,h,*items):
    p=Image.new('L',(w,h))
    for im,cx,cy in items:q=Image.new('L',(w,h));q.paste(im,(round(cx-im.width/2),round(cy-im.height/2)));p=ImageChops.lighter(p,q)
    return p
def lockup(h):
    m=mark(h);t=text('COLD SMOKE',int(h*.62));p=Image.new('L',(m.width+int(h*.25)+t.width,h));p.paste(m,(0,0));p.paste(t,(m.width+int(h*.25),int(h*.19)));return p
O={}   # name: ink; the metres each covers live with the parts that wear it
O['bib_front']=page(1200,1500,(lockup(120),600,330),(text('07',430,700,82,8),600,760),(text('FALL LINE',120),600,1262))
O['bib_back']=page(1200,1500,(lockup(110),600,265),(text('07',560,700,82,10),600,720),(text('FALL LINE',120),600,1262))
O['cold']=text('COLD SMOKE',220,700,80,10);O['fall']=text('FALL LINE',220,700,80,10);O['mark']=mark(400);O['num']=text('07',300,700,85)
O['race']=text('RS 140',160,700,85,4);O['ski']=text('COLD SMOKE',300,700,90,30)
np.savez_compressed(R+'/blender/decals.npz',**{k:np.asarray(v) for k,v in O.items()});print({k:v.size for k,v in O.items()},os.path.getsize(R+'/blender/decals.npz'))
if os.path.isdir(R+'/shots'):
    s=Image.new('L',(2400,1500),40);s.paste(O['bib_front'],(0,0));s.paste(O['bib_back'],(1200,0));s.save(R+'/shots/decals.png')
