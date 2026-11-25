// ========== 技能手感数据读取层（引擎无关，11-25 预留给技能编辑器） ==========
// 技能编辑器（明天出 beta，导出格式未定）会导出每个技能的手感参数；这里先把「读取 + 校验 + 缺字段回退现有值」做好，
// 编辑器格式定了以后只需要改 normalize()（字段名映射），调用方不动。格式草案：docs/技能编辑器导出格式_草案.md（以编辑器实际导出为准）。
// 开关：?off=skillfeel（或 ?off=bellbeat）→ 不读外部表，全部回退现有值（= 原行为）。
// 回退口径（现有值）：
//   硬直 / 顿帧 hitstopMs   ← HitFeel.FEEL_TABLE：普攻 hit 40ms，技能 1~4 heavy 80ms，大招 ultimate 140ms（暴击另走 crit）
//   震屏 shake (0~1)        ← 同上：hit 0 / heavy 0.3 / ultimate 0.55
//   击退 knockback (米)     ← 技能效果里的 knockback.distance，没有 = 0
//   碰撞体 hitbox           ← 技能 shape + stats.radius / range
//   特效 / 音效键 vfx / sfx ← 空（表现层按原逻辑出特效 / 音效）
//   完美窗口 perfectWindowMs ← 空（按难度：普通 200 / 英雄及以上 150，见 core/BellBeat.ts）
//   节拍点 beats (ms)       ← 空（命中即判定）
//   是否重击 heavy           ← 槽位不是普攻（技能 1~4、大招）
import { FEEL_TABLE } from './HitFeel';
import { BELL } from './BellBeat';
import type { ResolvedSkill, Shape, SlotId } from './types';

export type HitboxShape = 'circle' | 'cone' | 'line' | 'box' | 'single' | 'projectile';
export interface SkillHitbox { shape: HitboxShape; radius?: number; angleDeg?: number; length?: number; width?: number; offsetX?: number; offsetZ?: number }
export interface SkillFeelEntry {
  id: string;
  hitstopMs?: number;
  shake?: number;
  knockback?: number;
  hitbox?: SkillHitbox;
  vfx?: string;
  sfx?: string;
  perfectWindowMs?: number;
  beats?: number[];
  heavy?: boolean;
}
/** 解析结果：每个字段都有值，并标出来自外部表还是回退 */
export interface ResolvedFeel {
  id: string; hitstopMs: number; shake: number; knockback: number; hitbox: SkillHitbox; vfx: string | null; sfx: string | null;
  perfectWindowMs: number | null; beats: number[]; heavy: boolean;
  from: Partial<Record<keyof Omit<SkillFeelEntry, 'id'>, 'json' | 'fallback'>>;
}
export interface LoadReport { ok: boolean; count: number; warnings: string[]; format?: string; version?: number }

const num = (v: unknown, lo: number, hi: number): number | undefined => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : undefined;
const str = (v: unknown): string | undefined => typeof v === 'string' && v.trim() ? v.trim() : undefined;
const HB_SHAPES: HitboxShape[] = ['circle', 'cone', 'line', 'box', 'single', 'projectile'];

