// Castwright 联调（cw/trial-runtime 试接分支，2026-11-25）：开发期连 `cw serve <项目>`，编辑器/CLI 改技能 → 游戏热改数值/名字；
// 时间轴里有特效片段（module）的技能施放时，叠加播放 Castwright 特效（原有特效照常播）。
// 两道开关：构建 `node build-web.mjs --cw`（不加时这个文件被 cwlink_off.ts 替换，产物里没有任何 Castwright 代码），
// 运行时网址带 `?cw=1`（可选 `&cwws=ws://127.0.0.1:47615&cwhttp=http://127.0.0.1:47616`）。两者都满足才连接，否则全部是空操作。
import * as THREE from 'three';
import { CastwrightClient } from './vendor/castwright/client.js';
import { createVfxPlayer, type VfxPlayer } from './vendor/castwright/vfx-player.js';
import type { SkillDef, ResolvedSkill } from '../core/types';

type V3 = { x: number; y: number; z: number };
export interface CwHost {
  scene: THREE.Scene;
  camera: THREE.Camera;
  /** 游戏里所有技能定义表（同一个技能对象可能出现在多张表里，按引用去重后原地改） */
  skillTables: () => Record<string, SkillDef>[];
  /** 玩家：脚底坐标 + 朝向（rotation.y，模型面朝 +Z） */
  player: () => { pos: THREE.Vector3; yaw: number } | null;
  /** 以 p 为圆心 r 内的活着的敌人（脚底坐标 + 身高） */
  enemiesNear: (p: V3, r: number) => { pos: V3; h: number }[];
  /** 复用游戏震屏（HitFeel.kick，0–1.2，受设置开关/强度控制） */
  shake: (amount: number) => void;
  /** 复用游戏顿帧（HitFeel，受设置「顿帧」开关控制）：duration 秒内游戏时间 × scale */
  hitStop: (duration: number, scale: number) => void;
  /** 改完数值/名字后刷新（重算装备/天赋后的技能、技能栏） */
  refresh: () => void;
}

const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const CW_ON = q.get('cw') === '1';
const WS = q.get('cwws') || 'ws://127.0.0.1:47615';
const HTTP = q.get('cwhttp') || 'http://127.0.0.1:47616';

let host: CwHost | null = null;
let fx: VfxPlayer | null = null;
let client: CastwrightClient | null = null;
const strings = new Map<string, string>();     // 名字键 → 显示名（strings/<语言>.json）
const raw = new Map<string, any>();            // 技能 id → Castwright 技能文件（最近一次）
let locale = 'zh';
let badge: HTMLDivElement | null = null, flashEl: HTMLDivElement | null = null;

/** 调试/验收：window.__cw */
const dbg = {
  on: false, status: 'off' as string, bundleAt: 0, patches: 0, applied: [] as { at: number; recvAt: number; files: string[]; changed: string[]; ms: number }[],
  updMs: 0, updMax: 0, updN: 0,   // 有特效在播时 fx.update 的 CPU 耗时（毫秒，滑动平均 / 最大 / 帧数）
  casts: 0, lastCast: null as null | { id: string; radius: number; t: number }, errors: [] as string[], version: 0,
};

const STAT_KEYS = ['cooldown', 'range', 'radius', 'castTime', 'cost'] as const;

/** Castwright 技能（文件或导出包里的）→ 原地改游戏技能定义；返回改到的描述 */
function applyAbility(a: any, nameText?: string): string[] {
  if (!host || !a?.id) return [];
  const defs = new Set<SkillDef>();
  for (const t of host.skillTables()) { const d = t?.[a.id]; if (d) defs.add(d); }
  if (!defs.size) return [];
  const out: string[] = [];
  const st = a.stats ?? {};
  const want: Record<string, number> = {};
  const dmg = typeof st.damage === 'number' ? st.damage : st.damage?.unit === 'abs' || st.damage?.unit === undefined ? st.damage?.value : undefined;
  if (typeof dmg === 'number') want.damage = dmg;
  for (const k of STAT_KEYS) if (typeof st[k] === 'number') want[k] = st[k];
  if (typeof st.count === 'number') want.projectileCount = st.count;
  for (const d of defs) {
    const s = d.stats as unknown as Record<string, number>;
    for (const [k, v] of Object.entries(want)) {
      if (!(k in s) && !(k === 'projectileCount' && v !== 1)) continue;   // 游戏没有这一项的不加（导入时缺省值）
      if (s[k] !== v) { out.push(`${a.id}.${k} ${s[k]}→${v}`); s[k] = v; }
    }
    if (nameText && d.name !== nameText) { out.push(`${a.id}.name ${d.name}→${nameText}`); d.name = nameText; }
  }
  return out;
}
const nameOf = (a: any) => (typeof a?.name === 'string' ? (a.name.startsWith('ability.') ? strings.get(a.name) : a.name) : undefined);

