# p5.js 交互式故事页面

基于 [p5.js](https://p5js.org/) 的 1920×1080 交互式演出页面：画布上分布 7 个交互热点，鼠标悬停时显示提示图，点击（或按 `Enter`）后切换到对应场景并循环播放视频，同时触发淡入遮罩动画；画布顶部有循环进度条，右上角的“眼睛”会跟随鼠标，进度走满后显示结束弹窗。素材加载失败时会展示占位内容与可重试的错误浮层，不会中断整场演出。

## 目录结构

```
.
├── index.html               # 页面入口：按依赖顺序加载 p5.js 与本地模块
├── sketch.js                # 薄入口：向 p5 全局模式注册生命周期钩子
├── style.css                # 基础样式与错误浮层样式
├── src/
│   ├── config.js            # 画布/时长/枚举与键位/素材清单/热点/进度条/眼睛样式/校验
│   ├── assets.js            # 资源路径解析、图片与视频加载、查找、占位符与播放控制
│   ├── loader.js            # 预加载管线：清单校验、回调聚合、占位符与失败重试
│   ├── errors.js            # 结构化错误日志：规范化、环形缓冲、订阅与全局捕获
│   ├── ui/
│   │   └── errorOverlay.js  # DOM 错误浮层：消息、详情列表、重试与关闭按钮
│   └── sketch.js            # 状态机、纯逻辑辅助函数、键鼠交互与 p5 生命周期
├── test/                    # Node 内置测试运行器的单元测试（node --test）
│   └── helpers/             # DOM / p5 测试桩
├── docs/
│   ├── ARCHITECTURE.md      # 模块依赖、状态机与错误处理管线
│   └── TROUBLESHOOTING.md   # 资源要求、常见故障与排查步骤
├── package.json             # 项目元信息与 npm 脚本
├── .gitignore               # 忽略 .DS_Store、node_modules、日志等
├── README.md
├── CHANGELOG.md
└── *.png / *.mp4            # 页面使用的图片与视频素材（位于仓库根目录）
```

### 模块职责与加载顺序

`index.html` 中以**经典脚本**（非 ES Module，保证 p5 全局模式可用）按依赖顺序加载：

1. `src/config.js` → 暴露全局 `SketchConfig`
   - 画布尺寸、会话时长（`sessionFrames`，默认 3600 帧）、热点命中半径（默认 10px）、淡入步长（默认 10）
   - 图片清单 `images`、视频清单 `videos`（逻辑 key → 根目录文件名）、素材根路径 `assetBasePath`、允许扩展名与数量上限
   - 热点列表 `hotspots`（中心坐标、悬停图、激活图、视频、视频框与填充方式）
   - 进度条、眼睛、占位符样式，共享枚举（`videoFit` / `sceneStates` / `keys`）与 `validate()` 配置校验器
2. `src/assets.js` → 暴露全局 `SketchAssets`
   - `loadAll(p5)`：按清单批量 `loadImage` / `createVideo`，视频自动 `hide()`
   - `getImage(key)` / `getVideo(key)` / `getPlaceholder(key)`：找不到时返回 `null` 并只告警一次
   - `syncPlayback(activeHotspotId)`：只循环当前热点对应视频，其余全部 `stop()`
   - `isLoaded()` / `reset()`
3. `src/loader.js` → 暴露全局 `SketchLoader`
   - `preloadAssets(p5, options)`：先校验清单（路径越界、类型/扩展名不匹配、重复路径、数量上限），再交给 p5 回调式加载
   - 单个素材失败只记录到 `getLoadState().errors`、注册占位符并保留重试资格，其余素材继续加载
   - `retryFailed(p5)` / `retryEntry(kind, key, p5)` 重试可重试项；`validateManifest()` 可单独调用
4. `src/errors.js` → 暴露全局 `SketchErrors`
   - `error` / `warn` / `info` / `debug`、`report`、`normalizeError`、`subscribe`、`getLog` / `getRecent` / `clearLog`
   - `configure({ maxRecords, console })` 可静音控制台输出；`captureGlobalErrors(window)` 捕获未处理异常
5. `src/ui/errorOverlay.js` → 暴露全局 `SketchErrorOverlay`
   - `createErrorOverlay({ container, onRetry })` 创建错误面板，支持重试与关闭；无可用 DOM 时降级为 `isSupported === false` 的空控制器
6. `src/sketch.js` → 暴露全局 `SketchApp`
   - 纯函数：`findHotspotAt`、`computeAspectFit`、`computeProgressVertices`（可脱离 p5 单测）
   - 生命周期：`preload` / `setup` / `draw` / `mouseMoved` / `mousePressed` / `keyPressed`
   - 状态与工具：`getState()` / `getSceneState()` / `getLoadState()` / `retryFailedAssets()` / `reset()`
7. `sketch.js`（根目录薄入口）把 `SketchApp` 的生命周期转发为 p5 全局函数 `preload`、`setup`、`draw`、`mouseMoved`、`mousePressed`、`keyPressed`，并暴露浏览器控制台钩子 `retryFailedAssets()`。

> 注意：不要调整 `index.html` 中 `<script>` 的顺序（`config → assets → loader → errors → ui/errorOverlay → sketch → sketch.js`）。模块通过 `SketchConfig` / `SketchAssets` / `SketchLoader` / `SketchErrors` / `SketchApp` 全局命名空间协作，缺少依赖时会抛出明确错误并在控制台提示。

更详细的依赖关系、状态机流转与错误处理管线见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。

## 本地运行

素材通过 p5 的 `loadImage` / `createVideo` 以 HTTP 方式加载，直接双击 `index.html`（`file://`）会因跨域或路径限制失败，请使用本地静态服务器：

```bash
# 任选其一
npm run serve            # 等价于 python -m http.server 8000
python -m http.server 8000
npx serve .
```

然后访问 <http://localhost:8000/>。页面需要联网从 CDN 加载 p5.js；离线部署方式见[故障排查](docs/TROUBLESHOOTING.md#离线运行)。

## 交互说明与操作键位

| 操作 | 效果 |
| --- | --- |
| 鼠标移到热点附近（默认半径 10px） | 显示该热点的悬停提示图 |
| 点击热点 / 按 `Enter` | 激活鼠标下或最近悬停的热点：切换到激活场景图，循环播放对应视频，并从顶部向下播放淡入遮罩 |
| 点击空白处 / 按 `Escape` | 回到默认底图，停止所有视频 |
| 按 `r` / `R` | 重置整个会话状态（取消悬停/激活、停止视频、进度归零） |
| 进度条走满（默认 3600 帧，约 60 秒） | 显示结束弹窗图 `2t.png` |
| 右上角眼睛 | 瞳孔始终朝向鼠标位置 |
| 点击错误浮层上的 Retry | 重新加载失败的素材并清除对应占位符 |

键位绑定集中定义在 `src/config.js` 的 `KEYS` 中（`activate: 'Enter'`、`clear: 'Escape'`、`reset: 'r'`），修改后 `README` 与测试中的对应断言需同步更新。

7 个热点及其素材对应关系见 `src/config.js` 中的 `HOTSPOTS`；例如 `gh` 热点悬停显示 `2gh.png`，点击显示 `2.1.png` 并在框内居中播放 `1.mp4`。

## 资源要求

| 项目 | 要求 |
| --- | --- |
| 画布与素材尺寸 | 画布 1920×1080；底图、悬停图、激活图按 1920×1080 设计，其他尺寸会被拉伸到画布 |
| 图片素材 | 16 张场景/提示图 + 结束弹窗 `2t.png`，当前清单使用 `.png`；支持 `.png` `.jpg` `.jpeg` `.gif` `.webp` `.bmp` `.svg` |
| 视频素材 | 7 段热点视频（`1.mp4`、`2.mp4`、`3.mp4`、`4.mp4`、`5.mp4`、`7.mp4`、`8.mp4`）与 1 段场景视频 `2dc.mp4`；支持 `.mp4` `.webm` `.ogv` `.ogg` `.mov` `.m4v` |
| 文件位置 | 默认放在仓库根目录；如需放入子目录，修改 `assetBasePath`（如 `'assets/'`）并把素材移动到对应目录 |
| 清单上限 | 每种素材最多 256 个、总计最多 512 个（`assetLimits`）；路径不得包含 `..`、绝对路径或非法片段 |
| 浏览器能力 | 支持 ES2018+ 的现代浏览器；视频需允许自动播放/静音播放策略，建议使用最新版 Chrome、Edge、Safari 或 Firefox |
| 网络 | 首次加载需访问 CDN 获取 p5.js 1.11.1；素材全部从本机静态服务器读取 |
| 体积参考 | 当前仓库素材（图片与视频）合计约数十 MB，首次加载耗时取决于本地磁盘与视频解码能力 |

## 错误处理与降级

- **清单校验**：`loader.validateManifest()` 在加载前拦截路径越界、类型与扩展名不匹配、重复路径、超出数量上限等问题，并逐条给出错误码与说明；非法的单个条目会被跳过，不影响其余有效条目。
- **占位符**：加载失败的图片/视频会在原位置绘制占位框（`config.placeholder`），不会因空值导致 `draw()` 抛错。
- **内存错误日志**：所有加载与运行时错误经 `SketchErrors` 规范化后写入环形缓冲（默认保留最近记录），同时按级别输出到控制台；控制台可通过 `SketchErrors.configure({ console: false })` 静音。
- **错误浮层**：可重试错误会汇总显示在页面右上/居中的错误面板中，点击 **Retry** 调用失败重试；不可重试的校验错误不显示重试按钮。
- **全局兜底**：`captureGlobalErrors(window)` 捕获未处理的 `error` 与 `unhandledrejection` 事件；p5 视频元素在加载后触发的异步 `error` 事件也会被跟踪并标记为可重试失败。
- **手动重试**：浏览器控制台执行 `retryFailedAssets()` 等价于点击浮层上的 Retry。

## 调整配置

- **新增/修改热点**：在 `src/config.js` 的 `HOTSPOTS` 中增删条目，填写 `id`、`x`、`y`、`hoverImageKey`、`activeImageKey`、`videoKey`、`videoBox` 与 `videoFit`（`aspect` 保持比例居中，`stretch` 拉伸铺满）。
- **替换素材**：把新文件放到仓库根目录（或 `assetBasePath` 指定目录），更新 `IMAGES` / `VIDEOS` 中对应的文件名即可，无需改动绘制逻辑；改动后运行 `SketchConfig.validate()` 或 `npm test` 检查一致性。
- **调整节奏**：修改 `sessionFrames`（总帧数）、`fadeStep`（淡入速度）、`hotspotRadius`（命中半径）。
- **调整进度条/眼睛**：修改 `progressBar` / `eyes` 配置；进度条轨迹由 `computeProgressVertices` 按画布尺寸自动计算。
- **调整键位**：修改 `KEYS`；配置校验会拒绝空绑定或重复绑定。
- **错误日志上限**：调用 `SketchErrors.configure({ maxRecords: 50 })`，默认保留最近 100 条。

## 测试

项目不依赖任何第三方包，使用 Node.js 内置测试运行器（Node 18+，建议 20/22+）：

```bash
npm test                 # 等价于 node --test
node --test test/config.test.mjs          # 只跑单个测试文件
node --test --test-name-pattern="retry"   # 只跑匹配名称的用例
```

当前共 86 个用例：

- `test/config.test.mjs`：配置完整性（热点坐标在画布内、素材 key 存在、视频框不越界、id 唯一、枚举与键位冻结、`validate()` 报错信息）
- `test/assets.test.mjs`：素材批量加载、缺失 API 降级、未知 key 返回 `null`、路径解析与播放状态互斥切换
- `test/errors.test.mjs`：错误规范化、环形缓冲、控制台输出与静音、订阅者容错、全局异常捕获
- `test/loader.test.mjs`：清单校验、同步/异步回调、失败聚合、占位符、单条与批量重试、视频元素错误监听
- `test/error-overlay.test.mjs`：浮层 DOM 创建、消息与详情渲染、重试/关闭交互、无 DOM 环境降级
- `test/sketch.test.mjs`：热点命中、等比适配、进度条路径等纯函数
- `test/sketch-lifecycle.test.mjs`：基于假 p5 的完整生命周期（悬停/点击/键盘/淡入/进度/弹窗/重置）
- `test/helpers/*.mjs`：假 p5 对象与最小 DOM 桩，仅供测试复用

## 故障排查

常见问题（页面空白、素材 404、视频不播放、CDN 被拦截、`file://` 打开失败等）及排查步骤见 [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md)。

快速自检：

1. 打开浏览器开发者工具 Console，查看是否有 `[sketch]`、`[loader]` 或 `[errors]` 前缀的日志。
2. 在 Console 执行 `SketchLoader.getLoadState()` 查看 `status`、`counts` 与 `errors`。
3. 确认通过 `http://localhost:8000/` 访问，且 `src/` 下所有脚本均返回 200。

## 兼容性

- 浏览器：支持 ES2018+ 的现代浏览器（使用对象展开、`Set`、`Number.isFinite`、`Object.freeze` 等）。
- p5.js 通过 CDN 引入 `1.11.1`，离线运行时请自行下载到仓库并修改 `index.html` 的引用（详见 [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md#离线运行)）。
- Node.js：仅用于运行单元测试，不参与浏览器渲染。

## 变更记录

版本历史与每个里程碑的变更详见 [`CHANGELOG.md`](CHANGELOG.md)。
