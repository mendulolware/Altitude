"""Turns the logo sheet into the vector files beside it: python docs/brand/trace.py <sheet.png>"""
import sys,os,json;import numpy as np;from PIL import Image
D=os.path.dirname(os.path.abspath(__file__));L=np.asarray(Image.open(sys.argv[1]).convert('L'),float);Y,I='#ffc60a','#14130f'
def rdp(p,tol):
    if len(p)<3:return p
    a,b=p[0],p[-1];d=b-a;n=np.hypot(*d);v=p-a;e=np.abs(d[0]*v[:,1]-d[1]*v[:,0])/n if n>1e-9 else np.hypot(*v.T);i=int(e.argmax())
    return np.array([a,b]) if e[i]<=tol else np.concatenate([rdp(p[:i+1],tol)[:-1],rdp(p[i:],tol)])
def trace(x0,y0,x1,y1,tol):
    """Closed outlines at the half-way tone, to a fraction of a pixel (marching squares)."""
    a=L[y0:y1,x0:x1];a=np.pad(a,1,constant_values=a[2,2]);t=(a.min()+a.max())/2;nxt={};s=a<t;f=lambda p,q:(t-p)/(q-p);H,W=a.shape
    for y,x in zip(*np.nonzero((s[:-1,:-1]!=s[1:,1:])|(s[:-1,1:]!=s[1:,:-1])|(s[:-1,:-1]!=s[:-1,1:]))):
        c=[(y,x),(y,x+1),(y+1,x+1),(y+1,x)];z=[s[q] for q in c];cr=[]
        for k in range(4):
            if z[k]!=z[(k+1)%4]:p,q=c[k],c[(k+1)%4];u=f(a[p],a[q]);cr.append((z[k],tuple(sorted((p,q))),(p[1]+(q[1]-p[1])*u,p[0]+(q[0]-p[0])*u)))
        for k,(inside,key,pt) in enumerate(cr):
            if inside:j=cr[(k-1)%len(cr)];nxt[key]=(j[1],pt)
    out=[]
    while nxt:
        k0=k=next(iter(nxt));p=[]
        while k in nxt:k2,pt=nxt.pop(k);p.append(pt);k=k2
        assert k==k0,'open outline';p=np.array(p)-1+[x0,y0]
        if len(p)>8:h=len(p)//2;out.append(np.concatenate([rdp(p[:h+1],tol)[:-1],rdp(np.concatenate([p[h:],p[:1]]),tol)[:-1]]))
    return out
def svg(cs,pad,fill,bg=None,rx=0,square=False):
    p=np.concatenate(cs);mn=p.min(0);s=p.max(0)-mn;V=s+2*pad;V=np.array([V.max()]*2) if square else V;o=(V-s)/2-mn
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {V[0]:.1f} {V[1]:.1f}">'+(f'<rect width="100%" height="100%" rx="{rx*V[0]:.1f}" fill="{bg}"/>' if bg else '')+f'<path fill="{fill}" fill-rule="evenodd" d="'+''.join('M'+'L'.join('%.1f %.1f'%tuple(q+o) for q in c)+'Z' for c in cs)+'"/></svg>\n'
Image.open(sys.argv[1]).convert('RGB').crop((267,0,1341,500)).save(D+'/logo.png')
mark,word,small=trace(300,40,760,470,.12),trace(800,30,1310,475,.12),trace(1244,698,1344,802,.08)
for n,s in dict(mark=svg(mark,0,I),logo=svg(mark+word,60,I,Y),logo_dark=svg(mark+word,60,Y,I),icon=svg(small,17,I,Y,.2,True)).items():open(f'{D}/{n}.svg','w',newline='\n').write(s);print(n,len(s))
assert (len(mark),len(small))==(4,1) or print('outlines',len(mark),len(word),len(small))
