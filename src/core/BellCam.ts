// ========== 钟鸣节拍战 · 战斗特写（11-25，Rhett 批准两档；引擎无关，游戏表现层 web/bellbeat.ts 与训练场 arena/main.ts 共用同一组数值 / 曲线） ==========
// A. 完美翻滚子弹时间（?off=bellslow）：0.2 秒左右全局慢放到 ×0.3（平滑进出）+ 屏幕径向模糊（强度跟慢放曲线走）
// 设置「战斗特写」关 = 关掉（游戏设置面板；训练场勾选框）。
//
// 判定时钟（重要）：节拍判定用首领的节拍时钟 BeatClock.t，它和首领 / 红圈同一条「游戏时间」轴（原本就受顿帧影响）。
//   子弹时间不进这条轴：HitFeel.update 返回的慢放倍率只给玩家 / 特效 / 镜头；首领、红圈、敌方弹道和节拍时钟用 HitFeel.beatScale（只含顿帧，
//   与 7268b67 完全一致）。所以慢放期间拍点、首领出招、判定窗口都不漂移、不变宽。
import type { SlowSeg } from './HitFeel';

export const BELL_CAM = {
  // A：完美翻滚子弹时间（真实时间秒）
  slowScale: 0.3,     // 全局时间倍率
  slowIn: 0.05,       // 进
  slowHold: 0.2,      // 保持
  slowOut: 0.1,       // 出
  blur: 0.075,        // 径向模糊最大强度（采样沿屏幕中心方向的偏移比例）
};

/** 径向模糊强度：跟子弹时间曲线走（倍率越低越糊），只认翻滚开的那一段 */
export function blurOf(seg: SlowSeg | null, curve: (s: SlowSeg) => number): number {
  if (!seg || seg.tag !== 'dodge') return 0;
  const f = curve(seg), C = BELL_CAM;
  return C.blur * Math.min(1, Math.max(0, (1 - f) / (1 - C.slowScale)));
}

