// Castwright 读取层 + 打击感执行器自检：npm run cwfeel（只用 src/core；测试数据 arena/cw_selftest，导出用 arena/cw_mock_serve.mjs）
import { CWTOL, SkillFeelTable, TOLERANCE_MUL, judgeWindowOf, overlayStats } from './core/SkillFeel';
import { CwFeelRunner, HOOK_NAMES, beatTimes, vfxDelay } from './core/CwFeel';
import { BELL, BeatClock, BellBeatFight, bellClearAll, windowFor } from './core/BellBeat';
import type { SkillDef } from './core/types';
// 没装 @types/node（同 simBellParity）：只声明用到的几个
declare const require: (m: string) => any;   // eslint-disable-line @typescript-eslint/no-explicit-any
declare const process: { execPath: string; exit(c: number): never };
const { execFileSync } = require('child_process'), { readFileSync, mkdtempSync } = require('fs'), { join } = require('path'), { tmpdir } = require('os');

let fail = 0, n = 0;
const ok = (c: boolean, s: string) => { n++; if (!c) { fail++; console.log('✗ ' + s); } else console.log('✓ ' + s); };
const out = mkdtempSync(join(tmpdir(), 'cwfeel-'));
execFileSync(process.execPath, ['arena/cw_mock_serve.mjs', 'export', 'arena/cw_selftest', out]);
const bundle = JSON.parse(readFileSync(join(out, 'bundle.json'), 'utf8'));
const EX = 'arena/cw_selftest/spec_examples/';   // 规格附带 examples/ 原样副本

