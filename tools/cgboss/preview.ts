// 钟井首领代码生成模型 · 独立预览页（只加载首领模型，不进游戏）：三视图 + 待机 / 出手
// 构建：node tools/cgboss/build_preview.mjs → <out>/preview.html；截图：node tools/cgboss/shot.mjs
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CG_MODELS } from '../../src/dlc/dlc1/cgboss_models';
import { cgBuild, pbrTex } from '../../src/dlc/dlc1/cgboss_kit';
import type { BossAnimOpts, MoveDef } from '../../src/dlc/dlc1/boss_rig';

const PLAYER_H = 2.1 * 1.1;
/** 显示身高倍数 / 体型 / 招式风格（与 raid_well_rig.ts WL_BODY / MOVES 一致；预览只用来摆姿势） */
const BODY: Record<string, { mul: number; heavy: number; offZ?: number; melee: MoveDef; moves: Record<string, MoveDef>; demo: string }> = {
  wl_gordon: { mul: 2.75, heavy: 1.35, melee: { style: 'chop', power: 0.75 }, moves: { sweep: { style: 'sweep', power: 1 }, hook: { style: 'throw', power: 0.7 } }, demo: 'sweep' },
  wl_sarin: { mul: 2.4, heavy: 1.05, melee: { style: 'jab', power: 0.35 }, moves: { shriek: { style: 'spell', power: 0.95 }, souls: { style: 'summon', power: 0.4 } }, demo: 'shriek' },
  wl_virg: { mul: 2.7, heavy: 1.3, melee: { style: 'chop', power: 0.7 }, moves: { crack: { style: 'slam', power: 1 }, bash: { style: 'bash', power: 0.8 } }, demo: 'melee' },
  wl_ferry_death: { mul: 2.2, heavy: 1.15, melee: { style: 'thrust', power: 0.6 }, moves: { oar: { style: 'sweep', power: 0.9 }, death: { style: 'spell', power: 0.8 } }, demo: 'oar' },
  wl_ferry_life: { mul: 2.2, heavy: 1.1, melee: { style: 'thrust', power: 0.5 }, moves: { mend: { style: 'spell', power: 0.6 } }, demo: 'mend' },
  wl_morvis: { mul: 4.3, heavy: 1.6, offZ: 0.25, melee: { style: 'bite', power: 0.8 }, moves: { bite: { style: 'bite', power: 1 }, surge: { style: 'rear', power: 1 } }, demo: 'bite' },
};
const W = window as unknown as { __cg: unknown };
const ren = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05; ren.outputColorSpace = THREE.SRGBColorSpace; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(ren.domElement);
const pm = new THREE.PMREMGenerator(ren), env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
function stage() {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0c1316); sc.fog = new THREE.Fog(0x0c1316, 18, 60);
  sc.add(new THREE.HemisphereLight(0x6a8a90, 0x14100c, 0.55));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.6); key.position.set(-6, 10, 9); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); const sh = key.shadow.camera as THREE.OrthographicCamera; sh.left = sh.bottom = -9; sh.right = sh.top = 9; sh.far = 40; sc.add(key);
  const rim = new THREE.DirectionalLight(0x7fd8e0, 2.2); rim.position.set(7, 6, -9); sc.add(rim);
  const fill = new THREE.DirectionalLight(0x405060, 0.6); fill.position.set(8, 3, 6); sc.add(fill);
  const T = pbrTex('barnacle', 256); const gm = new THREE.MeshStandardMaterial({ color: 0x3a3a38, map: T.map, normalMap: T.normal, roughness: 0.55, metalness: 0 }); T.map.repeat.set(1, 1);
  const g = new THREE.Mesh(new THREE.CircleGeometry(14, 48), gm); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
  return sc;
}
/** 参照人（玩家身高 2.31 米的灰色人形剪影） */
function refMan() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.8 }); const H = PLAYER_H;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(H * 0.12, H * 0.5, 4, 10), m); body.position.y = H * 0.5; g.add(body); const hd = new THREE.Mesh(new THREE.SphereGeometry(H * 0.075, 12, 8), m); hd.position.y = H * 0.92; g.add(hd); g.traverse(o => (o as THREE.Mesh).castShadow = true); return g; }
function build(id: string) {
  const E = CG_MODELS[id], B = BODY[id], h = B.mul * PLAYER_H;
  const o: BossAnimOpts & { height: number; offZ?: number } = { melee: B.melee, moves: B.moves, heavy: B.heavy, height: h, offZ: B.offZ };
  const t0 = performance.now(); const b = cgBuild(id, E.make, o, { env, texN: 512 }); const ms = performance.now() - t0;
  return { b, h, ms, name: E.name, demo: B.demo };
}
function view(sc: THREE.Scene, cam: THREE.Camera, x: number, y: number, w: number, hh: number) { ren.setViewport(x, y, w, hh); ren.setScissor(x, y, w, hh); ren.setScissorTest(true); ren.render(sc, cam); }
function label(txt: string, x: number, y: number, size = 15, col = '#e8e0d0') { const d = document.createElement('div'); d.textContent = txt; d.style.cssText = `position:fixed;left:${x}px;top:${y}px;font:${size}px sans-serif;color:${col};text-shadow:0 1px 3px #000;white-space:nowrap`; document.body.appendChild(d); }
function clearLabels() { document.querySelectorAll('body > div').forEach(d => d.remove()); }
const stepAnim = (b: ReturnType<typeof build>['b'], sec: number) => { const n = Math.ceil(sec / (1 / 30)); for (let i = 0; i < n; i++) b.anim.update(1 / 30); };
W.__cg = {
  ids: Object.keys(CG_MODELS),
  /** 三视图：正 / 侧（右侧面）/ 背，正视图旁放参照人 */
  views(id: string) {
    clearLabels(); const VW = 560, VH = 760; ren.setSize(VW * 3, VH); ren.setPixelRatio(1);
    const sc = stage(), r = build(id); sc.add(r.b.rig.root); stepAnim(r.b, 0.5);
    const man = refMan(); man.position.set(-r.h * 0.45 - 1.2, 0, 0); sc.add(man);
    const fish = id === 'wl_morvis', H = r.h, D = fish ? H * 3.3 : H * 2.35;
    const views: [string, THREE.Vector3][] = [['正面', new THREE.Vector3(0, 0, 1)], ['侧面', new THREE.Vector3(-1, 0, 0)], ['背面', new THREE.Vector3(0, 0, -1)]];
    views.forEach(([nm, dir], i) => { man.visible = i === 0; const cam = new THREE.PerspectiveCamera(30, VW / VH, 0.1, 200); const tgt = new THREE.Vector3(i === 0 ? -0.9 : 0, H * (fish ? 0.42 : 0.5), 0);
      cam.position.copy(tgt).addScaledVector(dir, D + (i === 0 ? 1.5 : 0)).add(new THREE.Vector3(0, H * 0.08, 0)); cam.lookAt(tgt); view(sc, cam, i * VW, 0, VW, VH); label(nm, i * VW + 14, 12, 18); });
    const I = r.b.info; label(`${r.name}  ·  ${I.tris} 三角 · 骨 ${I.bones}（状态机 ${I.poseBones} / 附加 ${I.extraBones}）· 材质 ${I.mats} · 生成 ${Math.round(r.ms)} ms · 显示身高 ${H.toFixed(1)} m（灰人 = 玩家 2.31 m）`, 14, VH - 30, 14);
    label('非实机 · 无头 SwiftShader 软件渲染 · 独立预览页', VW * 3 - 330, VH - 30, 13, '#ffcf8a');
    return { tris: I.tris, bones: I.bones, pose: I.poseBones, extra: I.extraBones, mats: I.mats, ms: Math.round(r.ms), bakeMs: I.bakeMs, h: H };
  },
  /** 待机（附加骨在摆）+ 出手瞬间（状态机逐招姿势） */
  action(id: string, key?: string) {
    clearLabels(); const VW = 760, VH = 760; ren.setSize(VW * 2, VH); ren.setPixelRatio(1);
    const sc = stage(), r = build(id), r2 = build(id); sc.add(r.b.rig.root); const H = r.h, fish = id === 'wl_morvis';
    stepAnim(r.b, 1.7);
    const cam = new THREE.PerspectiveCamera(32, VW / VH, 0.1, 200), tgt = new THREE.Vector3(0, H * (fish ? 0.4 : 0.5), 0); cam.position.set(H * 1.05, H * 0.75, H * 1.85 * (fish ? 1.35 : 1)); cam.lookAt(tgt);
    view(sc, cam, 0, 0, VW, VH); label('待机（附加骨程序化摆动）', 14, 12, 18);
    sc.remove(r.b.rig.root); sc.add(r2.b.rig.root); const k = key ?? r.demo; const a = r2.b.anim as unknown as { demo(k: string, d?: number): void };
    a.demo(k, 1.2); stepAnim(r2.b, 1.2 - 0.02);
    view(sc, cam, VW, 0, VW, VH); label(`出手瞬间：${k}（状态机预备 → 出手）`, VW + 14, 12, 18);
    label(`${r.name}`, 14, VH - 30, 14); label('非实机 · 无头 SwiftShader 软件渲染 · 独立预览页', VW * 2 - 330, VH - 30, 13, '#ffcf8a');
    return { key: k };
  },
};
(document.title = 'cgboss preview ready');
