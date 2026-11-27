// 11-27 主角样板 hero2 无头截图 + 冒烟检查（SwiftShader 软件渲染，非实机）
// 构建：HERO2_GLB=<Hero2.glb 路径> node build-web.mjs（不设该变量时模型不内嵌，开关开着也回落原模型）
// node test/hero2_e2e.mjs [web/index.html] [输出目录=dist/hero2]
//   → hero2_idle.png（站立待机）/ hero2_attack.png（普攻出手中）/ hero2_*_full.png（整屏）
//   另开不带 ?on=hero2 的页面检查默认关（主角不是 Hero2）
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index.html'), OUT = resolve(process.argv[3] || 'dist/hero2');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
const errors = [];
async function open(q) {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', m => { if (m.type() === 'error' || /写实模型|动作库/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('darkrock_intro_seen', '1'); } });
  page.setDefaultNavigationTimeout(240000); page.setDefaultTimeout(150000);   // SwiftShader 下 1–3 FPS，截图要等帧
  await page.goto(pathToFileURL(HTML).href + q);
  await page.waitForFunction(() => window.__game && document.getElementById('start').textContent === '开始冒险', null, { timeout: 300000 });
  await page.evaluate(() => { const g = window.__game; g.startGame('warrior'); g.tutFinish?.(); });
  await page.waitForTimeout(2500);
  return page;
}
const closePanels = page => page.evaluate(() => document.querySelectorAll('.panel').forEach(p => { if (getComputedStyle(p).display !== 'none') p.querySelector('.x')?.click(); }));
const mark = page => page.evaluate(() => { const d = document.createElement('div'); d.textContent = '无头浏览器（SwiftShader 软件渲染）截图 · 非实机 · ?on=hero2'; d.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:99999;font:13px sans-serif;color:rgba(255,255,255,.75);pointer-events:none;text-shadow:0 1px 2px #000'; document.body.appendChild(d); });
/** 以主角为中心裁一块（屏幕投影） */
async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}_full.png` });
  const r = await page.evaluate(() => { const g = window.__game, c = g.camera, T = c.constructor; const v = g.player.pos.clone(); v.y += 1.1; v.project(c);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; });
  const W = 520, H = 640, x = Math.max(0, Math.min(1280 - W, r.x - W / 2)), y = Math.max(0, Math.min(800 - H, r.y - H / 2));
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: { x, y, width: W, height: H } });
}
// ---------- ?on=hero2 ----------
const page = await open('?on=hero2');
const st = await page.evaluate(() => { const g = window.__game, u = g.player.rig.root.userData; let bones = 0, fingers = 0; g.player.rig.root.traverse(o => { if (o.isBone) { bones++; if (/^(thumb|index|middle|ring|pinky)_0[123]_[lr]$/.test(o.name)) fingers++; } });
  return { hero2: !!u.hero2, bones, fingers, clips: g.player.rig.anim?.names?.() ?? null }; });
console.log('主角：', JSON.stringify(st));
ok(st.hero2, '?on=hero2：主角换成 Hero2');
ok(st.fingers === 30, `手指骨 ${st.fingers} 根（每指 3 节 × 10）`);
await closePanels(page); await page.waitForTimeout(400);
// 营地空地，镜头拉近、从正前方偏一点看
// 找离 NPC 最远的空地站好；镜头前后 3 米内的小件（摊位 / 旗子等）临时藏起来，只为看清主角
const spot = await page.evaluate(() => { const g = window.__game, p0 = g.player.pos.clone(); let best = null;
  for (let r = 6; r <= 26; r += 4) for (let a = 0; a < 16; a++) { const x = p0.x + Math.cos(a / 16 * Math.PI * 2) * r, z = p0.z + Math.sin(a / 16 * Math.PI * 2) * r;
    const d = Math.min(99, ...(g.npcs ?? []).map(n => { const q = n.rig?.root?.position; return q ? Math.hypot(q.x - x, q.z - z) : 99; }));
    if (!best || d > best.d) best = { x, z, d }; }
  for (const e of g.enemies ?? []) { if (e.rig?.root) e.rig.root.visible = false; if (e.pos) e.pos.set(e.pos.x + 200, 0, e.pos.z + 200); }   // 野怪挪开、藏起来（不挡镜头、不打出受击红闪）
  g.player.pos.set(best.x, 0, best.z); g.player.rig.root.rotation.y = 0.35; g.camYawSet(Math.PI + 0.35 + Math.PI); g.camSet?.(4.2, 0.32); return best; });
console.log('站位', JSON.stringify(spot));
await page.waitForTimeout(1500);
await page.evaluate(() => { const g = window.__game, pr = g.player.rig.root, P = g.player.pos, C = g.camera.position, v = new (P.constructor)();
  const near = (o) => { o.getWorldPosition(v); const ax = C.x - P.x, az = C.z - P.z, L = Math.hypot(ax, az) || 1, t = Math.max(0, Math.min(L + 1, ((v.x - P.x) * ax + (v.z - P.z) * az) / L)); return Math.hypot(v.x - P.x - ax / L * t, v.z - P.z - az / L * t) < 2.5 && t > 0.6; };
  let n = 0; g.scene?.traverse?.(o => { if (!o.isMesh || !o.visible) return; let q = o; while (q) { if (q === pr) return; q = q.parent; } const gm = o.geometry; if (!gm.boundingSphere) gm.computeBoundingSphere(); if (gm.boundingSphere.radius * o.getWorldScale(v).x > 4) return; if (near(o)) { o.visible = false; n++; } });
  return n; }).then(n => console.log('藏掉遮挡小件', n));
await page.waitForTimeout(2500); await closePanels(page); await mark(page);
await shot(page, 'hero2_idle');
// 普攻：直接播 attack1（不依赖目标 / 冷却），出手中段截图
await page.evaluate(() => { const g = window.__game; g.player.rig.anim?.play('attack1', 1.0); });
await page.waitForTimeout(380);
await shot(page, 'hero2_attack');
await page.evaluate(() => { window.__game.player.rig.anim?.play('run', 1); });
await page.waitForTimeout(600);
await shot(page, 'hero2_run');
await page.close();
// ---------- 默认关 ----------
const p2 = await open('');
const off = await p2.evaluate(() => !!window.__game.player.rig.root.userData.hero2);
ok(!off, '不带 ?on=hero2：主角不是 Hero2（默认关）');
await p2.close();
await b.close();
const errs = errors.filter(e => !/favicon|AudioContext|net::ERR_FILE_NOT_FOUND/.test(e));
if (errs.length) console.log('控制台：\n' + errs.slice(0, 15).join('\n'));
console.log(`hero2：${pass} 通过 / ${fail} 失败 → ${OUT}`);
process.exit(fail ? 1 : 0);
