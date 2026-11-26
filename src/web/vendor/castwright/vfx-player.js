// @castwright/runtime-web/vfx：three.js 游戏里播放 Castwright 导出的技能特效（时间轴 vfx/camera 轨道的 module 片段）。
// 依赖 three（游戏自己的那份）与 @castwright/vfx-three（与编辑器 3D 预览同一份模块代码，画面一致）。
//
//   import { createVfxPlayer } from "@castwright/runtime-web/vfx";
//   const fx = createVfxPlayer({ scene, camera, bundle, getActorPose: a => ({ position: a.position, facing: a.forward }),
//     onHitStop: e => freezeAnimations(e.duration), onCameraShake: off => cameraRig.offset.copy(off) });
//   fx.cast("star_fall", { caster: player, targets: enemies });   // 可同时多次施放
//   每帧 fx.update(dt)；连接 cw serve 后在 onPatch 里 fx.applyPatch(files)，下一次施放即用新参数。
//
// 坐标：每次施放建一个「技能局部坐标系」（编辑器预览场地：施法者脚底在 STAGE.heroAt、面朝 +X），
// 按施法者的世界位置与朝向摆进游戏场景；origin / targets 换算进局部系。模块只在这个组里加东西，不碰游戏相机。
import * as THREE from "three";
import { VfxProgram, createCtx, resetCtx, paletteFor, programOf, hitAtOf, programEnd, STAGE } from "@castwright/vfx-three";

const isVec = v => v && typeof v.x === "number" && typeof v.y === "number" && typeof v.z === "number";
const timelineIdOf = a => (typeof a?.timeline === "string" ? a.timeline.replace(/^timeline\./, "") : null);

let castSeq = 0;

