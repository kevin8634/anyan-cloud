// ========== 钟鸣节拍战 · 脚本首领计时（11-26，引擎无关，可在命令行模拟） ==========
// web/raid.ts 的 RaidBoss（长副本 / 三首领副本 / 深渊脚本首领）原本把钟声计时写在类里（bellSnap / ready）；
// 这里抽成引擎无关的一份，raid.ts 与 simBellBeat.ts（脚本首领模型）共用同一套规则：
//   snap()    原 bellSnap：把一段延迟（冷却到期 / 读条 / 红圈落地）吸到 ±15% 内最近的拍点，红圈 / 读条吸上了登记为判定拍（11-25 原样）
//   ready()   原 RaidBoss.ready：冷却 → 放行；11-26 起调用方带上这招的「落地前摇」lead：
//               lead = 0（召唤 / 钻地 / 囚笼这类只靠冷却到期直接生效的机制）→ ?off=bellspecial 关：生效那一刻对上拍并登记判定拍
//                 （本帧刚过拍就是这一拍；没对上就等下一拍，≤ 该招冷却的 15%；等不起照原时机出、不登记）
//   seq()     11-26 一排排推进的红圈（熔岩之潮 / 三连地裂 / 回旋刀 / 鞭笞）：第一排吸到拍点后，后面几排按整拍间隔排在随后的拍上
//               （每排仍 ≤ ±15%，排不上的那排照旧单独吸附）；?off=bellspecial 关
// 统计：cov（出招次数 / 至少一个落点登记为判定拍的次数）、quant（同 11-25）
import { BELL, BELL_RULES, BeatClock, maxWaitFor, newQuantStat, snapDelay } from './BellBeat';

export class BellScript {
  /** 本首领的节拍时钟（开战时建；没开 / 已脱战 = null） */
  clock: BeatClock | null = null;
  readonly quant = newQuantStat();
  /** 上一次 snap(…, true) 登记的判定拍（没登记 = null） */
  lastCue: number | null = null;
  /** 判定拍覆盖率：mech = ready() 放行的出招次数；mechCue = 其中至少一个落点登记为判定拍的；seq / seqBeat / seqSame = 推进红圈的排数 / 落在拍上的排数 / 和上一排挤在同一拍的排数 */
  readonly cov = { mech: 0, mechCue: 0, seq: 0, seqBeat: 0, seqSame: 0 };
  /** 正在出的这一招（ready() 放行到本帧脚本结束）：有没有落点登记为判定拍 */
  private cur: { cued: boolean } | null = null;
  /** 立即生效的机制在等拍：开始等的时刻、上次查询的时刻 */
  private waits = new Map<string, { since: number; poll: number }>();
  constructor(private active: () => boolean) {}
  /** 节拍在跑且允许对拍（开战、有钟、?off=bellquant 没关） */
  get on() { return !!this.clock && this.active() && BELL.quant; }

  /** 原 RaidBoss.bellSnap（11-25）：吸到 ±15% 内最近的拍点；cue = 红圈落地 / 读条完成（吸上了登记判定拍） */
  snap(delay: number, cue = false): number {
    this.lastCue = null;
    if (!this.clock || !this.active() || !BELL.quant || delay <= 0) return delay;
    const c = this.clock, v = snapDelay(c, c.t, delay);
    const q = this.quant; q.n++; q.maxStretchErr = Math.max(q.maxStretchErr, Math.abs(v / delay - 1)); if (v === delay) q.unaligned++;
    this.lastCue = cue ? c.addCue(c.t + v) : null;
    if (this.lastCue !== null && this.cur) this.cur.cued = true;
    return v;
  }

  /**
   * 原 RaidBoss.ready：cds[id] 第一次查询时设为 first（吸拍）；冷却没到 / blocked（钟鸣处决窗口）→ false；
   * 到了 → release() 决定这一帧放不放（等拍）；放行时重设冷却（吸拍）。lead 不填 = 原行为。
   */
  ready(cds: Record<string, number>, id: string, cd: number, first: number, lead: number | undefined, blocked: boolean): boolean {
    if (cds[id] === undefined) cds[id] = this.snap(first);
    if (cds[id] > 0 || blocked) return false;
    if (!this.release(id, cd, lead)) return false;
    cds[id] = this.snap(cd); return true;
  }

