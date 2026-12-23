"""Cuts the graphics dev log: python devlog/make.py [preview]  Old and new footage share every frame, so a moving divider shows exactly what changed."""
import subprocess as sp,sys,os;import numpy as np;from PIL import Image,ImageDraw,ImageFont
from scipy.signal import butter,sosfilt;from scipy.io import wavfile
W,H,FPS=1920,1080,24;D='shots/dl';OUT='devlog/Fall Line graphics dev log.mp4';PRE=len(sys.argv)>1
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def font(px,bold=True):
    f=ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf',px);f.set_variation_by_name('Bold Condensed' if bold else 'SemiBold Condensed');return f
YEL,INK=(255,196,12),(18,20,24)
def tag(lines,sizes,fill=YEL,ink=INK):
    """A yellow lift-ticket label like the game's own."""
    fs=[font(p,i==0) for i,p in enumerate(sizes)];bx=[f.getbbox(l) for f,l in zip(fs,lines)];w=max(b[2] for b in bx)+72;hs=[int(p*1.18) for p in sizes];h=sum(hs)+40
    im=Image.new('RGBA',(w,h));d=ImageDraw.Draw(im);d.rounded_rectangle((0,0,w-1,h-1),14,fill=fill+(255,));y=18
    for l,f,k in zip(lines,fs,hs):d.text((36,y),l,font=f,fill=ink);y+=k
    return im
