// ========== 钟鸣节拍战（引擎无关，可在命令行测试） ==========
// 设计（Rhett 11-25 定）：所有首领都上节拍——每个首领一条钟声节拍表（BPM / 拍点序列，按阶段可变），首领出招对齐拍点。
//   判定：拍点前后的完美窗口内「翻滚」或「重击命中」= 完美，叠 1 层「回响」；满 5 层可释放「钟鸣爆发」：
//   范围眩晕 + 首领 3 秒处决窗口（受伤加成）。落拍不惩罚。完美命中打击感放大（顿帧 ×1.5、震屏加强、钟鸣音、金色冲击波）。
// 本文件只放规则与数值：节拍时钟、出招量化、判定、回响、爆发、处决窗口；画面 / 声音由表现层（web/bellbeat.ts）订阅事件实现。
//
// 开关（?off= 逗号列表，或 localStorage darkrock_cine_off；表现层读 URL 后调用 bellFlagsFromOff）：
//   bellbeat   整个系统关掉 = 完全回到原行为（首领不量化、不判定、无 HUD / 音效 / 特效）
//   bellquant  只关「首领出招对齐拍点」（判定 / HUD 照旧，首领按原节奏出招）
//   bellburst  只关回响叠层与钟鸣爆发（仍判定、仍显示 PERFECT）
//   bellfeel   只关完美命中的打击感放大
//   bellhud    只关底部钟铃时间轴 / 回响格 / PERFECT 文字
//   bellring   只关地面金环收缩提示
//   bellsfx    只关钟声音效
//   bellfx     只关完美金色冲击波与爆发演出（金钟虚影 + 冲击波）
//   skillfeel  只关外部技能手感 JSON 读取层（core/SkillFeel.ts）
//   bellheavy  只关「完美重击本身伤害加成」（11-25 数值：+15%，BELL_RULES.perfectHeavyDmg；处决窗口 +30% 不受影响）
//   bellwide   只关「放宽窗口」（11-25 第三轮：普通 300ms / 高难 200ms）→ 回到原 200 / 150ms
//   bellcue2   只关「提前 2 拍提示」（11-25 第三轮：首领提前定好出招拍，金环在判定拍前 2 拍开始收缩、到拍点最小，时间轴同步）→ 金环前 1 拍开始收缩，首领按原量化
//   bellslow   只关「完美翻滚子弹时间」（11-25 战斗特写 A：0.2 秒 ×0.3 慢放 + 径向模糊；core/BellCam.ts）
//   bellcam    只关「钟鸣爆发特写」（11-25 战斗特写 B：约 1 秒镜头推近首领 + 慢放 + 金钟虚影落下弹回；core/BellCam.ts）
//   bellmelee  只关「首领近战普攻对拍」（11-26：首领近战下一击的时机吸到 ±15% 内的拍点并登记为判定拍；只对首领，小怪不变）
//   bellspecial 只关「特殊计时招式对拍」（11-26：脚本首领只靠冷却到期直接生效的机制——召唤 / 钻地 / 囚笼 / 投掷等——生效那一刻对上拍并登记判定拍；
//              萨穆尔冲锋起步与冲锋路径红圈同一拍；妮丝烈焰牵引读条吸拍；熔岩之潮等推进红圈按整拍排开；core/BellScript.ts）
//   bellcue2raid 只关「脚本首领提前定拍」（11-26：raid.ts 首领冷却到期选中机制时就定好 ≥ 2 拍后的落地拍并登记判定拍，到点再出（等待 ≤ 冷却 15%），
//              等不起退回原吸拍；金环能完整提前 2 拍收缩；core/BellScript.ts）
//   bellphase  只关「钟声与配乐相位对齐」（11-26：开战时让首领钟的小节第 0 拍落在该首领战斗配乐的相位零点上——曲目 = 播放起点，程序化 = 小节起点；
//              表里可选 offset 秒；之后钟比配乐慢了（顿帧）就在没有未过判定拍的空档重新对齐；只有表现层（web）接配乐，命令行 / 训练场无配乐）
//   bellmeleesoft 只关「近战软拍」（11-26：bellmelee 登记的首领近战判定拍是软拍——只有翻滚能在软拍上判完美（给回响），重击只对机制拍
//              （红圈 / 读条 / 特殊招）判定、只在机制拍上吃完美重击加成；HUD 软拍钟铃更小更淡、金环收缩淡一档）→ 回到 0390238：近战拍与机制拍一样
//   bellcueonly 只关「只判定出招拍」（11-25 第三轮：只有首领出招对齐的拍点——红圈落地 / 读条完成 / 立即生效的机制——算判定拍，空拍不判定）→ 每一拍都判定
import type { CombatUnit, Pos } from './Combat';

