// ========== 11-27 新 HUD「hud2」样式表（只放字符串，不 import 任何东西：无头截图脚本也能直接拿来热换） ==========
// 布局只作用于电脑（html.hud2:not(.phone)）；子块类名：h2cmp（罗盘条）/ h2boss（首领条 + 节拍轴）/ h2-no4（第 4 技能未开放）/ h2-fcls（职业自带 F）。
// 选择器里带 #skillbar：旧样式有 #skillbar #sk-skill1 这类两个 id 的规则，要压过它们。
const P = 'html.hud2:not(.phone)';
const SERIF = `"Noto Serif SC","Source Han Serif SC","Source Han Serif CN","Songti SC","STSong","SimSun","Cormorant Garamond",Georgia,serif`;

/** 菱形底图（细金线 + 内细线 + 半透明暗底）；R 用双线亮一档 */
const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const DIA = svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><polygon points='50,1.5 98.5,50 50,98.5 1.5,50' fill='rgba(12,9,6,0.5)' stroke='#b8955a' stroke-width='1.4'/><polygon points='50,7.5 92.5,50 50,92.5 7.5,50' fill='none' stroke='rgba(201,164,92,0.32)' stroke-width='0.8'/></svg>`);
const DIA_R = svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><polygon points='50,1 99,50 50,99 1,50' fill='rgba(14,10,6,0.55)' stroke='#d8b56e' stroke-width='1.6'/><polygon points='50,6 94,50 50,94 6,50' fill='none' stroke='rgba(216,181,110,0.55)' stroke-width='0.9'/><path d='M50 0 L50 5 M100 50 L95 50 M50 100 L50 95 M0 50 L5 50' stroke='#d8b56e' stroke-width='1'/></svg>`);
const CLIP = 'polygon(50% 0,100% 50%,50% 100%,0 50%)';
/** 钟（线描） */
export const BELL_SVG = `<svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 4.5c1.6 0 2.6 1 2.6 2.4v1.2c6.6 1.3 10.4 6.9 10.4 14.4v8.3c0 3 1.6 5.2 4.6 7.4v2.3H6.4v-2.3c3-2.2 4.6-4.4 4.6-7.4v-8.3c0-7.5 3.8-13.1 10.4-14.4V6.9c0-1.4 1-2.4 2.6-2.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M19.5 43.2a4.5 4.5 0 0 0 9 0" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M14.5 33.5h19" stroke="currentColor" stroke-width=".8" opacity=".6"/></svg>`;

