// ========== 11-28 代码生成角色（Rhett 11-28 22:05）：战士 / 法师写实电影风模型，纯代码程序化生成 ==========
// 不读任何模型文件、不用生图：运行时在 three.js 里按参数生成网格 + 骨架 + 蒙皮权重 + PBR 贴图（cgchar_tex.ts），
// 生成结果交给 chars.ts 的写实模型流水线（与 UBC / Hero2 同一条：UAL + Mixamo 动作库重定向 → 校准 → 挂点）。
//  · 比例：身高 1.80 m、头高 0.24 m（7.5 头身），T 姿势绑定，面朝 +Z、左手在 +X（glTF 习惯）
//  · 骨架：65 根，UBC / UE 骨名（与 Hero2 相同：pelvis、spine_01…、upperarm_l、index_01_l…），五指各 3 节 + 指尖末端骨
//  · 蒙皮：按骨段距离（轴向为主）算权重，每顶点 ≤4 根骨；罩袍 / 法袍下摆随左右大腿；硬甲片按所属骨刚性
//  · 每角色 ≤5 万三角形（实际数见 cgcharStats）
// 本文件只依赖 three 与 cgchar_tex（不 import 游戏模块）。
import * as THREE from 'three';
import { genPbr, PbrSet, steelFn, bronzeFn, clothFn, leatherFn, darkClothFn, skinFn, hairFn, fbm } from './cgchar_tex';

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const g = (x: number) => Math.exp(-x * x);
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------------------------------------------------------------- 骨架
interface BoneDef { n: string; p: string | null; w: V3; c?: string }
function skeletonDefs(): BoneDef[] {
  const D: BoneDef[] = [];
  const add = (n: string, p: string | null, w: V3, c?: string) => D.push({ n, p, w, c });
  add('pelvis', null, v(0, 0.98, 0), 'spine_01'); add('spine_01', 'pelvis', v(0, 1.07, 0)); add('spine_02', 'spine_01', v(0, 1.18, 0.005)); add('spine_03', 'spine_02', v(0, 1.30, 0.005), 'neck_01');
  add('neck_01', 'spine_03', v(0, 1.47, 0)); add('Head', 'neck_01', v(0, 1.565, 0.005)); add('head_end', 'Head', v(0, 1.80, 0.005));
  for (const [s, k] of [['l', 1], ['r', -1]] as const) {
    add(`clavicle_${s}`, 'spine_03', v(0.03 * k, 1.43, 0)); add(`upperarm_${s}`, `clavicle_${s}`, v(0.175 * k, 1.44, -0.01)); add(`lowerarm_${s}`, `upperarm_${s}`, v(0.465 * k, 1.44, -0.01));
    add(`hand_${s}`, `lowerarm_${s}`, v(0.725 * k, 1.44, -0.005), `middle_01_${s}`);
    for (const [f, z, dx, L] of FINGERS) {
      let p = v((0.725 + dx) * k, 1.437, z), par = `hand_${s}`;
      for (let i = 0; i < 4; i++) { const n = i < 3 ? `${f}_0${i + 1}_${s}` : `${f}_04_${s}`; add(n, par, p.clone()); par = n; if (i < 3) p = p.clone().add(v(L[i] * k, 0, 0)); }
    }
    { let p = v((0.725 + 0.022) * k, 1.425, 0.024), par = `hand_${s}`; const d = v(0.5 * k, -0.22, 0.84).normalize();
      for (let i = 0; i < 4; i++) { const n = i < 3 ? `thumb_0${i + 1}_${s}` : `thumb_04_${s}`; add(n, par, p.clone()); par = n; if (i < 3) p = p.clone().addScaledVector(d, THUMB[i]); } }
    add(`thigh_${s}`, 'pelvis', v(0.09 * k, 0.93, 0)); add(`calf_${s}`, `thigh_${s}`, v(0.095 * k, 0.50, 0.005)); add(`foot_${s}`, `calf_${s}`, v(0.10 * k, 0.085, -0.01));
    add(`ball_${s}`, `foot_${s}`, v(0.105 * k, 0.02, 0.12)); add(`toe_end_${s}`, `ball_${s}`, v(0.105 * k, 0.02, 0.19));
  }
  return D;
}
/** [指名, z, 掌长（腕到指根 x）, 三节长] —— 掌心朝下 T 姿势：食指在前（+z）、小指在后 */
const FINGERS: [string, number, number, [number, number, number]][] = [
  ['index', 0.028, 0.094, [0.042, 0.026, 0.021]], ['middle', 0.009, 0.097, [0.046, 0.029, 0.023]],
  ['ring', -0.010, 0.093, [0.043, 0.027, 0.022]], ['pinky', -0.028, 0.085, [0.033, 0.021, 0.018]],
];
const THUMB = [0.036, 0.031, 0.027];

// ---------------------------------------------------------------- 网格积累
interface Mesh { P: number[]; U: number[]; I: number[]; G: number[]; C?: number[] }
const newMesh = (): Mesh => ({ P: [], U: [], I: [], G: [] });
type WFn = (p: V3) => [number, number][];
class Geo { P: number[] = []; N: number[] = []; U: number[] = []; C: number[] = []; I: number[] = []; J: number[] = []; W: number[] = []; hasC = false; }