// ---------------------------------------------------------------- 开关
export interface BellFlags { on: boolean; quant: boolean; judge: boolean; burst: boolean; feel: boolean; hud: boolean; ring: boolean; sfx: boolean; fx: boolean; skillfeel: boolean; heavy: boolean; wide: boolean; cueonly: boolean; cue2: boolean; slow: boolean; cam: boolean; melee: boolean; special: boolean; cue2raid: boolean; phase: boolean; meleesoft: boolean }
export const BELL_SUBFLAGS: Record<Exclude<keyof BellFlags, 'on' | 'judge'>, string> = {
  quant: 'bellquant', burst: 'bellburst', feel: 'bellfeel', hud: 'bellhud', ring: 'bellring', sfx: 'bellsfx', fx: 'bellfx', skillfeel: 'skillfeel', heavy: 'bellheavy', wide: 'bellwide', cueonly: 'bellcueonly', cue2: 'bellcue2', slow: 'bellslow', cam: 'bellcam', melee: 'bellmelee', special: 'bellspecial', cue2raid: 'bellcue2raid', phase: 'bellphase', meleesoft: 'bellmeleesoft',
};
/** 全局开关（默认全开；命令行模拟 / 表现层按需改） */
export const BELL: BellFlags = { on: true, quant: true, judge: true, burst: true, feel: true, hud: true, ring: true, sfx: true, fx: true, skillfeel: true, heavy: true, wide: true, cueonly: true, cue2: true, slow: true, cam: true, melee: true, special: true, cue2raid: true, phase: true, meleesoft: true };
/** 按 ?off= 列表设开关：含 bellbeat → 全关；其余按子开关名逐项关 */
export function bellFlagsFromOff(off: string | string[]) {
  const list = (Array.isArray(off) ? off : off.split(',')).map(s => s.trim().toLowerCase()).filter(Boolean);
  const all = !list.includes('bellbeat');
  BELL.on = all; BELL.judge = all;
  for (const [k, name] of Object.entries(BELL_SUBFLAGS)) (BELL as unknown as Record<string, boolean>)[k] = all && !list.includes(name);
  return BELL;
}
export const bellOn = (k?: keyof BellFlags) => BELL.on && (k ? BELL[k] : true);
/** 11-26 近战软拍生效（?off=bellmeleesoft 关；只在「只判定出招拍」与近战对拍都开着时有意义） */
export const meleeSoftOn = () => BELL.on && BELL.cueonly && BELL.melee && BELL.meleesoft;

// ---------------------------------------------------------------- 数值
/**
 * 完美窗口（总宽，毫秒；拍点前后各一半）。11-25 第三轮放宽（Rhett 同意）：普通 = 300（±150）；英雄 / 史诗 / 噩梦 / 炼狱 / 深渊 11 层起 / 资料片困难 = 200（±100）。
 * ?off=bellwide 回到原值：普通 200（±100）/ 高难 150（±75）
 */
export type BellDifficulty = 'normal' | 'heroic' | 'epic' | 'nightmare' | 'hell' | 'hard';
export const BELL_WINDOW_MS: Record<BellDifficulty, number> = { normal: 300, heroic: 200, epic: 200, nightmare: 200, hell: 200, hard: 200 };
export const BELL_WINDOW_MS_NARROW: Record<BellDifficulty, number> = { normal: 200, heroic: 150, epic: 150, nightmare: 150, hell: 150, hard: 150 };
export const BELL_RULES = {
  echoMax: 5,             // 回响满层
  burstRadius: 8,         // 钟鸣爆发范围（米，以玩家为圆心）
  burstStun: 2,           // 范围内非免控单位眩晕（秒）
  execSec: 3,             // 首领处决窗口（秒）：首领被钟声震住，不出招、不近战
  execVuln: 0.3,          // 处决窗口受伤加成（+30%，走 StatusSet vuln，和恐惧易伤取高）
  perfectHeavyDmg: 0.15,  // 完美重击（拍点窗口内的重击命中首领）本身伤害 +15%：只乘这一下对首领的伤害，在易伤之前乘（和处决 +30% 叠乘）；?off=bellheavy 关
  quantTol: 0.15,         // 出招量化：前摇 / 读条伸缩与等待都不超过原节奏的 ±15%
  perfectStopMul: 1.5,    // 完美命中：顿帧 ×1.5
  perfectShakeMul: 1.6,   // 完美命中：震屏 ×1.6
  perfectStaggerMul: 1.5, // 完美命中：硬直倍率（预留给表现层 / 以后的受击硬直系统）
};

