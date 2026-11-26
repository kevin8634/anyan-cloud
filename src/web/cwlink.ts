// Castwright 联调（wip/castwright）：开发期连本机 `cw serve <项目>`，编辑器 / CLI 改技能 → 游戏热改数值 / 名字 / 时间轴；
// 施放时叠加播放 Castwright 时间轴特效（原有特效照常播），并按 hitFeel 段执行打击感（9 个回调接到游戏现有系统，见 docs/Castwright接入说明.md 映射表）。
// 两道开关：构建 `node build-web.mjs --cw`（不加时这个文件被 cwlink_off.ts 替换，产物里没有任何 Castwright 代码），
// 运行时网址带 `?cw=1`（可选 `&cwws=ws://127.0.0.1:47615&cwhttp=http://127.0.0.1:47616`；只允许本机地址）。两者都满足才连接，否则全部是空操作。
// 子开关：?off=cwfeel → 不执行打击感（数值 / 名字 / 特效照旧）。游戏功能不依赖它：连不上 / 断开时游戏照常，只是没有热改。
import * as THREE from 'three';
import { CastwrightClient } from './vendor/castwright/client.js';
import { createVfxPlayer, type VfxPlayer } from './vendor/castwright/vfx-player.js';
import type { SkillDef, ResolvedSkill } from '../core/types';
import type { Ctx, Enemy } from './main';
import { SKILL_FEEL, CWFEEL, shakeToGame } from '../core/SkillFeel';
import { CwFeelRunner, vfxDelay, type BeatClock, type FeelHooks, type V3 } from '../core/CwFeel';
import { BELL, BELL_RULES, bellActive } from '../core/BellBeat';
import { flash } from './combatev';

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
  /** 打击感回调要用的游戏上下文（HitFeel / 后期 / 音效 / 敌人 / 设置） */
  ctx?: Ctx;
}

const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const CW_ON = q.get('cw') === '1';
const local = (u: string | null, d: string) => (u && /^(ws|http):\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(u) ? u : d);   // 只连本机
const WS = local(q.get('cwws'), 'ws://127.0.0.1:47615');
const HTTP = local(q.get('cwhttp'), 'http://127.0.0.1:47616');

let host: CwHost | null = null;
let fx: VfxPlayer | null = null;
let client: CastwrightClient | null = null;
let runner: CwFeelRunner | null = null;
const locale = 'zh';
let badge: HTMLDivElement | null = null, flashEl: HTMLDivElement | null = null;

/** 调试/验收：window.__cw */
const dbg = {
  on: false, status: 'off' as string, bundleAt: 0, patches: 0, applied: [] as { at: number; recvAt: number; files: string[]; changed: string[]; ms: number }[],
  updMs: 0, updMax: 0, updN: 0,
  casts: 0, lastCast: null as null | { id: string; radius: number; t: number }, errors: [] as string[], version: 0,
  feel: { on: CWFEEL.on, fired: [] as { t: number; id: string; seg: number; hooks: string[] }[], warn: [] as string[], beatCues: [] as unknown[] },
};
const warnOnce = new Set<string>();
const warn = (s: string) => { if (warnOnce.has(s)) return; warnOnce.add(s); dbg.feel.warn.push(s); console.warn('[castwright] ' + s); };

function applyStats(ids?: Iterable<string>) {
  if (!host) return [];
  return SKILL_FEEL.applyStats(host.skillTables(), ids, s => warn(s));
}

async function pullBundle() {
  const r = await fetch(`${HTTP}/bundle.json?locale=${locale}`, { cache: 'no-store' });
  const b = await r.json();
  const rep = SKILL_FEEL.load(b);
  if (!rep.ok) { log('导出包读取失败：' + rep.warnings.join('；')); return; }
  fx?.load(b);
  const changed = applyStats();
  dbg.bundleAt = Date.now(); dbg.version = fx?.version ?? 0;
  if (changed.length) { host?.refresh(); log(`同步导出包：${changed.length} 处与游戏不同，已按编辑器改（${changed.slice(0, 4).join('；')}${changed.length > 4 ? '…' : ''}）`); }
  else log(`同步导出包：${rep.count} 个技能，与游戏一致`);
}

