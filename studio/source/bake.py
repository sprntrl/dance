# Bakes the studio's light into three pictures plus a small model: the phone and TV then draw it with no lighting work at all.
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__)); WORK=HERE+'/work/'; os.makedirs(WORK,exist_ok=True); sys.path.insert(0,HERE)
import time
import bpy,bmesh,numpy as np,math,json
import model
OUT=WORK; Q=float(sys.argv[1]) if len(sys.argv)>1 else 1
s=model.build(); model.camera(s,loc=(0,-5.0,1.3)); vl=bpy.context.view_layer; T=time.time()
def join(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    vl.objects.active=objs[0]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.join(); o=vl.objects.active; o.name=name; return o
props=join(model.G['props'],'props'); floor=model.G['floor'][0]; walls=model.G['shell'][0]
bm=bmesh.new(); bm.from_mesh(props.data)
bad=[f for f in bm.faces if (f.normal.y>.9 and f.calc_center_median().x>-5.1 and f.calc_center_median().y>1.5 and f.material_index!=99 and len(f.verts)==4 and f.calc_center_median().y>2.3) or f.calc_center_median().z<.004]
leafy={i for i,m in enumerate(props.data.materials) if m and m.name in('leaf','leaf2','linen')}
bmesh.ops.delete(bm,geom=[f for f in bad if f.material_index not in leafy],context='FACES'); bm.to_mesh(props.data); bm.free()
bpy.ops.object.select_all(action='DESELECT'); props.select_set(True); vl.objects.active=props
if not props.data.uv_layers: props.data.uv_layers.new(name='UVMap')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0012,area_weight=.2); bpy.ops.object.mode_set(mode='OBJECT')
print('props faces',len(props.data.polygons),flush=True)
def bake(o,kind,size,spp,name,filt=None,view='ABOVE_SURFACE'):
    im=bpy.data.images.new(name,size,size,alpha=True,float_buffer=True); im.generated_color=(0,0,0,0)
    for m in o.data.materials:
        n=m.node_tree.nodes; t=n.get('bk') or n.new('ShaderNodeTexImage'); t.name='bk'; t.image=im; n.active=t
        for q in n: q.select=False
        t.select=True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); vl.objects.active=o
    s.cycles.samples=max(1,int(spp*Q)); b=s.render.bake; b.margin=8; b.margin_type='EXTEND'; b.view_from=view
    kw={'pass_filter':filt} if filt else {}
    bpy.ops.object.bake(type=kind,**kw); a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(size,size,4)[::-1]
    np.save(OUT+name+'.npy',a.astype(np.float16)); bpy.data.images.remove(im); print(name,round(time.time()-T),flush=True)
for o,n in ((floor,'floor'),(walls,'shell')):
    bake(o,'DIFFUSE',2048,4,n+'_col',{'COLOR'}); bake(o,'DIFFUSE',1024,72,n+'_light',{'DIRECT','INDIRECT'})
bake(floor,'GLOSSY',1024,64,'floor_gloss',{'DIRECT','INDIRECT','COLOR'},'ACTIVE_CAMERA')
bake(props,'DIFFUSE',2048,3,'props_col',{'COLOR'}); bake(props,'NORMAL',2048,1,'props_nor'); bake(props,'COMBINED',2048,44,'props_all',view='ACTIVE_CAMERA')
# what shiny things in the room reflect
c=model.camera(s,loc=(0,0,1.3)); c.data.type='PANO'
try: c.data.panorama_type='EQUIRECTANGULAR'
except Exception: c.data.cycles.panorama_type='EQUIRECTANGULAR'
c.rotation_euler=(math.pi/2,0,0); s.render.resolution_x,s.render.resolution_y=512,256; s.cycles.samples=96; s.cycles.use_denoising=True; s.render.image_settings.file_format='OPEN_EXR'; s.render.filepath=WORK+'env.exr'; bpy.ops.render.render(write_still=True)
im=bpy.data.images.load(WORK+'env.exr'); np.save(OUT+'env.npy',np.array(im.pixels[:],np.float32).reshape(256,512,4)[::-1])
# geometry
gs=[o for o in s.objects if o.get('garden')]; g=join(gs,'garden')
for o in s.objects: o.select_set(o in (floor,walls,props,g))
floor.name='floor'; walls.name='shell'
bpy.ops.export_scene.gltf(filepath=OUT+'studio.glb',use_selection=True,export_materials='NONE',export_normals=False,export_yup=True,export_apply=True)
print('done',round(time.time()-T),flush=True)
