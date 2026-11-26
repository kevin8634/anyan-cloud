# Castwright 接入说明（wip/castwright）

> 对象：Rhett / 后续接手的人。分支 `wip/castwright`（基于 `6c1524f`）。
> 11-26 已本地合并进 `wip/bellbeat`（合并提交 cd661e0，未推远端）；合并后另一个提交把节拍 `tolerance` 接到判定窗口（`?off=cwtol`），并定下 judge 段 = 重击类判定（近战软拍上 = 空拍），见第 6 节「合并后」。
> 规格：Castwright 技能编辑器导出规格 v1（`bundle.json`，`format = "castwright.bundle"`、`formatVersion = 1`，字段以规格附带的 `schema/` 为准）；节拍字段以《节拍字段 v1》共用定义为准（见第 6 节）。
> 旧草案 `docs/技能编辑器导出格式_草案.md` 已废弃，只留字段去向表。

## 1. 一页总览

| 层 | 文件 | 作用 | 默认构建里有没有 |
|---|---|---|---|
| 读取层（引擎无关） | `src/core/SkillFeel.ts` | 校验 / 读导出包、单个时间轴 / 技能 / 字符串表；stats 覆盖游戏技能定义；hitFeel 段；节拍字段；兼容视图给 `web/bellbeat.ts` | 有（bellbeat 用它） |
| 打击感执行器（引擎无关） | `src/core/CwFeel.ts` | 按段调度 9 个回调 + 节拍换算 + 判定点回调 | 没有（只被 cwlink / 训练场引用） |
| 游戏适配 | `src/web/cwlink.ts` | 连本机 serve、热改、vfx-three 叠加特效、9 个回调接到游戏系统 | **没有**（构建开关换成 `cwlink_off.ts` 空替身） |
| 运行时（vendored） | `src/web/vendor/castwright/` | `vfx-three.js`、`vfx-player.js`、`client.js`（Apache-2.0，原样，见目录 README） | 没有 |
| 训练场 | `arena/cwarena.ts` + `arena/main.ts` | 拖入导出包，按 hitFeel 段驱动打击感 + vfx-three 特效；`?cw=1` 热改 | 训练场单独产物 |
| 自检 | `src/simCwFeel.ts`（`npm run cwfeel`）、`test/cw_e2e.mjs`、`arena/shot_cw.mjs`、`arena/cw_mock_serve.mjs`、`arena/cw_selftest/` | 单元自检、游戏联调、训练场截图 + 热改、mock export / serve、测试数据 | — |

改动游戏主线的地方只有三处挂钩：`build-web.mjs`（`--cw` 开关 + cw-swap 插件）、`src/web/main.ts`（import；每帧 `cwFrame(rawDt)`；boot 末 `cwInit(...)`）、`src/web/casting.ts`（import；`executeSkill` 开头 `cwCast(s)`）。`BossBrain` / `raid.ts` 没有改；`bellbeat.ts` 合并后只改了送判定的窗口（`judgeWindowOf`，见第 6 节）。

## 2. 开关

| 开关 | 位置 | 效果 |
|---|---|---|
| `node build-web.mjs --cw` | 构建 | 打进 Castwright 联调代码 → `web/index_cw.html`（`--dlc=dlc1` 则 `web/index_dlc1_cw.html`）。**不加时 `./cwlink` 换成 `cwlink_off.ts` 空替身，产物里没有任何 Castwright 代码** |
| `?cw=1` | 网址 | 只有 `--cw` 产物认：连 `ws://127.0.0.1:47615`、拉 `http://127.0.0.1:47616/bundle.json`。可选 `&cwws=` / `&cwhttp=`，**只接受 127.0.0.1 / localhost**，别的地址回落到缺省本机地址 |
| `?off=cwfeel` | 网址 / `localStorage.darkrock_cine_off` / 命令行 `BELL_OFF` | 不执行 Castwright 打击感（执行器不跑，兼容视图也不退化给顿帧 / 震屏）；数值 / 名字 / 特效照旧 |
| `?off=cwtol` | 同上（训练场另有勾选框「tolerance 乘窗口」） | 节拍 `tolerance` 不改判定窗口（= 合并前：judge 段照旧送完美判定，窗口按难度） |
| `?off=skillfeel` | 同上 | 读取层不给任何外部数据（全部回退游戏现有值），保留原语义 |
| `?off=bellbeat` | 同上 | 钟鸣节拍战全关；节拍字段没有节拍源 → 按原时刻（等同没写节拍字段） |
| 设置「战斗特写」/ `?off=bellslow` | 设置 / 网址 | 同时关掉 hitFeel 慢动作（与完美翻滚子弹时间同一套） |

