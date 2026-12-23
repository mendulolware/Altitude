"""Original score and physics-driven sound for the trailer: python trailer/score.py -> trailer/out/mix.wav"""
import json,numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;meta=json.load(open('trailer/out/meta.json'));LEN=sum(s['dur'] for s in meta);N=int(LEN*SR);rg=np.random.default_rng(5);B=.5
bus={k:np.zeros((N+SR*4,2)) for k in('drum','bass','pad','lead','fx','sfx')};T=lambda d:np.arange(int(d*SR))/SR
def flt(x,kind,f,o=2):return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x,axis=0)
def add(b,t,x,g=1.,pan=0.):
    i=int(round(t*SR));x=np.asarray(x);x=x if x.ndim==2 else np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.414
    if i<0:x=x[-i:];i=0
    n=min(len(x),len(bus[b])-i);bus[b][i:i+n]+=x[:n]*g
hz=lambda m:440*2**((m-69)/12);noise=lambda d:rg.normal(size=int(d*SR))
TAB={}
def saw(f,d,ph=0.):                      # band-limited: only harmonics below 16 kHz
    h=max(1,int(16000/f));h=min(h,400)
    if h not in TAB:
        s=np.zeros(2049,complex);k=np.arange(1,h+1);s[1:h+1]=-1j/k*2048/np.pi*2;TAB[h]=np.fft.irfft(s,4096)
    p=(f*T(d)+ph)%1*4096;i=p.astype(int);u=p-i;t=TAB[h];return t[i]*(1-u)+t[(i+1)%4096]*u
def env(d,a,r):t=T(d);return np.clip(t/a,0,1)*np.clip((d-t)/r,0,1)
def sup(m,d,n=5,det=.10):
    L=sum(saw(hz(m+x),d,rg.random()) for x in np.linspace(-det,det,n))/n;R=sum(saw(hz(m+x*1.07),d,rg.random()) for x in np.linspace(-det,det,n))/n;return np.stack([L,R],1)
def sweep(f0,f1,k,d):t=T(d);return np.sin(2*np.pi*(f1*t+(f0-f1)*(1-np.exp(-k*t))/k))
def kick(g=1):d=.42;return g*(sweep(190,47,34,d)*np.exp(-T(d)*8.5)+.25*flt(noise(d),'high',2500)*np.exp(-T(d)*190))
def snare(g=1):d=.5;return g*(.55*flt(noise(d),'band',[900,7500])*np.exp(-T(d)*15)+.5*sweep(260,175,40,d)*np.exp(-T(d)*20))
def tom(f=62,g=1):d=1.6;return g*(sweep(f*2.1,f,22,d)*np.exp(-T(d)*3.6)+.30*flt(noise(d),'band',[180,900])*np.exp(-T(d)*26))
def hat(g=1,k=70):d=.12;return g*flt(noise(d),'high',7500)*np.exp(-T(d)*k)
def boom(d=4.5):return np.tanh(1.7*(sweep(105,33,5,d)*np.exp(-T(d)*1.05)))+.28*flt(noise(d),'low',900)*np.exp(-T(d)*5)
def crash(d=3.):return np.stack([flt(noise(d),'high',4200) for _ in'ab'],1)*np.exp(-T(d)*1.7)[:,None]*.28
def riser(d,lo=300,hi=7000):
    x=np.zeros((int(d*SR),2));u=T(d)/d
    for j,c in enumerate(np.geomspace(lo,hi,7)):w=np.exp(-((u*6-j)/1.0)**2);x+=np.stack([flt(noise(d),'band',[c*.75,c*1.35]) for _ in'ab'],1)*w[:,None]
    return x*(u**2.2)[:,None]
