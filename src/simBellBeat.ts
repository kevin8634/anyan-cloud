// 运行：npm run bellbeat —— 钟鸣节拍战命令行模拟（11-25）
// 1) 一对一首领战（core/BossBrain + core/BellBeat，引擎无关）：本体地下城首领 + 世界首领，每个 10 个种子，四种打法对比：
//      关   = ?off=bellbeat（原行为基线）；机器人按反应时间翻滚（落地前 0.2 秒 ±80ms）、技能好了就放
//      随手 = 节拍开，机器人打法不变（看量化本身对 TTK 的影响 + 不看拍时的「顺带完美」率）
//      踩拍 = 节拍开，机器人对着拍翻滚（落地拍 −30ms ±50ms）、重击等最近一拍再放（±50ms），回响满了立刻爆发
//      踩拍+空滚 = 踩拍 + 没有威胁时也在拍上空滚刷回响（第一 / 二轮设计允许；11-25 第三轮「只判定出招拍」后空拍不判定，这档只用来确认空滚已刷不了层）
//    11-25 第三轮（只判定出招拍，?off=bellcueonly 关）：踩拍型重击只等「不砸自己的判定拍」（3 秒内有就等，没有就直接放）；砸自己的判定拍留给翻滚
//    11-26 近战软拍（?off=bellmeleesoft 关 = 上一行原机器人）：踩拍型重击只等机制拍（不砸自己的），最多等一拍（--patience 更小时取它）；
//          软拍（近战）只用翻滚去踩：翻滚好了、眼前没有砸自己的红圈 / 读条、且之后一个翻滚冷却内看不到机制拍时，对着 1.5 拍内的下一个软拍翻滚
//    输出：完美率（完美 / 判定次数）、回响获得次数、爆发次数、TTK 与相对「关」的变化、出招量化误差（前摇伸缩、等待占原节奏比、落点离拍误差）
// 2) 长副本 / 深渊脚本首领（web/raid.ts，命令行跑不了 three.js）：只验节拍表 + snapDelay 量化在 ±15% 内、对齐成功率
// 3) 关闭对照：BELL_OFF=bellbeat npm run bellbeat:parity 与原快照逐事件比对（见 simBellParity.ts）
import { CombatUnit, CombatWorld, EffectSystem, StatusSet, Pos, Faction } from './core/Combat';
import { BossBrain, BossDef } from './core/BossBrain';
import { DodgeRoll, DEFAULT_DODGE } from './core/Dodge';
import { BELL, BELL_RULES, BellBeatFight, BeatClock, BellDifficulty, bellActive, bellClearAll, meleeSoftOn, setBellPhaseHook, snapDelay, windowFor } from './core/BellBeat';
import { FEEL_TABLE } from './core/HitFeel';
import { BOSS_GROK, BOSS_GROK_HP, GROK_NIGHTMARE } from './data/dungeon_darkrock';
import { BOSS_ROTROOT, BOSS_ROTROOT_HP, ROTROOT_NIGHTMARE } from './data/dungeon_swamp';
import { applyNightmareMechanic } from './data/dungeon_plus';
import { WORLD_BOSSES } from './data/world_bosses';
import { RAID_BELL_BEATS, BELL_BEATS, bellTableForBoss } from './data/bell_beats';
import { HitFeel } from './core/HitFeel';
import { BELL_CAM } from './core/BellCam';
import { BellScript } from './core/BellScript';

