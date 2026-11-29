// ========== 11-29 代码生成战士第二版（?off=cgchar2 回 6925d0e 的第一版） ==========
// 按 work/代码角色技术调研_1129.md 的结论迭代，骨架 / 骨名 / 蒙皮方式与第一版完全相同（65 根 UBC 骨，T 姿势），动作照旧复用：
//  1. 封闭头盔 + 全身板甲、不露脸：代码人物最假的是脸和手，头部作品都用全封闭盔甲 / 兜帽把它们藏起来
//  2. 甲片分层 + 卷边倒角：肩甲 4 层叠片、护颈 2 层、胸甲中脊与凹槽、所有边沿卷边（卷边接住高光，硬切边没有高光）
//  3. 金属按导体做：底色 = 金属 F0（钢约 0.45–0.55），粗糙度按指纹 / 划痕 / 细颗粒分层变化，不再是一团暗灰
//  4. 暗室亮卡环境反射：程序化 HDR 全景（近黑背景 + 几块很亮的灯箱），只给本角色材质，板甲出「有边的反光」
//  5. 顶点 AO 烘焙（邻域法线半球遮蔽）+ 菲涅尔轮廓光：甲片叠缝、腋下、头盔与护颈接缝压暗，轮廓从背景里提出来
// 罩袍按「折角积分」生成褶皱（布纹不拉伸）+ 下摆卷边有厚度。每角色 ≤6 万三角形。
// 本文件只依赖 three、cgchar、cgchar_tex（不 import 游戏模块）。
import * as THREE from 'three';
import { genPbr, fbm, vnoise, clothFn, leatherFn, darkClothFn } from './cgchar_tex';
import type { Px } from './cgchar_tex';
import { Builder, loft, lathe, line, prof, ell, keepTris, newMesh, norm4, hand, armTube, legTube, foot, tx, S, sstep, clamp, g, v } from './cgchar';
import type { Mesh, WFn, MatSpec, Side } from './cgchar';

type V3 = THREE.Vector3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, y: number, s: number) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

// ---------------------------------------------------------------- 材质：导体钢 / 青铜
function scratch2(u: number, v: number, s: number, cnt: number, ang: number): number {
  let m = 0;
  for (let i = 0; i < cnt; i++) {
    const a = ang + (hash(i, 1, s) - 0.5) * 0.5, cx = hash(i, 2, s), cy = hash(i, 3, s), len = 0.04 + hash(i, 4, s) * 0.16;
    let dx = u - cx, dy = v - cy; dx -= Math.round(dx); dy -= Math.round(dy);
    const ca = Math.cos(a), sa = Math.sin(a), t = dx * ca + dy * sa, d = Math.abs(-dx * sa + dy * ca);
    if (Math.abs(t) < len) m = Math.max(m, (1 - sstep(0.0003, 0.0015, d)) * (1 - Math.abs(t) / len));
  }
  return m;
}
/** 钢：F0 约 0.42–0.55（发黑处 0.3），粗糙度 = 基础 + 指纹抹痕 + 两个方向的细划痕 + 颗粒；凹处锈污 */
const steel2Fn = (f0: number, rough: number) => (u: number, v: number, o: Px) => {
  const ham = fbm(u, v, 9, 4, 11), smear = sstep(0.45, 0.8, fbm(u, v, 4, 4, 51)), grain = vnoise(u * 160, v * 160, 160, 3);
  const sc = Math.max(scratch2(u, v, 7, 28, 0.3), scratch2(u, v, 17, 18, 1.9) * 0.8), rust = sstep(0.62, 0.82, fbm(u, v, 5, 5, 23));
  const c = f0 * (0.86 + ham * 0.2) + sc * 0.12;
  o.r = c * 0.97; o.g = c * 0.985; o.b = c * 1.02; o.me = 1;
  o.ro = clamp(rough + (ham - 0.5) * 0.12 + smear * 0.14 + sc * 0.22 + (grain - 0.5) * 0.05, 0.08, 0.95);
  o.h = ham * 0.5 - sc * 0.25 + (grain - 0.5) * 0.06;
  if (rust > 0) { o.r = mix(o.r, 0.16, rust * 0.7); o.g = mix(o.g, 0.075, rust * 0.7); o.b = mix(o.b, 0.03, rust * 0.7); o.me = mix(1, 0.25, rust); o.ro = mix(o.ro, 0.85, rust); o.h -= rust * 0.3; }
};
/** 青铜：F0 ≈ (0.80, 0.58, 0.32)，刻纹凹处发黑 + 少量铜绿 */
const bronze2Fn = (u: number, v: number, o: Px) => {
  const n = fbm(u, v, 8, 4, 41), cav = sstep(0.55, 0.78, fbm(u, v, 6, 4, 43)), sc = scratch2(u, v, 13, 30, 0.8);
  const k = 0.78 + n * 0.22 + sc * 0.1;
  o.r = 0.80 * k; o.g = 0.58 * k; o.b = 0.32 * k; o.me = 1; o.ro = clamp(0.3 + n * 0.16 - sc * 0.1, 0.1, 0.9); o.h = n * 0.5;
  if (cav > 0) { o.r = mix(o.r, 0.12, cav * 0.8); o.g = mix(o.g, 0.22, cav * 0.8); o.b = mix(o.b, 0.17, cav * 0.8); o.me = mix(1, 0.2, cav); o.ro = mix(o.ro, 0.8, cav); }
};
const voidFn = (_u: number, _v: number, o: Px) => { o.r = o.g = o.b = 0.012; o.ro = 0.95; o.me = 0; };