// ---------------------------------------------------------------- 节拍表
/** 一段节拍：bpm + 一小节内的拍点位置（以拍为单位，0 ≤ x < bar；默认 0,1,…,bar-1）；accent = 重拍（钟声更响、HUD 更大） */
export interface BeatSegment { bpm: number; bar?: number; seq?: number[]; accent?: number[] }
export type BellTone = 'bronze' | 'deep' | 'cracked' | 'silver' | 'tide' | 'ember';
export interface BellBeatTable {
  key: string;              // 首领 key（BossBrain：BossDef.name；长副本 / 深渊脚本首领：RaidBossDef.id）
  name: string;             // 显示名
  phases: BeatSegment[];    // 按阶段索引；阶段数多于表长时用最后一段
  tone?: BellTone;          // 钟声音色（表现层）
  source: 'derived' | 'hand';   // derived = 按技能节奏自动推导；hand = 手写（钟系首领）
  note?: string;
  /**
   * 11-26 相位偏移（秒，可选，默认 0；?off=bellphase 不用）：配乐没有 BPM / 节拍元数据，钟声以配乐播放起点为相位零点，
   * offset = 零点之后多少秒是钟的小节第 0 拍（曲目开头有前奏 / 弱起时填，实机听了再填）
   */
  offset?: number;
}

/** 按首领原有节奏推导：拍长取 0.55~0.95 秒内能整除「两次机制最小间隔」的那个，阶段越后越快（speedMul / 阶段序号） */
export function deriveBeatTable(key: string, name: string, gcd: number, phases: { speedMul?: number }[] = [{}], tone: BellTone = 'bronze'): BellBeatTable {
  const g = Math.max(1.2, gcd);
  let best = 0.75, err = Infinity;
  for (let n = 1; n <= 8; n++) { const p = g / n; if (p < 0.55 || p > 0.95) continue; const e = Math.abs(p - 0.75); if (e < err) { err = e; best = p; } }
  const base = Math.round(60 / best);
  return { key, name, tone, source: 'derived',
    phases: (phases.length ? phases : [{}]).map((ph, i) => ({ bpm: Math.round(base * (ph.speedMul ?? 1) * (1 + 0.04 * i)), bar: 4, accent: [0] })) };
}

