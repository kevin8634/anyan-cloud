// 11-25 战斗特写无头截图（非实机：SwiftShader 软件渲染，帧率很低，画面只示意构图 / 效果）
//   node arena/shot_cam.mjs [--boss=铸钟巨像] → dist/arena/shot_slow.png（A 完美翻滚子弹时间 + 径向模糊）、dist/arena/shot_cam.png（B 钟鸣爆发特写）
//   做法：对着判定拍翻滚拿到完美 → 子弹时间进入保持段时定帧（__arena.pause）截 A；把回响直接填满（截图用，非实战）→ 爆发 → 镜头推到最近时定帧截 B。
//   同时核对：慢放期间节拍时钟按真实时间走（不被子弹时间拖慢）。
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { pathToFileURL } from 'url';
const boss = (process.argv.find(a => a.startsWith('--boss=')) ?? '--boss=铸钟巨像').slice(7);
const url = pathToFileURL(resolve('dist/arena/节拍训练场.html')).href + `?boss=${encodeURIComponent(boss)}&diff=normal&bpm=1`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const page = await b.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => errors.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForFunction(() => !!window.__arena, null, { timeout: 15000 });
await page.mouse.move(560, 300);
await page.keyboard.down('w'); await page.waitForTimeout(700); await page.keyboard.up('w');
await page.mouse.down({ button: 'left' }); await page.waitForTimeout(300); await page.mouse.up({ button: 'left' });
const tag = (s) => page.evaluate(s => { let el = document.getElementById('shot-tag'); if (!el) { el = document.createElement('div'); el.id = 'shot-tag'; el.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99;padding:6px 12px;border-radius:6px;background:rgba(0,0,0,.7);color:#ffe9b0;font:600 15px/1.4 sans-serif;pointer-events:none;white-space:pre'; document.body.appendChild(el); } el.textContent = s; }, s);
// A：对着判定拍翻滚，子弹时间进入保持段时定帧
const a = await page.evaluate(() => new Promise(done => {
  const A = window.__arena, t0 = performance.now(); let rolled = false, c0 = 0, r0 = 0;
  const loop = () => {
    const f = A.fight, c = A.clock, p = A.player, bo = A.boss;
    const dx = bo.pos.x - p.pos.x, dz = bo.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 4) { p.pos.x += dx / d * 0.15; p.pos.z += dz / d * 0.15; }
    if (f && !rolled) { const n = c.nearestCue(c.t); if (n && Math.abs(n.delta) < 0.03 && f.stats.perfectDodge === 0) { A.roll(); if (f.stats.perfectDodge) { rolled = true; c0 = c.t; r0 = performance.now(); } } }
    const s = A.feel.slow;
    if (rolled && s && s.tag === 'dodge' && s.t >= s.in) { A.pause = true; return done({ ok: true, factor: A.feel.slowFactor, segT: s.t, clockAdvance: c.t - c0, realAdvance: (performance.now() - r0) / 1000, stats: { ...f.stats } }); }
    if (rolled && !s) return done({ ok: false, why: '子弹时间已结束（帧太慢没赶上保持段）' });
    if (performance.now() - t0 > 45000) return done({ ok: false, why: '45 秒内没打出完美翻滚' });
    requestAnimationFrame(loop);
  };
  loop();
}));
console.log('A：', JSON.stringify(a));
await tag('无头浏览器截图（SwiftShader 软件渲染）· 非实机\nA 完美翻滚 · 子弹时间 ×0.3 + 径向模糊');
await page.screenshot({ path: 'dist/arena/shot_slow.png' });
await page.evaluate(() => { window.__arena.pause = false; document.getElementById('shot-tag').textContent = ''; });
await page.waitForTimeout(800);
// B：回响直接填满（截图用）→ 爆发 → 镜头权重到 1 时定帧
const bres = await page.evaluate(() => new Promise(done => {
  const A = window.__arena, f = A.fight; if (!f) return done({ ok: false, why: '没有战斗' });
  f.echo = A.BELL_RULES.echoMax; A.burst(); const t0 = performance.now();
  const loop = () => {
    const bc = A.burstCam, el = bc ? (performance.now() - bc.t0) / 1000 : -1;
    if (bc && el > A.BELL_CAM.camIn + 0.08) { A.pause = true; return done({ ok: true, camT: el, factor: A.feel.slowFactor, bursts: f.stats.bursts }); }
    if (!bc && performance.now() - t0 > 300) return done({ ok: false, why: '特写没开（bellcam 关？）' });
    requestAnimationFrame(loop);
  };
  loop();
}));
console.log('B：', JSON.stringify(bres));
await tag('无头浏览器截图（SwiftShader 软件渲染）· 非实机\nB 钟鸣爆发特写 · 推近首领 + 慢放 + 金钟虚影');
await page.screenshot({ path: 'dist/arena/shot_cam.png' });
await page.evaluate(() => { window.__arena.pause = false; });
await page.waitForTimeout(1500);
const back = await page.evaluate(() => ({ burstCam: !!window.__arena.burstCam, slow: window.__arena.feel.slow, fov: null }));
console.log('B 结束后：', JSON.stringify(back));
console.log(errors.length ? '控制台报错 / 警告：\n' + errors.join('\n') : '控制台：无报错 / 警告');
await b.close();
