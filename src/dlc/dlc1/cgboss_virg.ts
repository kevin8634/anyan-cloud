// ======================================================================
// 寒誓骑士 · 维尔格（冰封湖面）—— 纯代码生成写实模型
// 轮廓：宽肩重甲骑士，头盔是一口倒扣的钟（钟口罩住下颌、正面一道冷蓝目缝），三层叠甲肩上挂满冰凌，
// 右手一柄几乎拖地的寒铁巨剑，左前臂扣一面钟形塔盾（青铜包边、中心冰符发光），背后破烂披风，左肩与背上长出冰晶簇。
// 骨骼：人形 H 模板 + 披风三节（状态机自带）；附加骨：腰侧两条誓约锁链 × 2 节、盔顶钟舌 1 节（钟摆）。
// ======================================================================
import { type CgModel, type CgPart, sweep, lathe, blob, cyl, torus, xf, extrude, along, cone, chain, disp, fbm3, box, swingChain, rand, strip } from './cgboss_kit';
import type { V3 } from './boss_rig';

const J: Record<string, V3> = {
  hips: [0, 0.49, -0.02], spine: [0, 0.6, -0.02], chest: [0, 0.71, -0.01], neck: [0, 0.805, 0.0], head: [0, 0.86, 0.01], top: [0, 1.0, 0.0],
  shR: [-0.17, 0.77, -0.01], elR: [-0.225, 0.6, 0.03], haR: [-0.2, 0.45, 0.13], shL: [0.17, 0.77, -0.01], elL: [0.225, 0.6, 0.02], haL: [0.24, 0.47, 0.09],
  thR: [-0.075, 0.47, -0.02], knR: [-0.08, 0.26, 0.0], ftR: [-0.085, 0.045, -0.01], thL: [0.075, 0.47, -0.02], knL: [0.08, 0.26, -0.01], ftL: [0.085, 0.045, -0.02],
  capeA: [0, 0.75, -0.13], capeB: [0, 0.42, -0.2], capeC: [0, 0.1, -0.26],
};

