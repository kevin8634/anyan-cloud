# Lux3D 资产停用说明（11-28）

Rhett 11-27 19:47：**Lux3D 生成的资产在游戏内全部停用，不删除；主角用 Hero2。**

## 开关

| 开关 | 默认 | 说明 |
|---|---|---|
| `?on=lux3d` | 关（= Lux3D 停用） | 恢复旧 Lux3D 资产。前提：构建时加 `--lux3d`（或 `LUX3D=1`），否则文件没打进产物 |
| 构建 `--lux3d` / `LUX3D=1` | 不加 | 不加时比赛包里名单内的 GLB **不嵌入**（桌面版也不拷，离线武器库 assets_forgelib 也不拷） |
| `?off=hero2` | Hero2 开 | 主角（战士）默认 Hero2；`?off=hero2` 回原主角（Lux3D 停用时 = UBC 写实战士）。构建需 `HERO2_GLB=/workspace/work/n4d/Hero2.glb` |

- 名单：`src/web/lux3d_list.ts`（按 assets_aholo/README.md 登记「Lux3D」的文件 + `LUX_*` 前缀 + `lib_*` 离线武器库），构建（tools/asset-pack.mjs）与运行时（src/web/lux3d.ts）共用。
- 运行时：`src/web/lux3d.ts`（main.ts 第一个 import）删本体表 CREATURE_GLB / HD_GLB 中的名单键；`src/dlc/dlc1/lux_gate.ts`（boot.ts 第一个 import）删 PACK_CREATURE_GLB；boss_glb 按需首领件、forge_lib 离线武器库同样受控。
- 回退：与商用 base 包缺件时完全相同的原有回退路径（程序化 / 通用模型染色 / KayKit / UBC 写实底座 / 代码场景），没有新写回退代码。
- 「角色模型 = 自动」：原来看 LUX_Warrior 是否存在，现在 Hero2 在也算 → 主角 Hero2，其余职业 UBC 写实（不退回 Q 版 KayKit）。
- 文件一个没删：assets_aholo/ 原样保留。

## 11-28 22:05 追加（Rhett）

- **伊奥拉 / 卡戎 / 墨言也停用**：`dlc1_npc_iola`、`dlc1_npc_charon`、`dlc1_npc_moyan`（Lux3D 05 线件）和 `raw_iola3d`（伊奥拉毛发卡片版，基于 05 线写实件）并入名单，`LUX3D_KEEP` 为空；`?on=lux3d`（构建 `--lux3d`）全部恢复。回退：墨言 → KayKit 模型；卡戎 → 回响装扮；伊奥拉 → 概念图立片（非 Lux3D）。
- **铸造台暂停**：`src/dlc/dlc1/smithy.ts` 的 `FORGE_ON`，默认关，`?on=forge` 恢复。关着时 NPC 按钮显示「铸造台（暂未开放）」，点了只提示「铸造台暂未开放」，不开面板、不联网、不续取后台任务；已换上的铸造外观照常显示。
- **其余职业回 KayKit 大头**：`src/web/charflags.ts` 的 `CHIBI_ON`（默认开，`?off=chibi` 关）。时砂、炼金、灵契猎手、负棺人等没有自己的写实件时用原 KayKit Q 版模型，不再回退 UBC 写实底座；写实件在（`?on=lux3d`）时照旧优先。战士（Hero2）与法师（UBC 写实回退）不受影响。

## 停用名单（按用途）

### 怪物（本体，回退通用模型染色 / 程序化）（84）

