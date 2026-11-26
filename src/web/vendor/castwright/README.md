# Castwright 运行时（vendored，只在 `node build-web.mjs --cw` 构建里打进产物）

来源：Castwright 仓库（私有，github.com/kevin8634/castwright），原样复制，勿手改；升级时整目录替换。

| 文件 | 来源 | 许可 |
|---|---|---|
| vfx-three.js | packages/vfx-three/dist/vfx-three.js（@castwright/vfx-three 0.1.0） | Apache-2.0 |
| client.js / client.d.ts | packages/runtime-web/src/（协议客户端，零依赖） | Apache-2.0 |
| vfx-player.js / vfx-player.d.ts | packages/runtime-web/src/（特效播放器） | Apache-2.0 |

vfx-player.js 里的 `@castwright/vfx-three` 由 build-web.mjs 的 alias 指到本目录 vfx-three.js；three 用游戏自己那份（0.170）。