// ---------------------------------------------------------------- 暗室亮卡环境（程序化 HDR 全景，等距柱状 256×128）
let ENV: THREE.DataTexture | null = null;
function studioEnv(): THREE.DataTexture {
  if (ENV) return ENV;
  const W = 256, H = 128, d = new Uint16Array(W * H * 4);
  // 灯箱：方位角 lon（0 = +Z 正前，π/2 = +X）、仰角 lat、半宽 / 半高（弧度）、线性亮度
  const cards: [number, number, number, number, [number, number, number], number][] = [
    [-0.75, 0.55, 0.34, 0.26, [3.6, 3.35, 2.9], 1],      // 左前上方主窗（带窗棂）
    [1.55, 0.15, 0.22, 0.55, [0.55, 0.7, 0.95], 0],      // 右侧冷色竖灯箱
    [2.75, 0.3, 0.3, 0.4, [1.5, 1.2, 0.85], 0],          // 右后暖色轮廓灯
    [-2.6, 0.25, 0.2, 0.45, [0.9, 1.0, 1.2], 0],         // 左后冷色轮廓灯
    [0, 1.25, 3.2, 0.25, [0.45, 0.48, 0.55], 0],         // 顶灯
  ];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lon = (x + 0.5) / W * Math.PI * 2 - Math.PI, lat = Math.PI / 2 - (y + 0.5) / H * Math.PI;
    let r = 0.035, gg = 0.038, b = 0.045;
    if (lat < -0.05) { const f = 0.05 + 0.04 * sstep(-0.05, -0.6, lat); r = f * 1.4; gg = f; b = f * 0.6; }   // 地面暖反光
    for (const [cl, ca, hw, hh, c, bars] of cards) {
      let dl = lon - cl; dl -= Math.round(dl / (Math.PI * 2)) * Math.PI * 2;
      const u = dl / hw, w = (lat - ca) / hh;
      if (Math.abs(u) < 1 && Math.abs(w) < 1) {
        let k = sstep(1, 0.85, Math.max(Math.abs(u), Math.abs(w)));
        if (bars) { const fu = ((u + 1) * 2) % 1, fw = ((w + 1) * 1.5) % 1; if (fu < 0.1 || fw < 0.1) k *= 0.08; }
        r += c[0] * k; gg += c[1] * k; b += c[2] * k;
      }
    }
    const j = ((H - 1 - y) * W + x) * 4;
    d[j] = THREE.DataUtils.toHalfFloat(r); d[j + 1] = THREE.DataUtils.toHalfFloat(gg); d[j + 2] = THREE.DataUtils.toHalfFloat(b); d[j + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return ENV = t;
}

// ---------------------------------------------------------------- 顶点 AO 烘焙（全身合并后算：邻域点落在法线半球内的比例）
function bakeAo(root: THREE.Object3D, R = 0.055, k = 2.4) {
  const meshes: THREE.SkinnedMesh[] = []; root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
  let n = 0; for (const m of meshes) n += m.geometry.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const m of meshes) { const p = m.geometry.attributes.position.array, q = m.geometry.attributes.normal.array; P.set(p as Float32Array, o * 3); N.set(q as Float32Array, o * 3); o += m.geometry.attributes.position.count; }
  const cs = R, key = (x: number, y: number, z: number) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0, grid = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const kk = key(Math.floor(P[i * 3] / cs), Math.floor(P[i * 3 + 1] / cs), Math.floor(P[i * 3 + 2] / cs)); let l = grid.get(kk); if (!l) grid.set(kk, l = []); l.push(i); }
  const ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    const cx = Math.floor(px / cs), cy = Math.floor(py / cs), cz = Math.floor(pz / cs); let occ = 0, tot = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
      for (const j of l) { if (j === i) continue; const dx = P[j * 3] - px, dy = P[j * 3 + 1] - py, dz = P[j * 3 + 2] - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), w = 1 - d / R, cos = (dx * nx + dy * ny + dz * nz) / d; tot += w; if (cos > 0.2) occ += w * cos; }
    }
    ao[i] = tot > 0 ? 1 - clamp(occ / tot * k, 0, 0.78) : 1;
  }
  o = 0;
  for (const m of meshes) {
    const G = m.geometry, cnt = G.attributes.position.count, old = G.attributes.color?.array as Float32Array | undefined, col = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { const a = ao[o + i]; for (let q = 0; q < 3; q++) col[i * 3 + q] = (old ? old[i * 3 + q] : 1) * a; }
    G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); (m.material as THREE.MeshStandardMaterial).vertexColors = true; o += cnt;
  }
}

