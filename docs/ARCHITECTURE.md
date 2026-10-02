# 架构说明

本文档说明模块依赖、场景状态机与错误处理管线；运行方式见 [`README.md`](../README.md)。

## 模块依赖

```
index.html
  ├─ CDN: p5.js 1.11.1          （全局模式）
  ├─ src/config.js              → SketchConfig
  ├─ src/assets.js              → SketchAssets        （依赖 config）
  ├─ src/loader.js              → SketchLoader        （依赖 config、assets）
  ├─ src/errors.js              → SketchErrors        （独立）
  ├─ src/ui/errorOverlay.js     → SketchErrorOverlay  （依赖 errors）
  ├─ src/sketch.js              → SketchApp           （依赖 config、assets、loader、errors）
  └─ sketch.js                  → 注册 p5 全局钩子 preload / setup / draw / mouseMoved / mousePressed / keyPressed
```

所有模块同时支持浏览器经典脚本与 Node CommonJS：浏览器下挂载到 `globalThis`，Node 测试环境通过 `require` 回退加载。缺少必需依赖时会在加载阶段抛出带模块名的错误。

### 为什么使用经典脚本

p5.js 全局模式下入口文件直接定义 `window.preload`、`window.setup` 等函数。经典脚本保证在页面事件触发前按顺序执行完毕，不依赖 ES Module 服务器，同时通过 IIFE 显式暴露命名空间，避免污染全局变量。

## 数据流

```
preload()
  ├─ captureGlobalErrors(window)
  ├─ loader.preloadAssets(this)
  │    ├─ validateManifest(manifest)              // 路径、类型、扩展名、重复、数量上限
  │    ├─ p5.loadImage / p5.createVideo(path, ok, fail)
  │    ├─ 失败 → errors 记录 + placeholder + retryable
  │    ├─ 成功 → assets.applyLoaded({ images, videos })
  │    └─ 汇总失败 → errors + errorOverlay.show({ onRetry })

setup()
  ├─ createCanvas(1920, 1080)
  └─ 初始化状态并绑定错误浮层 onRetry

draw()
  ├─ 背景 / 底图 / 当前场景图 / 视频或占位符
  ├─ 进度条 computeProgressVertices(...)
  ├─ 眼睛朝向鼠标
  └─ 进度走满 → popup 场景（2t.png）
```

## 场景状态机

`SketchApp.getSceneState()` 返回以下四种状态之一（`config.sceneStates`）：

| 状态 | 触发条件 | 画面 |
| --- | --- | --- |
| `base` | 初始状态、`Escape`、点击空白处、`r` 重置 | 默认底图，无视频 |
| `hover` | 鼠标进入热点半径且未激活 | 底图 + 该热点的悬停提示图 |
| `active` | 点击热点或按 `Enter` | 激活场景图 + 循环播放对应视频 + 淡入遮罩 |
| `popup` | 进度帧数达到 `sessionFrames` | 结束弹窗图 `2t.png` |

约束：

- 任意时刻最多只有一个热点处于激活状态，`assets.syncPlayback(activeHotspotId)` 保证视频互斥循环播放。
- 点击空白处或按 `Escape` 会清空激活热点并停止所有视频；`r` 重置还会把进度帧与淡入状态恢复为初始值。
- `Enter` 在鼠标下没有热点时回退到最近一次悬停的热点；没有可用热点则忽略。

## 错误处理管线

```
业务代码 / p5 回调 / window error / unhandledrejection
        │
        ▼
SketchErrors.report(input, context)     // normalizeError + sanitizeDetails
        │
        ├─ 环形缓冲 state.records       → getLog() / getRecent(n)
        ├─ writeToConsole(record)       → 按 level 输出 "[errors] [level] source (code): message"
        └─ notify(record)               → subscribers（单个订阅者抛错不影响其余）
                │
                ▼
SketchErrorOverlay.show({ message, details, retryable, onRetry })
        │
        └─ Retry → SketchApp.retryFailedAssets() → loader.retryFailed(p5)
```

### 错误分类

- **校验错误**（`type-mismatch`、`invalid-extension`、`duplicate-path`、`invalid-path`、`invalid-manifest`、`empty-manifest` 等）：在发起网络请求前拦截，不可重试，以占位符兜底。
- **加载错误**（`load-error`、`empty-result`、`loader-unavailable`）：来自 p5 同步抛错、回调失败、空返回值或视频元素的异步 `error` 事件，标记为可重试。
- **运行时错误**：`SketchErrors.captureGlobalErrors` 捕获未处理异常并写入日志，避免页面静默失败。

## 配置校验

`SketchConfig.validate(config)` 返回问题描述数组（空数组表示通过）。校验内容包括：

- 画布宽高、`sessionFrames`、`fadeStep` 为正有限数，`hotspotRadius` 为非负有限数；
- `assetBasePath` 为字符串，每种素材类型的扩展名列表为非空数组；
- `images` / `videos` 中所有 key 与路径非空；
- `hotspots` 为非空数组，`id` 唯一，`x` / `y` 在画布范围内，引用的图片/视频 key 存在，`videoBox` 不越界；
- `videoFit` 取值只能是 `aspect` 或 `stretch`；`keys` 为非空字符串且互不重复；
- 进度条、眼睛与占位符样式字段的类型和取值范围合规。

配置对象在导出前全部深度冻结，修改配置请直接编辑 `src/config.js` 中的常量和 `CONFIG`。

## 测试结构

- `test/helpers/p5Stub.mjs`：最小 p5 对象，记录调用并模拟同步返回、回调 settle、抛错与 `createVideo`。
- `test/helpers/domStub.mjs`：最小 DOM / window 桩，支持 class、属性、事件与 `appendChild`。
- 各测试文件通过 Node 内置 `node:test` 与 `node:assert/strict` 运行，无需浏览器或第三方依赖。

## 扩展指引

- **新增热点**：只改 `src/config.js` 的 `HOTSPOTS` 与素材清单，运行 `npm test` 校验配置完整性与生命周期行为。
- **新增错误展示方式**：向 `SketchErrors.subscribe` 注册监听器，或在 `src/ui/` 下新建模块并在 `src/sketch.js` 中接入。
- **新增素材类型**：扩展 `ASSET_EXTENSIONS` 与 `loader.js` 的 `loaderMethodName` / 校验分支，并补充 `loader.test.mjs` 用例。
