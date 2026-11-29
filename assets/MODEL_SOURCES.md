# 外部模型来源与授权（v1.2.0-m1 起）

> 本表 = **原有资产包（base）**，商用默认。比赛（Aholo Lux3D）生成的资产一律放 assets_aholo/ 并登记在 assets_aholo/README.md，不进本目录、不覆盖本目录文件（规则：docs/交接.md 第 12 节）。

| 文件 | 用途 | 来源 | 作者 | 授权 | 可商用 | 替换状态 |
|---|---|---|---|---|---|---|
| assets/models/Knight.glb、Barbarian.glb、Mage.glb、Rogue.glb、Rogue_Hooded.glb + 贴图 | 「经典」角色模型（全部人形） | KayKit Character Pack: Adventurers | Kay Lousberg | CC0（KAYKIT_LICENSE.txt） | 是 | 保留为「经典」选项；逐模块被写实模型替换 |
| assets/models_hd/UAL_Mannequin.glb | 写实人形底座 + 动作（m1 战士）；保留 15 个动作（v1.2.17 +Hit_Head），meshopt 压缩（704 KB，13.7k 三角面） | Universal Animation Library [Standard]：https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip（Godot/AnimationLibrary_Godot_Standard.glb）；作者页 https://quaternius.com/packs/universalanimationlibrary.html | Quaternius | CC0 1.0 | 是，不用署名 | m1 使用；处理脚本 tools/optimize-hd.mjs |
| assets/models_hd/UBC_Male.glb、UBC_Female.glb | 写实人体底座（UE 命名 65 骨；UBC_Male = 写实战士，v1.2.4 起；UBC_Female = 写实法师，v1.2.18 起；UBC_Female 贴图已转 webp（tools/hd-webp.mjs，291 KB）） | Universal Base Characters [Standard]：https://quaternius.itch.io/universal-base-characters | Quaternius | CC0 1.0 | 是 | 待接入（tools/pack-ubc.mjs） |
| assets/models_hd/Outfit_Male_Ranger.glb、Outfit_Male_Peasant.glb | 游侠（战士、时砂行者）/ 平民（炼金投弹手，v1.2.18 起，贴图 webp 304 KB）服装；免费版无板甲 | Modular Character Outfits – Fantasy [Standard]：https://quaternius.itch.io/modular-character-outfits-fantasy | Quaternius | CC0 1.0 | 是 | 使用中 |
| （未入库）Bestiary Imp.glb、Puglin.glb，原包在 /workspace/work/assets_raw/Bestiary.zip | m5/m6/m8 怪物候选 | Bestiary – Dungeon Monsters Kit [Standard]：https://quaternius.itch.io/bestiary-dungeon-monsters-kit | Quaternius | QAL v1.0（非 CC0：可商用、免署名、不可转售素材） | 是 | 未使用 |
| assets/models_hd/Mixamo_Anims.glb | 写实模型动作库（v1.2.17）：只有骨架 + 16 个动作（剑盾待机 / 斩 / 攻击、大剑斩、下劈、单手 / 双手施法、持续施法、投掷、拉弓、瞄准后坐、受击、死亡、跑、走、翻滚），688 KB；骨架绑定姿势取自 Paladin J Nordstrom（T 姿势），运行时按骨骼方向对齐重定向到 UBC | Adobe Mixamo（https://www.mixamo.com），原始 FBX 在 /workspace/work/mixamo/（不进 git），转换脚本 tools/mixamo-anims.mjs | Adobe | Mixamo 条款：可免版税用于商业游戏 / 项目；原始动作 / 角色文件不可单独再分发 | 是 | 使用中（战士；法师 / 时砂 / 炼金动作表已配） |
| assets/creatures/sakar.glb、chiyi.glb | 流沙巨蠕、灰烬之龙 | TRELLIS 生成（本项目） | — | 本项目 | 是 | 不变 |

已于 m1b 取得（见上表）；原「待取得」记录（m1 未拿到，需要浏览器走 itch.io「自定价格 $0」下载，不用登录）：
- Universal Base Characters（https://quaternius.itch.io/universal-base-characters，CC0）
- Modular Character Outfits – Fantasy（https://quaternius.itch.io/modular-character-outfits-fantasy，CC0）
- Bestiary – Dungeon Monsters Kit（https://quaternius.itch.io/bestiary-dungeon-monsters-kit，QAL）
三者与 UAL 同一套 53 骨骼，拿到后放进 assets/models_hd/，在 src/web/rig.ts 的 HD_RIGS 加一行（共用 UAL_RIG）即可。
CC-BY 模型（Sketchfab）使用时必须写进制作名单。

（未入库，m3 候选）Mixamo 带皮肤角色 Paladin J Nordstrom（8.6 MB）、Knight D Pelegrini（10.4 MB）原始 FBX 在 /workspace/work/mixamo/；画风偏写实 PBR，与 Quaternius 是否统一待截图对比后决定（负棺人 / 战士重甲候选），入库前须减面压缩到 ≤ 1.5 MB。

v1.2.20（m4）：无新素材，素材表无变化（Mixamo 动作仍为 Mixamo_Anims.glb 里的 16 个）。
