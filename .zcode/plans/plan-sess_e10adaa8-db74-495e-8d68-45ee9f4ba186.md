## 播放记录 + 视频播放弹窗移动端适配方案

### 现状结论（已实查）

- **历史页**（`views/history/`）：零 `@media`、续播入口靠 `:hover`（触屏永远看不到）、硬编码颜色无暗色支持
- **播放弹窗**（`VideoPlayModal` + `useQuarkPlay`）：`useModal width:960`，但 `@pkg/ui` Modal 已有 ≤768px 压屏宽兜底（`packages/ui/src/components/modal/index.scss:189`），不溢出但非全屏；播放器本体 `width:100% + aspect-ratio:16/9` 自适应良好
- **项目断点范式**：CSS 用 `@media (max-width: 767px)` 和 `540px` 两层；先例在 `views/share/detail/index.scss:449`、`work/index.scss:517`
- **暗色 token**：换用 `--ice-color-bg-300/200`、`--color-text-base/secondary`、`--color-border-split` 即得暗色

### 改动一：播放弹窗移动端全屏化（体验核心）

文件：`views/share/components/VideoPlayModal/index.scss`

- 对 `admin-video-play-modal` rootClassName 做覆盖：≤767px 时弹窗全屏化（去圆角、top 归零、占满 100dvh 宽），播放器用 `dvh` 计算高度替代 68vh（横屏过矮问题），meta 栏贴底
- 参考 `work/index.scss:517` 注释风格写清「为什么取消固定高度」

### 改动二：历史页移动端布局重排

文件：`views/history/index.scss`

- ≤767px：卡片海报从 150px 固定宽收窄为 `minmax(120px, 34vw)` 并排（对齐 detail 页豆瓣式先例），间距/字号收紧
- ≤540px：进一步收紧 padding 与字号（对齐 540 先例）
- **续播交互触屏化**：`:hover` 显示的续播徽章改为移动端常显（767px 内 `opacity:1`），或海报角标常驻进度百分比；桌面端保留 hover 行为不变

### 改动三：历史页暗色模式 + 硬编码颜色清理

文件：`views/history/index.scss`

- `#f4f6f9`→`--ice-color-bg-300`、`#fff`→`--ice-color-bg-300`（卡片）/`bg-200`（嵌套）、`#222b3a`→`--color-text-base`、`#8a94a6`→`--color-text-secondary`、`#eef0f4`→`--ice-color-bg-200`、`#4f7cff`→`--ice-color-primary`、hover 阴影颜色保留但跟随暗色微调
- 注意：暗色下进度条底色用 bg-200，续播徽章黑底不变（语义正确）

### 不动的部分

- `useQuarkPlay` 的 `width: 960` 不改（桌面需要，移动端已被 @pkg/ui 兜底覆盖）；后端零改动；`userPlayHistory` 数据层零改动
- LandingHeader 移动端已有完整处理，不动

### 验证（按用户要求自测）

1. `pnpm adminFront:dev` 起前端，浏览器 375px/768px/桌面三档宽度走查：历史页布局、续播可点、播放弹窗全屏化、横屏播放器高度
2. 暗色模式切换验证历史页无硬编码色残留
3. 完成后提交 push，补改动记录到 `.docs/10-19/`