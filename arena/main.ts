// ========== 节拍训练场（11-25）：独立单 HTML，双击浏览器打开，测打击感与钟鸣节拍 ==========
// 规则全部复用游戏真实代码（不另写一套）：
//   core/BellBeat（节拍时钟 / 出招量化 / 判定 / 回响 / 爆发 / 处决）、core/BossBrain（首领 AI + 出招对齐拍点）、core/Dodge（翻滚）、
//   core/HitFeel（顿帧 / 震屏）、core/SkillFeel（Castwright 导出包读取层）+ core/CwFeel（hitFeel 分段打击感执行器，同游戏）、core/Combat（伤害结算 / 状态）、data/bell_beats（44 条节拍表）。
//   Castwright：拖入 bundle.json（或单个时间轴 / 技能 JSON），左 / 右键套用某技能 id 后按 hitFeel 段驱动打击感、用 vfx-three 播时间轴特效（arena/cwarena.ts）；?cw=1 连本机 cw serve 热改。
// 画面只用 three.js 程序几何（胶囊玩家、方块 / 大胶囊首领、地面网格），不读游戏美术包；表现层（HUD / 金环 / 冲击波 / 钟声 / 顿帧 / 震屏）
// 按 src/web/bellbeat.ts 移植——那个文件依赖游戏的 Ctx / bossfx / vfx / models，不能直接打进来，这里用同样的 CSS、数值和时序重画。
// 不 import src/dlc：资料片首领只读 bell_beats 表（按名字登记），机制用训练场通用 4 招。
// URL：?boss=<表 key 或名字>&diff=normal|heroic|200|150&bpm=<倍率>&off=<同游戏的 ?off= 开关，含 cwfeel>&cw=1（连本机 cw serve，可加 &cwws= / &cwhttp=，只认本机地址）
import * as THREE from 'three';
import { BELL, BELL_RULES, BeatClock, BeatTick, BellBeatFight, BellBeatTable, BellDifficulty, BellListener, BellSource, BellTone, JudgeResult, bellActive, bellClearAll, bellFlagsFromOff, bellOn, cueLeadBeats, judgeAt, windowFor } from '../src/core/BellBeat';
import { BossBrain, BossDef, BossIntent } from '../src/core/BossBrain';
import { CombatUnit, CombatWorld, EffectSystem, Faction, Pos, StatusSet } from '../src/core/Combat';
import { DodgeRoll } from '../src/core/Dodge';
import { FEEL_TABLE, HitFeel, slowCurve } from '../src/core/HitFeel';
import { BELL_CAM, bellBouncePose, blurOf, camWeight } from '../src/core/BellCam';   // 11-25 战斗特写（同游戏数值 / 曲线）
import { CWTOL, SKILL_FEEL, ResolvedFeel, judgeWindowOf } from '../src/core/SkillFeel';
import { cwArena } from './cwarena';
declare const __CW_SELFTEST__: string;   // arena/build.mjs 内嵌的自检导出包（arena/cw_selftest）
import type { Element, ResolvedSkill, SkillDef } from '../src/core/types';
import { BELL_BEATS, RAID_BELL_BEATS } from '../src/data/bell_beats';
import { SKILLS } from '../src/data/warrior';
import { BOSS_GROK, BOSS_GROK_HP } from '../src/data/dungeon_darkrock';
import { BOSS_ROTROOT, BOSS_ROTROOT_HP } from '../src/data/dungeon_swamp';
import { WORLD_BOSSES } from '../src/data/world_bosses';

const Q = new URLSearchParams(location.search);
bellFlagsFromOff(Q.get('off') ?? '');
// 11-27 新 HUD「hud2」（同游戏 src/web/hud2*.ts；?off=hud2 回旧 HUD，子开关 hud2boss / hud2ring）：首领条放顶部 + 节拍轴紧贴下方（判定线居中、右往左流、出招图标）、
//   钟 V（回响 5 颗小菱形，满层发光）、金环上的回响 5 段弧 + 右键重击冷却弧。训练场不能引用 src/web，样式在 arena/index.html 里另写一份同款。
const H2OFF = (Q.get('off') ?? '').split(',').map(x => x.trim());
const H2 = !H2OFF.includes('hud2'), H2B = H2 && !H2OFF.includes('hud2boss'), H2R = H2 && !H2OFF.includes('hud2ring');
if (H2) document.body.classList.add('hud2');
if (H2B) document.body.classList.add('h2boss');
if (H2B && !H2OFF.includes('hud2icon')) document.body.classList.add('h2ic2');   // 11-27 出招图标深色圆底（同游戏 ?off=hud2icon）
const H2_ICON: Record<string, string> = {
  mech: '<svg viewBox="0 0 24 24"><path d="M12 3c.8 0 1.3.5 1.3 1.2v.6c3.2.7 5 3.4 5 7v4c0 1.4.8 2.5 2.2 3.5v1.1H3.5v-1.1C4.9 18.3 5.7 17.2 5.7 15.8v-4c0-3.6 1.8-6.3 5-7v-.6C10.7 3.5 11.2 3 12 3z" fill="currentColor"/></svg>',
  soft: '<svg viewBox="0 0 24 24"><path d="M4 18c5-1 11-5 15-13-1 6-5 12-13 15z" fill="currentColor"/></svg>',
  dim: '',
};
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------- 首领清单（44 条节拍表）
interface BossEntry { key: string; label: string; table: BellBeatTable; def: BossDef | null; hp: number; group: 'brain' | 'raid' }
const REAL: Record<string, { def: BossDef; hp: number }> = { [BOSS_GROK.name]: { def: BOSS_GROK, hp: BOSS_GROK_HP }, [BOSS_ROTROOT.name]: { def: BOSS_ROTROOT, hp: BOSS_ROTROOT_HP } };
for (const w of Object.values(WORLD_BOSSES)) REAL[w.boss.name] = { def: w.boss, hp: w.mob.hp };
const RAID_NAMES: Record<string, string> = { gorak: '熔心王座·戈拉克', twins: '熔心王座·双子', samur: '熔心王座·萨穆尔', priest: '熔心王座·祭司', valkaz: '熔心王座·瓦尔卡兹', keeper: '永霜墓穴·守墓人', vesra: '永霜墓穴·维丝拉', wyrm: '永霜墓穴·冰龙', knights: '永霜墓穴·骑士团', ithran: '永霜墓穴·伊瑟兰', kasra: '沙葬王陵·卡斯拉', rashid: '沙葬王陵·拉希德', setekh: '沙葬王陵·塞特赫', warden: '沙葬王陵·守陵者', trolls: '巨魔冰窟·巨魔', urga: '巨魔冰窟·乌尔加', holger: '巨魔冰窟·霍尔格', heart: '巨魔冰窟·冰心', overseer: '灰烬铸造厂·监工', golem: '灰烬铸造厂·魔像', master: '灰烬铸造厂·熔铸大师', statue: '灰烬铸造厂·雕像' };
const BOSSES: BossEntry[] = [
  ...Object.values(BELL_BEATS).map(t => ({ key: t.key, label: t.key, table: t, def: REAL[t.key]?.def ?? null, hp: REAL[t.key]?.hp ?? 6000, group: 'brain' as const })),
  ...Object.values(RAID_BELL_BEATS).map(t => ({ key: t.key, label: `${RAID_NAMES[t.key] ?? t.key}（${t.key}）`, table: t, def: null, hp: 6000, group: 'raid' as const })),
];
/** 没有可用 BossDef（资料片 / 脚本首领）：训练场通用 4 招，阶段数 = 节拍表阶段数，机制间隔 = 4 拍 */
function genericDef(e: BossEntry): BossDef {
  const n = e.table.phases.length, p0 = 60 / e.table.phases[0].bpm;
  const all = ['slam', 'nova', 'bolt', 'pool'];
  return {
    name: e.key, globalCooldown: Math.max(1.6, +(p0 * 4).toFixed(2)),
    config: { aggroRange: 99, attackRange: 2.6, attackDamage: 30, attackInterval: 2, moveSpeed: 3.2, leashRange: 999, patrolRadius: 0 },
    abilities: [
      { id: 'slam', kind: 'groundSlam', name: '钟锤砸地', cooldown: 6, telegraph: 1.5, radius: 3, damage: 120, element: 'physical' },
      { id: 'nova', kind: 'groundSlam', name: '钟声震荡', cooldown: 11, telegraph: 1.9, radius: 5.5, damage: 160, element: 'arcane', atSelf: true },
      { id: 'bolt', kind: 'cast', name: '鸣钟读条', cooldown: 14, castTime: 2.4, damage: 200, element: 'shadow', lockout: 2 },
      { id: 'pool', kind: 'poisonZone', name: '铜锈', cooldown: 13, radius: 2.6, duration: 6, dps: 20, element: 'nature', count: 2, spread: 5 },
    ],
    phases: Array.from({ length: n }, (_, i) => ({ name: `第 ${i + 1} 阶段`, hpBelow: i === 0 ? 1 : +(1 - i / n).toFixed(3), abilities: all.slice(0, Math.min(4, 2 + i)) })),
  };
}

// ---------------------------------------------------------------- 可调参数（面板 / URL）
const P = {
  bossKey: '', diff: 'normal' as BellDifficulty, bpmMul: 1, heavyCd: 2, mute: false,
  winMs: null as number | null,   // 完美窗口（总宽毫秒，100~400）；null = 按难度（普通 300 / 英雄起 200；?off=bellwide 200 / 150）
  feelL: '', feelR: '',   // 左 / 右键套用的手感 id（空 = 技能自身 id）
};
{
  const b = Q.get('boss'); const hit = b ? BOSSES.find(x => x.key === b || x.label === b || x.label.includes(b)) : null;
  P.bossKey = (hit ?? BOSSES.find(x => x.key === '铸钟巨像') ?? BOSSES[0]).key;
  const d = (Q.get('diff') ?? '').toLowerCase(); if (d === 'heroic' || d === 'hard' || d === '150' || d === 'epic' || d === 'nightmare') P.diff = 'heroic';
  const m = parseFloat(Q.get('bpm') ?? ''); if (Number.isFinite(m) && m > 0) P.bpmMul = Math.min(2, Math.max(0.4, m));
  const w = parseFloat(Q.get('win') ?? ''); if (Number.isFinite(w) && w > 0) P.winMs = Math.round(Math.min(400, Math.max(100, w)));
}