游戏功能不依赖任何在线服务：连不上 / 断开时游戏照常，只是没有热改；正式包不要用 `--cw` 构建。

## 3. 构建与运行

```bash
# 默认产物（不含 Castwright）
node build-web.mjs                       # → web/index.html
# 联调版
node build-web.mjs --cw                  # → web/index_cw.html
# 没有 Castwright CLI 时：用仓库里的最小 mock（只听 127.0.0.1，零依赖）
node arena/cw_mock_serve.mjs serve arena/cw_selftest          # ws 47615 / http 47616（PUT /api/file 同编辑器接口）
node arena/cw_mock_serve.mjs export arena/cw_selftest out/    # → out/bundle.json
# 有 Castwright CLI：cw serve <项目>（同端口、同协议）
# 打开：web/index_cw.html?cw=1   右下角显示「CW open · 同步导出包：…」即连上；控制台 window.__cw 看 applied / feel.fired / feel.warn
```

自检：

```bash
npm run cwfeel                 # 读取层 + 执行器 31 项
node test/cw_e2e.mjs [目录]     # 游戏联调（先 build --cw）：打击感回调、M1 热改延迟、三段时间轴热推、不带 ?cw=1 时不建 __cw
npm run arena && node arena/shot_cw.mjs   # 训练场：三连斩分段打击感截图 dist/arena/shot_cw.png + ?cw=1 热改
```

## 4. 数据读取（`src/core/SkillFeel.ts`）

- 先校验 `format === "castwright.bundle"` 且 `formatVersion === 1`，不对 → 拒读（`ok:false`，报告原因）。缺必有字段只警告。**不认识的字段一律忽略**（v1 只增可选字段）。
- 打击感读 `bundle.vfx.hitFeel.abilities[技能 id]`：段 `{ segment, time, dur, ref, feel }`，`feel` 已与预设合并；读入时仍按 `hitfeel.schema.json` 夹范围、不认识的枚举值按缺省。导出包没给 `vfx.hitFeel` 时，从时间轴 hit 轨 `module: "hitFeel"` 片段按同一规则算（预设取 `vfx.hitFeel.presets`）。
- 兼容旧拖入：单个时间轴 JSON（按 `vfx.programs` 反查技能 id，找不到当同名技能；用到预设名但没有预设表时警告）、单个技能 JSON、`strings/<语言>.json`。旧草案 `darkrock-skillfeel` 仍可读，但警告已废弃。
- **stats 覆盖游戏技能定义**（`overlayStats` / `applyStats`，按引用去重原地改，同一对象多张表只改一次，改完调游戏 `syncCharacter`）：

| Castwright `stats` | 游戏 `SkillDef.stats` | 说明 |
|---|---|---|
| `damage {value, unit:"abs"}` | `damage` | `pctAtk` / `pctMaxHp` 不覆盖，警告（游戏基础伤害是绝对值） |
| `cooldown` `range` `radius` `castTime` `cost` | 同名 | 游戏没有这一项的不加 |
| `count` | `projectileCount` | 游戏没有该项且值为 1 时不加 |
| `duration` `speed` | — | 游戏技能定义没有对应字段，忽略 |
| 名字 `strings[语言]["ability.<id>.name"]` / `displayName` | `name` | 技能栏立即刷新 |

- 兼容视图 `get()` / `resolve()`（字段名沿用，`web/bellbeat.ts` 不用改）：
  - 有执行器（`--cw` + `?cw=1` 且 cwfeel 开）→ 不给 `hitstopMs` / `shake`，打击感由执行器分段做，避免和 `bellOnHit` 重复顿帧。
  - 没有执行器（例如默认构建用 `?skillfeel=<网址>` 读导出包）→ 第一段 hitFeel 退化为一次顿帧（`hitStop.attacker`）+ 震屏（振幅 × intensity 换算），不丢手感。
  - `heavy`（送不送钟鸣完美判定）：技能有带 `beat` 的段 → 有无 `judge:true` 段；没有节拍字段 → 按槽位（原规则）。
  - `perfectWindowMs` / `hitbox` / `vfx` / `sfx` / `beats` / `knockback` 不再由 Castwright 数据给（草案字段废弃）。

## 5. hitFeel 9 个回调 → 游戏系统