/** 一条原始记录 → 规范化（兼容几种可能的字段名；单位：毫秒 / 米 / 度；秒值自动换算见草案） */
export function normalizeEntry(raw: Record<string, unknown>, warn: (s: string) => void): SkillFeelEntry | null {
  const id = str(raw.id ?? raw.skillId ?? raw.skill_id);
  if (!id) { warn('缺 id，跳过'); return null; }
  const e: SkillFeelEntry = { id };
  // 硬直：hitstopMs（毫秒）；兼容 hitstop（秒，<5 视为秒）/ hitStop / hitstunMs
  const hs = raw.hitstopMs ?? raw.hitstunMs ?? raw.hitStopMs;
  const hsSec = raw.hitstop ?? raw.hitStop;
  if (hs !== undefined) { const v = num(hs, 0, 1000); if (v === undefined) warn(`${id}.hitstopMs 不是数字`); else e.hitstopMs = v; }
  else if (hsSec !== undefined) { const v = num(hsSec, 0, 1000); if (v !== undefined) e.hitstopMs = v < 5 ? v * 1000 : v; }
  if (raw.shake !== undefined) { const v = num(raw.shake, 0, 1.2); if (v === undefined) warn(`${id}.shake 不是数字`); else e.shake = v; }
  const kb = raw.knockback ?? raw.knockbackM;
  if (kb !== undefined) { const v = num(kb, 0, 30); if (v === undefined) warn(`${id}.knockback 不是数字`); else e.knockback = v; }
  const hb = (raw.hitbox ?? raw.collider) as Record<string, unknown> | undefined;
  if (hb && typeof hb === 'object') {
    const shape = str(hb.shape) as HitboxShape | undefined;
    if (!shape || !HB_SHAPES.includes(shape)) warn(`${id}.hitbox.shape 不认识（${String(hb.shape)}），按回退`);
    else e.hitbox = { shape, radius: num(hb.radius, 0, 60), angleDeg: num(hb.angleDeg ?? hb.angle, 0, 360), length: num(hb.length, 0, 60), width: num(hb.width, 0, 60), offsetX: num(hb.offsetX, -30, 30), offsetZ: num(hb.offsetZ, -30, 30) };
  }
  e.vfx = str(raw.vfx ?? raw.vfxKey); e.sfx = str(raw.sfx ?? raw.sfxKey);
  const pw = raw.perfectWindowMs ?? raw.perfectWindow;
  if (pw !== undefined) { const v = num(pw, 40, 600); if (v === undefined) warn(`${id}.perfectWindowMs 不是数字`); else e.perfectWindowMs = v; }
  const bt = raw.beats ?? raw.hitFrames;
  if (Array.isArray(bt)) e.beats = bt.map(x => num(x, 0, 10000)).filter((x): x is number => x !== undefined).sort((a, b) => a - b);
  if (typeof raw.heavy === 'boolean') e.heavy = raw.heavy;
  return e;
}

export class SkillFeelTable {
  private map = new Map<string, SkillFeelEntry>();
  last: LoadReport = { ok: true, count: 0, warnings: [] };
  get size() { return this.map.size; }
  clear() { this.map.clear(); }
  get(id: string): SkillFeelEntry | undefined { return BELL.skillfeel ? this.map.get(id) : undefined; }

  /** 读一份 JSON（字符串或已解析对象）。接受：{ skills: [...] } / { skills: { id: {...} } } / 直接数组。合并进现有表（同 id 覆盖） */
  load(json: unknown): LoadReport {
    const warnings: string[] = [];
    const warn = (s: string) => { if (warnings.length < 50) warnings.push(s); };
    let doc: unknown = json;
    if (typeof json === 'string') { try { doc = JSON.parse(json); } catch (e) { return this.last = { ok: false, count: 0, warnings: [`JSON 解析失败：${(e as Error).message}`] }; } }
    let list: unknown[] = [];
    const d = doc as Record<string, unknown> | unknown[] | null;
    if (Array.isArray(d)) list = d;
    else if (d && typeof d === 'object') {
      const sk = d.skills;
      if (Array.isArray(sk)) list = sk;
      else if (sk && typeof sk === 'object') list = Object.entries(sk as Record<string, unknown>).map(([id, v]) => ({ id, ...(v as object) }));
      else warn('没有 skills 字段');
    } else warn('不是对象 / 数组');
    let n = 0;
    for (const r of list) {
      if (!r || typeof r !== 'object') { warn('记录不是对象，跳过'); continue; }
      const e = normalizeEntry(r as Record<string, unknown>, warn);
      if (e) { this.map.set(e.id, { ...this.map.get(e.id), ...stripUndef(e) }); n++; }
    }
    const meta = (d && !Array.isArray(d) && typeof d === 'object') ? d as Record<string, unknown> : {};
    return this.last = { ok: n > 0 || list.length === 0, count: n, warnings, format: str(meta.format), version: num(meta.version, 0, 1e6) };
  }

  /** 技能的完整手感：外部表有的字段用外部值，缺的回退现有值 */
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
      perfectWindowMs: pick('perfectWindowMs', null), beats: pick('beats', [])!, heavy: pick('heavy', fb.heavy)!, from,
    };
  }
}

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
const stripUndef = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** 全局一份（表现层 / 模拟共用） */
export const SKILL_FEEL = new SkillFeelTable();
