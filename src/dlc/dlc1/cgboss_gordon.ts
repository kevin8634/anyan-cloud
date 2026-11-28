// ======================================================================
// 锈锚屠夫 · 戈尔顿（井口码头）—— 纯代码生成写实模型
// 轮廓：佝偻的巨汉 + 圆鼓鼓的青铜潜水头盔（正面舷窗透琥珀光）+ 右手拖一只船锚 + 左手铁链吊一把屠宰钩；
// 赤裸的溺白上身缠着锚链斜挎，血污皮围裙，左肩扣一口倒置的铜钟当肩甲，右肩长满藤壶。
// 骨骼：人形 H 模板（状态机直接驱动）；附加骨：左手钩链 3 节（钟摆）、腰后小钟 1 节、两根潜水软管 2 节（随动）。
// ======================================================================
import { type CgModel, type CgPart, sweep, lathe, blob, cyl, torus, extrude, chain, xf, merge, mirrorX, disp, fbm3, box, cone, swingChain, uvScale } from './cgboss_kit';
import type { V3 } from './boss_rig';

const J: Record<string, V3> = {
  hips: [0, 0.47, -0.01], spine: [0, 0.58, 0.0], chest: [0, 0.69, 0.04], neck: [0, 0.8, 0.07], head: [0, 0.87, 0.09], top: [0, 1.0, 0.09],
  shR: [-0.19, 0.775, 0.04], elR: [-0.265, 0.585, 0.05], haR: [-0.3, 0.405, 0.1], shL: [0.19, 0.775, 0.04], elL: [0.265, 0.585, 0.03], haL: [0.29, 0.41, 0.08],
  thR: [-0.085, 0.45, -0.01], knR: [-0.1, 0.25, 0.03], ftR: [-0.11, 0.045, -0.01], thL: [0.085, 0.45, -0.01], knL: [0.1, 0.25, 0.02], ftL: [0.11, 0.045, -0.02],
};

