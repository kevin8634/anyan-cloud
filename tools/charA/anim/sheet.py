# 动作抽帧检查：blender -b -P sheet.py -- in.glb outdir "Act:frac,Act:frac,..." [view=34|front|side] [samples]
import bpy, sys, math
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; src, out, spec = a[0], a[1], a[2]; view = a[3] if len(a) > 3 else '34'; spp = int(a[4]) if len(a) > 4 else 8
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.43, 0.47, 1)
for rot, e in (((math.radians(50), 0, math.radians(30)), 3.0), ((math.radians(60), 0, math.radians(200)), 1.5)):
    l = bpy.data.lights.new('L', 'SUN'); l.energy = e; o = bpy.data.objects.new('L', l); o.rotation_euler = rot; sc.collection.objects.link(o)
cam = bpy.data.cameras.new('C'); cam.type = 'ORTHO'; co = bpy.data.objects.new('C', cam); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x, sc.render.resolution_y = 420, 520
arm.animation_data_create()
for t in arm.animation_data.nla_tracks: t.mute = True
D = {'34': (0.6, -1, 0.15), 'front': (0, -1, 0.05), 'side': (1, 0, 0.05), 'back': (0, 1, 0.05)}
for k, it in enumerate(spec.split(',')):
    nm, fr = it.split(':'); fr = float(fr)
    act = [x for x in bpy.data.actions if x.name.split('_Armature')[0] == nm]
    if not act: print('NO', nm); continue
    act = act[0]; arm.animation_data.action = act
    f0, f1 = act.frame_range; f = f0 + (f1 - f0) * fr
    sc.frame_set(int(f), subframe=f - int(f))
    d = Vector(D[view]).normalized(); c = Vector((0, 0, 0.95)); cam.ortho_scale = 2.5
    hips = arm.matrix_world @ arm.pose.bones['mixamorig:Hips'].head
    c = Vector((hips.x, hips.y, 0.95))
    co.location = c + d * 6; up = Vector((0, 0, 1)); xa = up.cross(d).normalized(); ya = d.cross(xa)
    co.rotation_euler = Matrix((xa, ya, d)).transposed().to_euler()
    sc.render.filepath = f'{out}/{k:02d}_{nm}_{int(fr*100)}.png'; bpy.ops.render.render(write_still=True)
