// ======================================================================
// 潮渊钟井首领 · 纯代码生成写实模型：公共工具（11-28）
// 不读任何模型 / 贴图文件：几何（扫掠管 / 车削 / 变形球 / 挤出 / 链环 / 布条）、程序化 PBR 贴图（反照率 + 法线 + 粗糙 / 金属）、
// 骨架与蒙皮权重全部在浏览器里用代码算出来；骨架关节名与 boss_rig.ts 的 BossProcAnim 约定一致（人形 H / robe、鱼形 fish），
// 所以首领状态机（预备 → 出手 → 收招、咆哮、踉跄、死亡）直接驱动这些骨头；骨骼动作覆盖不到的部件（发丝、布条、提灯、锁链、背钟）
// 挂在「附加骨」上，由每个首领自己的 tick 做程序化摆动 / 漂浮 / 钟摆。
// 坐标约定（同 boss_rig.ts）：身高归一化（top 地标 = 显示身高）、脚底 y=0、面朝 +z、模型右手在 -x。
// ======================================================================
import * as THREE from 'three';
import { BossProcAnim, type BossAnimOpts, type BossTpl, type V3 } from './boss_rig';

// ---------------------------------------------------------------- 随机 / 噪声（全部带种子，结果确定）
export function rand(seed: number) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x: number, y: number, z: number, s: number) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177) + Math.imul(s | 0, -2048144777)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const sm = (t: number) => t * t * (3 - 2 * t);
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const sstep = (a: number, b: number, x: number) => sm(clamp((x - a) / (b - a)));
const wrap = (i: number, P: number) => ((i % P) + P) % P;
/** 可平铺二维值噪声（周期 P 个格） */
export function vn2(x: number, y: number, P: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), u = sm(x - ix), v = sm(y - iy);
  const x0 = wrap(ix, P), x1 = wrap(ix + 1, P), y0 = wrap(iy, P), y1 = wrap(iy + 1, P);
  const a = hash(x0, y0, 0, s), b = hash(x1, y0, 0, s), c = hash(x0, y1, 0, s), d = hash(x1, y1, 0, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x: number, y: number, P: number, oct: number, s: number) { let a = 0.5, f = 1, sum = 0, n = 0; for (let o = 0; o < oct; o++) { sum += a * vn2(x * f, y * f, P * f, s + o * 31); n += a; a *= 0.5; f *= 2; } return sum / n; }
/** 可平铺 Worley：返回 [最近距离, 次近距离, 最近格的随机值] */
export function worley2(x: number, y: number, P: number, s: number): [number, number, number] {
  const ix = Math.floor(x), iy = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cy = iy + dy, wx = wrap(cx, P), wy = wrap(cy, P);
    const px = cx + hash(wx, wy, 1, s), py = cy + hash(wx, wy, 2, s), d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = hash(wx, wy, 3, s); } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}
export function vn3(x: number, y: number, z: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), u = sm(x - ix), v = sm(y - iy), w = sm(z - iz);
  const h = (a: number, b: number, c: number) => hash(ix + a, iy + b, iz + c, s);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
export function fbm3(x: number, y: number, z: number, oct: number, s: number) { let a = 0.5, f = 1, sum = 0, n = 0; for (let o = 0; o < oct; o++) { sum += a * vn3(x * f, y * f, z * f, s + o * 13); n += a; a *= 0.5; f *= 2; } return sum / n; }

// ---------------------------------------------------------------- 程序化 PBR 贴图
type Px = { h: number; r: number; g: number; b: number; ro: number; me: number };
type Gen = (u: number, v: number, o: Px) => void;
const hex = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const mixc = (o: Px, c: [number, number, number], k: number) => { o.r += (c[0] - o.r) * k; o.g += (c[1] - o.g) * k; o.b += (c[2] - o.b) * k; };
const setc = (o: Px, c: [number, number, number], m = 1) => { o.r = c[0] * m; o.g = c[1] * m; o.b = c[2] * m; };
const C = { bronze: hex(0x7a5028), bronzeDk: hex(0x2e1c0e), patina: hex(0x4a7a68), patinaDk: hex(0x1f3c34), iron: hex(0x3c3a38), rust: hex(0x5e3420), rustDk: hex(0x2e1a10), leather: hex(0x4a3020), leatherDk: hex(0x22140c),
  cloth: hex(0x2a2e30), skin: hex(0x9a9890), skinDk: hex(0x4e5450), vein: hex(0x4a4a5e), bone: hex(0xcfc4a8), boneDk: hex(0x6a604a), scale: hex(0x24423e), scaleLt: hex(0x5a8a7a), ice: hex(0xbcd8e8), iceDk: hex(0x5a84a0), wood: hex(0x4a3422), woodDk: hex(0x1e140c), stone: hex(0x5a5650), barn: hex(0xb8b0a0) };
