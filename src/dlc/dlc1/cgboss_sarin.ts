// ======================================================================
// 溺潮女巫 · 萨琳（半淹的礼拜堂）—— 纯代码生成写实模型
// 轮廓：瘦高、微驼、悬空漂浮的女巫；湿透的长袍下摆撕成布条，兜帽上一圈小铜钟与鱼骨刺冠，
// 黑色湿发垂过脸、只露两点青绿眼光；胸口露出溺白的肋骨；右手握一根扭曲的浮木杖，杖头铜笼吊着一团青色魂火。
// 骨骼：robe 模板（人形骨，袍子只跟臀 / 大腿走）；附加骨：湿发 2 束 × 2 节、海带 3 条 × 2 节、杖头灯笼 1 节（钟摆）。
// 程序化：整体悬空上下浮动（lift），湿发 / 海带 / 灯笼摆动。
// ======================================================================
import { type CgModel, type CgPart, sweep, lathe, blob, cyl, torus, xf, strip, disp, fbm3, cone, chain, swingChain, rand } from './cgboss_kit';
import type { V3 } from './boss_rig';

const J: Record<string, V3> = {
  hips: [0, 0.52, -0.02], spine: [0, 0.62, -0.03], chest: [0, 0.72, -0.01], neck: [0, 0.81, 0.02], head: [0, 0.865, 0.04], top: [0, 1.0, 0.02],
  shR: [-0.115, 0.775, -0.01], elR: [-0.17, 0.635, 0.04], haR: [-0.2, 0.545, 0.13], shL: [0.115, 0.775, -0.01], elL: [0.165, 0.625, 0.0], haL: [0.19, 0.49, 0.05],
  thR: [-0.06, 0.5, -0.02], knR: [-0.06, 0.27, -0.01], ftR: [-0.06, 0.04, 0.02], thL: [0.06, 0.5, -0.02], knL: [0.06, 0.27, -0.01], ftL: [0.06, 0.04, 0.02],
};

