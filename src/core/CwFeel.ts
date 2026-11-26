// ========== Castwright 打击感执行器（引擎无关，可在命令行测试） ==========
// 读 core/SkillFeel.ts 的段（bundle.vfx.hitFeel.abilities[id]，feel 已合并预设），施放后按命中时刻逐段调用 9 个回调：
//   onHitStop / onShake / onFlash / onKnockback / onReaction / onSlowmo / onBlur / onRumble / onSound（名字与事件字段同 Castwright vfx-player.d.ts HitFeelHooks）。
// 「什么时候、多强、什么形状」来自数据；「怎么执行」由宿主给回调（游戏：src/web/cwlink.ts；训练场：arena/cwarena.ts）。没给的回调计入 missing（宿主决定默认实现）。
// 触发规则（hitfeel.schema.json）：trigger always / firstTarget（逐目标效果只作用于第一个目标）/ crit / kill / lastSegment；target -1 全部、≥0 第几个；
//   slowmo.when always / crit / kill；intensity 乘到震屏 / 闪白 / 击退 / 震动；strength = intensity × 宿主倍率（如节拍完美命中），上限 1.5。
// 节拍（节拍字段 v1，可选）：宿主给 getBeatClock() 时，带 params.beat 的段按「施放对齐拍 + at 拍」换算时刻（align snap / stretch / none，castAlign next / nearest / none），
//   判定点（judge）到达时回调 onBeatCue；不给 getBeatClock → 忽略全部 beat 字段（与没有节拍字段时完全一致）。
import type { CastAlign, CwBeat, CwFeel, CwSegment, SkillFeelTable } from './SkillFeel';

export interface V3 { x: number; y: number; z: number }
export interface HitInfo { crit?: boolean; kill?: boolean }
export interface FeelEventBase {
  abilityId: string; caster: unknown; segment: number; segments: number; time: number;
  crit: boolean; kill: boolean; feel: CwFeel; strength: number; preset: string | null; sound: string;
  targets: unknown[]; point: V3; dir: V3;
  /** 本段的节拍字段（有才给） */
  beat?: CwBeat;
}
export interface FeelTargetEvent extends FeelEventBase { target: unknown; targetIndex: number }
export interface HitStopEv extends FeelEventBase { attacker: number; victim: number; speed: number; curve: CwFeel['hitStop']['curve'] }
export interface ShakeEv extends FeelEventBase { amp: number; freq: number; decay: number; dur: number; falloff: number; shakePreset: string; direction: V3 | null }
export interface FlashEv extends FeelTargetEvent { color: string; strength: number; dur: number }
export interface KnockbackEv extends FeelTargetEvent { distance: number; height: number; dur: number; curve: CwFeel['knockback']['curve']; delay: number; offset: V3 }
export interface ReactionEv extends FeelTargetEvent { reaction: 'flinch' | 'stagger' | 'knockdown'; delay: number }
export interface SlowmoEv extends FeelEventBase { scale: number; dur: number; ease: number; delay: number; when: CwFeel['slowmo']['when'] }
export interface BlurEv extends FeelEventBase { radial: number; chroma: number; dur: number }
export interface RumbleEv extends FeelEventBase { strong: number; weak: number; dur: number }
export interface SoundEv extends FeelEventBase { cue: string }
export interface BeatCueEv { abilityId: string; segment: number; at: number; judge: boolean; tolerance: CwBeat['tolerance']; timeSec: number }
export interface FeelHooks {
  onHitStop?: (e: HitStopEv) => void; onShake?: (e: ShakeEv) => void; onFlash?: (e: FlashEv) => void; onKnockback?: (e: KnockbackEv) => void;
  onReaction?: (e: ReactionEv) => void; onSlowmo?: (e: SlowmoEv) => void; onBlur?: (e: BlurEv) => void; onRumble?: (e: RumbleEv) => void; onSound?: (e: SoundEv) => void;
  /** 节拍字段 v1：判定点到达 */
  onBeatCue?: (e: BeatCueEv) => void;
}
export const HOOK_NAMES = ['onHitStop', 'onShake', 'onFlash', 'onKnockback', 'onReaction', 'onSlowmo', 'onBlur', 'onRumble', 'onSound'] as const;
/** 节拍时钟（节拍字段 v1 运行时约定）：bpm、当前拍内相位 0–1、累计拍数、时钟时间（秒） */
export interface BeatClock { bpm: number; phase: number; beat: number; timeSec: number }

export interface CastOpts {
  caster?: unknown;
  /** 施法者位置（命中点缺省）与目标（每段命中那一帧再取，取当时还活着的） */
  casterPos?: () => V3;
  targets?: () => { actor: unknown; pos: V3 }[];
  /** 命中那一帧按段问：暴击 / 击杀 */
  hit?: (segment: number) => HitInfo | undefined;
  /** 宿主倍率（如节拍完美命中 × bellfeel 倍率），乘到 strength；缺省 1 */
  intensityMul?: (segment: number) => number;
}
interface Pending { seg: CwSegment; at: number; fired: boolean }
export interface FeelCast { id: number; abilityId: string; t: number; segs: Pending[]; opts: CastOpts; segments: number; beatShift: number; stretch: number; done: boolean }

