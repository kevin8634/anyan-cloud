// ========== Boss AI（引擎无关） ==========
// 在普通怪 AI（追击/近战/脱战）之上加三种机制：
//   groundSlam 红圈：在玩家脚下画圈，倒计时后结算，站在圈里就挨打 → 玩家要走位
//   cast       读条：Boss 站定读条，读完造成大伤害；被打断（打断/眩晕技能）则失败
//   summon     召唤小怪（unit 指定召唤物类型，如藤蔓）
//   poisonZone 毒池：在玩家脚下（可多个散开）留下持续伤害区域，站在里面每秒掉血 → 玩家要离开并避免在毒池里打
//   groundSlam 加 atSelf：以 Boss 自身为圆心的大范围爆发 → 近战要跑出去
//   cast 加 selfHealPercent：读条完成 Boss 回血（必须打断）
// 阶段：血量低于阈值时切换，换技能组、加攻击力/移速，可在进入时召唤或喊话
import { CombatUnit, Pos } from './Combat';
import { EnemyBrain, EnemyConfig, AIIntent } from './EnemyBrain';
import { EffectDef, Element } from './types';
import { BELL, BELL_RULES, BeatClock, BellSource, alignLead, bellDisengage, bellEngage, bellPhaseEngage, maxWaitFor, newQuantStat } from './BellBeat';   // 11-25 钟鸣节拍战（?off=bellbeat 全关；?off=bellquant 只关出招对齐）
import { bellTableForBoss } from '../data/bell_beats';

export type BossAbility =
  | { id: string; kind: 'groundSlam'; name: string; cooldown: number; telegraph: number; radius: number; damage: number; element: Element; count?: number; spread?: number; atSelf?: boolean }
  | { id: string; kind: 'cast'; name: string; cooldown: number; castTime: number; damage: number; element: Element; effect?: EffectDef; lockout?: number; selfHealPercent?: number }
  | { id: string; kind: 'summon'; name: string; cooldown: number; count: number; unit?: string }
  | { id: string; kind: 'poisonZone'; name: string; cooldown: number; radius: number; duration: number; dps: number; element: Element; count?: number; spread?: number };

export interface BossPhase {
  name: string;
  hpBelow: number;          // 血量比例低于它进入该阶段；第一阶段写 1
  abilities: string[];      // 本阶段可用技能 id
  damageMul?: number;       // 近战伤害倍率
  speedMul?: number;
  onEnter?: string;         // 进入阶段立即释放的技能 id（如召唤）
  yell?: string;            // 喊话
}

export interface BossDef {
  name: string;
  config: EnemyConfig;
  abilities: BossAbility[];
  phases: BossPhase[];
  globalCooldown: number;   // 两个机制之间至少间隔，避免叠在一起没法躲
}

/** Boss 的表现层事件，Cocos 侧实现：画红圈、显示读条、刷小怪、喊话 */
export interface BossEvents {
  onTelegraph?(id: number, pos: Pos, radius: number, duration: number, name: string): void;
  onTelegraphResolve?(id: number, hitPlayer: boolean): void;
  /** 玩家在红圈里但处于无敌帧（翻滚）：不受伤害 */
  onTelegraphDodged?(id: number): void;
  onCastStart?(name: string, castTime: number): void;
  onCastEnd?(name: string, success: boolean): void;
  onPhase?(phase: BossPhase, index: number): void;
  onSummon?(count: number, unit?: string): void;
  onZone?(id: number, pos: Pos, radius: number, duration: number, name: string): void;
  onZoneEnd?(id: number): void;
  onHeal?(amount: number): void;
  onReset?(): void;
  /** v1.2.48：进入战斗（每次从脱战进入战斗时一次，含拉脱后重新开打） */
  onEngage?(): void;
}

interface PoisonZone { id: number; pos: Pos; radius: number; remaining: number; tick: number; ability: BossAbility & { kind: 'poisonZone' } }

interface Telegraph { id: number; pos: Pos; radius: number; remaining: number; ability: BossAbility & { kind: 'groundSlam' } }

export interface BossIntent extends AIIntent {
  casting: { name: string; progress: number } | null;   // 读条进度 0~1
  phaseIndex: number;
}

let telegraphSeq = 1;

