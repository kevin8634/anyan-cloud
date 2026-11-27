// 11-27 新 HUD「hud2」无头截图 + 冒烟检查（SwiftShader 软件渲染，非实机）
// node test/hud2_e2e.mjs [web/index.html] [输出目录=dist/hud2] [off=…]
//   → hud2_explore.png（探索：罗盘条 / 左下细条 / 右下菱形格 / 任务追踪 / 交互提示 / 拾取细条）
//   → hud2_boss.png（首领战：顶部首领条 + 节拍时间轴 + 钟 V 满层发光）
//   第三个参数给 off=hud2 时截旧 HUD 对照（文件名前缀 old_）
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index.html'), OUT = resolve(process.argv[3] || 'dist/hud2');
const off = (process.argv[4] || '').replace(/^off=/, ''), pre = off.split(',').includes('hud2') ? 'old_' : '';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('crash', () => console.log('页面崩溃'));
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('darkrock_intro_seen', '1'); } });
page.setDefaultNavigationTimeout(240000);
await page.goto(pathToFileURL(HTML).href + (off ? `?off=${off}` : ''));
await page.waitForFunction(() => window.__game && document.getElementById('start').textContent === '开始冒险', null, { timeout: 300000 });
const wait = ms => page.waitForTimeout(ms);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
await page.evaluate(() => { const g = window.__game; g.startGame('warrior'); g.tutFinish?.(); });
await wait(2500);
// ---------- 探索 ----------
await page.evaluate(() => { const g = window.__game; g.progression.addXp(60000); g.player.maxHp = 5000; g.player.hp = 3800;
  g.player.status.add({ key: 'h2a', kind: 'reflect', remaining: 25, percent: 0.2, source: null });
  g.player.status.addShield('h2s', 300, 30, 300, null);
  g.inventory.addStack('potion_s', 5); });
await wait(2500);
await page.evaluate(() => document.querySelectorAll('.panel').forEach(p => { if (getComputedStyle(p).display !== 'none') p.querySelector('.x')?.click(); }));
await wait(600);
// 走到营地商人旁（出现交互提示），镜头朝远处
await page.evaluate(() => { const g = window.__game; g.player.pos.set(1, 0, 10.5); g.camYawSet(Math.PI); });
await wait(1500);
// 升级教学弹窗（25 级第 4 技能槽等）会在升级后排队弹出：截图前再关一次面板，并等升级光效散掉
await page.evaluate(() => document.querySelectorAll('.panel').forEach(p => { if (getComputedStyle(p).display !== 'none') p.querySelector('.x')?.click(); }));
await wait(2500);
await page.evaluate(() => { const g = window.__game; g.toast('获得 [传说 · 沉钟长剑]', '#ff9a30'); });
await wait(700);
await page.screenshot({ path: `${OUT}/${pre}hud2_explore.png`, timeout: 120000 });
const ex = await page.evaluate(() => { const vis = id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
  return { hud2: document.documentElement.classList.contains('hud2'), compass: vis('h2-compass'), minimap: vis('minimap'), exp: vis('h2-exp'), xpbar: vis('xpbar'), bell: vis('h2-bell'), basic: vis('sk-basic'), interact: document.getElementById('interact').innerHTML, slot8: vis('sk-slot8') }; });
console.log('探索：', JSON.stringify(ex));
if (pre) ok(!ex.hud2 && ex.xpbar && !ex.exp, '?off=hud2：旧 HUD（旧经验条在、新经验线不在）');
else { ok(ex.hud2 && ex.exp && !ex.xpbar && !ex.basic, 'hud2：新经验线、普攻格不占位'); ok(/<kbd>E<\/kbd>/.test(ex.interact) || ex.interact === '', `交互提示：${ex.interact}`); }
// ---------- 首领战（腐沼神殿首领） ----------
await page.evaluate(() => { const g = window.__game; g.quests.load({ active: {}, done: ['q_wolves', 'q_fangs', 'q_mine_news', 'q_mine'] }); g.enterDungeon('rotting_temple'); g.player.pos.set(-400, 0, 2); g.camYawSet(0); });
await wait(1800);
await page.evaluate(() => { const g = window.__game; g.enemies.filter(e => e.z === 'dungeon' && !e.isBoss).forEach(e => g.dungeonRun.onUnitDeath(e.uid) || (e.hp = 0)); });
await wait(300);
await page.evaluate(() => { const g = window.__game; g.player.maxHp = 99999; g.player.hp = 99999; g.player.pos.set(-400, 0, -90); g.camYawSet(0); });
await wait(3500);
const fightOn = await page.waitForFunction(() => !!window.__bellbeat?.fight, null, { timeout: 20000 }).then(() => true).catch(() => false);
await page.evaluate(() => { const f = window.__bellbeat?.fight; if (f) f.echo = 5; const g = window.__game; if (g.boss) g.boss.hp = Math.round(g.boss.maxHp * 0.62); });
// 截在下一个判定拍前（时间轴上有将到的出招图标）
const poke = setInterval(() => page.evaluate(() => { const g = window.__game; if (g.boss?.alive) { g.target = g.boss; g.tryCast('basic'); } }).catch(() => {}), 700);
// 软件渲染 1 帧 / 秒左右、首领还会撤拍：截完图再数一次「看得见的」将到图标，没有就重等重截（最多 4 次）
const visIcons = () => page.evaluate(() => [...document.querySelectorAll('#bell-hud .bh-m.h2ic:not(.dim)')].filter(m => m.style.display !== 'none' && parseFloat(m.style.left) > 50).length);
let shotIcons = 0;
for (let i = 0; i < 4 && !shotIcons; i++) {
  await page.waitForFunction(() => !window.__bellbeat?.fight || [...document.querySelectorAll('#bell-hud .bh-m:not(.dim)')].some(m => m.style.display !== 'none' && parseFloat(m.style.left) > 58), null, { timeout: 120000, polling: 30 }).catch(() => console.log('  （没等到将到的出招图标）'));
  await page.screenshot({ path: `${OUT}/${pre}hud2_boss.png`, timeout: 120000 });
  shotIcons = await visIcons();
}
clearInterval(poke);
const bo = await page.evaluate(() => { const r = id => { const e = document.getElementById(id); if (!e || getComputedStyle(e).display === 'none') return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), cx: Math.round(q.left + q.width / 2) }; };
  return { fight: !!window.__bellbeat?.fight, boss: r('boss-frame'), beat: r('bell-hud'), bellFull: document.getElementById('h2-bell')?.classList.contains('full') ?? null, marks: document.querySelectorAll('#bell-hud .bh-m').length, icons: document.querySelectorAll('#bell-hud .bh-m.h2ic:not(.dim)').length }; });
console.log('首领战：', JSON.stringify({ ...bo, shotIcons }));
ok(bo.fight, `钟鸣首领战开始${fightOn ? '' : '（20 秒内未开，截图前已开）'}`);
ok(pre || shotIcons > 0, `截图时节拍轴判定线右侧有将到的首领出招图标 ${shotIcons} 个`);
if (!pre) { ok(!!bo.boss && bo.boss.top < 120, '首领条在顶部'); ok(!!bo.beat && !!bo.boss && bo.beat.top >= bo.boss.bottom - 4 && bo.beat.top < bo.boss.bottom + 40, '节拍轴紧贴首领条下方'); ok(bo.bellFull === true, '回响满 5 层：钟 V 发光'); }
console.log(errors.length ? `控制台报错 ${errors.length}：\n${[...new Set(errors)].slice(0, 8).join('\n')}` : '控制台：无报错');
console.log(`${pass} 通过 / ${fail} 未通过`);
await b.close();
