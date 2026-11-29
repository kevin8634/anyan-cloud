# 免费动作库 → 本角色 Mixamo 命名骨架（mixamorig:*）的世界空间重定向（Blender 4.3，无界面）
# 做法：每根映射骨 目标世界旋转 = Q·Ws(t) · (Q·Rs)^-1 · A · Rt
#   Ws(t) 源骨动画世界旋转，Rs 源绑定姿势世界旋转，Rt 目标绑定世界旋转，Q 源→目标朝向（绕竖轴），
#   A = 目标骨方向 → 源骨方向（绑定姿势差，如 T/A 姿势）的最小旋转；髋部位移按髋高比例缩放、水平位移默认去掉（原地）。
# 用法：blender -b in.blend -P retarget.py -- jobs.json out.glb
import bpy, sys, json, math
from mathutils import Matrix, Quaternion, Vector, Euler

SRC_MAPS = {}
# Kevin Iglesias（B-* 骨）
k = {'B-hips': 'Hips', 'B-spine': 'Spine', 'B-chest': 'Spine2', 'B-neck': 'Neck', 'B-head': 'Head'}
for s, S in (('L', 'Left'), ('R', 'Right')):
    k.update({f'B-shoulder.{s}': f'{S}Shoulder', f'B-upperArm.{s}': f'{S}Arm', f'B-forearm.{s}': f'{S}ForeArm', f'B-hand.{s}': f'{S}Hand',
              f'B-thigh.{s}': f'{S}UpLeg', f'B-shin.{s}': f'{S}Leg', f'B-foot.{s}': f'{S}Foot', f'B-toe.{s}': f'{S}ToeBase'})
    for kf, F in (('indexFinger', 'Index'), ('middleFinger', 'Middle'), ('ringFinger', 'Ring'), ('pinky', 'Pinky'), ('thumb', 'Thumb')):
        for i in (1, 2, 3): k[f'B-{kf}0{i}.{s}'] = f'{S}Hand{F}{i}'
