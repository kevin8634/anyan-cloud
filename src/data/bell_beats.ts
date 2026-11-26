// ========== 钟鸣节拍战：每个首领一条默认钟声节拍表（11-25） ==========
// 规则见 core/BellBeat.ts。这里只放数据：bpm / 一小节拍点序列 seq（以拍为单位）/ 重拍 accent，按阶段可变。
// 推导口径（source: 'derived'）：拍长取 0.55~0.95 秒内能整除「两次机制最小间隔」（BossBrain = globalCooldown；
//   长副本 / 深渊脚本首领 = 近战间隔 × 2）且最接近 0.75 秒的那个；阶段越后越快（× speedMul × (1 + 4% × 阶段序号)）。
// 钟系首领（资料片钟楼 / 钟铜工坊 / 沉钟井 / 潮汐巨鲸、沉眠者）手写（source: 'hand'）：空拍、切分、重拍更有特色。
// 键：BossBrain 首领 = BossDef.name（噩梦变体同名共用）；长副本 / 三首领副本 / 深渊脚本首领 = RaidBossDef.id。
// 本文件不 import 任何首领数据（避免与 core/BossBrain 循环依赖），也不 import src/dlc：资料片首领按名字登记。
// 查不到的首领：BossBrain 首领按 BossDef 现场推导，脚本首领按近战间隔推导——保证「所有首领都上节拍」。
import { BellBeatTable, BeatSegment, BellTone, deriveBeatTable } from '../core/BellBeat';
import type { BossDef } from '../core/BossBrain';

const seg = (bpm: number, o: Partial<BeatSegment> = {}): BeatSegment => ({ bpm, bar: 4, accent: [0], ...o });
const hand = (key: string, tone: BellTone, phases: BeatSegment[], note: string): BellBeatTable => ({ key, name: key, tone, phases, source: 'hand', note });
const der = (key: string, tone: BellTone, bpms: number[], note = ''): BellBeatTable => ({ key, name: key, tone, phases: bpms.map(b => seg(b)), source: 'derived', note });

/** BossBrain 首领（地下城 / 世界首领 / 资料片内容包首领），按 BossDef.name */
export const BELL_BEATS: Record<string, BellBeatTable> = Object.fromEntries([
  // ---- 本体地下城（gcd 4 / 3.5）
  der('监工格罗克', 'bronze', [75, 78, 105], 'gcd 4 → 0.8 秒一拍；狂暴阶段移速 ×1.3 → 105'),
  der('腐根祭司', 'bronze', [86, 89, 111], 'gcd 3.5 → 0.7 秒一拍；三阶段 ×1.2'),
  // ---- 本体世界首领
  der('苔石', 'bronze', [86, 89], 'gcd 3.5'),
  der('萨卡尔', 'bronze', [80, 96], 'gcd 3；巢穴暴动 ×1.15'),
  der('尤尔格', 'silver', [88, 66], 'gcd 3；骑猛犸 ×1.1；下马施法阶段推导值 54（×0.65）太拖，手调到 66（三拍 ≈ 2.7 秒，仍在原 gcd 内）'),
  der('炽翼', 'ember', [86, 89, 111], 'gcd 2.8'),
  // ---- 资料片 · 钟楼（钟系，手写）
  hand('铸钟巨像', 'cracked', [seg(69, { seq: [0, 2, 3] }), seg(76, { accent: [0, 2] })],
    '「无舌之钟」：一阶段第 2 拍是空拍（钟没有舌，空响）；二阶段铸钟补齐四拍、重拍加到 1/3 拍'),
  hand('缄默修士长', 'silver', [seg(84, { seq: [0, 1, 3] }), seg(88)],
    '「止语」：第 3 拍留白；群默阶段四拍齐响'),
  hand('初代鸣钟人', 'cracked', [seg(75, { seq: [0, 1, 1.5, 3] }), seg(82, { seq: [0, 0.5, 1, 2, 3], accent: [0, 2] })],
    '拉绳：第 2 拍后的切分（1.5）像绳子回弹；绳断后前半小节连响'),
  der('塞特赫', 'bronze', [75, 78], '回响 · 沙葬法老；gcd 3.2'),
  der('瓦尔卡兹', 'ember', [80, 83, 90], '回响 · 熔心君王；gcd 3'),
  hand('沉眠者', 'deep', [seg(56), seg(63, { seq: [0, 1, 2, 2.5, 3] }), seg(70), seg(76, { accent: [0, 1, 2, 3] }), seg(84, { accent: [0, 2] })],
    '被钟声束缚：一阶段 56 BPM（和钟楼配乐同速，三拍 ≈ gcd 3.2）；每阶段加快，第四阶段「钟声」每拍都是重拍；第五阶段（完全觉醒，只有 B 线）84'),
  // ---- 资料片 · 钟铜工坊（钟系，手写）
  hand('钟铜傀儡王', 'bronze', [seg(71, { accent: [0, 2] }), seg(78, { accent: [0, 2] })], 'gcd 3.4 → 四拍一循环；浇铸阶段加快'),
  hand('无声的锻师', 'ember', [seg(75, { seq: [0, 1, 2, 2.5] }), seg(81, { seq: [0, 1, 2, 2.5, 3] })], '锻打节奏：第 3 拍后补半拍（双锤）'),
  hand('钟母', 'deep', [seg(60), seg(68, { seq: [0, 1, 2, 2.5, 3] }), seg(80, { accent: [0, 2] })], '母钟：低沉慢拍；熔流加切分，铸成阶段 80'),
  // ---- 资料片 · 沉钟井
  der('戈尔顿', 'tide', [75, 78], 'gcd 3.2'),
  der('萨琳', 'tide', [80, 86], 'gcd 3'),
  der('维尔格', 'silver', [80, 84], 'gcd 3'),
  hand('摆渡双子', 'tide', [seg(80, { seq: [0, 0.5, 2, 2.5] }), seg(84, { seq: [0, 0.5, 1, 2, 2.5, 3], accent: [0, 2] })], '双子：每声都成对出现（正拍 + 半拍）'),
  hand('莫尔维斯', 'deep', [seg(62), seg(70, { seq: [0, 1, 1.5, 2, 3] }), seg(82, { accent: [0, 2] })], '沉钟井底：上层圆台慢拍；沉钟腔加切分；井底 82'),
  // ---- 资料片 · 世界首领
  hand('潮汐巨鲸', 'tide', [seg(70), seg(76), seg(84, { accent: [0, 1, 2, 3] })], '浮潮 70（和海潮配乐同速）；第三阶段「钟鸣」每拍重拍'),
  der('团长瑟兰', 'bronze', [80, 84, 90], 'gcd 3'),
].map(t => [t.key, t]));

