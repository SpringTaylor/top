# Changelog

本文件记录项目的重要变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [0.8.0] - 2026-12-15

### Added

- 新增 `docs/ARCHITECTURE.md`：说明模块依赖、数据流、场景状态机、错误处理管线、配置校验与测试结构。
- 新增 `docs/TROUBLESHOOTING.md`：整理资源要求清单、常见故障排查步骤、离线运行方式与浏览器 Console 自检命令。
- `README.md` 补充错误处理与降级说明、资源要求表、操作键位（`Enter` / `Escape` / `r`）、故障快速自检与文档链接。

### Changed

- `README.md` 重写目录结构与模块职责：补充 `src/loader.js`、`src/errors.js`、`src/ui/errorOverlay.js`、`docs/` 与测试辅助桩，更新脚本加载顺序与 86 个测试用例的覆盖说明。
- `CHANGELOG.md` 按 Keep a Changelog 补全 8 个里程碑记录（`0.1.0` 至 `0.8.0`）。
- `package.json` 版本号提升至 `0.8.0`。
- `.gitignore` 补充系统与编辑器临时文件（`Desktop.ini`、`.Spotlight-V100`、`.Trashes`、`*.tmp`、`*.bak`、`*.orig`）。

### Fixed

- `index.html` 现在按依赖顺序加载 `src/errors.js` 与 `src/ui/errorOverlay.js`，修复浏览器中 `SketchApp` 因缺少 `SketchErrors` 而无法初始化的问题。
- `src/loader.js` 的 `describeError` 优先按事件 `type` 生成描述（如 `event "error"`），并正确透传对象形式的失败回调参数。
- 修正 `test/errors.test.mjs` 中 `captureConsole` 未返回捕获行的问题，以及 `test/loader.test.mjs` 中校验失败条目不参与重试的断言。

### Removed

- 移除仓库根目录未使用的 `p5.js` 与 `p5.sound.min.js` 本地副本，以及 `index.html` 中未使用的 `p5.sound` CDN 引用。

## [0.7.0] - 2026-10-28

### Added

- 新增 `test/error-overlay.test.mjs`、`test/errors.test.mjs`、`test/loader.test.mjs` 及 `test/helpers/domStub.mjs`、`test/helpers/p5Stub.mjs`。
- 测试覆盖错误规范化与环形缓冲、清单校验与失败聚合、占位符绘制、批量与单条重试、视频元素异步 `error` 事件、浮层交互以及完整的键鼠生命周期，共 86 个用例。

### Changed

- 生命周期测试补充键盘操作（`Enter` / `Escape` / `r`）、场景状态查询、素材重试与错误浮层集成场景。

## [0.6.0] - 2026-08-12

### Added

- `src/sketch.js` 接入 `SketchLoader`：`preload` 使用预加载管线，新增 `getLoadState()`、`retryFailedAssets()`，并在加载失败时展示错误浮层。
- `SketchApp` 针对非法键盘事件、缺失绘制素材、无效视频尺寸等情况补充边界判断与错误记录。

### Changed

- `SketchApp.reset()` 同步清理错误浮层与重试状态；根入口 `sketch.js` 暴露浏览器控制台钩子 `retryFailedAssets()`。
- `src/assets.js` 新增占位符注册与查询 API，绘制阶段在素材缺失时降级为占位框而不是抛错。

## [0.5.0] - 2026-05-20

### Added

- 新增 `src/ui/errorOverlay.js`（全局 `SketchErrorOverlay`）：渲染错误标题、消息、详情列表、Retry 与 Dismiss 按钮；无可用 DOM 时返回 `isSupported === false` 的空控制器。
- `style.css` 补充错误浮层样式类。

### Changed

- 错误浮层订阅 `SketchErrors` 日志，可重试错误通过回调触发素材重试，不可重试错误隐藏 Retry 按钮。

## [0.4.0] - 2026-03-10

### Added

- 新增 `src/loader.js`（全局 `SketchLoader`）：`validateManifest` 在加载前检查路径越界、类型/扩展名不匹配、重复路径与数量上限。
- 预加载管线支持 p5 同步返回与异步回调两种加载方式，失败条目汇总到 `getLoadState().errors`，注册占位符并保留重试资格。
- 新增 `retryFailed(p5)`、`retryEntry(kind, key, p5)`、`getPlaceholder(key)` 与视频元素 `error` 事件监听。

### Changed

- `src/sketch.js` 的 `preload` 改为委托给 `SketchLoader.preloadAssets`，不再直接调用单个素材加载函数。

## [0.3.0] - 2026-01-15

### Added

- 新增 `src/errors.js`（全局 `SketchErrors`）：错误规范化（字符串、`Error`、事件对象、空值）、敏感字段清理、有界环形日志、按级别输出控制台、订阅与退订、`captureGlobalErrors` 全局异常捕获。
- 支持 `configure({ maxRecords, console })` 调整日志容量或静音控制台输出。

### Changed

- `src/sketch.js` 与 `src/assets.js` 的运行时告警改为通过结构化错误日志上报，保留一次性告警去重。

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