执行器（`core/CwFeel.ts`）在每段命中时刻（施放后真实时间秒，卡拍时按第 6 节换算）调用；触发规则按 `trigger`（always / firstTarget / crit / kill / lastSegment）、`target`（−1 全部 / 第 n 个）、`slowmo.when`；`strength = intensity × 宿主倍率`（上限 1.5）。目标 = 施放那一刻范围内活着的敌人（当前目标优先，最多 8 个）；暴击 / 击杀在 `executeSkill` 结算后读 `castStat.crit` / 存活。

| 回调 | 接到 | 状态 | 说明 |
|---|---|---|---|
| `onHitStop` | `HitFeel.emitRaw(attacker, 0, speed)` | 已接 | 全局顿帧；首领 / 红圈 / 节拍时钟按 `feel.beatScale` 只受顿帧影响（与游戏原顿帧同一条路）。`victim` → 小怪受击硬直 `stagger`。`curve` / `bloom` 不用（游戏顿帧是保持型） |
| `onShake` | `HitFeel.emitRaw(0, 震屏强度, dir)` | 已接（部分） | 振幅米 → 游戏强度：× (0.30 / 0.32)，重击档对齐；`dir:"hit"` 走游戏方向震屏；距离衰减按 `falloffNear/Far`。`freq` / `decay` / `dur` 游戏震屏按自己的衰减走（非缺省值时警告一次） |
| `onSlowmo` | `HitFeel.slowMo(dur−ease, scale, 0.03, ease, 'cw')` | 已接 | 与 bellslow 同一套：只慢玩家 / 特效 / 镜头，首领与节拍时钟不慢（`bdt`）；攻击方顿帧后开始；设置「战斗特写」关 / `?off=bellslow` 时不放 |
| `onBlur` | `src/web/radialblur.ts`（`pipeline.setRadialBlur`，中心 = 命中点） | 已接（部分） | 强度 = radial × 0.12 线性衰减；`chroma` 游戏没有色差 pass → 忽略并警告；钟鸣子弹时间的模糊开着时以它为准 |
| `onFlash` | `combatev.flash`（受击闪白 emissive） | 已接 | 按 `dur` 持续刷新，颜色 × strength |
| `onKnockback` | 小怪位移（`resolveMove` 导航修正） | 已接 / 部分默认 | 受击方顿帧后开始，按 `curve` 走 `dur`；首领 / 训练假人不动（游戏规则）。`height`：游戏没有击飞 → **默认**：模型身体抛物线抬起（差量，结束还原，判定位置不变），警告一次 |
| `onReaction` | 受击动作 `anim.play('hit')` + 受击硬直 | flinch / stagger 已接；knockdown 默认 | 游戏没有倒地动作 → **默认**：受击动作慢放 + 0.8 秒硬直，警告一次；首领不受影响 |
| `onRumble` | Gamepad API `dual-rumble` | 已接 | 没手柄 / 浏览器不支持 = 忽略 |
| `onSound` | `GameAudio.hit(heavy)` | 已接（映射） | cue 只是标识：名字含 heavy / crit / finisher 或强度 ≥ 1.2 → 重击音，否则普通命中音；游戏原施法 / 命中音照旧 |

钟鸣节拍战：完美判定（`bellOnHit` → `fight.judge`）、完美重击 +15%（`bellHeavyScope`）、PERFECT 特效 / 金色冲击波 / 原有完美打击感放大全部照旧，不被 hitFeel 覆盖。本次施放拿到完美重击且 bellfeel 开着时，hitFeel 的 `strength × perfectShakeMul (1.6)`、顿帧 × `perfectStopMul (1.5)`。

注意：hitFeel 是**叠加**在游戏原打击感上的（游戏 `applyHits` 里原有的命中 / 暴击顿帧、受击硬直、小幅击退照旧）；顿帧 / 震屏取大不叠加。旧 camera 轨片段（`hitStop` / `cameraShake` / `hitFlash`）仍经 vfx-player 回调接游戏顿帧 / 震屏 / 全屏闪光（规格建议改用 hitFeel，新数据不要两种都写）。

## 6. 节拍字段 v1（游戏侧实现）

字段定义以双方共用的《节拍字段 v1》为准（编辑器方提案文档另行提供），这里只写游戏怎么读、怎么映射：