const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const flatDir = (from: V3, to: V3): V3 => { const d = sub(to, from); d.y = 0; const l = Math.hypot(d.x, d.z); return l > 1e-6 ? { x: d.x / l, y: 0, z: d.z / l } : { x: 0, y: 0, z: 1 }; };

/** 节拍换算（纯函数，训练场 / 单元测试共用）：返回各段在施放后的触发时刻（秒）。clock 为 null → 原时刻 */
export function beatTimes(segs: CwSegment[], clock: BeatClock | null, castAlign: CastAlign): { times: number[]; stretch: number; anchorSec: number } {
  const times = segs.map(s => s.time);
  if (!clock || !(clock.bpm > 0) || !segs.some(s => s.beat && s.beat.align !== 'none')) return { times, stretch: 1, anchorSec: 0 };
  const spb = 60 / clock.bpm;
  // 施放对齐拍：next = 之后最近的拍（正在拍上 = 本拍）；nearest = 前后最近；none = 施放时刻本身当 0 拍
  const ph = ((clock.phase % 1) + 1) % 1;
  const anchorSec = castAlign === 'none' ? 0 : castAlign === 'nearest' ? (ph < 0.5 ? -ph * spb : (1 - ph) * spb) : (ph < 1e-6 ? 0 : (1 - ph) * spb);
  let stretch = 1;
  // stretch：第一个 align=stretch 的段决定整段伸缩比例（伸缩该段之前的时间轴），超出 maxStretch 退回 snap
  const first = segs.findIndex(s => s.beat?.align === 'stretch');
  if (first >= 0) {
    const b = segs[first].beat!, want = anchorSec + b.at * spb, orig = segs[first].time;
    const k = orig > 1e-6 ? want / orig : 1;
    if (Math.abs(k - 1) <= b.maxStretch) stretch = k;
  }
  const shift = first >= 0 && stretch !== 1 ? segs[first].time * (stretch - 1) : 0;   // 伸缩段之后的未标拍片段整体顺延同样的量
  for (let i = 0; i < segs.length; i++) {
    const b = segs[i].beat;
    if (first >= 0 && stretch !== 1 && i <= first) times[i] = segs[i].time * stretch;            // stretch：该段及之前整段伸缩
    else if (b && b.align !== 'none') times[i] = anchorSec + b.at * spb;                          // snap（stretch 超出 maxStretch 也退回 snap）
    else times[i] = segs[i].time + (i > first ? shift : 0);
  }
  // 不改变段顺序：后段不早于前段
  for (let i = 1; i < times.length; i++) if (times[i] < times[i - 1]) times[i] = times[i - 1];
  return { times, stretch, anchorSec };
}

/** 时间轴特效要顺延多少秒才与卡拍后的第一段命中对齐（没卡拍 / 提前了 = 0；特效播放器只能整体顺延，逐段吸附的后续段以打击感为准） */
export function vfxDelay(c: FeelCast): number {
  const p = c.segs.find(x => x.seg.beat && x.seg.beat.align !== 'none') ?? null;
  if (!p) return 0;
  if (c.stretch !== 1) return 0;   // stretch：时间轴整体伸缩，特效播放器不支持变速，只对齐起点
  return Math.max(0, p.at - p.seg.time);
}

export class CwFeelRunner {
  casts: FeelCast[] = [];
  private seq = 0;
  /** 本会话哪些回调没接（宿主没给 → 记一次警告） */
  readonly missing = new Set<string>();
  readonly log: { t: number; abilityId: string; segment: number; hooks: string[] }[] = [];
  time = 0;
  constructor(private table: SkillFeelTable, public hooks: FeelHooks, public opts: { getBeatClock?: () => BeatClock | null; enabled?: () => boolean; warn?: (s: string) => void } = {}) {}

  /** 施放：有打击感段才建；返回句柄（没有段 / 关掉 → null） */
  cast(abilityId: string, o: CastOpts = {}): FeelCast | null {
    if (this.opts.enabled && !this.opts.enabled()) return null;
    const segs = this.table.segments(abilityId);
    if (!segs.length) return null;
    const clock = this.opts.getBeatClock?.() ?? null;
    const bt = beatTimes(segs, clock, this.table.castAlign(abilityId));
    const c: FeelCast = { id: ++this.seq, abilityId, t: 0, segments: segs.length, opts: o, segs: segs.map((seg, i) => ({ seg, at: bt.times[i], fired: false })), beatShift: bt.anchorSec, stretch: bt.stretch, done: false };
    this.casts.push(c);
    return c;
  }

  /** 每帧（真实时间秒）；到点的段逐个触发 */
  update(realDt: number) {
    this.time += Math.max(0, realDt);
    for (const c of this.casts) {
      c.t += Math.max(0, realDt);
      for (const p of c.segs) if (!p.fired && c.t >= p.at) { p.fired = true; this.fire(c, p.seg, p.at); }
      c.done = c.segs.every(p => p.fired);
    }
    this.casts = this.casts.filter(c => !c.done);
  }
  stopAll() { this.casts = []; }

