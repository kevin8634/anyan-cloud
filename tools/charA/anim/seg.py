import bpy,sys,math
from mathutils import Vector
files=sys.argv[sys.argv.index('--')+1:]
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f)
    S=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
    a=S.animation_data.action; f0,f1=map(int,a.frame_range); fps=bpy.context.scene.render.fps
    P=[];
    for fr in range(f0,f1+1):
        bpy.context.scene.frame_set(fr)
        P.append([S.matrix_world@S.pose.bones[n].head for n in ('mixamorig:LeftHand','mixamorig:RightHand','mixamorig:Hips')])
    sp=[0]+[ (P[i][0]-P[i-1][0]).length+(P[i][1]-P[i-1][1]).length for i in range(1,len(P))]
    # 平滑
    k=int(fps*0.25); sm=[sum(sp[max(0,i-k):i+k+1])/len(sp[max(0,i-k):i+k+1]) for i in range(len(sp))]
    thr=sorted(sm)[len(sm)//2]*0.6
    act=[s>thr for s in sm]
    segs=[];i=0
    while i<len(act):
        if act[i]:
            j=i
            while j<len(act) and (act[j] or any(act[j:j+int(fps*0.4)])): j+=1
            segs.append((i+f0,j+f0)); i=j
        else: i+=1
    segs=[(max(f0,s-int(fps*0.3)),min(f1,e+int(fps*0.3))) for s,e in segs if e-s>fps*0.8]
    # 每段手的最高点/最前点
    out=[]
    for s,e in segs:
        sub=P[s-f0:e-f0]
        hz=max(max(p[0].z,p[1].z) for p in sub); hy=min(min(p[0].y,p[1].y) for p in sub)
        out.append(f'{s}-{e}({(e-s)/fps:.1f}s hz{hz:.2f} hy{hy:.2f} hipz{min(p[2].z for p in sub):.2f})')
    print('SEG',f.split('/')[-1],fps,f0,f1,' '.join(out))
