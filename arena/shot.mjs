// 无头浏览器自检（非实机）：打开 dist/arena/节拍训练场.html，自动打一段（对着判定拍翻滚 / 重击 → 回响满 → 钟鸣爆发），截 1 张图，收集控制台报错
//   node arena/shot.mjs [--boss=铸钟巨像] → dist/arena/shot_cue.png（判定拍前 1~2 拍：金环收缩中、时间轴判定拍亮起）
//   11-25 第三轮：只判定出招拍（空拍不判定），自动打法改为对着判定拍（nearestCue）出手
//   11-26 近战软拍：时间轴软拍钟铃 / 软拍重击不加伤 / 勾选框关掉后消失
//   11-26 合并后：Castwright 判定段 tolerance 乘判定窗口（tight / loose / 勾选框关）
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
// 对着判定拍出手：页面内每帧看离最近判定拍的误差，进 ±25ms 就重击 + 翻滚（重击冷却 2 秒），并保持贴身
// 截图在页面里等时机：先挂一个轮询，到点由 node 侧截
const shotP = (async () => { await page.waitForFunction(() => !!window.__shotAt, null, { timeout: 60000, polling: 16 }); await page.screenshot({ path: 'dist/arena/shot_cue.png' }); return page.evaluate(() => window.__shotAt); })().catch(e => ({ err: String(e) }));
const res = await page.evaluate(() => new Promise(done => {
  const A = window.__arena; const t0 = performance.now();
  const loop = () => {
    const f = A.fight, c = A.clock, p = A.player, bo = A.boss;
    const dx = bo.pos.x - p.pos.x, dz = bo.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 3.5) { p.pos.x += dx / d * 0.15; p.pos.z += dz / d * 0.15; }
    if (f) {
      const n = A.BELL.cueonly ? c.nearestCue(c.t) : c.nearest(c.t);
      if (n && Math.abs(n.delta) < 0.025) { A.attack(true); A.roll(); }
      // 截图时机：下一个判定拍在 1~2 拍之后（金环正在收缩、时间轴那只钟铃亮起），只截一次
      const nc = c.nextCue(c.t + 0.01);
      if (!window.__shotAt && nc && nc.time - c.t > c.period * 1.2 && nc.time - c.t < c.period * 1.8 && f.stats.perfect >= 1) window.__shotAt = { dt: nc.time - c.t, period: c.period, stats: { ...f.stats }, win: f.windowMs };
      if (f.burstReady && window.__shotAt) { A.burst(); return done({ ok: true, sec: (performance.now() - t0) / 1000, stats: { ...f.stats }, echo: f.echo, hp: bo.hp, max: bo.maxHp }); }
    }
    if (performance.now() - t0 > 60000) return done({ ok: false, stats: f && { ...f.stats } });
    requestAnimationFrame(loop);
  };
  loop();
}));
console.log('自动打法：', JSON.stringify(res));
console.log('截图 dist/arena/shot_cue.png：', JSON.stringify(await shotP));
await page.click('#feel-sample');
await page.waitForTimeout(300);
// 完美窗口滑条：拉到 150 再换难度（应回到难度默认）
const win = await page.evaluate(() => { const el = document.getElementById('win'); const a = [document.getElementById('win-v').textContent]; el.value = '150'; el.dispatchEvent(new Event('input')); a.push(document.getElementById('win-v').textContent); return a; });
await page.waitForTimeout(150);
win.push('fight.windowMs=' + await page.evaluate(() => window.__arena.fight?.windowMs));
win.push(...await page.evaluate(() => { const a = []; const d = document.getElementById('diff'); d.value = 'heroic'; d.dispatchEvent(new Event('change')); a.push(document.getElementById('win-v').textContent, [...d.options].map(o => o.textContent).join(' / ')); return a; }));
console.log('完美窗口滑条：', JSON.stringify(win));
const info = await page.evaluate(() => ({ title: document.title, report: document.getElementById('feel-report').innerText, view: document.getElementById('feel-view').innerText, stats: document.getElementById('stats').innerText, bosses: window.__arena.BOSSES.length }));
console.log(JSON.stringify(info, null, 1));
// 格式不认识的 JSON：不崩、提示缺什么
const bad = await page.evaluate(() => { window.__arena.loadFeel('{"foo":1,"list":[{"hitstop":0.1}]}', 'bad.json'); const a = document.getElementById('feel-report').innerText; window.__arena.loadFeel('not json', 'broken.json'); return a + '\n---\n' + document.getElementById('feel-report').innerText; });
console.log('坏 JSON 提示：\n' + bad);
// 11-26 右键重击冷却 HUD：按下右键后立刻不是「就绪」，冷却走完才回到「就绪」；翻滚中按右键出不了手，HUD 也不写「就绪」
const hcd = await page.evaluate(() => new Promise(done => { const A = window.__arena; A.start(); const out = [];
  const p = A.player, bo = A.boss; p.pos.x = bo.pos.x; p.pos.z = bo.pos.z + 2;
  A.attack(true); out.push(['按下后', A.heavyCd.toFixed(2), A.cdText()]);
  let k = 0;
  const poll = () => {   // 冷却按游戏时间走（无头浏览器帧率低，按帧轮询而不是按秒等）
    if (k++ === 3) out.push(['冷却中', A.heavyCd.toFixed(2), A.cdText()]);
    if (A.heavyCd > 0 && k < 400) return setTimeout(poll, 100);
    setTimeout(() => { out.push(['冷却后', A.heavyCd.toFixed(2), A.cdText()]); A.roll(); out.push(['翻滚中', A.heavyCd.toFixed(2), A.cdText()]);
      const bad = out.filter(([key, , txt]) => (key !== '冷却后') === txt.includes('重击 就绪'));
      done({ out, ok: !bad.length }); }, 150);
  };
  poll(); }));