export class BossBrain {
  readonly base: EnemyBrain;
  phaseIndex = 0;
  private cds = new Map<string, number>();
  private gcd = 3;                                // 开场 3 秒后才放第一个机制
  private casting: { ab: BossAbility & { kind: 'cast' }; elapsed: number; dur: number; cue?: number | null } | null = null;
  private lockout = 0;                            // 被打断后的硬直
  private telegraphs: Telegraph[] = [];
  private zones: PoisonZone[] = [];
  private inCombat = false;
  /** 11-25 钟鸣节拍战：本首领的钟声时钟（?off=bellbeat 时为 null，行为与原版逐帧一致） */
  readonly beat: BeatClock | null;
  /** 出招量化统计（模拟 / 调试） */
  readonly quant = newQuantStat();
  private bellSrc: BellSource | null = null;
  /** 已选中、正在等拍点的机制（等待上限 = 该招冷却的 15%） */
  private pendingAb: { ab: BossAbility; waited: number; plan?: { at: number; impact: number; cue: number | null } } | null = null;
  /** 11-25 提前 2 拍：已定好出招拍、还没起手的机制作废（换阶段 / 被眩晕 / 脱战）——撤掉它登记的判定拍 */
  private dropPending() { if (this.pendingAb?.plan) this.beat?.removeCue(this.pendingAb.plan.cue); this.pendingAb = null; }

  constructor(
    private self: CombatUnit,
    spawn: Pos,
    private def: BossDef,
    /** 对目标造成伤害（走 EffectSystem） */
    private hit: (target: CombatUnit, damage: number, element: Element, effect?: EffectDef) => void,
    private events: BossEvents = {},
    private rng: () => number = Math.random,
  ) {
    const cfg = { ...def.config, patrolRadius: 0 };   // Boss 不巡逻，站桩等人
    this.base = new EnemyBrain(self, spawn, cfg, (t, dmg) => this.hit(t, dmg * this.phase.damageMul!, 'physical'), rng);
    this.beat = BELL.on ? new BeatClock(bellTableForBoss(def)) : null;
    // 11-26 首领近战普攻对拍（?off=bellmelee；?off=bellquant 也关）：只有首领的 EnemyBrain 设，小怪不变
    if (this.beat) this.base.meleeBeat = () => (this.inCombat && BELL.melee && BELL.quant ? this.beat : null);
  }
  /** 11-26 判定拍覆盖率统计（模拟 / 调试）：机制出招次数 / 其中登记为判定拍的次数（近战见 base.meleeStat） */
  readonly cov = { mech: 0, mechCue: 0 };

  get phase(): BossPhase { return { damageMul: 1, speedMul: 1, ...this.def.phases[this.phaseIndex] }; }
  get isCasting() { return !!this.casting; }
  /** 当前毒池（给机器人/AI 躲避用） */
  get activeZones(): readonly { pos: Pos; radius: number }[] { return this.zones; }
  /** 当前红圈（给机器人/AI 躲避用） */
  get activeTelegraphs(): readonly { pos: Pos; radius: number; remaining: number }[] { return this.telegraphs; }

  provoke() { this.base.provoke(); }

  /** 打断：返回是否真的打断了读条 */
  interrupt(): boolean {
    if (!this.casting) return false;
    const ab = this.casting.ab;
    this.beat?.removeCue(this.casting.cue);   // 11-25 读条被打断：这一拍不再是判定拍
    this.casting = null;
    this.lockout = ab.lockout ?? 2;
    this.cds.set(ab.id, ab.cooldown);
    this.events.onCastEnd?.(ab.name, false);
    return true;
  }

