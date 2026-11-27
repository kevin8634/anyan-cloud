// ========== 钟鸣节拍战 · 表现层（11-25） ==========
// 规则在 core/BellBeat.ts（节拍时钟 / 量化 / 判定 / 回响 / 爆发 / 处决），首领时钟由 core/BossBrain 与 raid.ts RaidBoss 推进并登记；
// 这里只做：读开关、挑当前在打的首领钟、翻滚 / 重击命中送判定、钟声音效、地面金环收缩提示、底部钟铃时间轴、回响 5 格、
// PERFECT 文字、完美金色冲击波 + 打击感放大、钟鸣爆发演出（金钟虚影 + 冲击波）、外部技能手感表接入。
// 只用现有管线：GameAudio.extTone（合成钟声，非整数泛音）、bossfx.shockwave / pillar、vfx.fx / live、models.makeRing、three 程序几何；不加外部资源。
// 开关：?off=bellbeat 全关（不建 DOM、不建网格、不判定，首领也不量化）；子开关 bellquant / bellburst / bellfeel / bellhud / bellring / bellsfx / bellfx / skillfeel / bellheavy / bellwide（窗口回到 200 / 150）/ bellcueonly（每拍都判定）/ bellcue2（金环前 1 拍收缩、首领不提前定拍）
//   / bellslow（完美翻滚子弹时间 + 径向模糊）/ bellcam（钟鸣爆发镜头特写）；设置「战斗特写」关 = 等同 bellslow + bellcam
//   / 11-26 bellphase（钟声与配乐相位对齐：开战对齐 + 顿帧落后后在空档重新对齐）
//   / 11-26 bellmeleesoft（近战软拍：时间轴软拍钟铃更小更淡、金环淡细一档、软拍 PERFECT 小一号；机制拍外观不变）
import * as THREE from 'three';
import type { Ctx, Enemy } from './main';
import { BELL, BELL_RULES, BeatClock, BellBeatFight, BellListener, BellSource, BellTone, BeatTick, JudgeResult, bellActive, bellFlagsFromOff, bellOn, cueLeadBeats, setBellPhaseHook } from '../core/BellBeat';
import { SKILL_FEEL, judgeWindowOf } from '../core/SkillFeel';
import { FEEL_TABLE, slowCurve } from '../core/HitFeel';
import { BELL_CAM, bellBouncePose, blurOf, camWeight } from '../core/BellCam';
import type { ResolvedSkill } from '../core/types';
import type { BellDifficulty } from '../core/BellBeat';
import { dgxRun } from './dungeonplus';
import * as BFX from './bossfx';
import * as M from './models';
import { fx, live } from './vfx';
import { hud2On } from './hud2flag';   // 11-27 新 HUD：首领条放顶部 + 节拍轴（?off=hud2 / hud2boss 回旧底部节拍条）

// ---------------------------------------------------------------- 开关（模块加载即读：首领大脑建出来之前就要定）
const OFF_LIST = (() => {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('off') ?? '' : '';
    const ls = typeof localStorage !== 'undefined' ? localStorage.getItem('darkrock_cine_off') ?? '' : '';
    return `${q},${ls}`;
  } catch { return ''; }
})();
bellFlagsFromOff(OFF_LIST);

let CX!: Ctx;
let fight: BellBeatFight | null = null;
let lastT = 0;
const GOLD = 0xffd060, GOLD2 = 0xfff0b0;

// ---------------------------------------------------------------- 钟声（合成）
/** 音色：基频（Hz）+ 泛音比（钟的非整数泛音） */
const TONES: Record<BellTone, { f: number; partials: number[] }> = {
  bronze: { f: 392, partials: [1, 2.0, 2.76, 5.4] },
  deep: { f: 196, partials: [1, 2.0, 2.4, 3.0, 4.2] },
  cracked: { f: 330, partials: [1, 2.13, 2.9, 4.7] },
  silver: { f: 659, partials: [1, 2.0, 3.0, 5.4] },
  tide: { f: 294, partials: [1, 2.0, 2.76, 5.4] },
  ember: { f: 262, partials: [1, 2.0, 2.76, 4.1] },
};
function bell(tone: BellTone, gain: number, dur: number, pitch = 1) {
  if (!bellOn('sfx') || !CX?.audio) return;
  const t = TONES[tone] ?? TONES.bronze;
  t.partials.forEach((m, i) => CX.audio.extTone({ f: t.f * pitch * m, dur: dur / (1 + i * 0.6), gain: gain / (1 + i * 0.9), type: 'sine', a: 0.003 }));
}
const toneOf = (s: BellSource | null): BellTone => s?.clock.table.tone ?? 'bronze';

