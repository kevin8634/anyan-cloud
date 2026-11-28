// ======================================================================
// 深潮之喉 · 莫尔维斯（井底 · 沉钟腔，尾王）—— 纯代码生成写实模型
// 轮廓：四足撑地的深海鮟鱇巨兽，巨大前倾的头颅、下颌外翻满口针牙；额顶钓竿垂下一口裂开的小铜钟当诱饵灯（青光）；
// 背脊上半埋着三口锈铜钟与藤壶壳，脊刺连蹼，尾端扇鳍；背钟下拖着断锁链。
// 骨骼：鱼形 fish 模板（body / head / jaw / lure / tail1-3 / finR-L / 四足，状态机逐招姿势直接驱动）；
// 附加骨：诱饵钟 1 节、两条锁链 × 2 节、两根须 × 2 节（程序化钟摆 / 拖曳）。
// ======================================================================
import { type CgModel, type CgPart, sweep, lathe, blob, cyl, torus, xf, extrude, cone, chain, disp, fbm3, swingChain, rand, along } from './cgboss_kit';
import type { V3 } from './boss_rig';

const J: Record<string, V3> = {
  body: [0, 0.55, 0], head: [0, 0.55, 0.25], snout: [0, 0.6, 0.62], jaw: [0, 0.47, 0.22], jawTip: [0, 0.33, 0.52], lure: [0, 0.85, 0.33], lureTip: [0, 0.72, 0.66],
  tail1: [0, 0.58, -0.25], tail2: [0, 0.62, -0.48], tailTip: [0, 0.62, -0.69], finR: [-0.24, 0.5, 0.03], finRt: [-0.36, 0.5, 0.03], finL: [0.24, 0.5, 0.03], finLt: [0.36, 0.5, 0.03],
  legRo: [-0.15, 0.3, 0.1], legRoT: [-0.22, 0, 0.12], legLo: [0.15, 0.3, 0.1], legLoT: [0.22, 0, 0.12], legRi: [-0.02, 0.3, 0], legRiT: [-0.01, 0.05, 0.15], legLi: [0.02, 0.3, 0], legLiT: [0.01, 0.05, 0.15], top: [0, 0.87, 0],
};

