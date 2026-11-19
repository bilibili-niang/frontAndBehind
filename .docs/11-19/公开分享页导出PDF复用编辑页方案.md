# 公开分享页导出 PDF 复用编辑页截图导出（2026-11-19）

## 一、背景

公开分享页（/resume/view/:id）此前只有浏览器打印通道（`window.print()` + @media print），
打印分页由浏览器排版引擎决定：文字/块在页边界被腰斩、多出空白页、背景色兼容问题——用户反馈
「浏览器的打印全是 bug」。

编辑页其实有双通道（.docs/11-17/简历样式与导出补全需求.md 拍板）：
- **导出 PDF（图片型）**：html-to-image 逐页截图 .a4-page → pdf-lib 组装。版式像素级保真、
  分页按 DOM 节点边界（浏览器引擎零参与），但文字不可选中
- **打印（文字版 PDF）**：真文字层可选中/可被 ATS 检索，分页交浏览器引擎

公开页当初只挂了打印按钮，图片型导出未开放——本次补齐。

## 二、方案（用户选定 A：导出逻辑复用）

把编辑页 confirmExport 的「节点数组 → 逐页截图 → pdf-lib 组装 → 触发下载」抽为共享 util，
编辑页与公开页同源调用：

- 新增 `packages/resume/src/utils/exportPdf.ts`：`exportResumePdf({ nodes, pixelRatio, filename, onProgress })`
  - 调用方职责：选节点（`.a4-pages .a4-page`）、复位缩放、body.exporting-pdf 类；util 不含视图状态
  - pixelRatio 三档与编辑器画质弹窗一致（low=1.5/normal=2/high=3）
- 编辑页 `confirmExport` 改调 util（行为零变化：进度条、画质三档、缩放复位、exporting 态全保留），
  移除本地 pdf-lib 直接依赖
- 公开页顶栏新增「下载 PDF」按钮（默认 pixelRatio=2、loading 态防重入），原打印按钮改名
  「文字版 PDF（打印）」——双通道并存、用途分明，与编辑器语义对齐

## 三、关键事实

- 公开页 `store.fromJSON` 已把 canvasZoom 强制复位 100%（视图态不随文档持久化），导出无需再复位
- 公开页复用编辑器 Render 组件，画布结构与类名完全一致（.a4-pages .a4-page），选节点逻辑零改动
- 文件名取 `document.title.split(' | ')[0]`（onMounted 已把 title 设为 `${title} | 攒点工具`）

## 四、验证

- eslint（借 admin 配置）：3 个改动文件 0 error
- vue-tsc --build（覆盖 resume 包）：全绿
- 未起浏览器实测导出产物（纯逻辑搬移 + 复用，编辑页路径行为不变；建议人工起 dev 在公开页点一次「下载 PDF」确认）
