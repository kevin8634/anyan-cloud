// ========== 11-28 代码生成角色：程序化 PBR 贴图（纯数学，DataTexture，不用 canvas / 外部图片） ==========
// 每张材质按 (u, v) 逐像素算：底色、高度、粗糙度、金属度、透明度、自发光；法线贴图由高度场中心差分得到（四方连续）。
// 固定种子，结果每次一样。本文件只依赖 three。
import * as THREE from 'three';

// ---------------------------------------------------------------- 噪声（周期 p，可四方连续）
const hash = (x: number, y: number, s: number) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const fade = (t: number) => t * t * (3 - 2 * t);
export function vnoise(x: number, y: number, p: number, s: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = fade(x - ix), fy = fade(y - iy);
  const m = (a: number) => ((a % p) + p) % p;
  const a = hash(m(ix), m(iy), s), b = hash(m(ix + 1), m(iy), s), c = hash(m(ix), m(iy + 1), s), d = hash(m(ix + 1), m(iy + 1), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** u, v ∈ [0,1)；p 基础格数（整数）；返回约 0–1 */
export function fbm(u: number, v: number, p: number, oct: number, s: number): number {
  let r = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { r += amp * vnoise(u * p * f, v * p * f, p * f, s + i * 17); n += amp; amp *= 0.5; f *= 2; }
  return r / n;
}
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Px { r: number; g: number; b: number; h: number; ro: number; me: number; a: number; e: number }
type Fn = (u: number, v: number, o: Px) => void;
export interface PbrSet { map: THREE.DataTexture; normalMap: THREE.DataTexture; orm: THREE.DataTexture; alpha: boolean }

function tex(data: Uint8Array<ArrayBuffer>, n: number, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
/** 逐像素生成一套 PBR：map（sRGB，A = 透明度）、normalMap（切线空间）、orm（G 粗糙 / B 金属，glTF 排布） */
export function genPbr(n: number, f: Fn, normalK = 1): PbrSet {
  const H = new Float32Array(n * n), col = new Uint8Array(new ArrayBuffer(n * n * 4)), orm = new Uint8Array(new ArrayBuffer(n * n * 4)), nrm = new Uint8Array(new ArrayBuffer(n * n * 4));
  const o: Px = { r: 0, g: 0, b: 0, h: 0, ro: 0.5, me: 0, a: 1, e: 0 }; let alpha = false;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    o.r = o.g = o.b = 0.5; o.h = 0; o.ro = 0.6; o.me = 0; o.a = 1; o.e = 0;
    f((x + 0.5) / n, (y + 0.5) / n, o);
    const i = y * n + x, j = i * 4;
    H[i] = o.h;
    col[j] = clamp(o.r) * 255; col[j + 1] = clamp(o.g) * 255; col[j + 2] = clamp(o.b) * 255; col[j + 3] = clamp(o.a) * 255; if (o.a < 0.99) alpha = true;
    orm[j] = 255; orm[j + 1] = clamp(o.ro, 0.04) * 255; orm[j + 2] = clamp(o.me) * 255; orm[j + 3] = 255;
  }
  const k = normalK * n / 64;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const L = H[y * n + (x + n - 1) % n], R = H[y * n + (x + 1) % n], D = H[((y + n - 1) % n) * n + x], U = H[((y + 1) % n) * n + x];
    let nx = (L - R) * k, ny = (D - U) * k; const nz = 1, l = Math.hypot(nx, ny, nz); nx /= l; ny /= l;
    const j = (y * n + x) * 4; nrm[j] = (nx * 0.5 + 0.5) * 255; nrm[j + 1] = (ny * 0.5 + 0.5) * 255; nrm[j + 2] = (nz / l * 0.5 + 0.5) * 255; nrm[j + 3] = 255;
  }
  return { map: tex(col, n, true), normalMap: tex(nrm, n, false), orm: tex(orm, n, false), alpha };
}

// ---------------------------------------------------------------- 各材质
const rgb = (o: Px, r: number, g: number, b: number) => { o.r = r; o.g = g; o.b = b; };
/** 细划痕：一组随机方向的细线，返回 0–1 */
function scratches(u: number, v: number, s: number, cnt: number): number {
  let m = 0;
  for (let i = 0; i < cnt; i++) {
    const a = hash(i, 1, s) * Math.PI, cx = hash(i, 2, s), cy = hash(i, 3, s), len = 0.05 + hash(i, 4, s) * 0.18;
    let dx = u - cx, dy = v - cy; dx -= Math.round(dx); dy -= Math.round(dy);
    const ca = Math.cos(a), sa = Math.sin(a), t = dx * ca + dy * sa, d = Math.abs(-dx * sa + dy * ca);
    if (Math.abs(t) < len) m = Math.max(m, (1 - sstep(0.0004, 0.0018, d)) * (1 - Math.abs(t) / len));
  }
  return m;
}
/** 卷草纹（暗金纹 / 刻花）：沿 u 方向重复的涡卷，带状区域 0–1 */
function scroll(u: number, w: number, rep: number): number {
  const x = u * rep, fx = x - Math.floor(x), y = w;   // w ∈ [-1,1] 带内纵坐标
  const c1 = Math.abs(y - 0.55 * Math.sin(fx * Math.PI * 2));
  const cx = fx < 0.5 ? 0.25 : 0.75, cy = fx < 0.5 ? 0.35 : -0.35, r = Math.hypot((fx - cx) * 2.2, y - cy);
  const curl = Math.abs(r - 0.32 - 0.08 * Math.atan2(y - cy, fx - cx));
  return Math.max(1 - sstep(0.05, 0.12, c1), (r < 0.5 ? 1 - sstep(0.04, 0.1, curl) : 0));
}

/** 暗钢板甲：锤痕 + 划痕 + 缝隙锈污；trim = 贴图上下边沿的暗金卷草纹带 */
export const steelFn = (trim: boolean): Fn => (u, v, o) => {
  const ham = fbm(u, v, 9, 4, 11), dent = Math.abs(vnoise(u * 24, v * 24, 24, 5) - 0.5) * 2, sc = scratches(u, v, 7, 70);
  const dirt = sstep(0.55, 0.8, fbm(u, v, 5, 4, 23));
  let c = 0.11 + ham * 0.06 + sc * 0.22;
  rgb(o, c * 0.95, c * 0.98, c * 1.04); o.me = 0.92; o.ro = 0.42 + ham * 0.2 - sc * 0.22 + dirt * 0.25; o.h = ham * 0.6 - dent * 0.25 + sc * -0.15;
  if (dirt > 0) { o.r = mix(o.r, 0.12, dirt * 0.6); o.g = mix(o.g, 0.075, dirt * 0.6); o.b = mix(o.b, 0.04, dirt * 0.6); o.me = mix(o.me, 0.3, dirt); }
  // 铆钉行
  { const rx = (u * 24) % 1 - 0.5, band = Math.min(Math.abs(v - 0.06), Math.abs(v - 0.94)); const rv = Math.hypot(rx * 0.04, band); if (rv < 0.012) { o.h += (1 - rv / 0.012) * 1.2; o.ro -= 0.1; c = 0.25; } }
  if (trim) {
    const d = Math.min(v, 1 - v);
    if (d < 0.07) {
      const w = (d / 0.07) * 2 - 1, g = scroll(u, w, 10), edge = 1 - sstep(0.004, 0.01, Math.abs(d - 0.068));
      const gold = Math.max(g, edge) * (1 - 0.35 * fbm(u, v, 31, 2, 3));
      if (gold > 0) { o.r = mix(o.r, 0.52, gold); o.g = mix(o.g, 0.38, gold); o.b = mix(o.b, 0.16, gold); o.me = 1; o.ro = mix(o.ro, 0.33, gold); o.h += gold * 0.5; }
    }
  }
};
/** 青铜（钟形肩甲 / 护颈 / 腰扣）：刻花 + 凹处铜绿；verd = 铜绿程度（法师更重） */
export const bronzeFn = (verd: number): Fn => (u, v, o) => {
  const n = fbm(u, v, 8, 4, 41), sc = scratches(u, v, 13, 40), cav = sstep(0.5, 0.75, fbm(u, v, 6, 4, 43));
  const g = scroll(u, ((v * 4) % 1) * 2 - 1, 8) * (0.6 + 0.4 * n);
  rgb(o, 0.50 + n * 0.12 + sc * 0.2, 0.36 + n * 0.08 + sc * 0.15, 0.17 + n * 0.04 + sc * 0.08); o.me = 1; o.ro = 0.34 + n * 0.18 - sc * 0.15; o.h = n * 0.5 - g * 0.6;
  const pat = clamp(cav * verd + g * verd * 0.6);
  if (pat > 0) { o.r = mix(o.r, 0.16, pat); o.g = mix(o.g, 0.36, pat); o.b = mix(o.b, 0.30, pat); o.me = mix(1, 0.15, pat); o.ro = mix(o.ro, 0.8, pat); }
  if (g > 0.3) { o.r *= 0.75; o.g *= 0.75; o.b *= 0.75; }
};
/** 米白破罩袍：粗布纹 + 污渍 + 下摆撕裂（透明）；emblem = 前片绣两只钟纹（暗金线） */
export const clothFn = (emblem: boolean, base: [number, number, number], torn: number): Fn => (u, v, o) => {
  const wv = (Math.sin(u * Math.PI * 2 * 160) * Math.sin(v * Math.PI * 2 * 160)) * 0.5 + 0.5, n = fbm(u, v, 6, 5, 61), st = sstep(0.55, 0.85, fbm(u, v, 4, 4, 67));
  const grime = sstep(0.4, 1, v) * 0.55 + st * 0.35;
  rgb(o, base[0] * (0.85 + n * 0.25), base[1] * (0.85 + n * 0.25), base[2] * (0.85 + n * 0.25));
  o.r = mix(o.r, base[0] * 0.35, grime); o.g = mix(o.g, base[1] * 0.32, grime); o.b = mix(o.b, base[2] * 0.28, grime);
  o.ro = 0.88 + n * 0.1; o.me = 0; o.h = wv * 0.25 + n * 0.5;
  if (emblem) {
    for (const cy of [0.27, 0.66]) {   // 钟：上窄下宽的剪影 + 顶钮；描边金线、内部斜纹绣
      const x = (u - 0.5) / 0.16, y = (v - cy) / 0.13 + 0.5;
      if (y > -0.25 && y < 1.15 && Math.abs(x) < 1.5) {
        const hw = 0.32 + 0.55 * Math.pow(clamp(y), 2.2) + (y > 0.88 ? 0.12 : 0), inB = y > 0 && y < 1 && Math.abs(x) < hw;
        const dEdge = Math.min(Math.abs(Math.abs(x) - hw), y > 0 && y < 1 ? 9 : 0) + (y < 0 || y > 1 ? Math.min(Math.abs(y), Math.abs(y - 1)) : 0);
        const knob = Math.hypot(x, (y + 0.12) * 1.3) < 0.13, lip = Math.abs(y - 0.88) < 0.025 && Math.abs(x) < hw;
        const line = (inB && dEdge < 0.06) || knob || lip, hatch = inB && ((x + y * 0.6) * 18 % 1) < 0.35;
        const orn = Math.abs(Math.hypot(x, y - 0.5) - 1.25 - 0.05 * Math.sin(Math.atan2(y - 0.5, x) * 9)) < 0.035;
        const t = line || orn ? 1 : hatch ? 0.55 : 0;
        if (t > 0) { o.r = mix(o.r, 0.55, t); o.g = mix(o.g, 0.41, t); o.b = mix(o.b, 0.17, t); o.h += t * 0.7; o.ro = mix(o.ro, 0.55, t); o.me = t * 0.6; }
      }
    }
  }
  if (torn > 0) {   // 下摆撕裂 + 破洞
    const jag = 0.18 * fbm(u, 0.5, 12, 3, 71) + 0.07 * Math.abs(((u * 23) % 1) - 0.5) * 2, edge = 1 - torn * 0.17 - jag;
    if (v > edge) o.a = 0;
    else if (v > edge - 0.04) { o.r *= 0.55; o.g *= 0.5; o.b *= 0.45; }
    if (v > 0.45 && fbm(u, v, 9, 3, 73) > 0.73) o.a = 0;
  }
};
/** 皮革（腰带 / 护臂 / 半指手套 / 靴）：皱纹 + 缝线 + 磨亮 */
export const leatherFn = (dark = 1): Fn => (u, v, o) => {
  const n = fbm(u, v, 7, 5, 81), wr = Math.abs(vnoise(u * 30, v * 6, 30, 83) - 0.5) * 2, st = Math.abs(((v * 6) % 1) - 0.5) > 0.44 && ((u * 80) % 1) < 0.5;
  rgb(o, (0.20 + n * 0.08) * dark, (0.125 + n * 0.05) * dark, (0.07 + n * 0.03) * dark); o.ro = 0.62 + n * 0.2 - wr * 0.1; o.h = n * 0.4 - wr * 0.3; o.me = 0;
  if (st) { o.h += 0.4; o.r += 0.06; o.g += 0.05; o.b += 0.03; }
  // 皮带扣带横条
  if (Math.abs(((v * 3) % 1) - 0.5) < 0.06) { o.h -= 0.5; o.r *= 0.7; o.g *= 0.7; o.b *= 0.7; }
};
/** 深色布（裤子 / 法袍）；hem = 下沿青铜色绣边；glint = 法袍暗纹 */
export const darkClothFn = (base: [number, number, number], hem: boolean): Fn => (u, v, o) => {
  const wv = (Math.sin(u * Math.PI * 2 * 120) + Math.sin(v * Math.PI * 2 * 120)) * 0.25 + 0.5, n = fbm(u, v, 5, 5, 91), fold = fbm(u * 0.5, v, 3, 3, 93);
  rgb(o, base[0] * (0.8 + n * 0.5), base[1] * (0.8 + n * 0.5), base[2] * (0.8 + n * 0.5)); o.ro = 0.82 + n * 0.12; o.me = 0; o.h = wv * 0.2 + fold * 0.6;
  const dust = sstep(0.6, 1, v) * 0.4; o.r = mix(o.r, 0.16, dust * 0.4); o.g = mix(o.g, 0.14, dust * 0.4); o.b = mix(o.b, 0.12, dust * 0.4);
  if (hem && v > 0.86) {
    const w = ((v - 0.86) / 0.12) * 2 - 1, g = scroll(u, w, 14) + (Math.abs(v - 0.865) < 0.004 || Math.abs(v - 0.975) < 0.004 ? 1 : 0);
    if (g > 0) { const t = clamp(g); o.r = mix(o.r, 0.32, t); o.g = mix(o.g, 0.30, t); o.b = mix(o.b, 0.20, t); o.h += t * 0.6; o.me = t * 0.7; o.ro = mix(o.ro, 0.45, t); }
  }
};
/** 皮肤：毛孔细法线 + 微红斑；五官明暗靠顶点色 */
export const skinFn: Fn = (u, v, o) => {
  const n = fbm(u, v, 10, 4, 101), pore = vnoise(u * 160, v * 160, 160, 103), bl = fbm(u, v, 3, 3, 107);
  rgb(o, 0.66 + n * 0.06 + bl * 0.05, 0.47 + n * 0.05, 0.38 + n * 0.04); o.ro = 0.5 + n * 0.12 + pore * 0.08; o.me = 0; o.h = n * 0.3 - pore * 0.35;
};
/** 头发：沿 v 的发丝 */
export const hairFn = (base: [number, number, number]): Fn => (u, v, o) => {
  const s = vnoise(u * 90, v * 4, 90, 111), s2 = vnoise(u * 220, v * 8, 220, 113);
  const k = 0.7 + s * 0.4 + s2 * 0.2; rgb(o, base[0] * k, base[1] * k, base[2] * k); o.ro = 0.45 + s2 * 0.2; o.me = 0; o.h = s * 0.6 + s2 * 0.4;
};
