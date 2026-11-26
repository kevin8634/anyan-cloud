// ========== 技能手感数据读取层：Castwright 导出规格 v1（引擎无关，可在命令行测试） ==========
// 正式格式：Castwright 技能编辑器 `cw export` 的 bundle.json（format = "castwright.bundle"，formatVersion = 1），字段以规格 schema/ 为准。
// 说明见 docs/Castwright接入说明.md。这里只「读 + 校验 + 规范化」，不执行：
//   - 校验：format / formatVersion 不对 → 拒读（ok:false）；不认识的字段一律忽略（v1 只会新增可选字段）。
//   - 打击感：bundle.vfx.hitFeel.abilities[技能 id] = 按命中时刻排序的段 { segment, time, dur, ref, feel }，feel 已与预设合并。
//     执行（9 个回调：顿帧 / 震屏 / 闪白 / 击退 / 受击反应 / 慢动作 / 模糊 / 手柄震动 / 音效）在 core/CwFeel.ts + 表现层适配（src/web/cwlink.ts）。
//   - 数值：bundle.abilities[].stats 覆盖游戏技能定义（overlayStats：damage(abs)/cooldown/range/radius/castTime/cost/count→projectileCount）。
//   - 节拍（可选，节拍字段 v1）：时间轴片段 params.beat { at, judge, align, maxStretch, tolerance }、时间轴根 castAlign、
//     导出 vfx.hitFeel 段的 beat / vfx.beats.abilities 汇总。缺省 = 不卡拍；不认识的取值按缺省。
//   - 兼容旧拖入：单个时间轴 JSON（timelines/<id>.json）、单个技能 JSON（abilities/<id>.json）、字符串表（strings/<语言>.json）。
//   - 已废弃：11-25 的草案格式（docs/技能编辑器导出格式_草案.md，"darkrock-skillfeel"）只为旧文件保留读取，读到会警告，新数据不要再用。
// 开关：?off=skillfeel（或 ?off=bellbeat）→ get / resolve 不给外部数据，全部回退现有值（= 原行为）；?off=cwfeel → 只关打击感执行（见 CWFEEL）；
//       ?off=cwtol → 节拍 tolerance 不改判定窗口（见 CWTOL / TOLERANCE_MUL）。
import { FEEL_TABLE } from './HitFeel';
import { BELL } from './BellBeat';
import type { ResolvedSkill, Shape, SkillDef, SlotId } from './types';

// ---------------------------------------------------------------- 规格里的类型（只列游戏用到的字段；其余原样保留在 raw 里）
export type HitFeelCurve = 'hold' | 'linear' | 'easeOut';
export type ShakeDir = 'random' | 'hit' | 'vertical' | 'horizontal';
export type FeelTrigger = 'always' | 'firstTarget' | 'crit' | 'kill' | 'lastSegment';
export type Reaction = 'none' | 'flinch' | 'stagger' | 'knockdown';
/** hitfeel.schema.json（合并后：每个字段都有值） */
export interface CwFeel {
  preset: string | null; trigger: FeelTrigger; target: number; intensity: number;
  hitStop: { attacker: number; victim: number; speed: number; curve: HitFeelCurve; bloom: number };
  shake: { preset: 'none' | 'light' | 'mid' | 'heavy'; amp: number; freq: number; decay: number; dur: number; dir: ShakeDir; falloffNear: number; falloffFar: number };
  flash: { color: string; strength: number; dur: number };
  knockback: { distance: number; height: number; dur: number; curve: 'linear' | 'easeOut' | 'easeOutBack' };
  reaction: Reaction;
  slowmo: { scale: number; dur: number; ease: number; when: 'always' | 'crit' | 'kill' };
  blur: { radial: number; chroma: number; dur: number };
  rumble: { strong: number; weak: number; dur: number };
  sound: string;
}
/** 节拍字段 v1：片段 params.beat（缺省 = 不卡拍） */
export interface CwBeat { at: number; judge: boolean; align: 'snap' | 'stretch' | 'none'; maxStretch: number; tolerance: 'tight' | 'normal' | 'loose' }
export type CastAlign = 'next' | 'nearest' | 'none';
/** 一段命中（bundle.vfx.hitFeel.abilities[id][i]） */
export interface CwSegment { segment: number; time: number; dur: number; ref?: string; feel: CwFeel; beat?: CwBeat }
/** vfx.beats.abilities[id][i]：所有带 beat 的片段（任一轨） */
export interface CwBeatMark extends CwBeat { track: string; clip: number }
export interface CwAmount { value: number; unit: 'abs' | 'pctMaxHp' | 'pctAtk' }
export interface CwAbility {
  id: string; name?: string; status?: string; slot?: string; element?: string; tags?: string[]; recipe?: string;
  stats: { damage?: CwAmount; cooldown?: number; cost?: number; castTime?: number; range?: number; radius?: number; count?: number; duration?: number; speed?: number };
  timeline?: string; displayName?: string; description?: string;
  [k: string]: unknown;
}
export interface CwClip { start: number; dur?: number; ref?: string; module?: string; params?: Record<string, unknown> }
export interface CwTimeline { id: string; length: number; tracks: { kind: string; clips: CwClip[] }[]; castAlign?: unknown; [k: string]: unknown }

