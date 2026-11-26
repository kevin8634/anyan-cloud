import type * as THREE from "three";

type Vec3 = { x: number; y: number; z: number };
/** 游戏角色的位姿：position 为脚底世界坐标；facing 为水平朝向（向量，或与 Object3D.rotation.y 同义的弧度，模型面朝 +Z）；hitHeight 受击点离脚底高度（缺省 1.45 m） */
export interface ActorPose { position: Vec3; facing?: Vec3 | number; hitHeight?: number }

export interface HitStopEvent { abilityId: string; caster: unknown; duration: number; scale: number; cast: CastHandle }
export interface FrameInfo { time: number; active: number; shake: THREE.Vector3; flash: number; bloom: number }

export interface VfxPlayerOptions {
  scene: THREE.Scene | THREE.Object3D;
  camera: THREE.Camera;
  /** 导出包 bundle.json（可之后 load） */
  bundle?: any;
  /** 游戏角色 → 位姿；不给时认 Object3D（世界位置 + 本地 +Z 朝向）或 {x,y,z} 点 */
  getActorPose?: (actor: any) => ActorPose | null | undefined;
  /** 命中顿帧开始：游戏自己冻结角色动画/物理 duration 秒（特效本身已按时间重映射冻结） */
  onHitStop?: (e: HitStopEvent) => void;
  /** 本帧镜头偏移（世界坐标，所有施放之和）；震屏结束时再回调一次零向量。播放器不改游戏相机 */
  onCameraShake?: (offset: THREE.Vector3) => void;
  /** 判定闪光强度 0–1 与颜色；结束时回调一次 0 */
  onFlash?: (strength: number, color: string) => void;
  /** 每帧汇总（bloom = 建议额外泛光，0–0.5） */
  onFrame?: (f: FrameInfo) => void;
  onCastEnd?: (c: CastHandle) => void;
  onError?: (msg: string) => void;
  /** 点光池大小（缺省 2，固定数量避免材质重编译）；0 = 不加点光 */
  lights?: number;
  /** 结束后多留的秒数（缺省 0.05） */
  endPadding?: number;
}

export interface CastOptions {
  caster?: any;
  targets?: any[];
  /** 技能中心（世界坐标）；缺省施法者前方 0.6 m（与编辑器预览一致） */
  origin?: Vec3;
  /** 覆盖施法者朝向 */
  facing?: Vec3 | number;
  /** 覆盖元素（配色）与半径（缺省取技能 element / stats.radius） */
  element?: string;
  radius?: number;
  /** 整体缩放（游戏单位不是米时用） */
  scale?: number;
  /** 延迟开始（秒） */
  delay?: number;
}

export interface CastHandle {
  id: number;
  abilityId: string;
  caster: unknown;
  start: number;
  end: number;
  /** 施放时的数据版本（热更新后 +1） */
  version: number;
  state: "pending" | "playing" | "ended";
  group: THREE.Group;
  /** 本帧各目标受击亮度（模块写）；游戏可据此给敌人加受击光 */
  targetGlow: number[];
  stop(): void;
}

export declare class VfxPlayer {
  constructor(opts: VfxPlayerOptions);
  time: number;
  version: number;
  readonly active: number;
  load(bundle: any): this;
  applyPatch(files: { path: string; json: any }[]): { timelines: string[]; abilities: string[] };
  timelineFor(abilityId: string): any | null;
  cast(abilityId: string, opts?: CastOptions): CastHandle | null;
  update(dtOrTime: number | { time: number }): this;
  stopAll(): void;
  dispose(): void;
}
export declare function createVfxPlayer(opts: VfxPlayerOptions): VfxPlayer;
