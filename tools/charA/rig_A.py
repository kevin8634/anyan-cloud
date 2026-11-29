# A 组角色（WarriorA / MageA）自动绑骨（Blender 4.3，无界面）——由 rig_hero2.py 推广而来
# 输入：N4D 多视图生成 GLB（三角面 50 万，A 姿势，-Y 朝前，+X = 角色左手）
# 输出：Mixamo 命名骨架（mixamorig:*，65 根，手指每指 3 节 + 指尖端骨）+ 热扩散自动权重 + 修正：
#   手指按最近指骨重分（指间不粘连）/ 下摆（罩袍、长袍）跟两腿 / 法师长发归脊柱—颈—头链 / 法师宽袖归上臂—前臂
# 用法：blender -b --factory-startup -P rig_A.py -- in.glb out.glb kind(warrior|mage) [tri_target]
import bpy, sys, json, math, heapq
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, KIND = argv[0], argv[1], argv[2]
TRI = int(argv[3]) if len(argv) > 3 else 68000
LM_OUT = OUT.replace('.glb', '_landmarks.json')
H = 1.8
MAGE = KIND == 'mage'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC, merge_vertices=True)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
for o in list(bpy.data.objects):
    if o != ob and o.type != 'MESH': pass
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
ob.parent = None
ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix()
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
nm = 'WarriorA_Body' if not MAGE else 'MageA_Body'; ob.name = nm; ob.data.name = nm
# 再按距离合并一次（接缝）
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
def sample_col(ob, NV):
    col = np.zeros((NV, 3))
    try:
        img = None
        for n in ob.material_slots[0].material.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                l = n.inputs['Base Color'].links
                if l: img = l[0].from_node.image
        im = img.copy(); im.scale(1024, 1024)
        px = np.array(im.pixels[:]).reshape(1024, 1024, 4)[:, :, :3]
        bpy.data.images.remove(im)
        uvl = ob.data.uv_layers.active.data
        uv = np.zeros(len(ob.data.loops) * 2); uvl.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        lv = np.zeros(len(ob.data.loops), int); ob.data.loops.foreach_get('vertex_index', lv)
        ix = np.clip((uv[:, 0] % 1) * 1023, 0, 1023).astype(int); iy = np.clip((uv[:, 1] % 1) * 1023, 0, 1023).astype(int)
        c = px[iy, ix]
        cnt = np.bincount(lv, minlength=NV)[:, None]
        for k in range(3): col[:, k] = np.bincount(lv, weights=c[:, k], minlength=NV)
        col /= np.maximum(cnt, 1)
    except Exception as e:
        print('反照率采样失败', e)
    return col
def skin_of(col):
    return (col[:, 0] > col[:, 2] + 0.035) & (col[:, 0] > col[:, 1] + 0.02) & (col[:, 0] > 0.42)
def hand_centers(P, skin):
    x, z = P[:, 0], P[:, 2]; out = {}
    for side, sg in (('Left', 1), ('Right', -1)):
        if MAGE: m = skin & (sg * x > 0.12 * H) & (z > 0.3 * H) & (z < 0.75 * H)
        else: m = (sg * x > (sg * x).max() - 0.05 * H) & (z > 0.3 * H)
        out[side] = P[m].mean(0)
    return out
# 归一：身高 1.8 m，脚底 z=0，x/y 居中（先在原始高模上做）
V = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
mn, mx = V.min(0), V.max(0); s = H / (mx[2] - mn[2])
V2 = np.stack([(V[:, 0] - (mn[0] + mx[0]) / 2) * s, (V[:, 1] - (mn[1] + mx[1]) / 2) * s, (V[:, 2] - mn[2]) * s], 1)
ob.data.vertices.foreach_set('co', V2.ravel()); ob.data.update()
# 减面：两只手（腕以外约 0.09H 内）少减，保住手指形状；其余均匀减
HC = hand_centers(V2, skin_of(sample_col(ob, len(V2))))
hand_raw = np.zeros(len(V2), bool)
for c_ in HC.values(): hand_raw |= np.linalg.norm(V2 - c_, axis=1) < 0.075 * H
tri0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
hfrac = hand_raw.mean()
HAND_KEEP = 0.35                                  # 手部保留比例
r_body = max(0.02, (TRI - tri0 * hfrac * HAND_KEEP) / (tri0 * (1 - hfrac)))
vg_ = ob.vertex_groups.new(name='dec_body'); vg_.add([int(i) for i in np.nonzero(~hand_raw)[0]], 1.0, 'REPLACE')
mod = ob.modifiers.new('dec', 'DECIMATE'); mod.decimate_type = 'COLLAPSE'; mod.ratio = r_body; mod.use_collapse_triangulate = True; mod.vertex_group = 'dec_body'; mod.vertex_group_factor = 1.0
bpy.ops.object.modifier_apply(modifier='dec')
t_mid = sum(len(p.vertices) - 2 for p in ob.data.polygons)
if t_mid > TRI * 1.02:                            # 手部再按比例减到总数达标
    vg2 = ob.vertex_groups.new(name='dec_hand'); vg2.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    mod = ob.modifiers.new('dec2', 'DECIMATE'); mod.decimate_type = 'COLLAPSE'; mod.ratio = TRI / t_mid; mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec2')