# id, seconds, wipe style, heading, explanation, second explanation (shown for the later half)
CUT=[('title',4,None,'Fall Line dev log','Making the mountain look real',None),
('light',7,'wipe','1. Mountains carved by water','The old peaks were smooth cones. I ran erosion on new ones','Below them is a cloud sea with real depth'),
('forest',8,'sweep','2. A hidden bug in the trees','Trees on the sun side glowed cream. They were lit backwards','I fixed that and rebuilt every tree and its snow'),
('branch',4,'wipe','Every branch has real depth','Twice the texture detail, with snow and shade on each bough',None),
('snow',7,'wipe','3. Snow you can read','Ski tracks were grey paint. Now they are lit grooves','Spray hangs low and catches the sun'),
('sky',6,'sweep','4. Shadows across the hill','Sharp tree shadows used to stop close to the skier','They now cover the whole near forest'),
('bib',5,'wipe','5. A new racer','The body, suit, helmet, gloves and boots are all rebuilt','The poles no longer pass through the body'),
('flip',6,None,'All of it together','Soft contact shadows, sun shafts, shaded clouds, smoother edges',None),
('end',6,None,'Still about 130 frames a second','At 1080p on the PC it was built on','by Cold Smoke Games')]
TOTAL=sum(c[1] for c in CUT)
def reader(d,i):return sp.Popen(['ffmpeg','-loglevel','error','-i',f'{D}/{d}/{i}.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE)
def get(p):b=p.stdout.read(W*H*3);assert len(b)==W*H*3,'footage too short';return np.frombuffer(b,np.uint8).reshape(H,W,3)
def split(style,t,dur):
    """Divider position, 0 = all new, 1 = all old."""
    E=2.4 if dur>4.5 else 1.9
    if style=='wipe':x=1-ss(1.7,3.1,t)*.5 if dur>4.5 else 1-ss(.8,1.7,t)*.5;return x-ss(dur-E,dur-E+.9,t)*.5
    x=1-ss(1.6,2.8,t)*.75;x+=.5*ss(3.2,4.4,t)*(dur>5);return x*(1-ss(dur-E,dur-E+.9,t))
def paste(fr,im,x,y,o):
    if o<=0:return
    x,y=int(x),int(y);x0,y0,x1,y1=max(x,0),max(y,0),min(x+im.width,W),min(y+im.height,H)
    if x1<=x0 or y1<=y0:return
    a=np.asarray(im,np.float32)[y0-y:y1-y,x0-x:x1-x];k=a[...,3:]/255*o;fr[y0:y1,x0:x1]=(fr[y0:y1,x0:x1]*(1-k)+a[...,:3]*k).astype(np.uint8)
def card(h):   # the studio's logo
    im=Image.open('docs/brand/logo.png').convert('RGBA');im=im.resize((round(im.width*h/im.height),h),Image.LANCZOS);m=Image.new('L',im.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,im.width-1,h-1),18,fill=255);im.putalpha(m);return im
CARD=card(400)
OLD,NEW=tag(['Before'],[44],(255,255,255)),tag(['After'],[44])
def video():
    enc=None if PRE else sp.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',D+'/mix.wav','-vf','scale=out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','medium','-crf','19','-maxrate','16M','-bufsize','32M','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:a','aac','-b:a','224k','-shortest','-movflags','+faststart',OUT],stdin=sp.PIPE)
    G=0;sheet=[]
    for i,dur,style,head,one,two in CUT:
        n=reader('new',i);o=reader('old',i) if style else None;big=i=='title';A=tag([head,one],[104,56] if big else [64,42]);B=card(330) if i=='end' else tag([head,two],[64,42]) if two else None;N=dur*FPS;sw=dur*.52
        for f in range(N):
            t=(f+.5)/FPS;fr=get(n).copy()
            if o:
                q=get(o);x=int(round(split(style,t,dur)*W));fr[:,:x]=q[:,:x]
                if 0<x<W:fr[:,max(0,x-3):x+3]=255
                paste(fr,OLD,x-OLD.width-24,44,min(1,max(0,(x-60)/200)));paste(fr,NEW,x+24,44,min(1,max(0,(W-x-60)/200)))
            i1=ss(.1,.45,t);end=dur-(.05 if i=='end' else .25);y=H*.56 if big else H-A.height-70
            a=i1*(1-ss(sw-.2,sw,t) if B else 1-ss(end-.25,end,t));paste(fr,A,W-A.width-90 if i=='snow' else 90-(1-i1)*70,y,a)
            if big:paste(fr,CARD,90,H*.12,a)
            if B:paste(fr,B,W-B.width-90 if i=='snow' else 90,H-B.height-70,ss(sw,sw+.2,t)*(1-ss(end-.25,end,t)))
            k=1.
            if G<14:k=G/14
            if TOTAL*FPS-G<24:k=(TOTAL*FPS-G-1)/24
            if k<1:fr=(fr*k).astype(np.uint8)
            if PRE:
                if f in(int(N*.12),int(N*.4),int(N*.62),int(N*.8)):sheet.append(Image.fromarray(fr).resize((480,270),Image.LANCZOS))
            else:enc.stdin.write(fr.tobytes())
            G+=1
        for p in(n,o):
            if p:p.stdout.close();p.wait()
    if PRE:
        im=Image.new('RGB',(1920,270*len(CUT)))
        for k,s in enumerate(sheet):im.paste(s,(k%4*480,k//4*270))
        im.save('shots/devlog_sheet.png')
    else:enc.stdin.close();assert enc.wait()==0;print('frames',G)
def sound():
    """A calm original bed at 96 BPM, wind, and a soft swish on every wipe."""
    SR=48000;r=np.random.default_rng(4);n=TOTAL*SR;t=np.arange(n)/SR;mix=np.zeros((n,2));fl=lambda x,k,f,o=2:sosfilt(butter(o,f,k,fs=SR,output='sos'),x,axis=0);hz=lambda m:440*2**((m-69)/12);B=60/96;bar=4*B
    def add(at,x,g=1,pan=0.):
        a=int(at*SR)
        if a>=n:return
        x=np.stack([x*(1-pan),x*(1+pan)],1) if x.ndim==1 else x;x=x[:n-a];mix[a:a+len(x)]+=x*g
    CH=[(45,57,60,64,71),(41,53,60,64,69),(48,55,60,64,67),(43,55,59,62,69)]
    for b in range(int(TOTAL/bar)+1):
        c=CH[b%4];d=bar+1.2;u=np.arange(int(d*SR))/SR;e=np.clip(u/.9,0,1)*np.clip((d-u)/1.2,0,1);x=np.zeros((len(u),2))
        for m in c:
            for k in range(3):
                for s in(0,1):x[:,s]+=sum(np.sin(2*np.pi*hz(m+(k-1)*.06+s*.03)*h*u+r.uniform(0,6.28))/h**1.7 for h in range(1,6))
        add(b*bar,fl(x,'low',1500)*e[:,None],.011)
        for s in range(8):   # soft plucked line
            m=c[1+(s*3+b)%4]+12;u=np.arange(int(1.1*SR))/SR;add(b*bar+s*B/2,(np.sin(2*np.pi*hz(m)*u)+.35*np.sin(4*np.pi*hz(m)*u))*np.exp(-u*5),.050 if b>1 else .03,.45*(-1)**s)
        if b>1:
            for s in(0,1.5,2):u=np.arange(int(.4*SR))/SR;add(b*bar+s*B,np.sin(2*np.pi*(48*u+4.2*(1-np.exp(-u*30))))*np.exp(-u*9),.30)
            for s in(1,3):u=np.arange(int(.25*SR))/SR;add(b*bar+s*B,fl(r.standard_normal(len(u)),'band',[1200,7000])*np.exp(-u*26),.11)
            for s in range(8):u=np.arange(int(.06*SR))/SR;add(b*bar+s*B/2,fl(r.standard_normal(len(u)),'high',8000)*np.exp(-u*80),.035,.2)
    w=np.stack([fl(r.standard_normal(n),'band',[180,900]) for _ in'ab'],1);mix+=w*(.030+.014*np.sin(2*np.pi*t/7.3))[:,None]
    at=0
    for i,dur,style,*_ in CUT:
        if style:
            for c in((2.4 if style=='wipe' else 2.2) if dur>4.5 else 1.25,dur-(1.95 if dur>4.5 else 1.45)):
                u=np.arange(int(1.1*SR))/SR;x=np.stack([fl(r.standard_normal(len(u)),'band',[500,4500]) for _ in'ab'],1)*np.exp(-((u-.55)/.2)**2)[:,None];pan=np.stack([u/1.1,1-u/1.1],1);add(at+c-.55,x*pan,.16)
        at+=dur
    mix*=np.clip(t/1.,0,1)[:,None]*np.clip((TOTAL-t)/1.8,0,1)[:,None];mix=np.tanh(mix*1.3);mix*=.70/np.abs(mix).max();wavfile.write(D+'/mix.wav',SR,(mix*32767).astype(np.int16))
if not PRE:sound()
video()