/** 每种材质：高度 h（法线来源）、颜色、粗糙度、金属度。u / v ∈ [0,1)，噪声用整数周期保证无缝 */
const GENS: Record<string, Gen> = {
  // 铸青铜：锤痕凹坑 + 铜绿（凹处堆积）+ 磨亮的棱
  bronze: (u, v, o) => {
    const n = fbm2(u * 6, v * 6, 6, 5, 11), [d1] = worley2(u * 9, v * 9, 9, 12), dent = sstep(0.42, 0.0, d1) * 0.6, pat = sstep(0.6, 0.78, fbm2(u * 4, v * 4, 4, 4, 13) + dent * 0.25 + (1 - n) * 0.1);
    o.h = n * 0.5 - dent * 0.5 + pat * 0.35; setc(o, C.bronze, 0.75 + n * 0.5); mixc(o, C.bronzeDk, dent * 0.6); mixc(o, n > 0.55 ? C.patina : C.patinaDk, pat * 0.92);
    o.ro = 0.32 + n * 0.15 + pat * 0.45; o.me = 1 - pat * 0.9;
  },
  // 锈铁：点蚀 + 橙褐锈斑 + 流痕（沿 v）
  iron: (u, v, o) => {
    const n = fbm2(u * 8, v * 8, 8, 5, 21), streak = fbm2(u * 24, v * 3, 24, 3, 22), [d1] = worley2(u * 20, v * 20, 20, 23), pit = sstep(0.25, 0, d1);
    const rust = sstep(0.45, 0.7, n * 0.7 + streak * 0.45 + pit * 0.2);
    o.h = n * 0.4 - pit * 0.35 + rust * 0.25; setc(o, C.iron, 0.8 + n * 0.4); mixc(o, n > 0.5 ? C.rust : C.rustDk, rust); o.ro = 0.45 + rust * 0.45 + pit * 0.1; o.me = 0.85 - rust * 0.75;
  },
  // 皮革：细裂纹（Worley 边界）+ 磨损发亮
  leather: (u, v, o) => {
    const [f1, f2] = worley2(u * 14, v * 14, 14, 31), crack = sstep(0.08, 0.0, f2 - f1), n = fbm2(u * 5, v * 5, 5, 4, 32);
    o.h = n * 0.5 - crack * 0.4 + fbm2(u * 40, v * 40, 40, 2, 33) * 0.1; setc(o, C.leather, 0.7 + n * 0.6); mixc(o, C.leatherDk, crack * 0.45 + (1 - n) * 0.25); o.ro = 0.55 + crack * 0.3 - n * 0.15; o.me = 0;
  },
  // 湿布：粗纺经纬 + 水渍 / 泥渍
  cloth: (u, v, o) => {
    const wx = Math.sin(u * Math.PI * 2 * 24), wy = Math.sin(v * Math.PI * 2 * 24), weave = (wx * 0.5 + 0.5) * (Math.abs(wy) > 0.2 ? 1 : 0.5), n = fbm2(u * 4, v * 4, 4, 5, 41), wet = sstep(0.45, 0.7, fbm2(u * 3, v * 3, 3, 4, 42));
    o.h = weave * 0.1 + n * 0.5 + fbm2(u * 6, v * 3, 6, 3, 44) * 0.15; setc(o, C.cloth, 0.6 + n * 0.8); o.r *= 1 - wet * 0.35; o.g *= 1 - wet * 0.3; o.b *= 1 - wet * 0.25; o.ro = 0.9 - wet * 0.45 - weave * 0.05; o.me = 0;
  },
  // 亚麻（骨白长外套 / 垂纱）：同湿布，底色浅
  linen: (u, v, o) => { GENS.cloth(u, v, o); const k = 2.6; o.r = Math.min(1, o.r * k + 0.08); o.g = Math.min(1, o.g * k + 0.07); o.b = Math.min(1, o.b * k + 0.04); },
  // 溺亡者的皮肤：灰绿斑驳 + 青紫血管（脊状噪声）+ 毛孔
  skin: (u, v, o) => {
    const n = fbm2(u * 5, v * 5, 5, 5, 51), rid = 1 - Math.abs(fbm2(u * 7, v * 7, 7, 4, 52) * 2 - 1), vein = sstep(0.86, 0.97, rid), pore = fbm2(u * 64, v * 64, 64, 2, 53);
    o.h = n * 0.35 + vein * 0.25 - pore * 0.12; setc(o, C.skin, 0.75 + n * 0.45); mixc(o, C.skinDk, (1 - n) * 0.45); mixc(o, C.vein, vein * 0.35); o.ro = 0.48 + pore * 0.2 - vein * 0.1; o.me = 0;
  },
  // 骨 / 牙：象牙色 + 细裂 + 污垢
  bone: (u, v, o) => {
    const n = fbm2(u * 6, v * 6, 6, 5, 61), [f1, f2] = worley2(u * 6, v * 10, 6, 62), crack = sstep(0.05, 0, f2 - f1) * 0.7, dirt = sstep(0.4, 0.75, 1 - n);
    o.h = n * 0.4 - crack * 0.4; setc(o, C.bone, 0.85 + n * 0.25); mixc(o, C.boneDk, crack + dirt * 0.5); o.ro = 0.55 + dirt * 0.25; o.me = 0;
  },
  // 深海鱼鳞：错排圆鳞（行偏移）+ 鳞缘发暗 + 少量虹彩
  scale: (u, v, o) => {
    const R = 16, y = v * R, row = Math.floor(y), x = u * R + (row % 2) * 0.5, cx = Math.floor(x), fx = x - cx - 0.5, fy = y - row - 0.15;
    const d = Math.hypot(fx * 1.1, fy * 1.3), cell = hash(wrap(cx, R), wrap(row, R), 4, 71), rim = sstep(0.38, 0.55, d), n = fbm2(u * 5, v * 5, 5, 4, 72);
    o.h = (1 - d) * 0.7 - rim * 0.3 + n * 0.2; setc(o, C.scale, 0.7 + cell * 0.4 + n * 0.3); mixc(o, C.scaleLt, (1 - d) * 0.35 * cell); o.r *= 1 - rim * 0.3; o.g *= 1 - rim * 0.27; o.b *= 1 - rim * 0.24;
    o.ro = 0.38 + rim * 0.2 + n * 0.15; o.me = 0.08;
  },
  // 冰：浅蓝 + 内部裂纹（脊线）+ 霜粒
  ice: (u, v, o) => {
    const n = fbm2(u * 4, v * 4, 4, 5, 81), rid = 1 - Math.abs(fbm2(u * 6, v * 6, 6, 4, 82) * 2 - 1), crack = sstep(0.9, 0.98, rid), frost = sstep(0.55, 0.8, fbm2(u * 30, v * 30, 30, 2, 83));
    o.h = n * 0.3 + crack * 0.3 + frost * 0.15; setc(o, C.ice, 0.85 + n * 0.25); mixc(o, C.iceDk, (1 - n) * 0.35); mixc(o, [0.95, 0.98, 1], crack * 0.6 + frost * 0.4); o.ro = 0.12 + frost * 0.5 + crack * 0.1; o.me = 0;
  },
  // 寒铁（钟井骑士甲）：冷灰钢 + 拉丝划痕 + 凹处结霜
  steel: (u, v, o) => {
    const n = fbm2(u * 6, v * 6, 6, 5, 111), scr = fbm2(u * 2, v * 60, 2, 3, 112), frost = sstep(0.66, 0.8, fbm2(u * 5, v * 5, 5, 4, 113) + (fbm2(u * 40, v * 40, 40, 2, 114) - 0.5) * 0.3);
    o.h = n * 0.3 + scr * 0.08 + frost * 0.3; setc(o, [0.36, 0.38, 0.41], 0.7 + n * 0.45 + scr * 0.1); mixc(o, [0.8, 0.88, 0.94], frost * 0.7); o.ro = 0.42 + scr * 0.18 + (1 - n) * 0.12 + frost * 0.4; o.me = 0.95 - frost * 0.85;
  },
  // 湿木（船篙 / 码头）：沿 v 的木纹 + 节疤
  wood: (u, v, o) => {
    const g = fbm2(u * 3, v * 40, 3, 4, 91), ring = Math.sin((u * 18 + g * 4) * Math.PI) * 0.5 + 0.5, [k1] = worley2(u * 3, v * 6, 3, 92), knot = sstep(0.18, 0, k1);
    o.h = ring * 0.4 + g * 0.3 - knot * 0.3; setc(o, C.wood, 0.7 + ring * 0.5); mixc(o, C.woodDk, (1 - g) * 0.5 + knot * 0.6); o.ro = 0.6 + (1 - ring) * 0.2; o.me = 0;
  },
  // 藤壶 / 海蚀石：凸起的锥口 + 灰白钙质
  barnacle: (u, v, o) => {
    const [f1, , id] = worley2(u * 10, v * 10, 10, 101), cone = sstep(0.45, 0.1, f1), mouth = sstep(0.12, 0.04, f1), n = fbm2(u * 8, v * 8, 8, 4, 102);
    o.h = cone * 0.8 - mouth * 0.9 + n * 0.2; setc(o, C.stone, 0.7 + n * 0.5); mixc(o, C.barn, cone * (0.6 + id * 0.4)); mixc(o, [0.05, 0.06, 0.06], mouth); o.ro = 0.8 - cone * 0.2; o.me = 0;
  },
};
export interface PbrTex { map: THREE.DataTexture; normal: THREE.DataTexture; orm: THREE.DataTexture }
const texCache = new Map<string, PbrTex>();
export const CG_TEX_KINDS = Object.keys(GENS);
/** 生成（并缓存）一种材质的三张贴图：反照率（sRGB）、法线（切线空间，由高度场求导）、ORM（R=1，G=粗糙度，B=金属度） */
export function pbrTex(kind: string, N = 512): PbrTex {
  const key = kind + ':' + N, hit = texCache.get(key); if (hit) return hit;
  const gen = GENS[kind] ?? GENS.cloth, H = new Float32Array(N * N), col = new Uint8Array(new ArrayBuffer(N * N * 4)), orm = new Uint8Array(new ArrayBuffer(N * N * 4)), nrm = new Uint8Array(new ArrayBuffer(N * N * 4));
  const o: Px = { h: 0, r: 0, g: 0, b: 0, ro: 0, me: 0 };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    o.h = 0; o.r = o.g = o.b = 0.5; o.ro = 0.7; o.me = 0; gen(x / N, y / N, o);
    const i = y * N + x; H[i] = o.h;
    col[i * 4] = clamp(o.r) * 255; col[i * 4 + 1] = clamp(o.g) * 255; col[i * 4 + 2] = clamp(o.b) * 255; col[i * 4 + 3] = 255;
    orm[i * 4] = 255; orm[i * 4 + 1] = clamp(o.ro) * 255; orm[i * 4 + 2] = clamp(o.me) * 255; orm[i * 4 + 3] = 255;
  }
  const S = N / 64;   // 法线强度跟分辨率无关
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (H[y * N + wrap(x + 1, N)] - H[y * N + wrap(x - 1, N)]) * S, dy = (H[wrap(y + 1, N) * N + x] - H[wrap(y - 1, N) * N + x]) * S;
    const L = Math.hypot(dx, dy, 1); nrm[i * 4] = (-dx / L * 0.5 + 0.5) * 255; nrm[i * 4 + 1] = (-dy / L * 0.5 + 0.5) * 255; nrm[i * 4 + 2] = (1 / L * 0.5 + 0.5) * 255; nrm[i * 4 + 3] = 255;
  }
  const mk = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const out = { map: mk(col, true), normal: mk(nrm, false), orm: mk(orm, false) };
  texCache.set(key, out); return out;
}

