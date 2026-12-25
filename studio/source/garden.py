# The view outside: a soft, out-of-focus garden. Used as a light source in the render and shown behind the glass.
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__)); WORK=HERE+'/work/'; os.makedirs(WORK,exist_ok=True); sys.path.insert(0,HERE)
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, zoom
r=np.random.default_rng(7); H,W=640,1024
y,x=np.mgrid[0:H,0:W].astype(np.float32); y/=H; x/=W
sky=np.stack([0.80+0.16*y,0.88+0.09*y,0.95+0.0*y],-1)
im=sky.copy()
def noise(s,seed):
    n=G(np.random.default_rng(seed).standard_normal((H,W)).astype(np.float32),s,mode='wrap'); return n/n.std()
def layer(base,amp,col,var,blur,seed,scale):
    global im
    prof=base+amp*(noise(scale,seed)[H//2]*0.5)[None,:]+0.018*noise(9,seed+1)
    m=G(1/(1+np.exp(-(y-prof)*60)),blur)[...,None]
    c=np.array(col,np.float32)*(1+var*(0.6*noise(16,seed+2)+0.4*noise(6,seed+3))[...,None])
    c=np.stack([G(c[...,k],blur) for k in range(3)],-1); im[:]=im*(1-m)+np.clip(c,0,1)*m
layer(.46,.05,(.62,.74,.66),.05,9,10,60)
layer(.52,.09,(.56,.66,.50),.13,7,20,38)
layer(.62,.07,(.42,.52,.36),.20,6,30,30)
layer(.80,.02,(.62,.69,.50),.08,8,40,80)
# trunk and sunlit highlights
hi=np.zeros((H,W),np.float32)
for _ in range(70):
    px,py,rad=r.uniform(0,W),r.uniform(.42,.78)*H,r.uniform(3,9); hi+=r.uniform(.03,.09)*(((x*W-px)**2+(y*H-py)**2)<rad*rad)
im+=G(hi,2.2)[...,None]*np.array([1,1,.72])
Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).save(WORK+'garden.png')
