import bpy,sys
f=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=f)
for o in bpy.data.objects:
    print('OBJ',o.name,o.type,o.parent.name if o.parent else None, [round(x,3) for x in o.location], o.animation_data.action.name if o.animation_data and o.animation_data.action else None)
    if o.type=='ARMATURE':
        a=o.animation_data.action
        paths=sorted({fc.data_path for fc in a.fcurves})
        print(len(paths), [p for p in paths if 'bones' not in p], paths[:6])
        b=o.data.bones[0]; print('root bone',b.name,b.head_local[:], b.parent)
