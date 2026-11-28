// ======================================================================
// 摆渡双子（黑水两岸）—— 纯代码生成写实模型（两只，一对剪影：兜帽 vs 斗笠）
// 死渡 wl_ferry_death：高瘦兜帽摆渡人，深紫黑叠层长袍、骷髅脸两点紫光，腰挂一串冥币；右手青铜箍长船桨，左手铁链吊冷紫提灯。悬空漂浮。
// 生渡 wl_ferry_life：骨白长外套 + 宽檐斗笠垂纱，露出靴子（H 模板走路），右手撑篙、篙头挂暖金小钟灯，背后短披风。
// 骨骼：死渡 robe 模板，生渡 H 模板 + 披风三节；附加骨：提灯 / 钟灯钟摆、垂纱 / 冥币串摆动。
// ======================================================================
import { type CgModel, type CgPart, sweep, lathe, blob, cyl, torus, xf, strip, disp, fbm3, chain, extrude, along, swingChain, rand, cone } from './cgboss_kit';
import type { V3 } from './boss_rig';

type Add = (g: CgPart['g'], m: string, b?: CgPart['b'], o?: Partial<CgPart>) => void;
/** 骷髅脸：颅骨 + 眼窝发光 + 颧骨 + 牙列 */
function skull(add: Add, c: V3, s: number, eye: string) {
  add(xf(blob(0.052 * s, 0.062 * s, 0.06 * s, 16, 12, 0.006, 8), c), 'bone', 'head');
  add(xf(blob(0.034 * s, 0.03 * s, 0.035 * s, 12, 8), [c[0], c[1] - 0.045 * s, c[2] + 0.018 * s]), 'bone', 'head');
  for (const e of [-1, 1]) { add(xf(blob(0.016 * s, 0.014 * s, 0.01 * s, 8, 6), [c[0] + e * 0.022 * s, c[1] + 0.005 * s, c[2] + 0.05 * s]), 'socket', 'head'); add(xf(blob(0.007 * s, 0.006 * s, 0.004 * s, 6, 4), [c[0] + e * 0.022 * s, c[1] + 0.005 * s, c[2] + 0.057 * s]), eye, 'head'); }
  for (let i = 0; i < 6; i++) add(xf(cyl(0.003 * s, 0.003 * s, 0.012 * s, 4), [c[0] + (i - 2.5) * 0.0075 * s, c[1] - 0.04 * s, c[2] + 0.05 * s]), 'bone', 'head');
}
/** 船桨：长杆（木）+ 青铜箍 + 桨叶（挤出） */
function oar(add: Add, a: V3, b: V3, bone: string, blade = true) {
  add(sweep([a, b], 0.014, { seg: 8, steps: 4, cap0: true, cap1: true }), 'wood', bone);
  for (let k = 0; k < 4; k++) { const t = 0.2 + k * 0.2; add(along(cyl(0.017, 0.017, 0.02, 10).translate(0, 0.01, 0), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], [a[0] + (b[0] - a[0]) * (t + 0.02), a[1] + (b[1] - a[1]) * (t + 0.02), a[2] + (b[2] - a[2]) * (t + 0.02)], 0.02), 'bronze', bone); }
  if (blade) { const g = extrude([[-0.012, 0], [0.012, 0], [0.05, 0.08], [0.055, 0.25], [0.0, 0.29], [-0.055, 0.25], [-0.05, 0.08]], 0.012, 0.004, 2); g.translate(0, 0, 0); along(g, a, [a[0] + (a[0] - b[0]) * 0.27, a[1] + (a[1] - b[1]) * 0.27, a[2] + (a[2] - b[2]) * 0.27], 0.29); add(g, 'woodDk', bone);
    add(along(cyl(0.02, 0.016, 1, 10).translate(0, 0.5, 0), a, [a[0] + (a[0] - b[0]) * 0.03, a[1] + (a[1] - b[1]) * 0.03, a[2] + (a[2] - b[2]) * 0.03]), 'bronze', bone); }
}
/** 提灯：笼骨 + 顶盖 + 灯焰 */
function lantern(add: Add, c: V3, r: number, bone: string, flame: string) {
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(sweep([[c[0] + Math.cos(a) * r * 0.5, c[1] + r * 1.3, c[2] + Math.sin(a) * r * 0.5], [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r], [c[0] + Math.cos(a) * r * 0.7, c[1] - r * 1.1, c[2] + Math.sin(a) * r * 0.7]], r * 0.08, { seg: 4, steps: 6 }), 'iron', bone); }
  add(xf(lathe([[0.001, r * 1.9], [r * 0.3, r * 1.75], [r * 0.6, r * 1.35], [r * 0.55, r * 1.3]], 12), c), 'bronze', bone);
  add(xf(lathe([[r * 0.75, -r * 1.1], [r * 0.8, -r * 1.25], [0.001, -r * 1.3]], 12), c), 'bronze', bone);
  add(xf(blob(r * 0.55, r * 0.8, r * 0.55, 10, 8), c), flame, bone);
}