// ---------------------------------------------------------------- 节拍时钟
export interface BeatTick { time: number; index: number; accent: boolean }
export class BeatClock {
  /** 开战后经过的时间（秒，跟首领同一时间轴：受顿帧 / 时停影响） */
  t = 0;
  phase = 0;
  private anchor = 0;        // 当前段第 0 小节起点
  private beatNo = 0;        // 已走过的拍数（HUD 用）
  /**
   * 11-25 判定拍（?off=bellcueonly 关 = 每拍都判定）：首领出招对齐的拍点（红圈落地 / 读条完成 / 召唤、毒池这类立即生效的机制）。
   * 首领起手时登记（BossBrain.tryAbility / raid.ts bellSnap），读条被打断就撤掉；at = 登记时刻（表现层用来判断这一拍提前多久可见）
   */
  private cueList: { time: number; at: number; mech: boolean; soft: boolean }[] = [];
  constructor(public readonly table: BellBeatTable) {}
  /**
   * 登记一个判定拍：time 离最近拍点 ≤ 35ms（立即生效的招式在过拍那一帧出）就记成那一拍；对不上拍的出招不算判定拍。返回登记的拍点时刻。
   * 11-26 soft = 首领近战普攻登记的拍（软拍，?off=bellmeleesoft 关时与机制拍无区别）；同一拍机制也登记了 = 机制拍
   */
  addCue(time: number, soft = false): number | null {
    const n = this.nearest(time);
    if (Math.abs(n.delta) > 0.035) return null;
    const tm = n.time;
    const old = this.cueList.find(c => Math.abs(c.time - tm) < 1e-3);
    if (old) { if (soft) old.soft = true; else old.mech = true; }
    else { this.cueList.push({ time: tm, at: this.t, mech: !soft, soft }); this.cueList.sort((a, b) => a.time - b.time); }
    // 只留最近 6 秒以前的（判定看前后一拍，HUD 看过去 0.25 秒）
    while (this.cueList.length && this.cueList[0].time < this.t - 6) this.cueList.shift();
    return tm;
  }
  /** 撤掉判定拍（读条被打断：这一下不会落地） */
  removeCue(time: number | null | undefined, soft = false) {
    if (time == null) return; const i = this.cueList.findIndex(c => Math.abs(c.time - time) < 1e-3); if (i < 0) return;
    // 11-26 近战软拍开着：只撤自己登记的那一份（近战撤拍不带走同一拍的机制拍，反之亦然）；关着 = 原行为整拍撤掉
    if (meleeSoftOn()) { const c = this.cueList[i]; if (soft) c.soft = false; else c.mech = false; if (c.mech || c.soft) return; }
    this.cueList.splice(i, 1);
  }
  /** 11-26 这一拍是软拍（只有近战登记、没有机制）；?off=bellmeleesoft = 永远 false */
  isSoft(time: number) { if (!meleeSoftOn()) return false; const c = this.cueList.find(x => Math.abs(x.time - time) < 1e-3); return !!c && c.soft && !c.mech; }
  /** [from, to] 内的判定拍 */
  /** [from, to] 内的判定拍；11-26 hardOnly = 只要机制拍（近战软拍开着时去掉软拍；关着 = 全部）。soft = 软拍 */
  cues(from: number, to: number, hardOnly = false): { time: number; at: number; soft: boolean }[] {
    const ms = meleeSoftOn();
    return this.cueList.filter(c => c.time >= from - 1e-9 && c.time <= to + 1e-9 && !(hardOnly && ms && !c.mech)).map(c => ({ time: c.time, at: c.at, soft: ms && !c.mech }));
  }
  isCue(time: number, hardOnly = false) { const ms = meleeSoftOn(); return this.cueList.some(c => Math.abs(c.time - time) < 1e-3 && !(hardOnly && ms && !c.mech)); }
  /** 离 at 最近的判定拍（没有 = null）；11-26 hardOnly = 只看机制拍（近战软拍关着 = 全部） */
  nearestCue(at: number, hardOnly = false): { time: number; delta: number; soft: boolean } | null {
    const ms = meleeSoftOn();
    let best: { time: number; delta: number; soft: boolean } | null = null;
    for (const c of this.cueList) { if (hardOnly && ms && !c.mech) continue; const d = at - c.time; if (!best || Math.abs(d) < Math.abs(best.delta)) best = { time: c.time, delta: d, soft: ms && !c.mech }; }
    return best;
  }
  /** at 之后（含）第一个判定拍；11-26 soft = 软拍 */
  nextCue(after: number, hardOnly = false): { time: number; at: number; soft: boolean } | null { const ms = meleeSoftOn(); const c = this.cueList.find(x => x.time >= after - 1e-9 && !(hardOnly && ms && !x.mech)); return c ? { time: c.time, at: c.at, soft: ms && !c.mech } : null; }
  get seg(): BeatSegment { const p = this.table.phases; return p[Math.min(this.phase, p.length - 1)] ?? { bpm: 80 }; }
  get period() { return 60 / Math.max(20, this.seg.bpm); }
  get bpm() { return this.seg.bpm; }
  private get bar() { return Math.max(1, this.seg.bar ?? 4); }
  private get seq() { const s = this.seg.seq; return s && s.length ? s : Array.from({ length: this.bar }, (_, i) => i); }

