# Builds the therapy dance studio in Blender. Metres; Blender (x, y, z) = three.js (x, -z, y).
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__)); WORK=HERE+'/work/'; sys.path.insert(0,HERE)
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
random.seed(4)
W,BACK,FRONT,H=5.2,3.0,-8.0,3.4
G={'floor':[],'shell':[],'props':[],'none':[]}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for g in G.values(): g.clear()
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.world=bpy.data.worlds.new('w')
    s.view_settings.view_transform='Standard' if 'Standard' in str(s.view_settings.view_transform) else s.view_settings.view_transform
    return s
def lin(h): 
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return [(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in c]+[1]
M={}
def mat(name,col,rough=.7,var=0,scale=(3,3,3),bump=0,bscale=60,spec=.4,grain=False,emit=0,transl=0,metal=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n,l=m.node_tree.nodes,m.node_tree.links; p=next(q for q in n if q.type=='BSDF_PRINCIPLED')
    c=lin(col); p.inputs['Base Color'].default_value=c; p.inputs['Roughness'].default_value=rough; p.inputs['Specular IOR Level'].default_value=spec; p.inputs['Metallic'].default_value=metal
    if emit: p.inputs['Emission Color'].default_value=c; p.inputs['Emission Strength'].default_value=emit
    if var or bump:
        tc=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=scale; l.new(tc.outputs['Object'],mp.inputs['Vector'])
    if var:
        nz=n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1; nz.inputs['Detail'].default_value=8 if grain else 4; nz.inputs['Roughness'].default_value=.65; l.new(mp.outputs[0],nz.inputs['Vector'])
        r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.72
        r.color_ramp.elements[0].color=[v*(1-var) for v in c[:3]]+[1]; r.color_ramp.elements[1].color=[min(1,v*(1+var)) for v in c[:3]]+[1]
        l.new(nz.outputs['Fac'] if 'Fac' in nz.outputs else nz.outputs[0],r.inputs[0]); l.new(r.outputs[0],p.inputs['Base Color'])
    if bump:
        b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.004
        nb=n.new('ShaderNodeTexNoise'); nb.inputs['Scale'].default_value=bscale; nb.inputs['Detail'].default_value=5; l.new(tc.outputs['Object'],nb.inputs['Vector']); l.new(nb.outputs[0],b.inputs['Height']); l.new(b.outputs[0],p.inputs['Normal'])
    if transl:
        t=n.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value=c; mx=n.new('ShaderNodeMixShader'); mx.inputs[0].default_value=transl
        out=next(q for q in n if q.type=='OUTPUT_MATERIAL'); l.new(p.outputs[0],mx.inputs[1]); l.new(t.outputs[0],mx.inputs[2]); l.new(mx.outputs[0],out.inputs['Surface'])
    M[name]=m; return m
def floor_mat():
    m=bpy.data.materials.new('oakfloor'); m.use_nodes=True; n,l=m.node_tree.nodes,m.node_tree.links; p=next(q for q in n if q.type=='BSDF_PRINCIPLED')
    tc=n.new('ShaderNodeTexCoord'); sw=n.new('ShaderNodeMapping'); sw.inputs['Rotation'].default_value=(0,0,math.pi/2); 
    s0=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'],s0.inputs[0])
    def mth(op,a,b): 
        q=n.new('ShaderNodeMath'); q.operation=op
        for i,v in enumerate((a,b)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[i].default_value=v
            else: l.new(v,q.inputs[i])
        return q.outputs[0]
    row=mth('FLOOR',mth('DIVIDE',s0.outputs[0],.13),None); wn=n.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions='1D'; l.new(row,wn.inputs['W'])
    c0=n.new('ShaderNodeCombineXYZ'); l.new(s0.outputs[0],c0.inputs[0]); l.new(mth('ADD',s0.outputs[1],mth('MULTIPLY',wn.outputs[0],1.5)),c0.inputs[1]); l.new(c0.outputs[0],sw.inputs[0])
    br=n.new('ShaderNodeTexBrick'); 
    for k,v in {'Scale':1,'Brick Width':1.5,'Row Height':.13,'Mortar Size':.0016,'Mortar Smooth':.6,'Bias':0}.items(): br.inputs[k].default_value=v
    br.offset=0; br.offset_frequency=2; br.inputs['Color1'].default_value=(0,0,0,1); br.inputs['Color2'].default_value=(1,1,1,1); br.inputs['Mortar'].default_value=(.5,.5,.5,1); l.new(sw.outputs[0],br.inputs['Vector'])
    # every plank gets its own piece of grain
    sep=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'],sep.inputs[0])
    rnd=n.new('ShaderNodeMath'); rnd.operation='MULTIPLY'; rnd.inputs[1].default_value=37; bw=n.new('ShaderNodeRGBToBW'); l.new(br.outputs['Color'],bw.inputs[0]); l.new(bw.outputs[0],rnd.inputs[0])
    cb=n.new('ShaderNodeCombineXYZ'); sx=n.new('ShaderNodeMath'); sx.operation='MULTIPLY'; sx.inputs[1].default_value=40; l.new(sep.outputs[0],sx.inputs[0]); sy=n.new('ShaderNodeMath'); sy.operation='MULTIPLY'; sy.inputs[1].default_value=1.5; l.new(sep.outputs[1],sy.inputs[0])
    l.new(sx.outputs[0],cb.inputs[0]); l.new(sy.outputs[0],cb.inputs[1]); l.new(rnd.outputs[0],cb.inputs[2])
    g1=n.new('ShaderNodeTexNoise'); g1.inputs['Scale'].default_value=1; g1.inputs['Detail'].default_value=9; g1.inputs['Roughness'].default_value=.68; g1.inputs['Distortion'].default_value=.5; l.new(cb.outputs[0],g1.inputs['Vector'])
    ramp=n.new('ShaderNodeValToRGB'); e=ramp.color_ramp.elements; e[0].position=.28; e[0].color=lin('#ae8d66'); e[1].position=.70; e[1].color=lin('#d1b68f'); k=e.new(.48); k.color=lin('#c4a27a'); l.new(g1.outputs[0],ramp.inputs[0])
    hsv=n.new('ShaderNodeHueSaturation'); vr=n.new('ShaderNodeMapRange'); vr.inputs['To Min'].default_value=.88; vr.inputs['To Max'].default_value=1.08; l.new(bw.outputs[0],vr.inputs[0]); l.new(vr.outputs[0],hsv.inputs['Value']); hsv.inputs['Saturation'].default_value=.86; l.new(ramp.outputs[0],hsv.inputs['Color'])
    gap=n.new('ShaderNodeMix'); gap.data_type='RGBA'; a=[i for i in gap.inputs if i.type=='RGBA']; o=[i for i in gap.outputs if i.type=='RGBA'][0]
    l.new(br.outputs['Fac'],gap.inputs[0]); l.new(hsv.outputs[0],a[0]); a[1].default_value=lin('#8a6238'); l.new(o,p.inputs['Base Color'])
    rr=n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value=.24; rr.inputs['To Max'].default_value=.42; l.new(g1.outputs[0],rr.inputs[0]); l.new(rr.outputs[0],p.inputs['Roughness']); p.inputs['Specular IOR Level'].default_value=.5
    M['floor']=m
def mats():
    floor_mat()
    mat('wall','#ebe4d9',.92,.025,(1.2,1.2,1.2),.35,70,.2); mat('ceil','#f3eee6',.95,0,spec=.1); mat('white','#f3ede2',.45,0,spec=.4)
    mat('oak','#cda372',.42,.17,(30,30,2),grain=True); mat('oakx','#cda372',.42,.17,(2,30,30),grain=True); mat('oaky','#cda372',.42,.17,(30,2,30),grain=True)
    mat('walnut','#6d4a30',.28,.22,(2.5,34,34),grain=True,spec=.5); mat('walnutz','#6d4a30',.28,.22,(34,34,2.5),grain=True,spec=.5)
    mat('iron','#3b3834',.45,metal=.6); mat('brass','#b08a4a',.3,metal=1); mat('ivory','#f4efe2',.25); mat('black','#1d1b1a',.25)
    mat('linen','#f1ebdf',.95,.03,(90,90,90),transl=.45,spec=0); mat('leaf','#466f3a',.42,.28,(5,5,5),transl=.22); mat('leaf2','#6b9150',.45,.2,(6,6,6),transl=.25); mat('bark','#7b6147',.9,.2,(20,20,4)); mat('soil','#3f3128',1,.3,(40,40,40))
    mat('clay','#c98a63',.8,.06,(7,7,7)); mat('stone','#e4dccd',.6,.05,(12,12,12)); mat('basket','#b98f5f',.9,.3,(6,6,120),1,90)
    mat('sage','#8fae9b',.55); mat('ballO','#dc9a6c',.5); mat('ballT','#5b9088',.5); mat('matS','#93b5a9',.9,.03,(60,60,60)); mat('matR','#dba489',.9,.03,(60,60,60)); mat('matB','#a3afbd',.9,.03,(60,60,60)); mat('wool','#ddd0b8',1,.12,(60,60,60),.8,150,0); mat('woolR','#c0805f',1,.12,(60,60,60),.8,150,0); mat('woolT','#7d9f97',1,.12,(60,60,60),.8,150,0)
    mat('lamp','#fff6e8',.5,emit=5); mat('door','#d8b487',.4,.12,(26,26,1.6),grain=True); mat('plastic','#f2efe8',.4)
def add(bm,name,m,grp,loc=(0,0,0),smooth=False):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(M[m]); o=bpy.data.objects.new(name,me); o.location=loc; bpy.context.scene.collection.objects.link(o); G[grp].append(o)
    if smooth: 
        for p in me.polygons: p.use_smooth=True
    return o
def box(m,sx,sy,sz,x,y,z,grp='props',bev=.006,rot=None):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(sx,sy,sz),verts=bm.verts)
    b=min(bev,sx*.3,sy*.3,sz*.3)
    if b>.0015: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=b,segments=2,profile=.7,affect='EDGES')
    if rot: bmesh.ops.rotate(bm,verts=bm.verts,matrix=rot)
    return add(bm,m,m,grp,(x,y,z))
def cyl(m,r,a,b,grp='props',seg=16,r2=None,caps=True):
    a,b=Vector(a),Vector(b); d=b-a; bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=caps,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
    bmesh.ops.rotate(bm,verts=bm.verts,matrix=Vector((0,0,1)).rotation_difference(d).to_matrix()); o=add(bm,m,m,grp,(a+b)/2)
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return o
def lathe(m,prof,x,y,z,seg=32,grp='props'):
    bm=bmesh.new(); rings=[[bm.verts.new((r*math.cos(t*2*math.pi/seg),r*math.sin(t*2*math.pi/seg),h)) for t in range(seg)] for r,h in prof]
    for a,b in zip(rings,rings[1:]):
        for i in range(seg): bm.faces.new((a[i],a[(i+1)%seg],b[(i+1)%seg],b[i]))
    return add(bm,m,m,grp,(x,y,z),True)
def ball(m,r,x,y,z,seg=32): 
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2,radius=r); return add(bm,m,m,'props',(x,y,z),True)
def roll(m,r,L,x,y,z,axis='y'):  # a rolled mat, its spiral showing at the end
    bm=bmesh.new(); N=90; T=4.2; vs=[]
    for i in range(N+1):
        t=i/N; a=t*T*2*math.pi; q=r*(.16+.84*t); vs.append([bm.verts.new((q*math.cos(a),e*L/2,q*math.sin(a))) for e in (-1,1)])
    fs=[bm.faces.new((vs[i][0],vs[i+1][0],vs[i+1][1],vs[i][1])) for i in range(N)]
    bmesh.ops.solidify(bm,geom=fs,thickness=r*.13)
    if axis=='z': bmesh.ops.rotate(bm,verts=bm.verts,matrix=Matrix.Rotation(math.pi/2,3,'X'))
    return add(bm,m,m,'props',(x,y,z))