export const HUD2_CSS = `
:root{--h2-ivory:#efe6d2;--h2-gold:#c9a45c;--h2-gold-d:#8a6a32;--h2-serif:${SERIF}}
/* ---- 旧 HUD 里被替代的部分 ---- */
${P} #orbs,${P} #xpbar,${P} #skillbar #sk-basic,${P} #skillbar #sk-dodge,${P} #sk-recall{display:none!important}
${P} #skillbar .skill .nm,${P} #skillbar .skill .spk,${P} #skillbar .skill .cd{display:none!important}
${P} #bell-hud .bh-row{display:none!important}
/* ---- 左下：小头像徽记 + 等级，细血条 / 翻滚 / 资源三条 ---- */
${P} #player-frame{top:auto;bottom:calc(34px + var(--sab));left:calc(28px + var(--sal));transform:scale(var(--ui));transform-origin:bottom left}
${P} #player-frame .portrait{width:56px;height:56px;padding:2px;background:radial-gradient(circle,rgba(24,18,10,.55),rgba(0,0,0,.15));box-shadow:0 0 0 1px rgba(201,164,92,.8),0 0 0 4px rgba(0,0,0,.22),0 0 0 5px rgba(201,164,92,.28)}
${P} #player-frame .portrait .pic{filter:sepia(.3) saturate(.75) brightness(.95)}
${P} #player-frame .lvl{left:50%;bottom:-10px;transform:translateX(-50%);width:24px;height:24px;background:rgba(12,9,6,.92);border:1px solid var(--h2-gold);box-shadow:none;color:var(--h2-ivory);font:500 12px/1 var(--h2-serif)}
${P} #player-frame .plate{margin-left:14px;padding:0;min-width:0;background:none;border:0;border-image:none;box-shadow:none}
${P} #player-frame .plate>b,${P} #player-frame .plate>.bar>span,${P} #player-frame .plate>.bar.h2-xp{display:none}
${P} #player-frame .plate>.bar{display:block;width:250px;height:4px;border:0;border-radius:0;background:rgba(0,0,0,.42);box-shadow:0 0 0 1px rgba(201,164,92,.32);overflow:visible}
${P} #player-frame .plate>.bar>i{background-image:none!important}
${P} #player-frame .plate>.bar>#pf-hp{background-color:#a8382a!important;background-image:linear-gradient(90deg,#6e1a14,#c4432f)!important}
${P} #player-frame .plate>.bar>#pf-shield{background-color:rgba(239,230,210,.55)!important}
${P} #player-frame .plate>.sandbar,${P} #player-frame .plate>.reagbar{margin-top:6px;transform:scale(.85);transform-origin:left center;opacity:.85}
${P} .h2b{position:relative;width:210px;height:3px;margin-top:7px;background:rgba(0,0,0,.42);box-shadow:0 0 0 1px rgba(201,164,92,.22)}
${P} .h2b>i{display:block;height:100%;width:0;transition:width .12s}
${P} .h2b::after,${P} #player-frame .plate>.bar::after{content:'';position:absolute;right:-5px;top:50%;width:5px;height:5px;margin-top:-2.5px;transform:rotate(45deg);border:1px solid rgba(201,164,92,.6);background:rgba(12,9,6,.8)}
${P} #h2-dg>i{background:linear-gradient(90deg,#34604a,#8bb393)}
${P} #h2-rs>i{background:linear-gradient(90deg,color-mix(in srgb,var(--rc,#3d6fb8) 55%,#000),var(--rc,#3d6fb8))}
.h2b,#h2-exp,#h2-bell,#h2-band{display:none}
${P} .h2b{display:block}
/* ---- 底边：一条细经验线 ---- */
${P} #h2-exp{display:flex;position:fixed;left:calc(28px + var(--sal));right:calc(150px + var(--sar));bottom:calc(9px + var(--sab));height:12px;z-index:5;pointer-events:none;align-items:center;gap:10px;font:12px/1 var(--h2-serif);color:rgba(239,230,210,.62);letter-spacing:1px;text-shadow:0 1px 2px #000}
${P} #h2-exp .ln{position:relative;flex:1;height:1px;background:rgba(201,164,92,.26)}
${P} #h2-exp .ln i{position:absolute;left:0;top:-.5px;height:2px;width:0;background:linear-gradient(90deg,rgba(201,164,92,.35),#e2c47f)}
${P} #h2-exp .ln i::after{content:'';position:absolute;right:-3px;top:50%;width:5px;height:5px;margin-top:-2.5px;transform:rotate(45deg);background:#e2c47f}
/* ---- 右下：4 个菱形技能格 + 稍大 R；小药瓶 Q；钟 V；F 小格 ---- */
${P} #skillbar{width:380px;height:214px;right:calc(30px + var(--sar));bottom:calc(36px + var(--sab))}
${P} #skillbar .skill{background:${DIA} center/100% 100% no-repeat;box-shadow:none;border-radius:0;padding:0;animation:none}
${P} #skillbar .skill .ic{inset:5px;border-radius:0;clip-path:${CLIP};background:#0b0805;box-shadow:none}
${P} #skillbar .skill .ic .pic{border-radius:0;filter:sepia(.35) saturate(.7) brightness(.92) contrast(1.05)}
${P} #skillbar .skill .ic::after{border-radius:0;box-shadow:none;background:radial-gradient(circle at 50% 45%,transparent 45%,rgba(0,0,0,.5))}
${P} #skillbar .skill .sw{inset:5px;border-radius:0;clip-path:${CLIP};background:conic-gradient(rgba(0,0,0,0) calc((1 - var(--cd,0)) * 360deg),rgba(6,4,2,.72) 0)}
${P} #skillbar .skill.ready::before{border-radius:0;clip-path:${CLIP}}
${P} #skillbar .skill .key{top:100%;left:-10px;right:-10px;margin-top:3px;text-align:center;font:500 13px/1 var(--h2-serif);color:var(--h2-ivory);text-shadow:0 1px 3px #000}
${P} #skillbar .skill .cdt{font:600 16px/1 var(--h2-serif);color:#f2e6c6;text-shadow:0 1px 3px #000}
${P} #skillbar .skill.oor .ic .pic{filter:sepia(1) hue-rotate(-30deg) saturate(2.5) brightness(.55)}
${P} #skillbar .skill:active{transform:scale(.94)}
${P} #skillbar #sk-skill1,${P} #skillbar #sk-skill2,${P} #skillbar #sk-skill3,${P} #skillbar #sk-skill4{width:58px;height:58px;bottom:31px;box-shadow:none}
${P} #skillbar #sk-skill4{right:90px}
${P} #skillbar #sk-skill3{right:155px}
${P} #skillbar #sk-skill2{right:220px}
${P} #skillbar #sk-skill1{right:285px}
html.hud2.h2-no4:not(.phone) #skillbar #sk-skill3{right:90px}
html.hud2.h2-no4:not(.phone) #skillbar #sk-skill2{right:155px}
html.hud2.h2-no4:not(.phone) #skillbar #sk-skill1{right:220px}
${P} #skillbar #sk-ultimate{width:78px;height:78px;right:0;bottom:21px;box-shadow:none;background:${DIA_R} center/100% 100% no-repeat}
${P} #skillbar #sk-ultimate .ic{inset:7px}
${P} #skillbar #sk-potion{width:38px;height:38px;right:96px;bottom:134px;border-radius:50%;padding:0;background:radial-gradient(circle,rgba(14,10,6,.55),rgba(14,10,6,.25));box-shadow:0 0 0 1px rgba(201,164,92,.55)}
${P} #skillbar #sk-potion .ic{inset:4px;border-radius:50%;clip-path:none}
${P} #skillbar #sk-potion .sw{inset:2px;border-radius:50%;clip-path:none}
${P} #skillbar #sk-potion b{right:-12px;bottom:-2px;font:500 13px/1 var(--h2-serif);color:var(--h2-ivory)}
${P} #skillbar #sk-potion .key{margin-top:4px}
${P} #skillbar #sk-rewind,${P} #skillbar #sk-smoke,${P} #skillbar #sk-ext{width:44px;height:44px;right:160px;bottom:131px;border-radius:0;border:0;background:${DIA} center/100% 100% no-repeat;box-shadow:none;animation:none}
${P} #skillbar #sk-ext .xr{inset:2px;border-radius:0;clip-path:${CLIP};-webkit-mask:none;mask:none;background:conic-gradient(rgba(201,164,92,.0) calc(var(--p,0)*1%),rgba(6,4,2,.6) 0)}
${P} #skillbar #sk-ext .xi{inset:5px;border-radius:0;clip-path:${CLIP};font:500 18px/1 var(--h2-serif);color:var(--h2-ivory)}
${P} #skillbar #sk-ext .xk{right:auto;left:-10px;right:-10px;top:100%;bottom:auto;margin-top:3px;background:none;border:0;font:500 13px/1 var(--h2-serif);color:var(--h2-ivory);text-shadow:0 1px 3px #000}
${P} #skillbar #sk-ext .xp{display:none}
html.hud2.h2-fcls:not(.phone) #skillbar #sk-ext{right:214px}
html.hud2.h2-fcls:not(.phone) #skillbar #sk-ext .xk{display:none}
${P} #h2-bell{display:block;position:absolute;right:15px;bottom:124px;width:48px;height:60px;pointer-events:auto;cursor:pointer;color:rgba(201,164,92,.45);text-align:center}
${P} #h2-bell svg{width:34px;height:37px;display:block;margin:4px auto 0;transition:color .3s,filter .3s}
${P} #h2-bell .pips{position:absolute;left:0;right:0;top:0;height:6px;display:flex;justify-content:center;gap:4px}
${P} #h2-bell .pips i{width:5px;height:5px;transform:rotate(45deg);border:1px solid rgba(201,164,92,.45);background:transparent}
${P} #h2-bell .pips i.on{background:rgba(226,196,127,.9);border-color:#e2c47f}
${P} #h2-bell .k{display:block;font:500 13px/1 var(--h2-serif);color:var(--h2-ivory);margin-top:1px;text-shadow:0 1px 3px #000}
${P} #h2-bell.act{color:rgba(226,196,127,.8)}
${P} #h2-bell.full{color:#ffe6a0}
${P} #h2-bell.full svg{filter:drop-shadow(0 0 6px #ffcf6a) drop-shadow(0 0 16px rgba(255,190,80,.75));animation:h2bell 1.4s ease-in-out infinite}
${P} #h2-bell.full .pips i{box-shadow:0 0 6px #ffcf6a}
@keyframes h2bell{0%,100%{transform:rotate(0)}20%{transform:rotate(-7deg)}40%{transform:rotate(6deg)}60%{transform:rotate(-3deg)}}
/* ---- 左上：增益 / 减益 + 状态合为一条细图标带 ---- */
${P} #h2-band{display:flex;position:fixed;left:calc(20px + var(--sal));top:calc(16px + var(--sat));z-index:6;align-items:center;gap:6px;transform:scale(var(--ui));transform-origin:top left;pointer-events:auto}
${P} #h2-band #pf-buffs{position:static;max-width:none;display:flex;flex-direction:row;gap:6px}
${P} #h2-band .bh-row{background:none;margin:0;padding:0;gap:5px;max-width:none}
${P} #h2-band .bh-lab{display:none}
${P} #h2-band .bh{width:24px;height:24px;border-radius:0;border:0;background:none;box-shadow:none}
${P} #h2-band .bh::after{content:'';position:absolute;inset:3px;transform:rotate(45deg);border:1px solid color-mix(in srgb,var(--bc) 65%,#c9a45c);background:rgba(12,9,6,.55);z-index:-1}
${P} #h2-band .bh::before{inset:3px;transform:rotate(45deg)}
${P} #h2-band .bh i{font-size:12px;color:var(--h2-ivory);text-shadow:none}
${P} #h2-band #status-hud{position:static;transform:none}
html.show-fps.hud2:not(.phone) #h2-band{top:calc(30px + var(--sat))}
/* ---- 普通目标框：挪到左上图标带下面（顶部中间留给罗盘 / 首领条） ---- */
${P} #target-frame,${P} #target-frame.below{left:calc(20px + var(--sal));top:calc(54px + var(--sat))}
/* ---- 右侧：细任务追踪 ---- */
${P} #quest-tracker{font-family:var(--h2-serif);text-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.6)}
${P} #quest-tracker .trk-h{color:rgba(239,230,210,.75);font-weight:500;letter-spacing:1px;border-bottom:1px solid rgba(201,164,92,.3)}
${P} #quest-tracker .trk-btn{background:none;border:1px solid rgba(201,164,92,.45);border-radius:0;color:var(--h2-ivory);text-shadow:none}
${P} #quest-tracker .trk-btn.on{background:rgba(201,164,92,.18);border-color:#e2c47f}
${P} #quest-tracker .trk{border-radius:0;padding:4px 2px}
${P} #quest-tracker .trk.focus{background:linear-gradient(270deg,rgba(201,164,92,.13),transparent);box-shadow:inset -1px 0 0 #c9a45c}
${P} #quest-tracker .qt{font-weight:500;font-size:15px;color:#ead7a6;letter-spacing:1px}
${P} #quest-tracker .qt::before{content:'◇ ';color:#c9a45c;font-size:12px}
${P} #quest-tracker .trk:not(.focus) .qt{color:rgba(234,215,166,.75)}
${P} #quest-tracker div{color:rgba(239,230,210,.9)}
${P} #quest-tracker .ok{color:#b7d79a}
${P} #quest-tracker .trk-go{color:rgba(201,164,92,.85)}
/* ---- 交互提示「E 调查」 ---- */
${P} #interact{left:calc(50% + 150px);bottom:34%;transform:none;padding:6px 16px 6px 8px;font:500 16px/1.2 var(--h2-serif);color:var(--h2-ivory);letter-spacing:1px;background:linear-gradient(90deg,rgba(12,9,6,.72),rgba(12,9,6,.15));border:0;border-left:1px solid rgba(201,164,92,.6);border-radius:0;box-shadow:none;text-shadow:0 1px 3px #000}
${P} #interact kbd{display:inline-block;min-width:22px;padding:2px 5px;margin-right:9px;border:1px solid rgba(239,230,210,.7);font:500 14px/1.2 var(--h2-serif);text-align:center;color:var(--h2-ivory);background:rgba(0,0,0,.35)}
/* ---- 通知 / 拾取提示：左侧细条 ---- */
${P} #toast{left:calc(28px + var(--sal));right:auto;top:52%;width:380px;align-items:flex-start;text-align:left;font:500 15px/1.35 var(--h2-serif);letter-spacing:.5px}
${P} #toast div.nt{padding:6px 18px 6px 34px;background:linear-gradient(90deg,rgba(12,9,6,.78),rgba(12,9,6,.35) 70%,rgba(12,9,6,0));border-right:0;border-left:1px solid rgba(201,164,92,.7);text-shadow:0 1px 3px #000}
${P} #toast div.nt::before{left:12px;font-size:11px}
${P} #toast div.nt::after{display:none}
${P} #toast .nt-loot{border-left-color:#e2c47f}
${P} #toast .nt-warn{border-left-color:#b8483a}
/* ---- 顶部罗盘条（探索时；hud2compass） ---- */
#h2-compass{display:none}
html.hud2.h2cmp:not(.phone) #minimap{display:none!important}
html.hud2.h2cmp:not(.phone) #topbtns{top:calc(14px + var(--sat))}
html.hud2.h2cmp:not(.phone) #quest-tracker{top:calc(var(--sat) + 78px * var(--ui))}
html.hud2.h2cmp:not(.phone) #h2-compass.on{display:block;position:fixed;left:50%;top:calc(14px + var(--sat));width:560px;height:52px;margin-left:-280px;z-index:5;pointer-events:none;transform:scale(var(--ui));transform-origin:top center;font-family:var(--h2-serif)}
#h2-compass .strip{position:absolute;left:0;right:0;top:0;height:30px;-webkit-mask:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent);mask:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent)}
#h2-compass .strip::before{content:'';position:absolute;left:0;right:0;top:16px;height:1px;background:rgba(201,164,92,.55)}
#h2-compass .lb{position:absolute;top:0;transform:translateX(-50%);font-size:13px;line-height:14px;color:rgba(239,230,210,.82);letter-spacing:1px;text-shadow:0 1px 3px #000}
#h2-compass .lb.n{color:#e2c47f}
#h2-compass .tk{position:absolute;top:13px;width:1px;height:7px;background:rgba(201,164,92,.5)}
#h2-compass .tk.s{top:14px;height:4px;opacity:.6}
#h2-compass .ob{position:absolute;top:8px;width:15px;height:15px;margin-left:-7.5px;transform:rotate(45deg);border:1px solid #e2c47f;background:rgba(20,14,8,.7)}
#h2-compass .ob::after{content:'';position:absolute;inset:3px;background:#e2c47f}
#h2-compass .ob.edge{opacity:.6}
#h2-compass .d{position:absolute;top:32px;transform:translateX(-50%);font-size:12px;color:rgba(239,230,210,.75);white-space:nowrap;text-shadow:0 1px 3px #000;letter-spacing:.5px}
#h2-compass .c{position:absolute;left:50%;top:22px;width:5px;height:5px;margin-left:-2.5px;transform:rotate(45deg);background:rgba(201,164,92,.7)}
/* ---- 首领条放顶部 + 节拍时间轴紧贴下方（hud2boss） ---- */
html.hud2.h2boss:not(.phone) #boss-frame{top:calc(16px + var(--sat));width:min(760px,54vw)}
html.hud2.h2boss:not(.phone) #boss-frame .plate{padding:0;background:none;border:0;border-image:none;box-shadow:none}
html.hud2.h2boss:not(.phone) #boss-frame .plate::before,html.hud2.h2boss:not(.phone) #boss-frame .plate::after{top:auto;bottom:-3px;width:7px;height:7px;transform:rotate(45deg);background:#c9a45c;box-shadow:none}
html.hud2.h2boss:not(.phone) #boss-frame .plate::before{left:-12px}
html.hud2.h2boss:not(.phone) #boss-frame .plate::after{right:-12px}
html.hud2.h2boss:not(.phone) #boss-frame .plate>b{display:block;text-align:center;font:500 22px/1.25 var(--h2-serif);letter-spacing:5px;color:var(--h2-ivory);text-shadow:0 2px 6px #000,0 0 14px rgba(0,0,0,.6);margin-bottom:6px}
html.hud2.h2boss:not(.phone) #bf-phase{display:block;font:400 12px/1.3 var(--h2-serif)!important;letter-spacing:2px;color:rgba(226,196,127,.8)!important}
html.hud2.h2boss:not(.phone) #boss-frame .bar{height:4px;border:0;border-radius:0;background:rgba(0,0,0,.5);box-shadow:0 0 0 1px rgba(201,164,92,.38);overflow:visible}
html.hud2.h2boss:not(.phone) #bf-hp{background:linear-gradient(90deg,#6a1812,#c23e2c)!important;background-image:none}
html.hud2.h2boss:not(.phone) #bf-hpt{display:none}
html.hud2.h2boss:not(.phone) .bf-emb{display:none}
html.hud2.h2boss:not(.phone) #bf-ticks{left:0;right:0;bottom:-2px;height:8px}
html.hud2.h2boss:not(.phone) #bf-ticks i{top:0;width:8px;height:8px;margin-left:-4px}
html.hud2.h2boss:not(.phone) #bf-ticks i::before{display:none}
html.hud2.h2boss:not(.phone) #bf-ticks b{bottom:0;width:6px;height:6px;left:1px;background:#e2c47f;box-shadow:0 0 0 1px rgba(0,0,0,.7)}
html.hud2.h2boss:not(.phone) #bf-buffs{justify-content:center;transform:scale(.85)}
html.hud2.h2boss:not(.phone) #castbar{margin:7px auto 0;width:46%;padding:0;background:none;box-shadow:none}
html.hud2.h2boss:not(.phone) #castbar .bar{height:2px;box-shadow:none;background:rgba(201,164,92,.2)}
html.hud2.h2boss:not(.phone) #castbar .bar>i{background-color:#e2c47f}
html.hud2.h2boss:not(.phone) #castbar .bar>i::after{display:none}
html.hud2.h2boss:not(.phone) #castbar .bar>span{top:4px;font:400 12px/1 var(--h2-serif);color:rgba(239,230,210,.85);letter-spacing:2px;text-shadow:0 1px 3px #000}
html.hud2.h2boss:not(.phone) #bell-hud{top:64px;bottom:auto;width:min(760px,54vw);transform:translateX(-50%) scale(var(--ui));transform-origin:top center}
html.hud2.h2boss:not(.phone) #bell-hud .bh-track{height:30px;border:0;border-radius:0;background:none;overflow:visible;-webkit-mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-track::before{content:'';position:absolute;left:0;right:0;top:50%;height:1px;background:rgba(201,164,92,.5)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-judge{left:50%;top:-3px;bottom:-3px;width:1px;margin-left:-.5px;border-radius:0;background:#e2c47f;box-shadow:none}
html.hud2.h2boss:not(.phone) #bell-hud .bh-judge::before,html.hud2.h2boss:not(.phone) #bell-hud .bh-judge::after{content:'';position:absolute;left:-3px;width:7px;height:7px;transform:rotate(45deg);background:#e2c47f}
html.hud2.h2boss:not(.phone) #bell-hud .bh-judge::before{top:-4px}
html.hud2.h2boss:not(.phone) #bell-hud .bh-judge::after{bottom:-4px}
html.hud2.h2boss:not(.phone) #bell-hud .bh-win{left:50%;background:linear-gradient(90deg,transparent,rgba(226,196,127,.14),transparent)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-info{right:auto;left:100%;top:8px;margin-left:12px;white-space:nowrap;font:400 11px/1 var(--h2-serif);color:rgba(239,230,210,.45)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic{width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:0;background:none;box-shadow:none;color:rgba(226,196,127,.75);opacity:1;animation:none;filter:drop-shadow(0 1px 2px #000)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic svg{width:100%;height:100%;display:block}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic.soft{width:15px;height:15px;margin:-7.5px 0 0 -7.5px;color:rgba(226,196,127,.55)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic.dim{width:1px;height:7px;margin:-3.5px 0 0 0;background:rgba(201,164,92,.4)}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic.arm{color:#f3dc9c}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic.hit{color:#fff4d6}
html.hud2.h2boss:not(.phone) #bell-hud .bh-m.h2ic.past{opacity:.35}
/* 11-27 出招图标加深色圆底（子开关 hud2icon，关 = 上面的淡图标）：轻攻击弧斩 28px 圆底 / 20px 图标，重击·机制钟 34px 圆底 / 24px 图标、更亮，全部不透明度 ≥ 0.9 */
html.hud2.h2boss.h2ic2:not(.phone) #bell-hud .bh-m.h2ic:not(.dim){box-sizing:border-box;border-radius:50%;background:rgba(10,8,6,.72);box-shadow:0 0 0 1px rgba(138,106,50,.95);filter:none;opacity:1}
html.hud2.h2boss.h2ic2:not(.phone) #bell-hud .bh-m.h2ic.soft{width:28px;height:28px;margin:-14px 0 0 -14px;padding:4px;color:rgba(232,210,154,.95)}
html.hud2.h2boss.h2ic2:not(.phone) #bell-hud .bh-m.h2ic[data-ic=mech]{width:34px;height:34px;margin:-17px 0 0 -17px;padding:5px;color:#f6e2a8;box-shadow:0 0 0 1px rgba(170,134,66,1)}
html.hud2.h2boss.h2ic2:not(.phone) #bell-hud .bh-m.h2ic.arm{color:#fff0c4}
html.hud2.h2boss.h2ic2:not(.phone) #bell-hud .bh-m.h2ic.hit{color:#fffaf0;box-shadow:0 0 0 1px #e2c47f}
html.hud2.h2boss.h2ic2:not(.phone) #bell-hud .bh-m.h2ic.past{opacity:.5}
html.hud2.h2boss:not(.phone) #yell{top:calc(178px + var(--sat))}   /* 首领喊话原在 15% 高，会压住节拍轴，挪到节拍轴下方 */
html.hud2.h2boss:not(.phone) #bell-perfect{top:30%;font:500 36px/1 var(--h2-serif);letter-spacing:10px;color:#efe0b8;text-shadow:0 2px 8px rgba(0,0,0,.8)}
html.hud2.h2boss:not(.phone) #bell-perfect small{font:400 13px/1.6 var(--h2-serif);letter-spacing:3px;color:rgba(239,230,210,.8)}
html.hud2.h2boss:not(.phone) #bell-perfect.soft{font-size:26px;letter-spacing:8px}
/* ---- 右上按钮：淡一档 ---- */
${P} #topbtns{opacity:.72}
${P} #topbtns .mbtn{filter:sepia(.25) saturate(.8)}
`;

