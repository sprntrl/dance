# Cleans the baked light and writes the web pictures.
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__)); WORK=HERE+'/work/'; os.makedirs(WORK,exist_ok=True); sys.path.insert(0,HERE)
import numpy as np
from PIL import Image; from scipy.ndimage import distance_transform_edt; from tone import curve; import pyoidn
D,OUT=WORK,os.path.dirname(HERE)+'/'
if len(sys.argv)>1: D=sys.argv[1]+'/'
L=lambda n: np.load(D+n+'.npy').astype(np.float32)[...,:3].copy(order='C')
def dn(c,**k):
    return pyoidn.denoise(np.ascontiguousarray(c,np.float32),hdr=True,**k)
def fill(a,empty): # unused pixels take the nearest real colour, so no dark lines creep in at the edges when the picture is shrunk
    i=distance_transform_edt(empty,return_distances=False,return_indices=True); return a[i[0],i[1]]
def up(a): # 1024 -> 2048
    return np.stack([np.asarray(Image.fromarray(np.ascontiguousarray(a[...,k])).resize((2048,2048),Image.BICUBIC)) for k in range(3)],-1)
def save(a,n,q): 
    im=Image.fromarray((np.clip(curve(a),0,1)*255+.5).astype(np.uint8)); im.save(OUT+n+'.webp',quality=q,method=6); print(n,os.path.getsize(OUT+n+'.webp')//1024,'KB'); return im
def light(n): a=L(n); return up(dn(fill(a,a.max(-1)<.004)))
save(L('floor_col')*light('floor_light')+up(dn(L('floor_gloss'))),'floor',90)
from scipy.ndimage import gaussian_filter
sh=L('shell_col')*gaussian_filter(light('shell_light'),(2.5,2.5,0)) # smooth plaster, no speckle
g=np.asarray(Image.open(WORK+'garden.png').resize((1022,990),Image.LANCZOS)).astype(np.float32)/255; g=np.where(g<=.04045,g/12.92,((g+.055)/1.055)**2.4)*2.1
sh[2:992,1020:2042]=g[:, :1022]          # the garden sits in the free corner of the wall picture
empty=sh.max(-1)<.03; empty[1000:,1016:]=False; save(fill(sh,empty),'walls',90)
t=(dn(L('props_all'),albedo=L('props_col'),normal=L('props_nor')*2-1)); save(fill(t,t.max(-1)<.012),'things',90)
e=np.load(D+'env.npy')[...,:3]; e=np.roll(dn(e),-128,axis=1); im=Image.fromarray((np.clip(curve(e),0,1)*255+.5).astype(np.uint8)); im.save(OUT+'light.webp',quality=88); print('env',os.path.getsize(OUT+'light.webp')//1024,'KB')
# model: positions and picture coordinates only, with the garden's coordinates moved to its corner
import json,struct
b=open(D+'studio.glb','rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); bn=bytearray(b[28+jl:])
print([ (n['name'],n.get('mesh'),{k:v for k,v in n.items() if k not in('name','mesh')}) for n in j['nodes']])
gm=next(j['meshes'][n['mesh']] for n in j['nodes'] if n['name']=='garden'); a=j['accessors'][gm['primitives'][0]['attributes']['TEXCOORD_0']]; o=j['bufferViews'][a['bufferView']].get('byteOffset',0)+a.get('byteOffset',0)
uv=np.frombuffer(bn,np.float32,a['count']*2,o).reshape(-1,2).copy(); uv[:,0]=(1022+uv[:,0]*1018)/2048; uv[:,1]=(4+uv[:,1]*986)/2048; bn[o:o+uv.nbytes]=uv.tobytes()
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); body=struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bn),0x004E4942)+bytes(bn)
open(OUT+'studio.glb','wb').write(b'glTF'+struct.pack('<II',2,12+len(body))+body); print('glb',(12+len(body))//1024,'KB')
