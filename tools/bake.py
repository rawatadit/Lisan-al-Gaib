# Bakes the tileable surface maps. RG = normal slope, B = height or cavity.
import numpy as np, sys, os
from PIL import Image
out=sys.argv[1]; N=1024; R=np.random.default_rng(7)
fy=np.fft.fftfreq(N)*N; fx=np.fft.fftfreq(N)*N; FX,FY=np.meshgrid(fx,fy); F=np.hypot(FX,FY); F[0,0]=1
def norm(a): a=a-a.min(); return a/a.max()
def std(a): return (a-a.mean())/a.std()
def spec(w): return std(np.fft.ifft2(np.fft.fft2(R.standard_normal((N,N)))*w).real)
def fbm(lo,p,hi=512): return spec((F>=lo)*(F<=hi)*F**(-p))
def blur(a,s): return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*(np.pi*s*F/N)**2)).real
def grad(h,k): return (np.roll(h,-1,1)-np.roll(h,1,1))*k,(np.roll(h,-1,0)-np.roll(h,1,0))*k
def save(name,h,k,b,q=90):
    gx,gy=grad(h,k); im=np.stack([np.clip(.5+gx*.5,0,1),np.clip(.5+gy*.5,0,1),np.clip(b,0,1)],2)
    Image.fromarray((im*255).astype('uint8')).save(f'{out}/{name}.jpg',quality=q,subsampling=0); print(name,os.path.getsize(f'{out}/{name}.jpg')//1024,'KB',abs(gx).mean().round(3))
def warp(a,dx,dy):
    y,x=np.mgrid[0:N,0:N].astype(float); x=(x+dx)%N; y=(y+dy)%N; i=x.astype(int); j=y.astype(int); f=x-i; g=y-j; i2=(i+1)%N; j2=(j+1)%N
    return (a[j,i]*(1-f)+a[j,i2]*f)*(1-g)+(a[j2,i]*(1-f)+a[j2,i2]*f)*g
def cells(n):
    p=R.random((n,2))*N; y,x=np.mgrid[0:N,0:N]; a=np.full((N,N),1e9); b=a.copy()
    for px,py in p:
        d=np.hypot((x-px+N/2)%N-N/2,(y-py+N/2)%N-N/2); b=np.where(d<a,a,np.minimum(b,d)); a=np.minimum(a,d)
    return a,b
# wind ripples: band-limited noise gives real forks and dead ends in the crests
z=np.fft.ifft2(np.fft.fft2(R.standard_normal((N,N)))*np.exp(-((FY-34)/5.5)**2-(FX/7.5)**2)); ph=(np.angle(z)/(2*np.pi))%1; am=np.clip(np.abs(z)/np.abs(z).mean(),.25,1.3)
rip=np.where(ph<.66,np.sin(ph/.66*np.pi/2)**1.6,np.cos((ph-.66)/.34*np.pi/2)**1.3)*am; rip=blur(rip,1.7); save('ripple',rip+fbm(60,.6)*.012,2.6,norm(rip)*.7+.3*norm(fbm(2,1.4)))
g=spec((F>90)*np.exp(-(F/330)**2)); g2=spec(np.exp(-((F-46)/22)**2)); save('grain',g*.5+g2*.5,.42,.5+.14*g+.07*fbm(3,1.2),86)
# sandstone: warped ledges, cracks, pits
w1,w2=fbm(2,1.7)*26,fbm(2,1.7)*26; a,b=cells(46); cr=warp(b-a,w1,w2); cr=np.clip(cr/9,0,1)**.6; a2,b2=cells(420); c2=np.clip(warp(b2-a2,w2,w1)/5,0,1)**.7
f=fbm(3,1.75); rid=1-np.abs(fbm(4,1.6)); h=f*.5+rid*.35+cr*.7+c2*.2+fbm(50,1.0)*.09; h=blur(h,.7); cav=np.clip(.55+.34*std(h-blur(h,16)),0,1)*(.45+.55*cr); save('rock',h,2.0,cav)
# hide: long folds crossed by pebbled scales
y,x=np.mgrid[0:N,0:N]; p1=std(blur(R.standard_normal((N,N)),1)); fold=spec(np.exp(-((np.abs(FY)-15)/7)**2-(FX/5)**2)); fold=1-np.abs(np.tanh(fold*.9)); fold=warp(fold,fbm(3,1.8)*7,fbm(3,1.8)*7)
a,b=cells(1500); sc=np.clip(warp(b-a,fbm(6,1.5)*5,fbm(6,1.5)*5)/8,0,1)**.55; h=-fold**2*1.5+sc*.55+fbm(20,1.2)*.13; h=blur(h,.8); save('hide',h,1.7,np.clip(.62+.3*std(h-blur(h,12)),0,1))
# dust puff: RG lit normal, B density
M=512; s=np.linspace(-1,1,M); X,Y=np.meshgrid(s,s); r=np.hypot(X,Y); n=blur(fbm(3,1.55),2); n=n[:M,:M]; n2=blur(fbm(5,1.4),1.5)[M:,M:]
d=np.clip(1.12-r*1.18+n*.17,0,1); d=d*d*(3-2*d)*np.clip(1-(r/.97)**6,0,1); hh=np.exp(-r*r*2.2)*.9+blur(np.tile(n*.1+n2*.03,(2,2)),7)[:M,:M]; gy,gx=np.gradient(hh); im=np.stack([.5-gx*M/6,.5+gy*M/6,np.clip(d*(.8+.18*n2),0,1)],2)
Image.fromarray((np.clip(im,0,1)*255).astype('uint8')).save(f'{out}/puff.jpg',quality=90,subsampling=0)
