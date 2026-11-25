// 节拍训练场打包：npm run arena → dist/arena/节拍训练场.html（单文件，内联 JS，双击即可打开，不读游戏美术包）
// 入口 arena/main.ts 只 import src/core 与 src/data（bell_beats / warrior / 本体首领），任何 src/dlc 或 src/web 的引用直接报错
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'fs';
import { resolve } from 'path';

const guard = {
  name: 'arena-guard',
  setup(b) {
    b.onResolve({ filter: /.*/ }, a => {
      if (a.kind === 'entry-point' || !a.path.startsWith('.')) return;
      const p = resolve(a.resolveDir, a.path);
      if (p.includes(`${resolve('src/dlc')}`) || p.includes(`${resolve('src/web')}`)) return { errors: [{ text: `训练场不允许引用 ${a.path}（${a.importer}）` }] };
    });
  },
};
const r = await build({
  entryPoints: ['arena/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', minify: true, legalComments: 'none',
  charset: 'utf8', treeShaking: true, plugins: [guard], define: { 'process.env.NODE_ENV': '"production"' }, metafile: true, logLevel: 'warning',
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('arena/index.html', 'utf8').replace('<script>/*__ARENA_JS__*/</script>', () => `<script>${js}</script>`);
mkdirSync('dist/arena', { recursive: true });
const out = 'dist/arena/节拍训练场.html';
writeFileSync(out, html);
const ins = Object.entries(r.metafile.inputs).map(([k, v]) => [k, v.bytes]);
const three = ins.filter(([k]) => k.includes('node_modules/three')).reduce((s, [, b]) => s + b, 0);
console.log(`${resolve(out)}  ${(statSync(out).size / 1024).toFixed(1)} KB（JS ${(js.length / 1024).toFixed(1)} KB；源码输入 ${ins.length} 个，其中 three ${(three / 1024).toFixed(0)} KB 未压缩）`);