- 读：片段 `params.beat { at, judge=false, align="snap"|"stretch"|"none", maxStretch=0.15 (0–0.5), tolerance="tight"|"normal"|"loose" }`；时间轴根 `castAlign = "next"|"nearest"|"none"`；导出包 `vfx.hitFeel.abilities[id][].beat`、`vfx.beats.abilities[id]` 汇总（有就以导出包为准，没有从时间轴算）；项目级 `beat.previewBpm` 只给编辑器画网格，游戏不读。缺省 = 不卡拍；`at` 不是非负数 → 视为没有；其它字段不认识的取值按缺省。
- 节拍源（`getBeatClock`）：当前在打的钟鸣首领钟（`bellActive()`）：`bpm`、拍内相位、累计拍数、钟时间。没有首领 / `?off=bellbeat` → 返回 null → **忽略全部 beat 字段**（与没写一样）。
- 换算（`beatTimes`，纯函数）：施放对齐拍 = next（之后最近的拍，正在拍上 = 本拍）/ nearest / none；`snap` = 该段移到「对齐拍 + at 拍」；`stretch` = 第一个 stretch 段及之前整段按比例伸缩使其落拍，超出 `maxStretch` 退回 snap；`none` = 只标注。段顺序不会颠倒。时间轴特效整体顺延到第一段卡拍命中（播放器不支持逐段变速，后续段以打击感为准）。
- 映射到暗岩：
  - `judge` → 兼容视图 `heavy`：有 judge 段的技能才送钟鸣完美判定（判定时刻仍是游戏结算那一刻，窗口按难度，奖励照旧）。
  - 判定点到达 → `onBeatCue`：记入 `__cw.feel.beatCues`，并发 telemetry（`kind:"cue"`, `cue:"beat.<段>"`）给编辑器。
  - `tolerance`（合并后接上，`?off=cwtol` 关）：技能**第一个 judge 段**的 tolerance → 判定窗口 × `TOLERANCE_MUL`（tight ×0.75 / normal ×1 / loose ×1.25），乘在难度窗口上（训练场滑条手调时乘手调值）：普通 300ms → 225 / 300 / 375，英雄起 200ms → 150 / 200 / 250（`?off=bellwide` 时同比）。**只对 Castwright judge 段生效**：非判定段写的 tolerance 不管；没有 judge 段的技能、没有 Castwright 数据的技能、翻滚都不变。同一技能多个 judge 段 tolerance 不同时以命中时刻最早的为准（游戏每次施放只在结算那一刻判一次）。完美重击 +15% 的预判（`heavyDamageMul`）用同一个窗口。实现：`SkillFeel.get()` 给 `windowMul`，`judgeWindowOf(f, 难度窗口)`（normal / 没写 → 返回 undefined，判定走原路径，模拟与合并前逐字节一致），`web/bellbeat.ts` 的 `bellOnHit` / `bellHeavyScope` 与训练场 `doAttack` 都走它。旧草案 `perfectWindowMs` 仍优先。
  - **judge 段与近战软拍（合并后定）**：judge 段是玩家技能命中卡拍点，按「玩家技能命中卡拍 = 重击类判定」处理——送的是 `fight.judge('heavy')`，近战软拍（`bellmeleesoft`）开着时**只对机制拍判定**；落在只有近战登记的软拍上 = 空拍（不判定、不计完美率、不叠回响、不吃完美重击 +15%），loose 也一样（窗口放宽不会把软拍变成可判定拍）。软拍仍只有翻滚能判完美。理由：软拍是为了不让重击死等近战拍而设，卡拍技能本质是一记重击，按机制拍同等判定会让 judge 技能绕过软拍规则。`?off=bellmeleesoft` 时与合并前一样看全部判定拍。
- 训练场：拍轴上画即将触发的段（青色菱形，判定点金框），面板列出每段原时刻 → 卡拍后时刻；「节拍字段卡拍」勾选框可关。

## 7. 热改覆盖范围

| 改什么 | 生效 | 备注 |
|---|---|---|
| `abilities/<id>.json` 的 `stats`（伤害 abs / 冷却 / 射程 / 半径 / 读条 / 消耗 / 弹数） | 立即（下一次结算） | 原地改游戏技能定义 + `syncCharacter` |
| `strings/<语言>.json` 技能名 | 立即 | 技能栏 / 预览名 |
| `timelines/<id>.json`（vfx / hit / beat） | 下一次施放 | 特效快照在施放时取；打击感段在施放时取 |
| `abilities/<id>.json` 的 `timeline` 引用 | 下一次施放 | |
| effects / modifiers / units / tuning / cues | **没接** | 规格里数据格式已定，游戏侧热改未做（同规格 §5 当前进度） |
| 删除文件（`json:null`） | 不删游戏技能 | 保留原定义 |

实测（2026-11-26，沙箱无头 Chromium + SwiftShader 软件渲染，非实机；仓库 mock serve，编辑器同款 `PUT /api/file`，计时 = PUT 发出 → 游戏改完）：

