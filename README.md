# p5.js 交互式故事页面

基于 [p5.js](https://p5js.org/) 的 1920×1080 交互式演出页面：画布上分布 7 个交互热点，鼠标悬停时显示提示图，点击后切换到对应场景并循环播放视频，同时触发淡入遮罩动画；画布顶部有循环进度条，右上角的“眼睛”会跟随鼠标，进度走满后显示结束弹窗。

## 目录结构

```
.
├── index.html            # 页面入口：按顺序加载 p5.js 与本地模块
├── sketch.js             # 薄入口：只向 p5 全局模式注册生命周期钩子
├── style.css             # 基础样式（去边距、canvas 块级显示）
├── src/
│   ├── config.js         # 画布/时长/素材清单/热点/进度条/眼睛等配置
│   ├── assets.js         # 图片与视频的加载、查找与播放控制
│   └── sketch.js         # 状态机、纯逻辑辅助函数与 p5 生命周期
├── test/                 # Node 内置测试运行器的单元测试（node --test）
├── package.json          # 项目元信息与 npm 脚本
├── .gitignore            # 忽略 .DS_Store、node_modules 等
├── README.md
├── CHANGELOG.md
└── *.png / *.mp4         # 页面使用的图片与视频素材（位于仓库根目录）
```