def braam(m,d=2.6):x=sup(m,d,5,.12)+.7*sup(m+12,d,5,.1)+.5*sup(m+7,d,3,.1);x=np.tanh(2.4*flt(x,'low',620));return x*(env(d,.02,d*.75)**1.4)[:,None]
# --- harmony: Dm Bb F C, two seconds a bar
CH={'Dm':(38,[62,65,69]),'Bb':(34,[62,65,70]),'F':(41,[60,65,69]),'C':(36,[60,64,67]),'Gm':(31,[62,67,70]),'A':(33,[61,64,69])}
def pad(t,d,ch,g=.1,cut=1400,up=0):
    x=sum(sup(m+up,d+.6,5,.09) for m in ch);add('pad',t-.05,flt(x,'low',cut)*env(d+.6,.35,.6)[:,None],g/len(ch)*2)
def pulse(t0,bars,g,cut):
    for b,c in enumerate(bars):
        r=CH[c][0]
        for s in range(16):
            m=r+(12 if s%8 in(3,6) else 0);d=.125;x=saw(hz(m),d*1.1)+.6*saw(hz(m)*1.004,d*1.1,.3)+.9*np.sin(2*np.pi*hz(m)*T(d*1.1));x=np.tanh(1.5*flt(x,'low',cut*(1+.7*(s%4==0))));add('bass',t0+b*2+s*d,x*env(d*1.1,.003,.05),g*(1 if s%4==0 else .72))
KICKS=[]
def K(t,g=1):KICKS.append(t);add('drum',t,kick(),.95*g)
# A. quiet: 0-12
sub=np.sin(2*np.pi*hz(26)*T(12.))*np.clip(T(12.)/5,0,1);add('pad',0,sub,.07);pad(0,4,CH['Dm'][1],.09,700);pad(4,4,CH['Bb'][1],.11,900);pad(8,2,CH['Gm'][1],.13,1300);pad(10,2,CH['A'][1],.15,2200)
for t,m in((1,81),(2,77),(3,76),(4,74)):d=3.;add('lead',t,np.sin(2*np.pi*hz(m)*T(d))*np.exp(-T(d)*1.6)*env(d,.02,.5),.07,.3*(-1)**int(t))
for t in(4,5,6,7):add('drum',t,tom(46),.55);add('drum',t+.27,tom(44),.30)
for i,t in enumerate((6.5,7.,7.5)):add('fx',t,np.sin(2*np.pi*520*T(.16))*np.exp(-T(.16)*16),.13)
add('fx',8,np.sin(2*np.pi*1040*T(.5))*np.exp(-T(.5)*8),.13);add('drum',8,boom(3),.55)
for t in np.arange(8,11.5,.5):add('drum',t,tom(58 if t%1 else 48),.45)
for t in np.arange(8,11.75,.125):add('drum',t,hat(),.05+.03*(t-8))
for t in np.arange(11,11.75,.125):add('drum',t,snare(),.12+.35*(t-11))
add('fx',9,riser(2.9),.30)
# B. drop: 12-26, C. climax: 32-46
MEL=[(0,74),(.75,77),(1.,81),(2,79),(2.75,77),(3,74),(4,72),(4.75,77),(5,81),(6,79),(6.5,76),(7,72),(8,74),(8.5,77),(9,81),(9.5,86),(10,84),(10.5,82),(11,81),(11.5,77)]
def groove(t0,nb,hard):
    add('drum',t0,boom(),.75);add('drum',t0,crash(),.8);add('fx',t0,braam(26),.34)
    for b in range(nb):
        t=t0+b*2
        for s in(0,.75,1.25)if not hard else(0,.5,1,1.5):K(t+s)
        for s in(.5,1.5):add('drum',t+s,snare(),.62)
        if hard:
            for s in(.375,1.375,1.875):add('drum',t+s,tom(70),.30,.3)
        for s in np.arange(0,2,.125):add('drum',t+s,hat(k=30 if s%.5==.25 else 80),.13 if s%.25==0 else .07,.25*(-1)**int(s*8))
        if b%2:
            for s in(1.625,1.75,1.875):add('drum',t+s,tom(86-20*(s-1.6)*4),.42,(s-1.75)*3)