/** 长副本 / 三首领副本 / 深渊的脚本首领（web/raid.ts RaidBoss），按 RaidBossDef.id；拍长按近战间隔 × 2 推导 */
export const RAID_BELL_BEATS: Record<string, BellBeatTable> = Object.fromEntries([
  // 熔心王座
  der('gorak', 'ember', [82, 85]), der('twins', 'ember', [79, 82]), der('samur', 'bronze', [78, 81]), der('priest', 'ember', [82, 85]),
  hand('valkaz', 'ember', [seg(75), seg(80, { accent: [0, 2] }), seg(90, { seq: [0, 1, 2, 2.5, 3], accent: [0, 2] })], '熔心君王：王座崩塌阶段加切分'),
  // 永霜墓穴
  der('keeper', 'silver', [82, 85]), der('vesra', 'silver', [75, 78]), der('wyrm', 'silver', [78, 81]), der('knights', 'bronze', [75, 78, 81]),
  hand('ithran', 'silver', [seg(72), seg(78), seg(86, { accent: [0, 2] })], '永冬之王：三阶段'),
  // 沙葬王陵
  der('kasra', 'bronze', [75, 78]), der('rashid', 'bronze', [86, 89]), der('setekh', 'bronze', [78, 81, 84]), der('warden', 'deep', [82, 85]),
  // 巨魔冰窟
  der('trolls', 'bronze', [82, 85]), der('urga', 'silver', [82, 85]), der('holger', 'silver', [75, 78, 81]), der('heart', 'silver', [82, 85]),
  // 灰烬铸造厂
  der('overseer', 'ember', [86, 89]), der('golem', 'ember', [75, 78]),
  hand('master', 'ember', [seg(78), seg(84, { seq: [0, 1, 2, 2.5, 3] }), seg(92, { seq: [0, 1, 2, 2.5, 3], accent: [0, 2] })], '熔铸大师：锻打切分'),
  der('statue', 'deep', [82, 85]),
].map(t => [t.key, t]));

/**
 * 11-26 钟声与配乐相位偏移（秒，可选；?off=bellphase 不用）。配乐曲目（mp3）没有 BPM / 节拍元数据，钟以配乐播放起点（程序化音乐 = 小节起点）为相位零点，
 * 这里填「零点之后多少秒是钟的小节第 0 拍」（曲目有前奏 / 弱起时用）。键同上两张表（BossDef.name / RaidBossDef.id）。
 * 目前一条都没填：曲目的拍点位置没有元数据，要实机听了再填，不猜。
 */
export const BELL_MUSIC_OFFSET: Record<string, number> = {};
const withOffset = (t: BellBeatTable, key: string): BellBeatTable => (BELL_MUSIC_OFFSET[key] !== undefined ? { ...t, offset: BELL_MUSIC_OFFSET[key] } : t);
/** BossBrain 用：按名字查表，查不到按 BossDef 推导（新首领 / 内容包首领也自动上节拍） */
export function bellTableForBoss(def: BossDef): BellBeatTable {
  const t = BELL_BEATS[def.name];
  return withOffset(t ? { ...t, name: def.name } : deriveBeatTable(def.name, def.name, def.globalCooldown, def.phases), def.name);
}
/** 脚本首领用：按 id 查表，查不到按近战间隔推导 */
export function bellTableForRaid(id: string, name: string, interval: number, phases = 2): BellBeatTable {
  const t = RAID_BELL_BEATS[id];
  return withOffset(t ? { ...t, name } : deriveBeatTable(id, name, interval * 2, Array.from({ length: Math.max(1, phases) }, () => ({}))), id);
}
