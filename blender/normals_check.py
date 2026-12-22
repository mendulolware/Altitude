"""Every baked normal map must vary and face outwards: a constant one means a broken bake. python normals_check.py"""
import os;import numpy as np;from PIL import Image
for f in('br_n','imp0n','imp1n','imp2n'):
    a=np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','shots',f+'.png')).convert('RGBA'),float)/255;m=a[...,3]>.9;c=a[m][:,:3];w=a.shape[1]//2;print(f,c.mean(0).round(2),c.std(0).round(2));assert c.std(0).min()>.05 and c[:,2].mean()>.55,f
    if f!='br_n':assert a[:,:w][m[:,:w]][:,0].mean()<a[:,w:][m[:,w:]][:,0].mean()-.1,f