SRC_MAPS['kevin'] = k
# Motifect（髋 = 骨架物体本身，掌骨 = *1）
m = {'__OBJ__': 'Hips', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Chest': 'Spine2', 'Neck1': 'Neck', 'Head': 'Head'}
for S in ('Left', 'Right'):
    m.update({f'{S}Shoulder': f'{S}Shoulder', f'{S}Arm': f'{S}Arm', f'{S}ForeArm': f'{S}ForeArm', f'{S}Hand': f'{S}Hand',
              f'{S}Leg': f'{S}UpLeg', f'{S}Shin': f'{S}Leg', f'{S}Foot': f'{S}Foot', f'{S}ToeBase': f'{S}ToeBase'})
    for F in ('Index', 'Middle', 'Ring', 'Pinky'):
        for i in (1, 2, 3): m[f'{S}Hand{F}{i+1}'] = f'{S}Hand{F}{i}'
    for i in (1, 2, 3): m[f'{S}HandThumb{i}'] = f'{S}HandThumb{i}'
SRC_MAPS['motifect'] = m
mx = {}
for n in ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']: mx['mixamorig:' + n] = n
for S in ('Left', 'Right'):
    for n in ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']: mx[f'mixamorig:{S}{n}'] = S + n
    for F in ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb'):
        for i in (1, 2, 3): mx[f'mixamorig:{S}Hand{F}{i}'] = f'{S}Hand{F}{i}'
SRC_MAPS['mixamo'] = mx

# 方向用的「子骨」（目标名）
CHILD = {'Hips': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head'}
for S in ('Left', 'Right'):
    CHILD.update({f'{S}Shoulder': f'{S}Arm', f'{S}Arm': f'{S}ForeArm', f'{S}ForeArm': f'{S}Hand', f'{S}Hand': f'{S}HandMiddle1',
                  f'{S}UpLeg': f'{S}Leg', f'{S}Leg': f'{S}Foot', f'{S}Foot': f'{S}ToeBase'})
    for F in ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb'):
        CHILD[f'{S}Hand{F}1'] = f'{S}Hand{F}2'; CHILD[f'{S}Hand{F}2'] = f'{S}Hand{F}3'


def rot_between(a, b):
    a = a.normalized(); b = b.normalized()
    return a.rotation_difference(b)


def detect_kind(arm):
    names = {b.name for b in arm.data.bones}
    if 'B-hips' in names: return 'kevin'
    if 'mixamorig:Hips' in names: return 'mixamo'
    if 'Spine1' in names and 'LeftShin' in names: return 'motifect'
    raise RuntimeError('未知骨架 ' + arm.name)


def load_src(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = [o for o in new if o.type == 'ARMATURE' and o.animation_data and o.animation_data.action and any('pose.bones' in f.data_path for f in o.animation_data.action.fcurves)][0]
    return arm, new


def retarget(T, path, name, seg=None, keep_xy=False, loop=False, speed=1.0, mirror=False, auto=None, lead=0.35):
    scn = bpy.context.scene
    S, new = load_src(path)
    kind = detect_kind(S); MAP = SRC_MAPS[kind]
    if kind != 'motifect':   # 骨架物体本身的动画轨（Kevin 女版带一条单位换算的物体变换）去掉，物体保持导入时的变换
        M0 = S.matrix_world.copy()
        for fc in [fc for fc in S.animation_data.action.fcurves if not fc.data_path.startswith('pose.bones')]: S.animation_data.action.fcurves.remove(fc)
        S.matrix_world = M0
    act = S.animation_data.action
    f0, f1 = act.frame_range
    src_fps = scn.render.fps / scn.render.fps_base   # 导入后场景 fps = 源 fps
    if seg: f0, f1 = seg
    # ---- 源绑定姿势（世界）----
    s = S.scale[0]
    scn.frame_set(int(f0)); OR = S.matrix_world.copy()   # Kevin / Rokoko：骨架物体静止（Kevin 有的文件带 90° 旋转、有的不带）
    if kind == 'motifect':
        OR = Matrix.LocRotScale(Vector((0, 0, 0)), Euler((math.pi / 2, 0, 0)), Vector((s, s, s)))
    srest = {}
    RC = Matrix()
    if kind == 'kevin' and 'B-root' in S.pose.bones:   # Kevin 女版的 B-root 骨带单位换算（缩放 / 旋转）关键帧：绑定姿势也乘上它
        RC = S.pose.bones['B-root'].matrix @ S.data.bones['B-root'].matrix_local.inverted()
    for b in S.data.bones:
        if b.name in MAP: srest[MAP[b.name]] = OR @ RC @ b.matrix_local
    if kind == 'motifect':
        srest['Hips'] = OR.copy()
        gz = min(srest['LeftToeBase'].translation.z, srest['RightToeBase'].translation.z)   # 物体原点 = 髋：抬到脚底 z=0
        for n_ in srest: srest[n_] = Matrix.Translation((0, 0, -gz)) @ srest[n_]
    # 目标
    trest = {b.name[10:]: T.matrix_world @ b.matrix_local for b in T.data.bones}
    # 朝向：角色左 = LeftUpLeg - RightUpLeg；前 = -(上 × 左)
    def fwd(R):
        l = R['LeftUpLeg'].translation - R['RightUpLeg'].translation; l.z = 0
        f = -Vector((0, 0, 1)).cross(l); return f.normalized()
    fs, ft = fwd(srest), fwd(trest)
    Q = rot_between(fs, ft)
    QM = Q.to_matrix().to_4x4()
    srest = {n: QM @ M for n, M in srest.items()}
    # 方向对齐 A
    A = {}
    for n in list(MAP.values()):
        c = CHILD.get(n)
        if c and c in srest and n in srest and n in trest and c in trest:
            ds = srest[c].translation - srest[n].translation; dt = trest[c].translation - trest[n].translation
            A[n] = rot_between(dt, ds) if ds.length > 1e-6 and dt.length > 1e-6 else Quaternion()
    for n in MAP.values():
        if n not in A:
            p = T.data.bones['mixamorig:' + n].parent
            A[n] = A.get(p.name[10:], Quaternion()) if p else Quaternion()
    # 髋高
    def hip_h(R):
        return R['Hips'].translation.z - min(R['LeftToeBase'].translation.z, R['RightToeBase'].translation.z, R['LeftFoot'].translation.z - 0.08 * (R['Hips'].translation.z))
    th = trest['Hips'].translation.z - min(trest['LeftToeBase'].translation.z, trest['RightToeBase'].translation.z)
    # 源地面：绑定姿势最低脚骨
    sh_ground = min(srest['LeftToeBase'].translation.z, srest['RightToeBase'].translation.z)
    sh = srest['Hips'].translation.z - sh_ground
    ratio = th / sh
    # ---- 逐帧采样源 ----
    n_out = max(2, int(round((f1 - f0) / src_fps * 30 / speed)) + 1)
    pbs = {MAP[pb.name]: pb for pb in S.pose.bones if pb.name in MAP}
    frames = []
    xy0 = None
    for k in range(n_out):
        sf = f0 + k / 30 * src_fps * speed
        fi = int(math.floor(sf)); scn.frame_set(fi, subframe=sf - fi)
        W = {}
        for n, pb in pbs.items(): W[n] = QM @ S.matrix_world @ pb.matrix
        if kind == 'motifect': W['Hips'] = QM @ S.matrix_world
        frames.append(W)
    # 自动截取：在整段里找手脚运动量最大的 auto 秒窗口（峰值前留 lead 比例）
    if auto and len(frames) > auto * 30:
        ks = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot']
        sp = [0.0] + [sum((frames[i][k].translation - frames[i - 1][k].translation).length for k in ks if k in frames[i]) for i in range(1, len(frames))]
        Lw = int(auto * 30); best = (-1, 0)
        for st in range(0, len(frames) - Lw + 1):
            e = sum(sp[st:st + Lw]); 
            if e > best[0]: best = (e, st)
        st = best[1]; frames = frames[st:st + Lw]
        print('AUTO', name, f'{st/30:.2f}s +{auto}s')
    # ---- 目标逐帧求局部 ----
    tb = T.data.bones; order = [b for b in tb]   # data.bones 为父先子后
    TWinv = T.matrix_world.inverted()
    tq = {}
    for n in trest: tq[n] = trest[n].to_quaternion()
    curves = {b.name: [] for b in tb}
    hipsloc = []
    for fi_, W in enumerate(frames):
        posed = {}
        for b in order:
            n = b.name[10:]
            rest_arm = b.matrix_local
            if b.parent:
                pl = b.parent.matrix_local; rel = pl.inverted() @ rest_arm
                P = posed[b.parent.name] @ rel
            else:
                rel = rest_arm; P = rest_arm.copy()
            if n in W and n in srest:
                Ws = W[n].to_quaternion(); Rs = srest[n].to_quaternion()
                Wt = Ws @ Rs.inverted() @ A[n] @ tq[n]
                Wt_arm = (TWinv.to_quaternion() @ Wt)
                loc = P.translation.copy()
                if n == 'Hips':
                    sp = W[n].translation.copy()
                    if xy0 is None: xy0 = sp.copy()
                    z = (sp.z - sh_ground) * ratio + (trest['Hips'].translation.z - th)
                    x = trest['Hips'].translation.x + ((sp.x - xy0.x) * ratio if keep_xy else 0)
                    y = trest['Hips'].translation.y + ((sp.y - xy0.y) * ratio if keep_xy else 0)
                    loc = TWinv @ Vector((x, y, z))
                P = Matrix.LocRotScale(loc, Wt_arm, Vector((1, 1, 1)))
            posed[b.name] = P
            parent_posed = posed[b.parent.name] if b.parent else Matrix()
            basis = rel.inverted() @ parent_posed.inverted() @ P
            curves[b.name].append(basis)
    # ---- 写动作 ----
    a = bpy.data.actions.new(name); a.use_fake_user = True
    nfr = len(frames)
    for bn, mats in curves.items():
        if not any((M.to_quaternion().angle > 1e-5 or M.translation.length > 1e-6) for M in mats): continue
        qs = [M.to_quaternion() for M in mats]
        for i in range(1, len(qs)):
            if qs[i].dot(qs[i - 1]) < 0: qs[i] = -qs[i]
        grp = a.groups.new(bn)
        for ci in range(4):
            fc = a.fcurves.new(f'pose.bones["{bn}"].rotation_quaternion', index=ci, action_group=bn)
            fc.keyframe_points.add(nfr)
            co = []
            for i, q in enumerate(qs): co += [i + 1, q[ci]]
            fc.keyframe_points.foreach_set('co', co); fc.keyframe_points.foreach_set('interpolation', [1] * nfr) if False else None
            fc.update()
        if bn == 'mixamorig:Hips':
            for ci in range(3):
                fc = a.fcurves.new(f'pose.bones["{bn}"].location', index=ci, action_group=bn)
                fc.keyframe_points.add(nfr); co = []
                for i, M in enumerate(mats): co += [i + 1, M.translation[ci]]
                fc.keyframe_points.foreach_set('co', co); fc.update()
    # 清理源
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
    for ac in list(bpy.data.actions):
        if ac.users == 0 and not ac.use_fake_user: bpy.data.actions.remove(ac)
    print('CLIP', name, kind, nfr, 'frames', f'{nfr/30:.2f}s')
    return a


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:]
    jobs = json.load(open(argv[0])); OUT = argv[1]
    T = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    for b in T.pose.bones: b.rotation_mode = 'QUATERNION'
    made = []
    for j in jobs:
        try:
            a = retarget(T, j['file'], j['name'], j.get('seg'), j.get('keep_xy', False), j.get('loop', False), j.get('speed', 1.0), auto=j.get('auto'))
            made.append(a)
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAIL', j['name'], e)
    bpy.context.scene.render.fps = 30; bpy.context.scene.render.fps_base = 1
    T.animation_data_create()
    # 每个动作一条 NLA 轨，导出时各成一个 glTF 动画
    for a in made:
        tr = T.animation_data.nla_tracks.new(); tr.name = a.name; st = tr.strips.new(a.name, 1, a); tr.mute = True
    T.animation_data.action = None
    for b in T.pose.bones: b.matrix_basis = Matrix()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS',
                              export_force_sampling=True, export_frame_step=1, export_yup=True, export_image_format='AUTO', export_def_bones=False)
    print('EXPORT', OUT, len(made))
