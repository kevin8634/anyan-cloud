// 节拍训练场 × Castwright：读导出包 / 单个时间轴或技能 JSON，按 hitFeel 段驱动打击感（core/CwFeel.ts，同游戏执行器），
// 时间轴 vfx 轨片段用 vfx-three 播（vendor/castwright，与编辑器预览同一份模块代码）；可选 ?cw=1 连本机 cw serve 热改。
// 回调在训练场的落点（游戏里的映射见 src/web/cwlink.ts / docs/Castwright接入说明.md）：
//   顿帧 → HitFeel.emitRaw（首领 / 节拍时钟按 beatScale 只受顿帧影响）；震屏 → HitFeel 震屏；慢动作 → HitFeel.slowMo（同 bellslow：只慢玩家 / 特效 / 镜头）；
//   模糊 → 训练场径向模糊全屏片；闪白 → 首领材质 emissive；击退 / 受击反应 → 首领模型位移 / 后仰示意（首领不吃击退，判定位置不动）；
//   手柄震动 → Gamepad dual-rumble；音效 → 训练场合成打击音。节拍字段：节拍源 = 当前首领钟（getBeatClock），判定点到达时 HUD 提示。
import * as THREE from 'three';
import { createVfxPlayer, type VfxPlayer } from '../src/web/vendor/castwright/vfx-player.js';
import { CastwrightClient } from '../src/web/vendor/castwright/client.js';
import { SKILL_FEEL, CWFEEL, shakeToGame, type CwSegment } from '../src/core/SkillFeel';
import { CwFeelRunner, beatTimes, vfxDelay, type BeatClock, type FeelHooks } from '../src/core/CwFeel';
import { BELL, BELL_RULES, type BeatClock as BellClock } from '../src/core/BellBeat';
import type { HitFeel } from '../src/core/HitFeel';
import type { SkillDef } from '../src/core/types';

type P2 = { x: number; z: number };
export interface ArenaCwHost {
  scene: THREE.Scene; camera: THREE.Camera; feel: HitFeel;
  player: () => { pos: P2; facing: P2 };
  boss: () => { pos: P2; alive: boolean; mesh: THREE.Object3D; mat?: THREE.MeshLambertMaterial; height: number };
  clock: () => BellClock | null;
  perfectHeavy: () => number;
  sound: (heavy: boolean) => void;
  toast: (s: string, color?: string, sec?: number) => void;
  skillTables: () => Record<string, SkillDef>[];
  onData: () => void;
}