export function makeGordon(): CgModel {
  const P: CgPart[] = [];
  const add = (g: Parameters<typeof merge>[0][number], m: string, b?: string | string[], sharp?: number) => P.push({ g, m, b, sharp });
  // ---------- 躯干：桶形胸腹，前倾佝偻；截面横宽、胸大肌 / 斜方肌鼓起
  const torsoR = (t: number) => 0.155 + 0.04 * Math.sin(Math.min(1, t * 1.15) * Math.PI) - (t > 0.85 ? (t - 0.85) * 0.5 : 0);
  const torso = sweep([[0, 0.43, -0.01], [0, 0.52, 0.0], [0, 0.62, 0.02], [0, 0.72, 0.04], [0, 0.8, 0.06]], torsoR, { seg: 28, steps: 26, cap0: true,
    rad: (t, a) => { const side = Math.abs(Math.sin(a)), back = Math.cos(a) < 0 ? -Math.cos(a) : 0, front = Math.max(0, Math.cos(a));
      return (1 + side * (0.38 + 0.12 * t)) * (1 - back * 0.12 + back * t * 0.18) * (1 + front * 0.1 * Math.sin(t * Math.PI * 1.4)) * (1 + (t > 0.55 ? 0.08 * front * Math.max(0, Math.sin(a * 2)) ** 2 : 0)); } });
  disp(torso, (x, y, z) => (fbm3(x * 14, y * 14, z * 14, 3, 5) - 0.5) * 0.018);
  add(uvScale(torso, 2, 1), 'skin', ['hips', 'spine', 'chest', 'neck', 'shR', 'shL']);
  // 斜方肌 + 三角肌团块
  for (const s of [-1, 1]) {
    add(xf(blob(0.11, 0.075, 0.1, 14, 10, 0.02, 3), [s * 0.1, 0.79, 0.02], [0, 0, s * 0.35]), 'skin', ['chest', 'neck', s < 0 ? 'shR' : 'shL']);
    add(xf(blob(0.085, 0.1, 0.09, 14, 10, 0.015, 4), [s * 0.205, 0.745, 0.04], [0, 0, s * 0.2]), 'skin', [s < 0 ? 'shR' : 'shL', 'chest']);
  }
  // ---------- 头：青铜潜水头盔（车削体）+ 正面大舷窗 + 两侧小舷窗 + 螺栓领圈
  const helm = lathe([[0.001, 0.835], [0.09, 0.84], [0.115, 0.87], [0.125, 0.91], [0.12, 0.95], [0.1, 0.985], [0.06, 1.002], [0.001, 1.005]], 28);
  add(uvScale(xf(helm, [0, 0, 0.09]), 2, 1), 'bronze', 'head');
  const collar = lathe([[0.17, 0.79], [0.175, 0.81], [0.13, 0.84], [0.09, 0.845]], 28); add(xf(collar, [0, 0, 0.07]), 'bronze', ['chest', 'neck'] );
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(xf(cyl(0.011, 0.011, 0.02, 6), [Math.sin(a) * 0.162, 0.812, 0.07 + Math.cos(a) * 0.162], [0, 0, 0]), 'iron', ['chest', 'neck']); }
  // 正面舷窗：铜框 + 十字护栏 + 发光玻璃
  add(xf(torus(0.052, 0.012, 8, 20), [0, 0.915, 0.222]), 'bronze', 'head');
  add(xf(cyl(0.05, 0.05, 0.012, 20), [0, 0.915, 0.214], [Math.PI / 2, 0, 0]), 'glass', 'head');
  add(xf(box(0.1, 0.008, 0.008), [0, 0.915, 0.226]), 'iron', 'head'); add(xf(box(0.008, 0.1, 0.008), [0, 0.915, 0.226]), 'iron', 'head');
  for (const s of [-1, 1]) { add(xf(torus(0.03, 0.009, 6, 14), [s * 0.118, 0.92, 0.1], [0, Math.PI / 2, 0]), 'bronze', 'head'); add(xf(cyl(0.028, 0.028, 0.008, 14), [s * 0.115, 0.92, 0.1], [0, 0, Math.PI / 2]), 'glassDim', 'head'); }
  add(xf(cyl(0.018, 0.022, 0.05, 10), [0, 1.0, 0.07], [-0.3, 0, 0]), 'bronze', 'head');   // 顶部排气阀
  // 软管：头盔后 → 背上（附加骨随动）
  for (const s of [-1, 1]) add(sweep([[s * 0.05, 0.9, -0.02], [s * 0.08, 0.86, -0.1], [s * 0.1, 0.76, -0.14], [s * 0.08, 0.66, -0.15]], 0.018, { seg: 8, steps: 14 }), 'rubber', ['head', 'chest', s < 0 ? 'hoseR' : 'hoseL']);
  // ---------- 手臂（赤裸、粗壮）+ 绳缠前臂 + 左手护腕
  for (const s of [-1, 1]) {
    const R = s < 0 ? 'R' : 'L', sh = J['sh' + R], el = J['el' + R], ha = J['ha' + R];
    const up = sweep([[sh[0] - s * 0.01, sh[1] + 0.02, sh[2]], [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, sh[2] + 0.01], [el[0], el[1], el[2]]], t => 0.078 - 0.016 * t + 0.008 * Math.sin(t * Math.PI), { seg: 14, steps: 12,
      rad: (t, a) => 1 + 0.12 * Math.max(0, Math.cos(a)) * Math.sin(t * Math.PI) });
    add(disp(up, (x, y, z) => (fbm3(x * 20, y * 20, z * 20, 2, 9) - 0.5) * 0.01), 'skin', ['sh' + R, 'el' + R, 'chest']);
    const fo = sweep([[el[0], el[1] + 0.01, el[2]], [(el[0] + ha[0]) / 2, (el[1] + ha[1]) / 2, (el[2] + ha[2]) / 2], [ha[0], ha[1] + 0.03, ha[2]]], t => 0.066 - 0.02 * t, { seg: 14, steps: 12, cap1: true });
    add(fo, 'skin', ['el' + R, 'ha' + R, 'sh' + R]);
    // 拳头
    add(xf(blob(0.05, 0.058, 0.055, 12, 10, 0.012, 7), [ha[0], ha[1] - 0.025, ha[2] + 0.01]), 'skin', 'ha' + R);
    for (let f = 0; f < 4; f++) add(xf(blob(0.016, 0.02, 0.018, 8, 6), [ha[0] + s * (-0.026 + f * 0.017) * 0.2, ha[1] - 0.06, ha[2] + 0.035 - f * 0.002 + (f - 1.5) * 0]), 'skin', 'ha' + R);
    if (s < 0) for (let k = 0; k < 6; k++) { const t = 0.2 + k * 0.12; add(xf(torus(0.064 - t * 0.02, 0.006, 5, 16), [el[0] + (ha[0] - el[0]) * t, el[1] + (ha[1] - el[1]) * t + 0.01, el[2] + (ha[2] - el[2]) * t], [Math.PI / 2 + 0.25, 0, 0.18]), 'rope', 'el' + R); }
    else add(xf(sweep([[el[0], el[1] - 0.04, el[2]], [ha[0], ha[1] + 0.05, ha[2]]], 0.066, { seg: 14, steps: 4 }), [0.004, 0, 0]), 'leather', 'el' + R);
  }
  // 右肩：藤壶团 + 锈铁甲片；左肩：倒扣的铜钟当肩甲
  add(xf(blob(0.1, 0.07, 0.095, 16, 10, 0.05, 21, 12), [-0.21, 0.8, 0.03], [0, 0, -0.4]), 'barnacle', ['shR', 'chest']);
  for (let i = 0; i < 9; i++) { const a = i * 2.3, rr = 0.07 + (i % 3) * 0.015; add(xf(cyl(0.012 + (i % 2) * 0.006, 0.018 + (i % 2) * 0.008, 0.02 + (i % 3) * 0.008, 7, 1, false), [-0.21 + Math.cos(a) * rr * 0.8, 0.83 + Math.sin(a * 1.3) * 0.03, 0.03 + Math.sin(a) * rr * 0.8], [Math.sin(a) * 0.5, 0, -0.5 + Math.cos(a) * 0.4]), 'barnacle', 'shR'); }
  const pb = lathe([[0.125, 0.0], [0.13, 0.008], [0.11, 0.03], [0.085, 0.08], [0.075, 0.11], [0.05, 0.13], [0.02, 0.135], [0.001, 0.136]], 24);
  add(uvScale(xf(pb, [0.225, 0.72, 0.035], [0, 0, -0.55]), 2, 1), 'bronze', ['shL']);
  add(xf(torus(0.122, 0.01, 6, 24), [0.225, 0.72, 0.035], [Math.PI / 2, 0.55, 0]), 'bronze', 'shL');
  // ---------- 锚链斜挎（右肩 → 左腰）+ 腰带
  add(chain([[-0.2, 0.84, 0.12], [-0.08, 0.72, 0.205], [0.08, 0.58, 0.2], [0.19, 0.5, 0.1], [0.17, 0.48, -0.08], [0.0, 0.6, -0.17], [-0.17, 0.76, -0.1], [-0.2, 0.84, 0.05]], 0.05, 0.009), 'iron', ['chest', 'spine', 'hips']);
  add(xf(torus(0.205, 0.022, 6, 32), [0, 0.47, -0.005], [Math.PI / 2, 0, 0], [1.08, 0.86, 1]), 'leather', ['hips', 'spine']);
  add(xf(box(0.07, 0.06, 0.02), [0, 0.47, 0.19]), 'iron', 'hips');
  // ---------- 血污皮围裙（前片）
  const apron = sweep([[0, 0.66, 0.0], [0, 0.5, 0.02], [0, 0.34, 0.05], [0, 0.24, 0.07]], t => 0.2 + t * 0.02, { seg: 20, steps: 14,
    arc: [-0.95, 0.95], rad: (t, a) => (1.04 + 0.03 * Math.sin(a * 9 + t * 6)) * (1 - 0.25 * Math.abs(Math.sin(a))) });
  // 只做前半圈（arc），双面材质
  add(uvScale(apron, 1, 1), 'apron', ['chest', 'spine', 'hips', 'thR', 'thL'], 2);
  // ---------- 腿：粗大腿 + 皮靴 + 铁护胫
  for (const s of [-1, 1]) {
    const R = s < 0 ? 'R' : 'L', th = J['th' + R], kn = J['kn' + R], ft = J['ft' + R];
    add(sweep([[th[0], th[1] + 0.04, th[2]], [(th[0] + kn[0]) / 2, (th[1] + kn[1]) / 2, th[2] + 0.01], [kn[0], kn[1], kn[2]]], t => 0.092 - 0.022 * t, { seg: 14, steps: 10 }), 'trousers', ['hips', 'th' + R, 'kn' + R]);
    add(sweep([[kn[0], kn[1] + 0.02, kn[2]], [(kn[0] + ft[0]) / 2, (kn[1] + ft[1]) / 2, (kn[2] + ft[2]) / 2], [ft[0], ft[1] + 0.03, ft[2]]], t => 0.072 - 0.01 * t + 0.01 * Math.sin(t * Math.PI), { seg: 14, steps: 10 }), 'leather', ['th' + R, 'kn' + R, 'ft' + R]);
    add(xf(blob(0.065, 0.04, 0.105, 12, 8, 0.008, 11), [ft[0], 0.035, ft[2] + 0.04]), 'leather', 'ft' + R);
    add(xf(box(0.11, 0.012, 0.21, 1, 1, 1), [ft[0], 0.006, ft[2] + 0.04]), 'iron', 'ft' + R);
    add(xf(cyl(0.062, 0.07, 0.11, 12, 1, true), [kn[0], kn[1] - 0.06, kn[2] + 0.012], [0.1, 0, 0]), 'iron', 'kn' + R);
    add(xf(blob(0.05, 0.045, 0.04, 10, 8), [kn[0], kn[1], kn[2] + 0.045]), 'iron', ['kn' + R, 'th' + R]);
  }
  // ---------- 船锚（右手刚性）：锚环 + 锚杆 + 横杆 + 双爪 + 锚掌
  { const ha = J.haR, top: V3 = [ha[0], ha[1] + 0.07, ha[2] + 0.0], bot: V3 = [ha[0] + 0.02, 0.04, ha[2] + 0.16];
    const anc: ReturnType<typeof cyl>[] = [];
    anc.push(sweep([top, [(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2], bot], t => 0.026 - 0.004 * t, { seg: 10, steps: 6 }));
    anc.push(xf(torus(0.045, 0.012, 8, 18), [top[0], top[1] + 0.045, top[2]], [0, Math.PI / 2, 0]));
    anc.push(xf(cyl(0.014, 0.014, 0.24, 8), [top[0] + 0.004, top[1] - 0.06, top[2] + 0.02], [0, 0, Math.PI / 2]));   // 横杆
    for (const e of [-1, 1]) anc.push(xf(blob(0.02, 0.02, 0.02, 8, 6), [top[0] + e * 0.12, top[1] - 0.06, top[2] + 0.02]));
    // 双爪：从锚冠向两侧上弯
    for (const e of [-1, 1]) {
      const arm = sweep([bot, [bot[0] + e * 0.09, bot[1] + 0.012, bot[2] + 0.01], [bot[0] + e * 0.16, bot[1] + 0.07, bot[2] + 0.0], [bot[0] + e * 0.18, bot[1] + 0.14, bot[2] - 0.02]], t => 0.024 - 0.012 * t, { seg: 10, steps: 12 });
      anc.push(arm);
      anc.push(xf(extrude([[0, 0], [0.05, 0.02], [0.03, 0.09], [-0.02, 0.06]], 0.016, 0.004), [bot[0] + e * 0.17, bot[1] + 0.09, bot[2] - 0.012], [0, e < 0 ? 0 : Math.PI, e * 0.4]));
    }
    anc.push(xf(blob(0.034, 0.03, 0.03, 10, 8, 0.01, 13), bot));
    add(uvScale(merge(anc), 2, 1), 'ironAnchor', 'haR');
    add(chain([[top[0], top[1] + 0.07, top[2]], [top[0] - 0.03, top[1] + 0.02, top[2] - 0.06], [ha[0] + 0.02, ha[1] + 0.12, ha[2] - 0.05], [J.elR[0], J.elR[1] - 0.04, J.elR[2] - 0.03]], 0.035, 0.007), 'iron', ['haR', 'elR']);
  }
  // ---------- 左手：铁链吊屠宰钩（附加骨钟摆）
  { const ha = J.haL, a: V3 = [ha[0], ha[1] - 0.05, ha[2] + 0.02], b: V3 = [ha[0] + 0.01, ha[1] - 0.15, ha[2] + 0.03], c: V3 = [ha[0] + 0.015, ha[1] - 0.24, ha[2] + 0.035];
    add(chain([a, b, c], 0.03, 0.006), 'iron', ['hookA', 'hookB']);
    const hook = sweep([[c[0], c[1], c[2]], [c[0], c[1] - 0.07, c[2]], [c[0], c[1] - 0.12, c[2] + 0.03], [c[0], c[1] - 0.11, c[2] + 0.08], [c[0], c[1] - 0.07, c[2] + 0.09]], t => 0.014 - 0.011 * t, { seg: 8, steps: 18, cap1: true });
    add(hook, 'ironAnchor', 'hookC');
  }
  // ---------- 腰后：小铜钟 + 两把挂钩
  add(xf(lathe([[0.001, 0.07], [0.02, 0.068], [0.03, 0.05], [0.036, 0.02], [0.046, 0.0], [0.04, 0.0]], 16), [0.0, 0.335, -0.2]), 'bronze', 'bellB');
  add(xf(blob(0.01, 0.01, 0.01, 6, 4), [0, 0.33, -0.2]), 'iron', 'bellB');
  for (const s of [-1, 1]) add(xf(sweep([[0, 0, 0], [0, -0.06, 0], [0, -0.1, 0.02], [0, -0.09, 0.05]], t => 0.01 - 0.006 * t, { seg: 6, steps: 10 }), [s * 0.12, 0.45, -0.17]), 'iron', ['hips']);
  // 背部藤壶 / 伤疤
  add(xf(blob(0.07, 0.05, 0.03, 12, 8, 0.03, 31, 14), [0.07, 0.62, -0.16], [0.2, 0, 0]), 'barnacle', ['spine', 'chest']);
  void cone;
  return {
    tpl: 'H', J, top: 1.0, parts: P, R: { chest: 0.17, spine: 0.16, hips: 0.15, shR: 0.08, shL: 0.08, elR: 0.07, elL: 0.07, thR: 0.1, thL: 0.1, knR: 0.08, knL: 0.08, head: 0.12, neck: 0.09 },
    extra: [
      { n: 'hookA', p: 'haL', at: [J.haL[0], J.haL[1] - 0.05, J.haL[2] + 0.02], to: [J.haL[0] + 0.01, J.haL[1] - 0.15, J.haL[2] + 0.03], r: 0.04 },
      { n: 'hookB', p: 'hookA', at: [J.haL[0] + 0.01, J.haL[1] - 0.15, J.haL[2] + 0.03], to: [J.haL[0] + 0.015, J.haL[1] - 0.24, J.haL[2] + 0.035], r: 0.04 },
      { n: 'hookC', p: 'hookB', at: [J.haL[0] + 0.015, J.haL[1] - 0.24, J.haL[2] + 0.035], to: [J.haL[0] + 0.015, J.haL[1] - 0.36, J.haL[2] + 0.05], r: 0.04 },
      { n: 'bellB', p: 'hips', at: [0, 0.41, -0.2], to: [0, 0.33, -0.2], r: 0.05 },
      { n: 'hoseR', p: 'chest', at: [-0.08, 0.86, -0.1], to: [-0.08, 0.66, -0.15], r: 0.05 }, { n: 'hoseL', p: 'chest', at: [0.08, 0.86, -0.1], to: [0.08, 0.66, -0.15], r: 0.05 },
    ],
    tips: [{ n: 'tipR', p: 'haR', at: [J.haR[0] + 0.02, 0.04, J.haR[2] + 0.16] }, { n: 'tipL', p: 'haL', at: [J.haL[0] + 0.015, J.haL[1] - 0.35, J.haL[2] + 0.06] }],
    mats: {
      skin: { kind: 'skin', tint: 0x9a948a, uvd: 9, rough: 1, metal: 0, nScale: 0.8 },
      trousers: { kind: 'cloth', tint: 0x6a5a48, rough: 1, metal: 0 },
      leather: { kind: 'leather', tint: 0x8a7060, rough: 1, metal: 0, nScale: 0.9, uvd: 14 },
      apron: { kind: 'leather', tint: 0x7a4a40, rough: 0.8, metal: 0, nScale: 1, side: 2, uvd: 12 },
      bronze: { kind: 'bronze', rough: 1, metal: 1, nScale: 1.2, env: 0.9 },
      iron: { kind: 'iron', rough: 1, metal: 1, env: 0.8 },
      ironAnchor: { kind: 'iron', tint: 0xb0a090, rough: 1, metal: 1, nScale: 1.6, env: 0.8 },
      rope: { kind: 'cloth', tint: 0xb8a070, rough: 1, metal: 0, nScale: 2 },
      rubber: { kind: 'leather', tint: 0x404040, rough: 0.6, metal: 0 },
      barnacle: { kind: 'barnacle', rough: 1, metal: 0, nScale: 2 },
      glass: { kind: 'glow', emissive: 0xffa040, emi: 3.2 },
      glassDim: { kind: 'glow', emissive: 0xb06020, emi: 1.6 },
    },
    tick: s => {
      swingChain(s, ['hookA', 'hookB', 'hookC'], [0.28, 0.08, 0.16], 0.55, 0.7, 0, 1.8);
      swingChain(s, ['bellB'], [0.3, 0, 0.12], 0.8, 0, 1.2, 2);
      swingChain(s, ['hoseR'], [0.06, 0, 0.05], 0.4, 0, 0.5); swingChain(s, ['hoseL'], [0.06, 0, 0.05], 0.4, 0, 2.0);
    },
  };
}
void mirrorX;