  /** 换阶段：从下一拍起换新 bpm（下一拍 = 新段第 0 拍，节拍连续不跳） */
  setPhase(i: number) {
    if (i === this.phase) return;
    const nb = this.nextBeat(this.t + 1e-4);
    this.phase = i; this.anchor = nb;
  }
  reset() { this.t = 0; this.phase = 0; this.anchor = 0; this.beatNo = 0; this.cueList.length = 0; }
  /** 11-26 小节长（秒） */
  get barLen() { return this.bar * this.period; }
  /** 11-26 拍格相位离 zero（时钟时间，可为负）差多少秒：折到 ±半小节（0 = 小节第 0 拍正落在 zero 的整小节倍数上） */
  phaseErr(zero: number): number { const L = this.barLen, d = ((this.anchor - zero) % L + L) % L; return d > L / 2 ? d - L : d; }
  /**
   * 11-26 相位对齐（?off=bellphase）：挪拍格让小节第 0 拍落在 zero 的整小节倍数上。还有没过完的判定拍（拍点在 0.3 秒前之后）时不动
   * ——已登记的拍是首领已经定好的出招时刻，不能跟着挪；返回是否挪了
   */
  alignPhase(zero: number): boolean {
    if (this.cueList.some(c => c.time > this.t - 0.3)) return false;
    const L = this.barLen; this.anchor = zero + Math.floor((this.t - zero) / L) * L;
    return true;
  }

  /** [from, to] 内的拍点（含重拍标记） */
  beats(from: number, to: number): BeatTick[] {
    const out: BeatTick[] = [];
    if (to < from) return out;
    const p = this.period, L = this.bar * p, seq = this.seq, acc = this.seg.accent ?? [0];
    // anchor 之前（刚换阶段）：仍按新段向前外推，换段那一拍之前的拍点不会再被查询到（量化只往后看）
    let k = Math.floor((from - this.anchor) / L) - 1;
    for (; ; k++) {
      const b0 = this.anchor + k * L;
      if (b0 > to + 1e-9) break;
      for (const s of seq) { const time = b0 + s * p; if (time >= from - 1e-9 && time <= to + 1e-9) out.push({ time, index: k * seq.length + seq.indexOf(s), accent: acc.includes(s) }); }
    }
    return out.sort((a, b) => a.time - b.time);
  }
  nextBeat(after: number): number { const p = this.period * this.bar; const b = this.beats(after, after + p + 1e-6); return b.length ? b[0].time : after + this.period; }
  prevBeat(before: number): number { const p = this.period * this.bar; const b = this.beats(before - p - 1e-6, before); return b.length ? b[b.length - 1].time : before - this.period; }
  nearest(at: number): { time: number; delta: number } {
    const a = this.prevBeat(at), b = this.nextBeat(at);
    return at - a <= b - at ? { time: a, delta: at - a } : { time: b, delta: at - b };
  }
  /** 推进时间；返回这一步越过的拍点（(t, t+dt]） */
  update(dt: number): BeatTick[] {
    const t0 = this.t; this.t += Math.max(0, dt);
    const crossed = dt > 0 ? this.beats(t0 + 1e-9, this.t) : [];
    this.beatNo += crossed.length;
    return crossed;
  }
  get count() { return this.beatNo; }
}

/** 11-26 相位对齐钩子：首领开战建好钟（还没有任何判定拍）时调用；表现层（web/bellbeat.ts）设，读当前配乐相位。命令行 / 训练场不设 = 不对齐 */
let phaseHook: ((clock: BeatClock, key: string) => void) | null = null;
export function setBellPhaseHook(f: typeof phaseHook) { phaseHook = f; }
/** BossBrain / 脚本首领开战时调用（?off=bellphase 关） */
export function bellPhaseEngage(clock: BeatClock, key: string) { if (BELL.on && BELL.phase && phaseHook) phaseHook(clock, key); }

// ---------------------------------------------------------------- 出招量化
export interface AlignPlan { lead: number; impact: number; stretch: number }
/**
 * 想在 now 起手、lead 秒后生效（红圈落地 / 读条完成；lead = 0 = 立即生效）的招式：
 * 在 [lead×(1−tol), lead×(1+tol)] 里找一个拍点，找到就返回伸缩后的 lead；找不到返回 null（调用方等下一帧再试，等待上限另算）
 * lead = 0 的招式（召唤 / 毒池）：只有本帧刚越过拍点时（slack 内，调用方传一帧时长）才返回
 */