export function cwArena(h: ArenaCwHost) {
  const warns: string[] = [];
  const warn = (s: string) => { if (!warns.includes(s)) { warns.push(s); console.warn('[castwright] ' + s); } };
  let fx: VfxPlayer | null = null;
  try { fx = createVfxPlayer({ scene: h.scene, camera: h.camera, lights: 2, getActorPose: (a: any) => (a && a.position ? a : null), onError: m => warn(m) }); }   // eslint-disable-line @typescript-eslint/no-explicit-any
  catch (e) { warn('特效播放器初始化失败：' + (e as Error).message); }
  // 首领模型的示意位移 / 后仰（差量，结束还原）与闪白
  const kbs: { t: number; dur: number; dx: number; dz: number; hgt: number; curve: string }[] = [];
  let tilt = { t: 0, dur: 0, amp: 0 };
  let blur: { t: number; dur: number; k: number } | null = null;
  let perfectAt = 0;
  const fired: { at: number; seg: number; hooks: string[]; beat?: string; perfect: boolean }[] = [];
  let cueFlash = 0;
  const ease = (c: string, x: number) => { const k = Math.min(1, Math.max(0, x)); if (c === 'linear') return k; if (c === 'easeOutBack') { const s = 1.70158; return 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2); } return 1 - Math.pow(1 - k, 3); };
  const isPerfect = () => BELL.on && BELL.feel && h.perfectHeavy() > perfectAt;
  const hooks: FeelHooks = {
    onHitStop: e => { if (e.attacker > 0) h.feel.emitRaw(e.attacker * (isPerfect() ? BELL_RULES.perfectStopMul : 1), 0, Math.max(0.02, e.speed), undefined, 'heavy'); },
    onShake: e => h.feel.emitRaw(0, shakeToGame(e.amp), 0.08, e.direction && e.direction.y === 0 ? { x: e.direction.x, z: e.direction.z } : undefined),
    onFlash: e => { const m = h.boss().mat; if (m) m.emissive.set(e.color).multiplyScalar(Math.min(1, e.strength) * 0.9); },
    onKnockback: e => { kbs.push({ t: -e.delay, dur: Math.max(0.01, e.dur), dx: e.offset.x, dz: e.offset.z, hgt: e.height, curve: e.curve }); },
    onReaction: e => { tilt = { t: -e.delay, dur: e.reaction === 'knockdown' ? 0.8 : e.reaction === 'stagger' ? 0.35 : 0.15, amp: e.reaction === 'knockdown' ? 0.5 : e.reaction === 'stagger' ? 0.22 : 0.1 }; },
    onSlowmo: e => { if (BELL.slow) setTimeout(() => h.feel.slowMo(Math.max(0, e.dur - e.ease), e.scale, 0.03, Math.max(0.02, e.ease), 'cw'), e.delay * 1000); },
    onBlur: e => { if (e.radial > 0) blur = { t: 0, dur: e.dur, k: Math.min(1, e.radial) * 0.12 }; if (e.chroma > 0) warn('色差 chroma：训练场 / 游戏都没有色差 pass，只做径向模糊'); },
    onRumble: e => { try { for (const g of navigator.getGamepads?.() ?? []) (g as unknown as { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } } | null)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.round(e.dur * 1000), strongMagnitude: e.strong, weakMagnitude: e.weak })?.catch?.(() => {}); } catch { /* */ } },
    onSound: e => h.sound(/heavy|crit|finisher/i.test(e.cue) || e.strength >= 1.2),
    onBeatCue: e => { cueFlash = 0.5; h.toast(`判定点：第 ${e.segment + 1} 段（拍 ${e.at}）`, '#9fe0ff', 0.8); },
  };
  const clockOf = (): BeatClock | null => {
    const c = h.clock(); if (!c || !BELL.on) return null;
    const prev = c.prevBeat(c.t), ph = Math.min(1, Math.max(0, (c.t - prev) / c.period));
    return { bpm: c.bpm, phase: ph, beat: c.count + ph, timeSec: c.t };
  };
  const runner = new CwFeelRunner(SKILL_FEEL, hooks, { getBeatClock: () => (useBeat ? clockOf() : null), enabled: () => CWFEEL.on, warn });
  SKILL_FEEL.executor = CWFEEL.on;
  let useBeat = true;

  // ---------------------------------------------------------------- 数据
  /** 读入后：特效播放器同步、stats 覆盖训练场技能（训练场自己的技能表副本） */
  function loaded(doc: unknown, kind: string | undefined) {
    if (!fx) return;
    const d = doc as { id?: string };
    if (kind === 'bundle') fx.load(doc);
    else if (kind === 'timeline' && d.id) fx.applyPatch([{ path: `timelines/${d.id}.json`, json: doc }]);
    else if (kind === 'ability' && d.id) fx.applyPatch([{ path: `abilities/${d.id}.json`, json: doc }]);
    const ch = SKILL_FEEL.applyStats(h.skillTables(), undefined, warn);
    if (ch.length) h.toast(`数值覆盖：${ch.slice(0, 3).join('；')}`, '#9fe08a', 2);
  }

  // ---------------------------------------------------------------- ?cw=1 连本机 serve（热改）
  let client: CastwrightClient | null = null, status = 'off';
  const applied: { at: number; files: string[] }[] = [];
  function connect(ws = 'ws://127.0.0.1:47615', http = 'http://127.0.0.1:47616') {
    if (client) return;
    client = new CastwrightClient({
      url: ws, project: 'anyan-arena', engine: 'web', engineVersion: 'darkrock-arena', runtimeVersion: '0.1.0', capabilities: ['patch', 'reload', 'cast', 'vfx'],
      onStatus: s => { status = s; if (s === 'open') pull(); },
      onPatch: files => {
        const errs: string[] = [];
        for (const f of files) {
          if (!f.json) continue;
          const ms = /^strings\/([^/]+)\.json$/.exec(f.path);
          if (ms) { SKILL_FEEL.loadStrings(ms[1], (f.json as { entries?: Record<string, unknown> }).entries ?? {}); continue; }
          if (!/^(abilities|timelines)\//.test(f.path)) continue;
          const r = SKILL_FEEL.load(f.json); if (!r.ok) errs.push(f.path);
        }
        fx?.applyPatch(files);
        const ch = SKILL_FEEL.applyStats(h.skillTables(), undefined, warn);
        applied.push({ at: Date.now(), files: files.map(f => f.path) }); if (applied.length > 20) applied.shift();
        h.toast(`热改 ${files.map(f => f.path).join(', ')}${ch.length ? '：' + ch.join('；') : ''}`, '#9fe0ff', 2.5);
        h.onData();
        return errs;
      },
      onReload: () => pull(),
      onCast: ({ abilityId }) => { cast(abilityId); },
    });
    const pull = () => fetch(`${http}/bundle.json?locale=zh`, { cache: 'no-store' }).then(r => r.json()).then(b => { SKILL_FEEL.clear(); const r = SKILL_FEEL.load(b); loaded(b, r.kind); h.onData(); }).catch(e => warn('读取导出包失败：' + e));
    client.connect();
  }

  // ---------------------------------------------------------------- 施放 / 每帧
  function has(id: string) { return !!id && SKILL_FEEL.segments(id).length > 0; }
  function cast(id: string): boolean {
    const p = h.player(), b = h.boss();
    perfectAt = h.perfectHeavy();
    const c = runner.cast(id, {
      casterPos: () => ({ x: p.pos.x, y: 0, z: p.pos.z }),
      targets: () => (h.boss().alive ? [{ actor: 'boss', pos: { x: h.boss().pos.x, y: h.boss().height * 0.6, z: h.boss().pos.z } }] : []),
      hit: () => ({ crit: false, kill: !h.boss().alive }),
      intensityMul: () => (isPerfect() ? BELL_RULES.perfectShakeMul : 1),
    });
    if (fx && fx.timelineFor(id)) {
      const yaw = Math.atan2(p.facing.x, p.facing.z);
      fx.cast(id, { caster: { position: new THREE.Vector3(p.pos.x, 0, p.pos.z), facing: yaw }, origin: { x: p.pos.x, y: 0, z: p.pos.z }, targets: b.alive ? [{ x: b.pos.x, y: b.height * 0.6, z: b.pos.z }] : [], delay: c ? vfxDelay(c) : 0 });
    }
    return !!c;
  }
  function frame(raw: number, fxDt: number) {
    fx?.update(fxDt);
    runner.update(raw);
    for (const l of runner.log.splice(0)) {
      const seg = SKILL_FEEL.segments(l.abilityId)[l.segment];
      fired.push({ at: performance.now(), seg: l.segment, hooks: l.hooks, ...(seg?.beat ? { beat: `拍 ${seg.beat.at}${seg.beat.judge ? ' 判定' : ''}` } : {}), perfect: isPerfect() });
      if (fired.length > 6) fired.shift();
    }
    if (blur) { blur.t += raw; if (blur.t >= blur.dur) blur = null; }
    cueFlash = Math.max(0, cueFlash - raw);
  }
  /** 在训练场把首领模型摆好之后调用：叠加示意位移 / 后仰（不改 boss.pos） */
  function pose(raw: number) {
    const m = h.boss().mesh;
    let ox = 0, oz = 0, oy = 0;
    for (let i = kbs.length - 1; i >= 0; i--) {
      const k = kbs[i]; k.t += raw; if (k.t < 0) continue;
      const x = Math.min(1, k.t / k.dur), p = ease(k.curve, x), back = k.t > k.dur + 0.6 ? 1 : 0;   // 0.6 秒后回原位（同 runtime-web feelRecover 缺省）
      ox += k.dx * p * (1 - back); oz += k.dz * p * (1 - back); oy += 4 * k.hgt * x * (1 - x);
      if (back) kbs.splice(i, 1);
    }
    m.position.x += ox; m.position.z += oz; m.position.y += oy;
    if (tilt.dur > 0) { tilt.t += raw; if (tilt.t >= 0) { const x = tilt.t / tilt.dur; m.rotation.x = x < 1 ? -Math.sin(x * Math.PI) * tilt.amp : 0; if (x >= 1) tilt = { t: 0, dur: 0, amp: 0 }; } }
  }
  /** 径向模糊强度（训练场全屏片） */
  const blurK = () => (blur ? blur.k * (1 - blur.t / blur.dur) : 0);
  /** 即将触发的段（秒后）：HUD 拍轴上画出来 */
  function pending(): { dt: number; judge: boolean; beat: boolean }[] {
    const out: { dt: number; judge: boolean; beat: boolean }[] = [];
    for (const c of runner.casts) for (const p of c.segs) if (!p.fired) out.push({ dt: p.at - c.t, judge: !!p.seg.beat?.judge, beat: !!p.seg.beat });
    return out;
  }
  /** 段表（面板显示）：原时刻 → 按当前首领钟换算后的时刻 */
  function describe(id: string): string {
    const segs: CwSegment[] = SKILL_FEEL.segments(id);
    if (!segs.length) return '';
    const clk = useBeat ? clockOf() : null, bt = beatTimes(segs, clk, SKILL_FEEL.castAlign(id));
    const f2 = (x: number) => x.toFixed(2);
    return segs.map((s, i) => {
      const f = s.feel, parts = [`${f2(s.time)}s${clk && s.beat ? `→${f2(bt.times[i])}s` : ''}`];
      if (f.hitStop.attacker) parts.push(`顿帧 ${Math.round(f.hitStop.attacker * 1000)}ms`);
      if (f.shake.amp) parts.push(`震 ${f.shake.amp}m`);
      if (f.flash.strength) parts.push('闪白');
      if (f.knockback.distance || f.knockback.height) parts.push(`击退 ${f.knockback.distance}m${f.knockback.height ? `↑${f.knockback.height}` : ''}`);
      if (f.reaction !== 'none') parts.push(f.reaction);
      if (f.slowmo.scale < 1 && f.slowmo.dur) parts.push(`慢放 ×${f.slowmo.scale}`);
      if (f.blur.radial) parts.push('模糊');
      if (f.rumble.strong || f.rumble.weak) parts.push('震动');
      if (f.sound) parts.push(`♪${f.sound}`);
      if (s.beat) parts.push(`<b>拍 ${s.beat.at}${s.beat.judge ? ' 判定' : ''} ${s.beat.align}</b>`);
      return `<div>段 ${i + 1}：${parts.join(' · ')}</div>`;
    }).join('') + (clk ? `<div class="legend">节拍：${clk.bpm} BPM，castAlign ${SKILL_FEEL.castAlign(id)}${bt.stretch !== 1 ? `，伸缩 ×${bt.stretch.toFixed(3)}` : ''}</div>` : '<div class="legend">节拍：未卡拍（没有节拍源或已关）</div>');
  }
  return {
    has, cast, frame, pose, blurK, pending, describe, connect, loaded, warns, fired, runner,
    get fx() { return fx; }, get status() { return status; }, applied,
    get useBeat() { return useBeat; }, set useBeat(v: boolean) { useBeat = v; },
    get cueFlash() { return cueFlash; },
  };
}
