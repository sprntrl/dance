# Microsoft Rocketbox FBX -> compact glb for the dance page: python conv.py <avatar folder> <out.glb>
import bpy,sys,os,glob
from PIL import Image,ImageFilter
import numpy as np
src,out=sys.argv[1:3]; big=int(sys.argv[3]); name=os.path.basename(src); tmp=out+'.d'; os.makedirs(tmp,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=f'{src}/Export/{name}.fbx',use_anim=False)
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); me=next(o for o in bpy.data.objects if o.type=='MESH')
for o in list(bpy.data.objects):
  if o.type=='EMPTY': bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active=arm
# --- bones: plain names, legs on the hips and shoulders on the chest, face bones folded into the head
R={'Pelvis':'Hips','Spine':'Spine','Spine1':'Spine1','Spine2':'Spine2','Neck':'Neck','Head':'Head','LEye':'LeftEye','REye':'RightEye','LEyeBlinkTop':'LeftLid','REyeBlinkTop':'RightLid','MJaw':'Jaw'}
for s,S in(('L','Left'),('R','Right')):
  R|={f'{s} Clavicle':S+'Shoulder',f'{s} UpperArm':S+'Arm',f'{s} Forearm':S+'ForeArm',f'{s} Hand':S+'Hand',f'{s} Thigh':S+'UpLeg',f'{s} Calf':S+'Leg',f'{s} Foot':S+'Foot',f'{s} Toe0':S+'ToeBase'}
  for i,f in enumerate(('Thumb','Index','Middle','Ring','Pinky')):
    for j,x in enumerate(('','1','2')): R[f'{s} Finger{i}{x}']=f'{S}Hand{f}{j+1}'
# a small, friendly smile: mouth corners up and out, cheeks up a little (the models look very stern). Units are centimetres
G={g.name:g.index for g in me.vertex_groups}
fwd=lambda n,x,y,z:(G.get('Bip01 '+n),x,y,z)
mv=[fwd('LMouthCorner',.28,.12,.5),fwd('RMouthCorner',-.28,.12,.5),fwd('LCheek',.05,0,.22),fwd('RCheek',-.05,0,.22),fwd('LCaninus',.05,0,.1),fwd('RCaninus',-.05,0,.1)]
print('smile groups',mv); LIFT=float(sys.argv[4]) if len(sys.argv)>4 else 1.4
kk=me.matrix_world.to_3x3().inverted()
import mathutils
for v in me.data.vertices:
  w={g.group:g.weight for g in v.groups}; d=mathutils.Vector((0,0,0))
  for g,x,y,z in mv: d+=mathutils.Vector((x,y,z))*w.get(g,0)*LIFT*.01
  if d.length: v.co+=kk@d
bpy.ops.object.mode_set(mode='EDIT'); E=arm.data.edit_bones
for b in E: b.use_connect=False
for s in 'LR':
  E[f'Bip01 {s} Clavicle'].parent=E['Bip01 Spine2']; E[f'Bip01 {s} Thigh'].parent=E['Bip01 Pelvis']
fold={}
for b in E:
  k=b.name.replace('Bip01 ','')
  if k in R: continue
  p=b.parent
  while p.name.replace('Bip01 ','') not in R: p=p.parent
  fold[b.name]=p.name
for n in fold: E.remove(E[n])
bpy.ops.object.mode_set(mode='OBJECT')
vg=me.vertex_groups; idx={g.index:g.name for g in vg}
for v in me.data.vertices:
  add={}
  for g in v.groups:
    if idx[g.group] in fold: add[fold[idx[g.group]]]=add.get(fold[idx[g.group]],0)+g.weight
  for n,w in add.items(): (vg.get(n) or vg.new(name=n)).add([v.index],w,'ADD')
for n in fold:
  if n in vg: vg.remove(vg[n])
for b in arm.data.bones: b.name=R[b.name.replace('Bip01 ','')]
while me.data.color_attributes: me.data.color_attributes.remove(me.data.color_attributes[0])
while len(me.data.uv_layers)>1: me.data.uv_layers.remove(me.data.uv_layers[-1])
# --- textures and materials
def box(x,r):
  c=np.cumsum(np.pad(x.astype(np.float64),((r+1,r),(0,0),(0,0)),mode='edge'),0); return ((c[2*r+1:]-c[:-2*r-1])/(2*r+1)).astype(np.float32)
def solid(im): # hair: spread the hair colour under the see-through part, so edges don't go dark
  a=np.asarray(im.convert('RGBA')).astype(np.float32); al=a[...,3:]/255
  pre=a[...,:3]*al; acc=pre.copy(); w=al.copy()
  for r in(4,16,64):
    b=lambda x:box(box(x,r).swapaxes(0,1),r).swapaxes(0,1)
    acc+=b(pre)*1e-2/r; w+=b(al)*1e-2/r
  mean=pre.sum((0,1))/max(al.sum(),1); rgb=np.where(w>1e-7,acc/np.maximum(w,1e-7),mean)
  return Image.fromarray(np.dstack([rgb.clip(0,255),a[...,3]]).astype(np.uint8),'RGBA')
T=lambda k:next(iter(glob.glob(f'{src}/Textures/*_{k}.tga')),None)
def tex(k,size):
  im=Image.open(T(k)); alpha=im.mode=='RGBA'
  im=im.resize((size,size*im.height//im.width),Image.LANCZOS) if not alpha else solid(im.reduce(max(1,im.width//size)))
  f=f'{tmp}/{k}.'+('png' if alpha else 'jpg'); im.save(f,quality=84); return bpy.data.images.load(f)
for i,m in enumerate(me.data.materials):
  k=m.name.split('_',1)[1].split('.')[0]; n=bpy.data.materials.new(k); n.use_nodes=True; t=n.node_tree; bs=t.nodes['Principled BSDF']
  clear=k in('opacity','glasses','glasses_opacity'); key={'glasses':'glasses_opacity'}.get(k,k)
  c=t.nodes.new('ShaderNodeTexImage'); c.image=tex(key+'_color',256 if 'glasses' in k else big//2 if clear else big); t.links.new(c.outputs[0],bs.inputs['Base Color'])
  if clear:
    if k=='opacity': # cut-out hair and lashes
      g=t.nodes.new('ShaderNodeMath'); g.operation='GREATER_THAN'; g.inputs[1].default_value=.4; t.links.new(c.outputs[1],g.inputs[0]); t.links.new(g.outputs[0],bs.inputs['Alpha'])
    else: t.links.new(c.outputs[1],bs.inputs['Alpha'])
  else:
    q=t.nodes.new('ShaderNodeTexImage'); q.image=tex(k+'_normal',big//2 if k=='head' else big); q.image.colorspace_settings.name='Non-Color'
    nm=t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0],nm.inputs['Color']); t.links.new(nm.outputs[0],bs.inputs['Normal'])
  n.use_backface_culling=not clear; bs.inputs['Metallic'].default_value=0; bs.inputs['Roughness'].default_value={'body':.82,'head':.6,'opacity':.7}.get(k,.3)
  me.data.materials[i]=n
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_animations=False,export_yup=True,export_image_format='AUTO',export_morph=False,export_def_bones=False)
print(name,[ (m.name,sum(p.material_index==i for p in me.data.polygons)) for i,m in enumerate(me.data.materials)],os.path.getsize(out))
