// ========== 11-27 新 HUD「hud2」：极简电影感 + 节拍中枢（Rhett 11-27 批准；?off=hud2 回旧 HUD） ==========
// 视觉：细线、米白 + 暗古金、半透明暗渐变、衬线字（只用系统里已有的宋 / 明体与 Georgia，不加外网字体，离线可用）、大量留白、不画厚框。
// 全屏只有「钟 V」（钟鸣爆发）满层时发光。
// 做法：尽量给旧 HUD 的元素换样式（技能格 / 药水 / 头像框 / 任务追踪 / 通知 / 交互提示照旧由原模块刷新、原事件照旧），
//   只新建旧 HUD 没有的东西：左下细条（翻滚 / 资源）、底边经验线、钟 V、左上图标带容器。
// 布局只作用于电脑（html.hud2:not(.phone)）；手机的触屏按键布局不动（按键改动 hud2keys 两边都生效）。
// 子块：罗盘条（hud2compass）、首领条 + 节拍轴（hud2boss，bellbeat.ts）、按键（hud2keys）、金环弧（hud2ring，bellbeat.ts）。
import * as THREE from 'three';
import type { Ctx } from './main';
import { hud2On } from './hud2flag';
import { bellHudState, bellBurstKey } from './bellbeat';
import { res } from './reshud';
import { resDef, resMax } from '../core/Resource';
import { HUD2_CSS as CSS, BELL_SVG } from './hud2css';

let CX!: Ctx;
let on = false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, id: string, html = ''): HTMLElementTagNameMap[K] { const e = document.createElement(tag); e.id = id; e.innerHTML = html; return e; }
let dg: HTMLElement | null = null, rs: HTMLElement | null = null, expFill: HTMLElement | null = null, expTxt: HTMLElement | null = null, bell: HTMLElement | null = null, pips: HTMLElement[] = [];
let cmp: HTMLElement | null = null, cmpObj: HTMLElement | null = null, cmpDist: HTMLElement | null = null;
const cmpMarks: { a: number; el: HTMLElement }[] = [];
const CARD: Record<number, string> = { 0: '北', 90: '东', 180: '南', 270: '西' };
const CMP_SPAN = Math.PI * 0.75;   // 罗盘条两端各看 ±67.5°
let cmpHead = NaN, cmpOn = false;
const _dir = new THREE.Vector3();
const wrapPi = (a: number) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
let acc = 0;
const last: Record<string, string> = {};
const put = (k: string, v: string, f: (v: string) => void) => { if (last[k] !== v) { last[k] = v; f(v); } };

export function bindHud2(c: Ctx) {
  CX = c;
  on = hud2On();
  if (!on) return;
  const root = document.documentElement;
  root.classList.add('hud2');
  const st = document.createElement('style'); st.id = 'hud2-css'; st.textContent = CSS; document.head.appendChild(st);
  // 左下：旧头像框里的经验条藏起来（经验改到底边细线），血条下面加翻滚 / 资源两条
  const xp = document.getElementById('pf-xp')?.parentElement; xp?.classList.add('h2-xp');
  const hp = document.getElementById('pf-hp')?.parentElement;
  dg = el('div', 'h2-dg', '<i></i>'); dg.className = 'h2b'; dg.title = '翻滚（Shift）';
  rs = el('div', 'h2-rs', '<i></i>'); rs.className = 'h2b';
  if (hp) hp.after(dg, rs);
  // 底边经验线
  const exp = el('div', 'h2-exp', '<span>EXP</span><div class="ln"><i></i></div><span class="t"></span>');
  document.body.appendChild(exp); expFill = exp.querySelector('.ln i'); expTxt = exp.querySelector('.t');
  // 钟 V：技能簇上方
  bell = el('div', 'h2-bell', `<div class="pips"></div>${BELL_SVG}<span class="k">V</span>`);
  bell.title = '钟鸣爆发（V）：在首领出招的钟铃拍上翻滚 / 重击积满 5 层回响后释放';
  bell.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); bellBurstKey(); });
  document.getElementById('skillbar')?.appendChild(bell);
  if (hud2On('hud2boss')) root.classList.add('h2boss');   // 首领条放顶部 + 节拍轴（样式在上面；逻辑在 bellbeat.ts hudFrame）
  if (hud2On('hud2boss') && hud2On('hud2icon')) root.classList.add('h2ic2');   // 节拍轴出招图标加深色圆底、放大（?off=hud2icon 回淡图标）
  // 顶部罗盘条（hud2compass；首领战时让给首领条）
  if (hud2On('hud2compass')) {
    root.classList.add('h2cmp');
    cmp = el('div', 'h2-compass', '<div class="strip"></div><div class="c"></div><div class="d"></div>');
    const strip = cmp.querySelector('.strip') as HTMLElement;
    for (let a = 0; a < 360; a += 15) {
      const card = CARD[a];
      const e = document.createElement('div');
      e.className = card ? `lb${a === 0 ? ' n' : ''}` : a % 45 === 0 ? 'tk' : 'tk s';
      if (card) e.textContent = card;
      strip.appendChild(e); cmpMarks.push({ a: a * Math.PI / 180, el: e });
    }
    cmpObj = document.createElement('div'); cmpObj.className = 'ob'; strip.appendChild(cmpObj);
    cmpDist = cmp.querySelector('.d');
    document.body.appendChild(cmp);
  }
  // 左上图标带：增益 / 减益行 + 状态条（耐久等）
  const band = el('div', 'h2-band');
  document.body.appendChild(band);
  const pfb = document.getElementById('pf-buffs'), sh = document.getElementById('status-hud');
  if (pfb) band.appendChild(pfb);
  if (sh) band.appendChild(sh);
}

