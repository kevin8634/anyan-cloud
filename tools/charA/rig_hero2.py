# 主角样板 hero2 自动绑骨（Blender 4.3，无界面）
# 输入：N4D 四边形 OBJ（T 姿势，-Y 朝前，+X = 角色左手）；输出：Mixamo 命名骨架（mixamorig:*，手指每指 3 节）+ 热扩散自动权重 + 罩袍下摆权重修正 → GLB
# 用法：blender -b --factory-startup -P rig_hero2.py -- in.obj out.glb [landmarks.json]
import bpy, bmesh, sys, json, math
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
LM_OUT = argv[2] if len(argv) > 2 else OUT.replace('.glb', '_landmarks.json')
H = 1.8

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=SRC)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
ob.name = 'Hero2_Body'; ob.data.name = 'Hero2_Body'
# 归一：身高 1.8 m，脚底 z=0，x/y 居中
V = np.array([ob.matrix_world @ v.co for v in ob.data.vertices])
mn, mx = V.min(0), V.max(0)
s = H / (mx[2] - mn[2])
for v in ob.data.vertices:
    p = ob.matrix_world @ v.co
    v.co = Vector(((p.x - (mn[0] + mx[0]) / 2) * s, (p.y - (mn[1] + mx[1]) / 2) * s, (p.z - mn[2]) * s))
ob.matrix_world.identity()
ob.data.update()
P = np.array([v.co[:] for v in ob.data.vertices])
x, y, z = P[:, 0], P[:, 1], P[:, 2]
XMAX = x.max()
# 邻接表（按边）
adj = [[] for _ in range(len(P))]
for e in ob.data.edges:
    a, b = e.vertices; adj[a].append(b); adj[b].append(a)

def comps(mask):
    """mask 内顶点按边连通分量"""
    seen = np.zeros(len(P), bool); out = []
    idx = np.nonzero(mask)[0]
    for i in idx:
        if seen[i]: continue
        st = [i]; seen[i] = True; c = []
        while st:
            k = st.pop(); c.append(k)
            for j in adj[k]:
                if mask[j] and not seen[j]: seen[j] = True; st.append(j)
        out.append(np.array(c))
    return out