interface LoftOpt { cap0?: boolean; cap1?: boolean; uRep?: number; vLen?: number; arc?: [number, number]; post?: (p: V3, t: number, th: number) => void; col?: (p: V3) => [number, number, number] }
/** 沿路径扫掠截面：rad(t∈[0,1], θ, 环序号) = 半径；θ=0 在 ref 方向，θ 增加转向 tangent × ref */
function loft(path: V3[], ref: V3, rad: (t: number, th: number, i: number) => number, seg: number, o: LoftOpt = {}): Mesh {
  const m = newMesh(), R = path.length, a0 = o.arc?.[0] ?? 0, a1 = o.arc?.[1] ?? Math.PI * 2;
  const len: number[] = [0]; for (let i = 1; i < R; i++) len.push(len[i - 1] + path[i].distanceTo(path[i - 1]));
  const L = len[R - 1] || 1, vk = o.vLen ? 1 / o.vLen : 1 / L, uRep = o.uRep ?? 1;
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), p = new THREE.Vector3();
  const rings: V3[][] = [];
  for (let i = 0; i < R; i++) {
    T.subVectors(path[Math.min(R - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    N.copy(ref).addScaledVector(T, -ref.dot(T)).normalize(); B.crossVectors(T, N);
    const ring: V3[] = []; const t = len[i] / L;
    for (let j = 0; j <= seg; j++) {
      const th = a0 + (a1 - a0) * j / seg, r = rad(t, th, i);
      p.copy(path[i]).addScaledVector(N, Math.cos(th) * r).addScaledVector(B, Math.sin(th) * r);
      o.post?.(p, t, th);
      m.P.push(p.x, p.y, p.z); m.U.push(j / seg * uRep, len[i] * vk); m.G.push(0); ring.push(p.clone());
    }
    rings.push(ring);
  }
  const W = seg + 1;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; m.I.push(a, a + 1, b, a + 1, b + 1, b); }
  const cap = (i: number, start: boolean) => {
    const c = new THREE.Vector3(); for (let j = 0; j < seg; j++) c.add(rings[i][j]); c.divideScalar(seg);
    const base = m.P.length / 3; m.P.push(c.x, c.y, c.z); m.U.push(0.5, len[i] * vk); m.G.push(1);
    for (let j = 0; j <= seg; j++) { const q = rings[i][j]; m.P.push(q.x, q.y, q.z); m.U.push(0.5 + 0.5 * Math.cos(j / seg * 6.283), len[i] * vk + 0.5 * Math.sin(j / seg * 6.283) * 0.1); m.G.push(1); }
    for (let j = 0; j < seg; j++) start ? m.I.push(base, base + 2 + j, base + 1 + j) : m.I.push(base, base + 1 + j, base + 2 + j);
  };
  if (o.cap0) cap(0, true); if (o.cap1) cap(R - 1, false);
  if (o.col) { m.C = []; for (let i = 0; i < m.P.length; i += 3) m.C.push(...o.col(v(m.P[i], m.P[i + 1], m.P[i + 2]))); }
  return m;
}
const ell = (rx: number, rz: number, th: number) => 1 / Math.sqrt((Math.cos(th) / rx) ** 2 + (Math.sin(th) / rz) ** 2);
/** 按关键点（t, 值…）分段平滑插值 */
function prof(keys: number[][], t: number): number[] {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i], x = sstep(0, 1, (t - a[0]) / (b[0] - a[0])); return a.slice(1).map((va, k) => va + (b[k + 1] - va) * x); }
  return keys[keys.length - 1].slice(1);
}
/** 直线路径（n 段） */
const line = (a: V3, b: V3, n: number) => Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n));
/** 旋转体：axis 方向上 [h, r] 剖面 */
function lathe(o: V3, axis: V3, ref: V3, pr: [number, number][], seg: number, opt: LoftOpt & { sx?: number } = {}): Mesh {
  const d = axis.clone().normalize(), path = pr.map(([h]) => o.clone().addScaledVector(d, h)), sx = opt.sx ?? 1;
  return loft(path, ref, (_t, th, i) => pr[i][1] * ell(1, sx, th), seg, opt);
}
/** 去掉不要的三角形（按三角形重心） */
function keepTris(m: Mesh, f: (c: V3) => boolean): Mesh {
  const I: number[] = [], c = new THREE.Vector3();
  for (let t = 0; t < m.I.length; t += 3) {
    c.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = m.I[t + k] * 3; c.x += m.P[i]; c.y += m.P[i + 1]; c.z += m.P[i + 2]; } c.divideScalar(3);
    if (f(c)) I.push(m.I[t], m.I[t + 1], m.I[t + 2]);
  }
  m.I = I; return m;
}

// ---------------------------------------------------------------- 生成器
export interface CgStats { tris: number; bones: number; mats: number; ms: number }
export const cgcharStats: Record<string, CgStats> = {};
const TEX = new Map<string, PbrSet>();
const tx = (k: string, n: number, f: Parameters<typeof genPbr>[1], nk = 1) => { let t = TEX.get(k); if (!t) { t = genPbr(n, f, nk); TEX.set(k, t); } return t; };

interface MatSpec { tex: PbrSet; double?: boolean; vc?: boolean; emissive?: number; ei?: number; rough?: number; metal?: number; ns?: number }