for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
tri1 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
print('减面', tri0, '→', tri1, '手部占比', round(float(hfrac), 4), '身体比例', round(r_body, 4), '中间', t_mid)
P = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
x, y, z = P[:, 0], P[:, 1], P[:, 2]
NV = len(P)
adj = [[] for _ in range(NV)]
for e in ob.data.edges:
    a, b = e.vertices; adj[a].append(b); adj[b].append(a)
col = sample_col(ob, NV)
lum = col.mean(1); sat = col.max(1) - col.min(1)
skin = skin_of(col)
print('皮肤点', int(skin.sum()))
np.save(OUT.replace('.glb', '_pc.npy'), np.concatenate([P, col], 1).astype(np.float32))

LM = {}
info = {}
# ---------- 腿（脚印 → 踝；髋→踝连线 → 膝） ----------
for side, sg in (('Left', 1), ('Right', -1)):
    m = (z < 0.03 * H) & (sg * x > 0.0) & (sg * x < 0.2 * H)
    fx, fy = np.median(x[m]), np.median(y[m]); toe_y = np.percentile(y[m], 1); heel_y = np.percentile(y[m], 99)
    az = (0.075 if MAGE else 0.06) * H
    a = np.array([fx, heel_y - (heel_y - toe_y) * 0.25, az])   # 踝在后跟前约 1/4 脚长
    hp = np.array([sg * 0.052 * H, 0.0, 0.505 * H])
    kz = 0.285 * H; t = (hp[2] - kz) / (hp[2] - a[2]); kc = hp + (a - hp) * t
    mk = (np.abs(z - kz) < 0.012) & (np.hypot(x - kc[0], y - kc[1]) < 0.06 * H)
    if mk.sum() > 10: kc[0] = np.median(x[mk]); kc[1] = (np.percentile(y[mk], 5) + np.percentile(y[mk], 95)) / 2
    LM[side + 'UpLeg'] = [hp[0], kc[1] * 0.5, hp[2]]
    LM[side + 'Leg'] = [kc[0], kc[1] - 0.008, kz]
    LM[side + 'Foot'] = list(a)
    LM[side + 'ToeBase'] = [fx, a[1] + (toe_y - a[1]) * 0.62, 0.018 * H]
    LM[side + 'Toe_End'] = [fx, toe_y + 0.01, 0.018 * H]

# ---------- 躯干 ----------
def body_c(zz, w=0.01, xr=0.08):
    m = (np.abs(z - zz) < w) & (np.abs(x) < xr * H)
    yf = np.percentile(y[m], 1); yb = min(np.percentile(y[m], 99), yf + 0.14 * H)
    return (yf + yb) / 2
hip = 0.53 * H
LM['Hips'] = [0, body_c(hip), hip]
for n_, zz in (('Spine', hip + 0.055 * H), ('Spine1', hip + 0.12 * H), ('Spine2', hip + 0.19 * H)):
    LM[n_] = [0, body_c(zz), zz]
SZ = 0.815 * H
LM['Neck'] = [0, body_c(SZ + 0.04 * H, xr=0.04) + 0.005, SZ + 0.04 * H]
LM['Head'] = [0, body_c(SZ + 0.085 * H, xr=0.04) + 0.004, SZ + 0.085 * H]
LM['HeadTop_End'] = [0, LM['Head'][1], z.max()]

