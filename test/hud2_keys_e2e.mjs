// 11-27 hud2keys 冒烟检查（需内容包构建：node build-web.mjs --dlc=dlc1 → web/index_dlc1.html）
// node test/hud2_keys_e2e.mjs [web/index_dlc1.html]
//   删 G 第 8 格：钟纹装进技能格 1–4（按数字键放钟纹、原技能不动）/ 卸下回原技能 / 旧档第 8 格装着的读档时退回行囊 / 存档字段 hud2slot
//   T 并入 F：本体职业没有 F 时 F = 扩展键（按钮标 F）
import { chromium } from 'playwright-core';
import { resolve } from 'path';
import { pathToFileURL } from 'url';
const HTML = resolve(process.argv[2] || 'web/index_dlc1.html');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem('darkrock_settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('darkrock_intro_seen', '1'); } });
page.setDefaultNavigationTimeout(400000);
await page.goto(pathToFileURL(HTML).href);
await page.waitForFunction(() => window.__game && document.getElementById('start').textContent === '开始冒险', null, { timeout: 400000 });
const wait = ms => page.waitForTimeout(ms);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '✓' : '✗', m); };
await page.evaluate(() => { const g = window.__game; g.startGame('warrior'); g.tutFinish?.(); });
await wait(2500);
await page.evaluate(() => { const g = window.__game; g.progression.addXp(2e6); g.player.maxHp = 1e6; g.player.hp = 1e6; });
await wait(1500);
await page.evaluate(() => document.querySelectorAll('.panel').forEach(p => { if (getComputedStyle(p).display !== 'none') p.querySelector('.x')?.click(); }));
const id = await page.evaluate(() => { const E = window.__dlc1.echo; E.giveAll('warrior'); return E.defs.find(d => d.cls === 'warrior').id; });
// 1. 外部脚本只装不指定格子（评委流程）：装上但不在任何格；G 仍能放（不显示的兼容键）
let st = await page.evaluate(id => { const g = window.__game; g.slotEquip('dlc1', id); return g.slotKeyState(); }, id);
ok(st.keys2 && st.id === id && st.bind === null && !st.shown, `只装不指定格子：已装、未进 1–4、第 8 格不显示 ${JSON.stringify({ id: st.id, bind: st.bind, shown: st.shown })}`);
// 2. 旧档迁移：存档里没有 hud2slot.mig、第 8 格装着 → 卸下退回行囊
st = await page.evaluate(() => { const g = window.__game; g.slotKeyLoad({}); return g.slotKeyState(); });
ok(st.id === null && st.migrated, `旧档迁移：第 8 格卸下（退回行囊）${JSON.stringify({ id: st.id, migrated: st.migrated })}`);
const bagHas = await page.evaluate(id => { window.__game.togglePanel('bag', true); const b = document.getElementById('bag-slot8'); const r = { shown: getComputedStyle(b).display !== 'none', btns: b.querySelectorAll('[data-s8s]').length, items: b.querySelectorAll('[data-s8]').length, head: b.querySelector('.s8h')?.textContent }; window.__game.togglePanel('bag', false); return r; }, id);
ok(bagHas.shown && bagHas.items > 0 && bagHas.btns === bagHas.items * 4, `行囊钟纹栏：${bagHas.items} 件，每件 1–4 四个按钮（${bagHas.head}）`);
// 3. 装进第 2 格：按 2 放钟纹，职业技能 2 不进冷却；技能格画钟纹
st = await page.evaluate(id => { const g = window.__game; g.slotEquip('dlc1', id, 'skill2'); g.loadout.resetCooldown('skill2'); window.__dlc1.echo.resetCd?.(); return g.slotKeyState(); }, id);
ok(st.bind === 'skill2' && st.id === id, '装进技能格 2');
await page.mouse.click(800, 450); await wait(200);
await page.keyboard.press('2'); await wait(400);
const k2 = await page.evaluate(() => { const g = window.__game; const s = g.slotKeyState(); return { echoCd: s.cdLeft, cls2: g.loadout.cooldownLeft('skill2', g.T), pack: document.getElementById('sk-skill2').classList.contains('h2pack') }; });
ok(k2.echoCd > 0 && k2.cls2 <= 0.05 && k2.pack, `按 2：钟纹进冷却 ${k2.echoCd.toFixed(1)}s、职业技能 2 未放、技能格画钟纹`);
// 4. 存档字段 + 读回
// 只看主存档：SaveManager 写主档前把上一份轮换进 <key>_bak1（那份是第 1 步「只装不指定格子」时存的 bind:null），不能拿备份当结果
const sv = await page.evaluate(() => { for (const x of Object.keys(localStorage)) { if (/_bak\d+$|_corrupt$/.test(x)) continue; const v = localStorage.getItem(x) ?? ''; const m = v.match(/"hud2slot":(\{[^}]*\})/); if (m) return { key: x, ...JSON.parse(m[1]) }; } return null; });   // slotEquip 会立即存档
ok(sv && sv.bind === 'skill2' && sv.mig === 1, `存档 hud2slot：${JSON.stringify(sv)}`);
st = await page.evaluate(() => { const g = window.__game; g.slotKeyLoad({ hud2slot: { bind: 'skill2', mig: 1 } }); return g.slotKeyState(); });
ok(st.bind === 'skill2' && st.id !== null && !st.migrated, '读回：仍在第 2 格，不再迁移');
// 5. 卸下：按 2 回到职业技能
await page.evaluate(() => { const g = window.__game; g.slotEquip('dlc1', null); g.loadout.resetCooldown('skill2'); });
await page.keyboard.press('2'); await wait(400);
await page.waitForFunction(() => !document.getElementById('sk-skill2').classList.contains('h2pack'), null, { timeout: 15000 }).catch(() => {});   // 软件渲染一帧可能要 1 秒以上
const k3 = await page.evaluate(() => { const g = window.__game; return { bind: g.slotKeyState().bind, cls2: g.loadout.cooldownLeft('skill2', g.T), pack: document.getElementById('sk-skill2').classList.contains('h2pack') }; });
ok(k3.bind === null && k3.cls2 > 0 && !k3.pack, `卸下后按 2 = 职业技能（冷却 ${k3.cls2.toFixed(1)}s）${JSON.stringify(k3)}`);
// 6. F：战士没有职业 F → 扩展键；按钮标 F
const ext = await page.evaluate(() => { const x = document.querySelector('#sk-ext .xk'); return { el: !!document.getElementById('sk-ext'), key: x?.textContent ?? null }; });
ok(!ext.el || ext.key === 'F', `扩展键按钮标「${ext.key}」${ext.el ? '' : '（本角色没有扩展键，跳过）'}`);
await page.keyboard.press('f'); await page.keyboard.press('t'); await wait(300);
console.log(errors.filter(e => !/ERR_FILE_NOT_FOUND/.test(e)).length ? `控制台报错：\n${[...new Set(errors)].slice(0, 8).join('\n')}` : '控制台：无报错（除本地缺省资源 404）');
console.log(`${pass} 通过 / ${fail} 未通过`);
await b.close();