  update(dt: number, player: CombatUnit | null): BossIntent {
    // 红圈倒计时（Boss 死了也照样结算已经落下的圈）
    this.updateTelegraphs(dt, player);
    this.updateZones(dt, player);

    if (!this.self.alive) { if (this.bellSrc) { bellDisengage(this.beat); this.bellSrc = null; } return { ...this.idle('dead'), casting: null, phaseIndex: this.phaseIndex }; }
    if (this.beat && this.inCombat) this.beat.update(dt);   // 钟声时钟跟首领同一时间轴（顿帧 / 时停一起慢）

    // 读条中：站定，不移动不近战
    if (this.casting) {
      this.casting.elapsed += dt;
      const ab = this.casting.ab;
      if (this.casting.elapsed >= this.casting.dur) {
        this.casting = null;
        this.cds.set(ab.id, ab.cooldown);
        if (player?.alive) this.hit(player, ab.damage * this.phase.damageMul!, ab.element, ab.effect);
        if (ab.selfHealPercent) {
          const v = Math.min(this.self.maxHp - this.self.hp, Math.round(this.self.maxHp * ab.selfHealPercent));
          if (v > 0) { this.self.hp += v; this.events.onHeal?.(v); }
        }
        this.events.onCastEnd?.(ab.name, true);
      }
      const c = this.casting as { ab: BossAbility & { kind: 'cast' }; elapsed: number; dur: number } | null;
      return { ...this.idle('attack'), faceTo: player?.getPos() ?? null,
        casting: c ? { name: c.ab.name, progress: c.elapsed / c.dur } : { name: ab.name, progress: 1 }, phaseIndex: this.phaseIndex };
    }

    const intent = this.base.update(dt, player);
    intent.speed *= this.phase.speedMul!;

    // 进入/离开战斗
    const fighting = intent.state === 'chase' || intent.state === 'attack';
    if (intent.state === 'leash' && this.inCombat) this.reset();
    if (fighting && !this.inCombat) {
      this.inCombat = true;
      if (this.beat) { this.beat.reset(); bellPhaseEngage(this.beat, this.def.name); /* 11-26 钟声与配乐相位对齐（?off=bellphase） */ this.bellSrc = bellEngage({ key: this.def.name, clock: this.beat, unit: this.self, quant: this.quant }); }
      this.events.onEngage?.();
    }

    if (this.pendingAb?.plan && this.self.status.isStunned) this.dropPending();   // 11-25 定好的出招拍被眩晕（钟鸣处决）打掉
    if (this.inCombat && fighting) {
      this.checkPhase();
      this.lockout = Math.max(0, this.lockout - dt);
      this.gcd = Math.max(0, this.gcd - dt);
      for (const [k, v] of this.cds) this.cds.set(k, Math.max(0, v - dt));
      if (this.gcd <= 0 && this.lockout <= 0 && !this.self.status.isStunned && player) this.tryAbility(player, dt);
    }
    return { ...intent, casting: null, phaseIndex: this.phaseIndex };
  }

  // ---------- 内部 ----------
  private idle(state: AIIntent['state']): AIIntent { return { state, moveDir: null, speed: 0, faceTo: null, attacked: false }; }

  private checkPhase() {
    const hpPct = this.self.hp / this.self.maxHp;
    while (this.phaseIndex + 1 < this.def.phases.length && hpPct <= this.def.phases[this.phaseIndex + 1].hpBelow) {
      this.phaseIndex++;
      const ph = this.phase;
      this.beat?.setPhase(this.phaseIndex);
      if (this.pendingAb?.plan) this.dropPending();   // 11-25 换阶段：已定好拍的机制作废（含已登记的判定拍）
      this.events.onPhase?.(ph, this.phaseIndex);
      if (ph.onEnter) { const ab = this.ability(ph.onEnter); if (ab) { this.cov.mech++; this.use(ab, null); } }
      this.gcd = 2;   // 转阶段给玩家喘口气
    }
  }