async function pullBundle() {
  const r = await fetch(`${HTTP}/bundle.json?locale=${locale}`, { cache: 'no-store' });
  const b = await r.json();
  fx?.load(b);
  // 导出包：strings[语言] 是名字表，abilities[].displayName 是按语言渲染好的名字；数值与游戏一致时不会有改动
  for (const [k, v] of Object.entries((b.strings ?? {})[locale] ?? {})) if (typeof v === 'string') strings.set(k, v);
  const changed: string[] = [];
  for (const a of b.abilities ?? []) { raw.set(a.id, a); changed.push(...applyAbility(a, a.displayName ?? nameOf(a))); }
  dbg.bundleAt = Date.now(); dbg.version = fx?.version ?? 0;
  if (changed.length) { host?.refresh(); log(`同步导出包：${changed.length} 处与游戏不同，已按编辑器改（${changed.slice(0, 4).join('；')}${changed.length > 4 ? '…' : ''}）`); }
  else log(`同步导出包：${(b.abilities ?? []).length} 个技能，与游戏一致`);
}

function onPatch(files: { path: string; json: any }[]) {
  const recvAt = Date.now(), t0 = performance.now();
  dbg.patches++;
  const changed: string[] = [];
  const touched = new Set<string>();
  for (const f of files) {
    const ms = /^strings\/([^/]+)\.json$/.exec(f.path);
    if (ms && ms[1] === locale && f.json) {
      const flat = f.json.entries ?? f.json;   // strings/zh.json：{ schemaVersion, locale, entries: { 键: 文本 } }
      for (const [k, v] of Object.entries(flat)) if (typeof v === 'string') { if (strings.get(k) !== v) { strings.set(k, v); const m = /^ability\.(.+)\.name$/.exec(k); if (m) touched.add(m[1]); } }
    }
    const ma = /^abilities\/([^/]+)\.json$/.exec(f.path);
    if (ma && f.json) { raw.set(f.json.id ?? ma[1], f.json); touched.add(f.json.id ?? ma[1]); }
  }
  for (const id of touched) {
    const a = raw.get(id) ?? { id };
    changed.push(...applyAbility(a, nameOf(a) ?? strings.get(`ability.${id}.name`)));
  }
  const fxr = fx?.applyPatch(files);
  if (changed.length) host?.refresh();
  const rec = { at: Date.now(), recvAt, files: files.map(f => f.path), changed, ms: +(performance.now() - t0).toFixed(2) };
  dbg.applied.push(rec); if (dbg.applied.length > 50) dbg.applied.shift();
  dbg.version = fx?.version ?? 0;
  log(`patch ${rec.files.join(', ')} → ${changed.length ? changed.join('；') : '数值/名字无变化'}${fxr && (fxr.timelines.length || fxr.abilities.length) ? `；特效 v${fx!.version}` : ''}`);
  return [];
}

function log(s: string) {
  console.info('[castwright] ' + s);
  if (badge) { badge.textContent = `CW ${dbg.status} · ${s}`.slice(0, 160); }
}

/** 游戏启动后调用一次（main.ts）。开关关时直接返回 */
export function cwInit(h: CwHost) {
  if (!CW_ON || host) return;
  host = h; dbg.on = true;
  (window as unknown as { __cw: typeof dbg & { fx: () => VfxPlayer | null } }).__cw = Object.assign(dbg, { fx: () => fx });
  badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;max-width:46vw;font:12px/1.4 monospace;color:#d8f5ff;background:rgba(10,20,30,.72);padding:3px 8px;border-radius:4px;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  document.body.appendChild(badge);
  flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;opacity:0;mix-blend-mode:screen';
  document.body.appendChild(flashEl);
  fx = createVfxPlayer({
    scene: h.scene, camera: h.camera, lights: 2,
    getActorPose: (a: any) => (a && a.position ? a : null),
    onError: m => { dbg.errors.push(m); },
    // 顿帧：特效自己按时间重映射冻结（播放器吃真实时间）；游戏角色/怪物交给 HitFeel 冻结同样时长
    onHitStop: e => h.hitStop(e.duration, Math.max(0.02, e.scale)),
    // 震屏：复用游戏的 HitFeel 震屏（受设置开关/强度控制），按偏移幅度折算强度
    onCameraShake: off => { const a = off.length(); if (a > 1e-4) h.shake(Math.min(1, a / 0.32)); },
    onFlash: (s, color) => { if (flashEl) { flashEl.style.background = color; flashEl.style.opacity = String(Math.min(0.5, s * 0.5)); } },
  });
  client = new CastwrightClient({
    url: WS, project: 'anyan', engine: 'web', engineVersion: 'darkrock', runtimeVersion: '0.1.0',
    capabilities: ['patch', 'reload', 'cast', 'telemetry', 'vfx'],
    onStatus: s => { dbg.status = s; log(s === 'open' ? '已连接' : s === 'connecting' ? `连接 ${WS}…` : '已断开（自动重连）'); if (s === 'open') pullBundle().catch(e => { dbg.errors.push(String(e)); log('读取导出包失败：' + e); }); },
    onPatch: files => onPatch(files),
    onReload: () => { pullBundle().catch(e => dbg.errors.push(String(e))); },
    onCast: ({ abilityId }) => { const p = h.player(); if (p) playFx(abilityId, p.pos, p.yaw, undefined); },
  });
  client.connect();
}