// ---------------------------------------------------------------- 材质
export interface MatSpec {
  /** 贴图种类（GENS 键）；glow = 纯自发光（眼睛 / 符文 / 灵火） */
  kind: string; tint?: number; rough?: number; metal?: number; nScale?: number;
  emissive?: number; emi?: number; side?: THREE.Side; env?: number; opacity?: number;
  /** 贴图密度：每个归一化身高单位铺几张（几何 UV 改为按法线主轴平面投影，各部件贴图尺度一致） */
  uvd?: number;
}
export interface CgEnv { env?: THREE.Texture | null; texN?: number }
export function makeMat(s: MatSpec, E: CgEnv): THREE.MeshStandardMaterial {
  let m: THREE.MeshStandardMaterial;
  if (s.kind === 'glow') m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: s.emissive ?? 0xffffff, emissiveIntensity: s.emi ?? 3, roughness: 1, metalness: 0, toneMapped: false });
  else {
    const T = pbrTex(s.kind, E.texN ?? 512);
    m = new THREE.MeshStandardMaterial({ color: s.tint ?? 0xffffff, map: T.map, normalMap: T.normal, roughnessMap: T.orm, metalnessMap: T.orm, roughness: s.rough ?? 1, metalness: s.metal ?? 1,
      normalScale: new THREE.Vector2(s.nScale ?? 1, s.nScale ?? 1), emissive: s.emissive ?? 0x000000, emissiveIntensity: s.emi ?? 1 });
    if (E.env) { m.envMap = E.env; m.envMapIntensity = s.env ?? 0.7; }
  }
  if (s.side !== undefined) m.side = s.side;
  if (s.opacity !== undefined && s.opacity < 1) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false; }
  m.userData.baseEmissive = s.kind === 'glow' ? (s.emissive ?? 0) : (s.emissive ?? 0); m.userData.outlineParameters = { visible: false };
  return m;
}

