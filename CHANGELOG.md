# Changelog

本文件记录项目的重要变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [Unreleased]

## [0.2.0] - 2025-11-06

### Added

- `src/config.js`：新增 `videoFit`（`aspect` / `stretch`）、`sceneStates`（`base` / `hover` / `active` / `popup`）与 `keys`（`activate` / `clear` / `reset`）共享枚举和交互键位配置。
- `src/config.js`：新增素材根路径 `assetBasePath`、眼睛绘制样式（`eyeFill`、`outlineColor`、`outlineWeight`、`pupilFill`），并导出 `validate()` 配置校验器；热点、视频框、颜色数组等嵌套配置全部冻结。
- `src/assets.js`：新增资源清单与路径解析 API：`normalizeBasePath`、`resolveAssetPath`、`getImagePath`、`getVideoPath`、`getManifest`、`hasImage`、`hasVideo`。
- `src/assets.js`：素材加载与播放控制增加异常隔离——单个素材的 `loadImage` / `createVideo` / `hide` 抛错或返回空值只告警一次，不再阻断其余素材；`loop` / `stop` 异常不影响其他视频。
- `src/sketch.js`：新增键盘控制 `keyPressed`（`Enter` 激活鼠标下或最近悬停的热点、`Escape` 清除激活场景、`r` 重置状态）与场景查询 `getSceneState()`；根目录 `sketch.js` 暴露 `keyPressed` 全局钩子。
- 单元测试：补充配置枚举/冻结/校验器、路径解析与清单缓存、加载与播放容错、非法 key、键盘交互与场景状态等用例，共 37 个。

### Changed

- `src/sketch.js` 改用 `config.videoFit`、`config.sceneStates`、`config.keys` 与眼睛样式配置，移除剩余硬编码的 `'stretch'` 字符串、颜色与线宽数值。
- `assets.loadAll` 改为从解析后的资源清单（`getManifest()`）加载素材，`getImage` / `getVideo` 增加非字符串 key 的边界校验。
- `SketchApp.reset()` 现在会同步停止所有视频；`mousePressed` 与 `keyPressed` 共用统一的 `activateHotspot` 逻辑。
- `README.md` 更新模块职责、键盘交互、配置调整（键位、`assetBasePath`、`validate()`）与测试覆盖说明；兼容性说明修正为 ES2018+。
- `package.json` 版本号提升至 `0.2.0`。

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
