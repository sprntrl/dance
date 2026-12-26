"""python masks.py WORK OUT anna maya ...   (pip install pillow numpy)
WORK: what extract.js wrote, plus people/*.glb. OUT: people/hero. Look at each png afterwards: skin red, hair green on the left half,
bare skin red, top green, trousers blue on the right. `bare` below lists people with bare arms or neckline, `maya` has a hair band."""
import numpy as np,json,os,sys,io,struct
from itertools import chain
from PIL import Image,ImageFilter
WORK,OUT,P=sys.argv[1],sys.argv[2],sys.argv[3:]
def texture(n,name):
    d=open(f'{WORK}/people/{n}.glb','rb').read();k=struct.unpack('<I',d[12:16])[0];j=json.loads(d[20:20+k]);v=j['bufferViews'][next(i for i in j['images'] if i['name']==name)['bufferView']];o=28+k+v.get('byteOffset',0)
    return Image.open(io.BytesIO(d[o:o+v['byteLength']]))
def lab(a):
    a=a/255.;a=np.where(a>.04045,((a+.055)/1.055)**2.4,a/12.92)
    x=a@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1,1.089])
    f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116);return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
m=json.load(open(f'{WORK}/map.json'))
def blur(a,r):return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)))/255.
for n in P:
    im=texture(n,'head_color').convert('RGB').resize((512,512),Image.LANCZOS);L=lab(np.asarray(im).astype(float));Lb=lab(np.asarray(im.filter(ImageFilter.GaussianBlur(2))).astype(float))
    H=m[n]['hits'];pts=np.array([[H[i][0]*512,H[i][1]*512] for i in [50,280,205,425,117,346,151,200] if H[i]]).astype(int)
    sk=np.concatenate([Lb[y-5:y+5,x-5:x+5].reshape(-1,3) for x,y in pts]);ms=np.median(sk,0)
    # hair seed: top of the two scalp lobes
    hs=np.concatenate([Lb[90:150,25:60].reshape(-1,3),Lb[90:150,452:487].reshape(-1,3)]) if n!='george' else np.concatenate([Lb[90:150,60:110].reshape(-1,3),Lb[90:150,400:450].reshape(-1,3)])
    hm=np.median(hs,0);W=np.array([1,1.4,1.2]);ds=np.sqrt((((Lb-ms)*W)**2).sum(-1));dh=np.sqrt((((Lb-hm)*W)**2).sum(-1))
    print(n,'skin',ms.round(),'hair',hm.round())
    hair=(dh<ds).astype(float)
    np.save(f'{WORK}/h_{n}.npy',hair)
from collections import deque
def big(mask):
    # largest 4-connected component, holes filled
    def comps(mk):
        lab_=np.zeros(mk.shape,int);n=0;best=(0,0);
        for y0,x0 in zip(*np.nonzero(mk)):
            if lab_[y0,x0]:continue
            n+=1;q=deque([(y0,x0)]);lab_[y0,x0]=n;c=0
            while q:
                y,x=q.popleft();c+=1
                for a,b in((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                    if 0<=a<mk.shape[0] and 0<=b<mk.shape[1] and mk[a,b] and not lab_[a,b]:lab_[a,b]=n;q.append((a,b))
            best=max(best,(c,n))
        return lab_,best[1]
    l,k=comps(mask);m1=l==k;l,k=comps(~m1);sz=np.bincount(l.ravel());sz[0]=0;return m1|((sz<4000)[l]&~m1)
def small(a): return Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)).resize((256,256),Image.BOX)
faces={}
for n in P:
    im=texture(n,'head_color').convert('RGB').resize((512,512),Image.LANCZOS);A=np.asarray(im).astype(float)
    skin=big(np.load(f'{WORK}/h_{n}.npy')<.5)
    island=A.sum(-1)>24;hair=~skin; hair[307:,:180]=False
    if n=='maya': hair[:45]&=(lab(A)[:45,:,2]<30)
    bi=texture(n,'body_color').convert('RGB').resize((512,512),Image.LANCZOS);B=lab(np.asarray(bi.filter(ImageFilter.GaussianBlur(1.5))).astype(float))
    r=np.asarray(Image.open(f'{WORK}/reg_{n}.png').convert('RGBA')).astype(int);on=r[...,3]>100;R,G,Bl=r[...,0]>128,r[...,1]>128,r[...,2]>128
    hand=on&R&~G&~Bl;arm=on&R&Bl;torso=on&G&~R;leg=on&Bl&~R
    # bare skin on arms and neckline: compare with the bare arm colour (or the hand where sleeves are long)
    bare={'anna':1,'maya':1,'coach':1}.get(n,0)
    ref=np.median(B[arm&(np.abs(B[...,1]-14)<14)&(B[...,2]>12)&(B[...,0]>45)] if bare else B[hand],0)
    near=np.sqrt((((B-ref)*np.array([.45,1.3,1]))**2).sum(-1))<(17 if bare else 0)
    sk=hand|((arm|torso)&near);top=(arm|torso)&~sk
    grow=np.asarray(Image.fromarray((hair*255).astype('uint8')).filter(ImageFilter.MaxFilter(9)))>0;grow[307:,:180]=False
    if n=='maya': grow&=(hair|skin)
    H=[small(skin),small(blur(grow.astype(float),2.5)),small(skin*0)];Y=[small(sk),small(top),small(leg)]
    o=Image.new('RGB',(512,256));o.paste(Image.merge('RGB',H),(0,0));o.paste(Image.merge('RGB',Y),(256,0));o.quantize(64).save(f'{OUT}/{n}.png',optimize=True)
    # landmarks -> texture and head positions, repairing the ones that hit an eyeball, hair or glasses
    h=m[n]['hits'];Lm=np.array(m[n]['L'])[:,:2]
    cx=.5;ok=np.array([bool(v) and .2<v[0]<.8 and v[1]<.62 for v in h])
    V=np.array([v if v else [0]*5 for v in h])
    ok[468:]=False
    def pred(i,use):
        d=((Lm[use]-Lm[i])**2).sum(1);k=np.argsort(d)[:14];u=use[k];w=1/(d[k]+1e-5);X=np.c_[Lm[u],np.ones(len(u))];S=np.sqrt(w)[:,None]
        return np.array([Lm[i][0],Lm[i][1],1])@np.linalg.lstsq(X*S,V[u]*S,rcond=None)[0]
    for _ in range(2):
        for i in np.nonzero(ok)[0]:
            use=np.array([j for j in np.nonzero(ok)[0] if j!=i]);e=pred(i,use)
            if np.hypot(*(e[:2]-V[i][:2]))>.02: ok[i]=False
    use=np.nonzero(ok)[0];W=V.copy()
    for i in range(478):
        if not ok[i]:W[i]=pred(i,use)
    print(n,'repaired',int((~ok).sum())-10,'bare ref',ref.round())
    faces[n]={'uv':[round(float(x),4) for x in W[:,:2].ravel()],'at':[round(float(x)*1000,1) for x in W[:,2:5].ravel()]}
t=m['tess'];tri=[]
for i in range(0,len(t),3): tri.append([t[i][0],t[i+1][0],t[i+2][0]])
json.dump({'tri':list(chain(*tri)),'faces':faces},open(f'{OUT}/faces.json','w'),separators=(',',':'))