// ---------------------------------------------------------------- 几何工具
const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
/** 平移 / 欧拉旋转 / 缩放（原地改，返回同一几何） */
export function xf(g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: number | V3 = 1): THREE.BufferGeometry {
  const S = typeof s === 'number' ? new THREE.Vector3(s, s, s) : v3(s);
  g.applyMatrix4(new THREE.Matrix4().compose(v3(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), S)); return g;
}
/** 补齐 index / uv / normal，保证能合并 */
function norm(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  if (!g.index) { const a = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  return g;
}
export function uvScale(g: THREE.BufferGeometry, su: number, sv = su) { const a = g.getAttribute('uv') as THREE.BufferAttribute; if (a) for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; }
/** 沿法线位移（f 返回位移量，参数为顶点位置）；同位置顶点位移相同，不开缝 */
export function disp(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute; if (!g.getAttribute('normal')) g.computeVertexNormals();
  const nn = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = f(x, y, z); p.setXYZ(i, x + nn.getX(i) * d, y + nn.getY(i) * d, z + nn.getZ(i) * d); }
  p.needsUpdate = true; g.computeVertexNormals(); seamNormals(g); return g;
}
/** 同位置顶点的法线取平均（UV 接缝处不出硬边） */
export function seamNormals(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute, m = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }
  const t = new THREE.Vector3();
  for (const l of m.values()) { if (l.length < 2) continue; t.set(0, 0, 0); for (const i of l) t.x += n.getX(i), t.y += n.getY(i), t.z += n.getZ(i); t.normalize(); for (const i of l) n.setXYZ(i, t.x, t.y, t.z); }
  n.needsUpdate = true; return g;
}
/**
 * 扫掠管：沿 Catmull-Rom 曲线放一圈圈截面（平行移动标架，不扭转）。r(t) = 半径；rad(t, a) = 截面形状倍率（a 从「前方」量起，a=π/2 偏右侧 = -x 方向随路径而定）；
 * cap0 / cap1 = 端头收成圆顶。用于四肢、躯干、尾巴、触须、杖身。
 */
