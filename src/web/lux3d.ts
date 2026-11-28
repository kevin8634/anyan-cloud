// ========== 11-28 Lux3D 资产停用（Rhett 11-27 19:47：Lux3D 生成的全部停用，不删除；主角用 Hero2） ==========
// 默认停用；网址 ?on=lux3d 恢复旧资产（前提：构建时带了 --lux3d / LUX3D=1，否则文件根本没打进产物，见 tools/asset-pack.mjs）。
// 停用时：构建默认不嵌入这些 GLB（与商用 base 包同样缺件 → 各调用点原有回退：实时代码 / 程序化模型、KayKit、UBC 写实底座）；
//   带 --lux3d 构建的产物里，本模块在任何调用方读表之前把这些键从资产表里删掉（不解析、不加载）。
// 名单见 lux3d_list.ts（11-28 22:05 起伊奥拉 / 卡戎 / 墨言也停用，KEEP 为空）。本体模块，不 import src/dlc。
import { CREATURE_GLB, HD_GLB } from './assets.gen';
import { LUX3D_KEYS, LUX3D_KEEP } from './lux3d_list';

export const LUX3D_ON: boolean = (() => {
  try { return typeof location !== 'undefined' && /(?:^|[?&])on=[^&]*\blux3d\b/.test(location.search); } catch { return false; }
})();
const KEYS = new Set(LUX3D_KEYS), KEEP = new Set(LUX3D_KEEP);
/** 这个模型键是不是 Lux3D 资产（与开关无关） */
export const isLux3dKey = (k: string): boolean => !KEEP.has(k) && (KEYS.has(k) || /^LUX_/.test(k) || /^lib_\d+$/.test(k));
/** 这个模型键当前被停用（开关默认开 → 停用） */
export const lux3dBlocked = (k: string): boolean => !LUX3D_ON && isLux3dKey(k);
/** 从一张资产表里删掉被停用的键（原地改，返回删掉的键） */
export function lux3dStrip(t: Record<string, unknown> | undefined): string[] {
  const out: string[] = []; if (!t) return out;
  for (const k of Object.keys(t)) if (lux3dBlocked(k)) { delete t[k]; out.push(k); }
  return out;
}
const stripped = [...lux3dStrip(CREATURE_GLB as Record<string, unknown>), ...lux3dStrip(HD_GLB as Record<string, unknown>)];
if (stripped.length) console.info(`Lux3D 停用：本体资产表去掉 ${stripped.length} 件（?on=lux3d 恢复）`);
