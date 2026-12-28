# Draws the leather grain used on the covers (seamless tile).
import numpy as np
from PIL import Image
r=np.random.default_rng(7); N=384; P=2300; pts=r.random((P,2))*N
yy,xx=np.mgrid[0:N,0:N]; q=np.stack([xx.ravel(),yy.ravel()],1).astype('f4')
d1=np.full(N*N,1e9,'f4'); d2=d1.copy()
for s in range(0,P,100):
    d=np.abs(q[:,None]-pts[None,s:s+100].astype('f4')); d=np.minimum(d,N-d); d=np.sort((d**2).sum(2),1)
    a=np.concatenate([np.stack([d1,d2],1),d[:,:2]],1); a.sort(1); d1,d2=a[:,0],a[:,1]
edge=(np.sqrt(d2)-np.sqrt(d1)).reshape(N,N); h=1-np.exp(-edge/1.5)
def blur(a):
    for ax in(0,1): a=(np.roll(a,1,ax)+2*a+np.roll(a,-1,ax))/4
    return a
h=blur(blur(h)); g=(np.roll(h,1,0)-np.roll(h,-1,0))*.8+(np.roll(h,1,1)-np.roll(h,-1,1))*.6
v=128+g*-85+(h-h.mean())*26
Image.fromarray(np.clip(v,0,255).astype('u1')).quantize(24).save('src/leather.png',optimize=True)