export function alignLead(clock: BeatClock, now: number, lead: number, tol = BELL_RULES.quantTol, slack = 0.02): AlignPlan | null {
  if (lead <= 1e-6) {
    const prev = clock.prevBeat(now + 1e-6);
    return now - prev <= slack ? { lead: 0, impact: now, stretch: 1 } : null;
  }
  const lo = now + lead * (1 - tol), hi = now + lead * (1 + tol);
  const b = clock.beats(lo, hi);
  if (!b.length) return null;
  // 取离原落点最近的那一拍
  const want = now + lead;
  const best = b.reduce((x, y) => Math.abs(y.time - want) < Math.abs(x.time - want) ? y : x);
  const L = best.time - now;
  return { lead: L, impact: best.time, stretch: L / lead };
}
/** 已经设定的冷却（raid 脚本 ready()）：把「到期时刻」吸到 ±tol 内最近的拍点；没有拍点就保持原值 */
export function snapDelay(clock: BeatClock, now: number, delay: number, tol = BELL_RULES.quantTol): number {
  if (delay <= 1e-6) return delay;
  const lo = now + delay * (1 - tol), hi = now + delay * (1 + tol);
  const b = clock.beats(lo, hi);
  if (!b.length) return delay;
  const want = now + delay;
  const best = b.reduce((x, y) => Math.abs(y.time - want) < Math.abs(x.time - want) ? y : x);
  return best.time - now;
}

/** 量化统计（模拟 / 调试用）：每次出招的伸缩比、等待占原节奏比例、落点离拍误差 */
export interface QuantStat { n: number; maxStretchErr: number; maxWaitRatio: number; maxImpactErrMs: number; unaligned: number }
export const newQuantStat = (): QuantStat => ({ n: 0, maxStretchErr: 0, maxWaitRatio: 0, maxImpactErrMs: 0, unaligned: 0 });

// ---------------------------------------------------------------- 判定
export type PerfectKind = 'dodge' | 'heavy';
/** empty = 按在空拍上（只判定出招拍时：前后一拍内没有首领出招），不算判定、不计完美率；11-26 soft = 判在近战软拍上（只有翻滚会这样） */
export interface JudgeResult { perfect: boolean; deltaMs: number; beatTime: number; windowMs: number; kind: PerfectKind; dup?: boolean; empty?: boolean; soft?: boolean }
export const windowFor = (d: BellDifficulty | undefined) => { const T = bellOn('wide') ? BELL_WINDOW_MS : BELL_WINDOW_MS_NARROW; return T[d ?? 'normal'] ?? T.normal; };
export function judgeAt(clock: BeatClock, at: number, windowMs: number, kind: PerfectKind): JudgeResult {
  if (bellOn('cueonly')) {
    // 只判定出招拍：离最近的判定拍；前后半拍（且至少半个窗口）内没有判定拍 = 空拍（不判定），deltaMs 给离最近普通拍的误差供显示
    // 11-26 近战软拍（?off=bellmeleesoft 关）：重击只看机制拍，软拍上的重击 = 空拍（不判定、不加伤）；翻滚看全部判定拍
    const c = clock.nearestCue(at, kind === 'heavy');
    if (c && Math.abs(c.delta) <= Math.max(clock.period / 2, windowMs / 2000)) {
      const deltaMs = c.delta * 1000;
      const r: JudgeResult = { perfect: Math.abs(deltaMs) <= windowMs / 2 + 1e-6, deltaMs, beatTime: c.time, windowMs, kind };
      if (c.soft) r.soft = true;
      return r;
    }
    const n = clock.nearest(at);
    return { perfect: false, deltaMs: n.delta * 1000, beatTime: n.time, windowMs, kind, empty: true };
  }
  const n = clock.nearest(at);
  const deltaMs = n.delta * 1000;
  return { perfect: Math.abs(deltaMs) <= windowMs / 2 + 1e-6, deltaMs, beatTime: n.time, windowMs, kind };
}

