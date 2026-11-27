// 11-27 新 HUD「hud2」训练场截图（无头浏览器 SwiftShader，非实机）：node arena/build.mjs && node arena/shot_hud2.mjs
//   → dist/arena/shot_hud2.png：顶部首领条 + 紧贴下方的节拍轴（判定线居中、右往左流、出招图标）、钟 V、金环上的回响 5 段弧与右键重击冷却弧
//   另开 ?off=hud2 检查旧 HUD 回来（新元素不显示、旧回响格在）
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { pathToFileURL } from 'url';
const base = pathToFileURL(resolve('dist/arena/节拍训练场.html')).href + `?boss=${encodeURIComponent('铸钟巨像')}&diff=normal&bpm=1`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
async function open(q = '') {
  const page = await b.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(`[pageerror] ${e.message}`));
  await page.goto(base + q);
  await page.waitForFunction(() => !!window.__arena, null, { timeout: 20000 });
  return page;
}
const page = await open();
// 贴身对着判定拍出手，攒到 3 层回响、刚放过重击（冷却弧在走）、下一个判定拍在 0.8~1.8 拍之后时截图
const res = await page.evaluate(() => new Promise(done => {
  const A = window.__arena, t0 = performance.now();
  const loop = () => {
    const f = A.fight, c = A.clock, p = A.player, bo = A.boss;
    const dx = bo.pos.x - p.pos.x, dz = bo.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 5) { p.pos.x += dx / d * 0.15; p.pos.z += dz / d * 0.15; }   // 离首领 5 米：金环上的弧不被首领挡住
    if (!f) { p.pos.x = bo.pos.x; p.pos.z = bo.pos.z + 2.5; A.attack(false); }
    if (f) {
      const n = A.BELL.cueonly ? c.nearestCue(c.t) : c.nearest(c.t);
      if (f.echo < 3 && n && Math.abs(n.delta) < 0.025) A.roll();
      const nc = c.nextCue(c.t + 0.01);
      if (f.echo >= 3 && A.heavyCd <= 0) A.attack(true);
      if (f.echo >= 3 && A.heavyCd > 0.6 && nc && nc.time - c.t > c.period * 0.8 && nc.time - c.t < c.period * 1.8) { p.pos.x = bo.pos.x + 1.5; p.pos.z = bo.pos.z + 6; return done({ ok: true, echo: f.echo, heavyCd: A.heavyCd, sec: (performance.now() - t0) / 1000 }); }
    }
    if (performance.now() - t0 > 95000) return done({ ok: false, echo: f?.echo });
    requestAnimationFrame(loop);
  };
  loop();
}));
console.log('截图时机：', JSON.stringify(res));
await page.waitForTimeout(60);
await page.evaluate(() => { const d = document.createElement('div'); d.textContent = '无头浏览器（SwiftShader 软件渲染）截图 · 非实机'; d.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:99;font:12px sans-serif;color:rgba(255,255,255,.55);pointer-events:none'; document.body.appendChild(d); });
await page.screenshot({ path: 'dist/arena/shot_hud2.png' });
const st = await page.evaluate(() => { const r = id => { const e = document.getElementById(id); if (!e || getComputedStyle(e).display === 'none') return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom) }; };
  return { boss: r('h2-boss'), beat: r('bell-hud'), bell: r('h2-bell'), pips: document.querySelectorAll('#h2-bell .pips i.on').length, icons: document.querySelectorAll('#bell-hud .bh-m.h2ic:not(.dim)').length, row: getComputedStyle(document.getElementById('bh-row')).display }; });
console.log('hud2：', JSON.stringify(st));
ok(res.ok, '攒到 3 层回响 + 重击冷却中');
ok(!!st.boss && st.boss.top < 40 && !!st.beat && st.beat.top >= st.boss.bottom - 2 && st.beat.top < st.boss.bottom + 30, '首领条在顶部，节拍轴紧贴下方');
ok(!!st.bell && st.pips === res.echo, `钟 V 显示回响 ${st.pips} 层`);
ok(st.row === 'none', '旧回响格行隐藏（回响改在钟 V 与金环弧上）');
// 满层：钟 V 发光
const full = await page.evaluate(() => { window.__arena.fight.echo = 5; return new Promise(r => setTimeout(() => r(document.getElementById('h2-bell').classList.contains('full')), 120)); });
ok(full, '回响满 5 层：钟 V 发光');
await page.close();
// ?off=hud2：旧 HUD
const old = await open('&off=hud2');
await old.evaluate(() => { window.__arena.attack(false); });
await old.waitForTimeout(600);
const o = await old.evaluate(() => ({ cls: document.body.className, boss: getComputedStyle(document.getElementById('h2-boss')).display, bell: getComputedStyle(document.getElementById('h2-bell')).display, cells: document.querySelectorAll('#bh-row .bh-c').length, judgeLeft: getComputedStyle(document.querySelector('#bell-hud .bh-judge')).left }));
console.log('?off=hud2：', JSON.stringify(o));
ok(!/hud2/.test(o.cls) && o.boss === 'none' && o.bell === 'none' && o.cells === 5, '?off=hud2：新元素不显示，旧回响 5 格在');
await old.close();
console.log(errors.length ? '控制台报错：\n' + errors.join('\n') : '控制台：无报错');
console.log(`${pass} 通过 / ${fail} 未通过`);
await b.close();