  /** 冷却已到：这一帧放不放（false = 等拍）。放行时开始记这一招的覆盖率 */
  private release(id: string, cd: number, lead: number | undefined): boolean {
    if (!this.on || lead === undefined) { this.open(false); return true; }
    const c = this.clock!, now = c.t;
    if (lead <= 1e-6 && BELL.special) {
      // 立即生效：本帧刚过拍 → 就是这一拍；否则等下一拍（≤ 冷却 15%），等不起照原时机出
      const w = this.waits.get(id);
      const since = w?.since ?? now;
      const prev = c.prevBeat(now + 1e-6);
      if (now - prev <= 0.035 && prev >= since - 0.035) {
        this.waits.delete(id);
        const q = this.quant; q.n++; q.maxWaitRatio = Math.max(q.maxWaitRatio, cd > 0 ? (now - since) / cd : 0); q.maxImpactErrMs = Math.max(q.maxImpactErrMs, (now - prev) * 1000);
        const cue = c.addCue(prev); this.open(cue !== null); this.lastRelease = cue; return true;
      }
      if ((!w && c.nextBeat(now) - now > maxWaitFor(cd)) || now - since > maxWaitFor(cd) + 0.035) { const q = this.quant; q.n++; q.unaligned++; this.open(false); return true; }   // 等不起
      this.waits.set(id, { since, poll: now });
      return false;
    }
    this.open(false); return true;
  }
  private open(cued: boolean) { this.close(); this.cur = { cued }; this.lastRelease = null; }
  /** 统计口径：这一招虽然有红圈登记了判定拍，但真正的出招时刻不在那一拍上（模拟里「特殊关」的萨穆尔冲锋起步）→ 不算覆盖 */
  uncue() { if (this.cur) this.cur.cued = false; }
  private close() { if (!this.cur) return; this.cov.mech++; if (this.cur.cued) this.cov.mechCue++; this.cur = null; }

  /**
   * 11-26 推进红圈（?off=bellspecial 关 = 原样返回，各排由 tele() 单独吸附）：ts = 各排原落地延迟（递增）。
   * 第一排吸到 ±15% 内的拍点，后面第 k 排排在第一排之后第 k × m 拍（m = 原排间隔折成整拍，≥ 1），该排伸缩超过 ±15% 就保留原值（tele 再单独吸）。
   */
  seq(ts: number[]): number[] {
    if (!this.on || !ts.length) return ts;
    const c = this.clock!, now = c.t, tol = BELL_RULES.quantTol, out = ts.slice();
    const onBeat = (d: number) => Math.abs(c.nearest(now + d).delta) < 1e-6;
    if (BELL.special) {
      const d0 = snapDelay(c, now, ts[0]);
      if (onBeat(d0)) {
        out[0] = d0;
        const m = ts.length > 1 ? Math.max(1, Math.round((ts[1] - ts[0]) / c.period)) : 1;
        const list = c.beats(now + d0 - 1e-6, now + ts[ts.length - 1] * (1 + tol) + c.period * m + 1e-6);
        for (let k = 1; k < ts.length; k++) {
          const b = list[k * m];
          if (b && Math.abs((b.time - now) / ts[k] - 1) <= tol + 1e-9) out[k] = b.time - now;
        }
      }
    }
    // 统计（不改行为）：各排最终落点（排开的用排好的，其余按 tele() 单独吸附）在拍上的排数；相邻两排落在同一拍算「挤在一拍」
    const fin = out.map((d, k) => d !== ts[k] ? d : snapDelay(c, now, ts[k]));
    this.cov.seq += ts.length; this.cov.seqBeat += fin.filter(onBeat).length;
    for (let k = 1; k < fin.length; k++) if (onBeat(fin[k]) && Math.abs(fin[k] - fin[k - 1]) < 1e-6) this.cov.seqSame++;
    return out;
  }

  /** 放行了但调用方没出招（条件不满足）：撤掉放行时登记的判定拍、这一招不计。恒返回 false（方便写在 && / || 里） */
  cancel(): false {
    if (this.cur?.cued && this.lastRelease !== null) this.clock?.removeCue(this.lastRelease);
    this.cur = null; this.lastRelease = null; return false;
  }
  private lastRelease: number | null = null;
  /** 每帧首领脚本跑完后：结束本帧的出招记账；没人再查询的等拍作废 */
  endScript() {
    this.close();
    if (!this.clock) return;
    const now = this.clock.t;
    for (const [k, w] of this.waits) if (now - w.poll > 0.12) this.waits.delete(k);
  }
  /** 钟鸣处决 / 换阶段 / 团灭：作废所有等拍 */
  dropPlans() { this.waits.clear(); }
}