/** 环境反射 + 菲涅尔轮廓光（只改本角色材质） */
function finishMats(root: THREE.Object3D, envI: Record<string, number>) {
  const env = studioEnv();
  root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!m || !(o as THREE.Mesh).isMesh) return;
    const k = m.name.replace(/^CG_/, ''); m.envMap = env; m.envMapIntensity = envI[k] ?? 0.35;
    const rim = k.startsWith('steel') || k === 'bronze' ? 0.09 : k === 'void' ? 0 : 0.05;
    m.onBeforeCompile = sh => {
      sh.uniforms.uRim = { value: new THREE.Color(0.62, 0.72, 0.95).multiplyScalar(rim) };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
        .replace('#include <opaque_fragment>', 'float cgRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\noutgoingLight += uRim * cgRim;\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'cgrim2'; m.needsUpdate = true; });
}

// ---------------------------------------------------------------- 构件
/** 闭合环形卷边：在高度 / 轴向 o 处围一圈管子（ring 返回 θ 处的点） */
function rimRing(ring: (th: number) => V3, r: number, n0 = 48, tube = 6): Mesh {
  const n = Math.max(16, Math.round(n0 * 0.62));
  const path = Array.from({ length: n + 3 }, (_, i) => ring((i - 1) / n * Math.PI * 2));
  const c = path.slice(1, n + 1).reduce((a, q) => a.add(q), v(0, 0, 0)).divideScalar(n), nrm = ring(0).sub(c).cross(ring(Math.PI / 2).sub(c)).normalize();   // 环所在平面的法向：始终垂直于切线
  const m = loft(path, nrm, () => r, tube, { vLen: 0.1 });
  // 去掉首尾各一段多余的重叠环（让切线在闭合处连续）
  const W = tube + 1; m.I = m.I.filter((_, i) => { const t = Math.floor(i / 3); const row = Math.floor(t / (tube * 2)); return row >= 1 && row <= n; }); void W;
  return m;
}
/** 盔 / 甲在某高度的椭圆截面上的点（椭圆中心 c，半轴 rx、rz） */
const ellPt = (c: V3, rx: number, rz: number) => (th: number) => v(c.x + Math.sin(th) * rx, c.y, c.z + Math.cos(th) * rz);

// ---------------------------------------------------------------- 战士第二版
export function makeCgWarrior2(): THREE.Group {
  const t0 = performance.now(); const B = new Builder();
  const mats: Record<string, MatSpec> = {
    steel: { tex: tx('steel2', 512, steel2Fn(0.5, 0.26), 0.45) }, steelD: { tex: tx('steel2', 512, steel2Fn(0.5, 0.26), 0.45), double: true },
    steelK: { tex: tx('steel2k', 256, steel2Fn(0.3, 0.38), 0.5), double: true },   // 发黑钢（手甲 / 靴甲 / 头盔内衬边）
    bronze: { tex: tx('bronze2', 512, bronze2Fn, 1.2), double: true },
    cloth: { tex: tx('clothEmb', 512, clothFn(true, [0.74, 0.68, 0.56], 1), 0.8), double: true }, rag: { tex: tx('clothRag', 512, clothFn(false, [0.68, 0.62, 0.5], 1.4), 0.8) },
    leather: { tex: tx('leather', 256, leatherFn(1), 1) }, glove: { tex: tx('leatherG', 256, leatherFn(0.55), 1) },
    trousers: { tex: tx('trousers', 256, darkClothFn([0.075, 0.068, 0.062], false), 0.8) },
    void: { tex: tx('void', 16, voidFn), double: true },
  };
  // ---------- 1. 封闭头盔（钟形盔：前脸中脊 + 眼缝 + 额箍铜带 + 顶脊；内衬黑壳填眼缝）
  const C = v(0, 1.685, 0.012), hy0 = 1.548, hy1 = 1.835;
  const helmR = (y: number): [number, number] => {
    const t = (y - hy0) / (hy1 - hy0), dome = t > 0.62 ? Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2)) : 1;
    const waist = 1 - 0.07 * g((t - 0.18) / 0.14) + 0.05 * sstep(0.08, 0, t);   // 颌下略收、下沿微张
    return [0.104 * dome * waist + 1e-3, 0.122 * dome * waist + 1e-3];
  };
  const NR = 40, hp = Array.from({ length: NR + 1 }, (_, i) => v(C.x, hy0 + (hy1 - hy0) * (1 - Math.cos(Math.PI / 2 * i / NR) ** 1.4), C.z - 0.004));
  const prow = (p: V3) => { const fr = Math.max(0, p.z - C.z) / 0.12, t = (p.y - hy0) / (hy1 - hy0); p.z += 0.03 * g(p.x / 0.045) * fr * (1 - sstep(0.55, 0.95, t)); p.x *= 1 - 0.1 * fr * sstep(0.4, 0, t); };
  const slit = (c: V3) => !(c.z > C.z + 0.05 && Math.abs(c.y - 1.708) < 0.0085 && Math.abs(c.x) < 0.068 && Math.abs(c.x) > 0.007);
  const helm = keepTris(loft(hp, v(0, 0, 1), (t, th, i) => { const [rx, rz] = helmR(hp[i].y); return ell(rz, rx, th); }, 60, { uRep: 2, vLen: 0.35, post: prow }), slit);
  const headW = B.axial(['neck_01', 'Head'], 0.1);
  B.emit('steel', helm, headW);
  B.emit('void', loft(hp.slice(4, NR - 6), v(0, 0, 1), (t, th, i) => { const [rx, rz] = helmR(hp[i + 4].y); return ell(rz - 0.008, rx - 0.008, th); }, 24, {}), headW);
  // 下沿卷边、额箍（铜）+ 铆钉、眼缝上下唇边、顶脊
  B.emit('steelK', rimRing(th => { const p = ellPt(v(C.x, hy0 + 0.002, C.z - 0.004), helmR(hy0 + 0.002)[0], helmR(hy0 + 0.002)[1])(th); prow(p); return p; }, 0.0055, 64), headW);
  { const yb = 1.752, [rx, rz] = helmR(yb);
    B.emit('bronze', loft(Array.from({ length: 6 }, (_, i) => v(C.x, yb - 0.012 + i * 0.0048, C.z - 0.004)), v(0, 0, 1), (_t, th, i) => { const [ax, az] = helmR(yb - 0.012 + i * 0.0048); return ell(az + 0.0045, ax + 0.0045, th) * (1 + 0.012 * Math.sin(Math.PI * i / 5)); }, 72, { uRep: 4, post: prow }), headW);
    for (let i = 0; i < 12; i++) { const th = (i + 0.5) / 12 * Math.PI * 2, p = ellPt(v(C.x, yb, C.z - 0.004), rx + 0.007, rz + 0.007)(th); prow(p); const nn = p.clone().sub(v(C.x, yb, C.z)).setY(0).normalize();
      B.emit('bronze', lathe(p, nn, v(0, 1, 0), [[0, 0.0055], [0.002, 0.005], [0.004, 0.003], [0.0048, 0.0001]], 8), headW); } }
  for (const dy of [0.0105, -0.0105]) { const y = 1.708 + dy, [rx, rz] = helmR(y);
    const pts = Array.from({ length: 15 }, (_, i) => { const th = -0.62 + 1.24 * i / 14, p = ellPt(v(C.x, y, C.z - 0.004), rx + 0.002, rz + 0.002)(th); prow(p); return p; });
    B.emit('steelK', loft(pts, v(0, 1, 0), () => 0.0032, 8, { cap0: true, cap1: true }), headW); }
  { const yc = hy0 + 0.62 * (hy1 - hy0), hd = 0.38 * (hy1 - hy0), rz0 = helmR(yc)[1];   // 顶脊贴着盔顶圆弧（前→后）
    const pts = Array.from({ length: 25 }, (_, i) => { const a = 0.12 + (Math.PI - 0.24) * i / 24, p = v(0, yc + Math.sin(a) * hd, C.z - 0.004 + Math.cos(a) * rz0); prow(p); return p; });
    B.emit('steel', loft(pts, v(1, 0, 0), (t) => 0.0085 * (0.6 + 0.4 * Math.sin(Math.PI * t)), 10, { cap0: true, cap1: true }), headW); }
  // 呼吸孔：右颊一组小孔（黑色小圆片嵌在盔面上）
  for (let i = 0; i < 9; i++) { const y = 1.66 - (i % 3) * 0.014, th = -0.55 - Math.floor(i / 3) * 0.13, [rx, rz] = helmR(y); const p = ellPt(v(C.x, y, C.z - 0.004), rx + 0.0008, rz + 0.0008)(th); prow(p);
    const nn = p.clone().sub(v(C.x, y, C.z)).setY(0).normalize(); B.emit('void', lathe(p, nn, v(0, 1, 0), [[0, 0.0032], [0.0004, 0.0001]], 8, { cap0: true }), headW); }

  // ---------- 2. 护颈（两层叠片 + 卷边）
  const neckW = B.axial(['spine_03', 'neck_01'], 0.1);
  for (let i = 0; i < 2; i++) { const y0 = 1.535 - i * 0.04, r0 = 0.095 + i * 0.03;
    B.emit('steelD', lathe(v(0, y0, -0.006), v(0, -1, 0), v(0, 0, 1), [[0, r0], [0.02, r0 + 0.012], [0.042, r0 + 0.03], [0.05, r0 + 0.036]], 56, { sx: 0.84, uRep: 3 }), neckW);
    B.emit('steelK', rimRing(ellPt(v(0, y0 - 0.05, -0.006), (r0 + 0.036) * 0.84 + 0.001, r0 + 0.037), 0.004, 56), neckW); }

  // ---------- 躯干：胸甲（中脊 + 胸前三道凹槽 + 领口 / 袖口卷边）
  const tk = [[0, 0.168, 0.118], [0.12, 0.158, 0.114], [0.33, 0.172, 0.128], [0.58, 0.198, 0.138], [0.78, 0.205, 0.128], [0.92, 0.17, 0.105], [1, 0.11, 0.085]];
  const torsoW = (() => { const sp = B.axial(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'], 0.05); const cl = B.idx.get('clavicle_l')!, cr = B.idx.get('clavicle_r')!;
    return (p: V3) => { const k = sstep(0.1, 0.19, Math.abs(p.x)) * sstep(1.32, 1.42, p.y) * 0.65; return norm4([...sp(p).map(([i, w]) => [i, w * (1 - k)] as [number, number]), [p.x > 0 ? cl : cr, k]]); }; })();
  const flute = (th: number, t: number) => { const front = g(th / 0.9) * sstep(0.2, 0.45, t) * (1 - sstep(0.8, 0.95, t)); let f = 0; for (const c of [-0.42, 0.42]) f -= 0.012 * g((th - c) / 0.07); return 0.05 * g(th / 0.16) * sstep(0.15, 0.4, t) * (1 - sstep(0.85, 1, t)) + f * front; };
  const cuirR = (t: number, th: number) => { const [rx, rz] = prof(tk, t); return ell(rz, rx, th) * (1 + flute(th, t) - 0.02 * g((th - Math.PI) / 0.3)); };
  B.emit('steel', loft(line(v(0, 0.965, 0), v(0, 1.47, -0.01), 34), v(0, 0, 1), cuirR, 60, { uRep: 3, vLen: 0.5 }), torsoW);
  // 胸甲下沿卷边
  B.emit('steelK', rimRing(th => { const t = 0.0, r = cuirR(t, th); return v(Math.sin(th) * r, 0.965, Math.cos(th) * r); }, 0.0055, 72), torsoW);
  // 腰甲三层叠片（每片带卷边）
  for (let i = 0; i < 3; i++) { const y0 = 0.995 - i * 0.045, sc = 1.0 + i * 0.05;
    B.emit('steelD', lathe(v(0, y0, 0), v(0, -1, 0), v(0, 0, 1), [[0, 0.172 * sc], [0.03, 0.178 * sc], [0.06, 0.188 * sc]], 56, { sx: 0.72, uRep: 4, vLen: 0.3 }), torsoW);
    B.emit('steelK', rimRing(ellPt(v(0, y0 - 0.06, 0), 0.188 * sc + 0.001, 0.188 * sc * 0.72 + 0.001), 0.0042, 56), torsoW); }

  // ---------- 肩甲：圆顶 + 4 层叠片，层边铜色卷边
  for (const sd of S) { const [s, k] = sd;
    const cl = B.idx.get(`clavicle_${s}`)!, ua = B.idx.get(`upperarm_${s}`)!, o = v(0.135 * k, 1.535, -0.01), ax = v(0.8 * k, -0.6, 0).normalize();
    const w: WFn = p => { const t = clamp(p.clone().sub(o).dot(ax) / 0.24); return [[cl, 0.72 - t * 0.5], [ua, 0.28 + t * 0.5]]; };
    B.emit('steelD', lathe(o, ax, v(0, 0, 1), [[0, 0.0001], [0.012, 0.06], [0.03, 0.098], [0.055, 0.124], [0.085, 0.138], [0.1, 0.14]], 48, { sx: 0.9, uRep: 2 }), w);
    for (let i = 0; i < 4; i++) { const h = 0.088 + i * 0.034, r = 0.142 - i * 0.012, oc = o.clone().addScaledVector(ax, h);
      B.emit('steelD', lathe(oc, ax, v(0, 0, 1), [[0, r - 0.004], [0.02, r + 0.004], [0.04, r + 0.008]], 44, { sx: 0.9, uRep: 2 }), w);
      const e = oc.clone().addScaledVector(ax, 0.04), u = new THREE.Vector3().crossVectors(ax, v(0, 0, 1)).normalize(), z = v(0, 0, 1);
      B.emit('bronze', rimRing(th => e.clone().addScaledVector(u, Math.cos(th) * (r + 0.009)).addScaledVector(z, Math.sin(th) * (r + 0.009) * 0.9), 0.0045, 44), w); }
  }

  // ---------- 罩袍：折角积分出褶（布纹不拉伸）+ 下摆卷边（有厚度）
  const zFront = (y: number, x: number, back: boolean) => { const t = clamp((y - 0.965) / 0.505); return (back ? -1 : 1) * (prof(tk, t)[1] * (1 + (back ? -0.02 : 0.05 * sstep(0.15, 0.4, t))) + 0.013) * Math.sqrt(Math.max(0.3, 1 - (x / prof(tk, t)[0]) ** 2)); };
  for (const back of [false, true]) {
    const m = newMesh(), nx = 20, ny = 48, y0 = 1.39, y1 = 0.37, hemR = 0.006;
    for (let j = 0; j <= ny + 2; j++) {
      const jj = Math.min(j, ny), y = y0 + (y1 - y0) * jj / ny, drop = sstep(0.97, 0.4, y), hw = 0.1 + 0.014 * drop;
      // 沿宽度方向积分折角：α(s) = A·(sin θ + 0.16 sin(2θ+0.8))，A 随下垂变大
      const A = 0.85 * drop, ds = 2 * hw / nx; let x = -hw, zf = 0;
      for (let i = 0; i <= nx; i++) {
        const u = i / nx; let z: number;
        if (y > 0.97) z = zFront(y, x, back); else z = (back ? -1 : 1) * (0.132 + (0.97 - y) * 0.09 + zf);
        if (y > 0.93 && y < 0.97) z = (back ? -1 : 1) * Math.max(Math.abs(z), 0.134);
        let py = y, pz = z;
        if (j > ny) { const ph = (j - ny) / 2 * Math.PI * 0.94; py = y + hemR * (1 - Math.cos(ph)); pz = z - (back ? -1 : 1) * hemR * Math.sin(ph); }   // 卷边
        m.P.push(back ? -x : x, py, pz); m.U.push(u, j / (ny + 2)); m.G.push(0);
        const th = u * Math.PI * 2 * 2.5 + (back ? 1.3 : 0), al = A * (Math.sin(th) + 0.16 * Math.sin(2 * th + 0.8));
        x += ds * Math.cos(al) / Math.max(0.75, Math.cos(A * 0.6)); zf += ds * Math.sin(al) * 0.55;
      }
    }
    const NY = ny + 2;
    for (let j = 0; j < NY; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; back ? m.I.push(a, b, a + 1, a + 1, b, b + 1) : m.I.push(a, a + 1, b, a + 1, b + 1, b); }
    const sk = B.skirt(0.97, 0.5), tw = torsoW; B.emit('cloth', m, p => p.y > 0.97 ? tw(p) : sk(p));
  }
  B.emit('rag', lathe(v(0, 1.0, 0), v(0, -1, 0), v(0, 0, 1), [[0, 0.178], [0.1, 0.205], [0.25, 0.235], [0.42, 0.262]], 56,
    { sx: 0.74, uRep: 2, post: (p, t, th) => { p.x *= 1 + 0.035 * Math.sin(th * 11) * t; p.z *= 1 + 0.035 * Math.sin(th * 11) * t; } }), B.skirt(0.97, 0.55));
  // 腰带 + 青铜扣
  B.emit('leather', lathe(v(0, 0.95, 0), v(0, 1, 0), v(0, 0, 1), [[0, 0.181], [0.005, 0.187], [0.048, 0.187], [0.053, 0.181]], 56, { sx: 0.74, uRep: 4 }), B.rigid('pelvis'));
  { const c = v(0, 0.975, 0.146); B.emit('bronze', lathe(c, v(0, 0, 1), v(0, 1, 0), [[0, 0.034], [0.005, 0.036], [0.011, 0.029], [0.016, 0.014], [0.018, 0.0001]], 28, { cap0: true }), B.rigid('pelvis')); }

  // ---------- 手臂：上臂甲 + 肘甲（圆杯 + 扇翼）+ 前臂甲（卷边）+ 手甲（护腕喇叭口 + 手背甲片 + 指关节甲 + 皮手套五指）
  for (const sd of S) { const [s, k] = sd;
    armTube(B, sd, 'trousers', 0.15, 0.49, [[0, 0.064, 0.062], [0.3, 0.06, 0.058], [0.65, 0.052, 0.05], [1, 0.047, 0.046]], 18);
    armTube(B, sd, 'steelD', 0.27, 0.43, [[0, 0.064, 0.064], [0.5, 0.062, 0.062], [1, 0.056, 0.056]], 32);
    for (const x of [0.27, 0.43]) B.emit('steelK', rimRing(th => v(x * k, 1.44 + Math.cos(th) * (x < 0.3 ? 0.065 : 0.057), -0.008 + Math.sin(th) * (x < 0.3 ? 0.065 : 0.057)), 0.004, 36), B.axial([`upperarm_${s}`, `lowerarm_${s}`], 0.15));
    const el = v(0.462 * k, 1.44, -0.045), ew = B.mix([[B.rigid(`upperarm_${s}`), 0.5], [B.rigid(`lowerarm_${s}`), 0.5]]);
    B.emit('steelD', lathe(el, v(0, 0, -1), v(0, 1, 0), [[-0.02, 0.06], [0.0, 0.058], [0.015, 0.048], [0.028, 0.03], [0.034, 0.0001]], 32, { uRep: 2 }), ew);
    B.emit('steelD', lathe(el.clone().add(v(0.0, 0, 0.01)), v(0, 0, -1), v(0, 1, 0), [[-0.01, 0.0001], [0, 0.05], [0.006, 0.062], [0.01, 0.064]], 24, { sx: 0.45 }), ew);   // 扇翼
    armTube(B, sd, 'steel', 0.485, 0.69, [[0, 0.055, 0.053], [0.25, 0.058, 0.056], [1, 0.044, 0.042]], 36, { uRep: 2 });
    B.emit('steelK', rimRing(th => v(0.487 * k, 1.44 + Math.cos(th) * 0.056, -0.008 + Math.sin(th) * 0.054), 0.0042, 36), B.rigid(`lowerarm_${s}`));
    for (const x of [0.56, 0.63]) B.emit('bronze', rimRing(th => { const r = 0.058 - (x - 0.485) * 0.07; return v(x * k, 1.44 + Math.cos(th) * r, -0.008 + Math.sin(th) * r); }, 0.0035, 32), B.rigid(`lowerarm_${s}`));
    // 护腕喇叭口
    B.emit('steelK', lathe(v(0.668 * k, 1.44, -0.007), v(k, 0, 0), v(0, 1, 0), [[0, 0.046], [0.02, 0.05], [0.04, 0.058], [0.05, 0.062]], 36, { uRep: 2 }), B.axial([`lowerarm_${s}`, `hand_${s}`], 0.2));
    hand(B, sd, 'glove', 'glove', 1.08);
    // 手背甲片（弧形盖在掌背）+ 指关节甲
    B.emit('steelK', loft(line(v(0.716 * k, 1.437, -0.003), v(0.8 * k, 1.437, 0.0), 8), v(0, 1, 0), (t, th) => ell(0.023 - t * 0.003, 0.05 + t * 0.006, th) * (1 + 0.04 * g((th) / 0.25)), 24, { arc: [-1.25, 1.25], vLen: 0.1 }), B.axial([`hand_${s}`, `middle_01_${s}`], 0.3));
    B.emit('steelK', loft(line(v(0.807 * k, 1.437, 0.0), v(0.826 * k, 1.437, 0.0), 3), v(0, 1, 0), (_t, th) => ell(0.021, 0.056, th), 24, { arc: [-1.3, 1.3] }), B.axial([`hand_${s}`, `index_01_${s}`, `middle_01_${s}`, `ring_01_${s}`], 0.3));
  }

  // ---------- 腿：裤 + 腿甲（前半圈）+ 护膝（圆杯 + 扇翼）+ 胫甲 + 甲靴
  for (const sd of S) { const [s, k] = sd;
    legTube(B, sd, 'trousers', 0.98, 0.49, [[0, 0.094, 0.092], [0.3, 0.088, 0.085], [0.7, 0.068, 0.066], [1, 0.06, 0.058]], 20, {}, B.axial(['pelvis', `thigh_${s}`, `calf_${s}`], 0.6));
    legTube(B, sd, 'steelD', 0.9, 0.55, [[0, 0.1, 0.1], [0.4, 0.094, 0.096], [1, 0.072, 0.074]], 36, { arc: [-2.0, 2.0], uRep: 2 }, B.axial([`thigh_${s}`, `calf_${s}`], 0.6));
    legTube(B, sd, 'steel', 0.485, 0.1, [[0, 0.066, 0.066, 0.1], [0.25, 0.07, 0.072, 0.1], [0.75, 0.052, 0.052, 0.08], [1, 0.052, 0.054, 0.05]], 40, { cap0: true, uRep: 2 });
    for (const y of [0.42, 0.16]) legTube(B, sd, 'leather', y, y - 0.02, [[0, 0.074 - (0.42 - y) * 0.08], [1, 0.074 - (0.42 - y) * 0.08]], 24);
    const kn = v(0.096 * k, 0.505, 0.045), kw = B.mix([[B.rigid(`thigh_${s}`), 0.5], [B.rigid(`calf_${s}`), 0.5]]);
    B.emit('steelD', lathe(kn, v(0, 0.1, 1), v(0, 1, 0), [[-0.01, 0.078], [0.006, 0.076], [0.025, 0.06], [0.04, 0.034], [0.046, 0.0001]], 36, { sx: 0.85, uRep: 2 }), kw);
    B.emit('steelD', lathe(kn.clone().add(v(0, 0, -0.012)), v(0, 0.1, 1), v(1, 0, 0), [[-0.01, 0.0001], [0, 0.06], [0.006, 0.08], [0.01, 0.083]], 24, { sx: 0.4 }), kw);
    B.emit('bronze', rimRing(th => v(0.096 * k + Math.sin(th) * 0.066, 0.505 + Math.cos(th) * 0.077, 0.034), 0.004, 40), kw);
    foot(B, sd, 'leather', 1.12);
    // 靴面甲片（3 层叠在脚背上）
    for (let i = 0; i < 3; i++) { const z0 = 0.02 + i * 0.04, x = 0.103 * k;
      B.emit('steelK', loft(line(v(x, 0.062 - i * 0.008, z0), v(x, 0.056 - i * 0.008, z0 + 0.045), 4), v(0, 1, 0), (_t, th) => ell(0.04 - i * 0.004, 0.058 - i * 0.003, th), 20, { arc: [-1.45, 1.45] }), B.axial([`foot_${s}`, `ball_${s}`], 0.3)); }
  }
  const root = B.build('CG_Warrior', mats, t0);
  bakeAo(root);
  finishMats(root, { steel: 1.0, steelD: 1.0, steelK: 0.8, bronze: 0.9, cloth: 0.3, rag: 0.3, leather: 0.35, glove: 0.4, trousers: 0.25, void: 0 });
  root.userData.cgver = 2;
  return root;
}