function onPatch(files: { path: string; json: unknown }[]): string[] {
  const recvAt = Date.now(), t0 = performance.now();
  dbg.patches++;
  const touched = new Set<string>(), errors: string[] = [];
  for (const f of files) {
    if (!f.json) continue;   // 删除：游戏这边保留原定义（不删技能）
    const ms = /^strings\/([^/]+)\.json$/.exec(f.path);
    if (ms) { const j = f.json as { entries?: Record<string, unknown> }; SKILL_FEEL.loadStrings(ms[1], j.entries ?? (j as Record<string, unknown>)); for (const k of Object.keys(j.entries ?? {})) { const m = /^ability\.(.+)\.name$/.exec(k); if (m) touched.add(m[1]); } continue; }
    const ma = /^(abilities|timelines)\/([^/]+)\.json$/.exec(f.path);
    if (!ma) continue;
    const r = SKILL_FEEL.load(f.json);
    if (!r.ok) errors.push(`${f.path}：${r.warnings.join('；')}`);
    if (ma[1] === 'abilities') touched.add((f.json as { id?: string }).id ?? ma[2]);
  }
  const changed = applyStats(touched);
  const fxr = fx?.applyPatch(files);
  if (changed.length) host?.refresh();
  const rec = { at: Date.now(), recvAt, files: files.map(f => f.path), changed, ms: +(performance.now() - t0).toFixed(2) };
  dbg.applied.push(rec); if (dbg.applied.length > 50) dbg.applied.shift();
  dbg.version = fx?.version ?? 0;
  log(`patch ${rec.files.join(', ')} → ${changed.length ? changed.join('；') : '数值/名字无变化'}${fxr && (fxr.timelines.length || fxr.abilities.length) ? `；特效 v${fx!.version}` : ''}`);
  return errors;
}

function log(s: string) {
  console.info('[castwright] ' + s);
  if (badge) { badge.textContent = `CW ${dbg.status} · ${s}`.slice(0, 160); }
}

// ---------------------------------------------------------------- 打击感：9 个回调 → 游戏现有系统（映射表见 docs/Castwright接入说明.md）
/** 延时动作（受击方顿帧后才开始的击退 / 反应、攻击方顿帧后的慢动作），按真实时间 */
const later: { t: number; f: () => void }[] = [];
const after = (sec: number, f: () => void) => { if (sec <= 0) f(); else later.push({ t: sec, f }); };
/** 进行中的击退 / 闪白 / 模糊（每帧推进） */
const kbs: { e: Enemy; t: number; dur: number; off: V3; h: number; curve: string; done: number; y0: number }[] = [];
const flashes: { e: Enemy; t: number; color: number }[] = [];
let blur: { t: number; dur: number; k: number; p: V3 } | null = null, blurWas = false;
const ease = (c: string, x: number) => { const k = Math.min(1, Math.max(0, x)); if (c === 'linear') return k; if (c === 'easeOutBack') { const s = 1.70158; return 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2); } return 1 - Math.pow(1 - k, 3); };
const asEnemy = (a: unknown) => (a && typeof a === 'object' && 'rig' in (a as object) && 'pos' in (a as object) ? a as Enemy : null);
/** 本次施放是否拿到了钟鸣节拍完美重击（bellfeel 开着才放大） */
const perfectOf = new Map<number, () => boolean>();
let curCast = 0;