// ---------------------------------------------------------------- 首领登记（当前在打哪个首领的钟）
export interface BellSource {
  key: string;
  clock: BeatClock;
  /** 首领本体（处决窗口 / 爆发作用对象；双子类可给主体） */
  unit: CombatUnit;
  /** 难度（决定窗口）；不填由表现层按当前副本难度补 */
  diff?: BellDifficulty;
  /** 处决窗口回调（脚本首领：自己停机制；BossBrain 首领走 status 即可） */
  onExec?(sec: number): void;
  /** 量化统计 */
  quant: QuantStat;
  engagedAt: number;
}
let seqNo = 0;
const sources: BellSource[] = [];
/** 首领进入战斗时登记（BossBrain / 脚本首领各自调用）；同一个 clock 重复登记只刷新 */
export function bellEngage(s: Omit<BellSource, 'engagedAt'>): BellSource {
  const old = sources.find(x => x.clock === s.clock);
  if (old) { Object.assign(old, s, { engagedAt: ++seqNo }); return old; }
  for (let i = sources.length - 1; i >= 0; i--) if (sources[i].unit === s.unit) sources.splice(i, 1);   // 同一个首领换了大脑（重生 / 重开）：旧钟作废
  const v: BellSource = { ...s, engagedAt: ++seqNo };
  sources.push(v);
  return v;
}
export function bellDisengage(clock: BeatClock | null | undefined) {
  if (!clock) return;
  const i = sources.findIndex(x => x.clock === clock);
  if (i >= 0) sources.splice(i, 1);
}
/** 当前生效的节拍源：最近登记且还活着的首领（单人游戏同时只认一个钟） */
export function bellActive(): BellSource | null {
  for (let i = sources.length - 1; i >= 0; i--) if (!sources[i].unit.alive) sources.splice(i, 1);
  let best: BellSource | null = null;
  for (const s of sources) if (!best || s.engagedAt > best.engagedAt) best = s;
  return best;
}
export function bellSources(): readonly BellSource[] { return sources; }
export function bellClearAll() { sources.length = 0; }

// ---------------------------------------------------------------- 一场首领战的玩家侧状态：判定、回响、爆发、处决
export interface BellListener {
  onBeat?(b: BeatTick, src: BellSource): void;
  onPerfect?(r: JudgeResult, echo: number, src: BellSource): void;
  onMiss?(r: JudgeResult, src: BellSource): void;
  onEchoFull?(src: BellSource): void;
  onBurst?(center: Pos, radius: number, src: BellSource): void;
  onExecStart?(unit: CombatUnit, sec: number): void;
  onExecEnd?(unit: CombatUnit): void;
}
export interface BellStats { empty: number; judged: number; perfect: number; perfectDodge: number; perfectHeavy: number; judgedDodge: number; judgedHeavy: number; echoGained: number; echoFull: number; bursts: number; execSec: number }
export const newBellStats = (): BellStats => ({ empty: 0, judged: 0, perfect: 0, perfectDodge: 0, perfectHeavy: 0, judgedDodge: 0, judgedHeavy: 0, echoGained: 0, echoFull: 0, bursts: 0, execSec: 0 });

export class BellBeatFight {
  echo = 0;
  stats = newBellStats();
  exec: { unit: CombatUnit; left: number } | null = null;
  private lastPerfectBeat = -1e9;
  private lastBeatKey = '';
  constructor(public src: BellSource, public listener: BellListener = {}) {}
  get clock() { return this.src.clock; }
  /** 窗口覆盖（毫秒总宽；训练场「完美窗口」滑条用，游戏里不设 = 按难度） */
  windowOverride: number | null = null;
  get windowMs() { return this.windowOverride ?? windowFor(this.src.diff); }
  get burstReady() { return bellOn('burst') && this.echo >= BELL_RULES.echoMax; }

  /** 每帧：越过的拍点交给表现层；处决窗口倒计时（时钟本身由首领推进） */
  update(dt: number, crossed: BeatTick[]) {
    for (const b of crossed) this.listener.onBeat?.(b, this.src);
    if (this.exec) {
      this.exec.left -= dt; this.stats.execSec += Math.min(dt, Math.max(0, this.exec.left + dt));
      if (this.exec.left <= 0 || !this.exec.unit.alive) { const u = this.exec.unit; this.exec = null; this.listener.onExecEnd?.(u); }
    }
  }

