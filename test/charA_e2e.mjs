// 11-29 A 组角色（WarriorA / MageA + 自带动作集）：无头截图 + 开关冒烟（SwiftShader 软件渲染，非实机）
// 构建：WARRIORA_GLB=… MAGEA_GLB=… bash build_web.sh；运行：CHROME=/usr/bin/chromium node test/charA_e2e.mjs [web/index.html] [输出目录]
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index.html'), OUT = resolve(process.argv[3] || 'dist/charA');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
const errors = [];
async function open(q, cls = 'warrior', quality = 'medium') {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', m => { if (m.type() === 'error' || /写实模型|动作库|代码生成/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript((quality) => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality })); localStorage.setItem('darkrock_intro_seen', '1'); } }, quality);
  page.setDefaultNavigationTimeout(240000); page.setDefaultTimeout(150000);
  await page.goto(pathToFileURL(HTML).href + '?cg=0&op=0' + (q ? '&' + q : ''));
  await page.waitForFunction(() => window.__game && document.getElementById('start')?.textContent === '开始冒险', null, { timeout: 900000, polling: 2000 });
  await page.evaluate((cls) => { const g = window.__game; g.startGame(cls); g.tutFinish?.(); }, cls);
  // 开始后标题 / 选角层若仍盖在上面（DLC 版曾出现），直接收起：截图只看游戏画面
  await page.waitForTimeout(2500);
  await page.evaluate(() => { for (const id of ['title', 'menu', 'charsel', 'start-screen', 'titlebg']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  return page;
}
const info = page => page.evaluate(() => { const g = window.__game, r = g.player.rig.root, u = r.userData; let tris = 0, bones = new Set(), fingers = 0; let model = null;
  r.traverse(o => { if (o.userData?.model && !model) model = o.userData.model; if (o.isSkinnedMesh) { tris += (o.geometry.index?.count ?? 0) / 3; o.skeleton.bones.forEach(b => bones.add(b.name)); } });
  for (const n of bones) if (/^(thumb|index|middle|ring|pinky)_0[123]_[lr]$/.test(n)) fingers++;
  let cgver = null; r.traverse(o => { if (o.userData?.cgver && cgver === null) cgver = o.userData.cgver; });
  return { charA: !!u.charA, loop: g.player.rig.anim?.loopA?.getClip?.().name ?? null, cgver, cg: !!u.cgchar, hero2: !!u.hero2, lux: !!u.lux, model: u.model ?? model, tris, bones: bones.size, fingers, clips: globalThis.__hdClips?.get?.(u.model)?.length ?? null }; });
const closePanels = page => page.evaluate(() => document.querySelectorAll('.panel').forEach(p => { if (getComputedStyle(p).display !== 'none') p.querySelector('.x')?.click(); }));
/** 角落标签（在裁切框内） */
const label = (page, x, y, text) => page.evaluate(([x, y, text]) => { let d = document.getElementById('__nl'); if (!d) { d = document.createElement('div'); d.id = '__nl'; document.body.appendChild(d); }
  d.textContent = text; d.style.cssText = `position:fixed;left:${x + 8}px;top:${y + 6}px;z-index:2147483647;font:600 15px "WenQuanYi Micro Hei",sans-serif;color:#fff;background:rgba(0,0,0,.55);padding:2px 8px;border-radius:3px;pointer-events:none`; }, [x, y, text]);
async function crop(page, W = 520, H = 640, dy = 1.1) {
  return page.evaluate(([W, H, dy]) => { const g = window.__game, c = g.camera; const v = g.player.pos.clone(); v.y += dy; v.project(c);
    const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight; return { x: Math.max(0, Math.min(innerWidth - W, x - W / 2)), y: Math.max(0, Math.min(innerHeight - H, y - H / 2)), width: W, height: H }; }, [W, H, dy]);
}
async function shot(page, name, text) {
  const r = await crop(page); await label(page, r.x, r.y, text); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: r });
}
/** 野外：怪挪走、近处遮挡小件藏起，镜头拉近 */
const stage = page => page.evaluate(() => { const g = window.__game, P = g.player.pos;
  for (const e of g.enemies ?? []) { if (e.rig?.root) e.rig.root.visible = false; if (e.pos) e.pos.set(e.pos.x + 300, 0, e.pos.z + 300); }
  g.player.rig.root.rotation.y = 0.45; g.camYawSet(Math.PI * 2 + 0.45); g.camSet?.(4.4, 0.3);
  const pr = g.player.rig.root, C = g.camera.position, v = new (P.constructor)(); let n = 0;
  g.scene?.traverse?.(o => { if (!o.isMesh || !o.visible) return; let q = o; while (q) { if (q === pr) return; q = q.parent; } const gm = o.geometry; if (!gm.boundingSphere) gm.computeBoundingSphere(); if (gm.boundingSphere.radius * o.getWorldScale(v).x > 4) return;
    o.getWorldPosition(v); const ax = C.x - P.x, az = C.z - P.z, L = Math.hypot(ax, az) || 1, t = ((v.x - P.x) * ax + (v.z - P.z) * az) / L; if (t > 0.4 && t < L + 1 && Math.hypot(v.x - P.x - ax / L * t, v.z - P.z - az / L * t) < 2.5) { o.visible = false; n++; } });
  return n; });
/** 攻击帧定格：播 attack1，稍后把这一招停在出手中段 */
async function attackFreeze(page, k = 0.45) {
  await page.evaluate(() => window.__game.player.rig.anim?.play('attack1', 1.0));
  await page.waitForTimeout(900);
  return page.evaluate((k) => { const an = window.__game.player.rig.anim, A = an.oneShot ?? null; if (!A) return null; const c = A.getClip();
    an.mixer.stopAllAction(); A.reset(); A.play(); A.setEffectiveWeight(1); A.time = c.duration * k; A.timeScale = 0; an.mixer.update(0); return c.name; }, k);
}
/** 纯色背景三视图：只留主角（含武器），关雾，主角原地转 0 / 90 / 180° */
async function views(page, name, text) {
  await page.evaluate(() => { const g = window.__game, pr = g.player.rig.root; window.__hid = [];
    g.scene.traverse(o => { if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine) || !o.visible) return; let q = o; while (q) { if (q === pr) return; q = q.parent; } if (o.name === 'blob') return; o.visible = false; window.__hid.push(o); });
    let Col = null; pr.traverse(o => { if (!Col && o.material?.color) Col = o.material.color.constructor; });
    g.scene.fog = null; g.scene.background = new Col(0x46484e);
    for (const e of document.body.children) if (e.tagName !== 'CANVAS' && !e.querySelector?.('canvas') && e.id !== '__nl') e.style.visibility = 'hidden';
    const an = g.player.rig.anim; an?.play('idle', 1);
    g.camSet?.(5.2, 0.12); });
  const out = [];
  for (const [i, a] of [[0, 0], [1, Math.PI / 2], [2, Math.PI]]) {
    await page.evaluate((a) => { const g = window.__game; g.camYawSet(Math.PI * 2); g.player.rig.root.rotation.y = a; }, a);
    await page.waitForTimeout(1800);
    const r = await crop(page, 420, 720, 1.05); await label(page, r.x, r.y, `${text} · ${['正面', '侧面', '背面'][i]}`); await page.waitForTimeout(500);
    const f = `${OUT}/${name}_v${i}.png`; await page.screenshot({ path: f, clip: r }); out.push(f);
  }
  return out;
}