function hooks(C: Ctx): FeelHooks {
  const perfect = () => perfectOf.get(curCast)?.() ?? false;
  return {
    // 顿帧 → HitFeel（全局时间倍率；首领 / 节拍时钟按 feel.beatScale 只受顿帧影响，与游戏原顿帧同一条路）；受击方顿帧 → 小怪受击硬直
    onHitStop: e => {
      const mul = perfect() ? BELL_RULES.perfectStopMul : 1;
      if (e.attacker > 0) C.feel.emitRaw(e.attacker * mul, 0, Math.max(0.02, e.speed), undefined, 'heavy');
      for (const t of e.targets) { const en = asEnemy(t); if (en && !en.isBoss && !en.isDummy && en.alive) en.stagger = Math.max(en.stagger, e.victim); }
    },
    // 震屏 → HitFeel 震屏（米 → 游戏强度，重击档对齐）；dir=hit 走游戏方向震屏；距离衰减按 falloffNear / falloffFar
    onShake: e => {
      const cam = C.camera.position, d = Math.hypot(cam.x - e.point.x, cam.y - e.point.y, cam.z - e.point.z);
      const fn = e.feel.shake.falloffNear, ff = e.feel.shake.falloffFar;
      const fall = ff > fn ? 1 - Math.min(1, Math.max(0, (d - fn) / (ff - fn))) : 1;
      if (fall <= 0) return;
      C.feel.emitRaw(0, shakeToGame(e.amp) * fall, 0.08, e.direction && e.direction.y === 0 ? { x: e.direction.x, z: e.direction.z } : undefined);
      if (e.freq !== 1 || e.decay !== 5) warn('震屏 freq / decay / dur：游戏震屏按自己的衰减（每秒 1.6）走，这三项只取振幅');
    },
    // 受击闪白 → 游戏受击闪白（combatev.flash，emissive），按 dur 持续
    onFlash: e => { const en = asEnemy(e.target); if (!en) return; const c = new THREE.Color(e.color).multiplyScalar(Math.min(1, e.strength)); flashes.push({ e: en, t: e.dur, color: c.getHex() }); flash(en, c.getHex()); },
    // 击退 → 小怪位移（同游戏规则：首领 / 训练假人不动；导航网格修正）；height 游戏没有击飞 → 默认实现：模型身体抬起的抛物线（差量，结束还原）
    onKnockback: e => {
      const en = asEnemy(e.target); if (!en || en.isBoss || en.isDummy || !en.alive) return;
      if (e.height > 0) warn('击飞 height：游戏没有击飞系统，走默认（模型身体抛物线抬起，不改判定位置）');
      after(e.delay, () => kbs.push({ e: en, t: 0, dur: Math.max(0.01, e.dur), off: e.offset, h: e.height, curve: e.curve, done: 0, y0: en.rig.body?.position.y ?? 0 }));
    },
    // 受击反应 → 游戏受击动作（anim 'hit' + 受击硬直）；倒地没有对应动作 → 默认：长硬直 + 受击动作慢放
    onReaction: e => {
      const en = asEnemy(e.target); if (!en || en.isBoss || en.isDummy || !en.alive) return;
      after(e.delay, () => {
        if (e.reaction === 'flinch') { en.rig.anim?.play('hit', 1.8); en.stagger = Math.max(en.stagger, 0.13); }
        else if (e.reaction === 'stagger') { en.rig.anim?.play('hit', 1.2); en.stagger = Math.max(en.stagger, 0.35); }
        else { warn('受击反应 knockdown：游戏没有倒地动作，走默认（受击动作慢放 + 0.8 秒硬直）'); en.rig.anim?.play('hit', 0.7); en.stagger = Math.max(en.stagger, 0.8); }
      });
    },
    // 慢动作 → HitFeel.slowMo（与 bellslow 同一套：只慢玩家 / 特效 / 镜头；首领、红圈、节拍时钟按 beatScale 不受影响）；设置「战斗特写」关 / ?off=bellslow 时不放
    onSlowmo: e => {
      if (C.settings?.bellCam === false || !BELL.slow) return;
      after(e.delay, () => C.feel.slowMo(Math.max(0, e.dur - e.ease), e.scale, 0.03, Math.max(0.02, e.ease), 'cw'));
    },
    // 模糊 → src/web/radialblur.ts（gfx.setRadialBlur，中心 = 命中点屏幕位置）；色差游戏没有 → 忽略并警告
    onBlur: e => {
      if (e.chroma > 0) warn('色差 chroma：游戏后期没有色差 pass，忽略（只做径向模糊）');
      if (e.radial > 0) blur = { t: 0, dur: e.dur, k: Math.min(1, e.radial) * 0.12, p: e.point };   // 0.12 = 钟鸣子弹时间的模糊强度上限量级
    },
    // 手柄震动 → Gamepad API dual-rumble（没有手柄 / 不支持 = 忽略）
    onRumble: e => {
      try {
        for (const g of navigator.getGamepads?.() ?? []) {
          const va = (g as unknown as { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } } | null)?.vibrationActuator;
          va?.playEffect?.('dual-rumble', { duration: Math.round(e.dur * 1000), strongMagnitude: e.strong, weakMagnitude: e.weak })?.catch?.(() => {});
        }
      } catch { /* 没有 Gamepad API */ }
    },
    // 音效 → 游戏现有命中音（GameAudio.hit；cue 名含 heavy / 强度 ≥ 1.2 用重击档）。cue 只是标识，不带音频
    onSound: e => { if (!C.audio) return; C.audio.hit(/heavy|crit|finisher/i.test(e.cue) || e.strength >= 1.2); },
    onBeatCue: e => { dbg.feel.beatCues.push(e); if (dbg.feel.beatCues.length > 30) dbg.feel.beatCues.shift(); client?.telemetry([{ t: e.timeSec, abilityId: e.abilityId, kind: 'cue', cue: `beat.${e.segment}` }]); },
  };
}

/** 节拍字段 v1 的节拍源：当前在打的钟鸣首领（没有 / ?off=bellbeat → null，忽略全部 beat 字段） */
function beatClock(): BeatClock | null {
  if (!BELL.on) return null;
  const src = bellActive(); if (!src) return null;
  const c = src.clock, prev = c.prevBeat(c.t), ph = Math.min(1, Math.max(0, (c.t - prev) / c.period));
  return { bpm: c.bpm, phase: ph, beat: c.count + ph, timeSec: c.t };
}