# ---------- 手臂 + 手指 ----------
for side, sg in (('Left', 1), ('Right', -1)):
    # 手：法师（袖子比手宽）按皮肤色找手，战士（手套）按最外侧
    if MAGE:
        m = skin & (sg * x > 0.12 * H) & (z > 0.3 * H) & (z < 0.75 * H)
    else:
        m = (sg * x > (sg * x).max() - 0.05 * H) & (z > 0.3 * H)
    hc = P[m].mean(0)
    print(side, '手簇', int(m.sum()), 'hc', np.round(hc,3), '皮肤总数', int(skin.sum()))
    sh0 = np.array([sg * 0.10 * H, LM['Spine2'][1], SZ])
    # 手臂中心线：肩—手连线附近 0.06H 内的点，在 30%~80% 段拟合
    d = hc - sh0; L = np.linalg.norm(d); u = d / L
    rel = P - sh0; t = rel @ u; perp = np.linalg.norm(rel - np.outer(t, u), axis=1)
    am = (t > 0.3 * L) & (t < 0.8 * L) & (perp < 0.05 * H)
    if MAGE: am &= ~((z < hc[2] + 0.02 * H) & (sg * x > hc[0] * sg + 0.02 * H))
    cs = []
    for tt in np.linspace(0.32 * L, 0.78 * L, 10):
        mm = am & (np.abs(t - tt) < 0.008)
        if MAGE:   # 宽袖下垂：手臂中心 = 截面上沿往下 3.2 cm
            mm = (np.abs(t - tt) < 0.008) & (perp < 0.12 * H) & (z > 0.45 * H)
            if mm.sum() > 5:
                q = P[mm]; top = q[:, 2].max(); qq = q[q[:, 2] > top - 0.04]
                cs.append(np.array([np.median(qq[:, 0]), np.median(qq[:, 1]), top - 0.032]))
            continue
        if mm.sum() > 5: cs.append(np.median(P[mm], 0))
    cs = np.array(cs)
    c0 = cs.mean(0); uu = np.linalg.svd(cs - c0)[2][0]
    if uu @ u < 0: uu = -uu
    # 肩关节：中心线上 x = ±0.10H 处
    k = (sg * 0.10 * H - c0[0]) / uu[0]; shj = c0 + uu * k
    # 手尖：手簇里沿手臂方向最远点
    hm = (np.linalg.norm(P - hc, axis=1) < 0.08 * H)
    if MAGE: hm &= skin
    tp = (P - shj) @ uu; tip_t = tp[hm].max()
    # 腕：手尖往里 0.07H~0.13H 内截面（离轴 0.04H 内）最细处
    best = None
    for tt in np.linspace(tip_t - 0.13 * H, tip_t - 0.065 * H, 40):
        ctr = shj + uu * tt
        mm = (np.abs(tp - tt) < 0.004) & (np.linalg.norm((P - shj) - np.outer(tp, uu), axis=1) < 0.045 * H)
        if mm.sum() < 5: continue
        Q = P[mm]; th = np.ptp(Q[:, 0]) + np.ptp(Q[:, 1]) + np.ptp(Q[:, 2])
        if best is None or th < best[0]: best = (th, tt, Q.mean(0))
    _, wt, wp = best
    if MAGE:   # 腕 = 手部皮肤块最靠肩的一端
        hs = np.nonzero(skin & (np.linalg.norm(P - hc, axis=1) < 0.1 * H))[0]
        t3 = np.percentile(tp[hs], 2); sel = hs[tp[hs] < t3 + 0.01]
        wp = P[sel].mean(0); wt = t3 + 0.005
        wp = shj + uu * ((wp - shj) @ uu) + (wp - (shj + uu * ((wp - shj) @ uu))) * 0.5
    print(side, 'shj', np.round(shj,3), 'tip_t', round(float(tip_t),3), 'wp', np.round(wp,3))
    LM[side + 'Arm'] = list(shj)
    LM[side + 'Hand'] = list(wp)
    ep = shj + (wp - shj) * 0.5; ep[1] += 0.006   # 肘稍偏后
    LM[side + 'ForeArm'] = list(ep)
    LM[side + 'Shoulder'] = [sg * 0.025 * H, shj[1] + 0.005, shj[2] + 0.02 * H]
    # 手指：离腕测地距离的局部极大 = 指尖
    ax_ = (wp - shj) / np.linalg.norm(wp - shj)
    tw = (P - wp) @ ax_
    near = np.linalg.norm(P - wp, axis=1)
    ring = (np.abs(tw) < 0.005) & (near < 0.035 * H)
    act = (tw > -0.012) & (near < 0.14 * H)
    if MAGE:                                      # 法师：只在皮肤（手）附近走，袖口布不算（皮肤外扩 3 圈，含手镯 / 腕口）
        sk = skin & (near < 0.14 * H)
        for _ in range(3):
            nb = sk.copy()
            for i in np.nonzero(sk)[0]: nb[adj[i]] = True
            sk = nb
        print(side, '手部皮肤点', int((skin & (near < 0.14 * H)).sum()), '外扩后', int(sk.sum()), '腕环', int((ring & sk).sum()))
        ring &= sk; act &= sk
    ring = np.nonzero(ring)[0]
    # 手可能和腕口不连通（独立网格块）：取 act 里最大的连通块，种子 = 该块里最靠腕的 3%
    seen = np.zeros(NV, bool); best_c = None
    for i0 in np.nonzero(act & (tw > 0.02))[0]:
        if seen[i0]: continue
        st = [i0]; seen[i0] = True; cc = []
        while st:
            k_ = st.pop(); cc.append(k_)
            for j in adj[k_]:
                if act[j] and not seen[j]: seen[j] = True; st.append(j)
        if best_c is None or len(cc) > len(best_c): best_c = cc
    best_c = np.array(best_c)
    if not np.isin(ring, best_c).any() if len(ring) else True:
        thr = np.percentile(tw[best_c], 3); ring = best_c[tw[best_c] <= thr]
        print(side, '腕环改用手块最近端', len(ring), '块大小', len(best_c))
    G = np.full(NV, np.inf); pred = np.full(NV, -1)
    hq = [(0.0, int(i)) for i in ring]
    for i in ring: G[i] = 0
    while hq:
        dd, i = heapq.heappop(hq)
        if dd > G[i]: continue
        for j in adj[i]:
            if not act[j]: continue
            nd = dd + float(np.linalg.norm(P[i] - P[j]))
            if nd < G[j]: G[j] = nd; pred[j] = i; heapq.heappush(hq, (nd, j))
    hand = np.nonzero(np.isfinite(G) & (tw > 0))[0]
    print(side, '可达手部点', len(hand), 'act', int(act.sum()), 'tw>0 act', int((act & (tw > 0)).sum()), 'maxG', float(G[np.isfinite(G)].max()) if np.isfinite(G).any() else -1)
    def ring2(i):
        r = set(adj[i])
        for _ in range(2):
            for j in list(r): r.update(adj[j])
        return r
    cand = [i for i in hand if all(G[i] >= G[j] for j in ring2(i) if np.isfinite(G[j]))]
    cand.sort(key=lambda i: -G[i])
    tips = []
    for sep in (0.013, 0.010, 0.008):
        tips = []
        for i in cand:
            if G[i] < 0.035: break
            if all(np.linalg.norm(P[i] - P[t_]) > sep for t_ in tips): tips.append(i)
            if len(tips) == 5: break
        if len(tips) == 5: break
    note = ''
    if len(tips) < 4: raise SystemExit(f'{side} 只找到 {len(tips)} 个指尖')
    # 拇指 = 与其余指尖方向夹角之和最大者；其余按离拇指尖距离排：食 中 无名 小
    dirs = [(P[t_] - wp) / np.linalg.norm(P[t_] - wp) for t_ in tips]
    ang = [sum(math.acos(max(-1, min(1, float(dirs[i] @ dirs[j])))) for j in range(len(tips)) if j != i) for i in range(len(tips))]
    # A 姿势下手心朝下或朝大腿，拇指都朝前（-Y）：取最靠前的指尖为拇指（夹角法在张开的手上会误判）
    th_i = int(np.argmin([P[t_][1] for t_ in tips])); thumb = tips[th_i]; rest = [t_ for k_, t_ in enumerate(tips) if k_ != th_i]
    rest.sort(key=lambda t_: (P[joint_base(t_)][1] if False else P[t_][1]))   # 拇指在前，其余四指由前到后：食 中 无名 小
    fake = None
    if len(rest) == 3:   # 无名 / 小指粘成一根：小指放在无名指外侧（偏移 0.009）
        note = '无名/小指只找到一个指尖，小指按偏移补'; fake = True
    order = [thumb] + rest
    names = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
    Gmid = G[order[2]]
    def path(i):
        out = [i]
        while pred[out[-1]] >= 0: out.append(pred[out[-1]])
        return out
    def joint_at(pth, g, rad=0.011):
        kk = min(pth, key=lambda i: abs(G[i] - g)); c = P[kk]
        mm = np.array([i for i in hand if abs(G[i] - g) < 0.005 and np.linalg.norm(P[i] - c) < rad])
        return P[mm].mean(0) if len(mm) else c
    for nm_, t_ in zip(names, order):
        pth = path(t_)
        if nm_ == 'Thumb': gs = [0.20 * Gmid, G[t_] * 0.55, G[t_] * 0.80]
        else:
            g1 = Gmid * (0.50 if nm_ == 'Pinky' else 0.53); gs = [g1, g1 + (G[t_] - g1) * 0.45, g1 + (G[t_] - g1) * 0.75]
        pts = [joint_at(pth, g, 0.016 if nm_ == 'Thumb' and g == gs[0] else 0.011) for g in gs] + [P[t_]]
        for i in range(3): LM[f'{side}Hand{nm_}{i+1}'] = list(pts[i])
        LM[f'{side}Hand{nm_}4'] = list(pts[3])
    if fake:
        off = np.array(LM[f'{side}HandRing1']) - np.array(LM[f'{side}HandMiddle1']); off = off / max(1e-6, np.linalg.norm(off)) * 0.009
        for i in range(1, 5): LM[f'{side}HandPinky{i}'] = list(np.array(LM[f'{side}HandRing{i}']) + off)
    info[side] = {'tips': len(tips), 'wrist': list(map(float, wp)), 'G': [float(G[t_]) for t_ in order], 'note': note}
    print(side, '指尖', len(tips), note, 'G', [round(float(G[t_]), 3) for t_ in order])

