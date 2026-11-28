// 打包钟井首领代码生成模型的独立预览页（单文件 html）：node tools/cgboss/build_preview.mjs [输出目录=dist/cgboss]
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'fs';
import { resolve } from 'path';
const OUT = resolve(process.argv[2] || 'dist/cgboss'); mkdirSync(OUT, { recursive: true });
const r = await build({ entryPoints: ['tools/cgboss/preview.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', minify: false, logLevel: 'error' });
writeFileSync(`${OUT}/preview.html`, `<!doctype html><meta charset="utf-8"><title>cgboss</title><style>html,body{margin:0;background:#0c1316;overflow:hidden}</style><body><script>${r.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script></body>`);
console.log('预览页', `${OUT}/preview.html`);
