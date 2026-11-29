import bpy,sys
f=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=f, automatic_bone_orientation=False)
for o in bpy.data.objects:
    if o.type=='ARMATURE':
        print('ARM',o.name,o.scale[:],o.rotation_euler[:],len(o.data.bones))
        print([b.name for b in o.data.bones])
for a in bpy.data.actions: print('ACT',a.name,a.frame_range[:])
print('FPS',bpy.context.scene.render.fps)
