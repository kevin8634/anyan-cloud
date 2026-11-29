// 修材质：Blender 导出时只带了反照率 + 单张金属/粗糙（两张图共用一个槽），法线丢失。
// 这里用 N4D 原始贴图重建：metallicRoughness = G 粗糙度 + B 金属度；normalTexture = 原法线；去掉 OBJ 带来的 KHR_materials_specular。
// 用法（在 /workspace/work/beat 下跑，借它的 node_modules）：node /workspace/work/n4d/fixmat.mjs in.glb out.glb texdir
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const [src, out, dir] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const m = doc.getRoot().listMaterials()[0];
const rough = await sharp(`${dir}/tex_roughness.png`).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
const metal = await sharp(`${dir}/tex_metallic.png`).extractChannel(0).raw().toBuffer();
const { width: W, height: H } = rough.info; const px = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) { px[i * 3] = 255; px[i * 3 + 1] = rough.data[i]; px[i * 3 + 2] = metal[i]; }
const mrPng = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
const nrmPng = await sharp(`${dir}/tex_normal.png`).removeAlpha().png().toBuffer();
const old = m.getMetallicRoughnessTexture();
const mr = doc.createTexture('hero2_mr').setImage(mrPng).setMimeType('image/png');
const nr = doc.createTexture('hero2_nrm').setImage(nrmPng).setMimeType('image/png');
m.setMetallicRoughnessTexture(mr).setMetallicFactor(1).setRoughnessFactor(1).setNormalTexture(nr).setNormalScale(1);
for (const e of m.listExtensions()) if (e.extensionName === 'KHR_materials_specular') m.setExtension('KHR_materials_specular', null);
if (old && old.listParents().length <= 1) old.dispose();
await io.write(out, doc);
console.log('材质修好', out);