P1=['Dm','Bb','F','C','Dm','Bb'];groove(12,6,False);pulse(12,P1,.27,900)
for b,c in enumerate(P1):pad(12+b*2,2,CH[c][1],.17,2600)
pulse(24,['Gm'],.20,500);pad(24,2,CH['Gm'][1],.15,1500);K(24);K(25);[add('drum',t,snare(),.10+.32*(t-25)) for t in np.arange(25,26,.125)];add('fx',24,riser(1.95),.33)
add('drum',26,boom(5.5),.62)                                   # takeoff: everything drops away
pad(26,3,[62,69,74],.10,1800,12);pad(29,2.6,[62,70,77],.12,2600,12)
for t in(27,28,29,30,31):add('drum',t,tom(44),.42);add('drum',t+.27,tom(42),.22)
for i,m in enumerate((86,81,77,81,86,89)):d=2.6;add('lead',26.5+i*.75,np.sin(2*np.pi*hz(m)*T(d))*np.exp(-T(d)*1.9)*env(d,.01,.4),.075,.4*(-1)**i)
add('fx',29.4,riser(2.55,200,8000),.38)
P2=['Dm','Bb','F','C','Dm','Bb'];groove(32,6,True);pulse(32,P2,.29,1300)
for b,c in enumerate(P2):pad(32+b*2,2,CH[c][1],.18,3400);pad(32+b*2,2,CH[c][1],.07,5000,12)
ends=[a for a,_ in MEL[1:]]+[12]
for (a,m),e in zip(MEL,ends):d=e-a+.12;x=flt(sup(m,d,7,.13)+.5*sup(m-12,d,5,.1),'low',5200);add('lead',32+a,x*env(d,.012,.12)[:,None],.17)
pulse(44,['A'],.22,800);pad(44,2,CH['A'][1],.17,3000);add('fx',44,riser(1.98,300,9000),.42);[add('drum',44+s,snare(),.12+.26*s) for s in np.arange(0,1.9,.125)];[K(44+s,.8) for s in(0,.5,1,1.5)]
# D. title: 46-51.5
add('drum',46,boom(5.4),.95);add('drum',46,crash(4),.8);add('fx',46,braam(26,3.6),.40);pad(46,4.4,[62,69,74,77],.17,2400);pad(46,4.4,[50,57],.12,900)
for t,m in((46.5,81),(47,77),(47.5,79),(48,74)):d=3.2;add('lead',t,np.sin(2*np.pi*hz(m)*T(d))*np.exp(-T(d)*1.2)*env(d,.01,.8),.10)
# --- sound of the skiing itself, from the recorded physics
def track(j,fill=0.):
    out=np.zeros(N);t0=0
    for s in meta:
        a=np.array([f[j] for f in s['f']],float);i0=int(t0*SR);n=int(s['dur']*SR);out[i0:i0+n]=np.interp(np.arange(n)/SR*24,np.arange(len(a)),a) if not s['nobody'] else fill;t0+=s['dur']
    return out