| 文件 | 内容 |
|---|---|
| `creatures/ab_darksoul.glb` | 暗岩之魂（比赛版写实怪） |
| `creatures/bash.glb` | （比赛版写实怪） |
| `creatures/dt_bandit.glb` | 沙匪打手（比赛版写实怪） |
| `creatures/dt_guard.glb` | 王陵石卫（比赛版写实怪） |
| `creatures/dt_jackal.glb` | 胡狼守卫（比赛版写实怪） |
| `creatures/dt_kasra.glb` | 蝎后 卡瑟拉（比赛版写实怪） |
| `creatures/dt_mummy.glb` | 裹布木乃伊（比赛版写实怪） |
| `creatures/dt_priest.glb` | 沙葬祭司（比赛版写实怪） |
| `creatures/dt_rashid.glb` | 沙匪头目 拉希德（比赛版写实怪） |
| `creatures/dt_scarab.glb` | 爆裂圣甲虫（比赛版写实怪） |
| `creatures/dt_setekh.glb` | 沙葬法老 塞特赫（比赛版写实怪） |
| `creatures/dt_spawn.glb` | 小沙蝎（比赛版写实怪） |
| `creatures/dt_warden.glb` | 无名守陵人（比赛版写实怪） |
| `creatures/fc_berserk.glb` | 永霜墓穴 霜鬃狂兽（比赛版写实怪） |
| `creatures/fc_bomber.glb` | 永霜墓穴 冰尸自爆者（比赛版写实怪） |
| `creatures/fc_guard.glb` | 永霜墓穴 冰誓盾卫（比赛版写实怪） |
| `creatures/fc_healer.glb` | 永霜墓穴 霜语祭司（比赛版写实怪） |
| `creatures/fc_prison.glb` | 永霜墓穴 冰柱囚笼（比赛版写实怪） |
| `creatures/fc_totem.glb` | 永霜墓穴 寒冰图腾（比赛版写实怪） |
| `creatures/fd_bomber.glb` | 熔渣罐（比赛版写实怪） |
| `creatures/fd_golem.glb` | 锻炉傀儡（比赛版写实怪） |
| `creatures/fd_guard.glb` | 铁甲铸卫（比赛版写实怪） |
| `creatures/fd_healer.glb` | 炉火司祭（比赛版写实怪） |
| `creatures/fd_hound.glb` | 熔铁猎犬（比赛版写实怪） |
| `creatures/fd_master.glb` | 熔铸大师 维克多（比赛版写实怪） |
| `creatures/fd_mini.glb` | 半成品傀儡（比赛版写实怪） |
| `creatures/fd_overseer.glb` | 铸造监工 葛伦（比赛版写实怪） |
| `creatures/fd_statue.glb` | 未竟之作 · 无名铸像（比赛版写实怪） |
| `creatures/fd_totem.glb` | 鼓风炉（比赛版写实怪） |
| `creatures/fd_worker.glb` | 铸工（比赛版写实怪） |
| `creatures/fr_ithran.glb` | 永霜墓穴 永冬之王伊瑟兰（比赛版写实怪） |
| `creatures/fr_keeper.glb` | 永霜墓穴 墓穴守门人莫戈斯（比赛版写实怪） |
| `creatures/fr_knight.glb` | 永霜墓穴 亡誓骑士（比赛版写实怪） |
| `creatures/fr_vesra.glb` | 永霜墓穴 霜语女巫维瑟拉（比赛版写实怪） |
| `creatures/fr_wyrm.glb` | 永霜墓穴 骨龙幼体寒脊（比赛版写实怪） |
| `creatures/ic_bomber.glb` | 冰囊爆裂者（比赛版写实怪） |
| `creatures/ic_guard.glb` | 冰甲巨魔（比赛版写实怪） |
| `creatures/ic_healer.glb` | 巨魔巫医（比赛版写实怪） |
| `creatures/ic_heart.glb` | 冰窟之心（比赛版写实怪） |
| `creatures/ic_holger.glb` | 雪原巨人 霍尔格（比赛版写实怪） |
| `creatures/ic_totem.glb` | 霜火图腾（比赛版写实怪） |
| `creatures/ic_trolls.glb` | 冰原巨魔（比赛版写实怪） |
| `creatures/ic_urga.glb` | 冰窟萨满 乌尔嘎（比赛版写实怪） |
| `creatures/ic_wolf.glb` | 雪原座狼（比赛版写实怪） |
| `creatures/mt_berserk.glb` | 比赛版长副本小怪：黑曜狂兽 |
| `creatures/mt_bomber.glb` | 比赛版长副本小怪：熔渣自爆者 |
| `creatures/mt_guard.glb` | 比赛版长副本小怪：熔铸盾卫 |
| `creatures/mt_healer.glb` | 比赛版长副本小怪：炎誓治疗祭司 |
| `creatures/mt_offering.glb` | 比赛版长副本召唤物：献祭者 |
| `creatures/mt_slag.glb` | 比赛版长副本召唤物：熔渣 |
| `creatures/mt_totem.glb` | 比赛版长副本小怪：熔火图腾 |
| `creatures/raid_gorak.glb` | 比赛版长副本熔心王座首领：熔铸者 戈拉克 |
| `creatures/raid_priest.glb` | 比赛版长副本熔心王座首领：炎誓大祭司 卡萨 |
| `creatures/raid_samur.glb` | 比赛版长副本熔心王座首领：岩鳞巨蜥 萨穆尔 |
| `creatures/raid_twin.glb` | 比赛版长副本熔心王座首领：焰灵（双生焰灵共用） |
| `creatures/raid_valkaz.glb` | 比赛版长副本熔心王座最终首领：熔心君王 瓦尔卡兹 |
| `creatures/wd_archer.glb` | 沙匪弩手（比赛版写实怪） |
| `creatures/wd_ashcult.glb` | 灰烬教徒（比赛版写实怪） |
| `creatures/wd_ashpriest.glb` | 灰烬祭司长 · 赛勒（比赛版写实怪） |
| `creatures/wd_beetle.glb` | 陨晶甲虫（比赛版写实怪） |
| `creatures/wd_boar.glb` | 白鬃巨猪（比赛版写实怪） |
| `creatures/wd_brute.glb` | 黑曜蛮兽（比赛版写实怪） |
| `creatures/wd_cultist.glb` | 沼泽信徒（比赛版写实怪） |
| `creatures/wd_elk.glb` | 星辉麋鹿（比赛版写实怪） |
| `creatures/wd_falling.glb` | 坠星者 · 欧兰（比赛版写实怪） |
| `creatures/wd_firesprite.glb` | 火晶精怪（比赛版写实怪） |
| `creatures/wd_frostcult.glb` | 霜誓教徒（比赛版写实怪） |
| `creatures/wd_iceelem.glb` | 冰晶元素（比赛版写实怪） |
| `creatures/wd_lavapup.glb` | 熔岩幼体（比赛版写实怪） |
| `creatures/wd_metgolem.glb` | 陨石傀儡（比赛版写实怪） |
| `creatures/wd_miner.glb` | 发狂矿工（比赛版写实怪） |
| `creatures/wd_mossgolem.glb` | 遗迹古树魔像 · 苔石（比赛版写实怪） |
| `creatures/wd_redgolem.glb` | 赤岩傀儡（比赛版写实怪） |
| `creatures/wd_redmane.glb` | 赤鬃 · 劫掠头目（比赛版写实怪） |
| `creatures/wd_ruingolem.glb` | 遗迹石傀儡（比赛版写实怪） |
| `creatures/wd_sandlord.glb` | 沙暴之主 · 卡鲁（比赛版写实怪） |
| `creatures/wd_skeleton.glb` | 焦骨战士（比赛版写实怪） |
| `creatures/wd_spider.glb` | 碎石蜘蛛（比赛版写实怪） |
| `creatures/wd_starcult.glb` | 观星邪教徒（比赛版写实怪） |
| `creatures/wd_starwolf.glb` | 星斑狼（比赛版写实怪） |
| `creatures/wd_toad.glb` | 毒沼蟾蜍（比赛版写实怪） |
| `creatures/wd_treant.glb` | 腐根树精（比赛版写实怪） |
| `creatures/wd_wolf.glb` | 山麓灰狼（比赛版写实怪） |
| `creatures/wd_yurg.glb` | 霜巨人萨满 · 尤尔格（比赛版写实怪） |