// ---------------------------------------------------------------- HUD（底部钟铃时间轴 + 回响 5 格 + PERFECT）
const HORIZON = 2.4;   // 时间轴向前看几秒
let hud: { root: HTMLDivElement; track: HTMLDivElement; marks: HTMLDivElement[]; cells: HTMLDivElement[]; btn: HTMLDivElement; perfect: HTMLDivElement; info: HTMLDivElement } | null = null;
function buildHud() {
  if (hud || !bellOn('hud') || typeof document === 'undefined') return;
  const css = document.createElement('style');
  css.textContent = `
#bell-hud{position:fixed;left:50%;bottom:calc(96px + var(--sab,0px));transform:translateX(-50%) scale(var(--ui,1));transform-origin:bottom center;z-index:6;pointer-events:none;display:none;width:440px;font-family:inherit}
#bell-hud .bh-track{position:relative;height:26px;border-radius:13px;background:linear-gradient(90deg,rgba(40,28,10,.75),rgba(20,14,6,.45));border:1px solid rgba(255,208,96,.35);overflow:hidden}
#bell-hud .bh-judge{position:absolute;left:16%;top:2px;bottom:2px;width:4px;margin-left:-2px;border-radius:2px;background:#ffd060;box-shadow:0 0 8px #ffb020}
#bell-hud .bh-win{position:absolute;left:16%;top:0;bottom:0;background:rgba(255,208,96,.16);transform:translateX(-50%)}
#bell-hud .bh-m{position:absolute;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50% 50% 40% 40%;background:#c8a050;box-shadow:0 0 4px #ffb020;opacity:.9}
#bell-hud .bh-m.ac{width:16px;height:16px;margin:-8px 0 0 -8px;background:#ffd878;box-shadow:0 0 10px #ffc040}
#bell-hud .bh-m.hit{background:#fff6d0;box-shadow:0 0 14px #fff}
#bell-hud .bh-m.arm{background:#ffe9a0;box-shadow:0 0 12px #ffc040,0 0 0 2px rgba(255,220,120,.55);animation:bharm .25s infinite alternate}
@keyframes bharm{from{filter:brightness(1)}to{filter:brightness(1.5)}}
#bell-hud .bh-m.soft{width:9px;height:9px;margin:-4.5px 0 0 -4.5px;background:#a88a50;box-shadow:0 0 3px rgba(255,176,32,.5);opacity:.55}
#bell-hud .bh-m.soft.arm{background:#d8c080;box-shadow:0 0 6px rgba(255,192,64,.6);animation:none;opacity:.75}
#bell-hud .bh-m.soft.hit{background:#f0e4b8;box-shadow:0 0 8px #fff;opacity:.85}
#bell-hud .bh-m.dim{width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(200,160,80,.45);box-shadow:none;opacity:.6}
#bell-hud .bh-row{display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:5px}
#bell-hud .bh-c{width:16px;height:16px;transform:rotate(45deg);border:1px solid rgba(255,208,96,.6);background:rgba(30,20,8,.6)}
#bell-hud .bh-c.on{background:#ffd060;box-shadow:0 0 8px #ffb020}
#bell-hud.full .bh-c.on{animation:bhpulse .6s infinite alternate}
#bell-hud .bh-btn{margin-left:8px;padding:1px 8px;border-radius:9px;font-size:12px;color:#2a1a04;background:#ffd060;display:none;pointer-events:auto;cursor:pointer;box-shadow:0 0 10px #ffb020}
#bell-hud.full .bh-btn{display:block}
#bell-hud .bh-info{position:absolute;right:8px;top:4px;font-size:11px;color:rgba(255,230,170,.75)}
#bell-perfect{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:7;pointer-events:none;font-size:44px;font-weight:900;letter-spacing:4px;color:#ffe48a;text-shadow:0 0 12px #ffb020,0 2px 0 #7a4a00;opacity:0}
#bell-perfect small{display:block;text-align:center;font-size:14px;letter-spacing:1px;color:#fff0c0}
#bell-perfect.go{animation:bhperf .75s ease-out}
#bell-perfect.soft{font-size:32px;letter-spacing:3px}
#bell-perfect.soft small{font-size:12px}
@keyframes bhpulse{from{filter:brightness(1)}to{filter:brightness(1.8)}}
@keyframes bhperf{0%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}70%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%) scale(1.05)}}
html.phone #bell-hud{width:300px;bottom:calc(150px + var(--sab,0px))}
html.phone #bell-perfect{font-size:30px}
html.phone #bell-perfect.soft{font-size:22px}`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'bell-hud';
  const row = document.createElement('div'); row.className = 'bh-row';
  const cells = Array.from({ length: BELL_RULES.echoMax }, () => { const c = document.createElement('div'); c.className = 'bh-c'; row.appendChild(c); return c; });
  const btn = document.createElement('div'); btn.className = 'bh-btn'; btn.textContent = 'V · 钟鸣爆发';
  btn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); bellBurstKey(); });
  row.appendChild(btn);
  const track = document.createElement('div'); track.className = 'bh-track';
  const win = document.createElement('div'); win.className = 'bh-win'; track.appendChild(win);
  const judge = document.createElement('div'); judge.className = 'bh-judge'; track.appendChild(judge);
  const marks = Array.from({ length: H2B ? 28 : 16 }, () => { const m = document.createElement('div'); m.className = 'bh-m'; m.style.display = 'none'; track.appendChild(m); return m; });
  const info = document.createElement('div'); info.className = 'bh-info'; track.appendChild(info);
  root.append(row, track);
  const perfect = document.createElement('div'); perfect.id = 'bell-perfect';
  document.body.append(root, perfect);
  hud = { root, track, marks, cells, btn, perfect, info };
}
/** 11-27 hud2boss：节拍轴挪到顶部首领条正下方，判定线居中（右往左流），钟铃换成首领出招图标（电脑；手机仍是旧底部条） */
const H2B = hud2On('hud2boss');
const h2bNow = () => H2B && !document.documentElement.classList.contains('phone');
/** 出招图标：机制拍 = 钟（红圈 / 读条 / 召唤这类机制落地），软拍 = 弧斩（首领近战普攻），空拍 = 细刻度 */
const H2_ICON = {
  mech: '<svg viewBox="0 0 24 24"><path d="M12 3c.8 0 1.3.5 1.3 1.2v.6c3.2.7 5 3.4 5 7v4c0 1.4.8 2.5 2.2 3.5v1.1H3.5v-1.1C4.9 18.3 5.7 17.2 5.7 15.8v-4c0-3.6 1.8-6.3 5-7v-.6C10.7 3.5 11.2 3 12 3z" fill="currentColor"/></svg>',
  soft: '<svg viewBox="0 0 24 24"><path d="M4 18c5-1 11-5 15-13-1 6-5 12-13 15z" fill="currentColor"/></svg>',
  dim: '',
};
function h2Place() {
  // 首领条（#boss-frame）显示时紧贴它的下沿；没显示（脚本首领还没出血条）就放在顶部同一位置
  const bf = document.getElementById('boss-frame');
  const top = bf && bf.style.display === 'block' ? Math.round(bf.getBoundingClientRect().bottom + 2) : 64;
  if (hud && hud.root.dataset.top !== String(top)) { hud.root.dataset.top = String(top); hud.root.style.top = `${top}px`; }
}
function hudFrame(src: BellSource | null) {
  if (!hud) return;
  if (!src || !fight) { hud.root.style.display = 'none'; return; }
  hud.root.style.display = 'block';
  const h2 = h2bNow();
  if (h2) h2Place();
  const c = src.clock, t = c.t, W = hud.track.clientWidth || 440, J = h2 ? 0.5 : 0.16;
  const H = Math.max(HORIZON, c.period * (cueLeadBeats() + 0.6));   // 慢拍首领也至少看得到提前提示的那几拍
  const winPx = (fight.windowMs / 1000) / H * W * (1 - J);
  (hud.track.children[0] as HTMLDivElement).style.width = `${Math.max(4, winPx)}px`;
  // 11-25 只判定出招拍（?off=bellcueonly 关）：判定拍 = 钟铃（首领出招对齐的那一拍）；空拍弱化成小点
  const cueOnly = bellOn('cueonly');
  const beats = c.beats(t - (h2 ? H * J / (1 - J) : 0.25), t + H), armT = c.period * cueLeadBeats();   // hud2：判定线左边也看得到刚过去的拍
  hud.marks.forEach((m, i) => {
    const b = beats[i];
    if (!b) { m.style.display = 'none'; return; }
    const x = J + (b.time - t) / H * (1 - J);
    m.style.display = x < -0.02 || x > 1.02 ? 'none' : 'block';
    m.style.left = `${(x * 100).toFixed(2)}%`;
    const cue = !cueOnly || c.isCue(b.time);
    const soft = cue && cueOnly && c.isSoft(b.time);   // 11-26 近战软拍（?off=bellmeleesoft）：更小更淡，不脉动
    // 判定拍进入提前提示范围（和金环开始收缩同一刻）= arm（亮起脉动）
    m.className = !cue ? 'bh-m dim' : soft ? `bh-m soft${b.time - t <= armT && b.time > t ? ' arm' : ''}${Math.abs(b.time - t) * 1000 <= fight!.windowMs / 2 ? ' hit' : ''}` : `bh-m${b.accent || cueOnly ? ' ac' : ''}${cueOnly && b.time - t <= armT && b.time > t ? ' arm' : ''}${Math.abs(b.time - t) * 1000 <= fight!.windowMs / 2 ? ' hit' : ''}`;
    if (h2) { const k = !cue ? 'dim' : soft ? 'soft' : 'mech'; if (m.dataset.ic !== k) { m.dataset.ic = k; m.innerHTML = H2_ICON[k]; } m.classList.add('h2ic'); if (b.time < t - fight!.windowMs / 2000) m.classList.add('past'); }
    else if (m.dataset.ic) { m.dataset.ic = ''; m.innerHTML = ''; }
  });
  hud.cells.forEach((cell, i) => cell.classList.toggle('on', i < fight!.echo));
  hud.root.classList.toggle('full', fight.burstReady);
  hud.cells.forEach(cell => cell.style.display = bellOn('burst') ? '' : 'none');
  const info = `${c.bpm} BPM`;
  if (hud.info.textContent !== info) hud.info.textContent = info;
}
function showPerfect(sub: string, soft = false) {
  if (!hud) return;
  const el = hud.perfect;
  el.innerHTML = `PERFECT<small>${sub}</small>`;
  el.classList.remove('go'); el.classList.toggle('soft', soft); void el.offsetWidth; el.classList.add('go');
}
function hideHud() { if (hud) hud.root.style.display = 'none'; if (ring) { ring.outer.visible = false; ring.inner.visible = false; } }