  private tryAbility(player: CombatUnit, dt = 0) {
    // 11-25 钟鸣节拍：已选中的机制在等拍点（阶段换掉了这招就作废重选）
    if (this.pendingAb && !this.phase.abilities.includes(this.pendingAb.ab.id)) this.dropPending();
    let ab: BossAbility;
    if (this.pendingAb) ab = this.pendingAb.ab;
    else {
      const ready = this.phase.abilities.map(id => this.ability(id)).filter((a): a is BossAbility => !!a && (this.cds.get(a.id) ?? 0) <= 0);
      if (!ready.length) return;
      ab = ready[Math.floor(this.rng() * ready.length)];
    }
    let lead: number | undefined, cue: number | null = null;
    if (this.beat && BELL.quant) {
      // 出招对齐拍点：红圈落地 / 读条完成那一刻落在拍上（前摇伸缩 ±15%）；本帧对不上就等，最多等该招冷却的 15%
      const base = ab.kind === 'groundSlam' ? ab.telegraph : ab.kind === 'cast' ? ab.castTime : 0;
      // 11-25 提前 2 拍（?off=bellcue2 关）：选中机制时就定好落地拍（≥ 2 拍以后），立刻登记判定拍，到点再起手——金环 / 时间轴能提前 2 拍收缩
      if (BELL.cue2) {
        const B = this.beat, now = B.t, tol = BELL_RULES.quantTol, w0 = this.pendingAb?.waited ?? 0;
        let pl = this.pendingAb?.plan;
        if (pl && now > pl.impact - (base > 0 ? base * (1 - tol) : -Math.max(0.035, dt * 1.05))) { this.dropPending(); pl = undefined; }   // 错过了（不该发生：眩晕会先撤）
        if (!pl) {
          const impact = B.nextBeat(now + Math.max(2 * B.period, base * (1 - tol)) - 1e-6);
          const start = impact - now <= base * (1 + tol) ? now : impact - base;
          if (w0 + (start - now) <= maxWaitFor(ab.cooldown)) { pl = { at: start, impact, cue: B.addCue(impact) }; this.pendingAb = { ab, waited: w0, plan: pl }; }
        }
        if (pl) {
          if (now < pl.at - 1e-9) { this.pendingAb!.waited += dt; return; }
          const L = Math.max(0, pl.impact - now), q = this.quant; q.n++;
          q.maxWaitRatio = Math.max(q.maxWaitRatio, ab.cooldown > 0 ? this.pendingAb!.waited / ab.cooldown : 0);
          if (base > 0) { q.maxStretchErr = Math.max(q.maxStretchErr, Math.abs(L / base - 1)); q.maxImpactErrMs = Math.max(q.maxImpactErrMs, Math.abs(B.nearest(now + L).delta) * 1000); }
          else q.maxImpactErrMs = Math.max(q.maxImpactErrMs, Math.abs(now - pl.impact) * 1000);
          const c = pl.cue; this.pendingAb = null;
          this.cov.mech++; if (c !== null) this.cov.mechCue++;
          this.use(ab, player, base > 0 ? L : undefined);
          if (this.casting && this.casting.ab === ab) this.casting.cue = c;
          this.gcd = this.def.globalCooldown;
          return;
        }
        // 等不起（超过该招冷却的 15%）：退回原量化（本帧对拍 / 等下一拍），判定拍起手时才登记
      }
      const plan = alignLead(this.beat, this.beat.t, base, undefined, Math.max(0.02, dt * 1.05));   // 立即生效的招式：本帧刚过拍（容差一帧）
      const w = this.pendingAb?.waited ?? 0;
      if (!plan && w + dt <= maxWaitFor(ab.cooldown)) { this.pendingAb = { ab, waited: w + dt }; return; }
      const q = this.quant; q.n++;
      q.maxWaitRatio = Math.max(q.maxWaitRatio, ab.cooldown > 0 ? w / ab.cooldown : 0);
      if (plan) { lead = base > 0 ? plan.lead : undefined; cue = this.beat.addCue(plan.impact); /* 11-25 判定拍：出招对齐的那一拍 */ q.maxStretchErr = Math.max(q.maxStretchErr, Math.abs(plan.stretch - 1)); q.maxImpactErrMs = Math.max(q.maxImpactErrMs, Math.abs(this.beat.nearest(this.beat.t + plan.lead).delta) * 1000); }
      else q.unaligned++;
    }
    this.pendingAb = null;
    this.cov.mech++; if (cue !== null) this.cov.mechCue++;
    this.use(ab, player, lead);
    if (this.casting && this.casting.ab === ab) this.casting.cue = cue;
    this.gcd = this.def.globalCooldown;
  }