/** 定格某个逻辑动作的第 k 比例帧 */
async function freeze(page, name, k) {
  await page.evaluate((n) => window.__game.player.rig.anim?.play(n, 1.0), name);
  await page.waitForTimeout(400);
  return page.evaluate((k) => { const an = window.__game.player.rig.anim, A = an.oneShot ?? null; if (!A) return null; const c = A.getClip();
    an.mixer.stopAllAction(); A.reset(); A.play(); A.setEffectiveWeight(1); A.time = c.duration * k; A.timeScale = 0; an.mixer.update(0); return c.name; }, k);
}
/** 手部特写：右手骨投影到屏幕，镜头拉近 */
async function handShot(page, name, text) {
  await page.evaluate(() => { const g = window.__game; g.camSet?.(1.6, 0.25); });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => { const g = window.__game, c = g.camera; let h = null; g.player.rig.root.traverse(o => { if (!h && o.name === 'hand_r') h = o; });
    const v = new (g.player.pos.constructor)(); if (h) h.getWorldPosition(v); else { v.copy(g.player.pos); v.y += 1; } v.project(c);
    const W = 360, H = 360, x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight; return { x: Math.max(0, Math.min(innerWidth - W, x - W / 2)), y: Math.max(0, Math.min(innerHeight - H, y - H / 2)), width: W, height: H }; });
  await label(page, r.x, r.y, text); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${name}.png`, clip: r });
}
const ONLY = process.env.ONLY || 'warrior,mage,switch';
for (const [cls, tag, zh, slots] of [['warrior', 'WarriorA', '战士', [['attack1', 0.45], ['heavy', 0.55]]], ['mage', 'MageA', '法师', [['attack3', 0.5], ['cast', 0.55]]]]) {
  if (!ONLY.includes(cls)) continue;
  const p = await open('', cls);
  const w = await info(p); console.log(zh, JSON.stringify(w));
  ok(w.charA, `默认${zh} = ${tag}（userData.charA）`);
  ok(w.tris > 30000 && w.tris <= 70000, `${zh}三角形 ${w.tris}（≤ 7 万）`);
  ok(w.bones >= 52 && w.fingers === 30, `${zh}骨 ${w.bones}、手指骨 ${w.fingers}`);
  ok(/^A[WM]_/.test(String(w.loop)), `${zh}待机用自带动作 ${w.loop}`);
  await closePanels(p); console.log('藏遮挡', await stage(p)); await p.waitForTimeout(2500);
  await shot(p, `${cls}A_idle`, `非实机 · ${tag} · 待机 ${w.loop}`);
  for (const [s, k] of slots) { const n = await freeze(p, s, k); ok(/^A[WM]_/.test(String(n)), `${s} → ${n}`); await shot(p, `${cls}A_${s}`, `非实机 · ${tag} · ${s} = ${n}`); }
  await freeze(p, 'idle', 0.3).catch(() => 0); await p.evaluate(() => window.__game.player.rig.anim?.loop('idle', 1)); await p.waitForTimeout(800);
  await handShot(p, `${cls}A_hand`, `非实机 · ${tag} · 手部`);
  await p.close();
}
if (ONLY.includes('switch')) {
  const p0 = await open('off=charAnim'); const o0 = await info(p0); ok(o0.charA && !/^AW_/.test(String(o0.loop)), `?off=charAnim：WarriorA 模型、动作回 UBC/Mixamo ${o0.loop}`); await p0.close();
  const p1 = await open('off=charA'); const o1 = await info(p1); ok(!o1.charA && o1.cg, `?off=charA：战士回 cgchar ${JSON.stringify({ cg: o1.cg, cgver: o1.cgver })}`); await p1.close();
  const p2 = await open('off=charA', 'mage'); const o2 = await info(p2); ok(!o2.charA, `?off=charA：法师回原 ${JSON.stringify({ cg: o2.cg, model: o2.model })}`); await p2.close();
}
await b.close();
const errs = errors.filter(e => !/favicon|AudioContext|net::ERR_FILE_NOT_FOUND/.test(e));
if (errs.length) console.log('控制台：\n' + errs.slice(0, 20).join('\n'));
console.log(`charA：${pass} 通过 / ${fail} 失败 → ${OUT}`);
process.exit(fail ? 1 : 0);
