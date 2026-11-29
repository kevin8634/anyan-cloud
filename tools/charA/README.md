# n4d/A：A 组角色 WarriorA / MageA（11-29）

## 生成（Neural4D 多视图 → 3D）
| 角色 | task id | 子 uuid | 积分 | 输入 |
|---|---|---|---|---|
| 战士 | e30bae9d-1538-496c-94f5-fc9a27a404d4 | 4c123216-5ace-4d47-99c4-aafa0d9df127 | 30 | gen8/w.png 四视图裁切 w_v_{front,back,left,right}.png |
| 女法师 | cb6e17fb-001c-4dc7-a803-1ee26527d810 | c6f87be0-2415-43be-8cae-e6b28a1a0725 | 30 | gen8/m.png 四视图裁切 m_v_*.png |

- 模型 dreamtech/neural4d-2.5，multi_view_to_3d，pose=auto（出来是 A 姿势），三角面 50 万，with_texture + with_pbr。共 60 积分，各 1 次，未做格式转换（转换另收 10 积分，没用）。
- 查询接口：`GET /openapi/v1/tasks/task-info?id=<task id>`（`/3dmodels/generations/<id>` 和 `/tasks/<id>` 都是 404）。任务回包存 `<task id>.task.json`（含签名下载链接，有效期到 2026-12 初）。
- 原始件：w_raw/w.glb、m_raw/m.glb（GLB，50 万三角，内嵌 4096 jpg：albedo + metallicRoughness 打包图；**没有单独法线图**），贴图拆出到 *_raw/tex_albedo.jpg、tex_mr.jpg，N4D 预览 *_raw/thumb.jpg。
- 原始预览（Blender Cycles）：preview/w_raw_*.png、m_raw_*.png、*_raw_sheet.jpg、w_raw_hands.jpg（手指：战士五指分开、指缝清楚；法师右手五指分开，左手无名 / 小指在网格上并在一起）。

## 流水线（与 Hero2 同路：Blender 绑骨 → beat/tools/lux3d-rigfix.mjs）
1. `blender -b --factory-startup -P rig_A.py -- <raw.glb> <w|m>_rig.glb <warrior|mage> 68000`
   - 归一身高 1.8 m；减面到 ≤ 6.8 万（手部 0.075H 范围少减，保指形）；
   - 关节点：腿按脚印 / 膝截面，躯干按截面中心，手臂中心线拟合（法师宽袖：用截面上沿），腕 = 最细截面（法师：手部皮肤块近端）；
   - 手指：从腕环出发的测地距离局部极大 = 指尖；拇指 = 最靠前（-Y）的指尖，其余四指由前到后排 = 食 / 中 / 无名 / 小；每指 3 节 + 指尖端骨；
   - 骨架：Mixamo 命名 mixamorig:*，65 根（与 Hero2 同）；
   - 权重：热扩散自动权重（法师网格多层布料 → 热扩散整体失败，自动改为「骨段距离反比⁴ 取最近 3 根 + 沿网格平滑 8 轮」兜底）；
   - 手部重分：离手骨段 ≤ 0.02H 的点按最近指骨（σ=4.5 mm 高斯，次近骨差 > 4 mm 直接单骨）→ **指与指不粘**；腕口 12 mm 过渡给前臂；
   - 下摆（罩袍 / 长袍）：腰以下、离腿轴较远的布片 → 按离两腿距离分给 左/右 UpLeg（膝下一半给 Leg），腰带附近渐变给 Hips；
   - 法师长发：浅色低饱和、在身后、0.40H–0.90H → Hips–Spine–Spine1–Spine2–Neck–Head 链按高度渐变；宽袖 → 上臂 / 前臂；
   - 限 4 骨归一 → *_rig.glb（+ *_rig.blend 供重定向，*_rig_landmarks.json 关节点，*_rig_pc.npy 点云）。
2. 动作：`blender -b <w|m>_rig.blend -P anim/retarget.py -- anim/<w|m>_jobs.json <w|m>_anim.glb`（片段表 anim/jobs.py 生成）。
   - 世界空间重定向：目标世界旋转 = Q·Ws(t)·(Q·Rs)⁻¹·A·Rt（A = 绑定姿势骨方向差，解决源 T/A 姿势与本模型 A 姿势不同；Q = 朝向对齐）；髋位移按髋高比例，水平位移去掉（原地）；30 fps；手指全部重定向。
   - 源骨架：Kevin Iglesias（B-*，女版 B-root 带单位换算关键帧，已处理）/ Motifect（髋 = 骨架物体）/ Rokoko Mixamo（长录像，按手部运动量自动截最活跃的 1.8–2.4 秒段）。
3. `cd beat && LUX_TRI=70000 LUX_TEX=2048 node tools/lux3d-rigfix.mjs <w|m>_anim.glb WarriorA.glb|MageA.glb`：骨名改 UBC（52 根映射，13 根末端骨保留原名，同 Hero2）、贴图 webp 2048、meshopt。fixmat.mjs 这次不需要（N4D GLB 自带 metallicRoughness 打包图，Blender 导出保留；无法线图可补）。

## 产物（不进 git）
| 文件 | 三角形 | 顶点 | 骨 | 内嵌动作 | 大小 |
|---|---|---|---|---|---|
| WarriorA.glb | 62,804 | 31,526 | 65 | 28（AW_*） | 5.5 MB |
| MageA.glb | 64,400 | 31,820 | 65 | 46（AM_*） | 7.1 MB |

