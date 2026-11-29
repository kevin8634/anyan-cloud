// 11-28 代码生成角色（战士 / 法师）+ 其余职业 KayKit 大头：无头截图 + 开关冒烟检查（SwiftShader 软件渲染，非实机）
// 构建：bash build_web.sh（本体版 web/index.html 即可；要对比 ?on=hero2 / ?off=cgchar 的 Hero2 时构建加 HERO2_GLB=<Hero2.glb>）
// 11-29 战士第二版（cgchar2，?off=cgchar2 回第一版）：三角形上限 6 万、cgver = 2
// node test/cgchar_e2e.mjs [web/index.html] [输出目录=dist/cgchar]
//   → cg_warrior_idle / cg_warrior_attack / cg_mage_idle / cg_mage_attack.png（游戏场景内，主角居中裁切）
//   → cg_warrior_views / cg_mage_views.png（正 / 侧 / 背三视图，纯色背景，其余物体隐藏）
//   所有图片角落标「非实机」。
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index.html'), OUT = resolve(process.argv[3] || 'dist/cgchar');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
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
  return { cgver, cg: !!u.cgchar, hero2: !!u.hero2, lux: !!u.lux, model: u.model ?? model, tris, bones: bones.size, fingers, clips: globalThis.__hdClips?.get?.(u.model)?.length ?? null }; });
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

// ---------- 战士（默认 = 代码生成） ----------
const p1 = await open('');
const w = await info(p1); console.log('战士：', JSON.stringify(w));
ok(w.cg, '默认战士 = 代码生成模型（userData.cgchar）');
ok(w.tris > 10000 && w.tris <= 60000, `战士三角形 ${w.tris}（≤ 6 万）`);
ok(w.cgver === 2, `默认战士 = 第二版（cgchar2：封闭头盔 + 分层板甲）cgver=${w.cgver}`);
ok(w.fingers === 30, `战士手指骨 ${w.fingers} 根（五指 × 3 节 × 双手）`);
ok(w.clips > 10, `战士动作片段 ${w.clips} 个（复用 UAL / Mixamo 动作库）`);
const st = await p1.evaluate(() => globalThis.__cgStats ?? null); if (st) console.log('生成统计', JSON.stringify(st));
await closePanels(p1); console.log('藏掉遮挡小件', await stage(p1)); await p1.waitForTimeout(2500);
await shot(p1, 'cg_warrior_idle', '非实机 · 代码生成战士 · 站立');
console.log('攻击帧', await attackFreeze(p1)); await shot(p1, 'cg_warrior_attack', '非实机 · 代码生成战士 · 攻击');
await p1.close();
// ---------- 法师 ----------
const p2 = await open('', 'mage');
const m = await info(p2); console.log('法师：', JSON.stringify(m));
ok(m.cg, '默认法师 = 代码生成模型');
ok(m.tris > 10000 && m.tris <= 50000, `法师三角形 ${m.tris}（≤ 5 万）`);
ok(m.fingers === 30, `法师手指骨 ${m.fingers} 根`);
await closePanels(p2); await stage(p2); await p2.waitForTimeout(2500);
await shot(p2, 'cg_mage_idle', '非实机 · 代码生成法师 · 站立');
console.log('攻击帧', await attackFreeze(p2)); await shot(p2, 'cg_mage_attack', '非实机 · 代码生成法师 · 攻击');
await p2.close();
// ---------- 三视图（低画质 = 关后期泛光 / 体积光，纯色背景更干净） ----------
for (const [cls, n, t] of [['warrior', 'cg_warrior', '非实机 · 代码生成战士'], ['mage', 'cg_mage', '非实机 · 代码生成法师']]) {
  const pv = await open('', cls, 'low'); const iv = await info(pv); ok(iv.cg, `${cls} 低画质也用代码生成模型`); await closePanels(pv); await views(pv, n, t); await pv.close();
}
// ---------- 开关 ----------
const p0 = await open('off=cgchar2');
const o0 = await info(p0); ok(o0.cg && o0.cgver !== 2 && o0.tris <= 50000, `?off=cgchar2：战士回第一版（6925d0e）${JSON.stringify({ cgver: o0.cgver, tris: o0.tris })}`); await p0.close();
const p3 = await open('off=cgchar');
const o3 = await info(p3); ok(!o3.cg, `?off=cgchar：战士不用代码生成模型 ${JSON.stringify({ hero2: o3.hero2, model: o3.model })}`); await p3.close();
const p4 = await open('on=hero2');
const o4 = await info(p4); ok(o4.hero2 || !o4.cg, `?on=hero2：战士换回 Hero2（未内嵌 Hero2 时不强求）${JSON.stringify({ hero2: o4.hero2, cg: o4.cg })}`); await p4.close();
const p5 = await open('off=cgchar', 'mage');
const o5 = await info(p5); ok(!o5.cg, `?off=cgchar：法师回原回退 ${JSON.stringify({ model: o5.model })}`); await p5.close();
const p6 = await open('', 'chrono');
const o6 = await info(p6); ok(!o6.cg && !/UBC/.test(String(o6.model)), `时砂：KayKit 大头，不是 UBC 写实 ${JSON.stringify({ model: o6.model })}`);
await closePanels(p6); await stage(p6); await p6.waitForTimeout(2000); await shot(p6, 'chibi_chrono', '非实机 · 时砂（KayKit 大头）'); await p6.close();
const p7 = await open('', 'alchemy');
const o7 = await info(p7); ok(!o7.cg && !/UBC/.test(String(o7.model)), `炼金：KayKit 大头 ${JSON.stringify({ model: o7.model })}`); await p7.close();
await b.close();
// 三视图拼一张
try {
  const sharp = (await import('sharp')).default;
  for (const n of ['cg_warrior', 'cg_mage']) {
    const fs = [0, 1, 2].map(i => `${OUT}/${n}_v${i}.png`);
    await sharp({ create: { width: 1260, height: 720, channels: 3, background: '#5a5c62' } }).composite(fs.map((f, i) => ({ input: f, left: i * 420, top: 0 }))).png().toFile(`${OUT}/${n}_views.png`);
  }
} catch (e) { console.log('三视图拼图失败（单张仍在）', e.message); }
const errs = errors.filter(e => !/favicon|AudioContext|net::ERR_FILE_NOT_FOUND/.test(e));
if (errs.length) console.log('控制台：\n' + errs.slice(0, 20).join('\n'));
console.log(`cgchar：${pass} 通过 / ${fail} 失败 → ${OUT}`);
process.exit(fail ? 1 : 0);