HOLES_B=[(-4.15,-2.85),(-2.7,-1.4)]; SILL,HEAD=.86,2.78   # back windows, x range
HOLES_L=[(1.2,-.3),(-.6,-2.1),(-2.4,-3.9)]; SL,HL=.5,2.85   # left windows, y range (three z = -y)
def shell():
    # planar pieces with hand-made UVs, so the light bake uses its pixels where people look
    bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); P=2048
    def quad(pts,uvs):
        f=bm.faces.new([bm.verts.new(p) for p in pts]); 
        for lo,q in zip(f.loops,uvs): lo[uv].uv=(q[0]/P,q[1]/P)
    def wall(holes,z0,z1,u0,u1,to3,ru,rect):  # u along wall
        us=sorted({u0,u1,*[q for h in holes for q in h]}); X=lambda u:rect[0]+(u-u0)/(u1-u0)*(rect[2]-rect[0]); Z=lambda z:rect[1]+z/H*(rect[3]-rect[1])
        for a,b in zip(us,us[1:]):
            inside=any(min(h)<=a+1e-6 and max(h)>=b-1e-6 for h in holes)
            for lo,hi in ([(0,z0),(z1,H)] if inside else [(0,H)]):
                quad([to3(a,lo),to3(b,lo),to3(b,hi),to3(a,hi)],[(X(a),Z(lo)),(X(b),Z(lo)),(X(b),Z(hi)),(X(a),Z(hi))])
    wall(HOLES_B,SILL,HEAD,-W,W,lambda u,z:(u,BACK,z),0,(2,2,2046,664))
    wall([tuple(sorted((-a,-b))) for a,b in HOLES_L],SL,HL,-BACK,-FRONT,lambda u,z:(-W,-u,z),0,(2,672,1230,1042)) # u=-y
    wall([],0,0,FRONT,BACK,lambda u,z:(W,-(u-FRONT)+BACK if False else u,z),0,(1240,672,2046,1042))
    quad([(-W,BACK,H),(W,BACK,H),(W,FRONT,H),(-W,FRONT,H)],[(2,2046),(1010,2046),(1010,1050),(2,1050)])
    o=add(bm,'shell','wall','shell'); o.data.materials.append(M['ceil'])
    # every face must look into the room
    c=Vector((0,-2,1.7))
    bm=bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces:
        if f.normal.dot(c-f.calc_center_median())<0: f.normal_flip()
        if f.normal.z<-.9: f.material_index=1
    bm.to_mesh(o.data); bm.free()
    # floor: more pixels in the middle, where the dancers are
    bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); xs=[(-W,0),(-3,.13),(3,.87),(W,1)]; ys=[(BACK,1),(-3,.17),(FRONT,0)]
    for (x0,u0),(x1,u1) in zip(xs,xs[1:]):
        for (y1,v1),(y0,v0) in zip(ys,ys[1:]):
            f=bm.faces.new([bm.verts.new(p) for p in ((x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0))])
            for lo,q in zip(f.loops,((u0,v0),(u1,v0),(u1,v1),(u0,v1))): lo[uv].uv=q
    add(bm,'floorplane','floor','floor')
    # front wall, only there to bounce light
    bm=bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ((-W,FRONT,0),(W,FRONT,0),(W,FRONT,H),(-W,FRONT,H))]); add(bm,'front','wall','none')