### 怪物（DLC1，回退程序化）（17）

| 文件 | 内容 |
|---|---|
| `dlc1/creatures/dlc1_bell_colossus.glb` | 无舌之钟 · 铸钟巨像（比赛版写实怪） |
| `dlc1/creatures/dlc1_bell_sentinel.glb` | 比赛版 DLC 怪物：钟首哨兵 |
| `dlc1/creatures/dlc1_bellcrab.glb` | DLC 钟壳蟹（无底座版） |
| `dlc1/creatures/dlc1_bronze_puppet.glb` | 钟铜傀儡（比赛版写实怪） |
| `dlc1/creatures/dlc1_drowned.glb` | 比赛版 DLC 怪物：溺亡回响（替换程序化 makeDrowned，新旧对照） |
| `dlc1/creatures/dlc1_echo_foreman.glb` | 比赛版 DLC 怪物：回响·溺亡工头 |
| `dlc1/creatures/dlc1_echo_priest.glb` | 比赛版 DLC 怪物：回响·腐根祭司 |
| `dlc1/creatures/dlc1_lantern_moth.glb` | 比赛版 DLC 怪物：提灯蛾 |
| `dlc1/creatures/dlc1_mirror_captain.glb` | 镜像骑士团长（比赛版写实怪） |
| `dlc1/creatures/dlc1_mirror_knight.glb` | 镜像骑士（比赛版写实怪） |
| `dlc1/creatures/dlc1_mirror_wraith.glb` | 比赛版 DLC 怪物：镜像碎影 |
| `dlc1/creatures/dlc1_rope_wraith.glb` | 断绳回响 · 初代鸣钟人（比赛版写实怪） |
| `dlc1/creatures/dlc1_silent_monk.glb` | 缄默修士长（比赛版写实怪） |
| `dlc1/creatures/dlc1_siren.glb` | 比赛版 DLC 怪物：潮鳍妖 |
| `dlc1/creatures/dlc1_sleeper_a.glb` | 沉眠者（被钟声束缚）（比赛版写实怪） |
| `dlc1/creatures/dlc1_sleeper_b.glb` | 沉眠者（完全觉醒）（比赛版写实怪） |
| `dlc1/creatures/dlc1_tide_whale.glb` | 潮汐巨鲸（比赛版写实怪） |