# 肩关节左右对称（取两侧平均，镜像 x）；肘重新取肩—腕中点
for k_ in ('Arm', 'Shoulder'):
    a_, b_ = np.array(LM['Left' + k_]), np.array(LM['Right' + k_])
    m_ = np.array([(abs(a_[0]) + abs(b_[0])) / 2, (a_[1] + b_[1]) / 2, (a_[2] + b_[2]) / 2])
    LM['Left' + k_] = [m_[0], m_[1], m_[2]]; LM['Right' + k_] = [-m_[0], m_[1], m_[2]]
for S in ('Left', 'Right'):
    e_ = np.array(LM[S + 'Arm']) + (np.array(LM[S + 'Hand']) - np.array(LM[S + 'Arm'])) * 0.5; e_[1] += 0.006
    LM[S + 'ForeArm'] = list(e_)
LM = {k_: [float(a) for a in v] for k_, v in LM.items()}
json.dump({**LM, '_info': info}, open(LM_OUT, 'w'), indent=1)

# ---------- 骨架 ----------
arm = bpy.data.armatures.new('Armature'); ao = bpy.data.objects.new('Armature', arm)
bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
EB = {}
def bone(name, parent, tail_of=None, tail=None):
    b = arm.edit_bones.new('mixamorig:' + name)
    b.head = Vector(LM[name]); b.tail = Vector(LM[tail_of]) if tail_of else Vector(tail)
    if (b.tail - b.head).length < 1e-3: b.tail = b.head + Vector((0, 0, 0.02))
    if parent: b.parent = EB[parent]; b.use_connect = False
    EB[name] = b; return b
