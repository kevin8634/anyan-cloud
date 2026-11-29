import bpy, os
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
nm=os.environ['ACT']; fr=float(os.environ.get('FR','0.5'))
acts=[a for a in bpy.data.actions if a.name.startswith(nm)]
print('ACTS', [a.name for a in bpy.data.actions][:80])
a=acts[0]
arm.animation_data_create()
for t in arm.animation_data.nla_tracks: t.mute=True
arm.animation_data.action=a
f0,f1=a.frame_range; f=f0+(f1-f0)*fr
bpy.context.scene.frame_set(int(f)); bpy.context.view_layer.update()
