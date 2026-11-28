// ======================================================================
// 潮渊钟井首领 · 纯代码生成写实模型：开关 + 接入（11-28）
// 默认开：6 个首领（戈尔顿 / 萨琳 / 维尔格 / 死渡 / 生渡 / 莫尔维斯）用 cgboss_*.ts 运行时代码生成的写实模型（几何、PBR 贴图、骨架、蒙皮权重全部代码算），
//   骨骼动作沿用 boss_rig.ts 的 BossProcAnim 状态机（招式表 / 逐招姿势 / 反馈不变），附加部件程序化摆动。
// ?off=cgboss（或 localStorage darkrock_cine_off 含 cgboss）：回到之前的程序化回退外观（原 DLC 模型 + 整体动作）。
// ?on=lux3d 且 Lux3D 正式绑骨件就位时：仍优先 Lux3D 件（显式恢复旧资产的人要看旧件）。
// 首领机制、数值、节拍、身高（wlHeight）、碰撞体型（mob.scale）都不动。
// ======================================================================
import { curQuality } from '../../web/gfx';
import { propEnv } from '../../web/creatures_glb';
import { cgBuild, type CgBuilt } from './cgboss_kit';
import { CG_MODELS } from './cgboss_models';
import type { BossAnimOpts } from './boss_rig';

export const CGBOSS_ON: boolean = (() => {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('off') ?? '' : '';
    const ls = typeof localStorage !== 'undefined' ? localStorage.getItem('darkrock_cine_off') ?? '' : '';
    return !`${q},${ls}`.split(',').map(x => x.trim().toLowerCase()).includes('cgboss');
  } catch { return true; }
})();
export const cgbossHas = (id: string) => CGBOSS_ON && id in CG_MODELS;
/** 建一个代码生成首领实例；关着 / 不在名单 / 出错 = null（调用方走原回退） */
export function cgbossBuild(id: string, o: BossAnimOpts & { height: number; offZ?: number }): CgBuilt | null {
  if (!cgbossHas(id)) return null;
  let env = null; try { env = propEnv(); } catch { env = null; }
  return cgBuild(id, CG_MODELS[id].make, o, { env, texN: curQuality === 'low' ? 256 : 512 });
}
