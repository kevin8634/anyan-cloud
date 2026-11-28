// ======================================================================
// 潮渊钟井首领 · 纯代码生成写实模型：名单（只依赖 three 与 cgboss_kit，独立预览页也直接用它）
// ======================================================================
import type { CgModel } from './cgboss_kit';
import { makeGordon } from './cgboss_gordon';
import { makeSarin } from './cgboss_sarin';

export interface CgEntry { name: string; make: () => CgModel }
export const CG_MODELS: Record<string, CgEntry> = {
  wl_gordon: { name: '锈锚屠夫 · 戈尔顿', make: makeGordon },
  wl_sarin: { name: '溺潮女巫 · 萨琳', make: makeSarin },
};