bone('Hips', None, 'Spine'); bone('Spine', 'Hips', 'Spine1'); bone('Spine1', 'Spine', 'Spine2'); bone('Spine2', 'Spine1', 'Neck')
bone('Neck', 'Spine2', 'Head'); bone('Head', 'Neck', 'HeadTop_End'); bone('HeadTop_End', 'Head', tail=Vector(LM['HeadTop_End']) + Vector((0, 0, 0.05)))
for S in ('Left', 'Right'):
    bone(S + 'Shoulder', 'Spine2', S + 'Arm'); bone(S + 'Arm', S + 'Shoulder', S + 'ForeArm'); bone(S + 'ForeArm', S + 'Arm', S + 'Hand')
    bone(S + 'Hand', S + 'ForeArm', S + 'HandMiddle1')
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
        bone(f'{S}Hand{f}1', S + 'Hand', f'{S}Hand{f}2'); bone(f'{S}Hand{f}2', f'{S}Hand{f}1', f'{S}Hand{f}3'); bone(f'{S}Hand{f}3', f'{S}Hand{f}2', f'{S}Hand{f}4')
        e = Vector(LM[f'{S}Hand{f}4']); dv = (e - Vector(LM[f'{S}Hand{f}3'])).normalized(); bone(f'{S}Hand{f}4', f'{S}Hand{f}3', tail=e + dv * 0.01)
    bone(S + 'UpLeg', 'Hips', S + 'Leg'); bone(S + 'Leg', S + 'UpLeg', S + 'Foot'); bone(S + 'Foot', S + 'Leg', S + 'ToeBase'); bone(S + 'ToeBase', S + 'Foot', S + 'Toe_End'); bone(S + 'Toe_End', S + 'ToeBase', tail=Vector(LM[S + 'Toe_End']) + Vector((0, -0.03, 0)))