### 长副本首领绑骨件 / 静态件（DLC1）（12）

| 文件 | 内容 |
|---|---|
| `dlc1/creatures/wl_ferry_death.glb` | 长副本A首领：摆渡双子·死渡（重做，去烟雾面片） |
| `dlc1/creatures/wl_ferry_death_boss.glb` | 长副本A首领摆渡死渡·正式绑骨首领件（A8 接入游戏，boss_glb.ts 解析骨架；A9 11-04 起带 11 段逐招骨骼动作 glT |
| `dlc1/creatures/wl_ferry_life.glb` | 长副本A首领：摆渡双子·生渡 |
| `dlc1/creatures/wl_ferry_life_boss.glb` | 长副本A首领摆渡生渡（白灰版）·正式绑骨首领件（A8 接入游戏；A9 起带 7 段逐招骨骼动作，含渡生引导 4 秒读条） |
| `dlc1/creatures/wl_gordon.glb` | 长副本A首领：锈锚屠夫·戈尔顿 |
| `dlc1/creatures/wl_gordon_boss.glb` | 长副本A首领戈尔顿·正式绑骨首领件（A9 11-04 接入游戏：Lux3D mixamo 52 骨 + 巨锚 / 锚链刚性件 + 11 段逐 |
| `dlc1/creatures/wl_morvis.glb` | 长副本A首领：深潮之喉·莫尔维斯 |
| `dlc1/creatures/wl_morvis_boss.glb` | 长副本A尾王莫尔维斯带动画件（24 骨 1 skin，13 段专属动画，非 mixamo；按需包 raid/，失败回退静态 wl_morvi |
| `dlc1/creatures/wl_sarin.glb` | 长副本A首领：溺潮女巫·萨琳 |
| `dlc1/creatures/wl_sarin_boss.glb` | 长副本A首领萨琳·正式绑骨首领件（A9 接入游戏：52 骨 + 灯杖 / 灯笼 + 11 段逐招动作） |
| `dlc1/creatures/wl_virg.glb` | 长副本A首领：寒誓骑士·维尔格 |
| `dlc1/creatures/wl_virg_boss.glb` | 长副本A首领维尔格·正式绑骨首领件（A9 接入游戏：52 骨 + 巨剑 / 塔盾 + 12 段逐招动作） |

### 写实职业 / 精英（models_hd）（17）