  private use(ab: BossAbility, player: CombatUnit | null, lead?: number) {
    switch (ab.kind) {
      case 'groundSlam': {
        this.cds.set(ab.id, ab.cooldown);
        const center = ab.atSelf ? this.self.getPos() : player?.getPos() ?? this.self.getPos();
        const n = ab.count ?? 1;
        for (let i = 0; i < n; i++) {
          // 第一个圈在玩家脚下（或 Boss 自身），其余随机散开
          const a = this.rng() * Math.PI * 2, r = i === 0 ? 0 : (ab.spread ?? 4) * (0.5 + this.rng() * 0.5);
          const pos = { x: center.x + Math.cos(a) * r, z: center.z + Math.sin(a) * r };
          const tl = lead ?? ab.telegraph;
          const t: Telegraph = { id: telegraphSeq++, pos, radius: ab.radius, remaining: tl, ability: ab };
          this.telegraphs.push(t);
          this.events.onTelegraph?.(t.id, pos, ab.radius, tl, ab.name);
        }
        break;
      }
      case 'cast':
        this.base.dropMeleeCue();   // 11-26 读条期间不近战：已登记的近战拍作废（读完 / 被打断后重新对拍）
        this.casting = { ab, elapsed: 0, dur: lead ?? ab.castTime };
        this.events.onCastStart?.(ab.name, this.casting.dur);
        break;
      case 'summon':
        this.cds.set(ab.id, ab.cooldown);
        this.events.onSummon?.(ab.count, ab.unit);
        break;
      case 'poisonZone': {
        this.cds.set(ab.id, ab.cooldown);
        const center = player?.getPos() ?? this.self.getPos();
        const n = ab.count ?? 1;
        for (let i = 0; i < n; i++) {
          const a = this.rng() * Math.PI * 2, r = i === 0 ? 0 : (ab.spread ?? 4) * (0.5 + this.rng() * 0.5);
          const z: PoisonZone = { id: telegraphSeq++, pos: { x: center.x + Math.cos(a) * r, z: center.z + Math.sin(a) * r }, radius: ab.radius, remaining: ab.duration, tick: 1, ability: ab };
          this.zones.push(z);
          this.events.onZone?.(z.id, z.pos, z.radius, z.remaining, ab.name);
        }
        break;
      }
    }
  }

  /** 毒池：每秒对站在里面的玩家结算一次；Boss 死亡后毒池消散 */
  private updateZones(dt: number, player: CombatUnit | null) {
    for (const z of this.zones) {
      z.remaining -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick += 1;
        if (player?.alive && this.self.alive) {
          const p = player.getPos();
          if (Math.hypot(p.x - z.pos.x, p.z - z.pos.z) <= z.radius) this.hit(player, z.ability.dps, z.ability.element);
        }
      }
      if (z.remaining <= 0 || !this.self.alive) this.events.onZoneEnd?.(z.id);
    }
    this.zones = this.zones.filter(z => z.remaining > 0 && this.self.alive);
  }

  private updateTelegraphs(dt: number, player: CombatUnit | null) {
    for (const t of this.telegraphs) {
      t.remaining -= dt;
      if (t.remaining > 0) continue;
      let hitPlayer = false;
      if (player?.alive) {
        const p = player.getPos();
        if (Math.hypot(p.x - t.pos.x, p.z - t.pos.z) <= t.radius) {
          if (player.status.isInvulnerable) { this.events.onTelegraphDodged?.(t.id); this.events.onTelegraphResolve?.(t.id, false); continue; }
          hitPlayer = true;
          this.hit(player, t.ability.damage * this.phase.damageMul!, t.ability.element);
        }
      }
      this.events.onTelegraphResolve?.(t.id, hitPlayer);
    }
    this.telegraphs = this.telegraphs.filter(t => t.remaining > 0);
  }

  private ability(id: string) { return this.def.abilities.find(a => a.id === id); }

  /** 脱战/团灭：回满血、回到第一阶段、清掉所有机制 */
  private reset() {
    this.inCombat = false;
    this.dropPending();
    this.base.dropMeleeCue();
    if (this.beat) { bellDisengage(this.beat); this.bellSrc = null; this.beat.reset(); }
    this.phaseIndex = 0;
    this.cds.clear();
    this.gcd = 3;
    this.lockout = 0;
    if (this.casting) this.events.onCastEnd?.(this.casting.ab.name, false);
    this.casting = null;
    this.telegraphs.forEach(t => this.events.onTelegraphResolve?.(t.id, false));
    this.telegraphs = [];
    this.zones.forEach(z => this.events.onZoneEnd?.(z.id));
    this.zones = [];
    this.events.onReset?.();
  }
}
