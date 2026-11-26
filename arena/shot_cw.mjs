// Castwright 训练场自检 + 截图（非实机：无头 Chromium + SwiftShader 软件渲染，帧率很低，画面只示意）。先 `npm run arena`。
//   node arena/shot_cw.mjs → dist/arena/shot_cw.png（三连斩三段 hitFeel：第三段命中那一刻定帧，左上角列出三段各触发了哪些回调 / 节拍）
//                            dist/arena/shot_cw.json（自检结果）
// 1) 载入内嵌自检数据（arena/cw_selftest 导出包），右键套用 triple_slash，贴近首领右键 → 等第三段触发后定帧截图
// 2) 起 arena/cw_mock_serve.mjs（临时目录副本），训练场 ?cw=1 连上，PUT 旋风斩 45→50 / 半径 4→4.5，量生效时间；再推三连斩时间轴改第一段顿帧，确认下一次施放用新值
import { chromium } from 'playwright-core';
import { resolve, join } from 'path';
import { pathToFileURL } from 'url';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { serve } from './cw_mock_serve.mjs';

const url = pathToFileURL(resolve('dist/arena/节拍训练场.html')).href + '?boss=%E9%93%B8%E9%92%9F%E5%B7%A8%E5%83%8F&diff=normal&bpm=1.74'   // 69 BPM × 1.74 ≈ 120 BPM：自检数据按 previewBpm 120 标拍（0.5 / 1.5 / 2.5 拍 ≈ 原时间轴 0.30 / 0.78 / 1.30 s），特效与打击感对得上;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
const open = async (u) => {
  const page = await b.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', e => errors.push(`[pageerror] ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* */ } });
  await page.goto(u);
  await page.waitForFunction(() => !!window.__arena, null, { timeout: 30000 });
  return page;
};
const res = {};
// ---------------------------------------------------------------- 1 截图
{
  const page = await open(url);
  await page.click('#feel-sample');
  res.loaded = await page.evaluate(() => ({ report: document.getElementById('feel-report').innerText, feelR: window.__arena.P.feelR, segs: window.__arena.table.segments('triple_slash').length, beats: window.__arena.table.beatMarks('triple_slash').map(m => m.at) }));
  console.log('载入', JSON.stringify(res.loaded));
  // 贴近首领、面朝它，开战后右键（重击 = triple_slash 的 hitFeel 段）
  res.shot = await page.evaluate(() => new Promise(done => {
    const A = window.__arena, p = A.player, bo = A.boss;
    let swung = false, t0 = performance.now();
    const loop = () => {
      const dx = bo.pos.x - p.pos.x, dz = bo.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 2.4) { p.pos.x += dx / d * 0.25; p.pos.z += dz / d * 0.25; }
      else if (!swung && A.fight) { swung = true; A.attack(true); t0 = performance.now(); }
      const f = A.cw.fired;
      if (swung && f.length && f[f.length - 1].seg === 2) {
        A.pause = true;
        return done({ fired: f.map(x => ({ seg: x.seg, hooks: [...new Set(x.hooks)], beat: x.beat ?? null, perfect: x.perfect })), ms: performance.now() - t0, slow: A.feel.slow ? A.feel.slow.tag : null, warns: A.cw.warns });
      }
      if (performance.now() - t0 > 60000 && swung) return done({ timeout: true, fired: f });
      requestAnimationFrame(loop);
    };
    loop();
  }));
  console.log('三段', JSON.stringify(res.shot));
  await page.evaluate((fired) => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99;padding:8px 12px;border-radius:6px;background:rgba(0,0,0,.75);color:#ffe9b0;font:600 14px/1.5 sans-serif;pointer-events:none;white-space:pre';
    el.textContent = '非实机截图：无头浏览器 + SwiftShader 软件渲染（画面示意，帧率不代表实机）\n节拍训练场 · Castwright 三连斩（自检数据 arena/cw_selftest，hit 轨 3 段 hitFeel，卡首领拍 ≈120 BPM）· 第 3 段命中定帧\n'
      + fired.map(f => `段 ${f.seg + 1}：${f.hooks.map(h => h.slice(2)).join(' / ')}${f.beat ? '  · ' + f.beat : ''}`).join('\n');
    document.body.appendChild(el);
  }, res.shot.fired ?? []);
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'dist/arena/shot_cw.png' });
  await page.close();
}
// ---------------------------------------------------------------- 2 ?cw=1 热改
{
  const PROJ = mkdtempSync(join(tmpdir(), 'cwarena-'));
  cpSync('arena/cw_selftest', PROJ, { recursive: true });
  const S = serve(PROJ, { log: () => {} });
  const page = await open(url + '&cw=1');
  await page.waitForFunction(() => window.__arena.cw.status === 'open' && window.__arena.table.segments('triple_slash').length === 3, null, { timeout: 30000 });
  const put = async (path, json) => {
    const n = await page.evaluate(() => window.__arena.cw.applied.length);
    const T = Date.now();
    const r = await fetch('http://127.0.0.1:47616/api/file', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, json }) });
    if (!r.ok) throw new Error('PUT ' + r.status);
    await page.waitForFunction(n => window.__arena.cw.applied.length > n, n, { timeout: 5000 });
    return (await page.evaluate(() => window.__arena.cw.applied.at(-1).at)) - T;
  };
  const w = JSON.parse(readFileSync(join(PROJ, 'abilities/whirlwind.json'), 'utf8'));
  const base0 = await page.evaluate(() => { const a = window.__arena.table.ability('whirlwind'); return { damage: a.stats.damage.value, radius: a.stats.radius }; });
  w.stats.damage.value = 50; w.stats.radius = 4.5;
  const ms1 = await put('abilities/whirlwind.json', w);
  const after = await page.evaluate(() => { const a = window.__arena.table.ability('whirlwind'); return { damage: a.stats.damage.value, radius: a.stats.radius }; });
  const tl = JSON.parse(readFileSync(join(PROJ, 'timelines/triple_slash.json'), 'utf8'));
  tl.tracks.find(t => t.kind === 'hit').clips[0].params.hitStop.attacker = 0.11;
  const ms2 = await put('timelines/triple_slash.json', tl);
  const seg0 = await page.evaluate(() => window.__arena.table.segments('triple_slash')[0].feel.hitStop.attacker);
  res.hot = { before: base0, after, whirlwindMs: ms1, timelineMs: ms2, seg0HitStopAfter: seg0, acks: S.acks.map(a => a.ok) };
  console.log('热改', JSON.stringify(res.hot));
  await page.close(); S.close();
}
res.errors = errors;
writeFileSync('dist/arena/shot_cw.json', JSON.stringify(res, null, 2));
console.log(errors.length ? errors.slice(0, 8).join('\n') : '无页面错误');
await b.close();
process.exit(0);
