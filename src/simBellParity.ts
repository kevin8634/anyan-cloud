// 运行：BELL_OFF=bellbeat npm run bellbeat:parity —— ?off=bellbeat 关闭对照（11-25）
// 只依赖 core/BossBrain + core/Combat + 首领数据（原快照 d0fe26e 里都有），逐帧打印首领事件日志（红圈 / 读条 / 阶段 / 召唤 / 毒池 / 回血）。
// 同一个文件放进原快照编译运行，与本分支 BELL_OFF=bellbeat 的输出逐字节比对：一致 = 关掉即完全回到原行为（core 层）。
import { CombatUnit, CombatWorld, EffectSystem, StatusSet, Pos, Faction } from './core/Combat';
import { BossBrain, BossDef } from './core/BossBrain';
import { BOSS_GROK, BOSS_GROK_HP, GROK_NIGHTMARE } from './data/dungeon_darkrock';
import { BOSS_ROTROOT, BOSS_ROTROOT_HP, ROTROOT_NIGHTMARE } from './data/dungeon_swamp';
import { applyNightmareMechanic } from './data/dungeon_plus';
import { WORLD_BOSSES } from './data/world_bosses';

class U implements CombatUnit {
  status = new StatusSet(); hp: number; ccImmune = false;
  onInterrupt?: () => boolean;
  constructor(public uid: string, public faction: Faction, public maxHp: number, public pos: Pos) { this.hp = maxHp; }
  get alive() { return this.hp > 0; }
  getPos() { return this.pos; }
}
const BOSSES: [string, BossDef, number][] = [
  ['grok', BOSS_GROK, BOSS_GROK_HP], ['grok_nm', applyNightmareMechanic(BOSS_GROK, GROK_NIGHTMARE), BOSS_GROK_HP * 2],
  ['rotroot', BOSS_ROTROOT, BOSS_ROTROOT_HP], ['rotroot_nm', applyNightmareMechanic(BOSS_ROTROOT, ROTROOT_NIGHTMARE), BOSS_ROTROOT_HP * 2],
  ...Object.values(WORLD_BOSSES).map(w => [w.id, w.boss, w.mob.hp] as [string, BossDef, number]),
];
let h = 2166136261, lines = 0;
const out = (s: string) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 10; h = Math.imul(h, 16777619); lines++; if (process.argv.includes('--full')) console.log(s); };
declare const process: { argv: string[] };
for (const [id, def, hp] of BOSSES) {
  let seed = 4242;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const p = new U('p', 'player', 1e9, { x: 0, z: 0 });
  const b = new U('b', 'enemy', hp, { x: 2.5, z: 0 }); b.ccImmune = true;
  const world: CombatWorld = { units: () => [p, b], resetCooldown: () => {} };
  const fx = new EffectSystem(world, rng);
  let t = 0;
  const T = () => t.toFixed(4);
  const bb = new BossBrain(b, { ...b.pos }, def, (tg, d, el) => { const v = fx.dealDamage(tg, d, el, b); out(`${T()} hit ${tg.uid} ${v} ${el}`); }, {
    onTelegraph: (i, pos, r, d, n) => out(`${T()} tele ${i} ${pos.x.toFixed(3)},${pos.z.toFixed(3)} r${r} d${d.toFixed(4)} ${n}`),
    onTelegraphResolve: (i, hit) => out(`${T()} resolve ${i} ${hit}`),
    onTelegraphDodged: i => out(`${T()} dodged ${i}`),
    onCastStart: (n, c) => out(`${T()} cast ${n} ${c.toFixed(4)}`), onCastEnd: (n, ok) => out(`${T()} castEnd ${n} ${ok}`),
    onPhase: (ph, i) => out(`${T()} phase ${i} ${ph.name}`), onSummon: (n, u) => out(`${T()} summon ${n} ${u}`),
    onZone: (i, pos, r, d, n) => out(`${T()} zone ${i} ${pos.x.toFixed(3)},${pos.z.toFixed(3)} ${r} ${d} ${n}`), onZoneEnd: i => out(`${T()} zoneEnd ${i}`),
    onHeal: v => out(`${T()} heal ${v}`), onEngage: () => out(`${T()} engage`),
  }, rng);
  b.onInterrupt = () => bb.interrupt();
  const dt = 1 / 30;
  let k = 0;
  for (; t < 400 && b.alive; t += dt, k++) {
    const it = bb.update(dt, p);
    fx.update(dt);
    if (k % 30 === 0) fx.dealDamage(b, hp / 150, 'physical', p);
    if (k % 211 === 100) p.status.add({ key: 'roll', kind: 'invuln', remaining: 0.35, source: p });   // 固定时刻翻滚
    if (bb.isCasting && k % 97 === 0) bb.interrupt();
    if (k % 15 === 0) out(`${T()} st ${it.state} ${it.phaseIndex} ${it.casting ? it.casting.name + ':' + it.casting.progress.toFixed(4) : '-'} ${b.hp} ${Math.round(p.hp)}`);
  }
  out(`END ${id} ${T()} ${b.hp}`);
  console.log(`${id}: ${lines} 行  hash ${(h >>> 0).toString(16)}`);
}
console.log(`TOTAL hash ${(h >>> 0).toString(16)} 行 ${lines}`);