// ---------------------------------------------------------------- 地面金环收缩
let ring: { outer: THREE.Mesh; inner: THREE.Mesh; gHard: THREE.BufferGeometry; gSoft: THREE.BufferGeometry } | null = null;
function ringFrame(src: BellSource | null) {
  if (!bellOn('ring') || !src || !CX.player) { if (ring) { ring.outer.visible = false; ring.inner.visible = false; } return; }
  if (!ring) {
    const outer = M.makeRing(GOLD, 0.7), inner = M.makeRing(GOLD2, 0.35);
    outer.renderOrder = inner.renderOrder = 5;
    CX.scene.add(outer, inner); ring = { outer, inner, gHard: outer.geometry, gSoft: new THREE.RingGeometry(0.95, 1, 48) };   // 11-26 软拍：细一档的外环
  }
  const c = src.clock, t = c.t, p = c.period, half = (fight?.windowMs ?? 300) / 2000;
  let k: number, near: boolean, idle = false, soft = false;
  if (bellOn('cueonly')) {
    // 11-25 只判定出招拍：金环只为判定拍收缩（拍前 1 拍开始，到拍点收到最小）；没有临近的判定拍 = 外环隐藏、内环淡显
    const nc = c.nextCue(t - half), lead = p * cueLeadBeats();   // 11-25 提前 2 拍（?off=bellcue2 → 1 拍）
    near = !!nc && Math.abs(nc.time - t) <= half;
    if (nc && nc.time - t <= lead) { k = Math.min(1, Math.max(0, (nc.time - t) / lead)); soft = nc.soft; }   // 11-26 近战软拍：淡细一档（?off=bellmeleesoft 时 soft 恒 false）
    else { k = 1; idle = !near; }
  } else {
    const nb = c.nextBeat(t);
    k = Math.min(1, Math.max(0, (nb - t) / p));
    near = Math.min(Math.abs(c.prevBeat(t) - t), nb - t) <= half;
  }
  const R0 = 0.95, R1 = 3.0;
  const pp = CX.player.pos;
  ring.inner.visible = true; ring.outer.visible = !idle;
  ring.outer.position.set(pp.x, pp.y + 0.07, pp.z); ring.inner.position.set(pp.x, pp.y + 0.06, pp.z);
  ring.outer.scale.setScalar(R0 + (R1 - R0) * k); ring.inner.scale.setScalar(R0);
  const om = ring.outer.material as THREE.MeshBasicMaterial, im = ring.inner.material as THREE.MeshBasicMaterial;
  const g = soft ? ring.gSoft : ring.gHard; if (ring.outer.geometry !== g) ring.outer.geometry = g;
  om.opacity = (near ? 1 : 0.25 + 0.55 * (1 - k)) * (soft ? 0.45 : 1);
  im.opacity = (near ? 0.9 : idle ? 0.12 : 0.3) * (soft ? 0.6 : 1);
}