/** 游戏启动后调用一次（main.ts）。开关关时直接返回 */
export function cwInit(h: CwHost) {
  if (!CW_ON || host) return;
  host = h; dbg.on = true;
  (window as unknown as { __cw: typeof dbg & { fx: () => VfxPlayer | null; runner: () => CwFeelRunner | null; table: typeof SKILL_FEEL } }).__cw = Object.assign(dbg, { fx: () => fx, runner: () => runner, table: SKILL_FEEL });
  badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;max-width:46vw;font:12px/1.4 monospace;color:#d8f5ff;background:rgba(10,20,30,.72);padding:3px 8px;border-radius:4px;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  document.body.appendChild(badge);
  flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;opacity:0;mix-blend-mode:screen';
  document.body.appendChild(flashEl);
  fx = createVfxPlayer({
    scene: h.scene, camera: h.camera, lights: 2,
    getActorPose: (a: any) => (a && a.position ? a : null),   // eslint-disable-line @typescript-eslint/no-explicit-any
    onError: m => { dbg.errors.push(m); },
    // 旧 camera 轨片段（hitStop / cameraShake / hitFlash，规格建议改用 hitFeel）：仍接游戏顿帧 / 震屏
    onHitStop: e => h.hitStop(e.duration, Math.max(0.02, e.scale)),
    onCameraShake: off => { const a = off.length(); if (a > 1e-4) h.shake(Math.min(1, a / 0.32)); },
    onFlash: (s, color) => { if (flashEl) { flashEl.style.background = color; flashEl.style.opacity = String(Math.min(0.5, s * 0.5)); } },
  });
  if (h.ctx) {
    runner = new CwFeelRunner(SKILL_FEEL, hooks(h.ctx), { getBeatClock: beatClock, enabled: () => CWFEEL.on, warn });
    // 回调里要知道是哪次施放（完美重击倍率按施放记）：runner 逐段同步调用，fire 前后设置当前施放 id
    const fire = runner.fire.bind(runner);
    runner.fire = (cc, seg, at) => { curCast = cc.id; try { fire(cc, seg, at); } finally { curCast = 0; } };
    SKILL_FEEL.executor = CWFEEL.on;   // 有执行器：bellbeat 的兼容视图不再给整技能一次的顿帧 / 震屏
  }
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
  if (runner) {
    for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= rawDt) <= 0) { const f = later[i].f; later.splice(i, 1); f(); }
    runner.update(rawDt);
    for (let i = kbs.length - 1; i >= 0; i--) {
      const k = kbs[i]; k.t += rawDt; const x = Math.min(1, k.t / k.dur), p = ease(k.curve, x), dp = p - k.done; k.done = p;
      const C = host?.ctx; const prev = { x: k.e.pos.x, z: k.e.pos.z };
      if (k.e.alive) { k.e.pos.x += k.off.x * dp; k.e.pos.z += k.off.z * dp; C?.outdoorNav?.()?.resolveMove(prev, k.e.pos, Math.min(0.6, 0.4 * k.e.rig.scale)); }
      if (k.h > 0 && k.e.rig.body) k.e.rig.body.position.y = k.y0 + 4 * k.h * x * (1 - x);
      if (x >= 1) { if (k.h > 0 && k.e.rig.body) k.e.rig.body.position.y = k.y0; kbs.splice(i, 1); }
    }
    for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t -= rawDt; if (f.t > 0 && f.e.alive) flash(f.e, f.color); else flashes.splice(i, 1); }
    const C = host?.ctx;
    if (blur && C?.pipeline) {
      blur.t += rawDt; const k = blur.t >= blur.dur ? 0 : blur.k * (1 - blur.t / blur.dur);
      if (k <= 0) { blur = null; if (blurWas) { C.pipeline.setRadialBlur(0); blurWas = false; } }
      else { const v = new THREE.Vector3(blur.p.x, blur.p.y + 1, blur.p.z).project(C.camera); C.pipeline.setRadialBlur(k, Math.min(0.85, Math.max(0.15, v.x * 0.5 + 0.5)), Math.min(0.85, Math.max(0.15, v.y * 0.5 + 0.5))); blurWas = true; }
    }
    for (const l of runner.log.splice(0)) { dbg.feel.fired.push({ t: l.t, id: l.abilityId, seg: l.segment, hooks: l.hooks }); if (dbg.feel.fired.length > 40) dbg.feel.fired.shift(); }
  }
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