def garden():
    im=bpy.data.images.load(WORK+'garden.png'); m=bpy.data.materials.new('garden'); m.use_nodes=True; n,l=m.node_tree.nodes,m.node_tree.links; n.clear()
    t=n.new('ShaderNodeTexImage'); t.image=im; e=n.new('ShaderNodeEmission'); e.inputs[1].default_value=2.1; o=n.new('ShaderNodeOutputMaterial'); l.new(t.outputs[0],e.inputs[0]); l.new(e.outputs[0],o.inputs[0]); M['garden']=m
    for pts in ([(-9.5,6.5,-1.6),(3,6.5,-1.6),(3,6.5,5.6),(-9.5,6.5,5.6)],[(-9,-9,-1.6),(-9,6,-1.6),(-9,6,5.6),(-9,-9,5.6)]):
        bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); f=bm.faces.new([bm.verts.new(p) for p in pts])
        for lo,q in zip(f.loops,((0,0),(1,0),(1,1),(0,1))): lo[uv].uv=q
        ob=add(bm,'garden','garden','none'); ob.name='garden'; ob['garden']=1; ob.visible_shadow=False; ob.visible_diffuse=False
def window(a,b,z0,z1,side):
    # side 'b': back wall, runs along x. side 'l': left wall, runs along y
    w=abs(b-a); c=(a+b)/2; D=.2
    def bx(m,su,sd,sz,u,d,z,bev=.005):  # d = distance outwards from the wall face (negative = into the room)
        return box(m,su,sd,sz,u,BACK+d,z,bev=bev) if side=='b' else box(m,sd,su,sz,-W-d,u,z,bev=bev)
    ox='oakx' if side=='b' else 'oaky'; h=z1-z0; zc=(z0+z1)/2
    for s in (-1,1): bx('white',.02,D,h,c+s*(w/2+.01),D/2+.003,zc,.001); bx('oak',.06,.07,h,c+s*(w/2-.03),D-.05,zc)
    bx('white',w,D,.02,c,D/2+.003,z1+.01,.001); bx(ox,w+.12,D+.07,.035,c,D/2-.035,z0-.012,.008)
    for z in (z0+.035,z1-.03): bx(ox,w-.121,.066,.06,c,D-.05,z)
    bx('oak',.045,.06,h-.122,c,D-.05,zc-.0025); [bx(ox,w/2-.084,.04,.03,c+q*(w/4+.019-.0375),D-.05,z1-.55) for q in (-1,1)]