export function sweep(pts: V3[], r: number | ((t: number) => number), o: { seg?: number; steps?: number; rad?: (t: number, a: number) => number; cap0?: boolean; cap1?: boolean; up?: V3; uv?: [number, number]; arc?: [number, number] } = {}): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(v3), false, 'centripetal'), seg = o.seg ?? 12, steps = o.steps ?? Math.max(6, pts.length * 4);
  const R = typeof r === 'number' ? () => r : r, len = curve.getLength(), [su, sv] = o.uv ?? [1, 1];
  const T: THREE.Vector3[] = [], N: THREE.Vector3[] = [], B: THREE.Vector3[] = [], P: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps; P.push(curve.getPointAt(t)); T.push(curve.getTangentAt(t).normalize()); }
  const up = v3(o.up ?? [0, 0, 1]); let n0 = up.clone().sub(T[0].clone().multiplyScalar(T[0].dot(up))); if (n0.lengthSq() < 1e-6) n0 = new THREE.Vector3(1, 0, 0).sub(T[0].clone().multiplyScalar(T[0].x)); n0.normalize();
  N.push(n0); B.push(new THREE.Vector3().crossVectors(T[0], n0).normalize());
  for (let i = 1; i <= steps; i++) { const n = N[i - 1].clone().sub(T[i].clone().multiplyScalar(T[i].dot(N[i - 1]))).normalize(); N.push(n); B.push(new THREE.Vector3().crossVectors(T[i], n).normalize()); }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], d = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) { const t = i / steps, rr = R(t);
    for (let j = 0; j <= seg; j++) { const a = o.arc ? o.arc[0] + (o.arc[1] - o.arc[0]) * (j / seg) : (j / seg) * Math.PI * 2, m = o.rad ? o.rad(t, a) : 1; d.copy(N[i]).multiplyScalar(Math.cos(a)).addScaledVector(B[i], Math.sin(a)); pos.push(P[i].x + d.x * rr * m, P[i].y + d.y * rr * m, P[i].z + d.z * rr * m); uv.push((j / seg) * su, t * len * sv * 4); } }
  const W = seg + 1;
  for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const cap = (i: number, dir: number) => { const c = pos.length / 3, rr = R(i / steps) * 0.55; pos.push(P[i].x + T[i].x * rr * dir, P[i].y + T[i].y * rr * dir, P[i].z + T[i].z * rr * dir); uv.push(0.5, i === 0 ? 0 : len * sv * 4);
    for (let j = 0; j < seg; j++) { const a = i * W + j; if (dir < 0) idx.push(c, a + 1, a); else idx.push(c, a, a + 1); } };
  if (o.cap0) cap(0, -1); if (o.cap1) cap(steps, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); seamNormals(g); return g;
}
/** 车削体（绕 y 轴）：prof = [半径, 高度][]，自下而上 */
export function lathe(prof: [number, number][], seg = 24, phi0 = 0, phiL = Math.PI * 2): THREE.BufferGeometry { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), seg, phi0, phiL); seamNormals(g); return g; }
/** 椭球（可带噪声起伏） */
export function blob(rx: number, ry: number, rz: number, ws = 16, hs = 12, bump = 0, seed = 1, freq = 6): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, ws, hs); g.scale(rx, ry, rz); if (bump) disp(g, (x, y, z) => (fbm3(x * freq + 3, y * freq, z * freq, 3, seed) - 0.5) * bump); return g;
}
export function box(w: number, h: number, d: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry { return new THREE.BoxGeometry(w, h, d, sx, sy, sz); }
export function cyl(r0: number, r1: number, h: number, seg = 12, hs = 1, open = false): THREE.BufferGeometry { return new THREE.CylinderGeometry(r1, r0, h, seg, hs, open); }
export function cone(r: number, h: number, seg = 8): THREE.BufferGeometry { return new THREE.ConeGeometry(r, h, seg); }
export function torus(r: number, t: number, rs = 6, ts = 16, arc = Math.PI * 2): THREE.BufferGeometry { return new THREE.TorusGeometry(r, t, rs, ts, arc); }
/** 挤出（2D 轮廓 → 有倒角的厚片）：刃 / 锚爪 / 盾面 */
export function extrude(outline: [number, number][], depth: number, bevel = 0.004, curveSeg = 2): THREE.BufferGeometry {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: curveSeg, curveSegments: curveSeg }); g.translate(0, 0, -depth / 2); return g;
}
/** 锁链：沿曲线排环，相邻环转 90° */
export function chain(pts: V3[], link: number, wire: number): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map(v3)), L = c.getLength(), n = Math.max(2, Math.floor(L / (link * 1.25))), out: THREE.BufferGeometry[] = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = c.getPointAt(t), tg = c.getTangentAt(t).normalize();
    const g = new THREE.TorusGeometry(link * 0.5, wire, 5, 10); g.scale(1, 1.45, 1); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); if (i % 2) g.rotateZ(Math.PI / 2);   // 环长轴沿 +z
    q.setFromUnitVectors(up, tg); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); out.push(g); }
  return merge(out);
}
/** 布条：沿曲线的一条带子（宽度 w(t)，横向 side），下缘可撕裂；双面材质用 */
export function strip(pts: V3[], w: number | ((t: number) => number), side: V3, o: { steps?: number; cols?: number; jag?: number; seed?: number; wave?: number } = {}): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map(v3)), steps = o.steps ?? 10, cols = o.cols ?? 3, W = typeof w === 'number' ? () => w : w, S = v3(side).normalize(), rn = rand(o.seed ?? 7);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], L = c.getLength();
  for (let i = 0; i <= steps; i++) { const t = i / steps, p = c.getPointAt(t), tg = c.getTangentAt(t), nrm = new THREE.Vector3().crossVectors(tg, S).normalize();
    for (let j = 0; j <= cols; j++) { const s = j / cols - 0.5, jag = i === steps ? (o.jag ?? 0) * rn() : 0, wv = (o.wave ?? 0) * Math.sin(s * 9 + t * 5);
      pos.push(p.x + S.x * s * W(t) - tg.x * jag + nrm.x * wv, p.y + S.y * s * W(t) - tg.y * jag + nrm.y * wv, p.z + S.z * s * W(t) - tg.z * jag + nrm.z * wv); uv.push(j / cols, t * L * 4); } }
  for (let i = 0; i < steps; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 把沿 +y（从 y=0 起）建的几何摆到线段 a → b 上（长度按 b-a 缩放 y） */
export function along(g: THREE.BufferGeometry, a: V3, b: V3, len?: number, roll = 0): THREE.BufferGeometry {
  const d = v3(b).sub(v3(a)), L = d.length(); g.computeBoundingBox(); const gl = len ?? g.boundingBox!.max.y;
  if (roll) g.rotateY(roll); g.scale(1, L / Math.max(1e-6, gl), 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a[0], a[1], a[2]); return g;
}
/** 合并若干几何（只留 position / normal / uv） */
export function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const P: number[] = [], Nn: number[] = [], U: number[] = [], I: number[] = []; let off = 0;
  for (const g0 of gs) { const g = norm(g0), p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv'), ix = g.index!;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); Nn.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u.getX(i), u.getY(i)); }
    for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + off); off += p.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** 左右镜像（x → -x，翻转三角形绕序） */
export function mirrorX(g0: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = norm(g0.clone()); g.scale(-1, 1, 1); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } g.computeVertexNormals(); seamNormals(g); return g;
}