const JD: Record<string, V3> = {
  hips: [0, 0.5, 0], spine: [0, 0.61, 0], chest: [0, 0.72, 0.01], neck: [0, 0.81, 0.03], head: [0, 0.87, 0.05], top: [0, 1.0, 0.04],
  shR: [-0.11, 0.765, 0.0], elR: [-0.15, 0.6, 0.04], haR: [-0.16, 0.47, 0.1], shL: [0.11, 0.765, 0.0], elL: [0.15, 0.61, 0.02], haL: [0.17, 0.52, 0.12],
  thR: [-0.055, 0.48, 0], knR: [-0.055, 0.27, -0.01], ftR: [-0.055, 0.04, 0.01], thL: [0.055, 0.48, 0], knL: [0.055, 0.27, -0.01], ftL: [0.055, 0.04, 0.01],
};
export function makeFerryDeath(): CgModel {
  const P: CgPart[] = [], add: Add = (g, m, b, o = {}) => { P.push({ g, m, b, ...o }); }, rn = rand(404), J = JD, skirtB = ['hips', 'thR', 'thL', 'knR', 'knL'];
  // 叠层长袍：外层到地 + 内层略短 + 撕裂下摆
  const outer = sweep([[0, 0.8, 0.0], [0, 0.6, -0.01], [0, 0.35, -0.02], [0, 0.06, -0.03]], t => 0.12 + 0.13 * t ** 1.2, { seg: 36, steps: 22, cap0: false,
    rad: (t, a) => (1 + 0.3 * Math.abs(Math.sin(a)) * (1 - t) * 0.6) * (1 + (0.05 + 0.07 * t) * Math.sin(a * 6 + t * 2)) });
  add(disp(outer, (x, y, z) => (fbm3(x * 10, y * 4, z * 10, 3, 71) - 0.5) * 0.03), 'robe', ['chest', 'spine', 'hips', 'thR', 'thL', 'knR', 'knL', 'shR', 'shL'], { sharp: 1.6 });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = 0.25, x = Math.sin(a) * r, z = Math.cos(a) * r - 0.03;
    add(strip([[x, 0.1, z], [x * 1.03, 0.04, z * 1.03], [x * 1.05, 0.0 - rn() * 0.06, z * 1.05]], 0.05, [Math.cos(a), 0, -Math.sin(a)], { steps: 4, cols: 2, jag: 0.05, seed: 80 + i }), 'robe', skirtB, { keepUv: true }); }
  add(sweep([[0, 0.75, 0.05], [0, 0.6, 0.12], [0, 0.42, 0.14]], t => 0.06 + 0.03 * t, { seg: 12, steps: 10, arc: [-1.2, 1.2] }), 'robeIn', ['chest', 'spine', 'hips']);   // 前襟内层
  // 兜帽（深）+ 披肩
  const hood = sweep([[0, 0.78, -0.04], [0, 0.86, -0.06], [0, 0.95, -0.04], [0, 1.0, 0.0], [0, 0.99, 0.06]], t => 0.11 - 0.035 * t * t, { seg: 26, steps: 16, arc: [Math.PI * 0.28, Math.PI * 1.72], rad: (t, a) => 1 + 0.05 * Math.sin(a * 4) * (1 - t) });
  add(disp(hood, (x, y, z) => (fbm3(x * 14, y * 14, z * 14, 2, 72) - 0.5) * 0.016), 'robe', ['head', 'neck', 'chest'], { sharp: 2 });
  add(xf(lathe([[0.2, 0.0], [0.17, 0.05], [0.12, 0.09], [0.07, 0.1]], 28), [0, 0.7, 0.0], [0, 0, 0], [1.05, 1, 0.9]), 'robe', ['chest', 'shR', 'shL', 'neck']);
  skull(add, [0, 0.875, 0.05], 1, 'eye');
  // 袖 + 骨手
  for (const s of [-1, 1]) { const R = s < 0 ? 'R' : 'L', sh = J['sh' + R], el = J['el' + R], ha = J['ha' + R];
    add(sweep([sh, el, [ha[0], ha[1] + 0.04, ha[2] - 0.02]], t => 0.04 + 0.035 * t * t, { seg: 14, steps: 14, rad: (t, a) => 1 + 0.35 * t * Math.max(0, -Math.cos(a)) }), 'robe', ['sh' + R, 'el' + R, 'chest'], { sharp: 2 });
    add(xf(blob(0.022, 0.026, 0.018, 8, 6), [ha[0], ha[1] - 0.005, ha[2]]), 'bone', 'ha' + R);
    for (let f = 0; f < 4; f++) { const o: V3 = [ha[0] + s * (f - 1.5) * 0.008, ha[1] - 0.02, ha[2] + 0.01]; add(sweep([o, [o[0], o[1] - 0.03, o[2] + 0.02], [o[0], o[1] - 0.045, o[2] + 0.0]], 0.004, { seg: 4, steps: 5, cap1: true }), 'bone', 'ha' + R); } }
  // 冥币串（腰间）
  add(xf(torus(0.13, 0.008, 5, 28), [0, 0.53, 0.0], [Math.PI / 2, 0, 0], [1.1, 0.9, 1]), 'iron', 'hips');
  for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.32, x = Math.sin(a) * 0.15, z = Math.cos(a) * 0.12; add(xf(cyl(0.014, 0.014, 0.004, 10), [x, 0.505 - (i % 3) * 0.012, z + 0.01], [Math.PI / 2, 0, -a]), 'coin', i % 2 ? 'coinA' : 'coinB'); }
  // 右手长船桨（桨叶朝下）
  const top: V3 = [-0.17, 1.1, 0.05], bot: V3 = [-0.15, 0.14, 0.16];
  oar(add, bot, top, 'haR');
  // 左手提灯（链 + 灯，附加骨）
  const lt: V3 = [J.haL[0], J.haL[1] - 0.03, J.haL[2] + 0.01], lc: V3 = [J.haL[0], J.haL[1] - 0.17, J.haL[2] + 0.02];
  add(chain([lt, [lc[0], lc[1] + 0.05, lc[2]]], 0.02, 0.004), 'iron', 'lampD');
  lantern(add, lc, 0.035, 'lampD', 'flameD');
  return {
    tpl: 'robe', J, top: 1.0, parts: P, R: { hips: 0.14, thR: 0.12, thL: 0.12, knR: 0.13, knL: 0.13, chest: 0.13, spine: 0.13, head: 0.09 },
    extra: [{ n: 'lampD', p: 'haL', at: lt, to: lc, r: 0.04 }, { n: 'coinA', p: 'hips', at: [0, 0.52, 0.12], to: [0, 0.48, 0.13], r: 0.03 }, { n: 'coinB', p: 'hips', at: [0, 0.52, 0.12], to: [0, 0.48, 0.13], r: 0.03 }],
    tips: [{ n: 'tipR', p: 'haR', at: [bot[0] - (top[0] - bot[0]) * 0.27, bot[1] - (top[1] - bot[1]) * 0.27 + 0.0, bot[2] - (top[2] - bot[2]) * 0.27] }],
    mats: {
      robe: { kind: 'cloth', tint: 0x3a2e4a, rough: 0.9, metal: 0, side: 2, uvd: 4 }, robeIn: { kind: 'cloth', tint: 0x1e1828, rough: 0.9, metal: 0, side: 2, uvd: 6 },
      bone: { kind: 'bone', tint: 0xb0aaa0, rough: 1, metal: 0, uvd: 14 }, socket: { kind: 'glow', emissive: 0x000000, emi: 0 },
      wood: { kind: 'wood', tint: 0x8a7a6a, rough: 1, metal: 0, uvd: 10 }, woodDk: { kind: 'wood', tint: 0x5a4a40, rough: 1, metal: 0, uvd: 8 },
      bronze: { kind: 'bronze', rough: 1, metal: 1, env: 0.9, uvd: 12 }, iron: { kind: 'iron', rough: 1, metal: 1 }, coin: { kind: 'bronze', tint: 0xd0b070, rough: 0.8, metal: 1, uvd: 20 },
      eye: { kind: 'glow', emissive: 0xb070ff, emi: 5 }, flameD: { kind: 'glow', emissive: 0x9a60ff, emi: 4 },
    },
    tick: s => { s.lift.position.y = 0.018 + Math.sin(s.t * 0.9) * 0.012; swingChain(s, ['lampD'], [0.35, 0.05, 0.25], 0.55, 0, 0, 1.6); swingChain(s, ['coinA'], [0.15, 0, 0.08], 1.1, 0, 0); swingChain(s, ['coinB'], [0.15, 0, 0.08], 1.1, 0, 1.8); },
  };
}