LM = {}
# ---------- 手臂 ----------
arm_z = {}
for side, sg in (('Left', 1), ('Right', -1)):
    ax = sg * x
    # 手臂中心线：|x| 在 0.25H~0.40H 之间的切片中心
    cs = []
    for t in np.linspace(0.26 * H, 0.40 * H, 8):
        m = (np.abs(ax - t) < 0.01) & (z > 0.65 * H)
        if m.sum() > 5: cs.append([t, np.median(y[m]), (z[m].max() + z[m].min()) / 2])
    cs = np.array(cs)
    # 腕：手端往里 0.06H~0.13H 内厚度（z 范围 + y 范围）最小
    best = None
    for t in np.linspace(XMAX - 0.13 * H, XMAX - 0.055 * H, 40):
        m = (np.abs(ax - t) < 0.004) & (z > 0.65 * H)
        if m.sum() < 5: continue
        th = (z[m].max() - z[m].min()) + (y[m].max() - y[m].min())
        if best is None or th < best[0]: best = (th, t, np.median(y[m]), (z[m].max() + z[m].min()) / 2)
    _, wx, wy, wz = best
    # 肩关节：腋下躯干半宽
    m = (z > cs[:, 2].mean() - 0.16 * H) & (z < cs[:, 2].mean() - 0.10 * H) & (np.abs(x) < 0.2 * H)
    torso_w = np.percentile(np.abs(x[m]), 97)
    sx = torso_w * 0.92
    # 肩关节高度：沿手臂中心线外推到 sx
    k = np.polyfit(cs[:, 0], cs[:, 2], 1); ky = np.polyfit(cs[:, 0], cs[:, 1], 1)
    sz, sy = np.polyval(k, sx), np.polyval(ky, sx)
    arm_z[side] = sz
    LM[side + 'Arm'] = [sg * sx, sy, sz]
    LM[side + 'Hand'] = [sg * wx, wy, wz]
    ex = sx + (wx - sx) * 0.52
    m = (np.abs(ax - ex) < 0.01) & (z > 0.65 * H)
    LM[side + 'ForeArm'] = [sg * ex, np.median(y[m]) + 0.004, (z[m].max() + z[m].min()) / 2]   # 肘稍偏后
    LM[side + 'Shoulder'] = [sg * 0.025 * H, sy + 0.005, sz + 0.005 * H]
    # ---------- 手指 ----------
    # 手部网格较粗、指根有蹼：用「离手腕的测地距离」找 5 个指尖（局部极大），再沿最短路径回溯放关节
    import heapq
    ring = np.nonzero((np.abs(ax - wx) < 0.005) & (z > 0.65 * H))[0]
    act = (ax > wx - 0.01) & (z > 0.65 * H)
    G = np.full(len(P), np.inf); pred = np.full(len(P), -1)
    hq = [(0.0, int(i)) for i in ring]
    for i in ring: G[i] = 0
    while hq:
        d, i = heapq.heappop(hq)
        if d > G[i]: continue
        for j in adj[i]:
            if not act[j]: continue
            nd = d + float(np.linalg.norm(P[i] - P[j]))
            if nd < G[j]: G[j] = nd; pred[j] = i; heapq.heappush(hq, (nd, j))
    hand = np.nonzero(np.isfinite(G) & (ax > wx))[0]
    def ring2(i):
        r = set(adj[i])
        for j in list(r): r.update(adj[j])
        for j in list(r): r.update(adj[j])
        return r
    cand = [i for i in hand if all(G[i] >= G[j] for j in ring2(i) if np.isfinite(G[j]))]
    cand.sort(key=lambda i: -G[i])
    tips = []
    for i in cand:
        if G[i] < 0.03: break
        if all(np.linalg.norm(P[i] - P[t]) > 0.013 for t in tips): tips.append(i)
        if len(tips) == 5: break
    if len(tips) < 5: raise SystemExit(f'{side} 只找到 {len(tips)} 个指尖')
    tips.sort(key=lambda i: -P[i][2])          # 手掌朝前、拇指朝上：按指尖高度从上到下 = 拇 食 中 无名 小
    names = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
    Gmid = G[tips[2]]
    def path(i):
        out = [i]
        while pred[out[-1]] >= 0: out.append(pred[out[-1]])
        return out
    def joint_at(pth, g, rad=0.011):
        k = min(pth, key=lambda i: abs(G[i] - g)); c = P[k]
        m = np.array([i for i in hand if abs(G[i] - g) < 0.005 and np.linalg.norm(P[i] - c) < rad])
        return P[m].mean(0) if len(m) else c
    for nm, t in zip(names, tips):
        pth = path(t)
        if nm == 'Thumb': gs = [0.20 * Gmid, G[t] * 0.55, G[t] * 0.80]
        else:
            g1 = Gmid * (0.50 if nm == 'Pinky' else 0.53); gs = [g1, g1 + (G[t] - g1) * 0.45, g1 + (G[t] - g1) * 0.75]
        pts = [joint_at(pth, g, 0.016 if nm == 'Thumb' and g == gs[0] else 0.011) for g in gs] + [P[t]]
        for i in range(3): LM[f'{side}Hand{nm}{i+1}'] = list(pts[i])
        LM[f'{side}Hand{nm}4'] = list(pts[3])
    info = [(0, 0, float(G[t])) for t in tips]; cut = 0
    print(side, 'wrist', wx, 'cut', cut, 'fingers', [i[2] for i in info])

