// ======================================================================
// 潮渊钟井首领 · 纯代码生成写实模型：名单（只依赖 three 与 cgboss_kit，独立预览页也直接用它）
// ======================================================================
import type { CgModel } from './cgboss_kit';
import { makeGordon } from './cgboss_gordon';
import { makeSarin } from './cgboss_sarin';
import { makeVirg } from './cgboss_virg';
import { makeFerryDeath, makeFerryLife } from './cgboss_ferry';
import { makeMorvis } from './cgboss_morvis';

export interface CgEntry { name: string; make: () => CgModel }
export const CG_MODELS: Record<string, CgEntry> = {
  wl_gordon: { name: '锈锚屠夫 · 戈尔顿', make: makeGordon },
  wl_sarin: { name: '溺潮女巫 · 萨琳', make: makeSarin },
  wl_virg: { name: '寒誓骑士 · 维尔格', make: makeVirg },
  wl_ferry_death: { name: '摆渡双子 · 死渡', make: makeFerryDeath },
  wl_ferry_life: { name: '摆渡双子 · 生渡', make: makeFerryLife },
  wl_morvis: { name: '深潮之喉 · 莫尔维斯', make: makeMorvis },
};