// ---------------------------------------------------------------- 游戏侧兼容视图（core/BellBeat 判定 / web/bellbeat.ts 用；字段名沿用 11-25 读取层）
export type HitboxShape = 'circle' | 'cone' | 'line' | 'box' | 'single' | 'projectile';
export interface SkillHitbox { shape: HitboxShape; radius?: number; angleDeg?: number; length?: number; width?: number; offsetX?: number; offsetZ?: number }
export interface SkillFeelEntry {
  id: string;
  /** 顿帧毫秒：只在「没有打击感执行器」时由第一段 hitFeel 退化给出（有执行器时由 CwFeel 分段执行，这里不给，避免重复顿帧） */
  hitstopMs?: number;
  shake?: number;
  /** @deprecated 草案字段（击退改由 hitFeel.knockback 逐段执行） */
  knockback?: number;
  /** @deprecated 草案字段（规格没有碰撞体） */
  hitbox?: SkillHitbox;
  /** @deprecated 草案字段 */ vfx?: string;
  /** @deprecated 草案字段（音效改由 hitFeel.sound） */ sfx?: string;
  /** @deprecated 草案字段（规格不定窗口；Castwright 用节拍 tolerance 乘难度窗口，见 windowMul） */
  perfectWindowMs?: number;
  /**
   * 11-26 合并后：判定窗口倍率 = 技能第一个 judge 段的 beat.tolerance（tight ×0.75 / normal ×1 / loose ×1.25，TOLERANCE_MUL），
   * 乘在难度窗口（或训练场滑条覆盖值）上；只看 judge 段（非判定段的 tolerance 不管）；没有 judge 段 / ?off=cwtol → 不给（×1）
   */
  windowMul?: number;
  /** @deprecated 草案字段（节拍改由 params.beat） */
  beats?: number[];
  /** 是否送完美判定：Castwright 数据里有带 beat.judge 的段 → judge 为准；没有 beat 字段 → 不给（按槽位回退） */
  heavy?: boolean;
}
export interface ResolvedFeel {
  id: string; hitstopMs: number; shake: number; knockback: number; hitbox: SkillHitbox; vfx: string | null; sfx: string | null;
  perfectWindowMs: number | null; beats: number[]; heavy: boolean;
  /** 判定窗口倍率（1 = 不变；见 SkillFeelEntry.windowMul） */
  windowMul: number;
  from: Partial<Record<keyof Omit<SkillFeelEntry, 'id'>, 'json' | 'fallback'>>;
}
export interface LoadReport { ok: boolean; count: number; warnings: string[]; format?: string; version?: number; kind?: 'bundle' | 'timeline' | 'ability' | 'strings' | 'draft' }

// ---------------------------------------------------------------- 开关 ?off=cwfeel
/**
 * ?off=cwfeel（网址 ?off= / localStorage darkrock_cine_off / 命令行环境变量 BELL_OFF 里含 cwfeel）：不执行 Castwright 打击感——
 * 分段执行器（core/CwFeel.ts）不跑，get() 也不退化给顿帧 / 震屏；数值 / 名字 / 特效 / 节拍判定标记照旧。
 */
export const CWFEEL = { on: true };
/**
 * 11-26 ?off=cwtol（同上三处）：Castwright 节拍字段 tolerance 不驱动判定窗口（judge 段照旧送完美判定，窗口 = 难度窗口，= 合并前行为）。
 * 开着时：技能第一个 judge 段的 tolerance → 窗口 × TOLERANCE_MUL（只对有 Castwright judge 段的技能；其它技能 / 翻滚 / 无数据不变）。
 */
