// 11-28 Lux3D 停用 + 主角默认 Hero2：无头截图 + 冒烟检查（SwiftShader 软件渲染，非实机）
// 构建：HERO2_GLB=<Hero2.glb> node build-web.mjs --assets=aholo --dlc=dlc1（默认不嵌入 Lux3D 模型）
// node test/lux3d_e2e.mjs [web/index_dlc1_比赛版.html] [输出目录=dist/lux3d]
// 构建：HERO2_GLB=<Hero2.glb 路径> node build-web.mjs（不设该变量时模型不内嵌，开关开着也回落原模型）
// node test/hero2_e2e.mjs [web/index.html] [输出目录=dist/hero2]
//   → hero2_idle.png（站立待机）/ hero2_attack.png（普攻出手中）/ hero2_*_full.png（整屏）
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index.html'), OUT = resolve(process.argv[3] || 'dist/lux3d');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
const errors = [], infos = [];
async function open(q, cls = 'warrior') {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', m => { if (m.type() === 'error' || /写实模型|动作库/.test(m.text())) errors.push(m.text().slice(0, 300)); if (/Lux3D/.test(m.text())) infos.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality: 'medium' })); localStorage.setItem('darkrock_intro_seen', '1'); } });
  page.setDefaultNavigationTimeout(240000); page.setDefaultTimeout(150000);   // SwiftShader 下 1–3 FPS，截图要等帧
  await page.goto(pathToFileURL(HTML).href + '?cg=0&op=0' + (q ? '&' + q.slice(1) : ''));   // DLC 版：跳过开场 CG / 欢迎
  await page.waitForFunction(() => window.__game && document.getElementById('start').textContent === '开始冒险', null, { timeout: 300000 });
  await page.evaluate((cls) => { const g = window.__game; g.startGame(cls); g.tutFinish?.(); }, cls);
  await page.waitForTimeout(2500);
  return page;
}
const closePanels = page => page.evaluate(() => document.querySelectorAll('.panel').forEach(p => { if (getComputedStyle(p).display !== 'none') p.querySelector('.x')?.click(); }));
const mark = page => page.evaluate(() => { const d = document.createElement('div'); d.textContent = 'headless SwiftShader - NOT real device - Lux3D off (default)'; d.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:99999;font:13px sans-serif;color:rgba(255,255,255,.75);pointer-events:none;text-shadow:0 1px 2px #000'; document.body.appendChild(d); });
/** 以主角为中心裁一块（屏幕投影） */
async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}_full.png` });
  const r = await page.evaluate(() => { const g = window.__game, c = g.camera, T = c.constructor; const v = g.player.pos.clone(); v.y += 1.1; v.project(c);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; });
  const W = 520, H = 640, x = Math.max(0, Math.min(1280 - W, r.x - W / 2)), y = Math.max(0, Math.min(800 - H, r.y - H / 2));
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: { x, y, width: W, height: H } });
}

const hideNear = page => page.evaluate(() => { const g = window.__game, pr = g.player.rig.root, P = g.player.pos, C = g.camera.position, v = new (P.constructor)();
  const near = (o) => { o.getWorldPosition(v); const ax = C.x - P.x, az = C.z - P.z, L = Math.hypot(ax, az) || 1, t = Math.max(0, Math.min(L + 1, ((v.x - P.x) * ax + (v.z - P.z) * az) / L)); return Math.hypot(v.x - P.x - ax / L * t, v.z - P.z - az / L * t) < 2.5 && t > 0.6; };
  let n = 0; g.scene?.traverse?.(o => { if (!o.isMesh || !o.visible) return; let q = o; while (q) { if (q === pr) return; q = q.parent; } const gm = o.geometry; if (!gm.boundingSphere) gm.computeBoundingSphere(); if (gm.boundingSphere.radius * o.getWorldScale(v).x > 4) return; if (near(o)) { o.visible = false; n++; } });
  return n; });
// ---------- 默认：Lux3D 停用 + 主角 Hero2 ----------
const page = await open('');
const st = await page.evaluate(() => { const g = window.__game, u = g.player.rig.root.userData; return { hero2: !!u.hero2, lux: !!u.lux, zone: g.zone?.id ?? g.zoneId ?? null, enemies: (g.enemies ?? []).length }; });
console.log('默认：', JSON.stringify(st));
ok(st.hero2, '默认（不带参数）：主角 = Hero2');
await closePanels(page); await mark(page); await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/lux3d_off_scene.png` });   // 野外原样（怪 / 场景件不藏），看回退外观
// 把最近的 3 只怪拉到主角前方看外观
const pulled = await page.evaluate(() => { const g = window.__game, P = g.player.pos; const es = (g.enemies ?? []).filter(e => e.pos && e.rig?.root).sort((a, b) => a.pos.distanceTo(P) - b.pos.distanceTo(P)).slice(0, 3);
  es.forEach((e, i) => { e.pos.set(P.x - 3 + i * 3, 0, P.z - 6); e.rig.root.position.copy(e.pos); e.ai && (e.ai = 'idle'); }); g.camYawSet?.(0); g.camSet?.(9, 0.35); return es.map(e => e.name ?? e.type ?? '?'); });
console.log('拉到镜头前的怪', JSON.stringify(pulled));
await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/lux3d_off_mobs.png` });
const n = await hideNear(page); console.log('藏掉遮挡小件', n);
await page.evaluate(() => { const g = window.__game; for (const e of g.enemies ?? []) { if (e.rig?.root) e.rig.root.visible = false; if (e.pos) e.pos.set(e.pos.x + 200, 0, e.pos.z + 200); } g.player.rig.root.rotation.y = 0.35; g.camYawSet(Math.PI + 0.35 + Math.PI); g.camSet?.(4.2, 0.32); });
await page.waitForTimeout(2000);
await shot(page, 'hero2_default');
await page.close();
// ---------- ?off=hero2：回原主角（Lux3D 停用时 = UBC 写实 / KayKit） ----------
const p2 = await open('?off=hero2');
const off = await p2.evaluate(() => { const u = window.__game.player.rig.root.userData; return { hero2: !!u.hero2, lux: !!u.lux }; });
ok(!off.hero2 && !off.lux, `?off=hero2：主角不是 Hero2，也不是 Lux3D 战士 ${JSON.stringify(off)}`);
await p2.close();
// ---------- 法师：无 Hero2，回退 ----------
const p3 = await open('', 'mage');
const mg = await p3.evaluate(() => { const u = window.__game.player.rig.root.userData; return { lux: !!u.lux }; });
ok(!mg.lux, `法师不用 Lux3D 模型 ${JSON.stringify(mg)}`);
await closePanels(p3); await mark(p3); await p3.evaluate(() => { const g = window.__game; for (const e of g.enemies ?? []) { if (e.rig?.root) e.rig.root.visible = false; } g.camSet?.(4.2, 0.32); });
await p3.waitForTimeout(1500); await shot(p3, 'mage_fallback');
await p3.close();
await b.close();
const errs = errors.filter(e => !/favicon|AudioContext|net::ERR_FILE_NOT_FOUND/.test(e));
if (errs.length) console.log('控制台：\n' + errs.slice(0, 20).join('\n'));
console.log(`lux3d：${pass} 通过 / ${fail} 失败 → ${OUT}`);
process.exit(fail ? 1 : 0);
