"""Writes every Cold Smoke Games logo file: python logo/make.py  (needs Pillow, Chrome and Windows' Bahnschrift)"""
import math,os,subprocess,tempfile
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__));Y,K,W='#ffc60a','#14130f','#ffffff'
def ring(ri,tip,end,puffs):
    """One path, all wound the same way so overlaps stay solid: a C with a ski tip below and powder above."""
    p=lambda r,a:(98+r*math.cos(math.radians(a)),102+r*math.sin(math.radians(a)));f=lambda q:'%.2f %.2f'%q
    o,t,b,i=p(86,end),p(86,tip),p(ri,62),p(ri,end);c1=(b[0]+30*.883,b[1]-30*.469);c2=(t[0]-7,t[1]+17)
    return f'M{f(o)}A86 86 0 0 0 12 102A86 86 0 0 0 98 188A86 86 0 0 0 {f(t)}C{f(c2)} {f(c1)} {f(b)}A{ri} {ri} 0 1 1 {f(i)}Z'+''.join(f'M{x-r} {y}a{r} {r} 0 0 0 {2*r} 0a{r} {r} 0 0 0 {-2*r} 0Z' for x,y,r in puffs)
MARK=ring(50,4,-65,[(127,41,24),(154,53,17.5),(152,27,13),(177,37,10),(181,61,6.5),(193,20,5.5)])
SMALL=ring(46,4,-65,[(128,42,28),(166,44,17)])   # fewer, bigger shapes for 48 px and below
OUT=[l.split('|') for l in subprocess.run(['powershell','-NoProfile','-ExecutionPolicy','Bypass','-File',os.path.join(D,'outline.ps1')],check=True,capture_output=True,text=True).stdout.split('\n') if '|' in l]
WORD={n:(float(o[0]),o[1]) for n,o in zip(('Cold','Smoke','Games'),OUT)}
def word(s,x,y,size):return f'<path transform="translate({x:.2f} {y}) scale({size/100})" d="{WORD[s][1]}"/>',x+WORD[s][0]*size/100
a,xa=word('Cold',232,81,96);b,xb=word('Smoke',232,161,96);LW=math.ceil(xb)+4
g,_=word('Games',233.5,195,33)
def svg(name,w,h,body,vb=None):
    open(os.path.join(D,name),'w',encoding='utf8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb or f"0 0 {w} {h}"}" width="{w}" height="{h}" role="img" aria-label="Cold Smoke Games"><title>Cold Smoke Games</title>{body}</svg>\n')
P=lambda d,c,t='':f'<path fill="{c}"{t} d="{d}"/>'
def png(src,dst,w,h):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        html=os.path.join(tmp,'a.html');open(html,'w',encoding='utf8').write('<style>*{margin:0}body{overflow:hidden}svg{display:block;width:%dpx;height:%dpx}</style>'%(w,h)+open(os.path.join(D,src),encoding='utf8').read())
        big=os.path.join(tmp,'b.png');subprocess.run(['C:/Program Files/Google/Chrome/Application/chrome.exe','--headless=new','--hide-scrollbars','--force-device-scale-factor=2','--default-background-color=00000000','--user-data-dir='+os.path.join(tmp,'u'),f'--window-size={max(w,600)},{max(h,600)}','--screenshot='+big,'file:///'+html.replace('\\','/')],check=True,capture_output=True)
        im=Image.open(big).convert('RGBA').crop((0,0,w*2,h*2)).resize((w,h),Image.LANCZOS);im.save(os.path.join(D,dst));return im
for n,c in(('black',K),('yellow',Y),('white',W)):
    svg(f'logo-{n}.svg',LW,200,f'<g fill="{c}"><path d="{MARK}"/>{a}{b}{g}</g>');svg(f'mark-{n}.svg',200,200,P(MARK,c))
    png(f'logo-{n}.svg',f'logo-{n}.png',LW*4,800);png(f'mark-{n}.svg',f'mark-{n}.png',1024,1024)
svg('profile.svg',1024,1024,f'<rect width="1024" height="1024" fill="{Y}"/>'+P(MARK,K,' transform="translate(187 195) scale(3.15)"'));png('profile.svg','profile.png',1024,1024)
svg('icon.svg',64,64,f'<rect width="64" height="64" rx="13" fill="{Y}"/>'+P(SMALL,K,' transform="translate(6.5 5) scale(.265)"'));im=png('icon.svg','icon-512.png',512,512)
im.save(os.path.join(D,'favicon.ico'),sizes=[(16,16),(32,32),(48,48)])
s=Image.new('RGB',(1600,1000),Y);put=lambda f,x,y,w,h:(lambda q:s.paste(q,(x,y),q))(Image.open(os.path.join(D,f)).convert('RGBA').resize((w,h),Image.LANCZOS))
s.paste(K,(0,500,800,1000));s.paste('#f4f8fd',(800,500,1600,1000));w=1000;put('logo-black.png',300,250-round(w*100/LW),w,round(w*200/LW));w=600;put('logo-yellow.png',100,750-round(w*100/LW),w,round(w*200/LW));put('profile.png',860,590,320,320);x=1230
for z in(128,48,32,16):put('icon-512.png',x,750-z//2,z,z);x+=z+28
s.save(os.path.join(D,'preview.png'));print(sorted(os.listdir(D)))