  /** 翻滚 / 重击命中时调用；windowMs 不填 = 按难度；同一拍只算一次完美（防一拍多段技能刷层） */
  judge(kind: PerfectKind, windowMs?: number): JudgeResult | null {
    if (!bellOn('judge')) return null;
    const r = judgeAt(this.clock, this.clock.t, windowMs ?? this.windowMs, kind);
    if (r.empty) { this.stats.empty++; return r; }   // 空拍：不判定（不计完美率，也不算落拍）
    this.stats.judged++; if (kind === 'dodge') this.stats.judgedDodge++; else this.stats.judgedHeavy++;
    if (!r.perfect) { this.listener.onMiss?.(r, this.src); return r; }   // 落拍不惩罚
    if (Math.abs(r.beatTime - this.lastPerfectBeat) < 1e-4 && this.lastBeatKey === kind) { r.dup = true; return r; }
    this.lastPerfectBeat = r.beatTime; this.lastBeatKey = kind;
    this.stats.perfect++; if (kind === 'dodge') this.stats.perfectDodge++; else this.stats.perfectHeavy++;
    if (bellOn('burst') && this.echo < BELL_RULES.echoMax) {
      this.echo++; this.stats.echoGained++;
      if (this.echo >= BELL_RULES.echoMax) { this.stats.echoFull++; this.listener.onEchoFull?.(this.src); }
    }
    this.listener.onPerfect?.(r, this.echo, this.src);
    return r;
  }

  /**
   * 完美重击伤害倍率（无副作用，不计判定 / 不叠层）：现在出手的重击落在窗口内 → 1 + perfectHeavyDmg，否则 1。
   * 表现层 / 模拟在结算这一下伤害前调用，结算后照旧 judge('heavy')（同一帧同一时刻，结果一致）。
   */
  heavyDamageMul(windowMs?: number): number {
    if (!bellOn('judge') || !bellOn('heavy')) return 1;
    return judgeAt(this.clock, this.clock.t, windowMs ?? this.windowMs, 'heavy').perfect ? 1 + BELL_RULES.perfectHeavyDmg : 1;
  }

  /**
   * 钟鸣爆发：消耗满层回响；范围内非免控敌人眩晕 + 打断，首领（当前节拍源）进入处决窗口：
   * 眩晕（BossBrain / EnemyBrain 眩晕时不出招不近战）+ 受伤 +execVuln；脚本首领再走 onExec 停机制
   */
  burst(center: Pos, enemies: Iterable<CombatUnit>): boolean {
    if (!this.burstReady) return false;
    this.echo = 0; this.stats.bursts++;
    const R = BELL_RULES;
    for (const u of enemies) {
      if (!u.alive || u.faction === 'player' || u === this.src.unit) continue;
      const p = u.getPos();
      if (Math.hypot(p.x - center.x, p.z - center.z) > R.burstRadius) continue;
      if (!u.ccImmune) { u.status.add({ key: 'stun', kind: 'stun', remaining: R.burstStun, source: null }); u.onCC?.('stun', 'holy', null); }
      u.onInterrupt?.();
    }
    const b = this.src.unit;
    if (b.alive) {
      b.onInterrupt?.();
      b.status.add({ key: 'bell:exec', kind: 'stun', remaining: R.execSec, source: null });   // 直接加 status：首领免控（ccImmune）只挡技能效果，钟鸣处决例外
      b.status.add({ key: 'vuln:bellexec', kind: 'vuln', remaining: R.execSec, percent: R.execVuln, source: null });
      this.src.onExec?.(R.execSec);
      this.exec = { unit: b, left: R.execSec };
      this.listener.onExecStart?.(b, R.execSec);
    }
    this.listener.onBurst?.(center, R.burstRadius, this.src);
    return true;
  }
}

/** 11-25 提前提示：金环 / 时间轴在判定拍前几拍开始收缩（?off=bellcue2 → 1 拍） */
export const cueLeadBeats = () => bellOn('cue2') ? 2 : 1;

/** 量化等待上限：原节奏（该招冷却）的 15%，最多 3 秒（999 秒冷却的一次性招式不至于等太久）；等满还对不上拍就按原时机出招（记 unaligned） */
export const maxWaitFor = (cooldown: number) => Math.min(3, Math.max(0, cooldown) * BELL_RULES.quantTol);

// 命令行模拟用：环境变量 BELL_OFF=bellbeat（或子开关列表）——浏览器里没有 process，不生效
{ const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env; if (env?.BELL_OFF) bellFlagsFromOff(env.BELL_OFF); }