| 文件 | 内容 |
|---|---|
| `models_hd/LUX_Alchemy.glb` | 比赛版写实炼金投弹手：概念图 → 四视图 → G1 多图生 3D（4339196（第二版直臂四视图；第一版 4338189 屈肘绑骨失败）） |
| `models_hd/LUX_Alchemy40.glb` | 炼金 40 级原版套装：Rhett 自绑 → 05 rigfix UE 骨名，52 骨，md5 ff977c47，11-04 22:40 第 |
| `models_hd/LUX_Chrono.glb` | 比赛版写实时砂行者：概念图 → 四视图 → G1 多图生 3D（4338200）→ Lux3D 自动绑骨（结果 URL 直绑）→ tools |
| `models_hd/LUX_Chrono40.glb` | 时砂 40 级原版套装：05 线四视图 → G1 4651119 → humanoidAutoRig → lux3d-rigfix（UE 骨 |
| `models_hd/LUX_Coffin.glb` | 比赛版写实负棺人：概念图 → 四视图 → G1 多图生 3D（4339798（四视图去掉背棺，铁棺另做武器））→ Lux3D 自动绑骨（结果 |
| `models_hd/LUX_Coffin40.glb` | 负棺人 40 级原版套装：05 线四视图 → G1 4651531 → humanoidAutoRig 4651776 → lux3d-ri |
| `models_hd/LUX_E_EchoForeman.glb` | 05 交 01（Rhett 11-05 19:47 批）：Rhett 网页手绑 → 权重转移到 G1 显示件 → rigfix UE 骨名， |
| `models_hd/LUX_E_EchoPriest.glb` | 05 交 01（Rhett 11-05 19:47 批）：Lux3D API 绑骨 → 权重转移到 G1 显示件 → rigfix UE 骨 |
| `models_hd/LUX_E_MirrorCaptain.glb` | 05 交 01（Rhett 11-05 19:47 批）：Rhett 网页手绑 → 权重转移到 G1 显示件 → rigfix UE 骨名， |
| `models_hd/LUX_E_MirrorKnight.glb` | 05 交 01（Rhett 11-05 19:47 批）：Rhett 网页手绑 → 权重转移到 G1 显示件 → rigfix UE 骨名， |
| `models_hd/LUX_E_SilentMonk.glb` | 05 交 01（Rhett 11-05 19:47 批）：Lux3D API 绑骨 → 权重转移到 G1 显示件 → rigfix UE 骨 |
| `models_hd/LUX_Hunter.glb` | 比赛版写实灵契猎手：概念图 → 四视图 → G1 多图生 3D（4338203）→ Lux3D 自动绑骨（结果 URL 直绑）→ tools |
| `models_hd/LUX_Hunter40.glb` | 猎手 40 级原版套装：Rhett 自绑 → 05 rigfix UE 骨名，52 骨，md5 e66c0572，11-04 22:40 第 |
| `models_hd/LUX_Mage.glb` | 比赛版写实法师：概念图 → 四视图 → G1 多图生 3D（4338179）→ Lux3D 自动绑骨（结果 URL 直绑）→ tools/l |
| `models_hd/LUX_Mage40Robe.glb` | 法师 40 级「潮汐长袍」外观：05 线严格 T 设定图 → Lux3D humanoidAutoRig（任务 4644816，52 骨同  |
| `models_hd/LUX_Warrior.glb` | 比赛版写实战士：Lux3D 生成 + Lux3D 自动绑骨，骨名改 UBC 同名后复用 UAL / Mixamo 动作 |
| `models_hd/LUX_Warrior40.glb` | 战士 40 级原版套装：Rhett 自绑 → 05 rigfix UE 骨名，52 骨，md5 6d09ae05，11-04 22:40 第 |

### 武器（回退 KayKit / 程序化武器）（25）