declare const process: { argv: string[]; exitCode?: number };
let fails = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? '  ✓' : '  ✗'} ${msg}`); if (!ok) fails++; };

class U implements CombatUnit {
  status = new StatusSet(); hp: number; ccImmune = false; dmgTaken = 0;
  onInterrupt?: () => boolean;
  constructor(public uid: string, public faction: Faction, public maxHp: number, public pos: Pos) { this.hp = maxHp; }
  get alive() { return this.hp > 0; }
  getPos() { return this.pos; }
  onDamaged(a: number) { this.dmgTaken += a; }
}

type Mode = 'off' | 'naive' | 'rhythm' | 'farm';
const MODE_NAME: Record<Mode, string> = { off: '关    ', naive: '随手  ', rhythm: '踩拍  ', farm: '踩拍+空滚' };
interface FightResult { perfSoft: number; softRolls: number; ttk: number; killed: boolean; empty: number; cueN: number; cueEarly: number; cueLeadSum: number; judged: number; perfect: number; perfDodge: number; perfHeavy: number; echo: number; bursts: number; hitsTaken: number; rolls: number;
  q: { n: number; stretch: number; wait: number; impactMs: number; unaligned: number }; mechPerMin: number;
  cov: { mech: number; mechCue: number; melee: number; meleeCue: number; mStretch: number; mWait: number } }

/** 11-26 相位模拟（fight 的可选参数）：配乐按真实时间走，钟按游戏时间走（每次顿帧落后 stop × 0.92）；开战对齐，之后偏差 > 15ms 时在空档对齐（同 web/bellbeat.ts phaseFrame） */
interface PhaseSim { music0: number; frames: number; sync: number; aligned: number; blocked: number; maxErr: number }
function fight(def: BossDef, bossHp: number, mode: Mode, seed: number, diff: BellDifficulty = 'normal', ph?: PhaseSim): FightResult {
  BELL.on = mode !== 'off'; BELL.judge = BELL.quant = BELL.burst = BELL.on;
  bellClearAll();
  let s1 = seed * 7919 + 13, s2 = seed * 104729 + 7;
  const bossRng = () => ((s1 = (s1 * 16807) % 2147483647) / 2147483647);
  const botRng = () => ((s2 = (s2 * 48271) % 2147483647) / 2147483647);
  const gauss = (sd: number) => { const u = Math.max(1e-9, botRng()), v = botRng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sd; };

  const p = new U('玩家', 'player', 1e9, { x: 0, z: 0 });
  const b = new U('首领', 'enemy', bossHp, { x: 2.5, z: 0 }); b.ccImmune = true;
  const world: CombatWorld = { units: () => [p, b], resetCooldown: () => {} };
  const fx = new EffectSystem(world, bossRng);
  let hitsTaken = 0, mech = 0, perfSoft = 0, softRolls = 0;
  const soft = mode !== 'off' && meleeSoftOn();   // 11-26 近战软拍：BELL.on 在下面按打法设，这里 mode !== 'off' 时与其一致
  const castEnds: number[] = [];
  let t = 0;
  const bb = new BossBrain(b, { ...b.pos }, { ...def, config: { ...def.config, moveSpeed: 0, leashRange: 999, aggroRange: 99 } },
    (tg, d, el) => { if (fx.dealDamage(tg, d, el, b) > 0) hitsTaken++; },
    { onTelegraph: () => mech++, onCastStart: (_n, ct) => { mech++; castEnds.push(t + ct); }, onSummon: () => mech++, onZone: () => mech++ }, bossRng);
  b.onInterrupt = () => bb.interrupt();
  const dr = new DodgeRoll(); dr.cfg = { ...DEFAULT_DODGE, distance: 0.0001 };   // 原地翻滚：只看无敌帧
  // 玩家输出：普攻 1.2 秒一下、重击（技能）5 秒冷却 3.5 倍；基线约 120 秒击杀
  const base = bossHp / 120 / (1 / 1.2 + 3.5 / 5);
  let basicCd = 0, heavyCd = 1, heavyAt: number | null = null, rollPlan: number | null = null, intCd = 0, castSeen: number | null = null;
  let f: BellBeatFight | null = null;
  const dt = 1 / 60;
  // 11-26 相位模拟：realT = 真实时间；music0 = 配乐零点在开战前多少秒（随机相位）
  let realT = 0, zeroReal = 0;
  const lag = (stop: number) => { if (ph) realT += stop * (1 - 0.08); };
  if (ph) setBellPhaseHook(clock => { zeroReal = realT - ph.music0; if (clock.alignPhase(clock.t - (realT - zeroReal))) ph.aligned++; });
  const cueSeen = new Set<number>(); let cueN = 0, cueEarly = 0, cueLeadSum = 0;   // 判定拍提前多少拍可见（登记时刻 → 拍点）
  const window = windowFor(diff);
  for (; t < 900 && b.alive; t += dt) {
    if (ph) realT += dt;
    bb.update(dt, p);
    fx.update(dt);   // EffectSystem.update 里会推进双方状态（无敌帧 / 眩晕 / 易伤），不要再手动 tick
    const src = BELL.on ? bellActive() : null;
    if (src && (!f || f.src !== src)) { src.diff = diff; f = new BellBeatFight(src); }
    const ct = src?.clock.t ?? t;
    if (src) for (const c of src.clock.cues(ct - 1, ct + 30)) { const k = Math.round(c.time * 1000); if (cueSeen.has(k)) continue; cueSeen.add(k); const lb = (c.time - c.at) / src.clock.period; cueN++; cueLeadSum += lb; if (lb >= 2 - 1e-3) cueEarly++; }
    // ---- 威胁：最近一个会砸到玩家的红圈 / 读条完成
    let next = Infinity;
    for (const tg of bb.activeTelegraphs) if (Math.hypot(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z) <= tg.radius) next = Math.min(next, t + tg.remaining);
    for (const e of castEnds) if (e > t - 1e-6 && bb.isCasting) next = Math.min(next, e);
    if (rollPlan === null && next < Infinity && dr.cooldownLeft(t) <= 0 && !dr.rolling) {
      // 反应型：落地前 0.2 秒 ±80ms；踩拍型：落地拍 −30ms ±50ms（落地已对齐到拍）
      const aim = mode === 'rhythm' || mode === 'farm' ? next - 0.03 + gauss(0.05) : next - 0.2 + gauss(0.08);
      rollPlan = Math.min(next - 0.02, Math.max(t, aim));
    }
    if (soft && (mode === 'rhythm' || mode === 'farm') && rollPlan === null && f && next === Infinity && dr.cooldownLeft(t) <= 0 && !dr.rolling) {
      // 11-26 软拍只用翻滚去踩：1.5 拍内的下一个软拍；之后一个翻滚冷却内已登记的机制拍（不管砸不砸自己）都没有才滚，翻滚留给机制
      const P = f.clock.period, sc = f.clock.cues(ct + 0.05, ct + P * 1.5).find(c => c.soft);
      if (sc && !f.clock.cues(ct, sc.time + DEFAULT_DODGE.cooldown, true).length) { rollPlan = t + (sc.time - ct) - 0.03 + gauss(0.05); softRolls++; }
    }
    if (mode === 'farm' && rollPlan === null && f && next === Infinity && dr.cooldownLeft(t) <= 0 && !dr.rolling) {
      const nb = f.clock.nextBeat(ct + 0.05);   // 空滚：下一拍上
      rollPlan = t + (nb - ct) + gauss(0.05);
    }
    if (rollPlan !== null && t >= rollPlan) {
      if (dr.start(p, t, null, { x: 0, z: 1 })) { const jr = f?.judge('dodge'); if (jr?.perfect && jr.soft && !jr.dup) perfSoft++; }
      rollPlan = null;
    }
    dr.step(dt);
    // ---- 打断：读条开始 0.6~1.0 秒后用打断技能（12 秒冷却），四种打法一样
    intCd -= dt;
    if (bb.isCasting && intCd <= 0) { castSeen ??= t + 0.6 + botRng() * 0.4; if (t >= castSeen) { bb.interrupt(); intCd = 12; castSeen = null; } } else if (!bb.isCasting) castSeen = null;
    // ---- 输出（翻滚中不出手）
    basicCd -= dt; heavyCd -= dt;
    if (!dr.rolling) {
      if (basicCd <= 0) { fx.dealDamage(b, base, 'physical', p); basicCd = 1.2; lag(FEEL_TABLE.hit.stop); }
      if (heavyCd <= 0 && heavyAt === null) {
        if ((mode === 'rhythm' || mode === 'farm') && f) {
          if (BELL.cueonly) {
            // 只判定出招拍：等 3 秒内第一个不砸自己的判定拍（砸自己的那拍要翻滚，翻滚中不能出手）；没有就直接放
            const threats: number[] = [];
            for (const tg of bb.activeTelegraphs) if (Math.hypot(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z) <= tg.radius) threats.push(ct + tg.remaining);
            if (bb.isCasting) for (const e of castEnds) if (e > t) threats.push(ct + (e - t));
            // 11-26 近战软拍开着：只等机制拍（hardOnly），最多一拍
            const cue = (soft ? f.clock.cues(ct + 0.03, ct + Math.min(PATIENCE, f.clock.period), true) : f.clock.cues(ct + 0.03, ct + PATIENCE)).find(c => !threats.some(x => Math.abs(x - c.time) < 0.06));
            heavyAt = cue ? t + (cue.time - ct) + gauss(0.05) : t;
          } else heavyAt = t + (f.clock.nextBeat(ct) - ct) + gauss(0.05);
        } else heavyAt = t;
      }
      if (heavyAt !== null && t >= heavyAt) { fx.dealDamage(b, base * 3.5 * (f?.heavyDamageMul() ?? 1), 'physical', p);   // 完美重击 +perfectHeavyDmg（?off=bellheavy / BELL_OFF=bellheavy 关）
        const jr = f?.judge('heavy'); lag(FEEL_TABLE.heavy.stop * (jr?.perfect ? BELL_RULES.perfectStopMul : 1)); heavyCd = 5; heavyAt = null; }
    }
    // ---- 回响满了立刻爆发（随手打法也会按：系统提示了）
    if (f) {
      const crossed: never[] = [];
      f.update(dt, crossed);
      if (f.burstReady && f.burst(p.pos, world.units())) lag(FEEL_TABLE.ultimate.stop);
      if (ph && src) {
        const c = src.clock, zero = c.t - (realT - zeroReal), err = c.phaseErr(zero);
        ph.frames++; if (Math.abs(err) <= 0.03) ph.sync++; ph.maxErr = Math.max(ph.maxErr, Math.abs(err));
        if (Math.abs(err) > 0.015) { if (c.alignPhase(zero)) ph.aligned++; else ph.blocked++; }
      }
    }
  }
  if (ph) setBellPhaseHook(null);
  const st = f?.stats;
  const q = bb.quant;
  return { perfSoft, softRolls, ttk: t, killed: !b.alive, empty: st?.empty ?? 0, cueN, cueEarly, cueLeadSum, judged: st?.judged ?? 0, perfect: st?.perfect ?? 0, perfDodge: st?.perfectDodge ?? 0, perfHeavy: st?.perfectHeavy ?? 0, echo: st?.echoGained ?? 0, bursts: st?.bursts ?? 0,
    hitsTaken, rolls: st?.judgedDodge ?? 0, q: { n: q.n, stretch: q.maxStretchErr, wait: q.maxWaitRatio, impactMs: q.maxImpactErrMs, unaligned: q.unaligned }, mechPerMin: mech / (t / 60),
    cov: { mech: bb.cov.mech, mechCue: bb.cov.mechCue, melee: bb.base.meleeStat.n, meleeCue: bb.base.meleeStat.cued, mStretch: bb.base.meleeStat.maxStretch, mWait: bb.base.meleeStat.maxWaitRatio } };
}

// 敏感度：--vuln=0.6 改处决窗口受伤加成（默认 0.3）
{ const a = process.argv.find(x => x.startsWith('--vuln=')); if (a) { BELL_RULES.execVuln = +a.slice(7); console.log(`（敏感度：处决窗口受伤加成改为 +${BELL_RULES.execVuln * 100}%）`); } }
// 敏感度：--heavy=0.2 改完美重击伤害加成（默认 0.15）；BELL_OFF=bellheavy 关掉
{ const a = process.argv.find(x => x.startsWith('--heavy=')); if (a) BELL_RULES.perfectHeavyDmg = +a.slice(8); console.log(`（完美重击伤害 ${BELL.heavy ? '+' + Math.round(BELL_RULES.perfectHeavyDmg * 100) + '%' : '关（bellheavy）'}，处决窗口 +${Math.round(BELL_RULES.execVuln * 100)}%）`); }
const ONLY1 = process.argv.includes('--fights');
// 11-26 敏感度：--patience=0.4 踩拍型重击最多等几秒去对判定拍（默认 3 秒 = 原机器人）
const PATIENCE = (() => { const a = process.argv.find(x => x.startsWith('--patience=')); return a ? +a.slice(11) : 3; })();
if (PATIENCE !== 3) console.log(`（敏感度：踩拍型重击最多等 ${PATIENCE} 秒对判定拍）`);
/** 11-26 新增统计（判定拍覆盖率等）：任一 11-26 新开关开着、或 --cov 时才打印——四个新开关全关时输出与 6c1524f 逐字节一致 */
const EXT = process.argv.includes('--cov') || BELL.melee || BELL.special || BELL.cue2raid || BELL.phase;
/** 11-26 近战软拍（BELL_OFF=bellmeleesoft 关：不打印软拍统计 / 单元检查，输出与 cc19dcf 逐字节一致） */
const SOFT = BELL.on && meleeSoftOn();
const covAgg: Record<string, { mech: number; mechCue: number; melee: number; meleeCue: number }> = {};
let worstMStretch = 0, worstMWait = 0;
// ---------------------------------------------------------------- 1. 一对一首领战
const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
const W = WORLD_BOSSES;
const BOSSES: { name: string; def: BossDef; hp: number; diff?: BellDifficulty }[] = [
  { name: '监工格罗克（暗岩矿洞 · 普通）', def: BOSS_GROK, hp: BOSS_GROK_HP },
  { name: `监工格罗克（噩梦，窗口 ${windowFor('nightmare')}ms）`, def: applyNightmareMechanic(BOSS_GROK, GROK_NIGHTMARE), hp: Math.round(BOSS_GROK_HP * 1.75), diff: 'nightmare' },
  { name: '腐根祭司（腐沼神殿 · 普通）', def: BOSS_ROTROOT, hp: BOSS_ROTROOT_HP },
  { name: `腐根祭司（噩梦，窗口 ${windowFor('nightmare')}ms）`, def: applyNightmareMechanic(BOSS_ROTROOT, ROTROOT_NIGHTMARE), hp: Math.round(BOSS_ROTROOT_HP * 1.75), diff: 'nightmare' },
  ...Object.values(W).map(w => ({ name: `${w.boss.name}（世界首领）`, def: w.boss, hp: w.mob.hp })),
];
const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log('== 1. 一对一首领战（每种打法 10 个种子取平均；玩家输出固定，基线约 120 秒）==');
const table: string[] = [];
type Sum = { softPerf: number[]; softRolls: number[]; heavyPerf: number[]; perf: number[]; dTtk: number[]; bursts: number[]; echo: number[]; ttk: number[]; empty: number[]; hits: number[] };
const mk = (): Sum => ({ softPerf: [], softRolls: [], heavyPerf: [], perf: [], dTtk: [], bursts: [], echo: [], ttk: [], empty: [], hits: [] });
const summary: Record<Mode, Sum> = { off: mk(), naive: mk(), rhythm: mk(), farm: mk() };
const cueAgg: Record<string, { n: number; early: number; lead: number }> = {};
let worstStretch = 0, worstWait = 0, worstImpact = 0, totalQ = 0, totalUn = 0;
for (const B of BOSSES) {
  const tbl = bellTableForBoss(B.def);
  console.log(`\n  ${B.name}  节拍 ${tbl.phases.map(s => s.bpm).join('→')} BPM（${tbl.source === 'hand' ? '手写' : '推导'}）  完美窗口 ${windowFor(B.diff)}ms`);
  let offTtk = 0;
  for (const m of ['off', 'naive', 'rhythm', 'farm'] as Mode[]) {
    const rs = SEEDS.map(s => fight(B.def, B.hp, m, s, B.diff ?? 'normal'));
    const ttk = avg(rs.map(r => r.ttk));
    if (m === 'off') offTtk = ttk;
    const judged = rs.reduce((s, r) => s + r.judged, 0), perfect = rs.reduce((s, r) => s + r.perfect, 0);
    const pr = judged ? perfect / judged : 0;
    const echo = avg(rs.map(r => r.echo)), bursts = avg(rs.map(r => r.bursts));
    const d = offTtk ? ttk / offTtk - 1 : 0;
    const qn = rs.reduce((s, r) => s + r.q.n, 0), qun = rs.reduce((s, r) => s + r.q.unaligned, 0);
    const qs = Math.max(...rs.map(r => r.q.stretch)), qw = Math.max(...rs.map(r => r.q.wait)), qi = Math.max(...rs.map(r => r.q.impactMs));
    if (m !== 'off') { cueAgg[m] ??= { n: 0, early: 0, lead: 0 }; for (const r of rs) { cueAgg[m].n += r.cueN; cueAgg[m].early += r.cueEarly; cueAgg[m].lead += r.cueLeadSum; } }
    if (m !== 'off') { const a = covAgg[m] ??= { mech: 0, mechCue: 0, melee: 0, meleeCue: 0 }; for (const r of rs) { a.mech += r.cov.mech; a.mechCue += r.cov.mechCue; a.melee += r.cov.melee; a.meleeCue += r.cov.meleeCue; worstMStretch = Math.max(worstMStretch, r.cov.mStretch); worstMWait = Math.max(worstMWait, r.cov.mWait); } }
    if (m !== 'off') { worstStretch = Math.max(worstStretch, qs); worstWait = Math.max(worstWait, qw); worstImpact = Math.max(worstImpact, qi); totalQ += qn; totalUn += qun; }
    summary[m].softPerf.push(avg(rs.map(r => r.perfSoft))); summary[m].softRolls.push(avg(rs.map(r => r.softRolls))); summary[m].heavyPerf.push(avg(rs.map(r => r.perfHeavy)));
    summary[m].perf.push(pr); summary[m].dTtk.push(d); summary[m].bursts.push(bursts); summary[m].echo.push(echo); summary[m].ttk.push(ttk); summary[m].empty.push(avg(rs.map(r => r.empty))); summary[m].hits.push(avg(rs.map(r => r.hitsTaken)));
    const kills = rs.filter(r => r.killed).length;
    console.log(`    ${MODE_NAME[m]}：TTK ${ttk.toFixed(1)}s（${m === 'off' ? '基线' : (d >= 0 ? '+' : '') + pct(d)}）击杀 ${kills}/10  机制 ${avg(rs.map(r => r.mechPerMin)).toFixed(1)}/分`
      + (m === 'off' ? `  受击 ${avg(rs.map(r => r.hitsTaken)).toFixed(1)}（含近战）` : `  受击 ${avg(rs.map(r => r.hitsTaken)).toFixed(1)}  完美率 ${pct(pr)}（翻滚 ${avg(rs.map(r => r.perfDodge)).toFixed(1)} / 重击 ${avg(rs.map(r => r.perfHeavy)).toFixed(1)} / 判定 ${(judged / rs.length).toFixed(1)} / 空拍不判定 ${avg(rs.map(r => r.empty)).toFixed(1)}）  回响 ${echo.toFixed(1)}  爆发 ${bursts.toFixed(2)}`
      + `  量化：出招 ${(qn / rs.length).toFixed(1)} 次 前摇伸缩≤${pct(qs)} 等待≤原节奏${pct(qw)} 落点离拍≤${qi.toFixed(1)}ms 未对齐 ${qun}`));
    table.push([B.name, m, ttk.toFixed(1), m === 'off' ? '' : pct(d), m === 'off' ? '' : pct(pr), echo.toFixed(1), bursts.toFixed(2)].join(','));
  }
}
console.log('\n  汇总（各首领平均）：');
console.log(`    关    ：TTK ${avg(summary.off.ttk).toFixed(1)}s  受击 ${avg(summary.off.hits).toFixed(1)}`);
for (const m of ['naive', 'rhythm', 'farm'] as Mode[]) console.log(`    ${MODE_NAME[m]}：TTK ${avg(summary[m].ttk).toFixed(1)}s  受击 ${avg(summary[m].hits).toFixed(1)}  空拍不判定 ${avg(summary[m].empty).toFixed(1)}/场  完美率 ${pct(avg(summary[m].perf))}  回响 ${avg(summary[m].echo).toFixed(1)}/场  爆发 ${avg(summary[m].bursts).toFixed(2)}/场  TTK 变化 ${(avg(summary[m].dTtk) >= 0 ? '+' : '') + pct(avg(summary[m].dTtk))}`);
check(worstStretch <= BELL_RULES.quantTol + 1e-9, `出招量化：前摇 / 读条伸缩最大 ${pct(worstStretch)}（≤ 15%）`);
check(worstWait <= BELL_RULES.quantTol + 1e-9, `出招量化：等拍最长占该招冷却 ${pct(worstWait)}（≤ 15%）`);
check(worstImpact <= 20.5, `出招量化：落点离拍最大 ${worstImpact.toFixed(1)}ms（有前摇的招式 0ms；召唤 / 毒池这类立即生效的招式在过拍那一帧出，容差 max(20ms, 1 帧)）`);
{ const all = Object.values(cueAgg); const n = all.reduce((x, y) => x + y.n, 0), e = all.reduce((x, y) => x + y.early, 0), ls = all.reduce((x, y) => x + y.lead, 0);
  console.log(`    判定拍 ${n} 个（随手 / 踩拍 / 空滚合计）：登记时离拍平均 ${(ls / Math.max(1, n)).toFixed(2)} 拍，≥ 2 拍提前可见 ${pct(e / Math.max(1, n))}${BELL.cue2 ? '' : '（bellcue2 关：首领不提前定拍）'}`); }
console.log(`    量化共 ${totalQ} 次，等满 15% 仍未对齐（按原时机出招）${totalUn} 次（${pct(totalUn / Math.max(1, totalQ))}）`);
if (EXT) {
  // 11-26 判定拍覆盖率：首领出招（机制 + 近战普攻）中有多少登记为判定拍
  console.log(`  [11-26] 判定拍覆盖率（首领出招中登记为判定拍的比例；新开关 melee=${BELL.melee ? '开' : '关'}）：`);
  for (const m of ['naive', 'rhythm', 'farm'] as Mode[]) { const a = covAgg[m]; if (!a) continue;
    console.log(`    ${MODE_NAME[m]}：机制 ${pct(a.mechCue / Math.max(1, a.mech))}（${a.mechCue}/${a.mech}）  近战 ${pct(a.meleeCue / Math.max(1, a.melee))}（${a.meleeCue}/${a.melee}）  合计 ${pct((a.mechCue + a.meleeCue) / Math.max(1, a.mech + a.melee))}`); }
  check(worstMStretch <= BELL_RULES.quantTol + 1e-9 && worstMWait <= BELL_RULES.quantTol + 1e-9, `近战对拍：攻击间隔伸缩最大 ${pct(worstMStretch)}、首击等拍最长占攻击间隔 ${pct(worstMWait)}（都 ≤ 15%）`);
}
check(avg(summary.rhythm.perf) > avg(summary.naive.perf), '踩拍打法完美率高于随手打法');
console.log(`    踩拍 vs 随手 TTK：${avg(summary.rhythm.ttk).toFixed(1)}s vs ${avg(summary.naive.ttk).toFixed(1)}s（${avg(summary.rhythm.ttk) < avg(summary.naive.ttk) ? '踩拍更快' : '踩拍不比随手快'}）；逐首领踩拍更快 ${summary.rhythm.ttk.filter((x, i) => x < summary.naive.ttk[i]).length}/${summary.rhythm.ttk.length}`);
if (SOFT) {
  console.log(`  [11-26] 近战软拍（bellmeleesoft 开：近战拍只有翻滚能判完美，重击只对机制拍；踩拍型重击最多等 1 拍对机制拍，软拍只用翻滚踩）：`);
  for (const m of ['naive', 'rhythm', 'farm'] as Mode[]) console.log(`    ${MODE_NAME[m]}：软拍完美翻滚 ${avg(summary[m].softPerf).toFixed(1)}/场（对软拍起滚 ${avg(summary[m].softRolls).toFixed(1)}）  完美重击 ${avg(summary[m].heavyPerf).toFixed(1)}/场`);
  console.log('    逐首领 TTK（随手 / 踩拍）：' + BOSSES.map((B, i) => `${B.name.replace(/（.*$/, '')}${B.diff ? '·噩梦' : ''} ${summary.naive.ttk[i].toFixed(1)}/${summary.rhythm.ttk[i].toFixed(1)}`).join('  '));
}
if (BELL.cueonly) console.log(`    空滚（farm）比踩拍多回响 ${(avg(summary.farm.echo) - avg(summary.rhythm.echo)).toFixed(1)}/场（只判定出招拍：空拍翻滚不判定，空滚刷层已无意义）`);

// ---------------------------------------------------------------- 11-26 脚本首领模型（web/raid.ts 跑不了 three.js：按各首领脚本的冷却 / 首次 / 落地前摇 / 推进排数抄一份，
//   走与 raid.ts 同一份 core/BellScript 计时）。只统计判定拍覆盖率与提前量，不打伤害。条件简化：读条期间「!this.cast」类机制不放；阶段按时间均分。
type RM = { id: string; cd: number | number[]; first: number; k: 'tele' | 'cast' | 'imm' | 'charge' | 'pull'; lead?: number; ts?: number[]; ph?: number; nc?: boolean };
const RAID_MODEL: Record<string, RM[]> = {
  gorak: [{ id: 'fissure', cd: [9, 7], first: 4, k: 'tele', ts: [0, 1, 2].map(i => 1.1 + i * 0.4) }],
  twins: [{ id: 'pull', cd: 15, first: 8, k: 'pull', lead: 1.6 }],
  samur: [{ id: 'rocks', cd: [6.5, 5], first: 3, k: 'tele', lead: 1.8 }, { id: 'charge', cd: 13, first: 7, k: 'charge', lead: 1.4 }],
  priest: [{ id: 'erupt', cd: 8, first: 4, k: 'tele', lead: 1.6, nc: true }, { id: 'summon', cd: 30, first: 0, k: 'imm', ph: 1, nc: true }, { id: 'sac', cd: 30, first: 14, k: 'cast', lead: 6, nc: true }],
  valkaz: [{ id: 'meteor', cd: [7, 7, 9], first: 5, k: 'tele', lead: 1.5 }, { id: 'wave', cd: 11, first: 6, k: 'tele', ts: [0, 1, 2, 3].map(r => 1.8 + r * 0.9), ph: 0 }, { id: 'collapse', cd: 7, first: 2, k: 'tele', lead: 2.2, ph: 1 }, { id: 'throne', cd: 20, first: 1, k: 'tele', lead: 4.5, ph: 2 }],
  keeper: [{ id: 'dirt', cd: 9, first: 4, k: 'tele', lead: 1.6 }, { id: 'chain', cd: [18, 15], first: 7, k: 'imm' }],
  vesra: [{ id: 'blizzard', cd: 7, first: 4, k: 'tele', lead: 1.5 }],
  wyrm: [{ id: 'tail', cd: 6, first: 3, k: 'tele', lead: 0.9 }, { id: 'frost', cd: 8, first: 5, k: 'tele', lead: 1.5 }],
  knights: [{ id: 'whirl', cd: 9, first: 6, k: 'tele', lead: 1.4 }, { id: 'charge', cd: 11, first: 8, k: 'tele', lead: 1.3 }],
  ithran: [{ id: 'comet', cd: [7, 7, 5], first: 4, k: 'tele', lead: 1.5 }, { id: 'prison', cd: 22, first: 3, k: 'imm', ph: 1 }],
  kasra: [{ id: 'burrow', cd: 16, first: 9, k: 'imm' }, { id: 'hatch', cd: 20, first: 0, k: 'imm', ph: 1 }, { id: 'sting', cd: 9, first: 5, k: 'tele', lead: 1.3 }],
  rashid: [{ id: 'dyn', cd: 14, first: 6, k: 'tele', lead: 3 }, { id: 'blade', cd: 9, first: 4, k: 'tele', ts: [1, 2, 3, 4].map(k => 1.0 + k * 0.15) }],
  setekh: [{ id: 'eye', cd: 22, first: 10, k: 'cast', lead: 3, nc: true }, { id: 'sand', cd: 6, first: 0, k: 'imm', ph: 1 }, { id: 'mummy', cd: 30, first: 0, k: 'imm', ph: 2 }, { id: 'slam', cd: 10, first: 5, k: 'tele', lead: 1.4, nc: true }],
  warden: [{ id: 'slam', cd: 8, first: 4, k: 'tele', lead: 1.3 }],
  trolls: [{ id: 'boulder', cd: 11, first: 5, k: 'tele', lead: 1.8 }, { id: 'smash', cd: 9, first: 7, k: 'tele', lead: 1.4 }],
  urga: [{ id: 'totem', cd: 25, first: 6, k: 'imm' }, { id: 'lance', cd: 18, first: 10, k: 'cast', lead: 3, nc: true }, { id: 'nova', cd: 12, first: 8, k: 'tele', lead: 1.6, nc: true }, { id: 'storm', cd: 8, first: 2, k: 'tele', lead: 1.5, ph: 1 }],
  holger: [{ id: 'stomp', cd: 10, first: 5, k: 'tele', lead: 1.6, nc: true }, { id: 'throw', cd: 20, first: 12, k: 'imm', nc: true }, { id: 'aval', cd: 14, first: 2, k: 'tele', lead: 1.7, ph: 1 }, { id: 'armor', cd: 30, first: 3, k: 'cast', lead: 5, ph: 2, nc: true }],
  heart: [{ id: 'slam', cd: 8, first: 4, k: 'tele', lead: 1.3 }],
  overseer: [{ id: 'whip', cd: 8, first: 4, k: 'tele', ts: [1, 2, 3, 4].map(k => 1.0 + k * 0.12) }, { id: 'workers', cd: 25, first: 8, k: 'imm' }],
  golem: [{ id: 'hammer', cd: 9, first: 5, k: 'tele', lead: 1.4 }],
  master: [{ id: 'pour', cd: 13, first: 5, k: 'tele', lead: 2.4, nc: true }, { id: 'wave', cd: 15, first: 9, k: 'tele', lead: 1.7 }, { id: 'minis', cd: 35, first: 0, k: 'imm', ph: 1 }],
  statue: [{ id: 'slam', cd: 8, first: 4, k: 'tele', lead: 1.3 }],
};
/** 一场脚本首领模型（240 秒，60 帧）：返回覆盖率与判定拍提前量 */
function raidModel(id: string, ms: RM[]) {
  const tbl = RAID_BELL_BEATS[id];
  const bs = new BellScript(() => true); const c = bs.clock = new BeatClock(tbl);
  const cds: Record<string, number> = {}; const dt = 1 / 60, T = 240, nPh = tbl.phases.length;
  let castUntil = -1, ph = 0;
  const seen = new Set<number>(); let cueN = 0, early = 0;
  for (let t = 0; t < T; t += dt) {
    c.update(dt);
    for (const k in cds) cds[k] = Math.max(0, cds[k] - dt);
    const p2 = Math.min(nPh - 1, Math.floor(t / T * nPh)); if (p2 > ph) { ph = p2; c.setPhase(ph); bs.dropPlans(); }
    const casting = c.t < castUntil;
    for (const m of ms) {
      if (m.ph !== undefined && (m.ph === 0 ? ph !== 0 : ph < m.ph)) continue;
      if (m.nc && casting) continue;
      const cd = Array.isArray(m.cd) ? m.cd[Math.min(ph, m.cd.length - 1)] : m.cd;
      if (!bs.ready(cds, m.id, cd, m.first, BELL_MODEL_LEAD(m), false)) continue;
      if (m.k === 'tele') { const ts = m.ts ? bs.seq(m.ts) : [m.lead!]; for (const x of ts) bs.snap(x, true); }
      else if (m.k === 'cast') castUntil = c.t + bs.snap(m.lead!, true);
      else if (m.k === 'charge') { const w = BELL.special ? bs.snap(1.4, true) : 1.4; const v = bs.snap(w, true); if (!BELL.special && Math.abs(v - 1.4) > 1e-6) bs.uncue(); }   // 特殊关：路径红圈吸了拍但起步仍在原 1.4 秒 = 不算对上
      else if (m.k === 'pull') { if (BELL.special) castUntil = c.t + bs.snap(1.6, true); else castUntil = c.t + 1.6; }
    }
    bs.endScript();
    for (const q of c.cues(c.t - 1, c.t + 30)) { const k = Math.round(q.time * 1000); if (seen.has(k)) continue; seen.add(k); cueN++; if ((q.time - q.at) / c.period >= 2 - 1e-3) early++; }
  }
  return { plan: bs.plan, mech: bs.cov.mech, mechCue: bs.cov.mechCue, seq: bs.cov.seq, seqBeat: bs.cov.seqBeat, seqSame: bs.cov.seqSame, cueN, early, q: bs.quant };
}
/** 模型里每招带给 ready() 的 lead（与 raid.ts 调用处一致）：立即生效 = 0；红圈 = 第一排落地延迟；读条 = 读条时长；冲锋 = 刨地 1.4；妮丝牵引只在 bellspecial 开时带 */
const BELL_MODEL_LEAD = (m: RM): number | undefined => m.k === 'imm' ? 0 : m.k === 'pull' ? (BELL.special ? 1.6 : undefined) : m.k === 'charge' ? 1.4 : m.ts ? m.ts[0] : m.lead;
if (EXT) {
  console.log('\n  [11-26] 脚本首领模型（22 个 raid.ts 首领，各 240 秒；与 raid.ts 共用 core/BellScript）：');
  let mech = 0, cue = 0, sq = 0, sb = 0, ss = 0, cn = 0, ce = 0, wst = 0, wwait = 0, pn = 0, pf = 0, pd = 0;
  const rows: string[] = [];
  for (const [id, ms] of Object.entries(RAID_MODEL)) {
    const r = raidModel(id, ms); mech += r.mech; cue += r.mechCue; sq += r.seq; sb += r.seqBeat; ss += r.seqSame; cn += r.cueN; ce += r.early;
    pn += r.plan.n; pf += r.plan.fallback; pd += r.plan.dropped;
    wst = Math.max(wst, r.q.maxStretchErr); wwait = Math.max(wwait, r.q.maxWaitRatio);
    rows.push(`${id} ${pct(r.mechCue / Math.max(1, r.mech))}`);
  }
  for (let i = 0; i < rows.length; i += 6) console.log('    ' + rows.slice(i, i + 6).join('   '));
  console.log(`    机制判定拍覆盖率 ${pct(cue / Math.max(1, mech))}（${cue}/${mech}）  推进红圈 ${sq} 排：落在拍上 ${pct(sb / Math.max(1, sq))}、与上一排挤在同一拍 ${pct(ss / Math.max(1, sq))}  判定拍 ${cn} 个，≥ 2 拍提前可见 ${pct(ce / Math.max(1, cn))}`);
  console.log(`    提前定拍（bellcue2raid ${BELL.cue2raid ? '开' : '关'}）：定拍 ${pn} 次，等不起退回原逻辑 ${pf} 次，作废撤拍 ${pd} 次`);
  check(wst <= BELL_RULES.quantTol + 1e-9 && wwait <= BELL_RULES.quantTol + 1e-9, `脚本首领：吸拍伸缩最大 ${pct(wst)}、等拍最长占冷却 ${pct(wwait)}（都 ≤ 15%）`);
}

if (EXT) {
  // 11-26 钟声与配乐相位：开战对齐后，钟（游戏时间，含顿帧）与配乐（真实时间）的偏差 ≤ 30ms 的时间占比；对齐只在没有未过完的判定拍时进行
  console.log(`\n  [11-26] 钟声与配乐相位（bellphase ${BELL.phase ? '开' : '关'}；命令行没有配乐：配乐零点随机、按真实时间走，钟每次顿帧落后 stop × 0.92）：`);
  if (!BELL.phase) console.log('    bellphase 关：开战不对齐，不重新对齐');
  else for (const m of ['naive', 'rhythm'] as Mode[]) {
    let fr = 0, sy = 0, al = 0, bl = 0, mx = 0, ttk = 0, n = 0;
    for (const B of BOSSES) for (const sd of SEEDS.slice(0, 5)) {
      const ph: PhaseSim = { music0: ((sd * 0.618) % 1) * 3, frames: 0, sync: 0, aligned: 0, blocked: 0, maxErr: 0 };
      const r = fight(B.def, B.hp, m, sd, B.diff ?? 'normal', ph); fr += ph.frames; sy += ph.sync; al += ph.aligned; bl += ph.blocked; mx = Math.max(mx, ph.maxErr); ttk += r.ttk; n++;
    }
    console.log(`    ${MODE_NAME[m]}：同相（|偏差| ≤ 30ms）时间 ${pct(sy / Math.max(1, fr))}，对齐 ${(al / n).toFixed(1)} 次 / 场，想对齐但有未过判定拍 ${(bl / n / 60).toFixed(1)} 秒 / 场，最大偏差 ${(mx * 1000).toFixed(0)}ms，TTK ${(ttk / n).toFixed(1)}s`);
  }
  { const c = new BeatClock({ key: 'p', name: 'p', source: 'hand', phases: [{ bpm: 80 }] }); c.update(1.234); const z = -0.37;
    const ok1 = c.alignPhase(z) && Math.abs(c.phaseErr(z)) < 1e-9 && Math.abs(((c.nextBeat(c.t) - z) / c.period) % 1) < 1e-6;
    c.addCue(c.nextBeat(c.t + 0.5)); const ok2 = !c.alignPhase(z + 0.2);
    check(ok1 && ok2, '相位对齐：拍格穿过配乐零点（整小节）；还有未过的判定拍时不挪拍格'); }
}

if (ONLY1) { console.log(fails ? `\n${fails} 项未通过` : '\n全部通过'); if (fails) process.exitCode = 1; }
else {
// ---------------------------------------------------------------- 2. 脚本首领（长副本 / 三首领副本 / 深渊）与全部节拍表
console.log('\n== 2. 节拍表与脚本首领量化（snapDelay：冷却 / 读条 / 红圈在 ±15% 内吸到拍点）==');
{
  let rng = 12345; const r = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  const CDS = [3.6, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 25, 30, 35], LEADS = [0.9, 1.1, 1.2, 1.4, 1.5, 1.6, 1.8, 2, 2.2, 2.5, 3, 6];
  const rows: string[] = [];
  let worst = 0, aligned = 0, n = 0;
  for (const tbl of [...Object.values(RAID_BELL_BEATS), ...Object.values(BELL_BEATS)]) {
    let a = 0, k = 0;
    for (let ph = 0; ph < tbl.phases.length; ph++) {
      const c = new BeatClock(tbl); c.setPhase(ph); c.update(5);
      for (let i = 0; i < 200; i++) {
        c.update(r() * 0.9);
        const d = (i % 2 ? CDS : LEADS)[Math.floor(r() * (i % 2 ? CDS.length : LEADS.length))];
        const v = snapDelay(c, c.t, d);
        worst = Math.max(worst, Math.abs(v / d - 1)); k++; n++;
        if (Math.abs(c.nearest(c.t + v).delta) < 1e-6) { a++; aligned++; }
      }
    }
    rows.push(`${tbl.key}(${tbl.phases.map(s => s.bpm).join('→')}${tbl.source === 'hand' ? '·手写' : ''}) ${pct(a / k)}`);
  }
  for (let i = 0; i < rows.length; i += 4) console.log('    ' + rows.slice(i, i + 4).join('   '));
  check(worst <= BELL_RULES.quantTol + 1e-9, `全部 ${Object.keys(RAID_BELL_BEATS).length + Object.keys(BELL_BEATS).length} 条节拍表：吸附伸缩最大 ${pct(worst)}（≤ 15%）`);
  console.log(`    随机冷却 / 前摇共 ${n} 次，吸到拍点 ${pct(aligned / n)}（其余对不上拍的保持原值，不超出 ±15%）`);
}

// ---------------------------------------------------------------- 3. 判定窗口 / 回响 / 爆发单元
console.log('\n== 3. 判定 / 回响 / 爆发 ==');
{
  BELL.on = BELL.judge = BELL.burst = BELL.quant = true; bellClearAll();
  const tbl = { key: 't', name: 't', source: 'hand' as const, phases: [{ bpm: 60 }] };
  const c = new BeatClock(tbl);
  const boss = new U('B', 'enemy', 1000, { x: 0, z: 0 }); boss.ccImmune = true;
  const add = new U('A', 'enemy', 100, { x: 3, z: 0 });
  const far = new U('F', 'enemy', 100, { x: 30, z: 0 });
  const fN = new BellBeatFight({ key: 't', clock: c, unit: boss, diff: 'normal', quant: { n: 0, maxStretchErr: 0, maxWaitRatio: 0, maxImpactErrMs: 0, unaligned: 0 }, engagedAt: 0 });
  for (let i = 1; i <= 12; i++) c.addCue(i);   // 以下单元测试的拍都当判定拍（首领出招拍）；只判定出招拍的专项测试在后面
  const hN = windowFor('normal') / 2, hH = windowFor('heroic') / 2;   // 半宽（毫秒）：bellwide 开 150 / 100，关 100 / 75
  c.t = 1 + (hN - 1) / 1000; check(fN.judge('dodge')!.perfect, `普通：拍后 ${hN - 1}ms 翻滚 = 完美（窗口 ${hN * 2}ms 总宽）`);
  c.t = 2 + (hN + 1) / 1000; check(!fN.judge('dodge')!.perfect && fN.echo === 1, `普通：拍后 ${hN + 1}ms = 落拍，不扣层（回响仍 1）`);
  const fH = new BellBeatFight({ ...fN.src, diff: 'heroic' });
  c.t = 3 + (hH - 1) / 1000; check(fH.judge('heavy')!.perfect, `英雄及以上：拍后 ${hH - 1}ms = 完美（窗口 ${hH * 2}ms）`);
  c.t = 4 + (hH + 1) / 1000; check(!fH.judge('heavy')!.perfect, `英雄及以上：拍后 ${hH + 1}ms = 落拍`);
  { const w0 = BELL.wide; BELL.wide = true; const a = [windowFor('normal'), windowFor('heroic'), windowFor('nightmare'), windowFor('hell')]; BELL.wide = false; const b = [windowFor('normal'), windowFor('heroic'), windowFor('nightmare'), windowFor('hell')]; BELL.wide = w0;
    check(a.join() === '300,200,200,200' && b.join() === '200,150,150,150', `窗口：放宽 ${a.join('/')}ms（普通/英雄/噩梦/炼狱），?off=bellwide ${b.join('/')}ms`); }
  c.t = 5.0; fN.judge('heavy'); c.t = 5.01; const dup = fN.judge('heavy')!; check(!!dup.dup && fN.echo === 2, '同一拍多段重击只叠 1 层');
  for (let i = 6; i <= 8; i++) { c.t = i; fN.judge('dodge'); }
  check(fN.echo === 5 && fN.burstReady, `回响满 ${BELL_RULES.echoMax} 层可以爆发`);
  check(fN.burst({ x: 0, z: 0 }, [boss, add, far]) && fN.echo === 0, '爆发消耗全部回响');
  check(add.status.isStunned && !far.status.isStunned, `范围 ${BELL_RULES.burstRadius} 米内小怪眩晕，范围外不受影响`);
  check(boss.status.isStunned && Math.abs(boss.status.vuln - BELL_RULES.execVuln) < 1e-9, `首领（免控）进入 ${BELL_RULES.execSec} 秒处决窗口：眩晕 + 受伤 +${BELL_RULES.execVuln * 100}%`);
  boss.status.tick(BELL_RULES.execSec + 0.01);
  check(!boss.status.isStunned && boss.status.vuln === 0, '处决窗口结束');
  { const fM = new BellBeatFight({ ...fN.src, diff: 'normal' });
    c.t = 10.05; check(Math.abs(fM.heavyDamageMul() - (1 + BELL_RULES.perfectHeavyDmg)) < 1e-9, `完美重击（拍后 50ms）伤害 ×${(1 + BELL_RULES.perfectHeavyDmg).toFixed(2)}`);
    c.t = 10.4; check(fM.heavyDamageMul() === 1, '落拍重击伤害 ×1');
    BELL.heavy = false; c.t = 11.0; check(fM.heavyDamageMul() === 1 && fM.judge('heavy')!.perfect, '?off=bellheavy：仍判定完美 / 叠回响，但不加伤'); BELL.heavy = true; }
  // 11-25 只判定出招拍（?off=bellcueonly 关）
  { const c2 = new BeatClock(tbl); const f2 = new BellBeatFight({ ...fN.src, clock: c2, diff: 'normal' }); const h = windowFor('normal') / 2;
    check(c2.addCue(3.02) === 3 && c2.addCue(4.1) === null, '判定拍登记：离拍 ≤35ms 记到那一拍，对不上拍的出招不算判定拍');
    c2.t = 2; const e = f2.judge('dodge')!;
    if (BELL.cueonly) {
      check(!!e.empty && !e.perfect && f2.stats.judged === 0 && f2.stats.empty === 1, '只判定出招拍：空拍（2 拍）翻滚 = 不判定（不计完美率，不叠回响）');
      c2.t = 3 + (h - 1) / 1000; check(f2.judge('dodge')!.perfect && f2.echo === 1, `只判定出招拍：判定拍（3 拍）后 ${h - 1}ms 翻滚 = 完美`);
      c2.addCue(5); c2.removeCue(5); c2.t = 5; check(!!f2.judge('heavy')!.empty, '读条被打断撤掉的判定拍不再判定');
      c2.t = 3.05; check(Math.abs(f2.heavyDamageMul() - (1 + BELL_RULES.perfectHeavyDmg)) < 1e-9 && (c2.t = 2.0, f2.heavyDamageMul() === 1), '完美重击加成也只在判定拍上');
    } else check(e.perfect, '?off=bellcueonly：每一拍都判定（空拍翻滚也算完美）');
  }
  // 11-26 近战软拍（?off=bellmeleesoft 关）
  if (SOFT) { const c3 = new BeatClock(tbl); const f3 = new BellBeatFight({ ...fN.src, clock: c3, diff: 'normal' });
    c3.addCue(2, true); c3.addCue(4); c3.addCue(6, true); c3.addCue(6);
    c3.t = 2.05; const d = f3.judge('dodge')!; check(d.perfect && !!d.soft && f3.echo === 1, '近战软拍：软拍上翻滚 = 完美（给回响），结果标 soft');
    c3.t = 2.05; check(f3.heavyDamageMul() === 1 && !!f3.judge('heavy')!.empty && f3.stats.perfectHeavy === 0, '近战软拍：软拍上重击 = 不判定、不吃完美重击加成');
    c3.t = 4.05; check(Math.abs(f3.heavyDamageMul() - (1 + BELL_RULES.perfectHeavyDmg)) < 1e-9 && f3.judge('heavy')!.perfect, '近战软拍：机制拍上重击照旧完美 + 加成');
    check(c3.isCue(6, true) && !c3.isSoft(6), '同一拍近战 + 机制都登记 = 机制拍');
    c3.removeCue(6, true); check(c3.isCue(6, true), '近战撤拍不带走同一拍的机制拍');
    c3.addCue(8, true); c3.removeCue(8); check(c3.isCue(8) && c3.isSoft(8), '机制撤拍不带走同一拍的近战软拍');
    BELL.meleesoft = false; check(!c3.isSoft(2) && c3.isCue(2, true), '?off=bellmeleesoft：近战拍与机制拍无区别'); BELL.meleesoft = true; }
  BELL.burst = false; const fx2 = new BellBeatFight(fN.src); c.t = 9; fx2.judge('dodge'); check(fx2.echo === 0 && fx2.stats.perfect === 1, '?off=bellburst：仍判定完美，但不叠回响、不能爆发');
  BELL.burst = true;
}

// ---------------------------------------------------------------- 11-25 战斗特写 A：完美翻滚子弹时间 × 顿帧 × 判定时钟（core/HitFeel slowMo / beatScale）
{
  console.log('\n== 战斗特写：子弹时间与判定时钟 ==');
  const C = BELL_CAM, f = new HitFeel();
  f.emitRaw(0.06, 0, 0.08); f.slowMo(C.slowHold, C.slowScale, C.slowIn, C.slowOut, 'dodge');
  const s1 = f.update(1 / 60);
  check(s1 === 0.08 && f.beatScale === 0.08, `顿帧（×0.08）与子弹时间叠加取小：${s1}，节拍倍率 ${f.beatScale}（顿帧照常进节拍轴）`);
  for (let i = 0; i < 6; i++) f.update(1 / 60);   // 顿帧 60ms 过去
  const s2 = f.update(1 / 60);
  check(Math.abs(s2 - C.slowScale) < 1e-9 && f.beatScale === 1, `顿帧结束后子弹时间仍在（×${s2.toFixed(2)}），节拍倍率回到 1（子弹时间不进节拍轴）`);
  f.emitRaw(0.04, 0, 0.08); const s3 = f.update(1 / 60);
  check(s3 === 0.08 && !!f.slow, '慢放中再来一次顿帧：取小，且不覆盖子弹时间');
  for (let i = 0; i < 40; i++) f.update(1 / 60);
  check(f.slow === null && f.update(1 / 60) === 1, `子弹时间约 ${(C.slowIn + C.slowHold + C.slowOut).toFixed(2)} 秒（真实时间）后结束，倍率回到 1`);
  // 同一段 6 秒战斗（60 帧 / 秒，每 0.75 秒一次完美翻滚顿帧）：一份每次完美翻滚都开子弹时间，一份不开。节拍时钟按 rawDt × beatScale 走 → 两份逐帧一致
  const tbl = BELL_BEATS['铸钟巨像'] ?? Object.values(BELL_BEATS)[0];
  const run = (slow: boolean) => { const fe = new HitFeel(), c = new BeatClock(tbl); const ticks: string[] = []; let player = 0;
    for (let k = 0; k < 360; k++) { if (k % 45 === 20) { fe.emitRaw(0.06, 0, 0.08); if (slow) fe.slowMo(C.slowHold, C.slowScale, C.slowIn, C.slowOut, 'dodge'); }
      const sc = fe.update(1 / 60); player += sc / 60; for (const b of c.update(fe.beatScale / 60)) ticks.push(`${k}:${b.index}`); }
    return { t: c.t, ticks: ticks.join(','), player }; };
  const on = run(true), off = run(false);
  check(on.t === off.t && on.ticks === off.ticks, `开子弹时间：节拍时钟逐帧一致（6 秒 ${off.ticks.split(',').length} 拍，同一帧过拍）——慢放期间拍点不漂移、窗口不变宽`);
  check(off.player - on.player > 0.5, `玩家 / 特效时间确实被慢放（6 秒里少走 ${(off.player - on.player).toFixed(2)} 秒）`);
}

// ---------------------------------------------------------------- 输出 CSV（给表格用）
console.log('\n== CSV（首领,打法,TTK秒,TTK变化,完美率,回响/场,爆发/场）==');
for (const l of table) console.log('  ' + l);
console.log(fails ? `\n${fails} 项未通过` : '\n全部通过');
if (fails) process.exitCode = 1;
}
