// 合并后（wip/bellbeat + wip/castwright）训练场截图：非实机（无头 Chromium + SwiftShader 软件渲染）
//   node arena/shot_merge.mjs [--boss=铸钟巨像] [--tol=tight|normal|loose] → dist/arena/shot_merge.png
//   同一条拍轴上同时出现：近战软拍（小、淡钟铃）、机制拍（金色钟铃）、Castwright 三连斩的 hitFeel 段（青菱形，判定段金框）
//   自检数据 = arena/cw_selftest（「自检数据」按钮同一份）；--tol 只改三连斩判定段的 tolerance（缺省 tight，让面板上的窗口倍率看得出来）
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { pathToFileURL } from 'url';
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const boss = arg('boss', '铸钟巨像'), tol = arg('tol', 'tight');
const url = pathToFileURL(resolve('dist/arena/节拍训练场.html')).href + `?boss=${encodeURIComponent(boss)}&diff=normal&bpm=1`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const page = await b.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
page.on('pageerror', e => errors.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForFunction(() => !!window.__arena, null, { timeout: 15000 });
const res = await page.evaluate(tol => new Promise(done => {
  const A = window.__arena;
  try { localStorage.removeItem('arena_skillfeel'); } catch { /* */ }
  document.getElementById('feel-sample').click();
  const bd = JSON.parse(JSON.stringify(A.table.bundle));
  for (const s of bd.vfx.hitFeel.abilities.triple_slash) if (s.beat?.judge) s.beat.tolerance = tol;
  A.loadFeel(bd, `自检数据（三连斩判定段 tolerance=${tol}）`); A.P.feelR = 'triple_slash'; A.feelView();
  A.start();
  const p = A.player, bo = A.boss, t0 = performance.now();
  const vis = sel => [...document.querySelectorAll(sel)].filter(e => e.style.display !== 'none').length;
  let casted = 0;
  const loop = () => {
    p.pos.x = bo.pos.x; p.pos.z = bo.pos.z + 1.6;   // 贴身：首领近战会登记软拍
    if (performance.now() - t0 < 800) A.attack(false);   // 开打
    const soft = vis('#bell-hud .bh-m.soft'), mech = vis('#bell-hud .bh-m.ac:not(.soft):not(.dim)'), cwj = vis('#bell-hud .bh-cw.judge'), cwn = vis('#bell-hud .bh-cw');
    if (!casted && soft && mech && A.heavyCd <= 0) { A.attack(true); casted = performance.now(); }
    if (casted && cwj && soft && mech && performance.now() - casted > 60) {
      A.pause = true;
      return done({ ok: true, soft, mech, cw: cwn, cwJudge: cwj, sec: (performance.now() - t0) / 1000, win: A.fight.windowMs, view: document.getElementById('feel-view').innerText.split('\n')[1] });
    }
    if (casted && performance.now() - casted > 1500) casted = 0;   // 这一下没赶上（机制拍已过）→ 等下一次
    if (performance.now() - t0 > 90000) return done({ ok: false, soft, mech, cw: cwn });
    requestAnimationFrame(loop);
  };
  loop();
}), tol);
// 标注（DOM 叠加，不改训练场本身）
await page.evaluate(r => {
  const box = (html, css) => { const d = document.createElement('div'); d.innerHTML = html; d.style.cssText = 'position:fixed;z-index:99;pointer-events:none;font:13px/1.45 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.72);border:1px solid rgba(255,255,255,.25);border-radius:6px;padding:6px 10px;' + css; document.body.appendChild(d); return d; };
  box('<b style="color:#ff8080">非实机截图</b>：无头 Chromium + SwiftShader 软件渲染，训练场程序几何；合并后 wip/bellbeat + wip/castwright', 'left:12px;top:12px');
  const track = document.getElementById('bh-track').getBoundingClientRect();
  const legend = `拍轴图例：<span style="color:#d8c080">● 小淡钟铃 = 近战软拍</span>（只有翻滚能判完美）· <span style="color:#ffd060">● 金色钟铃 = 机制拍</span>（翻滚 / 重击都判）· <span style="color:#7fe0ff">◆ 青菱形 = Castwright hitFeel 段</span>，<span style="outline:2px solid #ffd060;color:#7fe0ff">◆</span> 金框 = 判定段（重击类判定：软拍上 = 空拍）<br>${r.view ?? ''}`;
  box(legend, `left:${Math.max(8, track.left - 120)}px;bottom:${innerHeight - track.top + 64}px;max-width:${Math.max(640, track.width + 240)}px`);   // 放在拍轴上方（拍轴贴着画面底部）
  // 拍轴上每类标记各标一个箭头
  const tag = (sel, text, color, dy) => { const e = [...document.querySelectorAll(sel)].find(x => x.style.display !== 'none'); if (!e) return; const q = e.getBoundingClientRect(); box(text, `left:${q.left + q.width / 2 - 30}px;top:${q.top + dy}px;padding:2px 6px;font-size:12px;color:${color};border-color:${color}`); };
  tag('#bell-hud .bh-m.soft', '软拍', '#d8c080', -34);
  tag('#bell-hud .bh-m.ac:not(.soft):not(.dim)', '机制拍', '#ffd060', -34);
  tag('#bell-hud .bh-cw.judge', 'CW 判定段', '#7fe0ff', 18);
}, res);
await page.waitForTimeout(100);
await page.screenshot({ path: 'dist/arena/shot_merge.png' });
console.log('合并截图 dist/arena/shot_merge.png：', JSON.stringify(res));
console.log(errors.length ? '页面报错：\n' + errors.join('\n') : '无页面报错');
await b.close();
