# A quick picture of the room, to check changes before the long bake
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__)); WORK=HERE+'/work/'; os.makedirs(WORK,exist_ok=True); sys.path.insert(0,HERE)
import bpy,numpy as np
from tone import tone
import model
s=model.build(); 
def shot(name,spp=48,**k):
    model.camera(s,**k); s.cycles.samples=spp; s.cycles.use_denoising=True; s.render.image_settings.file_format='OPEN_EXR'; s.render.filepath=WORK+name+'.exr'; bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(WORK+name+'.exr'); a=np.array(im.pixels[:],np.float32).reshape(im.size[1],im.size[0],4)[::-1,:,:3]; tone(a,WORK+name+'.png')
shot("stand",24,wh=(1024,640))
