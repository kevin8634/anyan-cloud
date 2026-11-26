// ========== 怪物 AI（引擎无关的状态机） ==========
// 状态：待机巡逻 → 发现玩家追击 → 进入攻击距离攻击 → 拉太远脱战回家回满血（魔兽式拉怪/脱战）
import { CombatUnit, Pos } from './Combat';
import { BELL_RULES, BeatClock, snapDelay } from './BellBeat';   // 11-26 首领近战对拍（?off=bellmelee；只有首领设 meleeBeat，小怪不变）

export type AIState = 'idle' | 'patrol' | 'chase' | 'attack' | 'leash' | 'dead';

export interface EnemyConfig {
  aggroRange: number;      // 仇恨范围
  attackRange: number;
  attackDamage: number;
  attackInterval: number;  // 攻击间隔(秒)
  moveSpeed: number;
  leashRange: number;      // 离出生点超过这个距离就脱战
  patrolRadius: number;
}

export const DEFAULT_ENEMY: EnemyConfig = {
  aggroRange: 8, attackRange: 2, attackDamage: 15, attackInterval: 1.6,
  moveSpeed: 3.5, leashRange: 30, patrolRadius: 5,
};

/** AI 每帧输出的意图，由引擎层执行（移动、转向、播动画） */
export interface AIIntent {
  state: AIState;
  moveDir: Pos | null;     // 归一化方向；null 表示不动
  speed: number;           // 已乘过减速
  faceTo: Pos | null;
  attacked: boolean;       // 本帧发起了一次攻击（播动画用）
  /** v1.2.73 本帧开始攻击预备（表现层播后摆；扣血仍在 attackCd 到 0 那帧） */
  windup?: boolean;
}

const sub = (a: Pos, b: Pos): Pos => ({ x: a.x - b.x, z: a.z - b.z });
const len = (p: Pos) => Math.hypot(p.x, p.z);
const norm = (p: Pos): Pos => { const l = len(p) || 1; return { x: p.x / l, z: p.z / l }; };

export class EnemyBrain {
  state: AIState = 'idle';
  private attackCd = 0;
  private idleTimer: number;
  private patrolTarget: Pos | null = null;
  /** v1.2.73 攻击预备时长（秒，0 = 不预备、行为与旧版完全一致）。>0 时：扣血前 windup 秒发出 intent.windup；刚进入攻击距离的第一击延后 windup 秒 */
  windup = 0;
  private wSent = false;
  /**
   * 11-26 首领近战普攻对拍（?off=bellmelee 关）：只有首领设（BossBrain / 脚本首领），小怪保持 null = 原行为逐字节不变。
   * 返回当前首领的节拍时钟（没开战 / 开关关 = null）。对拍规则：
   *   - 打完一下：下一击的时机（攻击间隔）吸到 ±15% 内最近的拍点（snapDelay），吸上了就登记为判定拍；吸不上按原间隔、不登记；
   *   - 首击 / 被打断（读条、眩晕、走出攻击距离）后：到时机时不在拍上就等到下一拍（≤ 攻击间隔的 15%）并登记；等不起照原时机出、不登记。
   * 11-26 近战拍登记为「软拍」（addCue soft；?off=bellmeleesoft 关 = 与机制拍一样）：只有翻滚能在软拍上判完美，重击只对机制拍判定。
   * 时钟要在本大脑 update 之前推进（BossBrain 先推钟再调 base.update；脚本首领同一帧内）。
   */
  meleeBeat: (() => BeatClock | null) | null = null;
  /** 近战能否真的出手（脚本首领：眩晕 / 读条 / 忙时这一击被吞掉）；false = 不登记判定拍，已登记的撤掉 */
  meleeGate: (() => boolean) | null = null;
  /** 近战对拍统计：出手次数、其中落在判定拍上的次数、间隔伸缩最大值、首击等拍占攻击间隔最大比 */
  readonly meleeStat = { n: 0, cued: 0, maxStretch: 0, maxWaitRatio: 0 };
  private mCue: number | null = null;     // 已登记的近战判定拍
  private mWaited = false;                // 本击已经等过拍（不再等第二次）
  /** 撤掉已登记的近战判定拍（这一击不会在那一拍出：走开 / 被眩晕 / 首领开始读条） */
  dropMeleeCue() { if (this.mCue !== null) this.meleeBeat?.()?.removeCue(this.mCue, true); this.mCue = null; this.mWaited = false; }
  /** 到出手时机：没对上拍就等下一拍（返回 true = 这一帧先不出手） */
  private meleeHold(clk: BeatClock): boolean {
    if (this.mCue !== null || this.mWaited) return false;
    this.mWaited = true;
    const ok = !this.meleeGate || this.meleeGate();
    const prev = clk.prevBeat(clk.t + 1e-6);
    if (clk.t - prev <= 0.035) { if (ok) this.mCue = clk.addCue(prev, true); return false; }   // 本帧刚过拍：就是这一拍
    const w = clk.nextBeat(clk.t) - clk.t;
    if (w > this.cfg.attackInterval * BELL_RULES.quantTol) return false;               // 等不起：照原时机出
    this.attackCd = w; if (ok) this.mCue = clk.addCue(clk.t + w, true);
    this.meleeStat.maxWaitRatio = Math.max(this.meleeStat.maxWaitRatio, w / Math.max(1e-6, this.cfg.attackInterval));
    return true;
  }

