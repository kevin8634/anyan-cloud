// 无头浏览器自检（非实机）：打开 dist/arena/节拍训练场.html，自动打一段（对着拍重击 → 回响满 → 钟鸣爆发），截 2 张图，收集控制台报错
//   node arena/shot.mjs [--boss=铸钟巨像] → dist/arena/shot_1_fight.png、shot_2_burst.png
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { pathToFileURL } from 'url';
const boss = (process.argv.find(a => a.startsWith('--boss=')) ?? '--boss=铸钟巨像').slice(7);
const url = pathToFileURL(resolve('dist/arena/节拍训练场.html')).href + `?boss=${encodeURIComponent(boss)}&diff=normal&bpm=1`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => errors.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForFunction(() => !!window.__arena, null, { timeout: 15000 });
// 走到首领身边开打：WASD + 左键普攻
await page.mouse.move(560, 300);
await page.keyboard.down('w'); await page.waitForTimeout(700); await page.keyboard.up('w');
await page.mouse.down({ button: 'left' }); await page.waitForTimeout(400); await page.mouse.up({ button: 'left' });
// 对着拍出手：页面内每帧看离最近一拍的误差，进窗口中心 ±25ms 就重击（重击冷却 2 秒），并保持贴身
const res = await page.evaluate(() => new Promise(done => {
  const A = window.__arena; const t0 = performance.now(); let shot1 = false;
  const loop = () => {
    const f = A.fight, c = A.clock, p = A.player, bo = A.boss;
    const dx = bo.pos.x - p.pos.x, dz = bo.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 3.5) { p.pos.x += dx / d * 0.15; p.pos.z += dz / d * 0.15; }
    if (f) {
      const n = c.nearest(c.t);
      if (Math.abs(n.delta) < 0.025) A.attack(true);
      if (f.burstReady) { A.burst(); return done({ ok: true, sec: (performance.now() - t0) / 1000, stats: { ...f.stats }, echo: f.echo, hp: bo.hp, max: bo.maxHp }); }
    }
    if (!shot1 && performance.now() - t0 > 3500) { shot1 = true; window.__shot1 = true; }
    if (performance.now() - t0 > 60000) return done({ ok: false, stats: f && { ...f.stats } });
    requestAnimationFrame(loop);
  };
  loop();
}));
console.log('自动打法：', JSON.stringify(res));
await page.waitForTimeout(250);
await page.screenshot({ path: 'dist/arena/shot_2_burst.png' });
// 第 1 张：读入草案示例手感 JSON 后的常规战斗（红圈 / 时间轴 / 面板）
await page.click('#feel-sample');
await page.waitForTimeout(2500);
await page.mouse.down({ button: 'right' }); await page.waitForTimeout(60); await page.mouse.up({ button: 'right' });
await page.waitForTimeout(120);
await page.screenshot({ path: 'dist/arena/shot_1_fight.png' });
const info = await page.evaluate(() => ({ title: document.title, report: document.getElementById('feel-report').innerText, view: document.getElementById('feel-view').innerText, stats: document.getElementById('stats').innerText, bosses: window.__arena.BOSSES.length }));
console.log(JSON.stringify(info, null, 1));
// 格式不认识的 JSON：不崩、提示缺什么
const bad = await page.evaluate(() => { window.__arena.loadFeel('{"foo":1,"list":[{"hitstop":0.1}]}', 'bad.json'); const a = document.getElementById('feel-report').innerText; window.__arena.loadFeel('not json', 'broken.json'); return a + '\n---\n' + document.getElementById('feel-report').innerText; });
console.log('坏 JSON 提示：\n' + bad);
// 44 条首领逐个切换，各跑 0.3 秒，确认不报错
const all = await page.evaluate(() => new Promise(done => { const A = window.__arena, ks = A.BOSSES.slice(); const go = () => { const k = ks.shift(); if (!k) return done('ok'); A.P.bossKey = k; A.start(); A.attack(false); setTimeout(go, 300); }; go(); }));
console.log('44 首领切换：', all);
console.log(errors.length ? '控制台报错 / 警告：\n' + errors.join('\n') : '控制台：无报错 / 警告');
await b.close();