export function makeMorvis(): CgModel {
  const P: CgPart[] = [], add = (g: CgPart['g'], m: string, b?: CgPart['b'], o: Partial<CgPart> = {}) => P.push({ g, m, b, ...o }), rn = rand(909);
  // ---------- 躯干 → 尾（扫掠，前粗后细，背高腹圆）
  const trunk = sweep([[0, 0.56, 0.16], [0, 0.56, 0.0], [0, 0.58, -0.25], [0, 0.62, -0.48], [0, 0.62, -0.66]], t => 0.23 * (1 - t) ** 0.9 + 0.025, { seg: 30, steps: 34, cap1: true,
    rad: (t, a) => (1 + 0.18 * Math.max(0, Math.cos(a - Math.PI)) * 0) * (1 + 0.22 * Math.abs(Math.sin(a)) * (1 - t)) * (1 + 0.12 * Math.max(0, -Math.cos(a))), up: [0, 1, 0] });
  add(disp(trunk, (x, y, z) => (fbm3(x * 8, y * 8, z * 8, 3, 7) - 0.5) * 0.03), 'scale', ['body', 'tail1', 'tail2', 'tail3', 'head'], { sharp: 2 });
  // ---------- 头颅（上颌）：前低后高的巨大头盖，口缘外卷
  const skull = sweep([[0, 0.56, 0.08], [0, 0.6, 0.25], [0, 0.6, 0.45], [0, 0.59, 0.64]], t => 0.26 - 0.19 * t ** 1.6, { seg: 30, steps: 22, cap1: true, up: [0, 1, 0],
    rad: (t, a) => { const up = Math.cos(a), side = Math.abs(Math.sin(a)); return (up > -0.1 ? 1 + 0.15 * side : 0.55 + 0.45 * (1 + up)) * (1 + 0.15 * side * t); } });
  add(disp(skull, (x, y, z) => (fbm3(x * 10, y * 10, z * 10, 3, 9) - 0.5) * 0.04 + (y > 0.72 ? 0.01 : 0)), 'scale', ['head', 'body'], { sharp: 3 });
  // 眉骨 / 瘤
  for (const s of [-1, 1]) { add(xf(blob(0.045, 0.03, 0.07, 12, 8, 0.015, 3 + s), [s * 0.13, 0.72, 0.34], [0.2, 0, s * 0.3]), 'barnacle', 'head');
    add(xf(blob(0.03, 0.03, 0.03, 12, 10), [s * 0.165, 0.645, 0.43]), 'eyeBall', 'head'); add(xf(blob(0.012, 0.016, 0.01, 8, 6), [s * 0.19, 0.645, 0.445]), 'eye', 'head'); }
  // 上排针牙
  for (let i = 0; i < 22; i++) { const t = i / 21, a = -1.25 + t * 2.5, r = 0.16 + 0.04 * Math.cos(a), x = Math.sin(a) * r * 1.1, z = 0.5 + Math.cos(a) * 0.12, L = 0.05 + rn() * 0.07 * Math.cos(a);
    add(xf(cone(0.009, L, 5), [x, 0.5 - L / 2 + 0.02, z], [Math.PI + (rn() - 0.5) * 0.4, 0, (rn() - 0.5) * 0.3]), 'tooth', 'head'); }
  // ---------- 下颌：外翻的铲形下巴 + 下排长牙 + 两根须（附加骨）
  const jaw = sweep([[0, 0.44, 0.12], [0, 0.42, 0.28], [0, 0.37, 0.44], [0, 0.34, 0.56]], t => 0.2 - 0.06 * t, { seg: 26, steps: 18, cap1: true, up: [0, 1, 0],
    rad: (t, a) => { const up = Math.cos(a), side = Math.abs(Math.sin(a)); return (up > 0.3 ? 0.35 : 1) * (1 + 0.3 * side) * (1 + 0.15 * t * side); } });
  add(jaw, 'scaleBelly', ['jaw', 'head'], { sharp: 4 });
  for (let i = 0; i < 16; i++) { const t = i / 15, a = -1.2 + t * 2.4, x = Math.sin(a) * 0.22, z = 0.33 + Math.cos(a) * 0.22, L = 0.06 + rn() * 0.09 * (0.4 + Math.cos(a));
    add(xf(cone(0.011, L, 5), [x, 0.4 + L / 2, z], [-0.35 * Math.cos(a), 0, (rn() - 0.5) * 0.3]), 'tooth', 'jaw'); }
  add(xf(blob(0.15, 0.04, 0.17, 16, 8), [0, 0.43, 0.36]), 'gullet', ['jaw', 'head']);   // 口腔深处
  for (const s of [-1, 1]) { const n = s < 0 ? 'barR' : 'barL';
    add(sweep([[s * 0.17, 0.38, 0.47], [s * 0.2, 0.3, 0.5], [s * 0.22, 0.2, 0.47], [s * 0.21, 0.12, 0.43]], t => 0.012 - 0.009 * t, { seg: 6, steps: 12, cap1: true }), 'scaleBelly', [n + '1', n + '2', 'jaw'], { sharp: 2 }); }
  // ---------- 诱饵钓竿 + 裂钟灯
  add(sweep([[0, 0.76, 0.24], J.lure, [0, 0.93, 0.48], [0, 0.88, 0.6], [0, 0.8, 0.66]], t => 0.022 - 0.014 * t, { seg: 8, steps: 20 }), 'scale', ['lure', 'head'], { sharp: 3 });
  const bt: V3 = [0, 0.8, 0.66], bc: V3 = [0, 0.69, 0.68];
  add(sweep([bt, [0, 0.76, 0.67], [bc[0], bc[1] + 0.045, bc[2]]], 0.006, { seg: 5, steps: 6 }), 'scale', 'bulb');
  add(xf(lathe([[0.001, 0.05], [0.022, 0.047], [0.034, 0.03], [0.04, 0.0], [0.048, -0.012], [0.04, -0.012]], 18), bc), 'bronze', 'bulb');
  add(xf(blob(0.026, 0.03, 0.026, 10, 8), [bc[0], bc[1] + 0.005, bc[2]]), 'lureGlow', 'bulb');
  add(xf(cyl(0.004, 0.004, 0.06, 4), [bc[0] + 0.015, bc[1] + 0.01, bc[2] + 0.03], [0.3, 0, 0.5]), 'lureGlow', 'bulb');   // 裂缝透光
  // ---------- 胸鳍（扇形挤出）
  for (const s of [-1, 1]) { const R = s < 0 ? 'finR' : 'finL', f: [number, number][] = [[0, -0.03], [0.06, -0.08], [0.16, -0.07], [0.2, 0.0], [0.15, 0.08], [0.05, 0.06]];
    const g = extrude(f, 0.008, 0.003, 1); add(xf(g, [s * 0.2, 0.5, 0.05], [Math.PI / 2, 0, s < 0 ? Math.PI : 0]), 'fin', R);
    for (let k = 0; k < 5; k++) add(along(cyl(0.004, 0.002, 1, 4).translate(0, 0.5, 0), [s * 0.21, 0.5, 0.05], [s * (0.21 + 0.17 * Math.cos(-0.9 + k * 0.45)), 0.5, 0.05 + 0.13 * Math.sin(-0.9 + k * 0.45) * 0.6]), 'tooth', R); }
  // ---------- 脊刺 + 蹼
  for (let i = 0; i < 9; i++) { const z = 0.12 - i * 0.075, y = 0.78 - i * 0.012 - (i > 4 ? (i - 4) * 0.025 : 0), L = 0.12 - i * 0.008;
    add(xf(cone(0.012, L, 5), [0, y + L / 2 - 0.02, z], [-0.5, 0, 0]), 'tooth', i < 3 ? 'body' : i < 6 ? 'tail1' : 'tail2'); }
  add(xf(extrude([[0.12, 0], [-0.5, 0], [-0.45, 0.06], [-0.2, 0.1], [0.05, 0.11]], 0.006, 0.002), [0, 0.74, 0.0], [0, -Math.PI / 2, 0]), 'fin', ['body', 'tail1', 'tail2'], { sharp: 2 });
  // 尾扇
  add(xf(extrude([[0, -0.02], [-0.22, -0.16], [-0.18, -0.02], [-0.24, 0.12], [0, 0.03]], 0.008, 0.003, 1), [0, 0.62, -0.62], [0, Math.PI / 2, 0]), 'fin', 'tail3');
  // ---------- 背上的三口沉钟 + 藤壶壳
  const bells: [V3, number, number][] = [[[-0.07, 0.76, 0.02], 0.08, -0.25], [[0.09, 0.74, -0.12], 0.065, 0.35], [[-0.02, 0.72, -0.27], 0.055, -0.1]];
  for (const [c, r, tilt] of bells) { add(xf(lathe([[0.001, r * 1.4], [r * 0.45, r * 1.35], [r * 0.7, r * 0.9], [r * 0.85, r * 0.2], [r * 1.05, 0], [r * 0.95, -0.005]], 20), c, [0.3, 0, tilt]), 'bronze', ['body', 'tail1']);
    add(xf(torus(r * 0.95, r * 0.08, 5, 20), [c[0], c[1] + 0.002, c[2]], [Math.PI / 2 + 0.3, 0, tilt]), 'bronze', ['body', 'tail1']); }
  for (let i = 0; i < 14; i++) { const a = rn() * Math.PI * 2, z = 0.15 - rn() * 0.45, y = 0.7 + rn() * 0.05, x = (rn() - 0.5) * 0.3;
    add(xf(cyl(0.012 + rn() * 0.012, 0.02 + rn() * 0.015, 0.02 + rn() * 0.02, 7), [x, y, z], [(rn() - 0.5) * 0.6, a, (rn() - 0.5) * 0.6]), 'barnacle', ['body', 'tail1']); }
  add(xf(blob(0.09, 0.035, 0.12, 14, 8, 0.02, 13, 10), [0.03, 0.75, -0.05]), 'barnacle', ['body', 'tail1'], { sharp: 2 });
  // 背钟下的断锁链（附加骨拖曳）
  for (const s of [-1, 1]) { const n = s < 0 ? 'chR' : 'chL', a: V3 = [s * 0.14, 0.72, -0.05];
    add(chain([a, [s * 0.2, 0.62, -0.12], [s * 0.22, 0.48, -0.2], [s * 0.22, 0.34, -0.26]], 0.04, 0.008), 'iron', [n + '1', n + '2']); }
  // ---------- 四足（节肢：股节 + 胫节 + 爪）
  const legs: [string, V3, V3][] = [['legRo', J.legRo, J.legRoT], ['legLo', J.legLo, J.legLoT], ['legRi', J.legRi, J.legRiT], ['legLi', J.legLi, J.legLiT]];
  for (const [n, a, b] of legs) { const s = Math.sign(a[0]) || 1, out = n.endsWith('o') ? 1 : 0.4, knee: V3 = [a[0] + s * 0.08 * out, (a[1] + b[1]) / 2 + 0.12, (a[2] + b[2]) / 2 + 0.03];
    add(sweep([[a[0] * 0.6, a[1] + 0.14, a[2]], [a[0], a[1] + 0.04, a[2]], knee, [b[0], b[1] + 0.05, b[2]]], t => 0.05 - 0.025 * t, { seg: 10, steps: 16 }), 'scale', [n, 'body'], { sharp: 3 });
    add(xf(blob(0.035, 0.03, 0.035, 10, 8), knee), 'barnacle', n);
    for (const e of [-1, 0, 1]) add(xf(cone(0.012, 0.06, 5), [b[0] + e * 0.02, b[1] + 0.02, b[2] + 0.03], [Math.PI / 2 + 0.6, e * 0.4, 0]), 'tooth', n); }
  return {
    tpl: 'fish', J, top: 0.87, parts: P, R: { body: 0.26, head: 0.22, tail1: 0.2, tail2: 0.16, tail3: 0.12, jaw: 0.18 },
    extra: [
      { n: 'bulb', p: 'lure', at: bt, to: bc, r: 0.04 },
      { n: 'chR1', p: 'body', at: [-0.14, 0.72, -0.05], to: [-0.22, 0.48, -0.2], r: 0.06 }, { n: 'chR2', p: 'chR1', at: [-0.22, 0.48, -0.2], to: [-0.22, 0.34, -0.26], r: 0.06 },
      { n: 'chL1', p: 'body', at: [0.14, 0.72, -0.05], to: [0.22, 0.48, -0.2], r: 0.06 }, { n: 'chL2', p: 'chL1', at: [0.22, 0.48, -0.2], to: [0.22, 0.34, -0.26], r: 0.06 },
      { n: 'barR1', p: 'jaw', at: [-0.17, 0.38, 0.47], to: [-0.22, 0.24, 0.48], r: 0.04 }, { n: 'barR2', p: 'barR1', at: [-0.22, 0.24, 0.48], to: [-0.21, 0.12, 0.43], r: 0.04 },
      { n: 'barL1', p: 'jaw', at: [0.17, 0.38, 0.47], to: [0.22, 0.24, 0.48], r: 0.04 }, { n: 'barL2', p: 'barL1', at: [0.22, 0.24, 0.48], to: [0.21, 0.12, 0.43], r: 0.04 },
    ],
    tips: [{ n: 'tipR', p: 'jaw', at: J.jawTip }],
    mats: {
      scale: { kind: 'scale', tint: 0x8a9a90, rough: 1, metal: 0.3, env: 0.5, uvd: 1.7, nScale: 1.2 },
      scaleBelly: { kind: 'skin', tint: 0x8a9488, rough: 0.7, metal: 0, uvd: 9 },
      gullet: { kind: 'skin', tint: 0x4a1a20, rough: 0.4, metal: 0, emissive: 0x200508, emi: 1 },
      tooth: { kind: 'bone', tint: 0xd8d0c0, rough: 0.8, metal: 0, uvd: 20 },
      fin: { kind: 'skin', tint: 0x4a6a6a, rough: 0.5, metal: 0, side: 2, uvd: 8 },
      bronze: { kind: 'bronze', rough: 1, metal: 1, env: 0.9, uvd: 9 },
      barnacle: { kind: 'barnacle', rough: 1, metal: 0, uvd: 10 },
      iron: { kind: 'iron', rough: 1, metal: 1 },
      eyeBall: { kind: 'bone', tint: 0x9ab0b0, rough: 0.2, metal: 0 },
      eye: { kind: 'glow', emissive: 0x50f0e0, emi: 3 },
      lureGlow: { kind: 'glow', emissive: 0x50fff0, emi: 5 },
    },
    tick: s => {
      swingChain(s, ['bulb'], [0.4, 0.05, 0.3], 0.5, 0, 0, 1.4);
      swingChain(s, ['chR1', 'chR2'], [0.15, 0.04, 0.12], 0.35, 0.8, 0, 1.8); swingChain(s, ['chL1', 'chL2'], [0.15, 0.04, 0.12], 0.35, 0.8, 1.6, 1.8);
      swingChain(s, ['barR1', 'barR2'], [0.2, 0.05, 0.15], 0.45, 0.7, 0.4); swingChain(s, ['barL1', 'barL2'], [0.2, 0.05, 0.15], 0.45, 0.7, 2.2);
    },
  };
}