class Builder {
  defs = skeletonDefs(); idx = new Map<string, number>(); W = new Map<string, V3>(); geos = new Map<string, Geo>(); child = new Map<string, string>();
  constructor() {
    this.defs.forEach((d, i) => { this.idx.set(d.n, i); this.W.set(d.n, d.w); });
    for (const d of this.defs) { if (d.c) this.child.set(d.n, d.c); else if (d.p && !this.child.has(d.p)) this.child.set(d.p, d.n); }
  }
  seg(n: string): [V3, V3] { const a = this.W.get(n)!, c = this.child.get(n); return [a, c ? this.W.get(c)! : a.clone().add(v(0, 0.02, 0))]; }
  /** 轴向距离权重：kr = 径向距离的分量（0 只看沿骨方向；腿等并排骨用 1） */
  axial(cands: string[], kr = 0.2, pow = 4): WFn {
    const S = cands.map(n => [this.idx.get(n)!, ...this.seg(n)] as [number, V3, V3]);
    const ab = new THREE.Vector3(), ap = new THREE.Vector3();
    return p => {
      const out: [number, number][] = [];
      for (const [i, a, b] of S) {
        ab.subVectors(b, a); const L2 = ab.lengthSq() || 1e-6; ap.subVectors(p, a); const t = ap.dot(ab) / L2, L = Math.sqrt(L2);
        const ax = t < 0 ? -t * L : t > 1 ? (t - 1) * L : 0, rad = ap.addScaledVector(ab, -clamp(t)).length();
        out.push([i, 1 / Math.pow(Math.hypot(ax, rad * kr) + 0.012, pow)]);
      }
      return norm4(out);
    };
  }
  rigid(n: string): WFn { const i = this.idx.get(n)!; return () => [[i, 1]]; }
  mix(parts: [WFn, number][]): WFn { return p => { const acc = new Map<number, number>(); for (const [f, k] of parts) for (const [i, w] of f(p)) acc.set(i, (acc.get(i) ?? 0) + w * k); return norm4([...acc]); }; }
  /** 下摆：上沿随骨盆，往下渐随左右大腿（按 x 分配），lo = 完全随腿的高度 */
  skirt(top: number, lo: number, k = 0.85): WFn {
    const P = this.idx.get('pelvis')!, TL = this.idx.get('thigh_l')!, TR = this.idx.get('thigh_r')!;
    return p => { const s = sstep(top, lo, p.y) * k, wl = clamp(0.5 + p.x / 0.17); return norm4([[P, 1 - s], [TL, s * wl], [TR, s * (1 - wl)]]); };
  }
  emit(mat: string, m: Mesh, w: WFn) {
    let G = this.geos.get(mat); if (!G) { G = new Geo(); this.geos.set(mat, G); }
    const base = G.P.length / 3, n = m.P.length / 3;
    // 平滑法线：同一部件内按位置焊接（接缝不露棱），G 组号不同不焊（端盖硬边）
    const fn = new Float32Array(n * 3), key = new Map<string, number[]>();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let t = 0; t < m.I.length; t += 3) {
      const [i0, i1, i2] = [m.I[t], m.I[t + 1], m.I[t + 2]];
      a.fromArray(m.P, i0 * 3); b.fromArray(m.P, i1 * 3); c.fromArray(m.P, i2 * 3);
      e1.subVectors(b, a).cross(e2.subVectors(c, a));
      for (const i of [i0, i1, i2]) { fn[i * 3] += e1.x; fn[i * 3 + 1] += e1.y; fn[i * 3 + 2] += e1.z; }
    }
    for (let i = 0; i < n; i++) { const k = `${m.G[i]}|${Math.round(m.P[i * 3] * 2e4)},${Math.round(m.P[i * 3 + 1] * 2e4)},${Math.round(m.P[i * 3 + 2] * 2e4)}`; let l = key.get(k); if (!l) key.set(k, l = []); l.push(i); }
    for (const l of key.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += fn[i * 3]; y += fn[i * 3 + 1]; z += fn[i * 3 + 2]; } for (const i of l) { fn[i * 3] = x; fn[i * 3 + 1] = y; fn[i * 3 + 2] = z; } }
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      p.fromArray(m.P, i * 3); G.P.push(p.x, p.y, p.z);
      a.set(fn[i * 3], fn[i * 3 + 1], fn[i * 3 + 2]).normalize(); G.N.push(a.x || 0, a.y || 1, a.z || 0);
      G.U.push(m.U[i * 2], m.U[i * 2 + 1]);
      if (m.C) { G.hasC = true; G.C.push(m.C[i * 3], m.C[i * 3 + 1], m.C[i * 3 + 2]); } else G.C.push(1, 1, 1);
      const ws = w(p); for (let k = 0; k < 4; k++) { G.J.push(ws[k]?.[0] ?? 0); G.W.push(ws[k]?.[1] ?? 0); }
    }
    for (const i of m.I) G.I.push(base + i);
  }
  build(name: string, mats: Record<string, MatSpec>, t0: number): THREE.Group {
    const root = new THREE.Group(); root.name = name;
    const arm = new THREE.Group(); arm.name = 'Armature'; root.add(arm);
    const bones = this.defs.map(d => { const b = new THREE.Bone(); b.name = d.n; return b; });
    this.defs.forEach((d, i) => { const pb = d.p ? bones[this.idx.get(d.p)!] : null; const pw = d.p ? this.W.get(d.p)! : v(0, 0, 0); bones[i].position.copy(d.w).sub(pw); (pb ?? arm).add(bones[i]); });
    root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(bones);
    let tris = 0;
    for (const [k, G] of this.geos) {
      const s = mats[k]; if (!s) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(G.U, 2));
      if (s.vc) geo.setAttribute('color', new THREE.Float32BufferAttribute(G.C, 3));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(G.J, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(G.W, 4));
      geo.setIndex(G.I); geo.computeBoundingSphere(); tris += G.I.length / 3;
      const m = new THREE.MeshStandardMaterial({ name: `CG_${k}`, map: s.tex.map, normalMap: s.tex.normalMap, roughnessMap: s.tex.orm, metalnessMap: s.tex.orm, roughness: s.rough ?? 1, metalness: s.metal ?? 1,
        side: s.double || s.tex.alpha ? THREE.DoubleSide : THREE.FrontSide, alphaTest: s.tex.alpha ? 0.5 : 0, vertexColors: !!s.vc });
      m.normalScale.set(s.ns ?? 1, s.ns ?? 1);
      if (s.emissive !== undefined) { m.emissive.setHex(s.emissive); m.emissiveIntensity = s.ei ?? 1; }
      const sm = new THREE.SkinnedMesh(geo, m); sm.name = `${name}_${k}`; sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
      root.add(sm); sm.bind(skel, new THREE.Matrix4());
    }
    cgcharStats[name] = { tris, bones: bones.length, mats: this.geos.size, ms: Math.round(performance.now() - t0) };
    return root;
  }
}
function norm4(a: [number, number][]): [number, number][] {
  a.sort((x, y) => y[1] - x[1]); const r = a.slice(0, 4); const s = r.reduce((q, x) => q + x[1], 0) || 1; return r.map(([i, w]) => [i, w / s]);
}

// ---------------------------------------------------------------- 共用部件
const S = [['l', 1], ['r', -1]] as const;
type Side = typeof S[number];