export const CWTOL = { on: true };
export const TOLERANCE_MUL: Record<CwBeat['tolerance'], number> = { tight: 0.75, normal: 1, loose: 1.25 };
{
  let off = '';
  try { off += typeof location !== 'undefined' ? new URLSearchParams(location.search).get('off') ?? '' : ''; } catch { /* 无 location */ }
  try { off += ',' + (typeof localStorage !== 'undefined' ? localStorage.getItem('darkrock_cine_off') ?? '' : ''); } catch { /* 无 localStorage */ }
  off += ',' + ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.BELL_OFF ?? '');
  const offs = off.split(',').map(x => x.trim().toLowerCase());
  if (offs.includes('cwfeel')) CWFEEL.on = false;
  if (offs.includes('cwtol')) CWTOL.on = false;
}
/**
 * 送完美判定用的窗口（毫秒）：草案 perfectWindowMs > tolerance 倍率 × baseMs（难度窗口 / 训练场覆盖值）。
 * 返回 undefined = 不改（fight.judge / heavyDamageMul 用自己的难度窗口，与合并前逐字节一致）。
 */
export function judgeWindowOf(f: Pick<ResolvedFeel, 'perfectWindowMs' | 'windowMul'>, baseMs: number): number | undefined {
  if (f.perfectWindowMs !== null && f.perfectWindowMs !== undefined) return f.perfectWindowMs;
  return f.windowMul !== 1 ? Math.round(baseMs * f.windowMul) : undefined;
}