## 游戏接入（wip/bellbeat，未推送）
- 构建：`WARRIORA_GLB=/workspace/work/n4d/A/WarriorA.glb MAGEA_GLB=/workspace/work/n4d/A/MageA.glb bash …/work/hud2/build_web.sh`（不设变量 → 产物与之前相同，自动回落）。
- 提交 (a) 8a36956 模型 + 绑骨接入：`?off=charA` 回原行为（战士 cgchar2 / 法师 cgchar）。
- 提交 (b) 动作集：`?off=charAnim` 只关自带动作（模型仍是 A 组，动作回 UBC + Mixamo 动作库）。
- 测试：`node test/charA_e2e.mjs web/index.html <输出目录>`（SwiftShader，非实机）。

## 动作对照（逻辑槽 → 片段；a|b = 每次随机挑一个；缺的回退原 UBC 表）
战士 WarriorA（clipSet warrior）
| 槽 | 片段 | 来源 |
|---|---|---|
| idle | AW_Idle（武器放松时 AW_IdleRelax） | Kevin 近战 CombatIdle1H / 基础 Idle01 |
| run / walk | AW_Run / AW_Walk | Kevin 基础 |
| attack1 / 2 / 3（普攻三连） | AW_Atk1H_R / AW_MagicSlash / AW_AtkPolearm | Kevin 1H 右 / Motifect 魔剑斩 / Kevin 长柄突刺 |
| heavy | AW_Atk2H \| AW_Leap \| AW_Slam | Kevin 双手 / Motifect 跃斩、双拳砸地 |
| spin | AW_Spin | Motifect 360 回旋 |
| cast / castLong / channel | AW_Stomp / AW_PowerUp / AW_Block | Motifect 符文踏地 / 蓄力 / 重盾格挡 |
| shoot、punch | AW_ShieldBash | Motifect 盾击 |
| dash | AW_Roll | Motifect 闪避翻滚 |
| hit / death / cheer | AW_Hit / AW_Death / AW_Enchant | Kevin 受击、死亡 / Motifect 附魔 |
| 备用（playClip 可直接用） | AW_Atk1H_L、AW_AtkShield、AW_Idle2H、AW_Sprint、AW_Jump、AW_DashL/R、AW_Charge、AW_Claw | |

法师 MageA（clipSet mage）
| 槽 | 片段 | 来源 |
|---|---|---|
| idle | AM_Idle（放松 AM_Idle2） | Kevin 施法包 |
| run / walk | AM_Run / AM_Walk | Kevin |
| attack1 / 2 / 3 | AM_Direct1H_R / AM_Direct1H_L / AM_Direct2H | Kevin 定向施法 右手 / 左手 / 双手 |
| heavy（AoE） | AM_AreaBlast \| AM_R_Blast \| AM_Gravity | Motifect 范围爆 / Rokoko 巨型能量冲击 / Motifect 重力压 |
| spin | AM_Omni | Kevin 全向施法 |
| cast | AM_Fireball \| AM_IceSpike \| AM_Lightning \| AM_R_Fireball | Motifect ×3 / Rokoko 火球 |
| castLong | AM_R_Strange \| AM_Summon | Rokoko 奇异术 / Motifect 黑暗召唤 |
| channel | AM_CastIdle | Kevin 施法待机（引导） |
| shoot | AM_Direct1H_R \| AM_R_Snap \| AM_WindBlast | Kevin / Rokoko 响指 / Motifect 风爆 |
| punch | AM_R_Snap | Rokoko |
| dash | AM_Blink | Motifect 幻影闪现 |
| hit / death / cheer（增益） | AM_Hit \| AM_HitB / AM_Death / AM_Heal \| AM_Barrier | Kevin / Motifect 自疗、护盾 |
| 备用 | AM_Idle3、AM_CastEnter/Exit、AM_Call1H、AM_Teleport、AM_Absorb、AM_TimeStop、AM_RuneStomp、AM_FloatIdle、AM_Levitate、AM_RaiseDead、AM_Ritual、AM_DashL/R、AM_Roll、AM_Sprint、AM_R_Shield、AM_R_Explosion、AM_R_Wand、AM_R_Force | |

另：两职业原 UBC / UAL / Mixamo 重定向片段仍在动作池里（战士池共 77 段）。Rapa 包未用（许可未核实）。

## 截图（非实机，SwiftShader）
shots/：warriorA_idle / attack1 / heavy / hand，mageA_idle / attack3 / cast / hand；拼图 A_sheet.jpg。
Blender 动作检查图：preview/w_anim_check*.jpg、m_anim_check*.jpg；关节点图 preview/*_hand_plot.png、m_lm_plot.png。

## 已知问题
- 法师左手：N4D 网格上无名指与小指并成一根，小指骨按偏移补（权重上两指一起动）；右手五指正常。
- 法师网格多层布料，热扩散失败 → 用距离反比兜底权重：长袍 / 宽袖大幅动作时可能有穿插、拉伸（尤其 AM_Call1H、死亡倒地）。
- 战士 Kevin 1H 攻击是空手动作（不握武器），游戏挂武器到 handslot 后握姿靠手指动画，未单独做握拳。
- Motifect 片段是 AI 生成动作，自动截取了运动量最大的窗口；个别（AW_Claw、AM_Ritual）首尾不循环，只当一次性动作用。
- 无单独法线图（N4D 这次只给 albedo + MR），近看细节靠反照率。
- 截图为 SwiftShader 软件渲染，光照 / 泛光与实机不同。