// ---------------------------------------------------------------- 11-27 hud2ring：金环上的回响 5 段弧 + 翻滚冷却弧（?off=hud2 / hud2ring 关）
// 回响弧：首领战时在金环外圈画 5 段，亮几段 = 回响几层，满层整圈亮；翻滚冷却弧：翻滚冷却中在金环内侧画一段（剩余比例，走完消失），首领战外也显示。
// 游戏里没有单独的「右键重击」键（重击 = 技能 1–4 / 大招命中判定），所以金环上画的是 Shift 翻滚的冷却；训练场有右键重击，画重击冷却。
const H2R = hud2On('hud2ring');
let arcs: { echo: THREE.Mesh[]; dodge: THREE.Mesh; dodgeK: number } | null = null;
const arcMat = (c: number, op: number) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4), transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }); m.userData.outlineParameters = { visible: false }; return m; };
function arcsFrame(src: BellSource | null) {
  if (!H2R || !CX.player || !CX.scene) return;
  if (!arcs) {
    const N = BELL_RULES.echoMax, gap = 0.16, span = (Math.PI * 2) / N;
    const echo = Array.from({ length: N }, (_, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.17, 24, 1, Math.PI / 2 - span * (i + 1) + gap / 2, span - gap), arcMat(GOLD, 0.2)); m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.visible = false; CX.scene.add(m); return m; });
    const dodge = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.81, 48, 1, Math.PI / 2, Math.PI * 2), arcMat(GOLD2, 0.45)); dodge.rotation.x = -Math.PI / 2; dodge.renderOrder = 5; dodge.visible = false; CX.scene.add(dodge);
    arcs = { echo, dodge, dodgeK: -1 };
  }
  const pp = CX.player.pos, fightOn = !!src && !!fight && bellOn('burst') && bellOn('ring');
  arcs.echo.forEach((m, i) => {
    m.visible = fightOn;
    if (!fightOn) return;
    m.position.set(pp.x, pp.y + 0.065, pp.z);
    (m.material as THREE.MeshBasicMaterial).opacity = fight!.burstReady ? 0.95 : i < fight!.echo ? 0.75 : 0.14;
  });
  const cd = CX.dodge.cooldown, left = Math.max(0, CX.dodge.cooldownLeft(CX.T)), k = cd > 0 && left > 0.05 && CX.player.alive ? left / cd : 0;
  arcs.dodge.visible = k > 0;
  if (k > 0) {
    arcs.dodge.position.set(pp.x, pp.y + 0.066, pp.z);
    const q = Math.round(k * 48) / 48;
    if (q !== arcs.dodgeK) { arcs.dodgeK = q; arcs.dodge.geometry.dispose(); arcs.dodge.geometry = new THREE.RingGeometry(0.76, 0.81, 48, 1, Math.PI / 2, Math.max(0.02, Math.PI * 2 * q)); }
  }
}