/** 每帧（渲染前）调用；用真实时间（特效自己处理顿帧） */
export function cwFrame(rawDt: number) {
  if (!fx) return;
  const t0 = performance.now();
  fx.update(rawDt);
  if (fx.active) { const ms = performance.now() - t0; dbg.updMs = dbg.updMs * 0.9 + ms * 0.1; dbg.updMax = Math.max(dbg.updMax, ms); dbg.updN++; }
}

// 旋风类（sweep≥300 的横斩）刀光：求一个目标点，使弧心落在施法者身上（刀光绕身体转一圈而不是甩向前方）
const PIVOT = new THREE.Vector3(-0.45, 1.3, 0.05), HERO = new THREE.Vector3(-0.6, 1.0, 0.05), UP = new THREE.Vector3(0, 1, 0);
function ringTarget(reach: number, sweepDeg: number, angle: number): THREE.Vector3 {
  const th = Math.PI * sweepDeg / 360 - (sweepDeg * Math.PI / 180) * 0.6;   // slashTrail：th0 = sweep/2，命中在扫过 60% 处
  let F = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
  let T = HERO.clone();
  for (let i = 0; i < 24; i++) {
    const S = new THREE.Vector3().crossVectors(F, UP).normalize();
    T = HERO.clone().addScaledVector(F, reach * Math.cos(th)).addScaledVector(S, reach * Math.sin(th));
    const nf = T.clone().sub(PIVOT).setY(0); if (nf.lengthSq() < 1e-6) break; F = nf.normalize();
  }
  return T;
}

function playFx(abilityId: string, pos: THREE.Vector3, yaw: number, s?: ResolvedSkill) {
  if (!fx || !host || !fx.timelineFor(abilityId)) return null;
  const tl = fx.timelineFor(abilityId);
  const radius = s?.stats.radius ?? undefined;
  // 局部系 → 世界：施法者脚底对齐 STAGE.heroAt，局部 +X = 朝向
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const g = new THREE.Object3D(); g.rotation.y = Math.atan2(-fwd.z, fwd.x); g.updateMatrixWorld(true);
  const toWorld = (l: THREE.Vector3) => l.clone().sub(new THREE.Vector3(-0.6, 0, 0.05)).applyQuaternion(g.quaternion).add(pos);
  // 刀光目标：时间轴里各 slashTrail 片段按 target 序号取点；旋风型（sweep≥300）用求出的环心点，其它用正前方
  const slots: THREE.Vector3[] = [];
  for (const tr of tl.tracks ?? []) for (const c of tr.clips ?? []) if (c.module === 'slashTrail') {
    const i = Math.round(c.params?.target ?? 1), sw = c.params?.sweep ?? 190, reach = c.params?.reach ?? 2.6;
    if (slots[i]) continue;
    slots[i] = sw >= 300 ? ringTarget(reach, sw, i * 0.9) : new THREE.Vector3(1.0, 1.45, 0.05);
  }
  const targets: V3[] = [];
  for (let i = 0; i < slots.length; i++) targets.push(toWorld(slots[i] ?? new THREE.Vector3(1.0, 1.45, 0.05)));
  for (const e of host.enemiesNear(pos, radius ?? 4)) targets.push({ x: e.pos.x, y: e.pos.y + e.h, z: e.pos.z });
  const h = fx.cast(abilityId, { caster: { position: pos, facing: yaw }, origin: { x: pos.x, y: pos.y, z: pos.z }, targets, ...(radius ? { radius } : {}), ...(s ? { element: s.element } : {}) });
  if (h) { dbg.casts++; dbg.lastCast = { id: abilityId, radius: radius ?? -1, t: performance.now() }; }
  return h;
}

/** 技能施放（casting.ts executeSkill 开头）：时间轴有特效片段时叠加播放；开关关或没有时间轴 → 什么都不做 */
export function cwCast(s: ResolvedSkill) {
  if (!fx || !host) return;
  const p = host.player(); if (!p) return;
  playFx(s.baseId, p.pos, p.yaw, s);
}