const JL: Record<string, V3> = {
  hips: [0, 0.5, 0.0], spine: [0, 0.61, 0.0], chest: [0, 0.72, 0.02], neck: [0, 0.81, 0.04], head: [0, 0.865, 0.05], top: [0, 0.97, 0.05],
  shR: [-0.12, 0.77, 0.02], elR: [-0.16, 0.61, 0.05], haR: [-0.15, 0.48, 0.12], shL: [0.12, 0.77, 0.02], elL: [0.16, 0.61, 0.03], haL: [0.15, 0.6, 0.15],
  thR: [-0.06, 0.48, 0.0], knR: [-0.06, 0.27, 0.03], ftR: [-0.065, 0.04, 0.03], thL: [0.06, 0.48, 0.0], knL: [0.06, 0.27, 0.0], ftL: [0.065, 0.04, -0.03],
  capeA: [0, 0.76, -0.1], capeB: [0, 0.55, -0.16], capeC: [0, 0.35, -0.2],
};
export function makeFerryLife(): CgModel {
  const P: CgPart[] = [], add: Add = (g, m, b, o = {}) => { P.push({ g, m, b, ...o }); }, rn = rand(505), J = JL;
  // 长外套：上身 + 前开下摆（两片，跟大腿走）
  add(sweep([[0, 0.48, 0.0], [0, 0.6, 0.0], [0, 0.72, 0.02], [0, 0.8, 0.04]], t => 0.1 + 0.03 * Math.sin(t * Math.PI), { seg: 24, steps: 14, cap0: true, rad: (_t, a) => 1 + 0.3 * Math.abs(Math.sin(a)) }), 'coat', ['hips', 'spine', 'chest', 'neck']);
  for (const s of [-1, 1]) { const side = s < 0 ? 'R' : 'L';
    const tail = sweep([[0, 0.52, 0.0], [0, 0.35, -0.01], [0, 0.15, -0.02]], t => 0.13 + 0.06 * t, { seg: 14, steps: 12, arc: s < 0 ? [Math.PI * 1.08, Math.PI * 1.92] : [Math.PI * 0.08, Math.PI * 0.92], rad: (t, a) => 1 + 0.05 * Math.sin(a * 6 + t) });
    add(disp(tail, (x, y, z) => (fbm3(x * 9, y * 5, z * 9, 2, 91 + s) - 0.5) * 0.02), 'coat', ['hips', 'th' + side, 'kn' + side], { sharp: 1.6 }); }
  add(xf(torus(0.135, 0.012, 6, 28), [0, 0.5, 0.0], [Math.PI / 2, 0, 0], [1.05, 0.85, 1]), 'leather', 'hips');
  add(xf(cyl(0.003, 0.003, 0.25, 4), [0, 0.66, 0.135], [0.1, 0, 0]), 'bronze', ['chest', 'spine']);
  for (let k = 0; k < 5; k++) add(xf(blob(0.008, 0.008, 0.006, 6, 4), [0, 0.56 + k * 0.045, 0.13 + k * 0.004]), 'bronze', k < 2 ? 'spine' : 'chest');
  // 腿：长裤 + 高筒靴
  for (const s of [-1, 1]) { const R = s < 0 ? 'R' : 'L', th = J['th' + R], kn = J['kn' + R], ft = J['ft' + R];
    add(sweep([[th[0], th[1] + 0.03, th[2]], kn], t => 0.06 - 0.012 * t, { seg: 12, steps: 8 }), 'pants', ['hips', 'th' + R, 'kn' + R]);
    add(sweep([[kn[0], kn[1] + 0.03, kn[2]], [ft[0], ft[1] + 0.03, ft[2]]], t => 0.05 - 0.008 * t, { seg: 12, steps: 8 }), 'leather', ['kn' + R, 'ft' + R]);
    add(xf(lathe([[0.058, 0], [0.062, 0.02], [0.054, 0.04]], 12), [kn[0], kn[1] + 0.0, kn[2] + 0.005]), 'leather', 'kn' + R);
    add(xf(blob(0.045, 0.03, 0.085, 10, 8), [ft[0], 0.03, ft[2] + 0.035]), 'leather', 'ft' + R); }
  // 头：面纱下的苍白脸 + 宽檐斗笠 + 垂纱
  add(xf(blob(0.05, 0.062, 0.055, 14, 10, 0.006, 3), [0, 0.87, 0.05]), 'skin', 'head');
  for (const e of [-1, 1]) add(xf(blob(0.008, 0.005, 0.004, 6, 4), [e * 0.02, 0.88, 0.102]), 'eye', 'head');
  add(xf(lathe([[0.25, 0.0], [0.24, 0.006], [0.15, 0.04], [0.06, 0.09], [0.03, 0.11], [0.001, 0.115]], 36), [0, 0.92, 0.04]), 'straw', 'head');
  add(xf(torus(0.245, 0.006, 5, 36), [0, 0.921, 0.04], [Math.PI / 2, 0, 0]), 'bronze', 'head');
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.1, r = 0.235, x = Math.sin(a) * r, z = Math.cos(a) * r + 0.04, front = Math.cos(a) > 0.3;
    add(strip([[x, 0.92, z], [x * 1.0, 0.85, z], [x * 1.01, front ? 0.86 : 0.72 - rn() * 0.04, z]], front ? 0.06 : 0.1, [Math.cos(a), 0, -Math.sin(a)], { steps: 4, cols: 2, jag: 0.03, seed: 120 + i }), 'veil', [i % 2 ? 'veilA' : 'veilB', 'head'], { keepUv: true }); }
  // 袖 + 手
  for (const s of [-1, 1]) { const R = s < 0 ? 'R' : 'L', sh = J['sh' + R], el = J['el' + R], ha = J['ha' + R];
    add(sweep([[sh[0], sh[1] + 0.01, sh[2]], el, [ha[0], ha[1] + 0.035, ha[2] - 0.01]], t => 0.045 + 0.012 * t, { seg: 12, steps: 12 }), 'coat', ['sh' + R, 'el' + R, 'chest']);
    add(xf(blob(0.03, 0.032, 0.03, 10, 8), [ha[0], ha[1] - 0.01, ha[2]]), 'leather', 'ha' + R); }
  add(xf(lathe([[0.17, 0.0], [0.15, 0.04], [0.1, 0.07], [0.06, 0.075]], 24), [0, 0.74, 0.02], [0, 0, 0], [1.1, 1, 0.9]), 'coat', ['chest', 'shR', 'shL']);   // 肩搭
  // 短披风
  const cape = sweep([[0, 0.79, -0.06], [0, 0.6, -0.13], [0, 0.38, -0.17]], t => 0.15 + 0.06 * t, { seg: 18, steps: 14, arc: [Math.PI * 0.6, Math.PI * 1.4], rad: (t, a) => 1 + 0.05 * Math.sin(a * 7 + t * 2) });
  add(cape, 'veil', ['capeA', 'capeB', 'capeC', 'chest'], { sharp: 2 });
  // 撑篙（右手，竖直略前倾）+ 篙头钟灯（附加骨）
  const bot: V3 = [-0.155, 0.0, 0.2], top: V3 = [-0.145, 1.16, 0.06];
  oar(add, bot, top, 'haR', false);
  add(xf(cone(0.018, 0.06, 6), [bot[0], bot[1] + 0.02, bot[2]], [Math.PI, 0, 0]), 'bronze', 'haR');
  const hook: V3 = [top[0], top[1] - 0.01, top[2]], bc: V3 = [top[0], top[1] - 0.1, top[2] + 0.07];
  add(sweep([hook, [top[0], top[1] + 0.04, top[2] + 0.04], [top[0], top[1] + 0.0, top[2] + 0.07]], 0.006, { seg: 5, steps: 8 }), 'iron', 'haR');
  add(chain([[top[0], top[1] - 0.005, top[2] + 0.07], [bc[0], bc[1] + 0.045, bc[2]]], 0.016, 0.003), 'iron', 'bellL');
  add(xf(lathe([[0.001, 0.05], [0.014, 0.048], [0.024, 0.03], [0.03, 0.0], [0.034, -0.008], [0.026, -0.008]], 16), [bc[0], bc[1] - 0.01, bc[2]]), 'bronze', 'bellL');
  add(xf(blob(0.016, 0.02, 0.016, 8, 6), [bc[0], bc[1] - 0.005, bc[2]]), 'flameL', 'bellL');
  return {
    tpl: 'H', J, top: 0.97, parts: P, R: { chest: 0.13, spine: 0.13, hips: 0.13, thR: 0.08, thL: 0.08, head: 0.09 },
    extra: [{ n: 'bellL', p: 'haR', at: [top[0], top[1] - 0.005, top[2] + 0.07], to: bc, r: 0.03 }, { n: 'veilA', p: 'head', at: [0, 0.92, 0.04], to: [0, 0.78, 0.06], r: 0.3 }, { n: 'veilB', p: 'head', at: [0, 0.92, 0.04], to: [0, 0.78, 0.06], r: 0.3 }],
    tips: [{ n: 'tipR', p: 'haR', at: bc }],
    mats: {
      coat: { kind: 'linen', tint: 0xd8cfb8, rough: 0.95, metal: 0, side: 2, uvd: 5 }, veil: { kind: 'linen', tint: 0xd0ccbc, rough: 0.95, metal: 0, side: 2, uvd: 5 },
      pants: { kind: 'cloth', tint: 0x5a5448, rough: 1, metal: 0, uvd: 8 }, leather: { kind: 'leather', tint: 0x7a6250, rough: 1, metal: 0, uvd: 14 },
      skin: { kind: 'skin', tint: 0xd8d4c8, rough: 0.8, metal: 0, uvd: 12 }, straw: { kind: 'wood', tint: 0xb0a080, rough: 1, metal: 0, uvd: 12 },
      wood: { kind: 'wood', tint: 0xa08c70, rough: 1, metal: 0, uvd: 10 }, woodDk: { kind: 'wood', rough: 1, metal: 0 },
      bronze: { kind: 'bronze', rough: 1, metal: 1, env: 0.9, uvd: 12 }, iron: { kind: 'iron', rough: 1, metal: 1 },
      eye: { kind: 'glow', emissive: 0xffd890, emi: 4 }, flameL: { kind: 'glow', emissive: 0xffb850, emi: 4 },
    },
    tick: s => { swingChain(s, ['bellL'], [0.3, 0.05, 0.22], 0.6, 0, 0.4, 1.6); swingChain(s, ['veilA'], [0.04, 0.03, 0.03], 0.5, 0, 0); swingChain(s, ['veilB'], [0.04, 0.03, 0.03], 0.5, 0, 2); },
  };
}