export function makeSarin(): CgModel {
  const P: CgPart[] = [], add = (g: CgPart['g'], m: string, b?: CgPart['b'], o: Partial<CgPart> = {}) => P.push({ g, m, b, ...o });
  const rn = rand(77), skirtB = ['hips', 'thR', 'thL', 'knR', 'knL'];
  // ---------- 长袍下摆：腰 → 地面外扩，深褶（截面正弦 + 噪声），下缘不齐
  const skirt = sweep([[0, 0.58, -0.02], [0, 0.42, -0.02], [0, 0.22, -0.03], [0, 0.05, -0.04]], t => 0.105 + 0.2 * t ** 1.3, { seg: 40, steps: 22,
    rad: (t, a) => 1 + (0.07 + 0.08 * t) * Math.sin(a * 7 + Math.sin(a * 3) * 1.5) + 0.12 * t * Math.max(0, -Math.cos(a)) });
  disp(skirt, (x, y, z) => (fbm3(x * 9, y * 5, z * 9, 3, 41) - 0.5) * 0.035 - (y < 0.09 ? (fbm3(x * 30, 0, z * 30, 2, 43) * 0.06) : 0));
  add(skirt, 'robe', skirtB, { sharp: 1.5 });
  // 布条：下摆垂下的破布（双面）
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + rn() * 0.2, r = 0.29 + rn() * 0.03, x = Math.sin(a) * r, z = Math.cos(a) * r - 0.04, L = 0.1 + rn() * 0.08;
    add(strip([[x, 0.14, z], [x * 1.05, 0.06, z * 1.05], [x * 1.08, 0.06 - L, z * 1.08 + 0.01]], 0.03 + rn() * 0.025, [Math.cos(a), 0, -Math.sin(a)], { steps: 5, cols: 2, jag: 0.07, seed: i + 3, wave: 0.008 }), 'robe', skirtB, { keepUv: true }); }
  // ---------- 上身：瘦削的躯干（皮）+ 裹胸湿布 + 露出的肋骨
  const torso = sweep([[0, 0.5, -0.02], [0, 0.6, -0.03], [0, 0.7, -0.02], [0, 0.8, 0.01]], t => 0.085 + 0.025 * Math.sin(t * Math.PI * 0.9), { seg: 22, steps: 16, rad: (t, a) => 1 + 0.32 * Math.abs(Math.sin(a)) * t });
  add(torso, 'skin', ['hips', 'spine', 'chest', 'neck']);
  for (let k = 0; k < 4; k++) { const y = 0.69 - k * 0.028; add(xf(torus(0.085 - k * 0.004, 0.006, 5, 16, Math.PI * 0.8), [0, y, -0.005], [Math.PI / 2 + 0.25, 0, Math.PI * 0.1]), 'bone', ['chest', 'spine']); }
  add(xf(cyl(0.008, 0.006, 0.12, 6), [0, 0.7, 0.075], [0.15, 0, 0]), 'bone', 'chest');
  // 斜裹的布（左肩 → 右腰）
  add(sweep([[0.11, 0.79, 0.0], [0.02, 0.7, 0.08], [-0.08, 0.6, 0.06], [-0.1, 0.54, 0.0]], 0.035, { seg: 10, steps: 14, rad: (_t, a) => 1 + 0.9 * Math.abs(Math.sin(a)) }), 'robe', ['chest', 'spine', 'hips']);
  add(sweep([[0, 0.6, -0.025], [0, 0.55, -0.02]], 0.115, { seg: 24, steps: 4, rad: (_t, a) => 1 + 0.25 * Math.abs(Math.sin(a)) }), 'robe', ['hips', 'spine']);   // 腰封
  // ---------- 头：凹陷的脸 + 兜帽 + 湿发 + 发光眼
  add(xf(blob(0.058, 0.072, 0.064, 16, 12, 0.012, 5), [0, 0.885, 0.045]), 'skin', 'head');
  add(xf(blob(0.04, 0.045, 0.04, 10, 8), [0, 0.845, 0.06]), 'skin', 'head');   // 下颌
  for (const s of [-1, 1]) add(xf(blob(0.011, 0.007, 0.006, 8, 6), [s * 0.022, 0.892, 0.103]), 'eye', 'head');
  const hood = sweep([[0, 0.79, -0.03], [0, 0.86, -0.04], [0, 0.94, -0.02], [0, 0.99, 0.02]], t => 0.12 - 0.05 * t * t, { seg: 26, steps: 14, arc: [Math.PI * 0.32, Math.PI * 1.68], cap1: false,
    rad: (t, a) => 1 + 0.06 * Math.sin(a * 5) * (1 - t) });
  add(disp(hood, (x, y, z) => (fbm3(x * 12, y * 12, z * 12, 2, 51) - 0.5) * 0.02), 'robe', ['head', 'neck', 'chest'], { sharp: 2 });
  add(xf(torus(0.085, 0.018, 8, 24, Math.PI * 1.36), [0, 0.86, -0.02], [Math.PI / 2 + 0.25, 0, Math.PI * 0.32 + Math.PI / 2]), 'robe', ['neck', 'chest', 'head']);   // 披肩搭在肩上
  // 湿发：一绺绺从额头垂到胸前（附加骨摆）
  for (let i = 0; i < 9; i++) { const x = -0.05 + i * 0.0125, L = 0.17 + rn() * 0.1, sideB = x < 0 ? ['hairR1', 'hairR2', 'head'] : ['hairL1', 'hairL2', 'head'];
    add(sweep([[x * 0.8, 0.95, 0.07], [x * 1.1, 0.9, 0.105], [x * 1.2, 0.84, 0.11], [x * 1.4, 0.92 - L, 0.1 + rn() * 0.02]], t => 0.011 - 0.008 * t, { seg: 5, steps: 12, cap1: true }), 'hair', sideB, { sharp: 1.5 }); }
  for (let i = 0; i < 10; i++) { const a = Math.PI * (0.55 + i * 0.09), x = Math.sin(a) * 0.07, z = Math.cos(a) * 0.07 + 0.01;   // 后脑的发
    add(sweep([[x, 0.95, z], [x * 1.3, 0.86, z * 1.3], [x * 1.5, 0.72 - rn() * 0.06, z * 1.4 - 0.02]], 0.012, { seg: 5, steps: 10, cap1: true }), 'hair', ['head', 'neck', 'chest']); }
  // 冠：一圈小铜钟 + 鱼骨刺
  for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, x = Math.sin(a) * 0.1, z = Math.cos(a) * 0.1 - 0.02;
    add(xf(cone(0.008, 0.07 + (i % 2) * 0.04, 5), [x, 0.99 + (i % 2) * 0.02, z], [-Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35]), 'bone', 'head');
    if (i % 2 === 0) add(xf(lathe([[0.001, 0.03], [0.008, 0.028], [0.012, 0.015], [0.016, 0.0], [0.013, 0.0]], 10), [x * 1.05, 0.94, z * 1.05]), 'bronze', 'head'); }
  // ---------- 手臂：喇叭袖 + 枯瘦手臂 + 长指爪
  for (const s of [-1, 1]) {
    const R = s < 0 ? 'R' : 'L', sh = J['sh' + R], el = J['el' + R], ha = J['ha' + R];
    add(sweep([sh, el, [ha[0] * 0.98, ha[1] + 0.03, ha[2] - 0.02]], t => 0.04 + 0.028 * t * t, { seg: 14, steps: 14, rad: (t, a) => 1 + 0.25 * t * Math.max(0, -Math.cos(a)) }), 'robe', ['sh' + R, 'el' + R, 'chest'], { sharp: 2 });
    add(sweep([el, ha], 0.022, { seg: 8, steps: 6 }), 'skin', ['el' + R, 'ha' + R]);
    add(xf(blob(0.026, 0.03, 0.02, 10, 8), [ha[0], ha[1] - 0.015, ha[2]]), 'skin', 'ha' + R);
    for (let f = 0; f < 4; f++) { const o: V3 = [ha[0] + s * (f - 1.5) * 0.009, ha[1] - 0.03, ha[2] + 0.012];
      add(sweep([o, [o[0], o[1] - 0.035, o[2] + 0.02], [o[0] + s * 0.004, o[1] - 0.06, o[2] + 0.005]], t => 0.006 - 0.004 * t, { seg: 5, steps: 6, cap1: true }), 'skin', 'ha' + R); }
  }
  // ---------- 浮木杖 + 铜笼魂灯（右手刚性；灯笼挂在附加骨上摆）
  const sb: V3 = [-0.205, 0.06, 0.17], st: V3 = [-0.215, 1.07, 0.11];
  const staff = sweep([sb, [-0.2, 0.35, 0.155], [-0.205, 0.545, 0.135], [-0.22, 0.8, 0.12], [-0.2, 0.98, 0.11], st], t => 0.017 + 0.008 * Math.sin(t * 9) * (1 - t) + (t > 0.9 ? (t - 0.9) * 0.15 : 0), { seg: 9, steps: 30, cap0: true });
  add(disp(staff, (x, y, z) => (fbm3(x * 40, y * 40, z * 40, 2, 61) - 0.5) * 0.008), 'wood', 'haR');
  // 杖头分叉的爪
  for (let i = 0; i < 3; i++) { const a = i * 2.1; add(sweep([st, [st[0] + Math.cos(a) * 0.03, st[1] + 0.04, st[2] + Math.sin(a) * 0.03], [st[0] + Math.cos(a) * 0.025, st[1] + 0.08, st[2] + Math.sin(a) * 0.025]], t => 0.01 - 0.007 * t, { seg: 5, steps: 6, cap1: true }), 'wood', 'haR'); }
  const lc: V3 = [st[0], st[1] - 0.06, st[2] + 0.05];   // 灯笼中心（附加骨 lamp 的末端）
  const lt: V3 = [st[0], st[1] + 0.02, st[2] + 0.02];
  add(chain([[lt[0], lt[1], lt[2]], [lc[0], lc[1] + 0.04, lc[2]]], 0.018, 0.0035), 'iron', 'lamp');
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(sweep([[lc[0] + Math.cos(a) * 0.012, lc[1] + 0.035, lc[2] + Math.sin(a) * 0.012], [lc[0] + Math.cos(a) * 0.03, lc[1], lc[2] + Math.sin(a) * 0.03], [lc[0] + Math.cos(a) * 0.014, lc[1] - 0.035, lc[2] + Math.sin(a) * 0.014]], 0.003, { seg: 4, steps: 6 }), 'bronze', 'lamp'); }
  add(xf(torus(0.03, 0.004, 4, 14), lc, [Math.PI / 2, 0, 0]), 'bronze', 'lamp');
  add(xf(blob(0.019, 0.026, 0.019, 10, 8), lc), 'soul', 'lamp');
  // ---------- 腰间海带（附加骨摆）+ 吊着的小钟
  for (let k = 0; k < 3; k++) { const a = -0.9 + k * 0.9, x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12 - 0.02, n = 'kelp' + k;
    add(strip([[x, 0.57, z], [x * 1.2, 0.45, z * 1.15], [x * 1.3, 0.3, z * 1.2], [x * 1.35, 0.17, z * 1.25]], t => 0.03 - 0.015 * t, [Math.cos(a), 0, -Math.sin(a)], { steps: 12, cols: 2, wave: 0.01, seed: k }), 'kelp', [n + 'a', n + 'b', 'hips'], { keepUv: true }); }
  add(chain([[0.1, 0.56, 0.05], [0.12, 0.47, 0.07]], 0.016, 0.003), 'iron', 'hips');
  add(xf(lathe([[0.001, 0.035], [0.01, 0.033], [0.016, 0.02], [0.022, 0.0], [0.019, 0.0]], 12), [0.12, 0.43, 0.07]), 'bronze', 'hips');
  void cyl;
  return {
    tpl: 'robe', J, top: 1.0, parts: P, R: { hips: 0.14, thR: 0.12, thL: 0.12, knR: 0.13, knL: 0.13, chest: 0.12, spine: 0.12, head: 0.1, neck: 0.07 },
    extra: [
      { n: 'hairR1', p: 'head', at: [-0.03, 0.9, 0.11], to: [-0.04, 0.8, 0.11], r: 0.05 }, { n: 'hairR2', p: 'hairR1', at: [-0.04, 0.8, 0.11], to: [-0.06, 0.7, 0.1], r: 0.05 },
      { n: 'hairL1', p: 'head', at: [0.03, 0.9, 0.11], to: [0.04, 0.8, 0.11], r: 0.05 }, { n: 'hairL2', p: 'hairL1', at: [0.04, 0.8, 0.11], to: [0.06, 0.7, 0.1], r: 0.05 },
      ...[0, 1, 2].flatMap(k => { const a = -0.9 + k * 0.9, x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12 - 0.02;
        return [{ n: 'kelp' + k + 'a', p: 'hips', at: [x, 0.56, z] as V3, to: [x * 1.25, 0.38, z * 1.17] as V3, r: 0.06 }, { n: 'kelp' + k + 'b', p: 'kelp' + k + 'a', at: [x * 1.25, 0.38, z * 1.17] as V3, to: [x * 1.35, 0.17, z * 1.25] as V3, r: 0.06 }]; }),
      { n: 'lamp', p: 'haR', at: lt, to: lc, r: 0.04 },
    ],
    tips: [{ n: 'tipR', p: 'haR', at: lc }],
    mats: {
      robe: { kind: 'cloth', tint: 0x4a6466, rough: 0.9, metal: 0, side: 2, uvd: 4 },
      skin: { kind: 'skin', tint: 0xa8b4ae, rough: 0.85, metal: 0, uvd: 12 },
      bone: { kind: 'bone', rough: 1, metal: 0, uvd: 14 },
      hair: { kind: 'cloth', tint: 0x1a2220, rough: 0.45, metal: 0, uvd: 20 },
      bronze: { kind: 'bronze', rough: 1, metal: 1, env: 0.9, uvd: 12 },
      iron: { kind: 'iron', rough: 1, metal: 1 },
      wood: { kind: 'wood', tint: 0x9a8a7a, rough: 1, metal: 0, uvd: 10 },
      kelp: { kind: 'skin', tint: 0x3a5a2a, rough: 0.4, metal: 0, side: 2 },
      eye: { kind: 'glow', emissive: 0x6affd8, emi: 5 },
      soul: { kind: 'glow', emissive: 0x40f0c0, emi: 4 },
    },
    tick: s => {
      s.lift.position.y = 0.022 + Math.sin(s.t * 1.1) * 0.012;   // 悬空漂浮
      s.lift.rotation.z = Math.sin(s.t * 0.7) * 0.015;
      swingChain(s, ['hairR1', 'hairR2'], [0.08, 0.03, 0.06], 0.45, 0.8, 0.0); swingChain(s, ['hairL1', 'hairL2'], [0.08, 0.03, 0.06], 0.45, 0.8, 1.7);
      for (let k = 0; k < 3; k++) swingChain(s, ['kelp' + k + 'a', 'kelp' + k + 'b'], [0.14, 0.05, 0.1], 0.35, 0.9, k * 2.1, 2);
      swingChain(s, ['lamp'], [0.35, 0.05, 0.25], 0.6, 0, 0.6, 1.5);
    },
  };
}