console.log('重击冷却 HUD：', JSON.stringify(hcd));
// 11-26 近战对拍 / 判定拍覆盖率一行
console.log('判定拍覆盖：', await page.evaluate(() => [...document.querySelectorAll('#stats div, #stats tr, #stats p')].map(e => e.innerText).find(t => t.includes('判定拍覆盖')) ?? document.getElementById('stats').innerText.split('\n').find(t => t.includes('判定拍覆盖'))));
// 11-26 近战软拍（?off=bellmeleesoft）：贴身等近战登记软拍，时间轴出现 .bh-m.soft；软拍上重击不判定（empty）；取消勾选后软拍钟铃消失
const soft = await page.evaluate(() => new Promise(done => { const A = window.__arena; A.start(); const p = A.player, bo = A.boss; let k = 0, seen = 0, heavy = null;
  const poll = () => { p.pos.x = bo.pos.x; p.pos.z = bo.pos.z + 1.5; const c = A.clock, n = document.querySelectorAll('#bell-hud .bh-m.soft').length; seen = Math.max(seen, n);
    if (c && A.fight && heavy === null) { const q = c.nearestCue(c.t); if (q && q.soft && Math.abs(q.delta) < 0.03) { heavy = A.fight.heavyDamageMul(); } }
    if ((seen && heavy !== null) || k++ > 300) { const box = document.getElementById('meleesoft'); box.click(); setTimeout(() => { const off = document.querySelectorAll('#bell-hud .bh-m.soft').length; box.click(); done({ softMarks: seen, heavyMulOnSoft: heavy, afterOff: off, checkbox: box.checked }); }, 120); return; }
    setTimeout(poll, 50); };
  poll(); }));
console.log('近战软拍：', JSON.stringify(soft), soft.softMarks > 0 && soft.heavyMulOnSoft === 1 && soft.afterOff === 0 ? 'OK' : '未通过');
// 11-26 合并后 Castwright tolerance（?off=cwtol）：三连斩判定段改 tight / loose → 面板判定窗口 ×0.75 / ×1.25；取消「tolerance 乘窗口」→ 回到难度窗口
const tol = await page.evaluate(() => { const A = window.__arena; document.getElementById('feel-sample').click(); A.start();
  const base = A.fight?.windowMs ?? A.P.winMs ?? (A.P.diff === 'normal' ? 300 : 200), src = JSON.stringify(A.table.bundle), out = { base };
  for (const t of ['tight', 'loose']) { const b = JSON.parse(src); for (const s of b.vfx.hitFeel.abilities.triple_slash) if (s.beat?.judge) s.beat.tolerance = t; A.loadFeel(b, `tol-${t}`); A.P.feelR = 'triple_slash'; A.feelView(); out[t] = (document.getElementById('feel-view').innerText.match(/判定窗口 (\d+)ms/) ?? [])[1]; }
  document.getElementById('cw-tol').click(); out.off = (document.getElementById('feel-view').innerText.match(/判定窗口 (\d+)ms/) ?? [])[1]; document.getElementById('cw-tol')?.click();
  document.getElementById('feel-sample').click(); return out; });
console.log('Castwright tolerance：', JSON.stringify(tol), +tol.tight === Math.round(tol.base * 0.75) && +tol.loose === Math.round(tol.base * 1.25) && +tol.off === tol.base ? 'OK' : '未通过');
// 44 条首领逐个切换，各跑 0.3 秒，确认不报错
const all = await page.evaluate(() => new Promise(done => { const A = window.__arena, ks = A.BOSSES.slice(); const go = () => { const k = ks.shift(); if (!k) return done('ok'); A.P.bossKey = k; A.start(); A.attack(false); setTimeout(go, 300); }; go(); }));
console.log('44 首领切换：', all);
console.log(errors.length ? '控制台报错 / 警告：\n' + errors.join('\n') : '控制台：无报错 / 警告');
await b.close();