// ---------------------------------------------------------------- 骨架 + 蒙皮
export interface BoneDef { n: string; p: string | null; at: V3; to: V3; r: number; pose: boolean }
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** 状态机骨架（与 boss_rig.ts H_BONES / F_BONES 同名同父子；半径 = 自动权重的影响范围，可按首领覆盖） */
function poseBones(tpl: BossTpl, J: Record<string, V3>, R: Record<string, number>): BoneDef[] {
  const out: BoneDef[] = [], c = J.hips ?? J.body ?? [0, 0.5, 0];
  const B = (n: string, p: string | null, at: V3 | undefined, to: V3 | undefined, r: number) => { if (at && to) out.push({ n, p, at, to, r: R[n] ?? r, pose: true }); };
  B('root', null, [c[0], 0, c[2]], [c[0], 0.01, c[2]], 0);
  if (tpl === 'fish') {
    B('body', 'root', J.body, J.head, 0.2); B('head', 'body', J.head, J.snout, 0.17); B('jaw', 'head', J.jaw, J.jawTip, 0.13); B('lure', 'head', J.lure, J.lureTip, 0.05);
    B('tail1', 'body', J.body, J.tail1, 0.2); B('tail2', 'tail1', J.tail1, J.tail2, 0.17); B('tail3', 'tail2', J.tail2, J.tailTip, 0.16);
    B('finR', 'body', J.finR, J.finRt, 0.07); B('finL', 'body', J.finL, J.finLt, 0.07);
    for (const k of ['legRo', 'legLo', 'legRi', 'legLi']) B(k, 'body', J[k], J[k + 'T'], 0.06);
    return out;
  }
  B('hips', 'root', J.hips, J.spine, 0.11); B('spine', 'hips', J.spine, J.chest, 0.12); B('chest', 'spine', J.chest, J.neck, 0.13); B('neck', 'chest', J.neck, J.head, 0.06); B('head', 'neck', J.head, J.top, 0.085);
  for (const s of ['R', 'L']) {
    B('sh' + s, 'chest', J['sh' + s], J['el' + s], 0.055); B('el' + s, 'sh' + s, J['el' + s], J['ha' + s], 0.05);
    if (J['ha' + s] && J['el' + s]) B('ha' + s, 'el' + s, J['ha' + s], add(J['ha' + s], sub(J['ha' + s], J['el' + s]), 0.45), 0.05);
    B('th' + s, 'hips', J['th' + s], J['kn' + s], 0.075); B('kn' + s, 'th' + s, J['kn' + s], J['ft' + s], 0.065);
    if (J['ft' + s]) B('ft' + s, 'kn' + s, J['ft' + s], add(J['ft' + s], [0, 0, 0.07]), 0.055);
  }
  if (J.capeA) { B('capeA', 'chest', J.capeA, J.capeB, 0.12); B('capeB', 'capeA', J.capeB, J.capeC, 0.12); B('capeC', 'capeB', J.capeC, add(J.capeC, sub(J.capeC, J.capeB), 0.3), 0.12); }
  return out;
}
function segDist(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a), ap = sub(p, a), L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = L > 1e-9 ? clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L) : 0;
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
/** 自动权重：在允许的骨头里按「到骨段距离 / 骨半径」选最近的一根，再与它的父骨 / 子骨软混合（exp 衰减），邻接平滑一次，取前 4 */
function autoSkin(g: THREE.BufferGeometry, bones: BoneDef[], allow: Set<number>, legLock: number | null, sharp = 3): { idx: Uint16Array; w: Float32Array } {
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = p.count, B = bones.length, W = new Float32Array(n * B);
  const bi = new Map(bones.map((b, i) => [b.n, i])), par = bones.map(b => (b.p ? bi.get(b.p) ?? -1 : -1)), kids = bones.map((_, i) => par.map((q, k) => (q === i ? k : -1)).filter(k => k >= 0));
  const leg = (b: BoneDef) => /^(th|kn|ft)[RL]$/.test(b.n);
  const nd = new Float32Array(B);
  for (let i = 0; i < n; i++) {
    const v: V3 = [p.getX(i), p.getY(i), p.getZ(i)]; let win = -1, best = Infinity;
    for (let b = 0; b < B; b++) { nd[b] = Infinity; if (!allow.has(b) || bones[b].r <= 0) continue; if (legLock !== null && leg(bones[b]) && v[1] > legLock) continue; nd[b] = segDist(v, bones[b].at, bones[b].to) / bones[b].r; if (nd[b] < best) { best = nd[b]; win = b; } }
    if (win < 0) { const f = [...allow][0] ?? 0; W[i * B + f] = 1; continue; }
    const set = [win, par[win], ...kids[win]].filter(b => b >= 0 && nd[b] < Infinity); let s = 0;
    for (const b of set) { const x = Math.exp(-(nd[b] - best) * sharp); W[i * B + b] = x; s += x; } for (const b of set) W[i * B + b] /= s;
  }
  const ix = g.index!; const acc = new Float32Array(n * B), cnt = new Uint16Array(n);
  for (let t = 0; t + 2 < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); for (const [u, w] of [[a, b], [b, c], [c, a], [b, a], [c, b], [a, c]]) { cnt[u]++; for (let k = 0; k < B; k++) acc[u * B + k] += W[w * B + k]; } }
  for (let i = 0; i < n; i++) if (cnt[i]) for (let k = 0; k < B; k++) W[i * B + k] = W[i * B + k] * 0.5 + acc[i * B + k] / cnt[i] * 0.5;
  // 同位置顶点（接缝）权重取平均
  const m = new Map<string, number[]>(); for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }
  for (const l of m.values()) if (l.length > 1) for (let k = 0; k < B; k++) { let s = 0; for (const i of l) s += W[i * B + k]; s /= l.length; for (const i of l) W[i * B + k] = s; }
  const idx = new Uint16Array(n * 4), w = new Float32Array(n * 4), ord = Array.from({ length: B }, (_, k) => k);
  for (let i = 0; i < n; i++) { const o = ord.slice().sort((x, y) => W[i * B + y] - W[i * B + x]).slice(0, 4); let s = 0; for (const k of o) s += W[i * B + k]; o.forEach((k, j) => { idx[i * 4 + j] = k; w[i * 4 + j] = s > 0 ? W[i * B + k] / s : j === 0 ? 1 : 0; }); }
  return { idx, w };
}

