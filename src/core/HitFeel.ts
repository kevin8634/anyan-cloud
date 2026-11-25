// ========== 打击感：顿帧 + 镜头震动（引擎无关，可在命令行测试） ==========
// 表现层把战斗事件交给 HitFeel，它按事件类型给出「顿帧时长」和「震动强度」，并尊重设置里的震动开关/强度
export type FeelEvent =
  | 'hit'         // 玩家近战普通命中
  | 'crit'        // 玩家暴击
  | 'heavy'       // 重击技能（雷霆一击、法术新星等）
  | 'ultimate'    // 终极技能
  | 'bossSlam'    // Boss 红圈砸地（玩家被砸中）
  | 'bossSlamMiss'// Boss 红圈砸地（没砸中）
  | 'hurt'        // 玩家受到较重的伤害
  | 'kill'        // 击杀小怪
  | 'eliteKill'   // v1.2.56 击杀精英 / 稀有：0.1 秒慢动作
  | 'bossKill';   // 击杀 Boss

/** 每种事件的顿帧（秒）与震动强度（0~1，最终 × 设置强度） */
export const FEEL_TABLE: Record<FeelEvent, { stop: number; shake: number; scale?: number }> = {
  hit: { stop: 0.04, shake: 0 },
  crit: { stop: 0.1, shake: 0.2 },
  heavy: { stop: 0.08, shake: 0.3 },
  ultimate: { stop: 0.14, shake: 0.55 },
  bossSlam: { stop: 0, shake: 0.5 },
  bossSlamMiss: { stop: 0, shake: 0.22 },
  hurt: { stop: 0, shake: 0.15 },
  kill: { stop: 0.05, shake: 0.08 },
  eliteKill: { stop: 0.1, shake: 0.25, scale: 0.3 },
  bossKill: { stop: 0.45, shake: 0.7, scale: 0.2 },
};

export interface FeelSettings { shake: boolean; shakeIntensity: number; hitStop: boolean }

/** 11-25 子弹时间（钟鸣战斗特写）的一段：in 秒从 from 平滑降到 scale，保持 hold 秒，out 秒平滑回到 1（全部按真实时间） */
export interface SlowSeg { t: number; from: number; scale: number; in: number; hold: number; out: number; tag: string }
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** 子弹时间倍率曲线（纯函数：训练场 / 表现层算径向模糊强度也用它）；段已结束返回 1 */
export function slowCurve(s: SlowSeg): number {
  const t = s.t;
  if (t < s.in) return s.from + (s.scale - s.from) * smooth(t / Math.max(1e-6, s.in));
  if (t < s.in + s.hold) return s.scale;
  if (t < s.in + s.hold + s.out) return s.scale + (1 - s.scale) * smooth((t - s.in - s.hold) / Math.max(1e-6, s.out));
  return 1;
}

export class HitFeel {
  /** 剩余顿帧（真实时间秒）与此期间的时间倍率 */
  stop = 0; stopScale = 0.08;
  /** 当前震动强度（每秒衰减） */
  shake = 0;
  /** v1.2.56 方向震屏：沿攻击方向（世界 XZ 单位向量）推镜头，强度 push 随时间衰减 */
  dirX = 0; dirZ = 0; push = 0;
  /** 最近的事件（测试/调试用） */
  readonly log: { ev: FeelEvent; stop: number; shake: number }[] = [];
  /**
   * 11-25 子弹时间（钟鸣战斗特写，?off=bellslow / bellcam）：和顿帧分开记，update 返回两者取小（谁更慢听谁，互不覆盖）。
   * 没有调用过 slowMo 时 update 的返回值与原来逐位一致。
   */
  slow: SlowSeg | null = null;
  /** 上一次 update 里「只算顿帧」的倍率（不含子弹时间）：节拍时钟 / 首领 / 红圈按它走，慢放期间拍点不漂移 */
  beatScale = 1;
  constructor(public settings: FeelSettings = { shake: true, shakeIntensity: 1, hitStop: true }) {}

  /** stopMul：11-25 钟鸣节拍完美命中 ×1.5（默认 1 = 原行为） */
  emit(ev: FeelEvent, mul = 1, dir?: { x: number; z: number }, stopMul = 1) {
    const f = FEEL_TABLE[ev];
    return this.emitRaw(f.stop * stopMul, f.shake * mul, f.scale ?? 0.08, dir, ev);
  }

  /** 11-25 直接给顿帧（秒）/ 震动强度（0~1，× 设置强度）/ 顿帧时间倍率：外部技能手感表（core/SkillFeel.ts）与完美命中放大用 */
  emitRaw(stopSec: number, shakeAmt: number, scale = 0.08, dir?: { x: number; z: number }, ev: FeelEvent = 'hit') {
    const stop = this.settings.hitStop ? Math.max(0, stopSec) : 0;
    const shake = this.settings.shake ? Math.max(0, shakeAmt) * this.settings.shakeIntensity : 0;
    if (stop > this.stop) { this.stop = stop; this.stopScale = scale; }
    this.shake = Math.min(1.2, Math.max(this.shake, shake));
    if (dir && shake > 0) { const l = Math.hypot(dir.x, dir.z); if (l > 1e-4) { this.dirX = dir.x / l; this.dirZ = dir.z / l; this.push = Math.min(1, Math.max(this.push, shake)); } }
    this.log.push({ ev, stop, shake });
    if (this.log.length > 50) this.log.shift();
    return { stop, shake };
  }

  /** 直接加一段震动（旧代码里的数值），同样受设置控制 */
  kick(amount: number) { if (this.settings.shake) this.shake = Math.min(1.2, Math.max(this.shake, amount * this.settings.shakeIntensity)); }

  /**
   * 11-25 开一段子弹时间：hold 秒保持在 scale（如 0.3），前后 inSec / outSec 平滑进出（真实时间）。
   * 正在慢放时再开：从当前倍率接着降，不跳。tag 给表现层区分是谁开的（翻滚 / 爆发）
   */
  slowMo(hold: number, scale: number, inSec = 0.05, outSec = 0.1, tag = '') {
    const from = this.slow ? slowCurve(this.slow) : 1;
    this.slow = { t: 0, from, scale: Math.min(1, Math.max(0.05, scale)), in: Math.max(0, inSec), hold: Math.max(0, hold), out: Math.max(0, outSec), tag };
  }
  /** 当前子弹时间倍率（没有 = 1） */
  get slowFactor() { return this.slow ? slowCurve(this.slow) : 1; }

  /** 每帧（真实时间）调用：返回游戏时间倍率 */
  update(rawDt: number, realDt = rawDt): number {
    let scale = 1;
    // 11-19 C21 hitstopreal：顿帧按真实帧间隔倒计时（realDt 不封顶 0.05）。低帧率（如副本 11 帧，一帧 90ms）时旧写法把 0.1 秒暴击顿帧拖成 2 帧 ≈ 0.18 秒，像卡顿
    if (this.stop > 0) { this.stop -= realDt; scale = this.stopScale; }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 1.6);
    if (this.push > 0) this.push = Math.max(0, this.push - rawDt * 4);
    this.beatScale = scale;
    if (!this.slow) return scale;
    // 11-25 子弹时间：按真实时间推进，和顿帧取小（不互相覆盖：顿帧照常倒计时，慢放照常走曲线）
    this.slow.t += realDt;
    const s = slowCurve(this.slow);
    if (this.slow.t >= this.slow.in + this.slow.hold + this.slow.out) this.slow = null;
    return Math.min(scale, s);
  }
}
