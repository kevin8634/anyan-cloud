// 11-28 潮渊钟井首领纯代码生成写实模型：冒烟检查 + 副本内截图（SwiftShader 软件渲染，非实机）
// 构建：node build-web.mjs --dlc=dlc1（不需要任何模型文件）
// node test/cgboss_e2e.mjs [web/index_dlc1.html] [输出目录=dist/cgboss] [--noshot]
//   默认：6 个首领都是代码生成模型（cgboss），每个 ≤ 60000 三角、有骨骼、出手时骨骼确实转动、显示身高不变
//   ?off=cgboss：6 个首领回到原回退外观（不是 cgboss）
//   副本内：进潮渊钟井，拉到第一个首领（戈尔顿）面前截图 → cgboss_ingame.png
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index_dlc1.html'), OUT = resolve(process.argv[3] || 'dist/cgboss'), SHOT = !process.argv.includes('--noshot');
mkdirSync(OUT, { recursive: true });
const IDS = ['wl_gordon', 'wl_sarin', 'wl_virg', 'wl_ferry_death', 'wl_ferry_life', 'wl_morvis'];
const DEMO = { wl_gordon: 'sweep', wl_sarin: 'shriek', wl_virg: 'crack', wl_ferry_death: 'oar', wl_ferry_life: 'mend', wl_morvis: 'bite' };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
const errors = [];
async function open(q) {
  const page = await b.newPage({ viewport: { width: 1280, height: 760 } });
  page.on('console', m => { if (m.type() === 'error' || /代码生成模型失败/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality: 'high' })); localStorage.setItem('darkrock_intro_seen', '1'); } });
  page.setDefaultNavigationTimeout(600000); page.setDefaultTimeout(600000);
  await page.goto(pathToFileURL(HTML).href + '?cg=0&op=0' + (q ? '&' + q : ''));
  await page.waitForFunction(() => window.__game && document.getElementById('start').textContent === '开始冒险', null, { timeout: 600000 });
  await page.evaluate(() => { const g = window.__game; g.startGame('warrior'); g.tutFinish?.(true); });
  await page.waitForTimeout(1500);
  return page;
}
const buildAll = page => page.evaluate(([ids, demo]) => Object.fromEntries(ids.map(id => [id, window.__dlc1.well.build(id, demo[id])])), [IDS, DEMO]);
// ---------- 默认：代码生成模型
const p1 = await open('');
const r1 = await buildAll(p1);
for (const id of IDS) { const r = r1[id];
  console.log(id, JSON.stringify({ mode: r?.mode, tris: r?.tris, bones: r?.bones, worldH: r?.worldH?.toFixed(2), boxH: r?.boxH?.toFixed(2), moved: r?.moved?.toFixed(3) }));
  ok(!!r && r.cg === true && /cgboss/.test(r.mode), `${id} 默认 = 代码生成模型`);
  ok(!!r && r.tris > 3000 && r.tris <= 60000, `${id} 三角面 ${r?.tris} ≤ 60000`);
  ok(!!r && r.bones >= 14 && r.hasAnim, `${id} 有骨架（${r?.bones} 骨）+ 状态机动画器`);
  ok(!!r && r.moved > 0.15, `${id} 打一招（${DEMO[id]}）骨骼转动 ${r?.moved?.toFixed(2)} rad`);
  ok(!!r && Math.abs(r.worldH - r.height) / r.height < 0.02, `${id} 显示身高 ${r?.worldH?.toFixed(2)} m = 原设定 ${r?.height?.toFixed(2)} m`);
  ok(!!r && r.boxH > r.height * 0.75 && r.boxH < r.height * 1.45, `${id} 包围盒高 ${r?.boxH?.toFixed(2)} m 与身高相符`);
}
// ---------- 副本内截图（第一个首领）
if (SHOT) {
  const page = p1;
  await page.evaluate(() => { const g = window.__game; g.progression.level = 40; document.querySelectorAll('.panel').forEach(p => { p.style.display = 'none'; }); g.player.maxHp = g.player.hp = 1e9; g.ensureWild('dlc1_belltower'); g.goMap('dlc1_belltower'); });
  await page.waitForFunction(() => document.getElementById('loading').style.display !== 'flex', null, { timeout: 600000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__game.packDungeon.enter('dlc1_well_dg', 'normal'));
  await page.waitForFunction(() => document.getElementById('loading').style.display !== 'flex', null, { timeout: 600000 }); await page.waitForTimeout(2500);
  const info = await page.evaluate(() => { const g = window.__game, bs = (g.enemies ?? []).filter(e => e.alive && e.pboss); const e = bs.find(x => x.pboss === 'wl_b1') ?? bs[0]; if (!e) return null;
    g.player.maxHp = g.player.hp = 1e9; g.player.pos.set(e.pos.x, 0, e.pos.z + 9); g.camSet?.(16, 0.5); return { key: e.pboss, cg: !!e.rig?.root?.userData?.cgboss || !!e.rig?.root?.getObjectByName?.('cg_scale') }; });
  console.log('副本首领', JSON.stringify(info)); ok(!!info?.cg, '副本内首领实例用的是代码生成模型');
  await page.evaluate(() => { const d = document.createElement('div'); d.textContent = '非实机 · 无头 SwiftShader 软件渲染 · 代码生成首领（默认）'; d.style.cssText = 'position:fixed;right:12px;bottom:8px;z-index:99999;font:14px sans-serif;color:#ffcf8a;text-shadow:0 1px 2px #000;pointer-events:none'; document.body.appendChild(d); });
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(4000); await page.evaluate(() => { const g = window.__game; g.player.hp = g.player.maxHp; }); }
  await page.screenshot({ path: `${OUT}/cgboss_ingame.png`, timeout: 180000 });
}
await p1.close();
// ---------- ?off=cgboss：回旧外观
const p2 = await open('off=cgboss');
const r2 = await p2.evaluate(ids => Object.fromEntries(ids.map(id => [id, window.__dlc1.well.build(id)])), IDS);
for (const id of IDS) ok(!!r2[id] && !r2[id].cg && !/cgboss/.test(r2[id].mode), `?off=cgboss：${id} 回原回退外观（${r2[id]?.mode}）`);
await p2.close(); await b.close();
const errs = errors.filter(e => !/favicon|AudioContext|net::ERR_FILE_NOT_FOUND/.test(e));
if (errs.length) console.log('控制台：\n' + errs.slice(0, 20).join('\n'));
console.log(`cgboss：${pass} 通过 / ${fail} 失败 → ${OUT}`);
process.exit(fail ? 1 : 0);