/** 头（含五官顶点色）、眼、耳；beard = 胡茬强度，gaunt = 颧下凹陷 */
function head(B: Builder, o: { beard: number; gaunt: number; skin: string; eye: string }) {
  const C = v(0, 1.685, 0.012), RX = 0.074, RY = 0.118, RZ = 0.098, rings = 52, seg = 60;
  const path = Array.from({ length: rings + 1 }, (_, i) => v(C.x, C.y - RY * Math.cos(Math.PI * i / rings), C.z));
  const face = (p: V3) => {
    const x = p.x - C.x, y = p.y - C.y, yn = y / RY; let z = p.z - C.z; let sx = 1;
    if (yn < -0.1) sx *= 1 - 0.30 * sstep(-0.1, -1, yn);
    if (z < 0) z *= 1 - 0.32 * sstep(-0.15, -1, yn);
    if (z > 0 && yn > 0.3) z *= 1 - 0.12 * (yn - 0.3);
    let nx = x * sx;
    const fr = sstep(0.0, 0.05, z), ax = Math.abs(nx);
    let dz = 0;
    dz += 0.007 * g(nx / 0.05) * g((y - 0.036) / 0.011);                                     // 眉弓
    dz -= 0.011 * g((ax - 0.031) / 0.015) * g((y - 0.012) / 0.012);                          // 眼窝
    const nw = 0.007 + 0.009 * sstep(0.02, -0.04, y);
    dz += (0.004 + 0.021 * sstep(0.022, -0.036, y)) * g(nx / nw) * (y > -0.036 ? 1 : g((y + 0.036) / 0.006));   // 鼻梁 → 鼻尖
    dz += 0.007 * g((ax - 0.014) / 0.006) * g((y + 0.04) / 0.007);                            // 鼻翼
    const ck = 0.006 * g((ax - 0.046) / 0.015) * g((y + 0.004) / 0.016); dz += ck; nx += Math.sign(nx) * ck * 0.6;   // 颧骨
    dz -= o.gaunt * g((ax - 0.045) / 0.014) * g((y + 0.04) / 0.015);                          // 颧下凹陷
    dz += 0.006 * g(nx / 0.021) * g((y + 0.061) / 0.008) - 0.002 * g(nx / 0.02) * g((y + 0.066) / 0.0025);   // 嘴唇 + 口缝
    dz += 0.009 * g(nx / 0.022) * g((y + 0.097) / 0.012);                                     // 下巴
    dz -= 0.004 * g((y + 0.03) / 0.01) * g((ax - 0.022) / 0.01);                              // 法令纹
    p.set(C.x + nx, p.y, C.z + z + dz * fr);
  };
  const col = (p: V3): [number, number, number] => {
    const x = Math.abs(p.x - C.x), y = p.y - C.y, z = p.z - C.z; let r = 1, gg = 1, b = 1;
    const sock = g((x - 0.031) / 0.017) * g((y - 0.012) / 0.014) * sstep(0.02, 0.06, z); r -= sock * 0.28; gg -= sock * 0.32; b -= sock * 0.3;
    const lip = g(x / 0.02) * g((y + 0.062) / 0.0065) * sstep(0.04, 0.08, z); r -= lip * 0.1; gg -= lip * 0.3; b -= lip * 0.26;
    const brow = sstep(0.012, 0.018, x) * (1 - sstep(0.048, 0.056, x)) * g((y - 0.033 + x * 0.05) / 0.0045) * sstep(0.04, 0.07, z);
    const n = fbm(p.x * 3 + 0.5, p.y * 3, 40, 2, 7);
    const beard = o.beard * sstep(-0.035, -0.06, y) * sstep(0.0, 0.03, z + 0.03) * (0.6 + 0.4 * n) * (1 - 0.7 * lip) + o.beard * g((y + 0.048) / 0.006) * g(x / 0.028) * sstep(0.06, 0.08, z) * 0.8;
    const dk = Math.max(brow * 0.85, beard * 0.62); r = r * (1 - dk) + 0.10 * dk; gg = gg * (1 - dk) + 0.085 * dk; b = b * (1 - dk) + 0.075 * dk;
    return [r, gg, b];
  };
  const h = loft(path, v(0, 0, 1), (t, th) => { const s = Math.max(1e-3, Math.sin(Math.PI * t)); return s * ell(RZ, RX, th); }, seg, { post: face, col, uRep: 2, vLen: 0.25 });
  B.emit(o.skin, h, B.axial(['neck_01', 'Head'], 0.1));
  // 颈
  B.emit(o.skin, loft(line(v(0, 1.43, 0.0), v(0, 1.62, 0.012), 8), v(0, 0, 1), (t, th) => ell(0.054 - t * 0.008, 0.05 - t * 0.006, th) * (1 + 0.06 * g((th - 0.0) / 0.4) * sstep(0.3, 0.6, t)), 24, { uRep: 2, vLen: 0.25 }), B.axial(['spine_03', 'neck_01', 'Head'], 0.1));
  // 耳
  for (const [, k] of S) { const e = lathe(v(0.071 * k, 1.682, -0.004), v(0, 1, 0), v(0, 0, 1), [[-0.03, 0.001], [-0.024, 0.012], [-0.01, 0.019], [0.008, 0.02], [0.022, 0.014], [0.03, 0.001]], 14, { sx: 0.35, cap0: true, cap1: true });
    B.emit(o.skin, e, B.rigid('Head')); }
  // 眼球：顶点色画虹膜 / 瞳孔
  for (const [, k] of S) {
    const c = v(0.031 * k, 1.697, 0.083), r = 0.0118;
    const e = loft(Array.from({ length: 17 }, (_, i) => c.clone().add(v(0, 0, -r * Math.cos(Math.PI * i / 16)))), v(0, 1, 0), (t) => Math.max(1e-4, r * Math.sin(Math.PI * t)), 20,
      { col: p => { const d = p.clone().sub(c).normalize().z; return d > 0.965 ? [0.02, 0.02, 0.02] : d > 0.86 ? [0.22, 0.17, 0.12] : [0.92, 0.9, 0.86]; } });
    B.emit(o.eye, e, B.rigid('Head'));
  }
  return { C, RX, RY, RZ };
}

/** 一只手：掌 + 五指（每指 3 节，指间分开）；glove = 掌和第一节用手套材质（半指） */
function hand(B: Builder, [s, k]: Side, skin: string, glove: string | null, thin = 1) {
  const wx = 0.718 * k, y = 1.437;
  const palm = loft(line(v(wx, y, -0.002), v((0.725 + 0.09) * k, y, 0.0), 6), v(0, 1, 0), (t, th) => ell((0.0165 - t * 0.003) * thin, (0.040 + t * 0.007) * thin, th), 24, { cap0: true, cap1: true, vLen: 0.1 });
  B.emit(glove ?? skin, palm, B.axial([`lowerarm_${s}`, `hand_${s}`, `index_01_${s}`, `middle_01_${s}`, `ring_01_${s}`, `pinky_01_${s}`, `thumb_01_${s}`], 0.3));
  const fin = (f: string) => {
    const pts = [1, 2, 3, 4].map(i => B.W.get(`${f}_0${i}_${s}`)!); const big = f === 'thumb' ? 1.25 : f === 'pinky' ? 0.85 : 1;
    const w = B.axial([`hand_${s}`, `${f}_01_${s}`, `${f}_02_${s}`, `${f}_03_${s}`], 0.2, 5);
    const r0 = 0.0098 * big * thin, start = f === 'thumb' ? pts[0].clone().lerp(pts[1], -0.15) : pts[0].clone().lerp(pts[1], -0.25);
    if (glove) {   // 第一节手套 + 其余皮肤
      B.emit(glove, loft(line(start, pts[1].clone().lerp(pts[2], 0.08), 5), v(0, 1, 0), (t, th) => ell(r0 * 1.12, r0 * 1.12, th) * (1 + 0.04 * Math.sin(t * 9)), 12, { cap0: true, cap1: true, vLen: 0.05 }), w);
      B.emit(skin, loft([...line(pts[1], pts[2], 4), ...line(pts[2], pts[3], 4).slice(1)], v(0, 1, 0), (t, th) => ell(r0 * (0.98 - 0.22 * t) * (1 - 0.85 * sstep(0.86, 1, t)) + 1e-4, r0 * (1 - 0.2 * t) * (1 - 0.85 * sstep(0.86, 1, t)) + 1e-4, th) * (1 + 0.07 * g((t - 0.48) / 0.07)), 12, { vLen: 0.05 }), w);
    } else {
      B.emit(skin, loft([...line(start, pts[1], 4), ...line(pts[1], pts[2], 4).slice(1), ...line(pts[2], pts[3], 4).slice(1)], v(0, 1, 0),
        (t, th) => ell(r0 * (1 - 0.25 * t) * (1 - 0.85 * sstep(0.9, 1, t)) + 1e-4, r0 * (1.05 - 0.25 * t) * (1 - 0.85 * sstep(0.9, 1, t)) + 1e-4, th) * (1 + 0.07 * g((t - 0.38) / 0.05) + 0.06 * g((t - 0.68) / 0.05)), 12, { cap0: true, vLen: 0.05 }), w);
    }
    // 指甲
    const nb = pts[2].clone().lerp(pts[3], 0.45), nd = pts[3].clone().sub(pts[2]).normalize();
    B.emit(skin, lathe(nb.clone().add(v(0, r0 * 0.62, 0)), nd, v(0, 1, 0), [[0, 0.0001], [0.002, r0 * 0.55], [0.008, r0 * 0.6], [0.012, r0 * 0.4], [0.013, 0.0001]], 8, { sx: 0.3 }), w);
  };
  for (const [f] of FINGERS) fin(f); fin('thumb');
}