| 文件 | 内容 |
|---|---|
| `dlc1/creatures/w40_alchemy_dissolve.glb` | 40 级暗金 炼金「蚀骸药瓶」 |
| `dlc1/creatures/w40_alchemy_swallow.glb` | 40 级暗金 炼金「吞潮试剂匣」 |
| `dlc1/creatures/w40_chrono_owe.glb` | 40 级暗金 时砂「赊刻之轮」 |
| `dlc1/creatures/w40_chrono_repay.glb` | 40 级暗金 时砂「还时沙漏」 |
| `dlc1/creatures/w40_coffin_sleepless.glb` | 40 级暗金 负棺人「不眠棺」 |
| `dlc1/creatures/w40_hunter_bow_b.glb` | 40 级暗金 猎手「鹰契」弓（由 _src_05/w40_hunter_bow.glb 按连通岛本地拆出，tools/split-glb-i |
| `dlc1/creatures/w40_hunter_quiver.glb` | 40 级暗金 猎手「鹰契」箭袋（同上拆出，背挂） |
| `dlc1/creatures/w40_hunter_triad.glb` | 40 级暗金 猎手「三魂同契」 |
| `dlc1/creatures/w40_mage_clash.glb` | 40 级暗金 法师「相冲星仪」 |
| `dlc1/creatures/w40_warrior_ebb.glb` | 40 级暗金 战士「偿潮」 |
| `props/weapon_bell_shield.glb` | 比赛版战士副手：钟面盾 |
| `props/weapon_bell_staff.glb` | 比赛版法师武器：倒钟法杖 |
| `props/weapon_bell_sword.glb` | 比赛版战士武器：钟格长剑 |
| `props/weapon_flask.glb` | 比赛版炼金投弹手武器：魂光药剂 |
| `props/weapon_iron_coffin.glb` | 比赛版负棺人武器：藤壶铁棺 |
| `props/weapon_rock_axe.glb` | 比赛版武器：岩刃战斧 |
| `props/weapon_rock_dagger.glb` | 比赛版武器：黑曜匕首 |
| `props/weapon_rock_greataxe.glb` | 比赛版武器：裂地巨斧 |
| `props/weapon_rock_greatsword.glb` | 比赛版武器：暗岩巨剑 |
| `props/weapon_rock_mace.glb` | 比赛版武器：熔核战锤 |
| `props/weapon_rock_orb.glb` | 比赛版副手：熔岩法球 |
| `props/weapon_rock_tome.glb` | 比赛版副手：暗岩典籍 |
| `props/weapon_rock_wand.glb` | 比赛版武器：余烬魔杖 |
| `props/weapon_soul_glaive.glb` | 比赛版灵契猎手武器：兽魂契刃 |
| `props/weapon_time_chakram.glb` | 比赛版时砂行者武器：时轮刃 |

### 场景件（回退代码场景）（43）