/** 主循环每帧（updateHUD 之后）：约 20 次 / 秒写数值，只在变化时写 DOM */
export function hud2Frame(dt: number) {
  if (!on || !CX?.started || !CX.player) return;
  compassFrame();
  if ((acc += dt) < 0.05) return;
  acc = 0;
  const root = document.documentElement;
  // 翻滚条：冷却走完 = 满
  const dcd = CX.dodge.cooldown, dleft = CX.dodge.cooldownLeft(CX.T);
  put('dg', (dcd > 0 ? 1 - Math.max(0, dleft) / dcd : 1).toFixed(3), v => { if (dg) (dg.firstChild as HTMLElement).style.width = `${+v * 100}%`; });
  // 资源条：怒气 / 奥能 / 连击点 / 反应热度…
  const d = resDef(res), mx = resMax(res);
  put('rs', (res.value / Math.max(1e-6, mx)).toFixed(3), v => { if (rs) (rs.firstChild as HTMLElement).style.width = `${Math.max(0, Math.min(1, +v)) * 100}%`; });
  put('rc', `${d.color}|${d.name}`, () => { if (rs) { rs.style.setProperty('--rc', d.color); rs.title = d.name; } });
  // 经验线
  const pg = CX.progression, maxed = pg.level >= pg.maxLevel, xk = maxed ? 1 : pg.xp / Math.max(1, pg.xpToNext());
  put('xk', xk.toFixed(4), v => { if (expFill) expFill.style.width = `${+v * 100}%`; });
  put('xt', maxed ? '满级' : `${pg.xp} / ${pg.xpToNext()}`, v => { if (expTxt) expTxt.textContent = v; });
  // 第 4 技能没开放时，1–3 往右靠
  put('no4', String(pg.level < 25 || document.getElementById('sk-skill4')?.style.display === 'none'), v => root.classList.toggle('h2-no4', v === 'true'));
  // 职业自带 F（时砂回溯 / 炼金烟雾）时，内容包扩展键的小格挪开、不标 F（它仍可点，T 是不显示的兼容键）
  put('fcls', String(CX.cls.id === 'chrono' || CX.cls.id === 'alchemy'), v => root.classList.toggle('h2-fcls', v === 'true'));
  // 钟 V：未满层暗、满层发光（回响 5 颗小菱形）
  const b = bellHudState();
  put('bell', `${b.on}|${b.active}|${b.echo}|${b.max}|${b.ready}`, () => {
    if (!bell) return;
    bell.style.display = b.on ? '' : 'none';
    const box = bell.querySelector('.pips') as HTMLElement;
    if (pips.length !== b.max) { box.innerHTML = ''; pips = Array.from({ length: b.max }, () => { const i = document.createElement('i'); box.appendChild(i); return i; }); }
    pips.forEach((p, i) => p.classList.toggle('on', i < b.echo));
    bell.classList.toggle('act', b.active);
    bell.classList.toggle('full', b.ready);
  });
}

/** 罗盘条：每帧按镜头朝向摆刻度（只在朝向变了才写 DOM）；首领条出现时隐藏 */
function compassFrame() {
  if (!cmp) return;
  const bossShown = document.getElementById('boss-frame')?.style.display === 'block' && document.documentElement.classList.contains('h2boss');
  const show = CX.player.alive && !bossShown;
  if (show !== cmpOn) { cmpOn = show; cmp.classList.toggle('on', show); cmpHead = NaN; }
  if (!show) return;
  CX.camera.getWorldDirection(_dir);
  const head = Math.atan2(_dir.x, -_dir.z);   // 0 = 北（-z），+90° = 东（+x），同小地图
  const g = CX.guide;
  let ob = 'none', dt = '';
  if (g) {
    const dx = g.goal.x - CX.player.pos.x, dz = g.goal.z - CX.player.pos.z, d = Math.hypot(dx, dz);
    const rel = wrapPi(Math.atan2(dx, -dz) - head), edge = Math.abs(rel) > CMP_SPAN * 0.92;
    const x = 50 + Math.max(-0.92, Math.min(0.92, rel / CMP_SPAN)) * 50;
    ob = `${x.toFixed(1)}|${edge}`; dt = `${Math.round(d)} 米`;
    if (cmpObj!.dataset.k !== ob) { cmpObj!.dataset.k = ob; cmpObj!.style.display = ''; cmpObj!.style.left = `${x}%`; cmpObj!.classList.toggle('edge', edge); cmpObj!.title = g.final ? g.t.label : g.link?.name ?? ''; }
  } else if (cmpObj!.style.display !== 'none') { cmpObj!.style.display = 'none'; cmpObj!.dataset.k = ''; }
  put('cmpd', dt, v => { if (cmpDist) cmpDist.textContent = v; });
  if (Math.abs(head - cmpHead) < 0.002) return;
  cmpHead = head;
  for (const m of cmpMarks) {
    const rel = wrapPi(m.a - head);
    if (Math.abs(rel) > CMP_SPAN) { m.el.style.display = 'none'; continue; }
    m.el.style.display = '';
    m.el.style.left = `${(50 + rel / CMP_SPAN * 50).toFixed(2)}%`;
  }
}

/** 交互提示的内容：hud2 = 「[E] 调查」换成按键框 + 文字（触屏没有按键框） */
export function hud2InteractHtml(label: string, touch: boolean): string | null {
  if (!on) return null;
  const esc = label.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;');
  return `${touch ? '' : '<kbd>E</kbd>'}${esc}`;
}
export const hud2Debug = () => ({ on, root: document.documentElement.classList.contains('hud2'), last: { ...last } });
