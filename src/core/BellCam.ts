// ========== 钟鸣节拍战 · 战斗特写（11-25，Rhett 批准两档；引擎无关，游戏表现层 web/bellbeat.ts 与训练场 arena/main.ts 共用同一组数值 / 曲线） ==========
// A. 完美翻滚子弹时间（?off=bellslow）：0.2 秒左右全局慢放到 ×0.3（平滑进出）+ 屏幕径向模糊（强度跟慢放曲线走）
// B. 钟鸣爆发特写（?off=bellcam）：约 1 秒——镜头推近首领、慢放、金钟虚影落下再弹回，结束平滑回到原跟随镜头
// 设置「战斗特写」关 = 两档都关（游戏设置面板；训练场两个勾选框分别对应）。
// 特写期间不锁任何输入：键盘 / 鼠标 / 触屏照常即时生效（玩家这边只是慢放），移动方向仍按原跟随镜头的朝向算，不会因为镜头转向首领而变向。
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
  // B：钟鸣爆发特写（真实时间秒）
  camDur: 1.05,       // 总长
  camIn: 0.25,        // 推近
  camOut: 0.35,       // 回到跟随镜头
  camNear: 0.62,      // 推近后离首领的距离 = 原距离 × 0.62（沿原视线方向推，不穿墙）
  camMinDist: 6,      // 但至少离首领胸口 6 米
  camClear: 3.6,      // 离玩家（= 爆发中心，金光柱所在）至少 3.6 米，别钻进光柱 / 玩家身体
  camFov: 0.85,       // 视角收窄到 ×0.85
  camSlowScale: 0.45, // 特写期间慢放倍率
  camSlowIn: 0.15, camSlowHold: 0.45, camSlowOut: 0.3,
};

/** B 镜头权重（0 = 原跟随镜头，1 = 特写机位）：smoothstep 推近 → 保持 → smoothstep 回到原镜头；t = 真实时间秒 */
export function camWeight(t: number): number {
  const C = BELL_CAM, sm = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  if (t <= 0 || t >= C.camDur) return 0;
  if (t < C.camIn) return sm(t / C.camIn);
  if (t > C.camDur - C.camOut) return sm((C.camDur - t) / C.camOut);
  return 1;
}

/** 径向模糊强度：跟子弹时间曲线走（倍率越低越糊），只认翻滚开的那一段 */
export function blurOf(seg: SlowSeg | null, curve: (s: SlowSeg) => number): number {
  if (!seg || seg.tag !== 'dodge') return 0;
  const f = curve(seg), C = BELL_CAM;
  return C.blur * Math.min(1, Math.max(0, (1 - f) / (1 - C.slowScale)));
}

/**
 * B 金钟虚影「落下再弹回」的姿态（k = 0~1 生命周期进度）：前 22% 加速落下（地面上方 0.8 米），触地压扁，
 * 再弹起两下（越弹越低）并淡出。返回相对地面的高度、竖向 / 横向缩放、不透明度（0~1，外面再乘 0.6）
 */
export function bellBouncePose(k: number): { y: number; sy: number; sxz: number; op: number } {
  const top = 5, floor = 0.8, kd = 0.22;
  if (k < kd) { const e = (k / kd) ** 2; return { y: top - (top - floor) * e, sy: 1, sxz: 1, op: Math.min(1, k / 0.12) }; }
  const u = (k - kd) / (1 - kd);
  const bounce = Math.abs(Math.sin(u * Math.PI * 2.2)) * Math.exp(-3.2 * u) * 1.9;
  const sq = Math.exp(-9 * u);
  return { y: floor + bounce, sy: 1 - 0.3 * sq, sxz: 1 + 0.18 * sq, op: u < 0.45 ? 1 : Math.max(0, 1 - (u - 0.45) / 0.55) };
}