// ---------------------------------------------------------------- 战斗单位
class Unit implements CombatUnit {
  status = new StatusSet(); hp: number; ccImmune: boolean; dmgTaken = 0; hitsTaken = 0;
  onInterrupt?: () => boolean;
  onDamaged?: (a: number, el: Element, src: CombatUnit | null, crit?: boolean, tick?: boolean) => void;
  onImmune?: () => void;
  constructor(public uid: string, public faction: Faction, public maxHp: number, public pos: Pos, boss = false) { this.hp = maxHp; this.ccImmune = boss; }
  get alive() { return this.hp > 0; }
  getPos() { return this.pos; }
}

// ---------------------------------------------------------------- three 场景
const canvas = $<HTMLCanvasElement>('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14110d); scene.fog = new THREE.Fog(0x14110d, 30, 70);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xfff0d8, 0x302418, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(8, 16, 6); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: 0x2a241c }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const grid = new THREE.GridHelper(80, 40, 0x6a5630, 0x3c3220); (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = 0.6; grid.position.y = 0.01; scene.add(grid);
const arenaRing = new THREE.Mesh(new THREE.RingGeometry(19.6, 20, 96), new THREE.MeshBasicMaterial({ color: 0x8a6a30 })); arenaRing.rotation.x = -Math.PI / 2; arenaRing.position.y = 0.02; scene.add(arenaRing);
const ARENA_R = 19.5;

const pMesh = new THREE.Group();
{ const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 12), new THREE.MeshLambertMaterial({ color: 0x4a8ad8 })); body.position.y = 0.9; pMesh.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0xffd060 })); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.1, 0.5); pMesh.add(nose); }
scene.add(pMesh);
let bMesh: THREE.Group = new THREE.Group(); let bMat: THREE.MeshLambertMaterial;
const TONE_COLOR: Record<BellTone, number> = { bronze: 0xa8743a, deep: 0x5a4a8a, cracked: 0x8a6a5a, silver: 0xa8b8c8, tide: 0x3a8a9a, ember: 0xc0502a };
function buildBossMesh(e: BossEntry) {
  scene.remove(bMesh);
  bMesh = new THREE.Group();
  bMat = new THREE.MeshLambertMaterial({ color: TONE_COLOR[e.table.tone ?? 'bronze'], emissive: 0x000000 });
  const cap = e.table.source === 'hand';   // 手写（钟系）= 大胶囊；推导 = 方块
  const body = cap ? new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 1.8, 6, 16), bMat) : new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), bMat);
  body.position.y = cap ? 2.0 : 1.3; bMesh.add(body);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.25, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd060 })); eye.position.set(0, cap ? 2.6 : 1.9, cap ? 1.05 : 1.12); bMesh.add(eye);
  scene.add(bMesh);
}

// ---------------------------------------------------------------- 特效（按 web/bellbeat.ts 的 bossfx.shockwave / pillar / fx('spark') / bellGhost 移植）
interface Live { obj: THREE.Object3D; t: number; dur: number; f: (k: number, dt: number) => void; real?: boolean }
const lives: Live[] = [];
function live(obj: THREE.Object3D, dur: number, f: (k: number, dt: number) => void) { scene.add(obj); lives.push({ obj, t: 0, dur, f }); }
function ringMesh(r0: number, r1: number, color: number, op = 1) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; return m;
}
const GOLD = 0xffd060, GOLD2 = 0xfff0b0;
function shockwave(p: Pos, r: number, color: number, life: number, width: number) {
  const m = ringMesh(1 - width, 1, color); m.position.set(p.x, 0.08, p.z);
  live(m, life, k => { const s = 0.2 + r * (1 - Math.pow(1 - k, 2)); m.scale.setScalar(s); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
}
function pillar(p: Pos, r: number, h: number, color: number, life: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.2, h, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.position.set(p.x, h / 2, p.z);
  live(m, life, k => { m.scale.set(1 - 0.6 * k, 1, 1 - 0.6 * k); (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k); });
}
function sparks(p: { x: number; y: number; z: number }, n: number, speed: number, up: number, color: number, life: number, size = 0.3) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel: number[] = [];
  for (let i = 0; i < n; i++) { pos.set([p.x, p.y, p.z], i * 3); const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6); vel.push(Math.cos(a) * s, up * (0.5 + Math.random()) * 3, Math.sin(a) * s); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  live(m, life, (k, dt) => { for (let i = 0; i < n; i++) { vel[i * 3 + 1] -= 6 * dt; for (let j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt; } g.attributes.position.needsUpdate = true; (m.material as THREE.PointsMaterial).opacity = 1 - k; });
}
function goldBurstAt(p: Pos, r: number) {
  if (!bellOn('fx')) return;
  shockwave(p, r, GOLD, 0.45, 0.14); shockwave(p, r * 0.6, GOLD2, 0.3, 0.2);
  sparks({ x: p.x, y: 0.8, z: p.z }, 22, 6, 1.2, GOLD2, 0.45);
}
let bellGeo: THREE.LatheGeometry | null = null;
function bellGhost(p: Pos, bounce = false) {
  if (!bellOn('fx')) return;
  bellGeo ??= new THREE.LatheGeometry([[0.05, 2.2], [0.55, 2.15], [0.8, 1.95], [0.9, 1.5], [1.0, 0.9], [1.25, 0.35], [1.55, 0.05], [1.6, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const mat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const m = new THREE.Mesh(bellGeo, mat); m.position.set(p.x, 5, p.z);
  // 11-25 战斗特写 B：落下 → 压扁 → 弹回两下 → 淡出（同 web/bellbeat.ts，core/BellCam.ts bellBouncePose）
  if (bounce) { live(m, 1.5, k => { const q = bellBouncePose(k), s0 = 1.35 + 0.35 * k; m.position.y = q.y; m.scale.set(s0 * q.sxz, s0 * q.sy, s0 * q.sxz); m.rotation.y += 0.015; mat.opacity = q.op * 0.6; }); return; }
  live(m, 1.3, k => { const e = 1 - Math.pow(1 - Math.min(1, k / 0.25), 3); m.position.y = 5 - 4.2 * e; m.scale.setScalar(1.6 + 1.4 * k); m.rotation.y += 0.02; mat.opacity = (k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75) * 0.55; });
}
/** 命中范围示意（手感表 hitbox 改了能一眼看到） */
function hitboxFlash(f: ResolvedFeel, at: Pos, face: Pos) {
  const hb = f.hitbox, col = f.heavy ? 0xff9a40 : 0x80c0ff;
  let m: THREE.Mesh;
  if (hb.shape === 'cone') { const r = hb.radius ?? 3, a = THREE.MathUtils.degToRad(hb.angleDeg ?? 90); m = new THREE.Mesh(new THREE.CircleGeometry(r, 32, -a / 2, a), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(face.z, face.x); }
  else if (hb.shape === 'line' || hb.shape === 'box' || hb.shape === 'single' || hb.shape === 'projectile') { const L = hb.length ?? 2.5, W = hb.width ?? (hb.radius ? hb.radius * 2 : 1.2); m = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); m.geometry.translate(0, L / 2, 0); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(face.z, face.x) - Math.PI / 2; }
  else { m = ringMesh(0, hb.radius ?? 3, col, 0.3); m.material = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }); }
  m.position.set(at.x + (hb.offsetX ?? 0), 0.05, at.z + (hb.offsetZ ?? 0));
  live(m, 0.18, k => { (m.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - k); });
}

// ---------------------------------------------------------------- 钟声（合成；对应 GameAudio.extTone：正弦 + 指数衰减，钟的非整数泛音）
const TONES: Record<BellTone, { f: number; partials: number[] }> = {
  bronze: { f: 392, partials: [1, 2.0, 2.76, 5.4] }, deep: { f: 196, partials: [1, 2.0, 2.4, 3.0, 4.2] }, cracked: { f: 330, partials: [1, 2.13, 2.9, 4.7] },
  silver: { f: 659, partials: [1, 2.0, 3.0, 5.4] }, tide: { f: 294, partials: [1, 2.0, 2.76, 5.4] }, ember: { f: 262, partials: [1, 2.0, 2.76, 4.1] },
};
let AC: AudioContext | null = null, master: GainNode | null = null;
function audioInit() { if (AC) { if (AC.state === 'suspended') void AC.resume(); return; } try { AC = new AudioContext(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination); } catch { AC = null; } }
function tone(f: number, dur: number, gain: number, a = 0.003) {
  if (!AC || !master || P.mute) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + a + dur + 0.05);
}
function bell(tn: BellTone, gain: number, dur: number, pitch = 1) {
  if (!bellOn('sfx')) return;
  const t = TONES[tn] ?? TONES.bronze;
  t.partials.forEach((m, i) => tone(t.f * pitch * m, dur / (1 + i * 0.6), gain / (1 + i * 0.9)));
}
const thud = (g = 0.15) => tone(90, 0.12, g, 0.002);

// ---------------------------------------------------------------- HUD（web/bellbeat.ts 同款：底部钟铃时间轴 + 回响 5 格 + PERFECT）
const HORIZON = 2.4, J = H2B ? 0.5 : 0.16;   // 11-27 hud2boss：判定线居中
const hud = { root: $('bell-hud'), track: $('bh-track'), win: $('bh-win'), info: $('bh-info'), perfect: $('bell-perfect'), btn: $('bh-btn'), cells: [] as HTMLElement[], marks: [] as HTMLElement[] };
{ const row = $('bh-row'); for (let i = 0; i < BELL_RULES.echoMax; i++) { const c = document.createElement('div'); c.className = 'bh-c'; row.insertBefore(c, hud.btn); hud.cells.push(c); }
  for (let i = 0; i < (H2B ? 28 : 16); i++) { const m = document.createElement('div'); m.className = 'bh-m'; m.style.display = 'none'; hud.track.appendChild(m); hud.marks.push(m); }
  hud.btn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doBurst(); }); }
