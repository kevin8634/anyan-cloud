// ========== 11-28 职业模型开关（Rhett 11-28 22:05） ==========
// chibi（默认开）：除战士、法师外的职业（时砂 / 炼金 / 内容包职业：灵契猎手、负棺人……）在没有自己的写实件时用原来的 KayKit 大头（Q 版）模型，
//   不再回退到 UBC 写实底座；?off=chibi 回到 UBC 写实回退。写实件（?on=lux3d 恢复的 LUX_* 职业模型）在时照旧优先。
// 本文件不 import 任何东西（models / chars / rig 都可读）。
const q = (re: RegExp, dflt: boolean): boolean => { try { return typeof location !== 'undefined' ? re.test(location.search) : dflt; } catch { return dflt; } };
export const CHIBI_ON: boolean = !q(/(?:^|[?&])off=[^&]*\bchibi\b/, false);