// 1 校验
{
  const t = new SkillFeelTable();
  ok(!t.load({ ...bundle, format: 'x' }).ok, 'format 不对拒读');
  ok(!t.load({ ...bundle, formatVersion: 2 }).ok, 'formatVersion=2 拒读');
  const b2 = JSON.parse(JSON.stringify(bundle)); b2.futureField = 1; b2.abilities[0].newThing = { a: 1 }; b2.vfx.hitFeel.abilities.triple_slash[0].feel.zzz = 3; b2.vfx.hitFeel.abilities.triple_slash[0].feel.shake.weird = 'q';
  const r = t.load(b2);
  ok(r.ok && r.kind === 'bundle' && r.count === 2, `未知字段忽略、读 2 个技能（${r.count}）`);
  ok(t.segments('triple_slash').length === 3 && t.segments('whirlwind').length === 1, '三连斩 3 段 / 旋风斩 1 段');
  const s2 = t.segments('triple_slash')[2];
  ok(s2.time === 1.3 && s2.feel.hitStop.attacker === 0.09 && s2.feel.shake.amp === 0.32 && s2.feel.reaction === 'knockdown', '第 3 段 feel 读对（顿帧 0.09 / 重震 0.32 / 倒地）');
  ok(!!s2.beat && s2.beat.at === 2.5 && s2.beat.judge && s2.beat.align === 'snap' && s2.beat.maxStretch === 0.15, '节拍字段 at=2.5 judge 默认 maxStretch 0.15');
  ok(t.beatMarks('triple_slash').length === 3 && t.castAlign('triple_slash') === 'next', 'vfx.beats 汇总 3 条、castAlign=next');
  ok(t.displayName('whirlwind') === '旋风斩', '显示名');
  // 2 兼容视图
  const g = t.get('triple_slash')!;
  ok(g.hitstopMs === 60 && g.heavy === true, `没执行器：第一段退化顿帧 60ms；有 judge 段 → heavy（${g.hitstopMs}, ${g.heavy}）`);
  t.executor = true;
  ok(t.get('triple_slash')!.hitstopMs === undefined, '有执行器：不给 hitstopMs（避免重复顿帧）');
  ok(t.get('whirlwind')!.heavy === undefined, '没有 beat 字段的技能 heavy 按槽位回退');
  BELL.skillfeel = false; ok(t.segments('triple_slash').length === 0 && t.get('triple_slash') === undefined, '?off=skillfeel → 无数据'); BELL.skillfeel = true;
  // 3 stats 覆盖
  const def = { id: 'whirlwind', name: '旋风斩', stats: { damage: 45, cooldown: 6, range: 0, radius: 4, projectileCount: 1, castTime: 0, cost: 20 } } as unknown as SkillDef;
  const ch = overlayStats(def, { id: 'whirlwind', stats: { damage: { value: 50, unit: 'abs' }, radius: 4.5, speed: 9 } });
  ok(def.stats.damage === 50 && def.stats.radius === 4.5 && ch.length === 2, `stats 覆盖 45→50 / 4→4.5（${ch.join('；')}）`);
  const w: string[] = []; overlayStats(def, { id: 'whirlwind', stats: { damage: { value: 65, unit: 'pctAtk' } } }, s => w.push(s));
  ok(def.stats.damage === 50 && w.length === 1, 'pctAtk 不覆盖并警告');
  const tables = [{ whirlwind: def }, { whirlwind: def }];
  const ch2 = t.applyStats(tables, ['whirlwind']);
  ok(def.stats.damage === 45 && ch2.length === 2, `applyStats 同一对象只改一次（${ch2.join('；')}）`);
}
// 4 单个文件拖入（兼容旧拖入）
{
  const t = new SkillFeelTable();
  ok(t.load(readFileSync(EX + 'timelines_triple_slash.json', 'utf8')).kind === 'timeline' && t.segments('triple_slash').length === 0, '规格示例原始时间轴：hit 片段没有 hitFeel 模块 → 0 段（只有判定窗口）');
  const r = t.load(readFileSync('arena/cw_selftest/timelines/triple_slash.json', 'utf8'));
  ok(r.kind === 'timeline' && t.segments('triple_slash').length === 3, '单个时间轴拖入 → 3 段');
  ok(t.load(readFileSync(EX + 'abilities_whirlwind.json', 'utf8')).kind === 'ability', '单个技能文件');
  const d = t.load({ format: 'darkrock-skillfeel', version: 1, skills: [{ id: 'slash', shake: 0.1 }] });
  ok(d.kind === 'draft' && d.warnings.some(x => x.includes('已废弃')), '旧草案格式：读但警告已废弃');
  const p = t.load({ ...JSON.parse(readFileSync('arena/cw_selftest/timelines/triple_slash.json', 'utf8')), tracks: [{ kind: 'hit', clips: [{ start: 0.1, module: 'hitFeel', params: { preset: 'heavy' } }] }] });
  ok(p.warnings.some(x => x.includes('预设 heavy')), '单独时间轴用预设名：警告');
}
// 5 执行器：9 个回调
{
  const t = new SkillFeelTable(); t.load(bundle);
  const got: Record<string, number> = {};
  const hooks = Object.fromEntries(HOOK_NAMES.map(h => [h, () => { got[h] = (got[h] ?? 0) + 1; }]));
  const R = new CwFeelRunner(t, hooks);
  const tg = [{ actor: 'a', pos: { x: 2, y: 0, z: 0 } }, { actor: 'b', pos: { x: 0, y: 0, z: 2 } }];
  R.cast('triple_slash', { casterPos: () => ({ x: 0, y: 0, z: 0 }), targets: () => tg });
  for (let i = 0; i < 120; i++) R.update(1 / 60);
  ok(HOOK_NAMES.every(h => (got[h] ?? 0) > 0), `三连斩三段触发全部 9 个回调（${JSON.stringify(got)}）`);
  ok(got.onFlash === 3 && got.onReaction === 3, 'target=0：逐目标效果只打第 0 个目标');
  const R2 = new CwFeelRunner(t, {}, { warn: () => {} }); R2.cast('whirlwind', { targets: () => tg }); R2.update(1);
  ok(R2.missing.has('onHitStop') && R2.missing.has('onKnockback'), '没接的回调记入 missing');
  // 触发条件
  const b3 = JSON.parse(JSON.stringify(bundle)); const f0 = b3.vfx.hitFeel.abilities.whirlwind[0].feel; f0.trigger = 'crit'; f0.slowmo = { scale: 0.3, dur: 0.2, ease: 0, when: 'kill' };
  const t3 = new SkillFeelTable(); t3.load(b3);
  let hs = 0, sm = 0; const R3 = new CwFeelRunner(t3, { onHitStop: () => { hs++; }, onSlowmo: () => { sm++; } });
  R3.cast('whirlwind', { hit: () => ({ crit: false }) }); R3.update(1);
  R3.cast('whirlwind', { hit: () => ({ crit: true }) }); R3.update(1);
  R3.cast('whirlwind', { hit: () => ({ crit: true, kill: true }) }); R3.update(1);
  ok(hs === 2 && sm === 1, `trigger=crit 只暴击触发、slowmo.when=kill 只击杀触发（${hs}, ${sm}）`);
  // 节拍换算
  const segs = t.segments('triple_slash');
  const a = beatTimes(segs, null, 'next');
  ok(a.times.join() === '0.3,0.78,1.3', '不给节拍时钟：原时刻（与没有节拍字段一致）');
  const b = beatTimes(segs, { bpm: 120, phase: 0.25, beat: 10.25, timeSec: 5.125 }, 'next');
  ok(Math.abs(b.anchorSec - 0.375) < 1e-9 && b.times.map(x => +x.toFixed(3)).join() === '0.625,1.125,1.625', `120BPM 相位 0.25：对齐拍 +0.375s，三段落在 0.625/1.125/1.625（${b.times.map(x => x.toFixed(3))}）`);
  const nr = beatTimes(segs, { bpm: 120, phase: 0.25, beat: 0, timeSec: 0 }, 'nearest');
  ok(Math.abs(nr.anchorSec + 0.125) < 1e-9, 'castAlign=nearest 取前一拍');
  const st = segs.map(s => ({ ...s, beat: s.segment === 2 ? { ...s.beat!, align: 'stretch' as const } : undefined }));
  const sb = beatTimes(st, { bpm: 120, phase: 0, beat: 0, timeSec: 0 }, 'next');
  ok(Math.abs(sb.stretch - 1.25 / 1.3) < 1e-9 && Math.abs(sb.times[2] - 1.25) < 1e-9 && Math.abs(sb.times[0] - 0.3 * 1.25 / 1.3) < 1e-9, `stretch：整段 ×${sb.stretch.toFixed(3)}，第 3 段落在 1.25`);
  const sf = beatTimes(st, { bpm: 60, phase: 0, beat: 0, timeSec: 0 }, 'next');
  ok(sf.stretch === 1 && sf.times[2] === 2.5, 'stretch 超出 maxStretch → 退回 snap');
  let cue = 0; const R4 = new CwFeelRunner(t, { onBeatCue: e => { if (e.judge && e.segment === 2) cue++; } }, { getBeatClock: () => ({ bpm: 120, phase: 0, beat: 0, timeSec: 0 }), warn: () => {} });
  R4.cast('triple_slash', {}); for (let i = 0; i < 200; i++) R4.update(1 / 60);
  ok(cue === 1, '判定点到达回调 onBeatCue 一次');
  const R5 = new CwFeelRunner(t, {}, { getBeatClock: () => ({ bpm: 120, phase: 0.25, beat: 0, timeSec: 0 }), warn: () => {} });
  const c5 = R5.cast('triple_slash', {})!;
  ok(Math.abs(vfxDelay(c5) - 0.325) < 1e-9, `卡拍后时间轴特效顺延 ${vfxDelay(c5).toFixed(3)}s 对齐第一段（0.3→0.625）`);
}
// 6 合并后（11-26）：节拍 tolerance → 判定窗口（只认 judge 段，?off=cwtol 关）；judge 段 = 重击类判定（近战软拍上 = 空拍）
{
  const tol0 = CWTOL.on; ok(CWTOL.on === !/(^|,)\s*cwtol\s*(,|$)/i.test(String((globalThis as { process?: { env?: Record<string, string> } }).process?.env?.BELL_OFF ?? '')), `命令行 BELL_OFF 含 cwtol ↔ CWTOL.on=${CWTOL.on}`); CWTOL.on = true;   // 以下按开着测
  const withTol = (tol: string | undefined, seg = 2) => { const b = JSON.parse(JSON.stringify(bundle)); const s = b.vfx.hitFeel.abilities.triple_slash; for (const x of s) if (x.beat) delete x.beat.tolerance; if (tol) s[seg].beat.tolerance = tol; const t = new SkillFeelTable(); t.executor = true; t.load(b); return t; };
  const sk = { baseId: 'triple_slash', slot: 'skill1', shape: 'single', stats: { damage: 10, cooldown: 1, range: 3, radius: 0, castTime: 0, cost: 0, projectileCount: 1 }, effects: [] } as never;
  const muls = (['tight', 'normal', 'loose'] as const).map(x => withTol(x).resolve(sk).windowMul);
  ok(muls.join() === '0.75,1,1.25' && TOLERANCE_MUL.tight === 0.75 && TOLERANCE_MUL.loose === 1.25, `judge 段 tolerance tight / normal / loose → 窗口 ×${muls.join(' / ×')}`);
  ok([300, 200].map(w => judgeWindowOf(withTol('tight').resolve(sk), w)).join() === '225,150' && [300, 200].map(w => judgeWindowOf(withTol('loose').resolve(sk), w)).join() === '375,250', '难度窗口 300 / 200ms：tight 225 / 150、loose 375 / 250');
  ok(judgeWindowOf(withTol('normal').resolve(sk), 300) === undefined && judgeWindowOf(withTol(undefined).resolve(sk), 300) === undefined, 'normal / 没写 tolerance → 不改窗口（undefined，与合并前一致）');
  ok(withTol('tight', 0).resolve(sk).windowMul === 1, '非判定段（第 1 段）写 tight 不影响窗口（只认 judge 段）');
  const tw = new SkillFeelTable(); tw.executor = true; tw.load(bundle);
  ok(tw.resolve({ ...(sk as object), baseId: 'whirlwind' } as never).windowMul === 1, '没有节拍字段的技能 ×1');
  CWTOL.on = false; ok(withTol('tight').resolve(sk).windowMul === 1 && withTol('tight').resolve(sk).heavy === true, '?off=cwtol → ×1，judge 段照旧送完美判定'); CWTOL.on = true;
  // 判定：tight 窗口在普通难度下 ±112.5ms，loose ±187.5ms；近战软拍上的重击（= Castwright judge 段命中）是空拍
  BELL.on = BELL.judge = true; bellClearAll();
  const c = new BeatClock({ key: 't', name: 't', source: 'hand', phases: [{ bpm: 60 }] });
  const F = new BellBeatFight({ key: 't', clock: c, unit: {} as never, diff: 'normal', quant: { n: 0, maxStretchErr: 0, maxWaitRatio: 0, maxImpactErrMs: 0, unaligned: 0 }, engagedAt: 0 });
  for (let i = 1; i <= 6; i++) c.addCue(i);
  const base = windowFor('normal'), wT = judgeWindowOf(withTol('tight').resolve(sk), base)!, wL = judgeWindowOf(withTol('loose').resolve(sk), base)!;
  const d = (base / 2 + wT / 2) / 2000;   // 落在 tight 半宽之外、normal 半宽之内
  c.t = 1 + d; const rT = F.judge('heavy', wT)!; c.t = 2 + d; const rN = F.judge('heavy')!; c.t = 3 + (base / 2 + wL / 2) / 2000; const rL = F.judge('heavy', wL)!;
  ok(!rT.perfect && rN.perfect && rL.perfect && rT.windowMs === wT, `离拍 ${(d * 1000).toFixed(1)}ms：tight（±${wT / 2}）落拍、normal（±${base / 2}）完美；loose 离拍 ${((base / 2 + wL / 2) / 2).toFixed(1)}ms 仍完美（±${wL / 2}）`);
  const ms0 = [BELL.cueonly, BELL.melee, BELL.meleesoft]; BELL.cueonly = BELL.melee = BELL.meleesoft = true;
  c.reset(); c.addCue(2, true); c.addCue(4);
  c.t = 2; const soft = F.judge('heavy', wL)!; c.t = 4; const mech = F.judge('heavy', wT)!; c.t = 2.002; const dodge = F.judge('dodge')!;
  ok(!!soft.empty && !soft.perfect && mech.perfect && !mech.soft && dodge.perfect && !!dodge.soft, `judge 段 = 重击类：近战软拍上空拍（不判定、不加伤，loose 也一样）、机制拍上按 tolerance 窗口判定；翻滚仍可判软拍`);
  [BELL.cueonly, BELL.melee, BELL.meleesoft] = ms0; bellClearAll(); CWTOL.on = tol0;
}
console.log(`\n${n - fail}/${n} ${fail ? '有失败' : '全部通过'}`);
if (fail) process.exit(1);