| 文件 | 内容 |
|---|---|
| `dlc1/props/scene_bell.glb` | 沉钟海岸 巨钟地标（复用为小钟/落钟/抉择之钟） |
| `dlc1/props/scene_belltower.glb` | 无声钟楼 主体 |
| `dlc1/props/scene_camp_anchor.glb` | 营地 A：生锈铁锚（藤壶 + 短铁链） |
| `dlc1/props/scene_camp_anvil.glb` | 营地 A：铁砧（木墩底座） |
| `dlc1/props/scene_camp_barrel.glb` | 营地 A 沉船拾荒营：藤壶木桶（Turbo 质量测试） |
| `dlc1/props/scene_camp_coalbasket.glb` | 营地 A：木栅煤筐 |
| `dlc1/props/scene_camp_crates.glb` | 营地 A：沉船货箱两只叠放 |
| `dlc1/props/scene_camp_figurehead.glb` | 营地 A：船首像（女性木雕、彩漆剥落、铜绿） |
| `dlc1/props/scene_camp_firering.glb` | 营地 A：篝火石圈 + 交叉木柴（火焰程序化） |
| `dlc1/props/scene_camp_lamppost.glb` | 营地 A：吊灯木柱 + 黄铜船灯 |
| `dlc1/props/scene_camp_noticeboard.glb` | 营地 A：告示板 |
| `dlc1/props/scene_camp_palisade.glb` | 营地 A：绳扎尖头浮木栅栏段 |
| `dlc1/props/scene_camp_rope.glb` | 营地 A：麻绳卷 |
| `dlc1/props/scene_camp_stall.glb` | 营地 A：布篷商摊 |
| `dlc1/props/scene_camp_tent.glb` | 营地 A：破帆布帐篷 |
| `dlc1/props/scene_camp_weaponrack.glb` | 营地 A：船木武器架 |
| `dlc1/props/scene_camp_wreckwall.glb` | 营地 A：沉船木料围墙段 |
| `dlc1/props/scene_chain.glb` | 无声钟楼 垂链 |
| `dlc1/props/scene_gatebell.glb` | 无声钟楼 门架裂钟 |
| `dlc1/props/scene_invertedtower.glb` | 镜渊城 倒挂钟楼 |
| `dlc1/props/scene_mirrorframe.glb` | 镜渊城 镜框 |
| `dlc1/props/scene_reefspire.glb` | 沉钟海岸 礁柱 |
| `dlc1/props/scene_ruins.glb` | 镜渊城 碎钟断柱组 |
| `dlc1/props/scene_sea_bell.glb` | 镜渊城海底地面：倾倒半埋的铜钟 |
| `dlc1/props/scene_sea_chain.glb` | 镜渊城海底地面：断锁链堆 |
| `dlc1/props/scene_sea_kelp.glb` | 镜渊城海底地面：海草丛（顶点着色器摇摆） |
| `dlc1/props/scene_sea_rock.glb` | 镜渊城海底地面：藤壶珊瑚礁石（散布） |
| `dlc1/props/scene_shipwreck.glb` | 沉钟海岸 沉船 |
| `dlc1/props/scene_wl_anchor.glb` | 长副本A场景件：码头锈锚 |
| `dlc1/props/scene_wl_bell_cage.glb` | 长副本A场景件：井口钟笼 |
| `dlc1/props/scene_wl_chain_hammer.glb` | 长副本A场景件：尾王钟锤锁链 |
| `dlc1/props/scene_wl_chapel_arch.glb` | 长副本A地标：礼拜堂断拱 + 玫瑰窗残框 |
| `dlc1/props/scene_wl_cracked_bell.glb` | 长副本A场景件：裂钟 |
| `dlc1/props/scene_wl_ferry_boat.glb` | 长副本A地标：黑水摆渡船（替换方块占位） |
| `dlc1/props/scene_wl_frozen_spire.glb` | 长副本A地标：冰封钟楼尖（底部冰块分件换半透明材质） |
| `dlc1/props/scene_wl_lantern.glb` | 长副本A场景件：萨琳灵魂灯笼 |
| `dlc1/props/scene_wl_well_bell.glb` | 长副本A地标：井口悬钟（悬在码头西北深渊上空） |
| `props/forge_anvil.glb` | 铸造台：铁匠铺铁砧（首次 Turbo 连通测试） |
| `scene/raidA_bell_cage.glb` | raidA 场景地标件：栈道钟笼含开门铸铁拱门框（Rhett 11-03 23:37 批 4 件 80） |
| `scene/raidA_chapel_arch.glb` | raidA 场景地标件：礼拜堂断拱玫瑰窗残框（Rhett 11-03 23:37 批 4 件 80） |
| `scene/raidA_ferry_boat.glb` | raidA 场景地标件：黑水摆渡船（替换方块占位；Rhett 11-04 01:58 追加批 300） |
| `scene/raidA_frozen_spire.glb` | raidA 场景地标件：冰封钟楼尖（Rhett 11-03 23:37 批 4 件 80） |
| `scene/raidA_well_bell.glb` | raidA 场景地标件：井口悬钟（Rhett 11-03 23:37 批 4 件 80） |

### 未接入游戏（试验件，本来就不打包）（24）