// ---------------------------------------------------------------- 小工具
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOr = (v: unknown, d: number, lo = -Infinity, hi = Infinity) => (fin(v) ? Math.min(hi, Math.max(lo, v)) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (typeof v === 'string' && (list as readonly string[]).includes(v) ? v as T : d);
const str = (v: unknown): string | undefined => typeof v === 'string' && v.trim() ? v.trim() : undefined;
const tlIdOf = (ref: unknown) => (typeof ref === 'string' ? ref.replace(/^timeline\./, '') : undefined);

/** 震屏档位（hitfeel.schema.json shake.preset 说明）：amp 米 / dur 秒，amp/dur 未写时按档位 */
export const SHAKE_PRESETS = { none: { amp: 0, dur: 0 }, light: { amp: 0.12, dur: 0.25 }, mid: { amp: 0.17, dur: 0.28 }, heavy: { amp: 0.32, dur: 0.45 } } as const;
/** 内置缺省（规格：未写的取预设，再取内置缺省 = 全关）；schema 里写明了缺省值的照抄（speed 0.03、bloom 0.08、freq 1、decay 5、falloff 10/30、intensity 1、target -1） */
export function defaultFeel(): CwFeel {
  return {
    preset: null, trigger: 'always', target: -1, intensity: 1,
    hitStop: { attacker: 0, victim: 0, speed: 0.03, curve: 'hold', bloom: 0.08 },
    shake: { preset: 'none', amp: 0, freq: 1, decay: 5, dur: 0, dir: 'random', falloffNear: 10, falloffFar: 30 },
    flash: { color: '#ffffff', strength: 0, dur: 0 },
    knockback: { distance: 0, height: 0, dur: 0, curve: 'easeOut' },
    reaction: 'none',
    slowmo: { scale: 1, dur: 0, ease: 0, when: 'always' },
    blur: { radial: 0, chroma: 0, dur: 0 },
    rumble: { strong: 0, weak: 0, dur: 0 },
    sound: '',
  };
}
/** hitfeel params（可能不全）叠到 base 上；越界夹到 schema 范围；不认识的字段 / 取值忽略 */
export function mergeFeel(base: CwFeel, p: unknown): CwFeel {
  const f: CwFeel = JSON.parse(JSON.stringify(base));
  if (!isObj(p)) return f;
  if (typeof p.preset === 'string') f.preset = p.preset;
  f.trigger = oneOf(p.trigger, ['always', 'firstTarget', 'crit', 'kill', 'lastSegment'] as const, f.trigger);
  if (fin(p.target) && p.target >= -1) f.target = Math.floor(p.target);
  f.intensity = numOr(p.intensity, f.intensity, 0, 2);
  const h = p.hitStop;
  if (isObj(h)) Object.assign(f.hitStop, { attacker: numOr(h.attacker, f.hitStop.attacker, 0, 0.25), victim: numOr(h.victim, f.hitStop.victim, 0, 0.25), speed: numOr(h.speed, f.hitStop.speed, 0, 1), curve: oneOf(h.curve, ['hold', 'linear', 'easeOut'] as const, f.hitStop.curve), bloom: numOr(h.bloom, f.hitStop.bloom, 0, 1) });
  const s = p.shake;
  if (isObj(s)) {
    const pre = oneOf(s.preset, ['none', 'light', 'mid', 'heavy'] as const, f.shake.preset);
    const P = SHAKE_PRESETS[pre];
    const presetChanged = pre !== f.shake.preset;
    Object.assign(f.shake, {
      preset: pre, amp: numOr(s.amp, presetChanged ? P.amp : f.shake.amp, 0, 2), dur: numOr(s.dur, presetChanged ? P.dur : f.shake.dur, 0, 3),
      freq: numOr(s.freq, f.shake.freq, 0, 5), decay: numOr(s.decay, f.shake.decay, 0, 20), dir: oneOf(s.dir, ['random', 'hit', 'vertical', 'horizontal'] as const, f.shake.dir),
      falloffNear: numOr(s.falloffNear, f.shake.falloffNear, 0), falloffFar: numOr(s.falloffFar, f.shake.falloffFar, 0),
    });
  }
  const fl = p.flash;
  if (isObj(fl)) Object.assign(f.flash, { color: typeof fl.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(fl.color) ? fl.color : f.flash.color, strength: numOr(fl.strength, f.flash.strength, 0, 2), dur: numOr(fl.dur, f.flash.dur, 0, 2) });
  const k = p.knockback;
  if (isObj(k)) Object.assign(f.knockback, { distance: numOr(k.distance, f.knockback.distance, 0), height: numOr(k.height, f.knockback.height, 0), dur: numOr(k.dur, f.knockback.dur, 0), curve: oneOf(k.curve, ['linear', 'easeOut', 'easeOutBack'] as const, f.knockback.curve) });
  f.reaction = oneOf(p.reaction, ['none', 'flinch', 'stagger', 'knockdown'] as const, f.reaction);
  const sm = p.slowmo;
  if (isObj(sm)) Object.assign(f.slowmo, { scale: numOr(sm.scale, f.slowmo.scale, 0, 1), dur: numOr(sm.dur, f.slowmo.dur, 0), ease: numOr(sm.ease, f.slowmo.ease, 0), when: oneOf(sm.when, ['always', 'crit', 'kill'] as const, f.slowmo.when) });
  const b = p.blur;
  if (isObj(b)) Object.assign(f.blur, { radial: numOr(b.radial, f.blur.radial, 0, 1), chroma: numOr(b.chroma, f.blur.chroma, 0, 1), dur: numOr(b.dur, f.blur.dur, 0) });
  const r = p.rumble;
  if (isObj(r)) Object.assign(f.rumble, { strong: numOr(r.strong, f.rumble.strong, 0, 1), weak: numOr(r.weak, f.rumble.weak, 0, 1), dur: numOr(r.dur, f.rumble.dur, 0) });
  if (typeof p.sound === 'string') f.sound = p.sound;
  return f;
}
/** 节拍字段 v1：不是对象 / 没有数字 at → 视为没有（不卡拍）；其余字段不认识的取值按缺省 */
export function normalizeBeat(raw: unknown): CwBeat | undefined {
  if (!isObj(raw) || !fin(raw.at) || raw.at < 0) return undefined;
  return {
    at: raw.at, judge: raw.judge === true,
    align: oneOf(raw.align, ['snap', 'stretch', 'none'] as const, 'snap'),
    maxStretch: numOr(raw.maxStretch, 0.15, 0, 0.5),
    tolerance: oneOf(raw.tolerance, ['tight', 'normal', 'loose'] as const, 'normal'),
  };
}
export const castAlignOf = (tl: { castAlign?: unknown } | null | undefined): CastAlign => oneOf(tl?.castAlign, ['next', 'nearest', 'none'] as const, 'next');

/** 时间轴 → 打击感段（hit 轨 module=hitFeel 的片段，按起点排序；预设从 presets 取，没有就只用片段里写了的字段） */
export function segmentsFromTimeline(tl: CwTimeline, presets: Record<string, unknown>, warn: (s: string) => void): CwSegment[] {
  const clips: CwClip[] = [];
  for (const tr of tl.tracks ?? []) if (tr?.kind === 'hit') for (const c of tr.clips ?? []) if (c?.module === 'hitFeel' && fin(c.start)) clips.push(c);
  clips.sort((a, b) => a.start - b.start);
  return clips.map((c, i) => {
    const p = isObj(c.params) ? c.params : {};
    let base = defaultFeel();
    if (typeof p.preset === 'string') {
      if (isObj(presets[p.preset])) base = mergeFeel(base, presets[p.preset]);
      else warn(`${tl.id} 第 ${i} 段：预设 ${p.preset} 不在导出包 presets 里（单独拖入的时间轴不带预设），只用片段里写了的字段`);
    }
    const seg: CwSegment = { segment: i, time: c.start, dur: numOr(c.dur, 0, 0), ...(c.ref ? { ref: c.ref } : {}), feel: mergeFeel(base, p) };
    const bt = normalizeBeat(p.beat); if (bt) seg.beat = bt;
    return seg;
  });
}
/** 时间轴 → 所有带 beat 的片段（vfx.beats.abilities 的同一形状；导出包里有就以导出包为准） */
export function beatMarksFromTimeline(tl: CwTimeline): CwBeatMark[] {
  const out: CwBeatMark[] = [];
  for (const tr of tl.tracks ?? []) (tr?.clips ?? []).forEach((c, i) => { const b = normalizeBeat(isObj(c?.params) ? c.params!.beat : undefined); if (b) out.push({ track: String(tr.kind), clip: i, ...b }); });
  return out.sort((a, b) => a.at - b.at);
}

/** Castwright 技能 stats → 原地改游戏技能定义（同一对象多处引用一次改全）；返回「id.字段 旧→新」。游戏没有的项不加 */
export function overlayStats(def: SkillDef, a: Pick<CwAbility, 'id' | 'stats'>, warn?: (s: string) => void): string[] {
  const st = a.stats ?? {};
  const want: Partial<Record<keyof SkillDef['stats'], number>> = {};
  if (st.damage) { if (st.damage.unit === 'abs' && fin(st.damage.value)) want.damage = st.damage.value; else warn?.(`${a.id}.damage 单位 ${st.damage.unit} 游戏不认（游戏基础伤害是绝对值），不覆盖`); }
  for (const k of ['cooldown', 'range', 'radius', 'castTime', 'cost'] as const) if (fin(st[k])) want[k] = st[k];
  if (fin(st.count)) want.projectileCount = st.count;
  const s = def.stats as Record<string, number>, out: string[] = [];
  for (const [k, v] of Object.entries(want) as [string, number][]) {
    if (!(k in s) && !(k === 'projectileCount' && v !== 1)) continue;
    if (s[k] !== v) { out.push(`${a.id}.${k} ${s[k]}→${v}`); s[k] = v; }
  }
  return out;
}

// ---------------------------------------------------------------- 表
export class SkillFeelTable {
  private abilities = new Map<string, CwAbility>();
  private timelines = new Map<string, CwTimeline>();
  private programs = new Map<string, string>();            // 技能 id → 时间轴 id
  private segs = new Map<string, CwSegment[]>();            // 技能 id → 段（导出包给的，或从时间轴算的）
  private marks = new Map<string, CwBeatMark[]>();
  private presets: Record<string, unknown> = {};
  /** 语言 → 键 → 文本 */
  readonly strings = new Map<string, Map<string, string>>();
  private draft = new Map<string, SkillFeelEntry>();       // @deprecated 草案格式
  /** 最近一次读到的导出包（原样，给特效播放器 load） */
  bundle: Record<string, unknown> | null = null;
  locale = 'zh';
  /**
   * 有没有打击感执行器（core/CwFeel.ts 的 CwFeelRunner 被表现层接上且 ?off=cwfeel 没关）：
   * 有 → get() 不给 hitstopMs / shake（分段由执行器做）；没有 → 由第一段 hitFeel 退化成一次顿帧 + 震屏（不丢手感）
   */
  executor = false;
  last: LoadReport = { ok: true, count: 0, warnings: [] };
  version = 0;

  get size() { return this.abilities.size + this.segs.size + this.draft.size; }
  clear() { this.abilities.clear(); this.timelines.clear(); this.programs.clear(); this.segs.clear(); this.marks.clear(); this.presets = {}; this.strings.clear(); this.draft.clear(); this.bundle = null; this.version++; }
  ability(id: string) { return this.abilities.get(id); }
  abilityIds() { return [...new Set([...this.abilities.keys(), ...this.segs.keys()])]; }
  timelineFor(id: string): CwTimeline | undefined { return this.timelines.get(this.programs.get(id) ?? tlIdOf(this.abilities.get(id)?.timeline) ?? id); }
  /** 打击感段（按命中时刻排序）；?off=skillfeel 时为空 */
  segments(id: string): CwSegment[] { return BELL.skillfeel ? this.segs.get(id) ?? [] : []; }
  beatMarks(id: string): CwBeatMark[] { return BELL.skillfeel ? this.marks.get(id) ?? [] : []; }
  castAlign(id: string): CastAlign { return castAlignOf(this.timelineFor(id)); }
  /** 显示名：bundle displayName（按导出语言渲染好的）→ strings[locale][name 键] */
  displayName(id: string): string | undefined {
    const a = this.abilities.get(id);
    const key = a?.name ?? `ability.${id}.name`;
    return this.strings.get(this.locale)?.get(key) ?? (typeof a?.displayName === 'string' ? a.displayName : undefined);
  }

  /** 读一份 JSON（字符串或已解析对象）：导出包 / 单个时间轴 / 单个技能 / 字符串表 / （已废弃）草案。同 id 后读覆盖先读 */
  load(json: unknown): LoadReport {
    const warnings: string[] = [];
    const warn = (s: string) => { if (warnings.length < 50) warnings.push(s); };
    let d: unknown = json;
    if (typeof json === 'string') { try { d = JSON.parse(json); } catch (e) { return this.last = { ok: false, count: 0, warnings: [`JSON 解析失败：${(e as Error).message}`] }; } }
    let r: LoadReport;
    if (isObj(d) && ('format' in d || 'formatVersion' in d) && !('skills' in d)) r = this.loadBundle(d, warn);
    else if (isObj(d) && Array.isArray(d.tracks) && typeof d.id === 'string') r = this.loadTimeline(d as unknown as CwTimeline, warn);
    else if (isObj(d) && isObj(d.stats) && typeof d.id === 'string') r = this.loadAbility(d as unknown as CwAbility, warn);
    else if (isObj(d) && isObj(d.entries) && typeof d.locale === 'string') r = this.loadStrings(d.locale, d.entries, warn);
    else r = this.loadDraft(d, warn);
    r.warnings = warnings;
    this.version++;
    return this.last = r;
  }

  private loadBundle(b: Record<string, unknown>, warn: (s: string) => void): LoadReport {
    const format = str(b.format), version = fin(b.formatVersion) ? b.formatVersion : undefined;
    if (format !== 'castwright.bundle' || version !== 1) { warn(`不是 Castwright 导出包 v1（format=${String(b.format)}，formatVersion=${String(b.formatVersion)}），拒读`); return { ok: false, count: 0, warnings: [], format, version, kind: 'bundle' }; }
    for (const k of ['abilities', 'timelines', 'strings'] as const) if (!(k in b)) warn(`导出包缺必有字段 ${k}`);
    this.bundle = b;
    if (typeof b.locale === 'string') this.locale = b.locale;
    let n = 0;
    for (const a of Array.isArray(b.abilities) ? b.abilities : []) if (isObj(a) && typeof a.id === 'string') { this.abilities.set(a.id, { ...a, stats: isObj(a.stats) ? a.stats : {} } as CwAbility); n++; }
    for (const t of Array.isArray(b.timelines) ? b.timelines : []) if (isObj(t) && typeof t.id === 'string') this.timelines.set(t.id, t as unknown as CwTimeline);
    if (isObj(b.strings)) for (const [loc, tab] of Object.entries(b.strings)) if (isObj(tab)) this.loadStrings(loc, tab, warn);
    const vfx = isObj(b.vfx) ? b.vfx : {};
    if (isObj(vfx.programs)) for (const [id, tl] of Object.entries(vfx.programs)) if (typeof tl === 'string') this.programs.set(id, tl);
    for (const a of this.abilities.values()) { const tl = tlIdOf(a.timeline); if (tl && !this.programs.has(a.id) && this.timelines.has(tl)) this.programs.set(a.id, tl); }
    const hf = isObj(vfx.hitFeel) ? vfx.hitFeel : null;
    this.presets = hf && isObj(hf.presets) ? hf.presets : {};
    const given = hf && isObj(hf.abilities) ? hf.abilities : null;
    // 打击感：导出包给了就读导出包（feel 已合并预设），没给就从时间轴算（同一规则）
    const ids = new Set<string>([...this.abilities.keys(), ...(given ? Object.keys(given) : [])]);
    for (const id of ids) {
      const list = given?.[id];
      if (Array.isArray(list)) {
        const segs = list.filter(isObj).filter(s => fin(s.time)).map((s, i): CwSegment => {
          const seg: CwSegment = { segment: fin(s.segment) ? s.segment : i, time: s.time as number, dur: numOr(s.dur, 0, 0), ...(typeof s.ref === 'string' ? { ref: s.ref } : {}), feel: mergeFeel(defaultFeel(), s.feel) };
          const bt = normalizeBeat(s.beat); if (bt) seg.beat = bt;
          return seg;
        }).sort((a, b) => a.time - b.time);
        this.segs.set(id, segs);
      } else { const tl = this.timelineFor(id); if (tl) this.segs.set(id, segmentsFromTimeline(tl, this.presets, warn)); }
    }
    const bt = isObj(vfx.beats) && isObj(vfx.beats.abilities) ? vfx.beats.abilities : null;
    for (const id of ids) {
      const list = bt?.[id];
      if (Array.isArray(list)) this.marks.set(id, list.filter(isObj).map(m => ({ track: String(m.track ?? ''), clip: numOr(m.clip, 0), ...normalizeBeat(m) })).filter((m): m is CwBeatMark => fin((m as CwBeatMark).at)).sort((a, b) => a.at - b.at));
      else { const tl = this.timelineFor(id); if (tl) this.marks.set(id, beatMarksFromTimeline(tl)); }
    }
    return { ok: true, count: n, warnings: [], format, version, kind: 'bundle' };
  }

  /** 兼容旧拖入：单个时间轴（技能 id 按 vfx.programs 反查，找不到就当同名技能） */
  private loadTimeline(t: CwTimeline, warn: (s: string) => void): LoadReport {
    if (!fin(t.length)) warn(`${t.id}：缺 length`);
    this.timelines.set(t.id, t);
    const owners = [...this.programs.entries()].filter(([, tl]) => tl === t.id).map(([id]) => id);
    for (const a of this.abilities.values()) if (tlIdOf(a.timeline) === t.id && !owners.includes(a.id)) owners.push(a.id);
    if (!owners.length) { owners.push(t.id); this.programs.set(t.id, t.id); }
    const segs = segmentsFromTimeline(t, this.presets, warn);
    for (const id of owners) { this.segs.set(id, segs); this.marks.set(id, beatMarksFromTimeline(t)); }
    return { ok: true, count: owners.length, warnings: [], kind: 'timeline' };
  }
  /** 兼容旧拖入：单个技能文件 */
  private loadAbility(a: CwAbility, _warn: (s: string) => void): LoadReport {
    this.abilities.set(a.id, a);
    const tl = tlIdOf(a.timeline);
    if (tl) { this.programs.set(a.id, tl); const t = this.timelines.get(tl); if (t) { this.segs.set(a.id, segmentsFromTimeline(t, this.presets, _warn)); this.marks.set(a.id, beatMarksFromTimeline(t)); } }
    return { ok: true, count: 1, warnings: [], kind: 'ability' };
  }
  /** strings/<语言>.json 的 entries，或导出包 strings[语言] */
  loadStrings(locale: string, entries: Record<string, unknown>, _warn?: (s: string) => void): LoadReport {
    let m = this.strings.get(locale); if (!m) this.strings.set(locale, m = new Map());
    let n = 0; for (const [k, v] of Object.entries(entries)) if (typeof v === 'string') { m.set(k, v); n++; }
    return { ok: true, count: n, warnings: [], kind: 'strings' };
  }
  /** @deprecated 11-25 草案格式（"darkrock-skillfeel"）：只为旧文件保留，读到会警告 */
  private loadDraft(d: unknown, warn: (s: string) => void): LoadReport {
    let list: unknown[] = [];
    if (Array.isArray(d)) list = d;
    else if (isObj(d)) { const sk = d.skills; if (Array.isArray(sk)) list = sk; else if (isObj(sk)) list = Object.entries(sk).map(([id, v]) => ({ id, ...(v as object) })); else { warn('不认识的 JSON：既不是 Castwright 导出包 / 时间轴 / 技能 / 字符串表，也不是旧草案'); return { ok: false, count: 0, warnings: [] }; } }
    else { warn('不是对象 / 数组'); return { ok: false, count: 0, warnings: [] }; }
    warn('已废弃：这是 11-25 草案格式（darkrock-skillfeel），请改用 Castwright 导出包 bundle.json（docs/Castwright接入说明.md）');
    let n = 0;
    for (const r of list) {
      if (!isObj(r)) continue;
      const id = str(r.id ?? r.skillId ?? r.skill_id); if (!id) { warn('缺 id，跳过'); continue; }
      const e: SkillFeelEntry = { id };
      const hs = r.hitstopMs ?? r.hitstunMs ?? r.hitStopMs, hsSec = r.hitstop ?? r.hitStop;
      if (fin(hs)) e.hitstopMs = Math.min(1000, Math.max(0, hs)); else if (fin(hsSec)) e.hitstopMs = hsSec < 5 ? hsSec * 1000 : hsSec;
      if (fin(r.shake)) e.shake = Math.min(1.2, Math.max(0, r.shake));
      const kb = r.knockback ?? r.knockbackM; if (fin(kb)) e.knockback = Math.min(30, Math.max(0, kb));
      const pw = r.perfectWindowMs ?? r.perfectWindow; if (fin(pw)) e.perfectWindowMs = Math.min(600, Math.max(40, pw));
      if (typeof r.heavy === 'boolean') e.heavy = r.heavy;
      this.draft.set(id, { ...this.draft.get(id), ...e }); n++;
    }
    return { ok: n > 0 || list.length === 0, count: n, warnings: [], format: isObj(d) ? str(d.format) : undefined, kind: 'draft' };
  }

  /** 游戏侧兼容视图（web/bellbeat.ts：顿帧 / 震屏退化、送不送完美判定）。?off=skillfeel → undefined */
  get(id: string): SkillFeelEntry | undefined {
    if (!BELL.skillfeel) return undefined;
    const segs = this.segs.get(id);
    if (!segs) return this.draft.get(id);
    const e: SkillFeelEntry = { id };
    const judged = segs.filter(s => s.beat);
    if (judged.length) e.heavy = judged.some(s => s.beat!.judge);
    // 11-26 tolerance → 判定窗口倍率：只认 judge 段（按命中时刻第一个；多个 judge 段 tolerance 不同时以第一个为准）
    const jt = segs.find(s => s.beat?.judge)?.beat!.tolerance;
    if (jt && CWTOL.on) e.windowMul = TOLERANCE_MUL[jt] ?? 1;
    if (!this.executor && CWFEEL.on && segs.length) { const f = segs[0].feel; e.hitstopMs = Math.round(f.hitStop.attacker * 1000); e.shake = shakeToGame(f.shake.amp * f.intensity); }
    return e;
  }

  /** 技能的完整手感：外部数据有的字段用外部值，缺的回退现有值 */
  resolve(skill: Pick<ResolvedSkill, 'baseId' | 'slot' | 'shape' | 'stats' | 'effects'>): ResolvedFeel {
    const j = this.get(skill.baseId);
    const fb = fallbackFeel(skill);
    const from: ResolvedFeel['from'] = {};
    const pick = <K extends keyof Omit<SkillFeelEntry, 'id'>>(k: K, fbv: NonNullable<SkillFeelEntry[K]> | null) => {
      const v = j?.[k];
      if (v !== undefined && v !== null) { from[k] = 'json'; return v as NonNullable<SkillFeelEntry[K]>; }
      from[k] = 'fallback'; return fbv;
    };
    return {
      id: skill.baseId,
      hitstopMs: pick('hitstopMs', fb.hitstopMs)!, shake: pick('shake', fb.shake)!, knockback: pick('knockback', fb.knockback)!,
      hitbox: pick('hitbox', fb.hitbox)!, vfx: pick('vfx', null), sfx: pick('sfx', null),
      perfectWindowMs: pick('perfectWindowMs', null), beats: pick('beats', [])!, heavy: pick('heavy', fb.heavy)!, windowMul: pick('windowMul', 1)!, from,
    };
  }

  /** stats 覆盖游戏技能定义（表里所有 Castwright 技能；同一对象多张表只改一次）。返回改动描述 */
  applyStats(tables: Record<string, SkillDef>[], only?: Iterable<string>, warn?: (s: string) => void): string[] {
    const out: string[] = [];
    const ids = only ? [...only] : [...this.abilities.keys()];
    for (const id of ids) {
      const a = this.abilities.get(id); if (!a) continue;
      const defs = new Set<SkillDef>(); for (const t of tables) { const d = t?.[id]; if (d) defs.add(d); }
      const name = this.displayName(id);
      for (const d of defs) {
        out.push(...overlayStats(d, a, warn));
        if (name && d.name !== name) { out.push(`${id}.name ${d.name}→${name}`); d.name = name; }
      }
    }
    return out;
  }
}

/** Castwright 震屏振幅（米）→ 游戏 HitFeel 震屏强度（0–1.2）：重击档 0.32 m ≈ 游戏重击 0.3 */
export const shakeToGame = (ampM: number) => Math.min(1.2, Math.max(0, ampM) * (FEEL_TABLE.heavy.shake / SHAKE_PRESETS.heavy.amp));

/** 现有值（没有外部表时的行为） */
export function fallbackFeel(skill: Pick<ResolvedSkill, 'slot' | 'shape' | 'stats' | 'effects'>) {
  const ev = skill.slot === 'ultimate' ? 'ultimate' : skill.slot === 'basic' ? 'hit' : 'heavy';
  const f = FEEL_TABLE[ev];
  const kb = skill.effects.find(e => e.type === 'knockback') as { distance: number } | undefined;
  return { hitstopMs: Math.round(f.stop * 1000), shake: f.shake, knockback: kb?.distance ?? 0, hitbox: hitboxOf(skill.shape, skill.stats.radius, skill.stats.range), heavy: isHeavySlot(skill.slot) };
}
export const isHeavySlot = (slot: SlotId) => slot !== 'basic';
function hitboxOf(shape: Shape, radius: number, range: number): SkillHitbox {
  switch (shape) {
    case 'circle': return { shape: 'circle', radius };
    case 'cone': return { shape: 'cone', radius: range || radius, angleDeg: radius > 0 && radius <= 360 && !range ? radius : 90 };
    case 'line': case 'dash': return { shape: 'line', length: range || radius, width: 1.5 };
    case 'projectile': return { shape: 'projectile', length: range, radius: 0.5 };
    default: return { shape: 'single', length: range };
  }
}

/** 全局一份（表现层 / 模拟 / 训练场共用） */
export const SKILL_FEEL = new SkillFeelTable();