v,ed,sk,br,air,dist,sl=[track(j,f) for j,f in((1,0),(2,0),(3,0),(4,0),(5,1),(6,60),(7,1))];slew=lambda x,ms=25:sosfilt(butter(1,1000/ms/6.28*1,'low',fs=SR,output='sos'),x)
near=1/(1+np.clip(dist-1,0,99)/5);k=v/27;n2=lambda lo,hi:np.stack([flt(rg.normal(size=N),'band',[lo,hi]) for _ in'ab'],1)
gust=.75+.25*np.interp(np.arange(N)/SR,np.arange(0,60,.7),rg.random(86)*2-1);slow=np.clip((1-sl)/.6,0,1)
sf=lambda x:slew(x)[:,None]
S=n2(90,420)*sf((.09+.30*k**2*(.5+.5*near))*gust)+n2(420,1500)*sf(.20*k**2*(1-.8*slow)*near*gust)
ground=(1-air)*near*np.minimum(1,k*1.4)*np.minimum(1,sl);S+=n2(1900,6500)*sf(ground*np.minimum(.42,.05+np.abs(ed)*.22+np.minimum(1,np.abs(sk)*1.5+br)*.36))+n2(120,500)*sf(ground*.16)
bus['sfx'][:N]+=S*2.3
def whoosh(t,g=.3,d=.7):u=T(d)/d;x=np.stack([flt(noise(d),'band',[350,3800]) for _ in'ab'],1)*(np.exp(-((u-.55)/.17)**2))[:,None];add('sfx',t-.55*d,x,g)
def thump(t,g=.8):add('sfx',t,sweep(130,52,20,.5)*np.exp(-T(.5)*9),g);add('sfx',t,flt(noise(.6),'band',[700,5000])*np.exp(-T(.6)*8),g*.35)
t0=0
for s in meta:
    f=s['f'];ts=[x[0] for x in f];d=[x[6] for x in f];i=int(np.argmin(d))
    if s['id'] in('gate','front','land','push','double') and 2<i<len(f)-1:whoosh(t0+i/24,.45)
    for tt,kind,vn in s['ev']:
        if ts[0]<=tt<=ts[-1]:
            q=t0+float(np.interp(tt,ts,np.arange(len(ts))))/24
            if kind=='land':thump(q,.9)
            if kind=='crash':thump(q,1.);[thump(q+x,.45) for x in(.34,.62,1.05)]
    t0+=s['dur']
for t in(10,14,15.5,17.5,19,21,22.5,33,34.5,35.5,37.5,38.5,40,41,43):whoosh(t,.14,.4)
add('sfx',46.35,flt(noise(.25),'band',[1200,5200])*np.exp(-T(.25)*22),.20)      # the ticket drops in
# --- mix
M=N+SR*4;t=np.arange(M)/SR;duck=np.ones(M)
for q in KICKS:
    i=int(q*SR);n=int(.32*SR);duck[i:i+n]=np.minimum(duck[i:i+n],1-.62*np.exp(-np.arange(n)/SR/.10))
for b in('bass','pad','lead'):bus[b]*=(duck if b!='lead' else .5+.5*duck)[:,None]
for b,g in(('drum',.50),('bass',1.15),('pad',2.1),('lead',3.0),('fx',1.5)):bus[b]*=g
ir=np.stack([noise(2.8)*np.exp(-T(2.8)*2.3) for _ in'ab'],1);ir=flt(flt(ir,'low',5200),'high',220);ir/=np.sqrt((ir**2).sum(0))
wet=sum(bus[b]*g for b,g in(('pad',.35),('lead',.6),('drum',.16),('fx',.35),('sfx',.05)));rev=np.stack([fftconvolve(wet[:,c],ir[:,c])[:M] for c in(0,1)],1)
stems={b:flt(x,'high',28) for b,x in bus.items()};mix=sum(stems.values())+.55*rev;mix=mix[:N]*np.interp(np.arange(N)/SR,[0,8,11.9,12,25.9,26.3,31.9,32],[.62,.55,.72,1,1,.62,.8,1])[:,None];mix=np.tanh(mix*1.05);fo=np.clip((LEN-np.arange(N)/SR)/1.3,0,1)[:,None];mix*=fo;mix[:480]*=np.linspace(0,1,480)[:,None];mix/=np.abs(mix).max()/.95
wavfile.write('trailer/out/mix.wav',SR,(mix*32767).astype(np.int16))
rms=lambda x:round(20*np.log10(np.sqrt((x**2).mean())+1e-9),1)
for a,b in((0,4),(4,8),(8,12),(12,24),(24,26),(26,32),(32,44),(44,46),(46,50)):i,j=int(a*SR),int(b*SR);print(f'{a:>2}-{b:<2} mix {rms(mix[i:j]):>6}  '+'  '.join(f'{k} {rms(x[i:j])}' for k,x in stems.items()))
