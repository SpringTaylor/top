# Changelog

本文件记录项目的重要变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [Unreleased]

## [0.1.0] - 2025-09-05

### Added

- 新增 `package.json`：项目元信息与 `npm test`（`node --test`）、`npm run serve` 脚本。
- 新增 `.gitignore`：忽略 `.DS_Store`、`node_modules/`、日志、覆盖率与编辑器临时文件。
- 新增 `src/config.js`（全局 `SketchConfig`）：集中管理画布尺寸、会话时长、图片/视频清单、7 个交互热点、进度条与眼睛参数。
- 新增 `src/assets.js`（全局 `SketchAssets`）：统一负责素材加载、缺失素材告警、激活热点视频的互斥播放控制，支持注入 p5 对象以便测试。
- 新增 `src/sketch.js`（全局 `SketchApp`）：封装状态机与 p5 生命周期，抽离 `findHotspotAt`、`computeAspectFit`、`computeProgressVertices` 三个纯函数并补充输入边界处理。
- 新增单元测试：`test/config.test.mjs`、`test/assets.test.mjs`、`test/sketch.test.mjs`、`test/sketch-lifecycle.test.mjs`，共 24 个用例。
- 新增 `README.md`：说明目录结构、模块职责与加载顺序、运行方式、交互说明、配置调整方法与测试方式。
- 新增 `CHANGELOG.md`。

### Changed

- 根目录 `sketch.js` 由 176 行的单体脚本重构为薄入口，只把 `SketchApp` 的生命周期转发为 p5 全局函数；原逻辑迁入 `src/` 模块。
- `index.html` 按 `src/config.js` → `src/assets.js` → `src/sketch.js` → `sketch.js` 的顺序加载脚本，并补充 `<title>` 与 `<meta charset>` 声明位置。
- 配置数据与渲染逻辑解耦：热点坐标、视频框与素材文件名不再散落在绘制函数中。
- 对缺失素材、无效视频尺寸、非法进度值等边界情况补充了空值判断与一次性告警，避免运行时报错。

### Removed

- 移除对 macOS 元数据文件 `.DS_Store` 的版本控制跟踪（并加入 `.gitignore`）。