def curtain(x0,x1,z0,z1,y,folds):
    bm=bmesh.new(); nu,nz=folds*10,14; g=[]
    for i in range(nu+1):
        t=i/nu; a=t*folds*2*math.pi; r=[]
        for k in range(nz+1):
            v=k/nz; amp=.045*(.55+.45*v)*(1+.35*math.sin(t*9+v*2)); r.append(bm.verts.new((x0+(x1-x0)*t+.012*math.sin(a*2+v),y+amp*math.sin(a+.4*math.sin(v*3+t*5)),z1+(z0-z1)*v)))
        g.append(r)
    for i in range(nu):
        for k in range(nz): bm.faces.new((g[i][k],g[i][k+1],g[i+1][k+1],g[i+1][k]))
    add(bm,'curtain','linen','props',(0,0,0),True)
def leafy(cx,cy,z0,stems,n,size,m='leaf'):
    bm=bmesh.new()
    for i in range(n):
        s=stems[i%len(stems)]; t=.28+.72*((i//len(stems))+random.random()*.6)/(n/len(stems)); t=min(t,1)
        k=min(int(t*(len(s)-1)),len(s)-2); f=t*(len(s)-1)-k; base=Vector(s[k]).lerp(Vector(s[k+1]),f)
        az=i*2.4+random.uniform(-.4,.4); up=random.uniform(.15,.75)*(.5+.7*t); L=size*random.uniform(.75,1.15); wd=L*.62
        d=Vector((math.cos(az)*math.cos(up),math.sin(az)*math.cos(up),math.sin(up))); sd=d.cross(Vector((0,0,1))).normalized(); nn=sd.cross(d); rows=[]
        for q in range(7):
            v=q/6; hw=wd/2*(math.sin(math.pi*min(1,v**.8*.97+.02))**.8)*(1+.25*math.sin(math.pi*v)*v); mid=base+d*(L*(.12+v))-Vector((0,0,1))*L*.45*v*v
            rows.append([bm.verts.new(mid+sd*hw*e+nn*(abs(e)*hw*.32)) for e in (-1,-.5,0,.5,1)])
        for a,b in zip(rows,rows[1:]):
            for q in range(4): bm.faces.new((a[q],a[q+1],b[q+1],b[q]))
    add(bm,'leaves',m,'props',(cx,cy,z0),True)
def furnish():
    # skirting
    box('white',2*W,.018,.11,0,BACK-.009,.055,bev=.004); box('white',.018,11,.11,-W+.009,-2.5,.055,bev=.004); box('white',.018,11,.11,W-.009,-2.5,.055,bev=.004)
    for a,b in HOLES_B: window(a,b,SILL,HEAD,'b')
    for a,b in HOLES_L: window(b,a,SL,HL,'l')
    cyl('iron',.011,(-4.72,BACK-.1,2.98),(-.93,BACK-.1,2.98))
    for x in (-4.72,-.93): ball('iron',.022,x,BACK-.1,2.98,12)
    curtain(-4.66,-4.2,.04,2.97,BACK-.1,6); curtain(-1.42,-.98,.04,2.97,BACK-.1,6)
    # low bench with cubbies under the back windows
    x0,x1,d,top=-4.1,-1.46,.42,.5; y=BACK-.02-d/2
    box('oakx',x1-x0,d,.04,(x0+x1)/2,y,top-.02,bev=.008); box('oakx',x1-x0,d,.03,(x0+x1)/2,y,.075); box('oakx',x1-x0,.012,top-.1,(x0+x1)/2,BACK-.03,.28,bev=0); box('oakx',x1-x0-.06,d-.06,.06,(x0+x1)/2,y+.02,.03,bev=0)
    n=4; cw=(x1-x0)/n
    for i in range(n+1): box('oak',.028,d-.006,top-.1,min(max(x0+i*cw,x0+.014),x1-.014),y,.275)
    cx=lambda i:x0+(i+.5)*cw
    for k,(dx,dz,m) in enumerate([(-.19,.085,'matS'),(0,.085,'matB'),(.19,.085,'matR'),(-.095,.25,'matR'),(.095,.25,'matS')]): roll(m,.082,.36,cx(0)+dx,y,.09+dz)
    for k,m in enumerate(['wool','woolT','wool','woolR','wool']): box(m,.5-.01*(k%2),.34,.062,cx(1)+.004*(k%3),y-.01,.122+k*.065,bev=.026)
    for i in (2,): 
        box('basket',.52,.36,.26,cx(i),y-.01,.225,bev=.03); box('basket',.54,.38,.03,cx(i),y-.01,.35,bev=.012)
    for k,(dx,m) in enumerate([(-.2,'ballO'),(-.03,'ballT'),(.15,'sage')]): ball(m,.085,cx(3)+dx,y-.06,.175,20)
    for k in range(3): cyl(['matB','matS','matB'][k],.055,(cx(3)-.24+k*.13+.1,y+.02,.32),(cx(3)-.24+k*.13+.1,y+.17,.32)) if False else None
    # cushions and a small plant on the bench
    # barre: two oak rails on iron brackets
    for z in (.78,1.06): cyl('oakx',.021,(-.72,BACK-.2,z),(1.52,BACK-.2,z),seg=20)
    for x in (-.45,.4,1.25):
        box('iron',.04,.012,.42,x,BACK-.007,.92,bev=.003)
        for z in (.78,1.06): cyl('iron',.009,(x,BACK,z-.035),(x,BACK-.2,z-.021),seg=10)
    # wall bars, two bays
    X0,bay=1.85,.86
    for i in range(3): box('oak',.036,.12,2.45,X0+i*bay,BACK-.075,1.225,bev=.006)
    for i in range(2):
        for k in range(14):
            fw=.05 if k==13 else 0; z=.2+k*.165; cyl('oakx',.0175,(X0+i*bay+.012,BACK-.09-fw,z),(X0+(i+1)*bay-.012,BACK-.09-fw,z),seg=12)
    ball('ballT',.32,1.42,BACK-.52,.32,40); ball('ballO',.235,.86,BACK-.36,.235,36)
    # upright piano
    px,py=4.33,BACK-.36
    box('walnut',1.46,.30,1.2,px,BACK-.18,.6,bev=.01); box('walnut',1.5,.36,.035,px,BACK-.2,1.215,bev=.01)
    box('walnut',1.46,.30,.07,px,BACK-.48,.62,bev=.008); box('walnut',1.46,.03,.2,px,BACK-.335,.78,bev=.004,rot=Matrix.Rotation(-.18,3,'X')); box('walnut',1.3,.014,.34,px,BACK-.338,1.02,bev=.006)
    for s in (-1,1): box('walnutz',.06,.30,.16,px+s*.7,BACK-.48,.70,bev=.012); box('walnutz',.05,.07,.6,px+s*.69,BACK-.58,.3,bev=.008); box('walnutz',.06,.4,.05,px+s*.69,BACK-.45,.025,bev=.008)
    kw=1.32/52
    for i in range(52): box('ivory',kw-.0014,.15,.018,px-.66+kw*(i+.5),BACK-.545,.667,bev=.0016)
    for i in range(51):
        if i%7 not in (1,4): box('black',.012,.09,.02,px-.66+kw*(i+1),BACK-.51,.683,bev=.0016)
    box('ivory',.2,.004,.27,px-.11,BACK-.365,1.0,bev=0,rot=Matrix.Rotation(-.12,3,'X')); box('ivory',.2,.004,.27,px+.11,BACK-.365,1.0,bev=0,rot=Matrix.Rotation(-.12,3,'X'))
    for k in (-.07,0,.07): box('brass',.022,.09,.01,px+k,BACK-.37,.06,bev=.003)
    box('woolT',.72,.34,.07,px-.05,BACK-1.02,.49,bev=.028); box('walnut',.7,.32,.05,px-.05,BACK-1.02,.435)
    for a in (-1,1):
        for b in (-1,1): box('walnutz',.04,.04,.42,px-.05+a*.31,BACK-1.02+b*.13,.21)
    # corner plant in a clay pot
    bx,by=-4.74,1.78
    lathe('stone',[(0,0),(.15,0),(.17,.015),(.215,.36),(.22,.385),(.2,.385),(.19,.34),(0,.33)],bx,by,0); lathe('soil',[(.192,.345),(0,.35)],bx,by,0)
    stems=[[(0,0,.33),(.02,.0,.8),(-.03,.03,1.3),(.02,.02,1.85)],[(.03,.0,.33),(.12,-.05,.75),(.2,-.03,1.15),(.24,-.08,1.5)],[(-.03,.02,.33),(-.09,-.08,.7),(-.13,-.16,1.05),(-.12,-.2,1.35)]]
    for s in stems:
        for a,b in zip(s,s[1:]): cyl('bark',.014,(bx+a[0],by+a[1],a[2]),(bx+b[0],by+b[1],b[2]),seg=8,r2=.011)
    leafy(bx,by,0,stems,84,.27)
    # sill plant and vase
    lathe('clay',[(0,0),(.055,0),(.075,.11),(.08,.12),(.068,.12),(.064,.1),(0,.1)],-1.72,BACK-.2,.5); leafy(-1.72,BACK-.2,.5,[[(0,0,.08),(.01,0,.16),(0,0,.24)],[(0,0,.08),(-.03,.01,.15),(-.05,0,.2)]],34,.12,'leaf2')
    lathe('stone',[(0,0),(.05,0),(.085,.07),(.06,.17),(.03,.22),(.036,.25),(.028,.25),(0,.2)],-3.86,BACK-.2,.5)
    for k in range(3): box(['woolR','stone','sage'][k],.23-.02*k,.16,.03,-3.45,BACK-.2,.517+k*.031,bev=.003)
    # pendant lights
    for x in (-1.75,1.75):
        box('white',.07,3.4,.06,x,-.9,2.93,bev=.008); box('lamp',.055,3.36,.006,x,-.9,2.897,bev=0)
        for yy in (.5,-2.3): cyl('iron',.004,(x,yy,2.95),(x,yy,H),seg=6)
    # door on the right wall
    dy=-.6; box('door',.03,.98,2.12,W-.02,dy,1.06,bev=.004)
    for s in (-1,1): box('oak',.05,.08,2.139,W-.025,dy+s*.53,1.07)
    box('oaky',.05,1.14,.08,W-.025,dy,2.18); cyl('iron',.011,(W-.085,dy+.4,.85),(W-.085,dy+.4,1.25),seg=10)
    # small honest things: sockets, a thermostat, a speaker
    for x in (-.86,1.68): box('plastic',.085,.01,.085,x,BACK-.005,.3,bev=.004)
    box('plastic',.09,.02,.09,3.72,BACK-.01,1.45,bev=.01) ; box('plastic',.17,.15,.27,3.95,BACK-.1,2.55,bev=.02); box('black',.13,.004,.22,3.95,BACK-.177,2.55,bev=.0)
def lights(s):
    bg=next(q for q in s.world.node_tree.nodes if q.type=='BACKGROUND') if s.world.node_tree else None
    if bg: bg.inputs[0].default_value=(.8,.9,1,1); bg.inputs[1].default_value=0
    def area(loc,rot,sx,sy,e,col,gl=False):
        d=bpy.data.lights.new('a','AREA'); d.shape='RECTANGLE'; d.size=sx; d.size_y=sy; d.energy=e; d.color=col; o=bpy.data.objects.new('a',d); o.location=loc; o.rotation_euler=rot; o.visible_camera=False; o.visible_glossy=gl; s.collection.objects.link(o)
    for a,b in HOLES_B: area(((a+b)/2,BACK+.3,(SILL+HEAD)/2),(-math.pi/2,0,0),1.3,1.9,75,(.93,.97,1))
    for a,b in HOLES_L: area((-W-.3,(a+b)/2,(SL+HL)/2),(0,-math.pi/2,0),2.3,1.5,95,(.95,.98,1))
    for x in (-1.75,1.75): area((x,-.9,2.88),(0,0,0),.06,3.3,38,(1,.95,.88))
    area((0,-6.5,3.2),(math.radians(38),0,0),7,1.5,120,(1,.96,.9))
    d=bpy.data.lights.new('sun','SUN'); d.energy=7; d.angle=math.radians(1.6); d.color=(1,.92,.80); o=bpy.data.objects.new('sun',d); v=Vector((5,1.9,-3.5)); o.rotation_euler=Vector((0,0,-1)).rotation_difference(v).to_euler(); s.collection.objects.link(o)
def camera(s,loc=(0,-5.2,1.3),tgt=(0,0,.95),fov=38,wh=(1280,800)):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); c.sensor_fit='VERTICAL'; c.angle=math.radians(fov); s.collection.objects.link(o); s.camera=o; s.render.resolution_x,s.render.resolution_y=wh; return o
def build():
    s=reset(); mats(); shell(); garden(); furnish(); lights(s); camera(s); return s
