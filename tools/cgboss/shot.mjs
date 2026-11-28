// 钟井首领代码生成模型：独立预览页无头截图（非实机，SwiftShader）
// node tools/cgboss/shot.mjs [输出目录=dist/cgboss] [首领 id,…]
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { pathToFileURL } from 'url';
const OUT = resolve(process.argv[2] || 'dist/cgboss'), only = process.argv[3] ? process.argv[3].split(',') : null;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const page = await b.newPage({ viewport: { width: 1680, height: 760 } }); page.setDefaultTimeout(240000);
const errs = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); }); page.on('pageerror', e => errs.push('pageerror ' + e.message));
await page.goto(pathToFileURL(`${OUT}/preview.html`).href); await page.waitForFunction(() => document.title === 'cgboss preview ready');
const ids = only ?? await page.evaluate(() => window.__cg.ids), res = {};
for (const id of ids) {
  await page.setViewportSize({ width: 1680, height: 760 }); const v = await page.evaluate(id => window.__cg.views(id), id);
  await page.screenshot({ path: `${OUT}/${id}_三视图.png`, clip: { x: 0, y: 0, width: 1680, height: 760 } });
  await page.setViewportSize({ width: 1520, height: 760 }); const a = await page.evaluate(id => window.__cg.action(id), id);
  await page.screenshot({ path: `${OUT}/${id}_待机与出手.png`, clip: { x: 0, y: 0, width: 1520, height: 760 } });
  res[id] = { ...v, ...a }; console.log(id, JSON.stringify(res[id]));
}
if (errs.length) console.log('控制台：\n' + errs.slice(0, 20).join('\n'));
await b.close();
