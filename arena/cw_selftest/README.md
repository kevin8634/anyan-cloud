# Castwright 自检项目（训练场 / mock serve 用的测试数据，不是编辑器导出）

- 来源：Castwright 导出规格 v1 附带的 `examples/`（triple_slash 技能与时间轴、whirlwind 技能、项目文件、英文字符串）+ 试接分支附带的旋风斩时间轴。
- 为了自检打击感与节拍字段，**手工**把时间轴 hit 轨片段补成 `module: "hitFeel"` + `params`（字段按 hitfeel.schema.json；数值参照原示例 camera 轨的顿帧 / 震屏片段），
  并去掉了旧的 camera 轨顿帧 / 震屏 / 闪光片段（规格建议改用 hitFeel，避免重复）。三连斩三段另带节拍字段 v1 的 `params.beat`（第三段为判定点），时间轴根 `castAlign: "next"`，项目文件 `beat.previewBpm: 120`。
- 旋风斩数值改成游戏现值（伤害 45 abs、半径 4、冷却 6、消耗 20），模拟导入游戏后的项目，供 M1 热改验收（45→50、4→4.5）。
- 导出：`node arena/cw_mock_serve.mjs export arena/cw_selftest <输出目录>` → `bundle.json`（mock 导出器，按规格 §3.1 / §7.3 拼装；预设表为空，因为测试数据没用预设名）。
- `spec_examples/`：规格附带 examples/ 原样副本（未改动），自检里用来验证「原始示例时间轴没有 hitFeel 段」与单文件拖入。