function playFx(abilityId: string, pos: THREE.Vector3, yaw: number, s?: ResolvedSkill, delay = 0) {
  if (!fx || !host || !fx.timelineFor(abilityId)) return null;
  const tl = fx.timelineFor(abilityId);
  const radius = s?.stats.radius ?? undefined;
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const g = new THREE.Object3D(); g.rotation.y = Math.atan2(-fwd.z, fwd.x); g.updateMatrixWorld(true);
  const toWorld = (l: THREE.Vector3) => l.clone().sub(new THREE.Vector3(-0.6, 0, 0.05)).applyQuaternion(g.quaternion).add(pos);
  const slots: THREE.Vector3[] = [];
  for (const tr of tl.tracks ?? []) for (const c of tr.clips ?? []) if (c.module === 'slashTrail') {
    const i = Math.round(c.params?.target ?? 1), sw = c.params?.sweep ?? 190, reach = c.params?.reach ?? 2.6;
    if (slots[i]) continue;
    slots[i] = sw >= 300 ? ringTarget(reach, sw, i * 0.9) : new THREE.Vector3(1.0, 1.45, 0.05);
  }
  const targets: V3[] = [];
  for (let i = 0; i < slots.length; i++) targets.push(toWorld(slots[i] ?? new THREE.Vector3(1.0, 1.45, 0.05)));
  for (const e of host.enemiesNear(pos, radius ?? 4)) targets.push({ x: e.pos.x, y: e.pos.y + e.h, z: e.pos.z });
  const h = fx.cast(abilityId, { caster: { position: pos, facing: yaw }, origin: { x: pos.x, y: pos.y, z: pos.z }, targets, ...(radius ? { radius } : {}), ...(s ? { element: s.element } : {}), ...(delay > 0 ? { delay } : {}) });
  if (h) { dbg.casts++; dbg.lastCast = { id: abilityId, radius: radius ?? -1, t: performance.now() }; }
  return h;
}

/** 技能施放（casting.ts executeSkill 开头）：时间轴有特效片段时叠加播放；有 hitFeel 段时按段执行打击感。开关关或没有数据 → 什么都不做 */
export function cwCast(s: ResolvedSkill) {
  if (!fx || !host) return;
  const p = host.player(); if (!p) return;
  const C = host.ctx;
  if (!runner || !C || !CWFEEL.on || !SKILL_FEEL.segments(s.baseId).length) { playFx(s.baseId, p.pos, p.yaw, s); return; }
  // 目标：施放这一刻范围内活着的敌人（单体技能 = 当前目标优先），命中那一帧再过滤死掉的
  const R = Math.max(2.5, s.stats.radius || 0, s.shape === 'single' || s.shape === 'cone' || s.shape === 'line' ? Math.min(8, s.stats.range || 3) : 0);
  const near = (C.enemies as Enemy[]).filter(e => e.alive && e.z === C.zone && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) <= R).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
  const tgt = C.target as Enemy | null;
  if (tgt && near.includes(tgt)) { near.splice(near.indexOf(tgt), 1); near.unshift(tgt); }
  const list = near.slice(0, 8);
  // 暴击 / 击杀：executeSkill 结算完（本次同步调用结束后）再读 castStat / 存活
  const info = { crit: false, kill: false };
  queueMicrotask(() => { info.crit = !!C.castStat?.crit; info.kill = list.some(e => !e.alive); });
  // 钟鸣节拍完美重击（bellfeel 开着）：本次施放后 perfectHeavy 计数增加 → strength × perfectShakeMul、顿帧 × perfectStopMul
  const bb = (window as unknown as { __bellbeat?: { fight: { stats: { perfectHeavy: number } } | null } }).__bellbeat;
  const ph0 = bb?.fight?.stats.perfectHeavy ?? 0;
  const isPerfect = () => BELL.on && BELL.feel && (bb?.fight?.stats.perfectHeavy ?? 0) > ph0;
  const c = runner.cast(s.baseId, {
    caster: C.player,
    casterPos: () => ({ x: p.pos.x, y: p.pos.y, z: p.pos.z }),
    targets: () => list.filter(e => e.alive || info.kill).map(e => ({ actor: e, pos: { x: e.pos.x, y: e.pos.y + 1.1 * e.rig.scale, z: e.pos.z } })),
    hit: () => info,
    intensityMul: () => (isPerfect() ? BELL_RULES.perfectShakeMul : 1),
  });
  playFx(s.baseId, p.pos, p.yaw, s, c ? vfxDelay(c) : 0);   // 卡拍顺延时特效跟着第一段命中
  if (c) {
    perfectOf.set(c.id, isPerfect);
    if (perfectOf.size > 32) perfectOf.delete(perfectOf.keys().next().value as number);
  }
}