export function makeVirg(): CgModel {
  const P: CgPart[] = [], add = (g: CgPart['g'], m: string, b?: CgPart['b'], o: Partial<CgPart> = {}) => P.push({ g, m, b, ...o });
  const rn = rand(303);
  // ---------- 胸甲（扫掠）+ 腹甲分段 + 护颈
  add(sweep([[0, 0.55, -0.02], [0, 0.63, -0.015], [0, 0.72, 0.0], [0, 0.8, 0.0]], t => 0.13 + 0.035 * Math.sin(t * Math.PI * 0.85), { seg: 28, steps: 16, cap0: true,
    rad: (t, a) => (1 + 0.32 * Math.abs(Math.sin(a))) * (1 + 0.1 * Math.max(0, Math.cos(a)) * t) * (1 - 0.05 * Math.max(0, Math.cos(a * 2 - 0.2)) * (Math.abs(Math.sin(a)) < 0.2 ? 1 : 0)) }), 'steel', ['spine', 'chest', 'neck', 'hips']);
  add(xf(cyl(0.004, 0.004, 0.2, 4), [0, 0.69, 0.18], [0.12, 0, 0]), 'bronze', 'chest');   // 胸脊
  for (let k = 0; k < 3; k++) add(xf(lathe([[0.17 + k * 0.006, 0], [0.175 + k * 0.006, 0.012], [0.165 + k * 0.006, 0.045]], 28), [0, 0.5 + k * 0.035, -0.015], [0, 0, 0], [1.18, 1, 0.9]), 'steel', ['hips', 'spine']);
  add(xf(lathe([[0.11, 0], [0.12, 0.02], [0.1, 0.05], [0.08, 0.06]], 24), [0, 0.775, 0.0]), 'steel', ['chest', 'neck']);
  // 腰带 + 草摆甲（四片垂板）
  add(xf(torus(0.19, 0.014, 6, 32), [0, 0.49, -0.015], [Math.PI / 2, 0, 0], [1.08, 0.85, 1]), 'leather', 'hips');
  for (let i = 0; i < 6; i++) { const a = -1.6 + i * 0.64, side = i < 3 ? 'thR' : 'thL';
    add(xf(lathe([[0.19, 0.0], [0.205, -0.08], [0.22, -0.16]], 6, a - 0.32, 0.62), [0, 0.48, -0.015], [0, 0, 0], [1.05, 1, 0.9]), 'steel', ['hips', side], { sharp: 2 }); }
  // ---------- 钟盔：钟形车削 + 钟口罩下颌 + 冷蓝目缝 + 盔脊 + 顶部钟钮
  add(xf(lathe([[0.112, 0.0], [0.116, 0.006], [0.1, 0.02], [0.09, 0.05], [0.088, 0.09], [0.083, 0.12], [0.07, 0.14], [0.045, 0.148], [0.001, 0.15]], 32), [0, 0.815, 0.01]), 'bronzeHelm', 'head');
  add(xf(torus(0.112, 0.008, 6, 32), [0, 0.818, 0.01], [Math.PI / 2, 0, 0]), 'bronze', 'head');
  add(xf(box(0.11, 0.012, 0.03), [0, 0.89, 0.093]), 'eye', 'head');
  add(xf(box(0.008, 0.05, 0.02), [0, 0.86, 0.098]), 'steel', 'head');
  add(xf(extrude([[0, 0], [0.09, 0.0], [0.07, 0.03], [0.0, 0.05]], 0.01, 0.002), [0, 0.95, -0.05], [0, Math.PI / 2, 0]), 'steel', 'head');   // 盔脊
  add(xf(torus(0.02, 0.006, 6, 12), [0, 0.975, 0.01], [0, Math.PI / 2, 0]), 'bronze', 'head');
  add(xf(cyl(0.003, 0.003, 0.05, 5), [0, 0.835, 0.01]), 'iron', 'clap'); add(xf(blob(0.018, 0.018, 0.018, 8, 6), [0, 0.81, 0.01]), 'iron', 'clap');   // 钟舌（盔里，钟摆）
  // ---------- 三层肩甲 + 冰凌
  for (const s of [-1, 1]) { const R = s < 0 ? 'R' : 'L', sh = J['sh' + R];
    for (let k = 0; k < 3; k++) add(xf(lathe([[0.001, 0.07], [0.05, 0.065], [0.09, 0.04], [0.11 - k * 0.006, 0.0]], 18), [sh[0] + s * (0.02 + k * 0.012), sh[1] + 0.03 - k * 0.042, sh[2]], [0, 0, s * (-0.5 - k * 0.12)], [1, 1, 1.05]), 'steel', ['sh' + R, 'chest'], { sharp: 2.5 });
    for (let i = 0; i < 7; i++) { const a = -1.1 + i * 0.37, L = 0.04 + rn() * 0.06; add(xf(cone(0.009, L, 5), [sh[0] + s * (0.1 + Math.cos(a) * 0.02), sh[1] - 0.09 - L / 2, sh[2] + Math.sin(a) * 0.09], [Math.PI, 0, s * 0.3]), 'ice', 'sh' + R); }
  }
  // 冰晶簇（左肩 + 背）
  const crystals = (c: V3, n: number, sc: number, bone: string, seed: number) => { const r = rand(seed); for (let i = 0; i < n; i++) { const L = sc * (0.6 + r()), g = cone(sc * 0.18, L, 6); g.translate(0, L / 2, 0);
    add(xf(g, c, [(r() - 0.5) * 1.4, r() * 6, (r() - 0.5) * 1.4]), 'ice', bone); } };
  crystals([0.2, 0.83, -0.02], 6, 0.09, 'shL', 5); crystals([-0.06, 0.74, -0.15], 5, 0.07, 'chest', 6); crystals([0.05, 0.66, -0.16], 3, 0.05, 'chest', 7);
  // ---------- 手臂甲
  for (const s of [-1, 1]) { const R = s < 0 ? 'R' : 'L', sh = J['sh' + R], el = J['el' + R], ha = J['ha' + R];
    add(sweep([[sh[0], sh[1] - 0.03, sh[2]], el], t => 0.06 - 0.01 * t, { seg: 14, steps: 8 }), 'mail', ['sh' + R, 'el' + R]);
    add(sweep([[sh[0] + s * 0.01, sh[1] - 0.06, sh[2]], [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 - 0.01, sh[2] + 0.01]], 0.064, { seg: 14, steps: 4 }), 'steel', 'sh' + R);
    add(xf(blob(0.055, 0.05, 0.06, 12, 8), el), 'steel', ['el' + R, 'sh' + R]);
    add(xf(cone(0.012, 0.06, 5), [el[0] + s * 0.035, el[1], el[2] - 0.04], [-1.2, 0, s * 0.6]), 'steel', 'el' + R);
    add(sweep([[el[0], el[1] - 0.02, el[2]], [ha[0], ha[1] + 0.035, ha[2]]], t => 0.054 + 0.01 * t, { seg: 14, steps: 6 }), 'steel', ['el' + R, 'ha' + R]);
    add(xf(blob(0.042, 0.05, 0.05, 12, 8, 0.006, 9), [ha[0], ha[1] - 0.015, ha[2]]), 'steel', 'ha' + R);
  }
  // ---------- 腿甲
  for (const s of [-1, 1]) { const R = s < 0 ? 'R' : 'L', th = J['th' + R], kn = J['kn' + R], ft = J['ft' + R];
    add(sweep([[th[0], th[1] + 0.03, th[2]], kn], t => 0.085 - 0.02 * t, { seg: 14, steps: 8 }), 'mail', ['hips', 'th' + R, 'kn' + R]);
    add(sweep([[th[0], th[1] - 0.04, th[2] + 0.005], [kn[0], kn[1] + 0.04, kn[2] + 0.01]], 0.083, { seg: 14, steps: 6, arc: [-1.9, 1.9] }), 'steel', 'th' + R);
    add(xf(blob(0.055, 0.055, 0.05, 12, 8), [kn[0], kn[1], kn[2] + 0.035]), 'steel', ['kn' + R, 'th' + R]);
    add(sweep([[kn[0], kn[1] - 0.02, kn[2]], [ft[0], ft[1] + 0.04, ft[2]]], t => 0.066 - 0.012 * t + 0.01 * Math.sin(t * Math.PI), { seg: 14, steps: 8 }), 'steel', ['kn' + R, 'ft' + R]);
    add(xf(blob(0.055, 0.04, 0.11, 12, 8), [ft[0], 0.035, ft[2] + 0.045]), 'steel', 'ft' + R);
    for (let k = 0; k < 3; k++) add(xf(lathe([[0.05, 0], [0.052, 0.01], [0.045, 0.03]], 12, -1.6, 3.2), [ft[0], 0.03 + k * 0.012, ft[2] + 0.06 + k * 0.025], [-1.3, 0, 0], [1, 1, 0.7]), 'steel', 'ft' + R);
  }
  // ---------- 披风（背后半圈，三节披风骨）+ 撕裂下缘
  const cape = sweep([[0, 0.79, -0.07], [0, 0.6, -0.17], [0, 0.35, -0.22], [0, 0.07, -0.27]], t => 0.16 + 0.07 * t, { seg: 22, steps: 18, arc: [Math.PI * 0.62, Math.PI * 1.38], rad: (t, a) => 1 + 0.06 * Math.sin(a * 8 + t * 3) });
  add(disp(cape, (x, y, z) => (fbm3(x * 10, y * 6, z * 10, 3, 33) - 0.5) * 0.03), 'cape', ['capeA', 'capeB', 'capeC', 'chest'], { sharp: 2 });
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.66 + i * 0.085), r = 0.23, x = Math.sin(a) * r, z = Math.cos(a) * r - 0.27 + 0.0;
    add(strip([[x, 0.1, z + 0.0], [x * 1.02, 0.04, z - 0.01], [x * 1.03, 0.0 - rn() * 0.04, z - 0.02]], 0.04, [Math.cos(a), 0, -Math.sin(a)], { steps: 4, cols: 2, jag: 0.05, seed: 50 + i }), 'cape', ['capeC'], { keepUv: true }); }
  // ---------- 誓约锁链（腰侧垂下，附加骨）
  for (const s of [-1, 1]) add(chain([[s * 0.17, 0.47, 0.06], [s * 0.19, 0.38, 0.08], [s * 0.18, 0.28, 0.07]], 0.03, 0.006), 'iron', [s < 0 ? 'chR1' : 'chL1', s < 0 ? 'chR2' : 'chL2']);
  // ---------- 寒铁巨剑（右手）：剑柄 + 护手 + 菱形截面剑身（挤出）
  const ha = J.haR, pom: V3 = [ha[0] + 0.005, ha[1] + 0.09, ha[2] - 0.08], guard: V3 = [ha[0] - 0.003, ha[1] - 0.035, ha[2] + 0.045], tip: V3 = [-0.17, 0.035, 0.62];
  add(sweep([pom, guard], 0.016, { seg: 8, steps: 4 }), 'leather', 'haR');
  add(xf(blob(0.026, 0.026, 0.026, 10, 8), pom), 'bronze', 'haR');
  { const g = extrude([[-0.028, 0], [0.028, 0], [0.026, 0.8], [0.0, 1.0], [-0.026, 0.8]], 0.012, 0.006, 1); along(g, guard, tip, 1.0 + 0.006); add(g, 'blade', 'haR'); }
  add(along(cyl(0.004, 0.004, 1, 4).translate(0, 0.5, 0), guard, tip), 'eye', 'haR');   // 刃心冷光
  // 护手：横档（与剑身垂直，朝 ±x）
  add(xf(cyl(0.014, 0.01, 0.17, 8), guard, [0, 0, Math.PI / 2]), 'bronze', 'haR');
  for (const e of [-1, 1]) add(xf(cone(0.016, 0.035, 6), [guard[0] + e * 0.095, guard[1], guard[2]], [0, 0, -e * Math.PI / 2]), 'bronze', 'haR');
  // ---------- 钟形塔盾（左前臂刚性）
  { const el = J.elL, hl = J.haL, c: V3 = [(el[0] + hl[0]) / 2 + 0.07, (el[1] + hl[1]) / 2 - 0.02, (el[2] + hl[2]) / 2 + 0.03];
    const out: [number, number][] = []; for (let i = 0; i <= 20; i++) { const t = i / 20, y = 0.32 - t * 0.6, w = 0.09 + 0.08 * t * t + (t > 0.92 ? 0.02 : 0); out.push([w, y]); }
    const shape: [number, number][] = [...out.map(([w, y]) => [w, y] as [number, number]), ...out.reverse().map(([w, y]) => [-w, y] as [number, number])];
    const sh = extrude(shape.map(([x, y]) => [x * 0.8, y * 0.8] as [number, number]), 0.03, 0.008, 2); disp(sh, (x, y) => -0.0 * x * y);
    // 盾面微凸：按到中心的距离往外推
    const p = sh.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setZ(i, z + (0.03 - (x * x + y * y * 0.3) * 0.6)); } sh.computeVertexNormals();
    add(xf(sh, c, [0.05, Math.PI / 2 - 0.12, 0]), 'bronze', 'elL');
    add(xf(extrude(shape.map(([x, y]) => [x * 0.7, y * 0.72 - 0.01] as [number, number]), 0.02, 0.004), [c[0] + 0.03, c[1], c[2] + 0.01], [0.05, Math.PI / 2 - 0.12, 0]), 'steelShield', 'elL');
    add(xf(blob(0.05, 0.05, 0.025, 14, 8, 0.004, 3), [c[0] + 0.065, c[1] + 0.02, c[2] + 0.02], [0, Math.PI / 2 - 0.12, 0]), 'bronze', 'elL');
    add(xf(torus(0.07, 0.006, 5, 24), [c[0] + 0.065, c[1] + 0.02, c[2] + 0.02], [0, Math.PI / 2 - 0.12, 0]), 'eye', 'elL');
    add(xf(box(0.004, 0.26, 0.008), [c[0] + 0.07, c[1] - 0.02, c[2] + 0.02], [0, Math.PI / 2 - 0.12, 0]), 'eye', 'elL');
    void hl; }
  return {
    tpl: 'H', J, top: 1.0, parts: P, R: { chest: 0.16, spine: 0.16, hips: 0.15, shR: 0.07, shL: 0.07, thR: 0.1, thL: 0.1, head: 0.1 },
    extra: [
      { n: 'chR1', p: 'hips', at: [-0.17, 0.47, 0.06], to: [-0.19, 0.38, 0.08], r: 0.04 }, { n: 'chR2', p: 'chR1', at: [-0.19, 0.38, 0.08], to: [-0.18, 0.28, 0.07], r: 0.04 },
      { n: 'chL1', p: 'hips', at: [0.17, 0.47, 0.06], to: [0.19, 0.38, 0.08], r: 0.04 }, { n: 'chL2', p: 'chL1', at: [0.19, 0.38, 0.08], to: [0.18, 0.28, 0.07], r: 0.04 },
      { n: 'clap', p: 'head', at: [0, 0.86, 0.01], to: [0, 0.8, 0.01], r: 0.03 },
    ],
    tips: [{ n: 'tipR', p: 'haR', at: tip }],
    mats: {
      steel: { kind: 'steel', tint: 0xa8b0b8, rough: 1, metal: 1, env: 0.65, uvd: 9 },
      steelShield: { kind: 'steel', tint: 0x8a9aaa, rough: 1, metal: 1, env: 0.65, uvd: 9 },
      mail: { kind: 'steel', tint: 0x6a7078, rough: 1, metal: 1, nScale: 3, uvd: 30, env: 0.6 },
      bronze: { kind: 'bronze', rough: 1, metal: 1, env: 0.9, uvd: 9 },
      bronzeHelm: { kind: 'bronze', tint: 0xa0b0b0, rough: 1, metal: 1, env: 1, uvd: 7 },
      blade: { kind: 'steel', tint: 0xc8dcec, rough: 0.8, metal: 1, env: 1.2, emissive: 0x0a2a40, emi: 1, uvd: 6 },
      ice: { kind: 'ice', rough: 1, metal: 0, emissive: 0x204a6a, emi: 0.6, env: 1.2, uvd: 10 },
      leather: { kind: 'leather', tint: 0x6a5a50, rough: 1, metal: 0, uvd: 14 },
      iron: { kind: 'iron', tint: 0x9098a0, rough: 1, metal: 1 },
      cape: { kind: 'cloth', tint: 0x3a4a62, rough: 0.95, metal: 0, side: 2, uvd: 4 },
      eye: { kind: 'glow', emissive: 0x4ab8ff, emi: 2.2 },
    },
    tick: s => { swingChain(s, ['chR1', 'chR2'], [0.18, 0.04, 0.1], 0.5, 0.8, 0); swingChain(s, ['chL1', 'chL2'], [0.18, 0.04, 0.1], 0.5, 0.8, 1.9); swingChain(s, ['clap'], [0.12, 0, 0.1], 0.9, 0, 0, 2); },
  };
}
void torus; void disp;
