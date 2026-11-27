// ========== 11-27 新 HUD「hud2」开关（极简电影感 + 节拍中枢） ==========
// ?off=hud2（或 localStorage darkrock_cine_off 含 hud2）= 整个回到旧 HUD；子开关：
//   hud2compass（顶部罗盘条，关 = 回旧小地图）/ hud2boss（首领条放顶部 + 节拍时间轴，关 = 旧首领框与旧底部节拍条）
//   hud2keys（删 G 第 8 格、T 并入 F，关 = 旧按键）/ hud2ring（脚下金环上的回响 5 段弧与翻滚冷却弧）
//   hud2icon（节拍轴出招图标加深色圆底、放大加亮，关 = 原来的淡图标；只在 hud2boss 开着时有意义）
// 本文件不 import 任何东西（bellbeat / hudbar / main 都读它，避免循环引用时的初始化顺序问题）。
const OFF: string[] = (() => {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('off') ?? '' : '';
    const ls = typeof localStorage !== 'undefined' ? localStorage.getItem('darkrock_cine_off') ?? '' : '';
    return `${q},${ls}`.split(',').map(x => x.trim()).filter(Boolean);
  } catch { return []; }
})();
/** hud2 是否开着；sub = 子开关名（hud2boss 等），主开关关掉时子开关一律视为关 */
export function hud2On(sub?: string): boolean {
  if (typeof document === 'undefined' || OFF.includes('hud2')) return false;
  return !sub || !OFF.includes(sub);
}