/** 一条手臂的套筒（袖子 / 护臂）：x 从 a 到 b，半径曲线 rk */
function armTube(B: Builder, [s, k]: Side, mat: string, a: number, b: number, rk: number[][], seg = 26, o: LoftOpt = {}) {
  const p = line(v(a * k, 1.44, -0.008), v(b * k, 1.44, -0.006), Math.max(6, Math.round((b - a) / 0.012)));
  B.emit(mat, loft(p, v(0, 1, 0), (t, th) => { const [ry, rz] = prof(rk, t); return ell(ry, rz ?? ry, th); }, seg, { vLen: 0.25, ...o }),
    B.axial([`clavicle_${s}`, `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], 0.15));
}
/** 腿套筒：y 从 a 到 b（往下） */
function legTube(B: Builder, [s, k]: Side, mat: string, a: number, b: number, rk: number[][], seg = 28, o: LoftOpt = {}, w?: WFn) {
  const x = (y: number) => (0.09 + (0.93 - y) * 0.012) * k, z = (y: number) => 0.005 * sstep(0.9, 0.5, y) - 0.012 * sstep(0.5, 0.1, y);
  const n = Math.max(6, Math.round((a - b) / 0.014)), p = Array.from({ length: n + 1 }, (_, i) => { const y = a + (b - a) * i / n; return v(x(y), y, z(y)); });
  B.emit(mat, loft(p, v(0, 0, 1), (t, th) => { const [rx, rz, fr] = prof(rk, t); return ell(rx, rz ?? rx, th) * (1 + (fr ?? 0) * g(th / 0.5)); }, seg, { vLen: 0.25, ...o }),
    w ?? B.axial([`thigh_${s}`, `calf_${s}`, `foot_${s}`], 0.6));
}
/** 靴 / 鞋 */
function foot(B: Builder, [s, k]: Side, mat: string, big = 1) {
  const x = 0.103 * k, p = [v(x, 0.05, -0.075), v(x, 0.06, -0.045), v(x, 0.06, 0.0), v(x, 0.05, 0.06), v(x, 0.038, 0.12), v(x, 0.03, 0.17), v(x, 0.026, 0.205)];
  const r = [[0, 0.03, 0.038], [0.15, 0.05, 0.046], [0.35, 0.058, 0.048], [0.6, 0.045, 0.052], [0.8, 0.032, 0.05], [1, 0.02, 0.03]];
  B.emit(mat, loft(p, v(0, 1, 0), (t, th) => { const [ry, rx] = prof(r, t); return ell(ry * big, rx * big, th) * (Math.sin(th) < -0.9 ? 1 : 1); }, 24, { cap0: true, cap1: true, vLen: 0.2,
    post: q => { if (q.y < 0.004) q.y = 0.004; } }), B.axial([`calf_${s}`, `foot_${s}`, `ball_${s}`], 0.3));
}
/** 钟形剖面（肩甲 / 护符 / 小铜铃）：h 0→1 从钟顶到钟口 */
const BELL: [number, number][] = [[0, 0.0001], [0.04, 0.22], [0.1, 0.32], [0.3, 0.36], [0.55, 0.42], [0.75, 0.55], [0.88, 0.72], [0.95, 0.8], [1, 0.82], [1.02, 0.78]];
const bell = (sz: number, rk = 1) => BELL.map(([h, r]) => [h * sz, r * sz * rk] as [number, number]);

// ---------------------------------------------------------------- 战士
export function makeCgWarrior(): THREE.Group {
  const t0 = performance.now(); seed = 7; const B = new Builder();
  const mats: Record<string, MatSpec> = {
    steel: { tex: tx('steelT', 512, steelFn(true), 1.2) }, steelD: { tex: tx('steelT', 512, steelFn(true), 1.2), double: true },
    bronze: { tex: tx('bronzeW', 512, bronzeFn(0.3), 1.4), double: true },
    cloth: { tex: tx('clothEmb', 512, clothFn(true, [0.74, 0.68, 0.56], 1), 0.8) }, rag: { tex: tx('clothRag', 512, clothFn(false, [0.68, 0.62, 0.5], 1.4), 0.8) },
    leather: { tex: tx('leather', 256, leatherFn(1), 1) }, trousers: { tex: tx('trousers', 256, darkClothFn([0.075, 0.068, 0.062], false), 0.8) },
    skin: { tex: tx('skin', 256, skinFn, 0.5), vc: true, ns: 0.6 }, hair: { tex: tx('hairW', 256, hairFn([0.07, 0.055, 0.045]), 1.2), double: true },
    eye: { tex: tx('eye', 64, (_u, _v, o) => { o.r = o.g = o.b = 1; o.ro = 0.12; o.me = 0; }), vc: true },
  };
  // 头 / 发
  const H = head(B, { beard: 0.75, gaunt: 0.003, skin: 'skin', eye: 'eye' });
  const hairMask = (c: V3) => { const y = (c.y - H.C.y) / H.RY, z = c.z - H.C.z, x = Math.abs(c.x); return z < -0.02 ? y > -0.42 : z < 0.03 ? y > (x > 0.06 ? 0.05 : -0.2) : y > 0.42 + 0.2 * sstep(0.03, 0.0, x) * 0; };
  const hp = Array.from({ length: 31 }, (_, i) => v(H.C.x, H.C.y - H.RY * Math.cos(Math.PI * i / 30), H.C.z - 0.004));
  B.emit('hair', keepTris(loft(hp, v(0, 0, 1), (t, th) => Math.max(1e-3, Math.sin(Math.PI * t)) * ell(H.RZ + 0.012, H.RX + 0.01, th) * (1 + 0.05 * fbm(th / 6.283, t, 6, 2, 9)), 40, { vLen: 0.25 }), hairMask), B.rigid('Head'));
  for (let i = 0; i < 46; i++) {   // 乱发簇：沿头皮往后 / 往下梳
    const a = rnd() * Math.PI * 2, e = 0.25 + rnd() * 0.65, dir = v(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const p0 = H.C.clone().add(v(dir.x * (H.RX + 0.008), dir.y * (H.RY + 0.006), dir.z * (H.RZ + 0.008)));
    if (!hairMask(p0) || (dir.z > 0.6 && dir.y < 0.55)) continue;
    const fl = v(-dir.x * 0.2 + (rnd() - 0.5) * 0.3, -0.6 - rnd() * 0.3, -0.75 + (dir.z > 0 ? 0.5 : 0)).normalize(), len = 0.035 + rnd() * 0.04;
    const tip = p0.clone().addScaledVector(fl, len).addScaledVector(dir, 0.008);
    B.emit('hair', loft([p0.clone().addScaledVector(dir, -0.004), p0.clone().lerp(tip, 0.5).addScaledVector(dir, 0.01), tip], dir, (t, th) => (0.011 * (1 - t) + 0.0015) * ell(1, 0.45, th), 8, { cap1: true, vLen: 0.08 }), B.rigid('Head'));
  }
  // 躯干：胸甲（前脊 + 收腰）
  const tk = [[0, 0.168, 0.118], [0.12, 0.158, 0.114], [0.33, 0.172, 0.128], [0.58, 0.198, 0.138], [0.78, 0.205, 0.128], [0.92, 0.17, 0.105], [1, 0.11, 0.085]];
  const torsoW = (() => { const sp = B.axial(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'], 0.05); const cl = B.idx.get('clavicle_l')!, cr = B.idx.get('clavicle_r')!;
    return (p: V3) => { const k = sstep(0.1, 0.19, Math.abs(p.x)) * sstep(1.32, 1.42, p.y) * 0.65; return norm4([...sp(p).map(([i, w]) => [i, w * (1 - k)] as [number, number]), [p.x > 0 ? cl : cr, k]]); }; })();
  const cuirR = (t: number, th: number) => { const [rx, rz] = prof(tk, t); return ell(rz, rx, th) * (1 + 0.05 * g(th / 0.22) * sstep(0.15, 0.4, t) * (1 - sstep(0.85, 1, t)) - 0.02 * g((th - Math.PI) / 0.3)); };
  B.emit('steel', loft(line(v(0, 0.965, 0), v(0, 1.47, -0.01), 30), v(0, 0, 1), cuirR, 48, { uRep: 3, vLen: 0.5 }), torsoW);
  // 胸甲下的腰甲片（三层叠片）
  for (let i = 0; i < 3; i++) { const y0 = 0.995 - i * 0.045, sc = 1.0 + i * 0.05;
    B.emit('steelD', lathe(v(0, y0, 0), v(0, -1, 0), v(0, 0, 1), [[0, 0.172 * sc], [0.03, 0.178 * sc], [0.06, 0.188 * sc]], 44, { sx: 0.72, uRep: 4, vLen: 0.3 }), torsoW); }
  // 护颈（青铜）
  B.emit('bronze', lathe(v(0, 1.405, -0.005), v(0, 1, 0), v(0, 0, 1), [[0, 0.118], [0.03, 0.108], [0.07, 0.085], [0.105, 0.072], [0.125, 0.073]], 40, { sx: 0.82, uRep: 3, vLen: 0.12 }), B.axial(['spine_03', 'neck_01'], 0.1));
  // 钟形青铜肩甲 + 下层钢片
  for (const sd of S) { const [s, k] = sd;
    const cl = B.idx.get(`clavicle_${s}`)!, ua = B.idx.get(`upperarm_${s}`)!, o = v(0.12 * k, 1.545, -0.01), ax = v(0.82 * k, -0.57, 0);
    const w: WFn = p => { const t = clamp(p.clone().sub(o).dot(ax.clone().normalize()) / 0.2); return [[cl, 0.75 - t * 0.45], [ua, 0.25 + t * 0.45]]; };
    B.emit('bronze', lathe(o, ax, v(0, 0, 1), bell(0.21, 0.78), 36, { sx: 0.92, uRep: 2, vLen: 0.25 }), w);
    B.emit('bronze', lathe(o.clone().addScaledVector(ax.clone().normalize(), 0.03), ax, v(0, 0, 1), [[0, 0.0001], [0.012, 0.022], [0.02, 0.0001]], 16), w);   // 钟顶钮
    B.emit('steelD', lathe(o.clone().addScaledVector(ax.clone().normalize(), 0.14), ax, v(0, 0, 1), [[0, 0.15], [0.035, 0.165], [0.06, 0.168]], 32, { sx: 0.9, uRep: 2 }), w);
  }
  // 罩袍前后片（绣钟纹、下摆撕裂）+ 腰下破布裙
  const zFront = (y: number, x: number, back: boolean) => { const t = clamp((y - 0.965) / 0.505); return (back ? -1 : 1) * (prof(tk, t)[1] * (1 + (back ? -0.02 : 0.05 * sstep(0.15, 0.4, t))) + 0.011) * Math.sqrt(Math.max(0.3, 1 - (x / prof(tk, t)[0]) ** 2)); };
  for (const back of [false, true]) {
    const m = newMesh(), nx = 10, ny = 44, y0 = 1.39, y1 = 0.36;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, y = y0 + (y1 - y0) * j / ny, hw = 0.1 + 0.012 * sstep(0.97, 0.5, y), x = (u - 0.5) * 2 * hw;
      let z = y > 0.97 ? zFront(y, x, back) : (back ? -1 : 1) * (0.128 + (0.97 - y) * 0.09 + 0.006 * Math.sin(u * 9 + y * 20));
      if (y > 0.93 && y < 0.97) z = (back ? -1 : 1) * Math.max(Math.abs(z), 0.13);
      m.P.push(back ? -x : x, y, z); m.U.push(u, j / ny); m.G.push(0);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; back ? m.I.push(a, b, a + 1, a + 1, b, b + 1) : m.I.push(a, a + 1, b, a + 1, b + 1, b); }
    const sk = B.skirt(0.97, 0.5), tw = torsoW; B.emit('cloth', m, p => p.y > 0.97 ? tw(p) : sk(p));
  }
  B.emit('rag', lathe(v(0, 1.0, 0), v(0, -1, 0), v(0, 0, 1), [[0, 0.178], [0.1, 0.205], [0.25, 0.235], [0.42, 0.262]], 48,
    { sx: 0.74, uRep: 2, post: (p, t, th) => { p.x *= 1 + 0.03 * Math.sin(th * 11) * t; p.z *= 1 + 0.03 * Math.sin(th * 11) * t; } }), B.skirt(0.97, 0.55));
  // 腰带 + 青铜扣
  B.emit('leather', lathe(v(0, 0.95, 0), v(0, 1, 0), v(0, 0, 1), [[0, 0.181], [0.005, 0.186], [0.048, 0.186], [0.053, 0.181]], 44, { sx: 0.74, uRep: 4 }), B.rigid('pelvis'));
  for (const [x, a] of [[0, 0], [0.11, 0.62], [-0.11, -0.62], [0.075, 0.38]] as const) {
    const n = v(Math.sin(a), 0, Math.cos(a)), c = v(0, 0.975, 0).addScaledVector(n, 0.142 + Math.abs(x) * 0.12); c.x = x || c.x;
    B.emit('bronze', lathe(c, n, v(0, 1, 0), [[0, 0.03], [0.005, 0.032], [0.011, 0.025], [0.016, 0.012], [0.018, 0.0001]], 20, { cap0: true }), B.rigid('pelvis'));
  }
  // 手臂：衬袖 + 皮护臂（带扣环）+ 半指手套
  for (const sd of S) {
    armTube(B, sd, 'trousers', 0.15, 0.49, [[0, 0.064, 0.062], [0.3, 0.06, 0.058], [0.65, 0.052, 0.05], [1, 0.047, 0.046]]);
    for (const x of [0.27, 0.35]) armTube(B, sd, 'leather', x, x + 0.04, [[0, 0.064], [0.5, 0.066], [1, 0.064]].map(([t, r]) => [t, r * (1 - (x - 0.27) * 0.6), r * (1 - (x - 0.27) * 0.6)]), 24, { cap0: true });
    armTube(B, sd, 'leather', 0.475, 0.715, [[0, 0.054, 0.052], [0.25, 0.057, 0.055], [1, 0.042, 0.04]], 26, { cap0: true, cap1: true });
    for (const x of [0.53, 0.6, 0.67]) armTube(B, sd, 'bronze', x, x + 0.012, [[0, 0.06 - (x - 0.53) * 0.2], [1, 0.06 - (x - 0.53) * 0.2]], 20);
    hand(B, sd, 'skin', 'leather');
  }
  // 腿：深色裤 + 护膝 + 钢胫甲 + 靴
  for (const sd of S) { const [s, k] = sd;
    legTube(B, sd, 'trousers', 0.98, 0.49, [[0, 0.094, 0.092], [0.3, 0.088, 0.085], [0.7, 0.068, 0.066], [1, 0.06, 0.058]], 28, {}, B.axial(['pelvis', `thigh_${s}`, `calf_${s}`], 0.6));
    legTube(B, sd, 'steel', 0.485, 0.1, [[0, 0.064, 0.064, 0.1], [0.25, 0.068, 0.07, 0.1], [0.75, 0.05, 0.05, 0.08], [1, 0.05, 0.052, 0.05]], 30, { cap0: true, uRep: 2 });
    for (const y of [0.42, 0.28, 0.16]) legTube(B, sd, 'leather', y, y - 0.022, [[0, 0.07 - (0.42 - y) * 0.08], [1, 0.07 - (0.42 - y) * 0.08]], 22);
    const kn = v(0.096 * k, 0.505, 0.04);
    B.emit('steelD', lathe(kn, v(0, 0.1, 1), v(0, 1, 0), [[0, 0.075], [0.012, 0.073], [0.03, 0.058], [0.045, 0.032], [0.05, 0.0001]], 28, { sx: 0.85, uRep: 2 }), B.mix([[B.rigid(`thigh_${s}`), 0.5], [B.rigid(`calf_${s}`), 0.5]]));
    foot(B, sd, 'leather', 1.12);
  }
  return B.build('CG_Warrior', mats, t0);
}

// ---------------------------------------------------------------- 法师
export function makeCgMage(): THREE.Group {
  const t0 = performance.now(); seed = 11; const B = new Builder();
  const robeC: [number, number, number] = [0.034, 0.05, 0.074];
  const mats: Record<string, MatSpec> = {
    robe: { tex: tx('robe', 512, darkClothFn(robeC, true), 0.9), double: true },
    verd: { tex: tx('bronzeV', 512, bronzeFn(0.85), 1.4), double: true },
    leather: { tex: tx('leatherD', 256, leatherFn(0.7), 1) }, pants: { tex: tx('pants', 256, darkClothFn([0.05, 0.05, 0.055], false), 0.8) },
    skin: { tex: tx('skinM', 256, skinFn, 0.5), vc: true, ns: 0.6 },
    eye: { tex: tx('eye', 64, (_u, _v, o) => { o.r = o.g = o.b = 1; o.ro = 0.12; o.me = 0; }), vc: true },
    glow: { tex: tx('glow', 32, (_u, _v, o) => { o.r = 0.5; o.g = 0.95; o.b = 1; o.ro = 0.3; o.me = 0; }), emissive: 0x5fe8ff, ei: 3.2 },
    hair: { tex: tx('hairM', 256, hairFn([0.05, 0.048, 0.05]), 1.2), double: true },
  };
  const H = head(B, { beard: 0, gaunt: 0.006, skin: 'skin', eye: 'eye' });
  // 兜帽：头外一层壳，正面开口；后脑稍尖；帽披到肩
  const hp = Array.from({ length: 33 }, (_, i) => v(H.C.x, H.C.y - (H.RY + 0.03) * Math.cos(Math.PI * i / 32), H.C.z - 0.012));
  const hood = loft(hp, v(0, 0, 1), (t, th) => Math.max(1e-3, Math.sin(Math.PI * t)) * ell(H.RZ + 0.042, H.RX + 0.036, th), 44,
    { uRep: 2, vLen: 0.5, post: p => { const y = (p.y - H.C.y) / H.RY; if (p.z < H.C.z && y > 0.2) { p.z -= 0.03 * (y - 0.2); p.y += 0.012 * (y - 0.2); } } });
  B.emit('robe', keepTris(hood, c => !(c.z > H.C.z + 0.035 && Math.abs(c.x) < 0.07 && c.y < H.C.y + 0.085) && c.y > H.C.y - 0.13), B.axial(['neck_01', 'Head'], 0.1));
  B.emit('robe', lathe(v(0, 1.6, -0.01), v(0, -1, 0), v(0, 0, 1), [[0, 0.085], [0.06, 0.11], [0.13, 0.18], [0.2, 0.235], [0.24, 0.25]], 44, { sx: 0.74, uRep: 3,
    post: (p, t, th) => { const f = 1 + 0.035 * Math.sin(th * 7) * t; p.x *= f; p.z *= f; } }), (() => { const a = B.axial(['spine_03', 'neck_01', 'Head'], 0.05), cl = B.idx.get('clavicle_l')!, cr = B.idx.get('clavicle_r')!;
    return (p: V3) => { const k = sstep(0.1, 0.2, Math.abs(p.x)) * 0.6; return norm4([...a(p).map(([i, w]) => [i, w * (1 - k)] as [number, number]), [p.x > 0 ? cl : cr, k]]); }; })());
  // 长发几缕垂在兜帽里
  for (const [, k] of S) for (let i = 0; i < 4; i++) { const p0 = v((0.06 + i * 0.006) * k, H.C.y + 0.05, H.C.z + 0.01 - i * 0.02);
    B.emit('hair', loft([p0, p0.clone().add(v(0.012 * k, -0.08, 0.0)), p0.clone().add(v(0.018 * k, -0.15, -0.01))], v(1, 0, 0), (t) => 0.011 * (1 - t) + 0.002, 8, { cap1: true }), B.axial(['neck_01', 'Head'], 0.1)); }
  // 躯干（袍身）
  const tk = [[0, 0.16, 0.115], [0.25, 0.152, 0.112], [0.6, 0.178, 0.125], [0.85, 0.185, 0.115], [1, 0.1, 0.08]];
  const torsoW = (() => { const sp = B.axial(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'], 0.05); const cl = B.idx.get('clavicle_l')!, cr = B.idx.get('clavicle_r')!;
    return (p: V3) => { const k = sstep(0.1, 0.19, Math.abs(p.x)) * sstep(1.32, 1.42, p.y) * 0.65; return norm4([...sp(p).map(([i, w]) => [i, w * (1 - k)] as [number, number]), [p.x > 0 ? cl : cr, k]]); }; })();
  B.emit('robe', loft(line(v(0, 0.95, 0), v(0, 1.47, -0.01), 28), v(0, 0, 1), (t, th) => { const [rx, rz] = prof(tk, t); return ell(rz, rx, th) * (1 + 0.012 * Math.sin(th * 14)); }, 44, { uRep: 2, vLen: 0.9 }), torsoW);
  // 长袍下摆（褶 + 青铜绣边）+ 小铜铃
  const sk = B.skirt(0.96, 0.4, 0.9), hemY = 0.045;
  const sr = (t: number) => [0.172 + t * 0.15, 0.128 + t * 0.12];
  B.emit('robe', lathe(v(0, 1.0, 0), v(0, -1, 0), v(0, 0, 1), Array.from({ length: 22 }, (_, i) => [i / 21 * (1.0 - hemY), sr(i / 21)[0]] as [number, number]), 64,
    { sx: 0.76, uRep: 3, post: (p, t, th) => { const f = 1 + (0.05 * Math.sin(th * 9) + 0.025 * Math.sin(th * 23 + 1)) * sstep(0.1, 0.8, t); p.x *= f; p.z *= f; } }), sk);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2, [rx, rz] = sr(1); const c = v(Math.sin(a) * rx * 1.02, hemY + 0.005, Math.cos(a) * rz * 1.02 / 0.76 * 0.76);
    const w = sk(c); B.emit('verd', lathe(c, v(0, -1, 0), v(0, 0, 1), bell(0.03, 0.9), 12, { cap1: true }), () => w); }
  // 铜绿腰封 + 垂带
  B.emit('verd', lathe(v(0, 0.95, 0), v(0, 1, 0), v(0, 0, 1), [[0, 0.172], [0.006, 0.18], [0.075, 0.176], [0.082, 0.166]], 48, { sx: 0.74, uRep: 6 }), B.rigid('pelvis'));
  { const m = newMesh(), nx = 4, ny = 24;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, y = 0.95 - 0.46 * j / ny, x = 0.045 + (u - 0.5) * 0.07; m.P.push(x, y, 0.138 + (0.95 - y) * 0.13); m.U.push(u, j / ny); m.G.push(0); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; m.I.push(a, a + 1, b, a + 1, b + 1, b); }
    B.emit('leather', m, sk); }
  // 肩：铜绿钟形护肩（比战士小、平）
  for (const sd of S) { const [s, k] = sd; const cl = B.idx.get(`clavicle_${s}`)!, ua = B.idx.get(`upperarm_${s}`)!, o = v(0.13 * k, 1.53, -0.01), ax = v(0.75 * k, -0.66, 0);
    const w: WFn = p => { const t = clamp(p.clone().sub(o).dot(ax.clone().normalize()) / 0.15); return [[cl, 0.8 - t * 0.4], [ua, 0.2 + t * 0.4]]; };
    B.emit('verd', lathe(o, ax, v(0, 0, 1), bell(0.15, 0.85), 32, { sx: 0.9, uRep: 2 }), w); }
  // 胸前裂开的钟形护符：青铜钟 + 冷青光裂纹 + 系绳
  { const top = v(0, 1.335, 0.142), ax = v(0, -1, 0.12);
    B.emit('verd', lathe(top, ax, v(0, 0, 1), bell(0.078, 0.95), 28, { cap1: true }), B.rigid('spine_03'));
    const crack = [v(0.004, 1.322, 0.15), v(-0.005, 1.305, 0.155), v(0.006, 1.29, 0.159), v(-0.004, 1.275, 0.163), v(0.008, 1.262, 0.166)];
    B.emit('glow', loft(crack, v(0, 0, 1), () => 0.0026, 6, { cap0: true, cap1: true }), B.rigid('spine_03'));
    B.emit('glow', loft([v(-0.005, 1.305, 0.155), v(-0.016, 1.296, 0.157), v(-0.024, 1.28, 0.163)], v(0, 0, 1), () => 0.0018, 6, { cap1: true }), B.rigid('spine_03'));
    for (const k of [1, -1]) B.emit('leather', loft([v(0.002 * k, 1.34, 0.14), v(0.05 * k, 1.4, 0.115), v(0.07 * k, 1.455, 0.06), v(0.06 * k, 1.48, 0.0)], v(0, 0, 1), () => 0.0035, 6), B.axial(['spine_03', 'neck_01'], 0.1));
  }
  // 袖：宽袖口长袍袖 + 裸手
  for (const sd of S) {
    armTube(B, sd, 'robe', 0.15, 0.7, [[0, 0.066, 0.064], [0.4, 0.06, 0.058], [0.7, 0.07, 0.07], [1, 0.105, 0.11]], 32, { post: (p, t) => { p.y -= 0.03 * sstep(0.6, 1, t); } });
    armTube(B, sd, 'robe', 0.455, 0.69, [[0, 0.046], [1, 0.04]], 20, { cap1: true });   // 内衬（袖口里看到的手腕）
    hand(B, sd, 'skin', null, 0.94);
  }
  // 腿（袍下）+ 鞋
  for (const sd of S) { const [s] = sd;
    legTube(B, sd, 'pants', 0.95, 0.1, [[0, 0.085], [0.45, 0.06], [0.75, 0.055], [1, 0.042]], 20, {}, B.axial(['pelvis', `thigh_${s}`, `calf_${s}`, `foot_${s}`], 0.6));
    foot(B, sd, 'leather', 1.0);
  }
  return B.build('CG_Mage', mats, t0);
}
// 11-29 cgchar2.ts（战士第二版）复用的构件
export { Builder, loft, lathe, line, prof, ell, keepTris, newMesh, norm4, hand, armTube, legTube, foot, bell, tx, S, sstep, clamp, g, v };
export type { Mesh, WFn, MatSpec, Side, LoftOpt };
(globalThis as unknown as Record<string, unknown>).__cgStats = cgcharStats;   // 调试 / 测试脚本读生成统计