| 文件 | 内容 |
|---|---|
| `creatures/wl_ferry_death_apose.glb` | 首领精细动作对比试点：可绑骨A字姿势摆渡死渡（Lux3D 自动绑骨用） |
| `creatures/wl_ferry_death_fit.glb` | 首领绑骨对比：贴身外套版摆渡死渡（Lux3D 自动绑骨资格试验） |
| `creatures/wl_ferry_death_t.glb` | 首领绑骨对比：严格T字四视图版摆渡死渡 |
| `creatures/wl_ferry_death_t_rigged.glb` | 死渡 Lux3D 严格 T 字绑骨件（v1.2.73 绑骨重做前的试验件，补登记以恢复比赛版构建） |
| `dlc1/_src_05/w40_hunter_bow.glb` | 05 原件：鹰契弓 + 箭袋同网格（不进构建，只作拆分来源） |
| `dlc1/creatures_pilot/_archive_Apose/wl_sarin_t_Apose.glb` | raidA 萨琳 G1 中间件（**A 字，不合格归档**，Rhett 11-02 16:42） |
| `dlc1/creatures_pilot/wl_ferry_death_boss.glb` | 摆渡死渡 v2 首领化原件（全分辨率母版，不进构建；budget.mjs 从它压出 creatures/ 版） |
| `dlc1/creatures_pilot/wl_ferry_life_boss.glb` | 摆渡生渡白灰版 v2 原件（母版，不进构建） |
| `dlc1/creatures_pilot/wl_gordon_boss.glb` | 戈尔顿 v4 首领化成品（Rhett 11-01 验收；未接入游戏，A9 接入时压法线/自发光到 1024） |
| `dlc1/creatures_pilot/wl_gordon_t_rig15k.glb` | 戈尔顿绑骨件原样（远景/低画质 LOD） |
| `dlc1/creatures_pilot/wl_gordon_t_rigged.glb` | 长副本A首领戈尔顿 T 字绑骨显示件（近景 LOD） |
| `dlc1/creatures_pilot/wl_morvis_rigged.glb` | raidA 首领莫尔维斯本地精绑件（非人形 24 骨 + 13 段专属动作 + 深渊幽魂绿诱饵灯/发光脉络自发光；未接入游戏） |
| `dlc1/creatures_pilot/wl_sarin_boss.glb` | raidA 首领萨琳首领化成品（未接入游戏；A9 接入时按首领预算压） |
| `dlc1/creatures_pilot/wl_sarin_t.glb` | 萨琳 T 字显示件 |
| `dlc1/creatures_pilot/wl_sarin_t_rigged.glb` | raidA 萨琳严格 T 字绑骨件（权重转移到 4 万面显示件，首领化前；11-03 补登记） |
| `dlc1/creatures_pilot/wl_virg_boss.glb` | raidA 首领维尔格首领化成品（未接入游戏；A9 接入时按首领预算压） |
| `dlc1/creatures_pilot/wl_virg_t.glb` | raidA 维尔格 T 字重做 G1 中间件（绑骨前） |
| `dlc1/creatures_pilot/wl_virg_t_rigged.glb` | raidA 维尔格 T 字绑骨件（权重转移到 4 万面显示件，首领化前） |
| `models_hd/LUX_Alchemy_raw.glb` | 比赛版写实炼金投弹手（原始件，绑骨前；第二版直臂） |
| `models_hd/LUX_Chrono_raw.glb` | 比赛版写实时砂行者（原始件，绑骨前） |
| `models_hd/LUX_Coffin_raw.glb` | 比赛版写实负棺人（原始件，绑骨前；铁棺另做武器） |
| `models_hd/LUX_Hunter_raw.glb` | 比赛版写实灵契猎手（原始件，绑骨前） |
| `models_hd/LUX_Mage_raw.glb` | 比赛版写实法师（原始件，绑骨前） |
| `models_hd/LUX_Warrior_raw.glb` | 比赛版写实战士 Lux3D 绑骨件（约 1.5 万面，52 骨 UBC 骨名；显示件 LUX_Warrior.glb 的权重来源） |

### 离线武器库（8）

assets_forgelib/lib_4342723 / 4390706 / 4475661 / 4389649 / 4390018 / 4394070 / 4467036 / 4474692（取自 Lux3D 账户）：停用后桌面版铸造台没有离线武器库列表。

## 验证记录（11-28，非实机）

- tsc（src/web、根工程含 dlc、arena）0 错误。
- 比赛版 DLC 构建 `HERO2_GLB=… node build-web.mjs --assets=aholo --dlc=dlc1`：日志「比赛包 222 个 Lux3D 模型不嵌入」，产物资产表里无 Lux3D 键；内容包表只剩 dlc1_npc_charon / iola / moyan / raw_iola3d；hd 表 = UBC/UAL/Mixamo + Hero2；单页 228 MB。
- bellbeat:parity：默认 33736f2b、BELL_OFF=bellbeat 8600bfee，与改前相同（core 层不涉及渲染）。
- test/lux3d_e2e.mjs：默认进游戏主角 = Hero2 ✓（60 只怪已刷出、无报错）；**截图未完成**：DLC 比赛版标题画面在 startGame 后仍盖在最上层（两次一样，按规则停手），待修测试脚本或实机截图。