const cwMarks: HTMLElement[] = [];
for (let i = 0; i < 8; i++) { const m = document.createElement('div'); m.className = 'bh-cw'; m.style.display = 'none'; hud.track.appendChild(m); cwMarks.push(m); }
function hudFrame() {
  h2Frame();
  if (!fight || !bellOn('hud')) { hud.root.style.display = 'none'; return; }
  hud.root.style.display = 'block';
  const c = fight.clock, t = c.t, W = hud.track.clientWidth || 440;
  const H = Math.max(HORIZON, c.period * (cueLeadBeats() + 0.6));   // 慢拍 / BPM 倍率低时也看得到提前提示的那几拍（同 web/bellbeat.ts）
  hud.win.style.width = `${Math.max(4, (fight.windowMs / 1000) / H * W * (1 - J))}px`;
  // 只判定出招拍（?off=bellcueonly 关）：判定拍 = 钟铃，空拍弱化成小点（同 web/bellbeat.ts）
  const cueOnly = bellOn('cueonly');
  const beats = c.beats(t - (H2B ? H : 0.25), t + H), armT = c.period * cueLeadBeats();   // hud2boss：判定线左边也看得到刚过去的拍
  hud.marks.forEach((m, i) => {
    const b = beats[i]; if (!b) { m.style.display = 'none'; return; }
    const x = J + (b.time - t) / H * (1 - J);
    m.style.display = x < -0.02 || x > 1.02 ? 'none' : 'block';
    m.style.left = `${(x * 100).toFixed(2)}%`;
    const cue = !cueOnly || c.isCue(b.time);
    const soft = cue && cueOnly && c.isSoft(b.time);   // 11-26 近战软拍（?off=bellmeleesoft）：更小更淡，不脉动（同 web/bellbeat.ts）
    m.className = !cue ? 'bh-m dim' : soft ? `bh-m soft${b.time - t <= armT && b.time > t ? ' arm' : ''}${Math.abs(b.time - t) * 1000 <= fight!.windowMs / 2 ? ' hit' : ''}` : `bh-m${b.accent || cueOnly ? ' ac' : ''}${cueOnly && b.time - t <= armT && b.time > t ? ' arm' : ''}${Math.abs(b.time - t) * 1000 <= fight!.windowMs / 2 ? ' hit' : ''}`;
    if (H2B) { const k = !cue ? 'dim' : soft ? 'soft' : 'mech'; if (m.dataset.ic !== k) { m.dataset.ic = k; m.innerHTML = H2_ICON[k]; } m.classList.add('h2ic'); if (b.time < t - fight!.windowMs / 2000) m.classList.add('past'); }
  });
  // Castwright：即将触发的 hitFeel 段（青 = 普通段，金框 = 节拍判定点）画在同一条拍轴上
  const pend = cw.pending();
  cwMarks.forEach((m, i) => {
    const p = pend[i]; if (!p) { m.style.display = 'none'; return; }
    const x = J + p.dt / H * (1 - J);
    m.style.display = x < -0.02 || x > 1.02 ? 'none' : 'block';
    m.style.left = `${(x * 100).toFixed(2)}%`;
    m.className = `bh-cw${p.judge ? ' judge' : ''}${p.beat ? '' : ' free'}`;
  });
  hud.cells.forEach((cell, i) => { cell.classList.toggle('on', i < fight!.echo); cell.style.display = bellOn('burst') ? '' : 'none'; });
  hud.root.classList.toggle('full', fight.burstReady);
  const info = `${c.bpm} BPM · ±${fight.windowMs / 2}ms`; if (hud.info.textContent !== info) hud.info.textContent = info;
}
/** 11-27 hud2：顶部首领名 + 细血条、钟 V（回响 5 颗小菱形，满层发光） */
const h2 = { boss: $('h2-boss'), name: $('h2-bname'), hp: $('h2-bhp'), bell: $('h2-bell'), pips: [] as HTMLElement[] };
if (H2) { const box = h2.bell.querySelector('.pips') as HTMLElement; for (let i = 0; i < BELL_RULES.echoMax; i++) { const e = document.createElement('i'); box.appendChild(e); h2.pips.push(e); } h2.bell.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doBurst(); }); }
function h2Frame() {
  if (!H2) return;
  h2.boss.style.display = H2B && boss ? 'block' : 'none';
  if (H2B && boss) { const nm = entry.label; if (h2.name.textContent !== nm) h2.name.textContent = nm; h2.hp.style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`; }
  const on = BELL.on && bellOn('burst');
  h2.bell.style.display = on ? '' : 'none';
  h2.pips.forEach((p, i) => p.classList.toggle('on', !!fight && i < fight.echo));
  h2.bell.classList.toggle('act', !!fight); h2.bell.classList.toggle('full', !!fight?.burstReady);
}
function showPerfect(sub: string, soft = false) { const el = hud.perfect; el.innerHTML = `PERFECT<small>${sub}</small>`; el.classList.remove('go'); el.classList.toggle('soft', soft); void el.offsetWidth; el.classList.add('go'); }
let toastT = 0;
function toast(s: string, color = '#ffd060', sec = 2.2) { const el = $('toast'); el.textContent = s; el.style.color = color; el.style.opacity = '1'; toastT = sec; }
function floatText(p: Pos, s: string, color: string, big = false) {
  const el = document.createElement('div'); el.className = 'ft' + (big ? ' big' : ''); el.textContent = s; el.style.color = color; $('fts').appendChild(el);
  const v = new THREE.Vector3(p.x + (Math.random() - 0.5), 3.2, p.z); let k = 0;
  const tick = () => { k += 1 / 50; v.y += 0.03; const s2 = v.clone().project(camera); el.style.left = `${(s2.x * 0.5 + 0.5) * innerWidth}px`; el.style.top = `${(-s2.y * 0.5 + 0.5) * innerHeight}px`; el.style.opacity = String(1 - k); if (k < 1) requestAnimationFrame(tick); else el.remove(); };
  tick();
}

// 地面金环收缩
const ringO = ringMesh(0.62, 0.7, GOLD), ringI = ringMesh(0.29, 0.35, GOLD2); ringO.renderOrder = ringI.renderOrder = 5; scene.add(ringO, ringI);
const ringGHard = ringO.geometry, ringGSoft = new THREE.RingGeometry(0.665, 0.7, 64);   // 11-26 近战软拍：细一档的外环
function ringFrame() {
  const show = !!fight && bellOn('ring'); ringO.visible = ringI.visible = show; if (!show) return;
  const c = fight!.clock, t = c.t, p = c.period, half = fight!.windowMs / 2000;
  let k: number, near: boolean, idle = false, soft = false;
  if (bellOn('cueonly')) {
    // 只为判定拍收缩（拍前 1 拍开始，到拍点最小）；没有临近判定拍 = 外环隐藏、内环淡显（同 web/bellbeat.ts）
    const nc = c.nextCue(t - half), lead = p * cueLeadBeats();   // 11-25 提前 2 拍（?off=bellcue2 → 1 拍）
    near = !!nc && Math.abs(nc.time - t) <= half;
    if (nc && nc.time - t <= lead) { k = Math.min(1, Math.max(0, (nc.time - t) / lead)); soft = nc.soft; }   // 11-26 近战软拍：淡细一档
    else { k = 1; idle = !near; }
  } else {
    const nb = c.nextBeat(t); k = Math.min(1, Math.max(0, (nb - t) / p));
    near = Math.min(Math.abs(c.prevBeat(t) - t), nb - t) <= half;
  }
  ringO.visible = !idle;
  ringO.position.set(player.pos.x, 0.07, player.pos.z); ringI.position.set(player.pos.x, 0.06, player.pos.z);
  ringO.scale.setScalar(0.95 + (3.0 - 0.95) * k); ringI.scale.setScalar(0.95);
  const g = soft ? ringGSoft : ringGHard; if (ringO.geometry !== g) ringO.geometry = g;
  (ringO.material as THREE.MeshBasicMaterial).opacity = (near ? 1 : 0.25 + 0.55 * (1 - k)) * (soft ? 0.45 : 1);
  (ringI.material as THREE.MeshBasicMaterial).opacity = (near ? 0.9 : idle ? 0.12 : 0.3) * (soft ? 0.6 : 1);
}

// 11-27 hud2ring：金环外圈回响 5 段弧（亮几段 = 几层，满层全亮）+ 金环内侧右键重击冷却弧（剩余比例，走完消失）
const arcEcho = Array.from({ length: BELL_RULES.echoMax }, (_, i) => { const N = BELL_RULES.echoMax, span = Math.PI * 2 / N, gap = 0.16; const m = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.81, 24, 1, Math.PI / 2 - span * (i + 1) + gap / 2, span - gap), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.visible = false; scene.add(m); return m; });
const arcHeavy = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.54, 48), new THREE.MeshBasicMaterial({ color: GOLD2, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); arcHeavy.rotation.x = -Math.PI / 2; arcHeavy.renderOrder = 5; arcHeavy.visible = false; scene.add(arcHeavy);
let arcHeavyK = -1;
function arcsFrame() {
  const on = H2R && !!fight && bellOn('ring');
  arcEcho.forEach((m, i) => { m.visible = on && bellOn('burst'); if (!m.visible) return; m.position.set(player.pos.x, 0.065, player.pos.z); (m.material as THREE.MeshBasicMaterial).opacity = fight!.burstReady ? 0.95 : i < fight!.echo ? 0.75 : 0.14; });
  const k = H2R && P.heavyCd > 0 && heavyCd > 0 ? Math.min(1, heavyCd / P.heavyCd) : 0;
  arcHeavy.visible = k > 0;
  if (k > 0) { arcHeavy.position.set(player.pos.x, 0.066, player.pos.z); const q = Math.round(k * 48) / 48; if (q !== arcHeavyK) { arcHeavyK = q; arcHeavy.geometry.dispose(); arcHeavy.geometry = new THREE.RingGeometry(0.5, 0.54, 48, 1, Math.PI / 2, Math.max(0.02, Math.PI * 2 * q)); } }
}

// ---------------------------------------------------------------- 11-25 战斗特写（core/BellCam.ts；表现同 web/bellbeat.ts + web/radialblur.ts）
// 径向模糊：训练场不走后期链，模糊那几帧把场景画进离屏目标，再用全屏片（12 采样 + 色调映射 / sRGB 输出）画到屏幕；强度 0 = 直接 renderer.render（与原来一致）
const blur = (() => {
  const mat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, center: { value: new THREE.Vector2(0.5, 0.5) }, strength: { value: 0 }, aspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 center; uniform float strength; uniform float aspect; varying vec2 vUv;
void main(){ vec2 d = vUv - center; vec4 base = texture2D(tDiffuse, vUv); vec4 acc = base; float ws = 1.0;
  for (int i = 1; i < 12; i++) { float t = float(i) / 11.0; float w = 1.0 - 0.65 * t; acc += texture2D(tDiffuse, vUv - d * strength * t) * w; ws += w; }
  float m = smoothstep(0.04, 0.32, length(d * vec2(aspect, 1.0)) / max(aspect, 1.0));
  gl_FragColor = mix(base, acc / ws, m);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let rt: THREE.WebGLRenderTarget | null = null; const size = new THREE.Vector2();
  return {
    render(strength: number, cx: number, cy: number) {
      if (strength <= 1e-3) { if (rt) { rt.dispose(); rt = null; } renderer.render(scene, camera); return; }
      renderer.getDrawingBufferSize(size);
      if (!rt) rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType }); else if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      const u = mat.uniforms; u.tDiffuse.value = rt.texture; u.strength.value = strength; u.center.value.set(cx, cy); u.aspect.value = size.x / Math.max(1, size.y);
      renderer.render(qs, qc);
    },
  };
})();
/** B：钟鸣爆发镜头（真实时间计时；不改输入 / 移动方向，结束回到跟随机位） */
let burstCam: { t0: number } | null = null;
function startBurstCam() { burstCam = { t0: performance.now() }; feel.slowMo(BELL_CAM.camSlowHold, BELL_CAM.camSlowScale, BELL_CAM.camSlowIn, BELL_CAM.camSlowOut, 'burst'); }
const _p0 = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _b = new THREE.Vector3(), _p1 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _pj = new THREE.Vector3();
const FOV0 = 50;
function burstCamFrame() {
  camera.fov = FOV0;
  if (!burstCam) { camera.updateProjectionMatrix(); return; }
  const t = (performance.now() - burstCam.t0) / 1000, w = camWeight(t);
  if (t >= BELL_CAM.camDur) { burstCam = null; camera.updateProjectionMatrix(); return; }
  _p0.copy(camera.position); _q0.copy(camera.quaternion);
  _b.set(boss.pos.x, entry.table.source === 'hand' ? 2.2 : 1.6, boss.pos.z);
  const dist = _p0.distanceTo(_b), want = Math.min(dist, Math.max(BELL_CAM.camMinDist, dist * BELL_CAM.camNear));
  _p1.copy(_p0).sub(_b).setLength(want).add(_b);
  for (let L = want; L < dist && Math.hypot(_p1.x - player.pos.x, _p1.y - 1.2, _p1.z - player.pos.z) < BELL_CAM.camClear; L = Math.min(dist, L + 0.4)) _p1.copy(_p0).sub(_b).setLength(L).add(_b);
  _m.lookAt(_p1, _b, _up); _q1.setFromRotationMatrix(_m);
  camera.position.lerpVectors(_p0, _p1, w); camera.quaternion.slerpQuaternions(_q0, _q1, w);
  camera.fov = FOV0 * (1 - (1 - BELL_CAM.camFov) * w); camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- 战斗状态
const feel = new HitFeel({ shake: true, shakeIntensity: 1, hitStop: true });
// Castwright（arena/cwarena.ts）：hitFeel 分段打击感 + vfx-three 时间轴特效 + ?cw=1 热改
const cw = cwArena({
  scene, camera, feel,
  player: () => ({ pos: player.pos, facing }),
  boss: () => ({ pos: boss.pos, alive: boss.alive, mesh: bMesh, mat: bMat, height: entry?.table.source === 'hand' ? 3.4 : 2.6 }),
  clock: () => fight?.clock ?? null,
  perfectHeavy: () => fight?.stats.perfectHeavy ?? 0,
  sound: heavy => thud(heavy ? 0.22 : 0.1),
  toast: (s, c, sec) => toast(s, c, sec),
  skillTables: () => [SKILLS],
  onData: () => feelView(),
});
const dodge = new DodgeRoll();
let player!: Unit, boss!: Unit, fx!: EffectSystem, brain!: BossBrain, entry!: BossEntry, table!: BellBeatTable, clock!: BeatClock;
let fight: BellBeatFight | null = null, lastT = 0;
let gameT = 0, fightT = 0, fightOn = false, killedAt: number | null = null, dmgScale = 1;
let basicCd = 0, heavyCd = 0, lastDelta: { ms: number; kind: string; ok: boolean; empty?: boolean } | null = null;
const tele = new Map<number, THREE.Mesh>(), zones = new Map<number, THREE.Mesh>();
let cast: { name: string; t: number; dur: number } | null = null;
const facing: Pos = { x: 0, z: 1 };
const resolved = (d: SkillDef): ResolvedSkill => ({ baseId: d.id, displayName: d.name, slot: d.slot, element: d.element, shape: d.shape, tags: [...d.tags], stats: { ...d.stats }, effects: d.effects.filter(e => e.type !== 'stun'), appliedModifiers: [] });
const SK_L = resolved(SKILLS.slash), SK_R = resolved(SKILLS.thunderclap);

function scaledTable(t: BellBeatTable): BellBeatTable {
  return { ...t, phases: t.phases.map(s => ({ ...s, bpm: Math.max(20, Math.round(s.bpm * P.bpmMul)) })) };
}
function applyBpm() {
  if (!clock) return;
  const src = entry.table.phases; (clock.table.phases as { bpm: number }[]).forEach((s, i) => s.bpm = Math.max(20, Math.round(src[i].bpm * P.bpmMul)));
}

const listener: BellListener = {
  onBeat: (b: BeatTick, src) => {
    if (bellOn('cueonly')) { if (src.clock.isCue(b.time)) bell(src.clock.table.tone ?? 'bronze', 0.04 * 2, 1.4); else bell(src.clock.table.tone ?? 'bronze', 0.006 * 2, 0.25, 2); return; }   // 判定拍响钟、空拍轻点
    if (b.accent) bell(src.clock.table.tone ?? 'bronze', 0.035 * 2, 1.4); else bell(src.clock.table.tone ?? 'bronze', 0.012 * 2, 0.35, 2); },
  onPerfect: (r: JudgeResult, echo, src) => {
    if (bellOn('hud')) showPerfect(bellOn('burst') ? `回响 ${echo}/${BELL_RULES.echoMax}` : (r.kind === 'dodge' ? '拍点翻滚' : '拍点重击'), !!r.soft);
    bell(src.clock.table.tone ?? 'bronze', 0.12, 1.6, 1.5);
    if (r.kind === 'dodge' && bellOn('slow')) feel.slowMo(BELL_CAM.slowHold, BELL_CAM.slowScale, BELL_CAM.slowIn, BELL_CAM.slowOut, 'dodge');   // 11-25 战斗特写 A（?off=bellslow）
    const heavy = r.kind === 'heavy', pp = heavy ? boss.getPos() : player.getPos();
    goldBurstAt(pp, heavy ? 4.5 : 3.2);
    if (bellOn('feel')) {
      const stop = (heavy ? FEEL_TABLE.heavy.stop : FEEL_TABLE.hit.stop) * BELL_RULES.perfectStopMul;
      const shake = (heavy ? FEEL_TABLE.heavy.shake : FEEL_TABLE.crit.shake) * BELL_RULES.perfectShakeMul;
      feel.emitRaw(stop, shake, 0.08, heavy ? { x: pp.x - player.pos.x, z: pp.z - player.pos.z } : undefined, heavy ? 'heavy' : 'hit');
    }
  },
  onEchoFull: src => { bell(src.clock.table.tone ?? 'bronze', 0.1, 2.2, 0.75); toast('回响已满：按 V 释放「钟鸣爆发」'); },
  onBurst: (center, radius, src) => {
    bell(src.clock.table.tone ?? 'bronze', 0.32, 3.2, 0.5); bell('deep', 0.2, 3.6, 0.5);
    if (bellOn('cam')) { bellGhost(src.unit.alive ? src.unit.getPos() : center, true); startBurstCam(); }   // 11-25 战斗特写 B（?off=bellcam）
    else bellGhost(center);
    if (bellOn('fx')) {
      shockwave(center, radius, GOLD, 0.6, 0.12);
      setTimeout(() => shockwave(center, radius * 1.25, GOLD2, 0.7, 0.08), 160);
      setTimeout(() => shockwave(center, radius * 0.7, GOLD, 0.5, 0.2), 320);
      pillar(center, 1.6, 10, GOLD, 0.9);
      sparks({ x: center.x, y: 0.6, z: center.z }, 60, 10, 1.5, GOLD2, 0.8, 0.35);
    }
    feel.emit('ultimate', 1.2);
  },
  onExecStart: (u, sec) => { toast(`钟鸣处决！${sec} 秒内首领受到伤害 +${Math.round(BELL_RULES.execVuln * 100)}%`, '#ffd060', sec); goldBurstAt(u.getPos(), 5); },
};

function clearFx() {
  for (const m of tele.values()) scene.remove(m); for (const m of zones.values()) scene.remove(m); tele.clear(); zones.clear();
  for (const l of lives) scene.remove(l.obj); lives.length = 0;
}
function startFight() {
  bellClearAll(); clearFx();
  entry = BOSSES.find(b => b.key === P.bossKey) ?? BOSSES[0];
  const def0 = entry.def ?? genericDef(entry);
  const def: BossDef = { ...def0, config: { ...def0.config, aggroRange: 99, leashRange: 999, patrolRadius: 0 } };
  player = new Unit('玩家', 'player', 1e9, { x: 0, z: 6 });
  boss = new Unit(entry.key, 'enemy', entry.hp, { x: 0, z: -4 }, true);
  const world: CombatWorld = { units: () => [player, boss], resetCooldown: () => {} };
  fx = new EffectSystem(world);
  player.onImmune = () => floatText(player.pos, '免疫', '#9fe8ff');
  player.onDamaged = (a) => { player.dmgTaken += a; player.hitsTaken++; player.hp = player.maxHp; floatText(player.pos, `-${Math.round(a)}`, '#ff6060'); feel.emit('hurt'); };
  boss.onDamaged = (a, _el, _s, crit, tick) => { floatText(boss.pos, `${Math.round(a)}`, tick ? '#c8b080' : crit ? '#ffb040' : '#ffffff', !!crit); if (!tick) bMat?.emissive.setHex(0x553311); };
  brain = new BossBrain(boss, { ...boss.pos }, def, (tg, d, el, eff) => { fx.dealDamage(tg, d, el, boss); if (eff && tg.alive && !tg.status.isInvulnerable && eff.type === 'slow') tg.status.add({ key: 'slow:boss', kind: 'slow', remaining: eff.duration, percent: eff.percent, source: boss }); }, {
    onTelegraph: (id, pos, r, dur) => {
      const g = new THREE.Group() as unknown as THREE.Mesh;
      const fill = ringMesh(0, 1, 0xff3020, 0.25); fill.material = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
      const edge = ringMesh(0.94, 1, 0xff5030, 0.9); const grow = ringMesh(0, 1, 0xff5030, 0.35); grow.material = new THREE.MeshBasicMaterial({ color: 0xff6040, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
      g.add(fill, edge, grow); g.scale.setScalar(r); g.position.set(pos.x, 0.04 + id % 5 * 0.002, pos.z);
      g.userData = { dur, t: 0, grow }; scene.add(g); tele.set(id, g);
    },
    onTelegraphResolve: (id, hit) => { const g = tele.get(id); if (!g) return; scene.remove(g); tele.delete(id); shockwave({ x: g.position.x, z: g.position.z }, g.scale.x, hit ? 0xff4020 : 0xffa060, 0.35, 0.25); feel.emit(hit ? 'bossSlam' : 'bossSlamMiss'); thud(0.2); },
    onTelegraphDodged: () => { toast('翻滚躲过！', '#9fe8ff', 0.8); },
    onCastStart: (name, ct) => { cast = { name, t: 0, dur: ct }; },
    onCastEnd: (name, ok) => { cast = null; toast(ok ? `${name}：读条完成` : `${name}：被打断`, ok ? '#ff8060' : '#9fe8ff', 1.2); },
    onPhase: (ph, i) => toast(`${ph.name}${ph.yell ? '：' + ph.yell : ''}（${clock.table.phases[Math.min(i, clock.table.phases.length - 1)].bpm} BPM）`, '#ffb070', 2.5),
    onSummon: (n) => toast(`首领召唤 ${n} 个小怪（训练场不刷小怪）`, '#c8b080', 1.5),
    onZone: (id, pos, r) => { const m = ringMesh(0, r, 0x40c040, 0.35); m.material = new THREE.MeshBasicMaterial({ color: 0x50d050, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }); m.position.set(pos.x, 0.03, pos.z); scene.add(m); zones.set(id, m); },
    onZoneEnd: (id) => { const m = zones.get(id); if (m) { scene.remove(m); zones.delete(id); } },
  });
  boss.onInterrupt = () => brain.interrupt();
  // 训练场用选中的那条表（含 BPM 倍率）：BossBrain 默认按名字查表，脚本首领 / 倍率要换成自己的钟；首领进战前换，登记时用的就是这个钟
  table = scaledTable(entry.table); clock = new BeatClock(table);
  (brain as unknown as { beat: BeatClock | null }).beat = BELL.on ? clock : null;
  fight = null; lastT = 0; fightT = 0; fightOn = false; killedAt = null; cast = null; lastDelta = null;
  dodge.reset(); basicCd = 0; heavyCd = 0; feel.stop = 0; feel.shake = 0; feel.slow = null; burstCam = null;
  // 输出：理想打法约 60 秒击杀（普攻 0.8 秒 + 重击按「重击冷却」）
  dmgScale = entry.hp / 60 / (SKILLS.slash.stats.damage / Math.max(0.8, SKILLS.slash.stats.cooldown) + SKILLS.thunderclap.stats.damage / Math.max(0.5, P.heavyCd));
  buildBossMesh(entry);
  bossInfo();
}

// ---------------------------------------------------------------- 输入
const keys = new Set<string>();
const mouse = new THREE.Vector2(), ray = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), mouseW = new THREE.Vector3();
addEventListener('keydown', e => {
  if ((e.target as HTMLElement)?.closest?.('#panel') && (e.target as HTMLElement).tagName !== 'BUTTON') return;
  audioInit();
  const k = e.key.toLowerCase(); keys.add(k);
  if (k === ' ') { e.preventDefault(); doRoll(); }
  if (k === 'v') doBurst();
  if (k === 'r') startFight();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const held = { l: false, r: false };
canvas.addEventListener('pointerdown', e => { audioInit(); (document.activeElement as HTMLElement)?.blur?.(); if (e.button === 0) { held.l = true; doAttack(false); } if (e.button === 2) { held.r = true; doAttack(true); } });
addEventListener('pointerup', e => { if (e.button === 0) held.l = false; if (e.button === 2) held.r = false; });

function moveDir(): Pos | null {
  let x = 0, z = 0;
  if (keys.has('w')) z -= 1; if (keys.has('s')) z += 1; if (keys.has('a')) x -= 1; if (keys.has('d')) x += 1;
  const l = Math.hypot(x, z); return l ? { x: x / l, z: z / l } : null;
}
function doRoll() {
  if (!player?.alive) return;
  if (dodge.start(player, gameT, moveDir(), facing)) {
    cdHud();
    engage();
    thud(0.08);
    const r = fight?.judge('dodge'); noteJudge(r);
  } else { const why = dodge.whyNot(player, gameT); if (why === '翻滚冷却中') toast(`翻滚冷却 ${dodge.cooldownLeft(gameT).toFixed(1)} 秒`, '#c8b080', 0.8); }
}
function doBurst() {
  if (!fight || !bellOn('burst')) return;
  if (!fight.burstReady) { toast(`回响 ${fight.echo}/${BELL_RULES.echoMax}：${bellOn('cueonly') ? '在首领出招的钟铃拍上（金环收到最小时）' : '在钟声拍点上'}翻滚或重击命中首领来积累`, '#d8c090'); return; }
  fight.burst(player.getPos(), [boss]);
}
function noteJudge(r: JudgeResult | null | undefined) { if (r) lastDelta = { ms: r.deltaMs, kind: (r.kind === 'dodge' ? '翻滚' : '重击') + (r.soft ? '·软拍' : ''), ok: r.perfect, empty: r.empty }; }
function engage() { if (!fightOn && boss.alive) { fightOn = true; brain.provoke(); } }

/** 玩家技能的手感：手感表里有「左 / 右键套用 id」就按那个 id 查，缺字段回退该技能的现有值 */
function feelOf(sk: ResolvedSkill, heavyBtn: boolean): ResolvedFeel {
  const id = heavyBtn ? P.feelR : P.feelL;
  return SKILL_FEEL.resolve(id ? { ...sk, baseId: id } : sk);
}
function inHitbox(f: ResolvedFeel, target: Pos, targetR: number): boolean {
  const hb = f.hitbox, o = { x: player.pos.x + (hb.offsetX ?? 0), z: player.pos.z + (hb.offsetZ ?? 0) };
  const dx = target.x - o.x, dz = target.z - o.z, d = Math.hypot(dx, dz);
  switch (hb.shape) {
    case 'circle': return d <= (hb.radius ?? 3) + targetR;
    case 'cone': { if (d > (hb.radius ?? 3) + targetR) return false; const a = Math.acos(Math.max(-1, Math.min(1, (dx * facing.x + dz * facing.z) / (d || 1)))); return d < targetR || a <= THREE.MathUtils.degToRad((hb.angleDeg ?? 90) / 2) + Math.atan2(targetR, d); }
    default: { const along = dx * facing.x + dz * facing.z, side = Math.abs(-dx * facing.z + dz * facing.x); const L = Math.max(2.5, hb.length ?? 2.5), W = hb.width ?? (hb.radius ? hb.radius * 2 : 1.2); return along > -targetR && along <= L + targetR && side <= W / 2 + targetR; }
  }
}
/**
 * 11-26 修：右键重击冷却时底部 HUD 仍显示「就绪」。原来 HUD 只在每帧末尾按 heavyCd 刷新，而出手 / 被挡的判断在 doAttack 里另写一份：
 * 按键发生在两帧之间时（低帧率 / 无头浏览器约 40ms 一帧）出手后的那一帧 HUD 还是「就绪」；翻滚中 / 已击杀按右键其实出不了手，HUD 也写「就绪」。
 * 现在出手条件只有这一处，HUD 读同一个函数，并且每次按键后立刻刷新。
 */
function attackBlock(heavyBtn: boolean): string | null {
  if (!player?.alive) return '—';
  if (killedAt !== null) return '已击杀';
  const cd = heavyBtn ? heavyCd : basicCd;
  if (cd > 0) return `${cd.toFixed(1)}s`;
  if (dodge.rolling) return '翻滚中';
  return null;
}
function cdHud() {
  const dl = dodge.cooldownLeft(gameT);
  $('cd').textContent = `翻滚 ${dl > 0 ? dl.toFixed(1) + 's' : dodge.rolling ? '翻滚中' : '就绪'} · 重击 ${attackBlock(true) ?? '就绪'}`;
}
function doAttack(heavyBtn: boolean) {
  if (attackBlock(heavyBtn) !== null) return;
  const sk = heavyBtn ? SK_R : SK_L;
  if (heavyBtn) heavyCd = P.heavyCd; else basicCd = Math.max(0.35, sk.stats.cooldown);
  if (heavyBtn) cdHud();   // 按下就刷新，不等下一帧
  const f = feelOf(sk, heavyBtn);
  hitboxFlash(f, player.pos, facing);
  engage();
  const bossR = entry.table.source === 'hand' ? 1.1 : 1.3;
  if (!boss.alive || !inHitbox(f, boss.pos, bossR)) { thud(0.04); return; }
  const s: ResolvedSkill = { ...sk, stats: { ...sk.stats, damage: sk.stats.damage * dmgScale } };
  // 完美重击伤害 +perfectHeavyDmg：同 web/bellbeat.ts bellHeavyScope（结算前无副作用预判，结算期间临时串 preDeal）
  const win = fight && f.heavy ? judgeWindowOf(f, fight.windowMs) : f.perfectWindowMs ?? undefined;   // 11-26 Castwright judge 段 tolerance 乘窗口（?off=cwtol 关）
  const mul = fight && f.heavy ? fight.heavyDamageMul(win) : 1;
  const prev = fx.preDeal;
  if (mul !== 1) fx.preDeal = (t, a, el, src, crit, tick) => { const v = prev ? prev(t, a, el, src, crit, tick) : a; return src === player && t === boss && !tick ? v * mul : v; };
  try { fx.applySkill(s, player, [boss]); } finally { fx.preDeal = prev; }
  // 手感：套用的 id 有 Castwright hitFeel 段 → 按段执行（顿帧 / 震屏 / 闪白 / 击退 / 反应 / 慢放 / 模糊 / 震动 / 音效，arena/cwarena.ts）；
  // 否则按兼容视图（缺字段 = 现有值：普攻 40ms / 0、技能 80ms / 0.3）。完美判定 / 完美重击加成照旧（下面），不被 hitFeel 覆盖
  const dir = { x: boss.pos.x - player.pos.x, z: boss.pos.z - player.pos.z };
  const cwId = heavyBtn ? P.feelR : P.feelL;
  if (!(cw.has(cwId) && cw.cast(cwId))) feel.emitRaw(f.hitstopMs / 1000, f.shake, 0.08, dir, heavyBtn ? 'heavy' : 'hit');
  sparks({ x: boss.pos.x, y: 1.4, z: boss.pos.z }, heavyBtn ? 16 : 6, heavyBtn ? 5 : 3, 0.8, heavyBtn ? 0xffb060 : 0xffffff, 0.3, 0.2);
  thud(heavyBtn ? 0.22 : 0.1);
  if (f.knockback > 0) toast(`击退 ${f.knockback} 米（首领不吃击退，和游戏规则一致）`, '#a0a0a0', 0.6);
  if (fight && f.heavy) noteJudge(fight.judge('heavy', win));
  else if (fight) noteJudge({ ...judgeAt(fight.clock, fight.clock.t, win ?? fight.windowMs, 'heavy'), kind: 'heavy', perfect: false } as JudgeResult);   // 普攻只显示离拍，不判定
}

// ---------------------------------------------------------------- 主循环
let prevNow = performance.now();
function frame(now: number) {
  const raw = Math.min(0.1, (now - prevNow) / 1000); prevNow = now;
  if (paused) { prevNow = now; requestAnimationFrame(frame); return; }   // 截图工具定帧用（__arena.pause）
  const scale = feel.update(Math.min(0.05, raw), raw);
  const dt = Math.min(0.05, raw) * scale;
  // 11-25 战斗特写：子弹时间只慢玩家 / 特效 / 镜头；首领、红圈、节拍时钟按「只含顿帧」的倍率（同游戏 main.ts bdt）。没有子弹时间时 bdt === dt
  const bdt = Math.min(0.05, raw) * feel.beatScale, fxRaw = raw * (feel.slow ? scale / Math.max(1e-6, feel.beatScale) : 1);
  gameT += dt;
  // 玩家
  if (player.alive) {
    const md = moveDir();
    ray.setFromCamera(mouse, camera); if (ray.ray.intersectPlane(groundPlane, mouseW)) { const fx_ = mouseW.x - player.pos.x, fz = mouseW.z - player.pos.z, l = Math.hypot(fx_, fz); if (l > 0.3) { facing.x = fx_ / l; facing.z = fz / l; } }
    const st = dodge.step(dt);
    if (st) { player.pos.x += st.x; player.pos.z += st.z; }
    else if (md) { const sp = 6 * player.status.speedMultiplier; player.pos.x += md.x * sp * dt; player.pos.z += md.z * sp * dt; }
    const l = Math.hypot(player.pos.x, player.pos.z); if (l > ARENA_R) { player.pos.x *= ARENA_R / l; player.pos.z *= ARENA_R / l; }
    basicCd -= dt; heavyCd -= dt;
    if (held.l) doAttack(false); if (held.r) doAttack(true);
  }
  // 首领（真实 BossBrain）
  const it: BossIntent = brain.update(fightOn ? bdt : 0, player);
  fx.update(dt);
  if (it.moveDir && it.speed > 0) { boss.pos.x += it.moveDir.x * it.speed * bdt; boss.pos.z += it.moveDir.z * it.speed * bdt; }
  // 节拍源（和游戏一样从 bellActive() 取）
  const src: BellSource | null = BELL.on ? bellActive() : null;
  if (src && (!fight || fight.src !== src)) { src.diff = P.diff; fight = new BellBeatFight(src, listener); fight.windowOverride = P.winMs; lastT = src.clock.t; }
  if (!src && fight && !boss.alive) fight = null;
  if (fight) {
    fight.src.diff = P.diff; fight.windowOverride = P.winMs;
    const t = fight.clock.t; if (t < lastT) lastT = t;
    const crossed = t > lastT ? fight.clock.beats(lastT + 1e-9, t) : []; lastT = t;
    fight.update(bdt, crossed);
  }
  if (fightOn && killedAt === null) fightT += bdt;
  if (!boss.alive && killedAt === null) { killedAt = fightT; feel.emit('bossKill'); bell(entry.table.tone ?? 'bronze', 0.3, 3, 0.5); toast(`击杀！用时 ${fightT.toFixed(1)} 秒（R 重开）`, '#ffe48a', 6); bMesh.visible = false; sparks({ x: boss.pos.x, y: 1.5, z: boss.pos.z }, 80, 8, 2, GOLD, 1.2, 0.4); }
  // 画面
  pMesh.position.set(player.pos.x, 0, player.pos.z); pMesh.rotation.y = Math.atan2(facing.x, facing.z);
  pMesh.children[0].scale.y = dodge.rolling ? 0.55 : 1;
  bMesh.position.set(boss.pos.x, 0, boss.pos.z);
  if (it.faceTo) bMesh.rotation.y = Math.atan2(it.faceTo.x - boss.pos.x, it.faceTo.z - boss.pos.z);
  if (bMat) { bMat.emissive.multiplyScalar(0.85); if (boss.status.isStunned && boss.alive) bMat.emissive.setHex(0x6a5010); }
  for (const g of tele.values()) { const u = g.userData as { dur: number; t: number; grow: THREE.Mesh }; u.t += bdt; u.grow.scale.setScalar(Math.min(1, u.t / u.dur)); }
  cw.frame(raw, fxRaw);   // Castwright：hitFeel 段 + vfx-three 特效（特效跟子弹时间一起慢）
  cw.pose(raw);
  for (let i = lives.length - 1; i >= 0; i--) { const L = lives[i]; L.t += fxRaw; L.f(Math.min(1, L.t / L.dur), fxRaw); if (L.t >= L.dur) { scene.remove(L.obj); lives.splice(i, 1); } }   // 特效跟子弹时间一起慢（没有子弹时间 = raw，同原来）
  // 镜头：跟随 + 震屏（HitFeel.shake）+ 方向推（HitFeel.push）
  const sh = feel.shake * 0.35, push = feel.push * 0.35;
  camera.position.set(player.pos.x + (Math.random() - 0.5) * sh + feel.dirX * push, 15 + (Math.random() - 0.5) * sh, player.pos.z + 11 + (Math.random() - 0.5) * sh + feel.dirZ * push);
  camera.lookAt(player.pos.x + feel.dirX * push, 0.8, player.pos.z - 1 + feel.dirZ * push);
  burstCamFrame();   // 11-25 战斗特写 B
  ringFrame(); arcsFrame(); hudFrame(); panelFrame(raw);
  // 11-25 战斗特写 A：径向模糊（中心 = 玩家胸口屏幕位置）
  const bk = blurOf(feel.slow, slowCurve);
  let bcx = 0.5, bcy = 0.5; if (bk > 0) { _pj.set(player.pos.x, 1.1, player.pos.z).project(camera); bcx = Math.min(0.85, Math.max(0.15, _pj.x * 0.5 + 0.5)); bcy = Math.min(0.85, Math.max(0.15, _pj.y * 0.5 + 0.5)); }
  const ck = cw.blurK();   // Castwright hitFeel 模糊（中心 = 首领）
  if (ck > bk) { _pj.set(boss.pos.x, 1.6, boss.pos.z).project(camera); bcx = Math.min(0.85, Math.max(0.15, _pj.x * 0.5 + 0.5)); bcy = Math.min(0.85, Math.max(0.15, _pj.y * 0.5 + 0.5)); }
  blur.render(Math.max(bk, ck), bcx, bcy);
  requestAnimationFrame(frame);
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ---------------------------------------------------------------- 右侧面板
const sel = $<HTMLSelectElement>('boss');
{
  const g1 = document.createElement('optgroup'); g1.label = `BossBrain 首领（地下城 / 世界 / 资料片，${BOSSES.filter(b => b.group === 'brain').length}）`;
  const g2 = document.createElement('optgroup'); g2.label = `脚本首领（长副本 / 三首领 / 深渊，${BOSSES.filter(b => b.group === 'raid').length}）`;
  for (const b of BOSSES) { const o = document.createElement('option'); o.value = b.key; o.textContent = `${b.label}${b.table.source === 'hand' ? ' ♪' : ''}`; (b.group === 'brain' ? g1 : g2).appendChild(o); }
  sel.append(g1, g2); sel.value = P.bossKey;
  sel.addEventListener('change', () => { P.bossKey = sel.value; startFight(); sel.blur(); });
  $('boss-n').textContent = String(BOSSES.length);
}
function bossInfo() {
  const t = entry.table;
  $('boss-info').innerHTML = `节拍 <b>${t.phases.map(s => s.bpm).join(' → ')}</b> BPM ×${P.bpmMul.toFixed(2)} = <b>${clock.table.phases.map(s => s.bpm).join(' → ')}</b>（${t.source === 'hand' ? '手写' : '推导'} · ${t.tone ?? 'bronze'}）<br>`
    + `机制：${entry.def ? '游戏真实 BossDef' : '训练场通用 4 招（该首领的机制在 web/raid.ts / 资料片里，训练场不载入）'} · 血量 ${entry.hp}`
    + (t.note ? `<br><i>${t.note}</i>` : '');
}
const diffSel = $<HTMLSelectElement>('diff');
/** 难度下拉文案跟着窗口表走（放宽 300 / 200；?off=bellwide 回到 200 / 150） */
function diffText() { const w = (d: BellDifficulty) => windowFor(d); diffSel.options[0].textContent = `普通 · ${w('normal')}ms（±${w('normal') / 2}）`; diffSel.options[1].textContent = `英雄及以上 · ${w('heroic')}ms（±${w('heroic') / 2}）`; }
diffText(); diffSel.value = P.diff;
// 完美窗口滑条（100~400ms 总宽）：默认跟难度；换难度时回到该难度的默认值
const winEl = $<HTMLInputElement>('win'), winOut = $('win-v');
const winShow = () => { const v = P.winMs ?? windowFor(P.diff); winEl.value = String(v); winOut.textContent = `${v}ms${P.winMs === null ? '' : '*'}`; winOut.title = P.winMs === null ? '按难度' : `手调（难度默认 ${windowFor(P.diff)}ms）`; };
winEl.addEventListener('input', () => { const v = +winEl.value; P.winMs = v === windowFor(P.diff) ? null : v; winShow(); });
winShow();
diffSel.addEventListener('change', () => { P.diff = diffSel.value as BellDifficulty; P.winMs = null; winShow(); diffSel.blur(); });
function slider(id: string, get: () => number, set: (v: number) => void, fmt: (v: number) => string) {
  const el = $<HTMLInputElement>(id), out = $(id + '-v');
  el.value = String(get()); out.textContent = fmt(get());
  el.addEventListener('input', () => { set(+el.value); out.textContent = fmt(+el.value); });
}
slider('bpm', () => P.bpmMul, v => { P.bpmMul = v; applyBpm(); bossInfo(); }, v => `×${v.toFixed(2)}`);
slider('stop', () => BELL_RULES.perfectStopMul, v => BELL_RULES.perfectStopMul = v, v => `×${v.toFixed(2)}`);
slider('shake', () => BELL_RULES.perfectShakeMul, v => BELL_RULES.perfectShakeMul = v, v => `×${v.toFixed(2)}`);
slider('exec', () => BELL_RULES.execVuln, v => BELL_RULES.execVuln = v, v => `+${Math.round(v * 100)}%`);
slider('heavy', () => BELL_RULES.perfectHeavyDmg, v => BELL_RULES.perfectHeavyDmg = v, v => `+${Math.round(v * 100)}%`);
slider('hcd', () => P.heavyCd, v => P.heavyCd = v, v => `${v.toFixed(1)} 秒`);
$<HTMLInputElement>('mute').addEventListener('change', e => P.mute = (e.target as HTMLInputElement).checked);
$<HTMLInputElement>('quant').checked = BELL.quant; $<HTMLInputElement>('quant').addEventListener('change', e => BELL.quant = (e.target as HTMLInputElement).checked);
// 11-26 首领近战普攻对拍（同游戏 ?off=bellmelee；关掉时已登记的近战拍在下一次出手前作废）
// 11-26 近战软拍（同游戏 ?off=bellmeleesoft；只影响判定 / HUD，不改首领出招，切换即时生效）
$<HTMLInputElement>('meleesoft').checked = BELL.meleesoft; $<HTMLInputElement>('meleesoft').addEventListener('change', e => { BELL.meleesoft = (e.target as HTMLInputElement).checked; (e.target as HTMLElement).blur(); });
$<HTMLInputElement>('melee').checked = BELL.melee; $<HTMLInputElement>('melee').addEventListener('change', e => { brain.base.dropMeleeCue(); BELL.melee = (e.target as HTMLInputElement).checked; (e.target as HTMLElement).blur(); });
$('restart').addEventListener('click', e => { startFight(); (e.target as HTMLElement).blur(); });
// 11-25 战斗特写两个勾选框（同游戏 ?off=bellslow / bellcam；游戏里是设置「战斗特写」一个开关管两档）
$<HTMLInputElement>('cam-slow').checked = BELL.slow; $<HTMLInputElement>('cam-slow').addEventListener('change', e => { BELL.slow = (e.target as HTMLInputElement).checked; if (!BELL.slow && feel.slow?.tag === 'dodge') feel.slow = null; (e.target as HTMLElement).blur(); });
$<HTMLInputElement>('cam-burst').checked = BELL.cam; $<HTMLInputElement>('cam-burst').addEventListener('change', e => { BELL.cam = (e.target as HTMLInputElement).checked; if (!BELL.cam) { burstCam = null; if (feel.slow?.tag === 'burst') feel.slow = null; } (e.target as HTMLElement).blur(); });
let paused = false;

let panelAcc = 0;
function panelFrame(raw: number) {
  if (toastT > 0) { toastT -= raw; if (toastT <= 0) $('toast').style.opacity = '0'; }
  if (cast) { cast.t += raw; $('castbar').style.display = 'block'; $('cast-name').textContent = cast.name; $('cast-fill').style.width = `${Math.min(100, cast.t / cast.dur * 100)}%`; } else $('castbar').style.display = 'none';
  cdHud();
  if ((panelAcc += raw) < 0.1) return; panelAcc = 0;
  const s = fight?.stats;
  const pct = (a: number, b: number) => b ? `${(a / b * 100).toFixed(1)}%` : '—';
  const hpP = boss.hp / boss.maxHp;
  $('stats').innerHTML = [
    ['计时', `${fightT.toFixed(1)} 秒${killedAt !== null ? '（已击杀）' : fightOn ? '' : '（出手 / 翻滚开战）'}`],
    ['首领剩余血', `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}（${(hpP * 100).toFixed(1)}%）· 阶段 ${brain.phaseIndex + 1} · ${clock.bpm} BPM`],
    ['完美率', s ? `${pct(s.perfect, s.judged)}（${s.perfect}/${s.judged}；翻滚 ${s.perfectDodge}/${s.judgedDodge}，重击 ${s.perfectHeavy}/${s.judgedHeavy}${s.empty ? `；空拍 ${s.empty} 次不判定` : ''}）` : '—'],
    ['回响', fight ? `${fight.echo}/${BELL_RULES.echoMax}（累计 ${s!.echoGained}）` : '—'],
    ['爆发次数', s ? `${s.bursts}${fight?.exec ? ` · 处决中 ${fight.exec.left.toFixed(1)}s` : ''}` : '—'],
    ['上一下', lastDelta ? `${lastDelta.kind} ${lastDelta.ms >= 0 ? '+' : ''}${lastDelta.ms.toFixed(0)}ms ${lastDelta.ok ? '✓ 完美' : lastDelta.empty ? '空拍（不判定）' : '落拍'}` : '—'],
    ['判定拍覆盖', (() => { const c = brain.cov, m = brain.base.meleeStat, p2 = (a: number, b: number) => b ? `${Math.round(a / b * 100)}%` : '—'; return `机制 ${p2(c.mechCue, c.mech)}（${c.mechCue}/${c.mech}）· 近战 ${p2(m.cued, m.n)}（${m.cued}/${m.n}）`; })()],
    ['受击', `${player.hitsTaken} 次 / ${Math.round(player.dmgTaken)}（训练场不死）`],
  ].map(([k, v]) => `<div><span>${k}</span>${v}</div>`).join('');
  $<HTMLDivElement>('hpfill').style.width = `${Math.max(0, hpP * 100)}%`;
}

// ---------------------------------------------------------------- Castwright 导出包 / 时间轴 / 技能 JSON（拖入 / 选择文件；core/SkillFeel 读取层，docs/Castwright接入说明.md）
const FIELD_HELP = '需要：Castwright 导出包 bundle.json（format = "castwright.bundle"，formatVersion = 1），或单个时间轴 JSON（tracks，hit 轨 module = "hitFeel" 的片段是打击感段）/ 单个技能 JSON（stats）';
function loadFeelText(text: string, name: string) {
  const out = $('feel-report');
  let doc: unknown;
  try { doc = JSON.parse(text); } catch (e) { out.innerHTML = `<b class="bad">${name}：不是合法 JSON</b>（${esc((e as Error).message)}）<br>${FIELD_HELP}`; return; }
  const d = doc as Record<string, unknown> | null;
  if (d && typeof d === 'object' && ('format' in d || 'skills' in d || Array.isArray(d))) SKILL_FEEL.clear();   // 整包 / 旧草案：换掉；单个时间轴 / 技能：叠加
  const r = SKILL_FEEL.load(doc);
  if (r.ok) cw.loaded(doc, r.kind);
  const kindName: Record<string, string> = { bundle: '导出包', timeline: '时间轴', ability: '技能', strings: '字符串表', draft: '旧草案（已废弃）' };
  const ids = r.kind === 'draft' ? draftIds(doc) : SKILL_FEEL.abilityIds();
  const lines: string[] = [];
  lines.push(`<b class="${r.ok && r.count ? 'ok' : 'bad'}">${esc(name)}：${kindName[r.kind ?? ''] ?? '不认识'} · ${r.count} 条</b>${r.format ? ` · ${esc(r.format)}` : ''}${r.version !== undefined ? ` v${r.version}` : ''}`);
  if (!r.ok) lines.push(FIELD_HELP);
  for (const w of r.warnings) lines.push(`<span class="warn">⚠ ${esc(w)}</span>`);
  // 左 / 右键套用：Castwright 技能 id（有 hitFeel 段的按段执行打击感）
  const opts = (cur: string, self: string) => [`<option value="">技能自身（${self}）</option>`, ...ids.map(i => `<option value="${esc(i)}"${i === cur ? ' selected' : ''}>${esc(i)}${SKILL_FEEL.segments(i).length ? `（${SKILL_FEEL.segments(i).length} 段）` : ''}</option>`)].join('');
  if (!ids.includes(P.feelL)) P.feelL = '';
  // 右键默认套第一个有打击感段的技能（导出包一般没有训练场自己的 thunderclap）
  if (!ids.includes(P.feelR)) P.feelR = ids.includes(SK_R.baseId) ? '' : ids.find(i => SKILL_FEEL.segments(i).length) ?? ids.find(i => SKILL_FEEL.get(i)?.heavy !== false && i !== SK_L.baseId) ?? '';
  $('feel-map').innerHTML = `左键套用 <select id="fl">${opts(P.feelL, SK_L.baseId)}</select> 右键套用 <select id="fr">${opts(P.feelR, SK_R.baseId)}</select> <label title="按当前首领钟换算节拍字段（关 = 按原时刻，等同没有节拍字段）"><input type="checkbox" id="cw-beat"${cw.useBeat ? ' checked' : ''}> 节拍字段卡拍</label> <label title="同游戏 ?off=cwtol：judge 段 tolerance 乘判定窗口（tight ×0.75 / normal ×1 / loose ×1.25）"><input type="checkbox" id="cw-tol"${CWTOL.on ? ' checked' : ''}> tolerance 乘窗口</label>`;
  $<HTMLSelectElement>('fl').addEventListener('change', e => { P.feelL = (e.target as HTMLSelectElement).value; feelView(); (e.target as HTMLElement).blur(); });
  $<HTMLSelectElement>('fr').addEventListener('change', e => { P.feelR = (e.target as HTMLSelectElement).value; feelView(); (e.target as HTMLElement).blur(); });
  $<HTMLInputElement>('cw-beat').addEventListener('change', e => { cw.useBeat = (e.target as HTMLInputElement).checked; feelView(); (e.target as HTMLElement).blur(); });
  $<HTMLInputElement>('cw-tol').addEventListener('change', e => { CWTOL.on = (e.target as HTMLInputElement).checked; feelView(); (e.target as HTMLElement).blur(); });
  out.innerHTML = lines.join('<br>');
  if (text.length < 1.5e6) try { localStorage.setItem('arena_skillfeel', text); localStorage.setItem('arena_skillfeel_name', name); } catch { /* file:// 某些浏览器不给 */ }
  feelView();
}
/** @deprecated 旧草案（darkrock-skillfeel）的 id 列表 */
function draftIds(doc: unknown): string[] {
  const d = doc as { skills?: unknown } | unknown[];
  const list: unknown[] = Array.isArray(d) ? d : Array.isArray(d?.skills) ? d.skills as unknown[] : d?.skills && typeof d.skills === 'object' ? Object.keys(d.skills).map(id => ({ id })) : [];
  return list.map(e => (e as { id?: unknown }).id).filter((x): x is string => typeof x === 'string');
}
function feelView() {
  const row = (label: string, sk: ResolvedSkill, id: string, heavyBtn: boolean) => {
    if (cw.has(id)) {
      const a = SKILL_FEEL.ability(id), st = a?.stats;
      const stat = st ? ` · 数值 ${st.damage ? `伤害 ${st.damage.value}${st.damage.unit === 'abs' ? '' : ' ' + st.damage.unit}` : ''}${st.radius !== undefined ? ` 半径 ${st.radius}` : ''}${st.cooldown !== undefined ? ` 冷却 ${st.cooldown}` : ''}` : '';
      // 11-26 judge 段 = 重击类判定（软拍上 = 空拍）；tolerance 乘难度窗口（?off=cwtol / 下面勾选框关）
      const rf = feelOf(sk, heavyBtn), base = fight?.windowMs ?? P.winMs ?? windowFor(P.diff), jt = SKILL_FEEL.segments(id).find(x => x.beat?.judge)?.beat?.tolerance;
      const win = rf.heavy ? `<span class="${rf.windowMul !== 1 ? 'json' : 'fb'}"> · 判定窗口 ${judgeWindowOf(rf, base) ?? base}ms${jt ? `（${jt} ×${rf.windowMul}${CWTOL.on ? '' : '，cwtol 关'}）` : ''} · 重击类判定（软拍上 = 空拍）</span>` : ' · 不送完美判定';
      return `<div><b>${label}</b> <span class="json">${esc(SKILL_FEEL.displayName(id) ?? id)}</span>（Castwright hitFeel，判定 / 伤害仍用 ${sk.baseId}${stat}）${win}${cw.describe(id)}</div>`;
    }
    const f = feelOf(sk, heavyBtn);
    const v = (k: keyof ResolvedFeel['from'], s: string) => `<span class="${f.from[k] === 'json' ? 'json' : 'fb'}">${s}</span>`;
    const hb = f.hitbox;
    return `<div><b>${label}</b> ${esc(f.id)}：${v('hitstopMs', `顿帧 ${f.hitstopMs}ms`)} · ${v('shake', `震屏 ${f.shake}`)} · ${v('knockback', `击退 ${f.knockback}m`)} · 范围 ${hb.shape}${hb.radius !== undefined ? ' r' + hb.radius : ''} · ${v('heavy', f.heavy ? '算重击' : '不算重击')}</div>`;
  };
  const warns = cw.warns.length ? `<div class="warn">${cw.warns.slice(-4).map(esc).join('<br>')}</div>` : '';
  const fired = cw.fired.length ? `<div class="legend">最近触发：${cw.fired.slice(-3).map(f => `段 ${f.seg + 1}［${f.hooks.filter((h, i, a) => a.indexOf(h) === i).map(h => h.slice(2)).join(' ')}］${f.beat ? ' ' + f.beat : ''}${f.perfect ? ' ✦完美×' + BELL_RULES.perfectShakeMul : ''}`).join(' / ')}</div>` : '';
  $('feel-view').innerHTML = row('左键', SK_L, P.feelL, false) + row('右键', SK_R, P.feelR, true) + fired + warns + `<div class="legend"><span class="json">金色 = 来自 Castwright</span> · <span class="fb">灰色 = 游戏现有值</span>${cw.status !== 'off' ? ` · serve ${cw.status}` : ''}</div>`;
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drag'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drag'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drag'); const f = e.dataTransfer?.files?.[0]; if (f) f.text().then(t => loadFeelText(t, f.name)); else { const t = e.dataTransfer?.getData('text'); if (t) loadFeelText(t, '拖入文本'); } });
$<HTMLInputElement>('feel-file').addEventListener('change', e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) f.text().then(t => loadFeelText(t, f.name)); });
$('feel-clear').addEventListener('click', () => { SKILL_FEEL.clear(); cw.runner.stopAll(); P.feelL = P.feelR = ''; $('feel-report').textContent = '已清空：全部回退游戏现有值'; $('feel-map').innerHTML = ''; try { localStorage.removeItem('arena_skillfeel'); } catch { /* */ } feelView(); });
$('feel-sample').addEventListener('click', () => loadFeelText(__CW_SELFTEST__, '自检数据（三连斩 / 旋风斩，arena/cw_selftest）'));

// ---------------------------------------------------------------- 启动
resize();
startFight();
try { const t = localStorage.getItem('arena_skillfeel'); if (t) loadFeelText(t, `${localStorage.getItem('arena_skillfeel_name') ?? '上次'}（自动恢复）`); else feelView(); } catch { feelView(); }
(window as unknown as { __arena: unknown }).__arena = { P, BELL, BELL_RULES, get fight() { return fight; }, get boss() { return boss; }, get player() { return player; }, get clock() { return clock; }, start: startFight, loadFeel: (j: unknown, n = 'console') => loadFeelText(typeof j === 'string' ? j : JSON.stringify(j), n), roll: doRoll, attack: doAttack, burst: doBurst, BOSSES: BOSSES.map(b => b.key), feel, BELL_CAM, get burstCam() { return burstCam; }, get heavyCd() { return heavyCd; }, cdText: () => $('cd').textContent, set pause(v: boolean) { paused = v; }, get pause() { return paused; }, cw, table: SKILL_FEEL, feelView, CWTOL };
if (Q.get('cw') === '1') { const loc = (u: string | null, d: string) => (u && /^(ws|http):\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(u) ? u : d); cw.connect(loc(Q.get('cwws'), 'ws://127.0.0.1:47615'), loc(Q.get('cwhttp'), 'http://127.0.0.1:47616')); }
setInterval(() => { if (cw.fired.length) feelView(); }, 500);
requestAnimationFrame(frame);
