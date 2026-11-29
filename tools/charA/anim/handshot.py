import bpy,sys,math
from mathutils import Vector, Matrix
a=sys.argv[sys.argv.index('--')+1:]; src,out=a[0],a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src) if src.endswith('glb') else bpy.ops.wm.obj_import(filepath=src)
ob=[o for o in bpy.data.objects if o.type=='MESH'][0]
P=[ob.matrix_world@v.co for v in ob.data.vertices]
H=max(p.z for p in P)-min(p.z for p in P)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=12; sc.cycles.use_denoising=False
w=bpy.data.worlds.new('W'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.5,0.5,0.55,1)
cam=bpy.data.cameras.new('C'); cam.type='ORTHO'; co=bpy.data.objects.new('C',cam); sc.collection.objects.link(co); sc.camera=co
sc.render.resolution_x=sc.render.resolution_y=600
for sg,nm in ((1,'L'),(-1,'R')):
    mx=max(sg*p.x for p in P); hp=[p for p in P if sg*p.x>mx-0.07*H]
    c=sum(hp,Vector())/len(hp); c.z-=0.0*H
    for dn,d in (('out',(sg,0,0)),('front',(0,-1,0)),('in',(-sg,-0.3,0)),('back',(0,1,0))):
        d=Vector(d).normalized(); cam.ortho_scale=0.16*H; co.location=c+d*5
        up=Vector((0,0,1)); xa=up.cross(d).normalized(); ya=d.cross(xa); co.rotation_euler=Matrix((xa,ya,d)).transposed().to_euler()
        sc.render.filepath=f'{out}_hand{nm}_{dn}.png'; bpy.ops.render.render(write_still=True)