| 场景 | 结果 |
|---|---|
| 游戏 `web/index_cw.html?cw=1`，旋风斩伤害 45→50、半径 4→4.5（连改 5 次） | 6–71 ms 生效（游戏内处理 0.7–9.7 ms）；技能定义 50 / 4.5，1 级预览伤害 61.2→68，实打 61→68 |
| 游戏：推三段 hitFeel 的旋风斩时间轴 | 8–13 ms 收到并 ack；下一次施放三段依次触发，9 个回调全部走到 |
| 训练场 `?cw=1`：旋风斩 45→50 / 4→4.5；三连斩第一段顿帧 0.06→0.11 | 26–41 ms / 7–14 ms；下一次施放用新值 |

## 8. 验证记录

- 默认构建：第 1 个提交（只套 patch）时 `node build-web.mjs` 产物与改前**等长**（17058565 字节）、token 数相同，4143 处差异全是压缩器变量名，不含 castwright / 47615 字样。之后读取层重写会进默认产物（bellbeat 本来就引用 SkillFeel）：最终默认产物 17068233 字节（+9668），仍不含 ws 客户端 / vfx-three / 47615 / cwlink 代码。
- 类型检查三套（根 / `src/web` / `arena`）0 报错；`npm run bellbeat` 全部通过；`BELL_OFF=cwfeel npm run bellbeat:parity` = `cc0f82bc`，`BELL_OFF=bellbeat,cwfeel` = `8600bfee`。
- `npm run cwfeel` 31/31。
- 游戏联调 `test/cw_e2e.mjs`：连上 mock serve 同步导出包；旋风斩 1 段触发 HitStop / Shake / Flash / Knockback / Reaction / Sound；三段时间轴 9 个回调全部触发；同一产物不带 `?cw=1` 时 `window.__cw` 不存在。页面另有 2 条 `ERR_FILE_NOT_FOUND`（沙箱没有美术 / 音乐包，与本改动无关）。
- 训练场 `arena/shot_cw.mjs`：三连斩三段（拍 0.5 / 1.5 / 2.5，第三段为判定点）依次触发，第三段命中定帧截图 `dist/arena/shot_cw.png`（非实机；俯视镜头 + 训练场无泛光，刀光很淡，主要看左上角三段回调列表、首领闪白与判定点提示）。

- **合并后（11-26，`wip/bellbeat` cd661e0 + tolerance 提交）**：三套类型检查 0 报错；`npm run bellbeat` 全部通过，输出与 a14caa4 逐字节一致（默认与 `BELL_OFF=cwfeel` 都是）；parity 默认 33736f2b、`BELL_OFF=bellmelee,bellspecial,bellcue2raid,bellphase,bellmeleesoft,cwfeel` cc0f82bc、`BELL_OFF=bellbeat,cwfeel` 8600bfee、`BELL_OFF=cwtol` 33736f2b；`npm run cwfeel` 40/40（新增 tolerance / cwtol / 软拍空拍 9 项）；`arena:shot` 44 首领无报错、软拍检查 OK、tolerance 检查 OK；`arena/shot_cw.mjs` 三段 + 热改通过；默认构建 17078002 字节，不含 ws 客户端 / vfx-three / 47615 / cwlink（只有读取层里的 `"castwright.bundle"` 格式字符串）。合并截图 `node arena/shot_merge.mjs` → `dist/arena/shot_merge.png`（非实机）。

## 9. 已知限制 / 待办

- 运行时 vendored 的 `vfx-player.js` 是试接分支那一版（没有 hitFeel 默认实现）；打击感由游戏侧 `core/CwFeel.ts` 执行，事件字段对齐规格 `HitFeelHooks`。拿到新版 runtime-web 时可整目录替换，hitFeel 仍由游戏回调执行（给了回调的路，播放器默认实现不再做）。
- 震屏的 `freq` / `decay` / `dur`、顿帧 `curve` / `bloom`、模糊 `chroma` 没有对应游戏系统，只取强度。
- 首领不吃击退 / 受击反应（游戏规则），hitFeel 的这两路只作用于小怪。
- 节拍 `tolerance` 只在结算那一刻判一次、取第一个 judge 段（多判定段各自判定没做）；节拍源时钟受顿帧影响、执行器按真实时间，顿帧瞬间有几十毫秒级偏差。
- 刀光不贴剑身（弧线模式），旋风类按 `sweep≥300` 反解目标点（同试接分支）。
- 软件渲染下帧率测不准，电脑端 ≥45 帧需真机验证。
