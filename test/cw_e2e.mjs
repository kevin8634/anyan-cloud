// Castwright 联调自检（非实机：无头 Chromium + SwiftShader 软件渲染）。先 `node build-web.mjs --cw`。
//   node test/cw_e2e.mjs [截图目录]
// 1) 把 arena/cw_selftest 复制到临时目录，起 arena/cw_mock_serve.mjs（ws 47615 / http 47616，只听 127.0.0.1）
// 2) 打开 web/index_cw.html?cw=1，进战士，等同步导出包；在狼群里放旋风斩，看 Castwright 打击感回调是否触发
// 3) M1：走编辑器同款接口 PUT /api/file 把旋风斩伤害 45→50、半径 4→4.5，量「PUT 发出 → 游戏改完」的时间（要求 < 1 秒），核对游戏技能定义与技能栏预览
// 4) 推一份三段 hitFeel 的旋风斩时间轴（三连斩的 hit 轨），再放一次，核对 9 个回调都走到
// 5) 同一产物不带 ?cw=1：不建 __cw、不连接
import { chromium } from 'playwright-core';
import { resolve, join } from 'path';
import { pathToFileURL } from 'url';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { serve } from '../arena/cw_mock_serve.mjs';

const OUT = process.argv[2] ?? '/tmp/cw_e2e';
mkdirSync(OUT, { recursive: true });
const PROJ = mkdtempSync(join(tmpdir(), 'cwproj-'));
cpSync('arena/cw_selftest', PROJ, { recursive: true });
const S = serve(PROJ, { log: s => console.log('  [serve] ' + s.slice(0, 160)) });
const HTTP = 'http://127.0.0.1:47616';
const t0 = Date.now(); const el = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const page = await b.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
page.on('console', m => { const t = m.text(); if (t.startsWith('[castwright]')) console.log('  ' + t.slice(0, 200)); else if (m.type() === 'error') errors.push(t.slice(0, 300)); });
await page.addInitScript(() => { if (!sessionStorage.getItem('__i')) { sessionStorage.setItem('__i', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality: 'low', showFps: true })); } });
page.setDefaultNavigationTimeout(600000); page.setDefaultTimeout(600000);
await page.goto(pathToFileURL(resolve('web/index_cw.html')).href + '?cw=1');
await page.waitForFunction(() => window.__game && document.getElementById('start')?.textContent === '开始冒险', null, { timeout: 600000 });
console.log(el(), '页面就绪');
await page.evaluate(() => window.__game.startGame('warrior'));
await page.waitForTimeout(1500);
await page.evaluate(() => window.__game.tutFinish?.(true));
await page.waitForFunction(() => window.__cw && window.__cw.status === 'open' && window.__cw.bundleAt > 0, null, { timeout: 120000 });
console.log(el(), '已连上 mock serve 并同步导出包');
const closeAll = () => page.evaluate(() => { for (let k = 0; k < 3; k++) { [...document.querySelectorAll('button')].filter(x => x.offsetParent && /知道了|关闭|确定/.test(x.textContent)).forEach(x => x.click()); } document.querySelectorAll('.panel').forEach(p => { p.style.display = 'none'; }); });
await closeAll(); await page.waitForTimeout(400); await closeAll();
const setup = () => page.evaluate(() => {
  const g = window.__game; g.player.maxHp = 1e6; g.player.hp = 1e6;
  const w = g.enemies.filter(e => e.alive && e.z === 'world' && !e.isBoss && !e.isDummy).slice(0, 5);
  if (!w.length) return 'no enemies';
  const c = w[0].pos.clone(); g.player.pos.set(c.x - 1.5, g.player.pos.y, c.z);
  w.forEach((e, i) => { e.maxHp = e.hp = 1e7; e.pos.set(c.x - 1.5 + Math.cos(i * 1.26) * 2.6, e.pos.y, c.z + Math.sin(i * 1.26) * 2.6); e.brain && (e.brain.state = 'idle'); });
  g.target = w[0]; return 'ok ' + w.length + ' ' + w[0].kind;
});
console.log('场地', await setup());
const cast = () => page.evaluate(() => { const g = window.__game; g.loadout.resetCooldown?.('skill2'); g.player.mp = 999; if (g.player.res) g.player.res = 999; g.tryCast('skill2'); return window.__cw.casts; });
const stat = () => page.evaluate(() => { const g = window.__game, d = g.cls.skills.whirlwind, p = g.loadout.preview('skill2', { now: 0, casterHpPercent: 1, targetEffects: [] }); return { base: { damage: d.stats.damage, radius: d.stats.radius, name: d.name }, resolved: { damage: +p.stats.damage.toFixed(2), radius: +p.stats.radius.toFixed(2), name: p.displayName } }; });