  private miss(n: string) { if (!this.missing.has(n)) { this.missing.add(n); this.opts.warn?.(`打击感回调 ${n} 宿主没接，走默认`); } }

  /** 触发一段（也给训练场 / 测试直接调用） */
  fire(c: FeelCast, seg: CwSegment, at = seg.time) {
    const f = seg.feel, o = c.opts, H = this.hooks;
    const info = o.hit?.(seg.segment) ?? {};
    const crit = !!info.crit, kill = !!info.kill;
    const last = seg.segment === c.segments - 1;
    if (f.trigger === 'crit' && !crit) return;
    if (f.trigger === 'kill' && !kill) return;
    if (f.trigger === 'lastSegment' && !last) return;
    const all = o.targets?.() ?? [];
    let tg = f.target >= 0 ? all.slice(f.target, f.target + 1) : all;
    const perTarget = f.trigger === 'firstTarget' ? tg.slice(0, 1) : tg;
    const cp = o.casterPos?.() ?? { x: 0, y: 0, z: 0 };
    const point = tg[0]?.pos ?? cp;
    const dir = flatDir(cp, point);
    const mul = o.intensityMul?.(seg.segment) ?? 1;
    const strength = Math.min(1.5, f.intensity * mul);
    const base: FeelEventBase = { abilityId: c.abilityId, caster: o.caster, segment: seg.segment, segments: c.segments, time: at, crit, kill, feel: f, strength, preset: f.preset, sound: f.sound, targets: tg.map(t => t.actor), point, dir, ...(seg.beat ? { beat: seg.beat } : {}) };
    const fired: string[] = [];
    const call = <E>(name: typeof HOOK_NAMES[number], h: ((e: E) => void) | undefined, e: E) => { fired.push(name); if (h) h(e); else this.miss(name); };
    const hs = f.hitStop;
    if (hs.attacker > 0 || hs.victim > 0) call('onHitStop', H.onHitStop, { ...base, attacker: hs.attacker, victim: hs.victim, speed: hs.speed, curve: hs.curve });
    const sh = f.shake;
    if (sh.amp > 0 && sh.dur > 0) {
      const direction = sh.dir === 'hit' ? dir : sh.dir === 'vertical' ? { x: 0, y: 1, z: 0 } : null;
      call('onShake', H.onShake, { ...base, amp: sh.amp * strength, freq: sh.freq, decay: sh.decay, dur: sh.dur, falloff: 1, shakePreset: sh.preset, direction });
    }
    const victimDelay = hs.victim;
    perTarget.forEach((t, i) => {
      const te = { ...base, target: t.actor, targetIndex: f.target >= 0 ? f.target : i, point: t.pos, dir: flatDir(cp, t.pos) };
      if (f.flash.strength > 0 && f.flash.dur > 0) call('onFlash', H.onFlash, { ...te, color: f.flash.color, strength: Math.min(2, f.flash.strength * strength), dur: f.flash.dur });
      const kb = f.knockback;
      if ((kb.distance > 0 || kb.height > 0) && kb.dur > 0) { const d = kb.distance * strength; call('onKnockback', H.onKnockback, { ...te, distance: d, height: kb.height * strength, dur: kb.dur, curve: kb.curve, delay: victimDelay, offset: { x: te.dir.x * d, y: 0, z: te.dir.z * d } }); }
      if (f.reaction !== 'none') call('onReaction', H.onReaction, { ...te, reaction: f.reaction, delay: victimDelay });
    });
    const sm = f.slowmo;
    if (sm.scale < 1 && sm.dur > 0 && (sm.when === 'always' || (sm.when === 'crit' && crit) || (sm.when === 'kill' && kill))) call('onSlowmo', H.onSlowmo, { ...base, scale: sm.scale, dur: sm.dur, ease: sm.ease, delay: hs.attacker, when: sm.when });
    if ((f.blur.radial > 0 || f.blur.chroma > 0) && f.blur.dur > 0) call('onBlur', H.onBlur, { ...base, radial: f.blur.radial, chroma: f.blur.chroma, dur: f.blur.dur });
    if ((f.rumble.strong > 0 || f.rumble.weak > 0) && f.rumble.dur > 0) call('onRumble', H.onRumble, { ...base, strong: Math.min(1, f.rumble.strong * strength), weak: Math.min(1, f.rumble.weak * strength), dur: f.rumble.dur });
    if (f.sound) call('onSound', H.onSound, { ...base, cue: f.sound });
    if (seg.beat?.judge && this.opts.getBeatClock && H.onBeatCue) H.onBeatCue({ abilityId: c.abilityId, segment: seg.segment, at: seg.beat.at, judge: true, tolerance: seg.beat.tolerance, timeSec: this.opts.getBeatClock()?.timeSec ?? this.time });
    this.log.push({ t: this.time, abilityId: c.abilityId, segment: seg.segment, hooks: fired });
    if (this.log.length > 100) this.log.shift();
  }
}
