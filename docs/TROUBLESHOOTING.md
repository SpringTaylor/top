# 故障排查与资源要求

## 资源要求

### 运行环境

- 支持 ES2018+ 的现代浏览器（Chrome、Edge、Safari、Firefox 的近期版本）。
- 通过 HTTP(S) 访问页面，不能直接使用 `file://`。
- 能访问 `https://cdnjs.cloudflare.com` 加载 p5.js 1.11.1；离线部署见[离线运行](#离线运行)。
- 浏览器允许视频自动播放；若策略受限，点击页面或热点后再触发播放即可。

### 素材清单

- 画布固定 1920×1080，底图与场景图建议同尺寸。
- 图片：`2.0.png`、`2.1.png` 至 `2.7.png`、`2ac.png`、`2d.png`、`2e.png`、`2eb.png`、`2gh.png`、`2gs.png`、`2ms.png`、`2sg.png`、`2t.png`，共 17 张（含结束弹窗）。
- 视频：`1.mp4`、`2.mp4`、`3.mp4`、`4.mp4`、`5.mp4`、`7.mp4`、`8.mp4`、`2dc.mp4`，共 8 段。
- 允许的扩展名：图片 `.png .jpg .jpeg .gif .webp .bmp .svg`；视频 `.mp4 .webm .ogv .ogg .mov .m4v`。
- 清单上限：每种类型 256 个、总计 512 个，超限会在校验阶段被拒绝。
- 本地 `p5.js` / `p5.sound.min.js` 已从仓库移除，p5.js 统一由 CDN 提供。

## 常见问题

### 页面空白或控制台报 "SketchApp requires ..."

通常是脚本加载顺序被改动或某个脚本 404。

1. 打开 DevTools → Network，确认以下文件全部返回 200：
   `src/config.js`、`src/assets.js`、`src/loader.js`、`src/errors.js`、`src/ui/errorOverlay.js`、`src/sketch.js`、`sketch.js`。
2. 确认 `index.html` 中顺序为：
   `config → assets → loader → errors → ui/errorOverlay → sketch → sketch.js`。
3. 确认脚本保持经典脚本，不要给它们加 `type="module"`（p5 全局模式需要经典脚本）。

### 直接双击 index.html 时素材或脚本加载失败

浏览器对 `file://` 有更严格的限制，p5 的 `loadImage` / `createVideo` 可能失败。请使用本地静态服务器：

```bash
npm run serve            # 等价于 python -m http.server 8000
# 或
npx serve .
```

然后访问 <http://localhost:8000/>。

### 某个素材 404 或显示占位框

1. 在 Console 查看 `[loader]` 警告，确认缺失的 key 与文件名。
2. 执行 `SketchLoader.getLoadState()`，查看 `errors` 中的 `code`、`key`、`path`、`message`。
3. 常见错误码：
   - `invalid-path`：路径包含 `..`、绝对路径或非法片段；
   - `type-mismatch`：图片清单里写了视频扩展名（或反之）；
   - `invalid-extension`：扩展名不在扩展名白名单内；
   - `duplicate-path`：两个 key 指向同一文件；
   - `load-error` / `empty-result` / `loader-unavailable`：网络或 p5 回调失败，可重试。
4. 修复文件或清单后，点击错误浮层上的 **Retry**，或在 Console 执行 `retryFailedAssets()`。

### 视频不播放或停留在黑框

- 检查视频编码是否被浏览器支持（推荐 H.264 + AAC 的 `.mp4`，或提供 `.webm` 回退）。
- 查看 Console 是否有视频元素 `error` 记录；`SketchLoader.getLoadState().errors` 会把它标为可重试失败。
- 确认热点配置的 `videoBox` 尺寸为正且位于画布内，`videoFit` 只能是 `aspect` 或 `stretch`。
- 自动播放受策略限制时，先点击一次页面或热点。

### 离线运行

1. 下载 p5.js 1.11.1 的 `p5.min.js` 到仓库根目录或 `vendor/` 目录。
2. 将 `index.html` 中的 CDN `<script>` 改为本地路径，例如：
   `<script src="p5.min.js"></script>`。
3. 页面不使用音频功能，无需引入 `p5.sound`。

### 错误浮层未出现，但 Console 有错误

- 确认 `src/ui/errorOverlay.js` 已加载，且页面存在可挂载的 `<body>`。
- 无可用 DOM（如 Node 测试环境）时，`createErrorOverlay` 返回 `isSupported === false` 的空控制器，此时只保留控制台与内存日志。
- 校验类错误不可重试，浮层不会显示 Retry 按钮。

### 想静音控制台日志

```js
SketchErrors.configure({ console: false });
SketchErrors.getLog();          // 记录仍保留在内存中
SketchErrors.configure({ console: true });
```

### 调整进度条或会话时长后节奏不对

- `sessionFrames` 以帧为单位（默认 3600，约 60 秒 @60fps）；
- `fadeStep` 控制点击后遮罩淡入速度，必须为正有限数；
- 修改 `src/config.js` 后运行 `npm test`，配置校验与生命周期测试会提示越界的配置。

## 自检命令

```bash
npm test                          # 运行全部 86 个单元测试
node --test test/loader.test.mjs  # 只跑预加载管线测试
```

浏览器 Console 快速自检：

```js
SketchConfig.validate(SketchConfig);   // 应返回 []
SketchLoader.getLoadState();           // 查看 status / counts / errors
SketchApp.getSceneState();             // base / hover / active / popup
SketchApp.getLoadState();
```