  constructor(
    private self: CombatUnit,
    private spawn: Pos,
    private cfg: EnemyConfig = DEFAULT_ENEMY,
    /** 发起攻击时调用，由外部走 EffectSystem 结算伤害 */
    private doAttack: (target: CombatUnit, damage: number) => void,
    private rng: () => number = Math.random,
  ) { this.idleTimer = 1 + rng() * 2; }

  /** 被打时直接进入战斗（即使玩家在仇恨范围外远程攻击） */
  provoke() { if (this.state !== 'dead' && this.state !== 'leash') this.state = 'chase'; }

  /** 出手之后：记统计（这一击是否落在判定拍上），并把下一击吸到拍点（±15%），吸上了就登记 */
  private meleeNext(clk: BeatClock) {
    const st = this.meleeStat, ok = !this.meleeGate || this.meleeGate();
    st.n++;
    if (this.mCue !== null) { if (ok) st.cued++; else clk.removeCue(this.mCue, true); }
    this.mCue = null; this.mWaited = false;
    const I = this.cfg.attackInterval, v = snapDelay(clk, clk.t, I);
    if (Math.abs(clk.nearest(clk.t + v).delta) > 1e-6) return;   // 吸不上：按原间隔、不登记（到点时再试等拍）
    this.attackCd = v; this.mWaited = true;
    st.maxStretch = Math.max(st.maxStretch, Math.abs(v / I - 1));
    this.mCue = clk.addCue(clk.t + v, true);
  }

  update(dt: number, player: CombatUnit | null): AIIntent {
    const me = this.self.getPos();
    const out: AIIntent = { state: this.state, moveDir: null, speed: 0, faceTo: null, attacked: false };
    if (!this.self.alive) { this.state = out.state = 'dead'; return out; }
    this.attackCd = Math.max(0, this.attackCd - dt);
    const speed = this.cfg.moveSpeed * this.self.status.speedMultiplier;
    if (this.self.status.isStunned) { if (this.mCue !== null || this.mWaited) this.dropMeleeCue(); return out; }   // 眩晕：什么都不做
    { const ff = this.self.status.fearFrom;   // v1.2.77 恐惧：背对来源（没有来源就背对玩家）逃跑，不攻击
      if (ff !== undefined) { if (this.mCue !== null || this.mWaited) this.dropMeleeCue(); const from = (ff ?? player)?.getPos(); if (from) { const d = norm(sub(me, from)); out.moveDir = d; out.faceTo = { x: me.x + d.x, z: me.z + d.z }; out.speed = speed; } out.state = 'chase'; return out; } }

    const target = player && player.alive ? player : null;
    const toTarget = target ? sub(target.getPos(), me) : null;
    const dTarget = toTarget ? len(toTarget) : Infinity;
    const dHome = len(sub(me, this.spawn));

    // 状态切换
    if (this.state === 'leash') {
      if (dHome < 0.5) { this.state = 'idle'; this.self.hp = this.self.maxHp; this.self.status.clear(); }
    } else if (dHome > this.cfg.leashRange || (!target && (this.state === 'chase' || this.state === 'attack'))) {
      this.state = 'leash';
    } else if (this.state === 'idle' || this.state === 'patrol') {
      if (dTarget <= this.cfg.aggroRange) this.state = 'chase';
    } else if (this.state === 'chase' && dTarget <= this.cfg.attackRange) {
      this.state = 'attack';
      if (this.windup > 0 && this.attackCd < this.windup) { this.attackCd = this.windup; this.wSent = false; }
    } else if (this.state === 'attack' && dTarget > this.cfg.attackRange * 1.2) {
      this.state = 'chase';
    }
    out.state = this.state;
    if (this.state !== 'attack' && (this.mCue !== null || this.mWaited)) this.dropMeleeCue();   // 11-26 走出攻击距离 / 脱战：已登记的近战拍作废

    // 行为
    switch (this.state) {
      case 'idle':
        this.idleTimer -= dt;
        if (this.idleTimer <= 0) {
          const a = this.rng() * Math.PI * 2, r = this.rng() * this.cfg.patrolRadius;
          this.patrolTarget = { x: this.spawn.x + Math.cos(a) * r, z: this.spawn.z + Math.sin(a) * r };
          this.state = out.state = 'patrol';
        }
        break;
      case 'patrol': {
        const d = sub(this.patrolTarget!, me);
        if (len(d) < 0.3) { this.state = out.state = 'idle'; this.idleTimer = 2 + this.rng() * 3; break; }
        out.moveDir = norm(d); out.speed = speed * 0.5; out.faceTo = this.patrolTarget;
        break;
      }
      case 'chase':
        out.moveDir = norm(toTarget!); out.speed = speed; out.faceTo = target!.getPos();
        break;
      case 'attack':
        out.faceTo = target!.getPos();
        if (this.windup > 0 && !this.wSent && this.attackCd > 0 && this.attackCd <= this.windup) { this.wSent = true; out.windup = true; }
        if (this.attackCd <= 0) {
          const clk = this.meleeBeat?.() ?? null;
          if (clk && this.meleeHold(clk)) break;   // 11-26 首领近战对拍：先等到拍点
          this.attackCd = this.cfg.attackInterval; this.wSent = false;
          out.attacked = true;
          this.doAttack(target!, this.cfg.attackDamage);
          if (clk) this.meleeNext(clk); else if (this.meleeBeat) this.meleeStat.n++;   // 首领近战（对拍关着）也计数：覆盖率的分母
        }
        break;
      case 'leash':
        out.moveDir = norm(sub(this.spawn, me)); out.speed = this.cfg.moveSpeed * 1.5; out.faceTo = this.spawn;
        break;
    }
    return out;
  }
}
