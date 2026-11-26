// Castwright 联调关闭时的替身（默认构建用它替换 cwlink.ts，产物里没有任何 Castwright 代码；见 build-web.mjs --cw）
import type { ResolvedSkill } from '../core/types';
export const CW_ON = false;
export function cwInit(_h: unknown) {}
export function cwFrame(_rawDt: number) {}
export function cwCast(_s: ResolvedSkill) {}