// 2 打击感
const n0 = await page.evaluate(() => window.__cw.feel.fired.length);
console.log('施放次数', await cast());
await page.waitForFunction(n => window.__cw.feel.fired.length > n, n0, { timeout: 60000 }).catch(() => {});
const f1 = await page.evaluate(n => window.__cw.feel.fired.slice(n), n0);
console.log('旋风斩打击感', JSON.stringify(f1));
await page.waitForTimeout(800);

// 3 M1 热改
const before = await stat(); console.log('改前', JSON.stringify(before));
const file = 'abilities/whirlwind.json'; const lat = [];
const put = async (path, json) => {
  const n = await page.evaluate(() => window.__cw.applied.length);
  const T = Date.now();
  const r = await fetch(HTTP + '/api/file', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, json }) });
  if (!r.ok) throw new Error('PUT ' + r.status);
  await page.waitForFunction(n => window.__cw.applied.length > n, n, { timeout: 5000 });
  const a = await page.evaluate(() => window.__cw.applied.at(-1));
  return { ms: a.at - T, recvMs: a.recvAt - T, applyMs: a.ms, changed: a.changed };
};
for (const [d, r] of [[47, 4.2], [45, 4], [49, 4.4], [45, 4], [50, 4.5]]) {
  const j = JSON.parse(readFileSync(join(PROJ, file), 'utf8')); j.stats.damage.value = d; j.stats.radius = r;
  lat.push({ dmg: d, r, ...(await put(file, j)) }); await page.waitForTimeout(300);
}
const after = await stat(); console.log('改后', JSON.stringify(after));
for (const l of lat) console.log('  延迟', JSON.stringify(l));
await setup(); await page.waitForTimeout(500); await cast(); await page.waitForTimeout(260);
await page.screenshot({ path: `${OUT}/cw_whirlwind_after.png` });

// 4 三段 hitFeel 时间轴推到旋风斩，核对 9 个回调
const ts = JSON.parse(readFileSync(join(PROJ, 'timelines/triple_slash.json'), 'utf8'));
const wt = JSON.parse(readFileSync(join(PROJ, 'timelines/whirlwind.json'), 'utf8'));
wt.tracks = wt.tracks.filter(t => t.kind !== 'hit').concat(ts.tracks.filter(t => t.kind === 'hit'));
const pt = await put('timelines/whirlwind.json', wt); console.log('  时间轴 patch', JSON.stringify(pt));
await page.waitForTimeout(800); await setup(); await page.waitForTimeout(300);
const n1 = await page.evaluate(() => window.__cw.feel.fired.length);
await cast();
await page.waitForFunction(n => window.__cw.feel.fired.length >= n + 3, n1, { timeout: 60000 }).catch(() => {});
const f2 = await page.evaluate(n => window.__cw.feel.fired.slice(n), n1);
const hooks = [...new Set(f2.flatMap(f => f.hooks))].sort();
console.log('三段打击感', JSON.stringify(f2));
const res = { before, after, latency: lat, timelinePatch: pt, feel1: f1, feel3: f2, hooks, warns: await page.evaluate(() => window.__cw.feel.warn), cwErrors: await page.evaluate(() => window.__cw.errors), acks: S.acks.slice(-8), errors };
// 5 开关关（先关掉第一页，软件渲染下两页一起跑太慢）
writeFileSync(`${OUT}/result.json`, JSON.stringify(res, null, 2));
await page.close();
const p2 = await b.newPage({ viewport: { width: 640, height: 360 } }); p2.setDefaultTimeout(600000); p2.setDefaultNavigationTimeout(600000);
await p2.goto(pathToFileURL(resolve('web/index_cw.html')).href);
await p2.waitForFunction(() => window.__game && document.getElementById('start')?.textContent === '开始冒险', null, { timeout: 600000 });
res.noCwFlag = await p2.evaluate(() => typeof window.__cw);
writeFileSync(`${OUT}/result.json`, JSON.stringify(res, null, 2));
console.log('9 个回调', hooks.length, hooks.join(','), '| 不带 ?cw=1：__cw =', res.noCwFlag);
console.log(errors.length ? '页面错误：\n' + errors.slice(0, 8).join('\n') : '无页面错误');
await b.close(); S.close();
process.exit(0);