/** 按法线主轴做平面投影 UV（同一尺度铺满所有部件，避免小部件贴图巨大 / 大部件糊成一片） */
function projUv(g: THREE.BufferGeometry, d: number) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * d, y = p.getY(i) * d, z = p.getZ(i) * d;
    if (ax >= ay && ax >= az) u.setXY(i, z + 0.37, y); else if (ay >= az) u.setXY(i, x + 0.71, z); else u.setXY(i, x, y + 0.13); }
  u.needsUpdate = true;
}

// ---------------------------------------------------------------- 首领模型描述
/** 部件：b = 刚性绑到一根骨；b = 骨名数组 = 只在这些骨里自动算权重；不写 = 全身状态机骨（腿只收臀部以下的顶点） */
export interface CgPart { g: THREE.BufferGeometry; m: string; b?: string | string[]; sharp?: number; /** true = 保留几何自带 UV（布条 / 扫掠管沿长度方向的纹理） */ keepUv?: boolean }
export interface CgTick { t: number; dt: number; moving: number; bone(n: string): THREE.Bone | undefined; lift: THREE.Group; k: number }
export interface CgModel {
  tpl: BossTpl; J: Record<string, V3>; top: number; R?: Record<string, number>;
  /** 附加骨（不进状态机，由 tick 做程序化摆动）：at → to 是这根骨的影响段 */
  extra?: { n: string; p: string; at: V3; to: V3; r?: number }[];
  /** 尖端点（进状态机骨表，供特效 worldOf('tipR') 等取位置；不带权重） */
  tips?: { n: string; p: string; at: V3 }[];
  mats: Record<string, MatSpec>; parts: CgPart[];
  tick?: (s: CgTick) => void;
}
interface Baked { geo: THREE.BufferGeometry; bones: BoneDef[]; matKeys: string[]; specs: Record<string, MatSpec>; tris: number; tick?: (s: CgTick) => void; top: number; tpl: BossTpl; ms: number; poseN: number }
const baked = new Map<string, Baked>();
/** 烘一次（几何 + 权重按首领缓存；多个实例共用几何，各自一套骨头和材质） */
function bake(id: string, make: () => CgModel): Baked {
  const hit = baked.get(id); if (hit) return hit;
  const t0 = (globalThis.performance ?? Date).now();
  const M = make(), bones = poseBones(M.tpl, M.J, M.R ?? {});
  for (const e of M.extra ?? []) bones.push({ n: e.n, p: e.p, at: e.at, to: e.to, r: e.r ?? 0.06, pose: false });
  const poseN = bones.filter(b => b.pose).length;
  for (const t of M.tips ?? []) bones.push({ n: t.n, p: t.p, at: t.at, to: add(t.at, [0, 0.001, 0]), r: 0, pose: true });
  const bi = new Map(bones.map((b, i) => [b.n, i]));
  const body = new Set(bones.map((b, i) => (b.pose && b.r > 0 && !b.n.startsWith('cape') ? i : -1)).filter(i => i >= 0));
  const legLock = M.tpl === 'fish' ? null : (M.J.hips?.[1] ?? 0.5) + 0.03;
  const matKeys = Object.keys(M.mats), byMat = new Map<string, { g: THREE.BufferGeometry; idx: Uint16Array; w: Float32Array }[]>();
  for (const part of M.parts) {
    const g = norm(part.g); if (!part.keepUv) projUv(g, M.mats[part.m]?.uvd ?? 7); let sk: { idx: Uint16Array; w: Float32Array };
    if (typeof part.b === 'string') { const b = bi.get(part.b) ?? 0, n = g.getAttribute('position').count, idx = new Uint16Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { idx[i * 4] = b; w[i * 4] = 1; } sk = { idx, w }; }
    else { const allow = part.b ? new Set(part.b.map(n => bi.get(n)).filter((x): x is number => x !== undefined)) : body; sk = autoSkin(g, bones, allow, part.b ? null : legLock, part.sharp ?? 3); }
    if (!M.mats[part.m]) throw new Error('cgboss 材质缺失 ' + part.m);
    const l = byMat.get(part.m) ?? []; l.push({ g, ...sk }); byMat.set(part.m, l);
  }
  const P: number[] = [], Nn: number[] = [], U: number[] = [], SI: number[] = [], SW: number[] = [], I: number[] = [], groups: [number, number, number][] = []; let off = 0;
  const used = matKeys.filter(k => byMat.has(k));
  used.forEach((k, mi) => { const st = I.length;
    for (const { g, idx, w } of byMat.get(k)!) { const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv'), ix = g.index!;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); Nn.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u.getX(i), u.getY(i)); for (let j = 0; j < 4; j++) { SI.push(idx[i * 4 + j]); SW.push(w[i * 4 + j]); } }
      for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + off); off += p.count; }
    groups.push([st, I.length - st, mi]); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(off > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  for (const [s, c, m] of groups) geo.addGroup(s, c, m);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const b: Baked = { geo, bones, matKeys: used, specs: M.mats, tris: I.length / 3, tick: M.tick, top: M.top, tpl: M.tpl, ms: Math.round((globalThis.performance ?? Date).now() - t0), poseN };
  baked.set(id, b); return b;
}
export const cgBakeInfo = (id: string) => { const b = baked.get(id); return b ? { tris: b.tris, bones: b.bones.length, poseBones: b.poseN, extraBones: b.bones.length - b.poseN - b.bones.filter(x => x.pose && x.r === 0 && x.n !== 'root').length, mats: b.matKeys.length, bakeMs: b.ms, verts: b.geo.getAttribute('position').count } : null; };

type RigLike = { root: THREE.Group; body: THREE.Object3D; legs: THREE.Object3D[]; scale: number; flash: unknown[]; tick?: (dt: number, moving: boolean) => void; anim?: unknown };
export interface CgBuilt { rig: RigLike; anim: BossProcAnim; info: { tris: number; verts: number; bones: number; poseBones: number; extraBones: number; mats: number; bakeMs: number; height: number }; mesh: THREE.SkinnedMesh; bones: Map<string, THREE.Bone> }
/**
 * 建一个实例：层级 root → body（本体写受击后仰）→ poseG（状态机整体位移 / 前倾 / 倒地）→ scaleG（缩放 + 鱼形头部对齐）→ lift（程序化漂浮）→ 骨骼 + 蒙皮网格。
 * height = 本地显示身高（同 skinLuxRig）；offZ = 鱼形把头挪到单位原点。
 */
export function cgBuild(id: string, make: () => CgModel, o: BossAnimOpts & { height: number; offZ?: number }, E: CgEnv = {}): CgBuilt {
  const B = bake(id, make);
  const bones = new Map<string, THREE.Bone>(), all = new Map<string, THREE.Bone>(), list: THREE.Bone[] = [];
  for (const d of B.bones) {
    const b = new THREE.Bone(); b.name = 'cgb_' + d.n; const pp = d.p ? B.bones.find(x => x.n === d.p)!.at : [0, 0, 0] as V3;
    b.position.set(d.at[0] - pp[0], d.at[1] - pp[1], d.at[2] - pp[2]); if (d.p) all.get(d.p)!.add(b);
    all.set(d.n, b); list.push(b); if (d.pose) bones.set(d.n, b);
  }
  const mats = B.matKeys.map(k => makeMat(B.specs[k], E));
  const sm = new THREE.SkinnedMesh(B.geo, mats); sm.name = 'cg_skinned_' + id; sm.castShadow = true; sm.receiveShadow = false; sm.frustumCulled = false;
  const k = o.height / B.top;
  const poseG = new THREE.Group(), scaleG = new THREE.Group(), lift = new THREE.Group(); poseG.name = 'wl_pose'; scaleG.name = 'cg_scale'; lift.name = 'cg_lift';
  scaleG.scale.setScalar(k); if (o.offZ) scaleG.position.z = -o.offZ * k;
  lift.add(list[0]); lift.add(sm); scaleG.add(lift); poseG.add(scaleG);
  const body = new THREE.Group(), root = new THREE.Group(); root.name = 'wl_boss_' + id; root.userData.cgboss = id; body.add(poseG); root.add(body);
  poseG.updateMatrixWorld(true); sm.bind(new THREE.Skeleton(list));
  const fade = (f: number) => { for (const m of mats) { if (m.userData.op0 === undefined) { m.userData.op0 = m.opacity; m.userData.tr0 = m.transparent; } const tr = f < 1 || !!m.userData.tr0; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = m.userData.op0 * f; m.depthWrite = f > 0.6 && !m.userData.tr0; } };
  let t = Math.random() * 10;
  const tick = B.tick ? (dt: number, moving: boolean) => { t += dt; B.tick!({ t, dt, moving: moving ? 1 : 0, bone: n => all.get(n), lift, k }); } : undefined;
  const anim = new BossProcAnim(bones, poseG, B.tpl, o, o.height, tick, fade);
  const info = { ...cgBakeInfo(id)!, height: o.height };
  return { rig: { root, body, legs: [], scale: 1, flash: mats, anim }, anim, info, mesh: sm, bones: all };
}
/** 附加骨链的程序化摆动：每节按相位滞后的正弦摆（amp 弧度，hz 频率，lag 每节相位差），moving 时加大 */
export function swingChain(s: CgTick, names: string[], amp: V3, hz: number, lag = 0.6, ph = 0, moveK = 1.6) {
  const k = 1 + s.moving * (moveK - 1);
  names.forEach((n, i) => { const b = s.bone(n); if (!b) return; const w = s.t * hz * Math.PI * 2 - i * lag + ph, f = (1 + i * 0.35) * k;
    b.rotation.set(Math.sin(w) * amp[0] * f, Math.sin(w * 0.7 + 1.3) * amp[1] * f, Math.sin(w * 0.9 + 2.1) * amp[2] * f); });
}
