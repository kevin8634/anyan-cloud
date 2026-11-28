// ========== 11-27 主角样板 hero2（暗岩传说钟井骑士：无盔、露指手套、过膝罩袍） ==========
// 11-28 改为默认开（Rhett 11-27 19:47：主角用 Hero2；Lux3D 资产全部停用）；?off=hero2 回原模型（Lux3D 停用时 = UBC 写实战士）。
// 原 11-27：默认关；?on=hero2 才开：战士主角换成新写实模型 Hero2（图生 3D → 本地自动绑骨，Mixamo 骨架改游戏内骨骼名，手指每指 3 节），
// 动作沿用 UBC 写实动作表 + Mixamo 动作库（按骨骼方向对齐重定向）。模型文件不进仓库：构建时 HERO2_GLB=<路径> 才内嵌，
// 没内嵌或没加载成功 → 开关开着也回落原模型。本文件不 import 任何东西（chars / models / rig 都读它）。
export const HERO2_ON: boolean = (() => {
  try { return !(typeof location !== 'undefined' && /(?:^|[?&])off=[^&]*\bhero2\b/.test(location.search)); } catch { return true; }
})();