// ---------------------------------------------------------------- 演出
function goldBurstAt(p: { x: number; z: number }, r: number) {
  if (!bellOn('fx')) return;
  BFX.shockwave(p, r, GOLD, 0.45, 0.14);
  BFX.shockwave(p, r * 0.6, GOLD2, 0.3, 0.2);
  fx('spark', { x: p.x, y: 0.8, z: p.z }, { count: 22, color: GOLD2, color2: GOLD, speed: 6, up: 1.2, gravity: 6, drag: 1.5, life: 0.45, size: 0.3, sizeEnd: 0.05 });
}
/** 金钟虚影：程序车削钟形（不加资源），自上而下压落、放大、淡出 */
let bellGeo: THREE.LatheGeometry | null = null;
function bellGhost(p: { x: number; z: number }, y0: number, bounce = false) {
  if (!bellOn('fx')) return;
  if (!bellGeo) {
    const pts = [[0.05, 2.2], [0.55, 2.15], [0.8, 1.95], [0.9, 1.5], [1.0, 0.9], [1.25, 0.35], [1.55, 0.05], [1.6, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    bellGeo = new THREE.LatheGeometry(pts, 40);
  }
  const mat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  const m = new THREE.Mesh(bellGeo, mat);
  (mat as THREE.Material).userData.outlineParameters = { visible: false };
  m.renderOrder = 6;
  m.position.set(p.x, y0 + 5, p.z);
  if (bounce) {   // 11-25 战斗特写 B（?off=bellcam）：落下 → 触地压扁 → 弹回两下 → 淡出（core/BellCam.ts bellBouncePose）
    live(m, 1.5, k => { const q = bellBouncePose(k), s0 = 1.35 + 0.35 * k; m.position.y = y0 + q.y; m.scale.set(s0 * q.sxz, s0 * q.sy, s0 * q.sxz); m.rotation.y += 0.015; mat.opacity = q.op * 0.6; });
    return;
  }
  live(m, 1.3, k => {
    const drop = Math.min(1, k / 0.25), e = 1 - Math.pow(1 - drop, 3);
    m.position.y = y0 + 5 - 4.2 * e;
    m.scale.setScalar(1.6 + 1.4 * k);
    m.rotation.y += 0.02;
    mat.opacity = (k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75) * 0.55;
  });
}

// ---------------------------------------------------------------- 11-25 战斗特写（core/BellCam.ts；?off=bellslow / bellcam，设置「战斗特写」关 = 两个都关）
/** 特写开关：URL 子开关 + 设置面板「战斗特写」 */
const camFeature = (k: 'slow' | 'cam') => bellOn(k) && CX?.settings?.bellCam !== false;
/** A：完美翻滚子弹时间（只慢玩家 / 特效 / 镜头；首领与节拍时钟走 feel.beatScale，见 main.ts bdt） */
function bulletTime() {
  if (!camFeature('slow')) return;
  const C = BELL_CAM;
  CX.feel.slowMo(C.slowHold, C.slowScale, C.slowIn, C.slowOut, 'dodge');
}
const _proj = new THREE.Vector3();
/** 每帧渲染前：径向模糊强度跟子弹时间曲线走，中心 = 玩家胸口的屏幕位置（没开 / 开关关 = 0，管线不做任何额外渲染） */
export function bellBlurFrame() {
  if (!CX?.pipeline) return;
  const seg = CX.feel.slow;
  const k = BELL.on && seg ? blurOf(seg, slowCurve) : 0;
  if (k <= 0) { if (blurWas) { CX.pipeline.setRadialBlur(0); blurWas = false; } return; }
  let cx = 0.5, cy = 0.5;
  if (CX.player) { _proj.set(CX.player.pos.x, CX.player.pos.y + 1.1, CX.player.pos.z).project(CX.camera); if (_proj.z < 1) { cx = Math.min(0.85, Math.max(0.15, _proj.x * 0.5 + 0.5)); cy = Math.min(0.85, Math.max(0.15, _proj.y * 0.5 + 0.5)); } }
  CX.pipeline.setRadialBlur(k, cx, cy); blurWas = true;
}
let blurWas = false;

/** B：钟鸣爆发特写（真实时间计时；镜头在 main.ts updateCamera 算完跟随机位后由 bellCamFrame 叠加，不改 camYaw / camPitch / camDist） */
let cam: { t0: number; unit: { getPos(): { x: number; z: number } }; y: number } | null = null;
function startBurstCam(src: BellSource, center: { x: number; z: number }) {
  if (!camFeature('cam') || !CX.camera) return;
  const u = src.unit as unknown as { rig?: { root: THREE.Object3D }; pos?: { y: number }; alive: boolean };
  // 首领胸口高度：模型包围盒 60%（拿不到 = 2 米）
  let y = (u.pos?.y ?? CX.player?.pos.y ?? 0) + 2;
  if (u.rig?.root) { const b = new THREE.Box3().setFromObject(u.rig.root); if (isFinite(b.min.y) && b.max.y > b.min.y) y = b.min.y + Math.min(6, (b.max.y - b.min.y) * 0.6); }
  cam = { t0: performance.now(), unit: u.alive ? src.unit : { getPos: () => center }, y };
  const C = BELL_CAM;
  CX.feel.slowMo(C.camSlowHold, C.camSlowScale, C.camSlowIn, C.camSlowOut, 'burst');
}
const _p0 = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _b = new THREE.Vector3(), _p1 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
/**
 * main.ts updateCamera 末尾（跟随机位 + 震屏都算好之后）调用：按 camWeight 在「原跟随机位」与「特写机位」之间插值。
 * 特写机位 = 沿原镜头到首领胸口的视线推近到原距离 × camNear（≥ camMinDist）、朝向首领，视角收窄。权重回到 0 时就是原跟随镜头本身。
 */
export function bellCamFrame() {
  if (!cam) return;
  const camera = CX.camera, t = (performance.now() - cam.t0) / 1000, w = camWeight(t);
  if (t >= BELL_CAM.camDur || !BELL.on) { cam = null; return; }   // 视角：updateCamera 每帧开头会把 fov 设回跟随值，这里不用还原
  const bp = cam.unit.getPos();
  _p0.copy(camera.position); _q0.copy(camera.quaternion);
  _b.set(bp.x, cam.y, bp.z);
  const dist = _p0.distanceTo(_b);
  const want = Math.min(dist, Math.max(BELL_CAM.camMinDist, dist * BELL_CAM.camNear));
  _p1.copy(_p0).sub(_b).setLength(want).add(_b);
  // 推近时别钻进玩家身体：离玩家胸口不到 camClear 米就退回一点（最多退回原机位）
  if (CX.player) { const pp = CX.player.pos; for (let L = want; L < dist && Math.hypot(_p1.x - pp.x, _p1.y - (pp.y + 1.2), _p1.z - pp.z) < BELL_CAM.camClear; L = Math.min(dist, L + 0.4)) _p1.copy(_p0).sub(_b).setLength(L).add(_b); }
  _m.lookAt(_p1, _b, _up); _q1.setFromRotationMatrix(_m);
  camera.position.lerpVectors(_p0, _p1, w);
  camera.quaternion.slerpQuaternions(_q0, _q1, w);
  camera.fov *= 1 - (1 - BELL_CAM.camFov) * w; camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- 11-26 钟声与配乐相位对齐（?off=bellphase）
// 配乐相位零点记成真实时间（performance.now，秒）：曲目 = 播放起点（currentTime 倒推），程序化音乐 = 小节起点；表里 offset 秒加在零点之后。
// 钟走「游戏时间」（含顿帧，判定公平性要求），配乐走真实时间：每次顿帧钟就比配乐慢一点。
// 开战建钟时（还没有判定拍）立刻对齐；之后每帧算偏差，超过 15ms 且没有未过完的判定拍时（钟鸣处决、首领走开等空档）重新对齐。
const phase = { zeroReal: null as number | null, guess: false, key: '', aligned: 0, blocked: 0, lastErrMs: 0, src: '' as string };
const realNow = () => performance.now() / 1000;
/** 读配乐相位 → 零点（真实时间）；没有音乐 = null */
function musicZeroReal(): { zero: number; src: string; bar?: number } | null {
  const m = CX?.audio?.musicPhase?.(); if (!m) return null;
  return { zero: realNow() - m.sec, src: `${m.src}:${m.name}${m.bpm ? '@' + m.bpm : ''}`, bar: m.bar };
}
/** 开战建钟时（core 回调，还没有判定拍）：曲目还在加载 = 先当作「现在开始播」（加载延迟会造成偏差，开播后在空档里纠正） */
function onPhaseEngage(clock: BeatClock, key: string) {
  const z = musicZeroReal();
  phase.key = key; phase.guess = !z; phase.zeroReal = z ? z.zero : realNow(); phase.src = z?.src ?? '（曲目未开播，按开战时刻）';
  const off = clock.table.offset ?? 0;
  if (clock.alignPhase(clock.t - (realNow() - phase.zeroReal) + off)) phase.aligned++;
}
/** 每帧：重新读零点（曲目开播 / 循环 / 换曲会变），钟落后超过 15ms 就在空档对齐 */
function phaseFrame(src: BellSource) {
  if (!bellOn('phase') || phase.key !== src.key || phase.zeroReal === null) return;
  const z = musicZeroReal();
  if (z) {
    // 曲目开播 / 循环回到开头 / 换了曲 → 新零点；程序化音乐每小节读到的零点差整小节，算同一个零点（不然每小节都要重新对齐）
    let d = z.zero - phase.zeroReal; if (z.bar) d = ((d % z.bar) + z.bar * 1.5) % z.bar - z.bar / 2;
    if (phase.guess || z.src !== phase.src || Math.abs(d) > 0.05) { phase.zeroReal = z.zero; phase.guess = false; phase.src = z.src; }
  }
  const c = src.clock, zero = c.t - (realNow() - phase.zeroReal) + (c.table.offset ?? 0);
  const err = c.phaseErr(zero); phase.lastErrMs = Math.round(err * 1000);
  if (Math.abs(err) > 0.015) { if (c.alignPhase(zero)) phase.aligned++; else phase.blocked++; }
}

// ---------------------------------------------------------------- 难度（脚本首领登记时自带；BossBrain 首领按当前副本补）
function webDiff(): BellDifficulty { return (dgxRun()?.diff as BellDifficulty | undefined) ?? 'normal'; }

const listener: BellListener = {
  onBeat: (b: BeatTick, src) => {
    if (bellOn('cueonly')) { if (src.clock.isCue(b.time)) bell(toneOf(src), 0.04, 1.4); else bell(toneOf(src), 0.006, 0.25, 2); return; }   // 判定拍响钟、空拍轻点
    if (b.accent) bell(toneOf(src), 0.035, 1.4); else bell(toneOf(src), 0.012, 0.35, 2);
  },
  onPerfect: (r: JudgeResult, echo, src) => {
    const sub = bellOn('burst') ? `回响 ${echo}/${BELL_RULES.echoMax}` : (r.kind === 'dodge' ? '拍点翻滚' : '拍点重击');
    if (bellOn('hud')) showPerfect(sub, !!r.soft);
    bell(toneOf(src), 0.12, 1.6, 1.5);
    if (r.kind === 'dodge') bulletTime();   // 11-25 战斗特写 A（?off=bellslow）
    const pp = r.kind === 'heavy' ? src.unit.getPos() : CX.player.getPos();
    goldBurstAt(pp, r.kind === 'heavy' ? 4.5 : 3.2);
    if (bellOn('feel')) {
      // 打击感放大：顿帧 ×1.5、震屏 ×1.6。重击按 heavy 基准；翻滚没有命中，顿帧按普攻命中（40ms）、震屏按暴击基准
      const heavy = r.kind === 'heavy';
      const stop = (heavy ? FEEL_TABLE.heavy.stop : FEEL_TABLE.hit.stop) * BELL_RULES.perfectStopMul;
      const shake = (heavy ? FEEL_TABLE.heavy.shake : FEEL_TABLE.crit.shake) * BELL_RULES.perfectShakeMul;
      const dir = heavy ? { x: pp.x - CX.player.pos.x, z: pp.z - CX.player.pos.z } : undefined;
      CX.feel.emitRaw(stop, shake, 0.08, dir, heavy ? 'heavy' : 'hit');
    }
  },
  onEchoFull: src => { bell(toneOf(src), 0.1, 2.2, 0.75); CX.toast('回响已满：按 V 释放「钟鸣爆发」', '#ffd060'); },
  onBurst: (center, radius, src) => {
    bell(toneOf(src), 0.32, 3.2, 0.5); bell('deep', 0.2, 3.6, 0.5);
    const y = CX.player?.pos.y ?? 0;
    const camOn = camFeature('cam');
    // 11-25 战斗特写 B：金钟虚影落在首领身上并弹回；镜头推近首领 + 慢放（?off=bellcam / 设置「战斗特写」关 = 原演出）
    if (camOn) { const u = src.unit; bellGhost(u.alive ? u.getPos() : center, y, true); startBurstCam(src, center); }
    else bellGhost(center, y);
    if (bellOn('fx')) {
      BFX.shockwave(center, radius, GOLD, 0.6, 0.12);
      window.setTimeout(() => BFX.shockwave(center, radius * 1.25, GOLD2, 0.7, 0.08), 160);
      window.setTimeout(() => BFX.shockwave(center, radius * 0.7, GOLD, 0.5, 0.2), 320);
      BFX.pillar(center, 1.6, 10, GOLD, 0.9);
      fx('star', { x: center.x, y: 1.2, z: center.z }, { count: 1, color: 0xffffff, color2: GOLD, speed: 0, up: 0, life: 0.3, size: 6, sizeEnd: 1 });
      fx('spark', { x: center.x, y: 0.6, z: center.z }, { count: 60, color: GOLD2, color2: GOLD, radius: 1, speed: 10, up: 1.5, gravity: 5, drag: 1.2, life: 0.8, size: 0.35, sizeEnd: 0.05 });
    }
    CX.feel.emit('ultimate', 1.2);
  },
  onExecStart: (u, sec) => {
    CX.yell(`钟鸣处决！${sec} 秒内首领受到伤害 +${Math.round(BELL_RULES.execVuln * 100)}%`, '#ffd060', sec);
    const p = u.getPos(); goldBurstAt(p, 5);
  },
};

// ---------------------------------------------------------------- 对外
export function bindBellBeat(c: Ctx) {
  CX = c;
  if (!BELL.on) return;
  buildHud();
  loadSkillFeelFromEnv();
  setBellPhaseHook(onPhaseEngage);   // 11-26 钟声与配乐相位对齐（bellPhaseEngage 里看 ?off=bellphase）
  (window as unknown as { __bellbeat?: unknown }).__bellbeat = {
    flags: BELL, get fight() { return fight; }, get stats() { return fight?.stats ?? null; }, get phase() { return { ...phase }; },
    loadSkillFeel: (json: unknown) => SKILL_FEEL.load(json), skillFeel: SKILL_FEEL,
  };
}

/** 主循环每帧（在 updateRaid / updateEnemies 之后）：挑当前首领钟、推 HUD / 金环 / 拍点音效 */
export function bellTick(dt: number) {
  if (!BELL.on || !CX?.started || !CX.player) return;
  const src = bellActive();
  arcsFrame(src && fight && fight.src === src ? src : null);   // 11-27 hud2ring（开关关 = 直接返回）
  if (!src) { if (fight) fight = null; hideHud(); return; }
  if (!fight || fight.src !== src) {
    if (src.diff === undefined) src.diff = webDiff();
    fight = new BellBeatFight(src, listener); lastT = src.clock.t;
  }
  const t = src.clock.t;
  if (t < lastT) lastT = t;
  const crossed = t > lastT ? src.clock.beats(lastT + 1e-9, t) : [];
  lastT = t;
  fight.update(dt, crossed);
  phaseFrame(src);   // 11-26 钟声与配乐相位对齐（?off=bellphase）
  hudFrame(src); ringFrame(src);
}

/** 翻滚成功开始时（main.ts tryDodge） */
export function bellOnDodge() { if (BELL.on && fight) fight.judge('dodge'); }

/**
 * 技能命中结算后（casting.ts applyHits）：
 *  1) 外部技能手感表有这个技能 → 按表给顿帧 / 震屏（缺字段回退现有值）；
 *  2) 重击（技能 1~4 / 大招，表里可用 heavy 改）命中首领 → 送完美判定（窗口可被表里 perfectWindowMs 覆盖）。
 *     11-26 Castwright：有 judge 段的技能 = 重击类判定（近战软拍开着时只对机制拍判定，软拍上 = 空拍）；
 *     judge 段 beat.tolerance 乘难度窗口（tight ×0.75 / normal ×1 / loose ×1.25，?off=cwtol 关）。
 */
export function bellOnHit(s: ResolvedSkill, hits: Enemy[], dir?: { x: number; z: number }) {
  if (!BELL.on) return;
  const ext = SKILL_FEEL.get(s.baseId);
  if (ext && (ext.hitstopMs !== undefined || ext.shake !== undefined)) {
    const f = SKILL_FEEL.resolve(s);
    CX.feel.emitRaw(f.hitstopMs / 1000, f.shake, 0.08, dir);
  }
  if (!fight || !hits.some(h => h.isBoss || (h as unknown) === fight!.src.unit)) return;
  const f = SKILL_FEEL.resolve(s);
  if (!f.heavy) return;
  fight.judge('heavy', judgeWindowOf(f, fight.windowMs));
}

/**
 * 11-25 完美重击伤害 +BELL_RULES.perfectHeavyDmg（?off=bellheavy 关）：结算前看这一下重击是否落在窗口内（无副作用，
 * 结算后 bellOnHit 照旧判定），是就在这次结算期间给 fx.preDeal 外面临时串一层：只放大玩家打首领（当前节拍源 / isBoss）的伤害。
 */
export function bellHeavyScope<T>(s: ResolvedSkill, targets: Enemy[], run: () => T): T {
  if (!BELL.on || !fight || !bellOn('heavy') || !targets.some(h => h.isBoss || (h as unknown) === fight!.src.unit)) return run();
  const f = SKILL_FEEL.resolve(s);
  if (!f.heavy) return run();
  const mul = fight.heavyDamageMul(judgeWindowOf(f, fight.windowMs));   // 同 bellOnHit 的窗口（含 Castwright tolerance）
  if (mul === 1) return run();
  const fxs = CX.fx, prev = fxs.preDeal, P = CX.player, boss = fight.src.unit;
  fxs.preDeal = (t, amt, el, src, crit, tick) => {
    const a = prev ? prev(t, amt, el, src, crit, tick) : amt;
    return src === (P as unknown) && !tick && (t === boss || (t as unknown as Enemy).isBoss) ? a * mul : a;
  };
  try { return run(); } finally { fxs.preDeal = prev; }
}

/** 外部技能手感表的击退距离（没有表 = 原技能效果里的值，行为不变） */
export function skillFeelKnockback(s: ResolvedSkill, orig: number | undefined): number {
  const ext = BELL.on ? SKILL_FEEL.get(s.baseId) : undefined;
  return ext?.knockback ?? orig ?? 0;
}

/** 11-27 hud2：钟 V 的显示状态（on = 爆发可用；active = 正在打钟鸣首领；没有在打 = 回响 0、不发光） */
export function bellHudState() { return { on: BELL.on && bellOn('burst'), active: !!fight, echo: fight?.echo ?? 0, max: BELL_RULES.echoMax, ready: !!fight?.burstReady }; }

/** V 键 / 回响格上的按钮 */
export function bellBurstKey(): boolean {
  if (!BELL.on || !fight || !CX.player?.alive) return false;
  if (!bellOn('burst')) return false;
  if (!fight.burstReady) { CX.toast(`回响 ${fight.echo}/${BELL_RULES.echoMax}：${bellOn('cueonly') ? '在首领出招的钟铃拍上（金环收到最小时）' : '在钟声拍点上'}翻滚或重击命中首领来积累`, '#d8c090'); return false; }
  return fight.burst(CX.player.getPos(), CX.enemies as unknown as Iterable<import('../core/Combat').CombatUnit>);
}

/** 外部技能手感 JSON：?skillfeel=<网址>（同源 JSON）或 localStorage darkrock_skillfeel（JSON 文本）；?off=skillfeel 不读 */
function loadSkillFeelFromEnv() {
  if (!bellOn('skillfeel')) return;
  try {
    const ls = localStorage.getItem('darkrock_skillfeel');
    if (ls) { const r = SKILL_FEEL.load(ls); console.info('[skillfeel] localStorage', r); }
    const url = new URLSearchParams(location.search).get('skillfeel');
    if (url) fetch(url).then(r => r.text()).then(t => console.info('[skillfeel]', url, SKILL_FEEL.load(t))).catch(e => console.warn('[skillfeel] 读取失败', e));
  } catch { /* 没有 localStorage / location：用回退值 */ }
}