export class VfxPlayer {
  /** @param {import("./vfx-player").VfxPlayerOptions} opts */
  constructor(opts) {
    if (!opts?.scene || !opts?.camera) throw new Error("createVfxPlayer 需要 scene 与 camera");
    this.opts = { lights: 2, endPadding: 0.05, ...opts };
    this.scene = opts.scene;
    this.camera = opts.camera;
    /** @type {Map<string, any>} */ this.abilities = new Map();
    /** @type {Map<string, any>} */ this.timelines = new Map();
    /** @type {Record<string, string>} */ this.programs = {};
    /** @type {any[]} */ this.casts = [];
    this.time = 0;
    this.version = 0; // 每次时间轴/技能改动 +1（施放时记下，便于排查）
    this.lastShake = false;
    this.lastFlash = false;
    // 点光池：数量固定，避免游戏场景灯光数变化导致材质重编译卡顿
    this.lightPool = [];
    for (let i = 0; i < this.opts.lights; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 22, 1.5);
      l.name = `castwright-vfx-light-${i}`;
      l.userData.cwOwner = null;
      this.scene.add(l);
      this.lightPool.push(l);
    }
    if (opts.bundle) this.load(opts.bundle);
  }

  /** 读导出包（bundle.json）：技能、时间轴、技能→时间轴映射 */
  load(bundle) {
    this.abilities.clear(); this.timelines.clear();
    for (const a of bundle?.abilities ?? []) this.abilities.set(a.id, a);
    for (const t of bundle?.timelines ?? []) this.timelines.set(t.id, t);
    this.programs = { ...(bundle?.vfx?.programs ?? {}) };
    this.version++;
    return this;
  }

  /**
   * 应用 cw serve 推来的 patch（与 CastwrightClient onPatch 的 files 同格式）。正在播放的施放不受影响，下一次施放用新数据。
   * @returns {{ timelines: string[], abilities: string[] }} 改到的 id
   */
  applyPatch(files) {
    const out = { timelines: [], abilities: [] };
    for (const f of files ?? []) {
      const m = /^(abilities|timelines)\/([^/]+)\.json$/.exec(f.path ?? "");
      if (!m) continue;
      const id = f.json?.id ?? m[2];
      if (m[1] === "timelines") {
        if (f.json) this.timelines.set(id, f.json); else this.timelines.delete(id);
        out.timelines.push(id);
      } else {
        if (f.json) {
          this.abilities.set(id, f.json);
          const tl = timelineIdOf(f.json);
          if (tl) this.programs[id] = tl; else delete this.programs[id];
        } else { this.abilities.delete(id); delete this.programs[id]; }
        out.abilities.push(id);
      }
    }
    if (out.timelines.length || out.abilities.length) this.version++;
    return out;
  }

  /** 技能对应的时间轴（找不到返回 null，施放时走默认编排） */
  timelineFor(abilityId) {
    const a = this.abilities.get(abilityId);
    const id = this.programs[abilityId] ?? timelineIdOf(a) ?? abilityId;
    return this.timelines.get(id) ?? null;
  }

  /** 角色 → { position, facing?, hitHeight? }：先问 getActorPose，再认 Object3D，最后把 {x,y,z} 当作点（raw） */
  #pose(actor) {
    if (actor == null) return null;
    const p = this.opts.getActorPose?.(actor);
    if (p) return p;
    if (actor.isObject3D) {
      const position = actor.getWorldPosition(new THREE.Vector3());
      const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(actor.getWorldQuaternion(new THREE.Quaternion()));
      return { position, facing };
    }
    if (isVec(actor)) return { position: actor, raw: true };
    return null;
  }

  /**
   * 施放一次。返回句柄（同时多次施放互不影响）；技能不存在返回 null。
   * @param {string} abilityId
   * @param {import("./vfx-player").CastOptions} [o]
   */
  cast(abilityId, o = {}) {
    const a = this.abilities.get(abilityId);
    const tl = this.timelineFor(abilityId);
    if (!a && !tl) { this.opts.onError?.(`没有技能 ${abilityId}`); return null; }
    const L = tl?.length ?? 2;
    const clips = JSON.parse(JSON.stringify(programOf(tl, hitAtOf(tl), L))); // 快照：之后的热更新不影响这次施放
    const end = programEnd(clips, L) + this.opts.endPadding;

    // 局部坐标系：施法者 → STAGE.heroAt，朝向 → +X
    const group = new THREE.Group();
    group.name = `castwright-vfx:${abilityId}#${++castSeq}`;
    const cp = this.#pose(o.caster) ?? { position: new THREE.Vector3() };
    const pos = new THREE.Vector3().copy(cp.position);
    let f = o.facing ?? cp.facing ?? null;
    if (typeof f === "number") f = new THREE.Vector3(Math.sin(f), 0, Math.cos(f)); // 与 Object3D.rotation.y 同义（模型面朝 +Z）
    const fwd = isVec(f) ? new THREE.Vector3(f.x, 0, f.z) : new THREE.Vector3(1, 0, 0);
    if (fwd.lengthSq() < 1e-8) fwd.set(1, 0, 0);
    fwd.normalize();
    const scale = o.scale ?? 1;
    group.rotation.y = Math.atan2(-fwd.z, fwd.x);
    group.scale.setScalar(scale);
    group.position.copy(pos).sub(new THREE.Vector3(...STAGE.heroAt).multiplyScalar(scale).applyQuaternion(group.quaternion));
    this.scene.add(group);
    group.updateWorldMatrix(true, false);
    const toLocal = v => group.worldToLocal(new THREE.Vector3(v.x, v.y, v.z));
    const origin = o.origin ? toLocal(o.origin) : new THREE.Vector3(...STAGE.origin);
    const tg = (o.targets ?? []).map(t => {
      const p = this.#pose(t);
      if (!p) return null;
      const h = p.raw ? 0 : (p.hitHeight ?? STAGE.hitY * scale); // 角色：脚底 + 受击高度；裸坐标：就是受击点
      return toLocal({ x: p.position.x, y: p.position.y + h, z: p.position.z });
    }).filter(Boolean);
    const targets = tg.length ? tg : STAGE.targets.map(s => new THREE.Vector3(s[0], STAGE.hitY, s[2]));
    const camProxy = { position: new THREE.Vector3() };
    const ctx = createCtx(camProxy, origin, targets);
    const program = new VfxProgram(group, ctx);
    program.set(clips);
    const light = this.lightPool.find(l => l.userData.cwOwner === null) ?? null;
    const handle = {
      id: castSeq, abilityId, caster: o.caster, start: this.time + Math.max(0, o.delay ?? 0), end, version: this.version,
      state: "pending", group, program, ctx, clips, light, t: -Infinity,
      element: o.element ?? a?.element, radius: o.radius ?? a?.stats?.radius ?? 3,
      targetGlow: ctx.targetGlow,
      stop: () => this.#end(handle),
    };
    if (light) light.userData.cwOwner = handle.id;
    group.visible = false;
    this.casts.push(handle);
    return handle;
  }

  /**
   * 推进时间并画出当前帧的特效状态（之后由游戏自己 render）。
   * @param {number | { time: number }} dtOrTime 数字 = 距上次的秒数；{ time } = 绝对时间（秒）
   */
  update(dtOrTime) {
    this.time = typeof dtOrTime === "number" ? this.time + Math.max(0, dtOrTime) : Number(dtOrTime?.time ?? this.time);
    const shake = new THREE.Vector3(), camW = this.camera.getWorldPosition(new THREE.Vector3());
    let flash = 0, bloom = 0, flashColor = null, shaking = false;
    for (const c of [...this.casts]) {
      const t = this.time - c.start;
      if (t < 0) continue;
      if (t >= c.end) { this.#end(c); continue; }
      const prev = c.t; c.t = t;
      if (c.state === "pending") c.state = "playing";
      c.group.visible = true;
      c.group.updateWorldMatrix(true, false);
      c.ctx.camera.position.copy(camW); c.group.worldToLocal(c.ctx.camera.position);
      const pal = paletteFor(c.element);
      resetCtx(c.ctx);
      c.program.update(t, Math.max(0.5, c.radius), pal);
      // 顿帧：片段开始那一帧通知游戏（游戏自己决定冻结角色动画/物理多久）
      for (const k of c.clips) {
        if (k.module === "hitStop" && prev < k.start && t >= k.start)
          this.opts.onHitStop?.({ abilityId: c.abilityId, caster: c.caster, duration: Math.min(0.25, Math.max(0, k.dur)), scale: k.params?.scale ?? 0.03, cast: c });
      }
      if (c.ctx.shake.lengthSq() > 0) { shaking = true; shake.add(c.ctx.shake.clone().applyQuaternion(c.group.quaternion)); }
      if (c.ctx.flash.value > flash) { flash = c.ctx.flash.value; flashColor = pal.core; }
      bloom += c.ctx.bloom.value;
      if (c.light) {
        const l = c.light;
        l.color.copy(pal.main).lerp(pal.core, 0.7);
        l.intensity = Math.min(7, c.ctx.light.value);
        l.distance = 10 + c.radius * 3;
        l.position.copy(c.ctx.origin).setY(1.4); c.group.localToWorld(l.position);
      }
    }
    if (shaking || this.lastShake) this.opts.onCameraShake?.(shake);
    this.lastShake = shaking;
    if (flash > 0 || this.lastFlash) this.opts.onFlash?.(flash, flashColor ? `#${flashColor.getHexString()}` : "#ffffff");
    this.lastFlash = flash > 0;
    this.opts.onFrame?.({ time: this.time, active: this.casts.length, shake, flash, bloom: Math.min(0.5, bloom) });
    return this;
  }

  #end(c) {
    const i = this.casts.indexOf(c);
    if (i < 0) return;
    this.casts.splice(i, 1);
    c.program.dispose();
    c.group.removeFromParent();
    c.group.clear();
    if (c.light) { c.light.intensity = 0; c.light.userData.cwOwner = null; c.light = null; }
    c.state = "ended";
    this.opts.onCastEnd?.(c);
  }

  /** 正在播放或等待开始的施放数 */
  get active() { return this.casts.length; }

  stopAll() { for (const c of [...this.casts]) this.#end(c); }

  dispose() {
    this.stopAll();
    for (const l of this.lightPool) { l.removeFromParent(); l.dispose?.(); }
    this.lightPool = [];
  }
}

/** @param {import("./vfx-player").VfxPlayerOptions} opts */
export function createVfxPlayer(opts) {
  return new VfxPlayer(opts);
}