# ---------- 腿 ----------
for side, sg in (('Left', 1), ('Right', -1)):
    def leg_c(zz, w=0.012):
        m = (np.abs(z - zz) < w) & (sg * x > 0.01) & (sg * x < 0.2 * H)
        return np.array([np.median(x[m]), np.median(y[m])]) if m.sum() else None
    kz, az = 0.285 * H, 0.06 * H
    k = leg_c(kz); a = leg_c(az)
    # 踝：靴子 y 中心偏后
    m = (np.abs(z - az) < 0.01) & (sg * x > 0.01) & (sg * x < 0.2 * H)
    a[1] = (y[m].max() + y[m].min()) / 2 + 0.01
    m = (z < 0.03 * H) & (sg * x > 0.01) & (sg * x < 0.2 * H)
    toe_y = y[m].min()
    LM[side + 'UpLeg'] = [k[0] * 0.95, 0.0, 0.505 * H]
    LM[side + 'Leg'] = [k[0], k[1] - 0.008, kz]
    LM[side + 'Foot'] = [a[0], a[1], az]
    LM[side + 'ToeBase'] = [a[0], a[1] + (toe_y - a[1]) * 0.62, 0.018 * H]
    LM[side + 'Toe_End'] = [a[0], toe_y + 0.01, 0.018 * H]

# ---------- 躯干 ----------
def body_c(zz):
    m = (np.abs(z - zz) < 0.01) & (np.abs(x) < 0.1 * H)
    return (y[m].max() + y[m].min()) / 2
az_ = (arm_z['Left'] + arm_z['Right']) / 2
hip = 0.53 * H
LM['Hips'] = [0, body_c(hip), hip]
for nm, zz in (('Spine', hip + 0.055 * H), ('Spine1', hip + 0.12 * H), ('Spine2', hip + 0.19 * H)):
    LM[nm] = [0, body_c(zz), zz]
LM['Neck'] = [0, body_c(az_ + 0.04 * H) + 0.005, az_ + 0.04 * H]
LM['Head'] = [0, body_c(az_ + 0.085 * H) + 0.004, az_ + 0.085 * H]
LM['HeadTop_End'] = [0, LM['Head'][1], z.max()]
LM = {k: [float(a) for a in v] for k, v in LM.items()}
json.dump(LM, open(LM_OUT, 'w'), indent=1)

# ---------- 骨架 ----------
arm = bpy.data.armatures.new('Armature'); ao = bpy.data.objects.new('Armature', arm)
bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
EB = {}
def bone(name, parent, tail_of=None, tail=None):
    b = arm.edit_bones.new('mixamorig:' + name)
    b.head = Vector(LM[name])
    b.tail = Vector(LM[tail_of]) if tail_of else Vector(tail)
    if (b.tail - b.head).length < 1e-3: b.tail = b.head + Vector((0, 0, 0.02))
    if parent: b.parent = EB[parent]; b.use_connect = False
    EB[name] = b; return b
bone('Hips', None, 'Spine'); bone('Spine', 'Hips', 'Spine1'); bone('Spine1', 'Spine', 'Spine2'); bone('Spine2', 'Spine1', 'Neck')
bone('Neck', 'Spine2', 'Head'); bone('Head', 'Neck', 'HeadTop_End'); bone('HeadTop_End', 'Head', tail=Vector(LM['HeadTop_End']) + Vector((0, 0, 0.05)))
for S in ('Left', 'Right'):
    bone(S + 'Shoulder', 'Spine2', S + 'Arm'); bone(S + 'Arm', S + 'Shoulder', S + 'ForeArm'); bone(S + 'ForeArm', S + 'Arm', S + 'Hand')
    bone(S + 'Hand', S + 'ForeArm', tail=(Vector(LM[S + 'HandMiddle1'])))
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
        bone(f'{S}Hand{f}1', S + 'Hand', f'{S}Hand{f}2'); bone(f'{S}Hand{f}2', f'{S}Hand{f}1', f'{S}Hand{f}3'); bone(f'{S}Hand{f}3', f'{S}Hand{f}2', f'{S}Hand{f}4')
        e = Vector(LM[f'{S}Hand{f}4']); d = (e - Vector(LM[f'{S}Hand{f}3'])).normalized(); bone(f'{S}Hand{f}4', f'{S}Hand{f}3', tail=e + d * 0.01)
    bone(S + 'UpLeg', 'Hips', S + 'Leg'); bone(S + 'Leg', S + 'UpLeg', S + 'Foot'); bone(S + 'Foot', S + 'Leg', S + 'ToeBase'); bone(S + 'ToeBase', S + 'Foot', S + 'Toe_End'); bone(S + 'Toe_End', S + 'ToeBase', tail=Vector(LM[S + 'Toe_End']) + Vector((0, -0.03, 0)))
