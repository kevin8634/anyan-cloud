// 11-28 Lux3D 资产停用（Rhett 11-27 19:47，见 src/web/lux3d.ts）：内容包资产表 PACK_CREATURE_GLB 里的 Lux3D 怪物 / 场景件 / 首领绑骨件 / 40 级暗金武器，
// 在包内任何模块读表之前删掉（boot.ts 第一行 import）。默认停用，?on=lux3d 恢复（构建需 --lux3d）。11-28 22:05 起伊奥拉 / 卡戎 / 墨言也停用（回退原 KayKit / 回响装扮 / 立片）。
import { lux3dStrip } from '../../web/lux3d';
import { PACK_CREATURE_GLB } from './creatures.gen';

const gone = lux3dStrip(PACK_CREATURE_GLB as Record<string, unknown>);
if (gone.length) console.info(`Lux3D 停用：内容包资产表去掉 ${gone.length} 件（?on=lux3d 恢复）`);