for b in arm.edit_bones:
    b.align_roll(Vector((0, 0, 1)) if ('Hand' in b.name or 'Arm' in b.name or 'Shoulder' in b.name) else Vector((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')
print('骨数', len(arm.bones))

# ---------- 自动权重（热扩散） ----------
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
VG = {g.name: g for g in ob.vertex_groups}
nz = sum(1 for v in ob.data.vertices if not any(g.weight > 1e-4 for g in v.groups))
if nz > 0.05 * NV:
    # 热扩散在多层布料 / 非流形网格上失败 → 兜底：骨段距离反比（4 次方，取最近 3 根）+ 沿网格边平滑 8 轮
    print('热扩散失败顶点', nz, '→ 距离反比权重 + 平滑')
    for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
    sb = [b for b in arm.bones if not b.name.endswith(('4', '_End'))]
    D = np.stack([np.linalg.norm(P - (np.array(b.head_local[:]) + np.outer(np.clip(((P - np.array(b.head_local[:])) @ (np.array(b.tail_local[:]) - np.array(b.head_local[:]))) / max(1e-9, (np.array(b.tail_local[:]) - np.array(b.head_local[:])) @ (np.array(b.tail_local[:]) - np.array(b.head_local[:]))), 0, 1), np.array(b.tail_local[:]) - np.array(b.head_local[:]))), axis=1) for b in sb], 1)
    Wm = 1.0 / np.maximum(D, 0.004) ** 4
    o = np.argsort(-Wm, 1)[:, 3:]; np.put_along_axis(Wm, o, 0, 1)
    Wm /= Wm.sum(1, keepdims=True)
    # 平滑（邻接平均，和自身 50/50）
    deg = np.array([len(a_) for a_ in adj]); rows = np.repeat(np.arange(NV), deg); cols_ = np.concatenate([np.array(a_, int) for a_ in adj if len(a_)] or [np.zeros(0, int)])
    for _ in range(8):
        acc = np.zeros_like(Wm); np.add.at(acc, rows, Wm[cols_])
        Wm = 0.5 * Wm + 0.5 * acc / np.maximum(deg, 1)[:, None]
    for k_, b in enumerate(sb):
        g = ob.vertex_groups.new(name=b.name)
        idx = np.nonzero(Wm[:, k_] > 1e-3)[0]
        for i in idx: g.add([int(i)], float(Wm[i, k_]), 'REPLACE')
VG = {g.name: g for g in ob.vertex_groups}
for b in arm.bones:
    if b.name not in VG: VG[b.name] = ob.vertex_groups.new(name=b.name)
gname = {g.index: g.name for g in ob.vertex_groups}
# 权重读成字典
W = [dict() for _ in range(NV)]
for v in ob.data.vertices:
    for g in v.groups:
        if g.weight > 1e-4: W[v.index][gname[g.group]] = g.weight
def mxn(n): return 'mixamorig:' + n
# 末端骨并回父骨
for w in W:
    for n_ in [n_ for n_ in w if n_.endswith(('4', '_End'))]:
        par = arm.bones[n_].parent.name; w[par] = w.get(par, 0) + w.pop(n_)
unw = [i for i in range(NV) if not W[i]]
print('热扩散后无权重顶点', len(unw))
# 无权重顶点：最近骨段
segs = [(b.name, np.array(b.head_local[:]), np.array(b.tail_local[:])) for b in arm.bones if not b.name.endswith(('4', '_End'))]
def segd(p, a, b):
    ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - (a + np.outer(t, ab) if p.ndim > 1 else a + t * ab), axis=-1)
if unw:
    Pu = P[unw]; D = np.stack([segd(Pu, a, b) for _, a, b in segs], 1); bi = D.argmin(1)
    for k_, i in enumerate(unw): W[i] = {segs[bi[k_]][0]: 1.0}

ARMB = lambda n_: any(s_ in n_ for s_ in ('Arm', 'Hand', 'Shoulder'))
# 离手臂 / 手骨段的距离（判断「真是手臂上的点」还是挨着手的布）
armsegs = [(b.name, np.array(b.head_local[:]), np.array(b.tail_local[:])) for b in arm.bones if ARMB(b.name) and not b.name.endswith('4') and 'Shoulder' not in b.name]
DARM = np.min(np.stack([segd(P, a, b) for _, a, b in armsegs], 1), 1)
handsegs = [(b.name, np.array(b.head_local[:]), np.array(b.tail_local[:])) for b in arm.bones if 'Hand' in b.name and not b.name.endswith('4')]
DHAND = np.min(np.stack([segd(P, a, b) for _, a, b in handsegs], 1), 1)
# ---------- 手指重分：按最近指骨（高斯，σ 很小）→ 指与指不粘 ----------
FB = []
for S in ('Left', 'Right'):
    wp = np.array(LM[S + 'Hand']); shj = np.array(LM[S + 'Arm']); ax_ = (wp - shj) / np.linalg.norm(wp - shj)
    names = [mxn(S + 'Hand')] + [mxn(f'{S}Hand{f}{i}') for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky') for i in (1, 2, 3)]
    sg_ = [(n_, np.array(arm.bones[n_].head_local[:]), np.array(arm.bones[n_].tail_local[:])) for n_ in names]
    # 手掌段：腕 → 中指根
    tw = (P - wp) @ ax_
    hv = np.nonzero((tw > -0.004) & (np.linalg.norm(P - wp, axis=1) < 0.14 * H))[0]
    hv = [i for i in hv if DHAND[i] < 0.02 * H]
    if not hv: continue
    Ph = P[hv]; D = np.stack([segd(Ph, a, b) for _, a, b in sg_], 1)
    for k_, i in enumerate(hv):
        d = D[k_]; o = np.argsort(d)[:2]
        sig = 0.0045
        ww = np.exp(-(d[o] / sig) ** 2) + 1e-9
        if d[o[1]] - d[o[0]] > 0.004: ww = np.array([1.0, 0.0])
        ww = ww / ww.sum()
        # 腕口 5 mm 内跟前臂过渡
        blend = min(1.0, max(0.0, (tw[i] + 0.004) / 0.012))
        nw = {}
        for kk, oo in enumerate(o):
            if ww[kk] > 1e-3: nw[sg_[oo][0]] = ww[kk] * blend
        if blend < 1: nw[mxn(S + 'ForeArm')] = 1 - blend
        W[i] = nw; FB.append(i)
print('手部重分顶点', len(FB))

# ---------- 下摆：跟两条腿（膝上 → 大腿，膝下 → 大腿 / 小腿各半；腰带附近交给 Hips） ----------
def legline(S):
    return [np.array(LM[S + 'UpLeg']), np.array(LM[S + 'Leg']), np.array(LM[S + 'Foot'])]
LL = {S: legline(S) for S in ('Left', 'Right')}
robe = 0
zr_top = 0.52 * H
for i in range(NV):
    p = P[i]
    if not (p[2] < zr_top) or abs(p[0]) > 0.26 * H: continue
    if DARM[i] < 0.028 * H: continue          # 手臂 / 手本身
    dS = {}
    for S in ('Left', 'Right'):
        a, kn, f = LL[S]; dS[S] = min(segd(p, a, kn), segd(p, kn, f))
    dl = min(dS.values())
    zrel = (p[2] - 0.1 * H) / (0.42 * H)
    rad = 0.04 * H + 0.025 * H * max(0, min(1, zrel))   # 腿半径（大腿上段粗）
    if dl < rad: continue
    robe += 1
    legX = abs(LM['LeftLeg'][0])
    t = (dS['Right'] / (dS['Left'] + dS['Right']))            # 离右腿越远越跟左腿
    t = 0.5 + (t - 0.5) * 1.6; t = min(1, max(0, t))
    h = min(1, max(0, (p[2] - 0.42 * H) / (0.10 * H))); h = h * h * (3 - 2 * h)
    kz = LM['LeftLeg'][2]
    lo = min(1, max(0, (kz - p[2]) / (0.12 * H))) * 0.5          # 膝下最多一半给小腿
    nw = {}
    for S, ts in (('Left', t), ('Right', 1 - t)):
        if ts * (1 - h) > 1e-3:
            nw[mxn(S + 'UpLeg')] = ts * (1 - h) * (1 - lo)
            if lo > 0: nw[mxn(S + 'Leg')] = ts * (1 - h) * lo
    if h > 1e-3: nw[mxn('Hips')] = h
    W[i] = nw
print('下摆顶点', robe)

if MAGE:
    # ---------- 长发：浅色低饱和、在背面 → 脊柱—颈—头链（按高度渐变） ----------
    chain = [(0.40 * H, 'Hips'), (0.58 * H, 'Spine'), (0.65 * H, 'Spine1'), (0.73 * H, 'Spine2'), (0.82 * H, 'Neck'), (0.88 * H, 'Head')]
    def chain_w(zz):
        if zz >= chain[-1][0]: return {mxn('Head'): 1.0}
        if zz <= chain[0][0]: return {mxn('Hips'): 1.0}
        for (z0, a), (z1, b) in zip(chain, chain[1:]):
            if z0 <= zz < z1: tt = (zz - z0) / (z1 - z0); return {mxn(a): 1 - tt, mxn(b): tt}
    hair = 0
    for i in range(NV):
        p = P[i]
        if not (0.40 * H < p[2] < 0.90 * H) or abs(p[0]) > 0.14 * H: continue
        if not (lum[i] > 0.55 and sat[i] < 0.18): continue
        yb = body_c(min(p[2], 0.84 * H))
        if p[1] < yb + 0.02 * H and p[2] < 0.82 * H: continue     # 只取背后（脸两侧的鬓发在 0.82H 以上照样归头）
        if any(ARMB(n_) and w_ > 0.5 for n_, w_ in W[i].items()) and abs(p[0]) > 0.11 * H: continue
        W[i] = chain_w(p[2]); hair += 1
    print('长发顶点', hair)
    # ---------- 宽袖：挂在手臂下方的布 → 上臂 / 前臂 ----------
    sleeve = 0
    for S, sg in (('Left', 1), ('Right', -1)):
        shj = np.array(LM[S + 'Arm']); el = np.array(LM[S + 'ForeArm']); wp = np.array(LM[S + 'Hand'])
        u = wp - shj; L = np.linalg.norm(u); u /= L
        for i in range(NV):
            p = P[i]
            if sg * p[0] < 0.135 * H or p[2] < 0.36 * H: continue
            t = (p - shj) @ u
            if not (0.2 * L < t < 0.98 * L): continue
            if np.linalg.norm((p - shj) - t * u) > 0.17 * H: continue
            if any(ARMB(n_) and w_ > 0.6 for n_, w_ in W[i].items()): continue
            tt = min(1, max(0, (t / L - 0.35) / 0.3))
            W[i] = {mxn(S + 'Arm'): 1 - tt, mxn(S + 'ForeArm'): tt} if 0 < tt < 1 else ({mxn(S + 'Arm'): 1.0} if tt <= 0 else {mxn(S + 'ForeArm'): 1.0})
            sleeve += 1
    print('宽袖顶点', sleeve)

# ---------- 写回：限 4 骨 + 归一 ----------
for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
VG = {b.name: ob.vertex_groups.new(name=b.name) for b in arm.bones}
for i, w in enumerate(W):
    it = sorted(w.items(), key=lambda kv: -kv[1])[:4]; sm = sum(v for _, v in it) or 1
    for n_, v in it:
        if v / sm > 1e-3: VG[n_].add([i], v / sm, 'REPLACE')
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_skins=True, export_animations=False, export_yup=True, export_image_format='AUTO')
print('EXPORT', OUT, len(ob.data.vertices), sum(len(p.vertices) - 2 for p in ob.data.polygons), len(arm.bones))