# 滚转：统一按世界 -Y（前）算，手指按手背（+Z）
for b in arm.edit_bones:
    b.align_roll(Vector((0, 0, 1)) if ('Hand' in b.name or 'Arm' in b.name or 'Shoulder' in b.name) else Vector((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- 自动权重（热扩散） ----------
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
ENDS = {g.name for g in ob.vertex_groups if g.name.endswith(('4', '_End'))}
for v in ob.data.vertices:
    for g in list(v.groups):
        n = ob.vertex_groups[g.group].name
        if n in ENDS:
            par = arm.bones[n].parent.name
            ob.vertex_groups[par].add([v.index], g.weight, 'ADD')
for n in ENDS: ob.vertex_groups.remove(ob.vertex_groups[n])
print('末端骨权重并回父骨', len(ENDS))
vg = {g.name: g.index for g in ob.vertex_groups}
empty = [n for n in vg if not any(g.group == vg[n] for v in ob.data.vertices for g in v.groups if g.weight > 0.01)] if False else []
unw = sum(1 for v in ob.data.vertices if not any(g.weight > 1e-4 for g in v.groups))
print('自动权重完成，无权重顶点', unw)

# ---------- 罩袍下摆：跟两条大腿均分 ----------
G = {n: ob.vertex_groups[n] for n in vg}
def seg_dist(p, a, b):
    a, b = np.array(a), np.array(b); t = np.clip(np.dot(p - a, b - a) / np.dot(b - a, b - a), 0, 1); return np.linalg.norm(p - (a + t * (b - a)))
legX = abs(LM['LeftLeg'][0])
robe = 0
for v in ob.data.vertices:
    p = np.array(v.co[:])
    if not (0.25 * H < p[2] < 0.52 * H) or abs(p[0]) > 0.22 * H: continue
    dl = min(seg_dist(p, LM[S + 'UpLeg'], LM[S + 'Leg']) for S in ('Left', 'Right'))
    # 腿半径约 0.055H（大腿上段粗、膝上细）；离两条腿轴都远，或在两腿之间前后 → 罩袍布片
    zr = (p[2] - 0.25 * H) / (0.27 * H)
    rad = 0.045 * H + 0.02 * H * zr
    if dl < rad: continue
    robe += 1
    t = min(1, max(0, (p[0] / legX + 1) / 2))       # x=-legX → 右腿 0，x=+legX → 左腿 1
    t = 0.5 + (t - 0.5) * 0.8                         # 中片接近 50/50，侧片偏本侧腿
    h = min(1, max(0, (p[2] - 0.40 * H) / (0.12 * H)))   # 腰带附近交给 Hips
    h = h * h * (3 - 2 * h)
    for g in list(v.groups): ob.vertex_groups[g.group].remove([v.index])
    w = {'mixamorig:LeftUpLeg': t * (1 - h), 'mixamorig:RightUpLeg': (1 - t) * (1 - h), 'mixamorig:Hips': h}
    for n, ww in w.items():
        if ww > 1e-3: G[n].add([v.index], ww, 'REPLACE')
print('罩袍下摆顶点', robe)
# 限 4 根骨 + 归一
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_skins=True, export_animations=False, export_yup=True, export_image_format='AUTO')
print('EXPORT', OUT, len(ob.data.vertices), len(ob.data.polygons), len(arm.bones))
