// ========== 11-28 职业模型开关（Rhett 11-28 22:05） ==========
// chibi（默认开）：除战士、法师外的职业（时砂 / 炼金 / 内容包职业：灵契猎手、负棺人……）在没有自己的写实件时用原来的 KayKit 大头（Q 版）模型，
//   不再回退到 UBC 写实底座；?off=chibi 回到 UBC 写实回退。写实件（?on=lux3d 恢复的 LUX_* 职业模型）在时照旧优先。
// 本文件不 import 任何东西（models / chars / rig 都可读）。
const q = (re: RegExp, dflt: boolean): boolean => { try { return typeof location !== 'undefined' ? re.test(location.search) : dflt; } catch { return dflt; } };
export const CHIBI_ON: boolean = !q(/(?:^|[?&])off=[^&]*\bchibi\b/, false);
// cgchar（默认开）：战士、法师用代码程序化生成的写实模型（cgchar.ts，运行时生成，不读模型文件）；?off=cgchar 回上一状态（战士 Hero2、法师原回退）。
// ?on=hero2：战士换回 Hero2 对比（Hero2 需构建时 HERO2_GLB 内嵌）。
export const CGCHAR_ON: boolean = !q(/(?:^|[?&])off=[^&]*\bcgchar\b/, false);
// cgchar2（默认开，11-29）：战士用第二版代码生成模型（cgchar2.ts：封闭头盔 + 分层板甲 + 导体金属 + 环境反射 + 顶点 AO）；?off=cgchar2 回第一版（6925d0e）。
export const CGCHAR2_ON: boolean = !q(/(?:^|[?&])off=[^&]*\bcgchar2\b/, false);
// charA（默认开，11-29）：战士用 WarriorA、法师用 MageA（N4D 多视图生成 → 本地自动绑骨，Mixamo 骨架改 UBC 骨名，手指每指 3 节）；
//   模型构建时 WARRIORA_GLB / MAGEA_GLB 才内嵌，没内嵌 / 没加载成功自动回落；?off=charA 回原行为（cgchar2 / cgchar）。
export const CHARA_ON: boolean = !q(/(?:^|[?&])off=[^&]*\bcharA\b/, false);
// charAnim（默认开，11-29）：A 组角色用自带的免费动作集（GLB 内嵌 AW_* / AM_* 片段：Kevin Iglesias 近战 / 施法 / 基础 + Motifect + Rokoko，Blender 重定向到本骨架）；
//   ?off=charAnim 回 commit (a) 状态（A 组模型照旧，动作走 UBC + Mixamo 动作库）。
export const CHARANIM_ON: boolean = !q(/(?:^|[?&])off=[^&]*\bcharAnim\b/, false);
/** A 组角色模型键 */
export const CHARA_MODELS = ['WarriorA', 'MageA'];
export const HERO2_ASKED: boolean = q(/(?:^|[?&])on=[^&]*\bhero2\b/, false);
/** 代码生成角色的模型键 */
export const CG_MODELS = ['CG_Warrior', 'CG_Mage'];
