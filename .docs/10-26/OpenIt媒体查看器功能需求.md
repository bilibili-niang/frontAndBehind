# OpenIt 媒体查看器功能需求

> 日期：2026-10-26 ｜ 作者：icestone + AI ｜ 状态：已实施（2026-10-26 当日落地，验收对照见文末）
> 上游：[OpenIt产品需求文档](../10-23/OpenIt产品需求文档.md) §3.3 功能矩阵「PDF/图片/音视频」行 ｜ [OpenIt技术选型与架构](../10-23/OpenIt技术选型与架构.md) 音视频行

---

## 1. 背景

Open It 的产品铁律是「任何文件的 3 秒查看器」，查看能力矩阵以格式族推进。截至 v0.2.0，33 种真实格式矩阵实测全绿，但其中 **media 族（mp4/webm/mkv/mp3/wav/flac 等 9 个扩展名）仍是占位实现**——registry 静态路由到 `media` kind，实际只渲染占位页，用户点开视频/音频文件看不到任何内容。这是功能矩阵中最后一个未兑现的查看器（v1.5 尾项），也是「覆盖日常 80% 文件」目标线的最后一块缺口。

图片查看器（2026-10-25，`viewers/image/ImageView.vue`）已趟平「前端直读本地文件」的技术路径：`convertFileSrc` 转 `asset://` 协议 + tauri.conf `assetProtocol scope **`，WebView 原生解码零 IPC 字节拷贝。媒体查看器完全复用同一通路，WebView2 的 `<video>/<audio>` 原生能力即够 v1 基础查看，无需引第三方播放器库。

## 2. 目标

1. media 族 9 个扩展名（mp4/webm/mkv/mp3/wav/ogg/flac/m4a/aac）从占位升级为真实可看：双击即出画面/出声，格式矩阵 33/33 → media 行全部真实 viewer。
2. 打开即播体验：视频首帧渲染 ≤ 500ms（本地文件、GB 级以内）；不动文件铁律延续（只读流式播放，无写回）。
3. 安装包增量 ≤ 1.5MiB（不引 vidstack 等重型库，纯原生标签实现）。

## 3. 范围

### 包含

- `viewers/media/MediaView.vue`：视频（`<video>`）与音频（`<audio>`）双形态，按扩展名分流。
- 基础控制条：播放/暂停、进度拖拽、音量、倍速（0.5/1/1.5/2）、循环开关；视频另含适合窗口（contain 默认）。
- 快捷键：空格播放/暂停、←/→ 快退快进 5s、↑/↓ 音量、M 静音（走 `useShortcuts` 统一注册，viewer 激活时分发）。
- 操作栏接入 `ViewerToolbar`（可复用操作栏先例）：倍速切换、循环开关两个动作。
- 大文件直读：与 image 同款 asset 协议直读，50MB 上限不适用（流式播放天然支持大文件）。

### 不包含

- 字幕（SRT/ASS）加载与渲染 → v2。
- vidstack / 播放器 UI 库 → v2 评估（PRD 定位 v1.5 评估项，v1 先原生验证）。
- mkv 特殊编码兼容性承诺：WebView2 解码不了的编码（如部分 HEVC）按边界态报「容器支持但编码不支持」，不是缺陷。
- 录音/截图/逐帧等高级功能。

### 后续（防 scope creep）

- RAW/HEIC 图片扩展 → v3+（PRD 已列）。
- 音频可视化频谱 → v3+。

## 4. 用户故事

- 作为 用户，我想要 双击 mp4 文件立即看到画面并能拖进度，以便 快速确认视频内容而不打开重型播放器。
- 作为 用户，我想要 双击 mp3 后有空格键暂停/继续，以便 一边听一边干别的事。
- 作为 用户，我想要 2 倍速听会议录音，以便 节省时间。
- 作为 用户，我想要 打开 WebView2 解不了的 HEVC mkv 时看到明确原因提示，以便 知道这不是软件坏了，可一键用系统播放器打开（万能兜底，PRD §3.3 最后一行）。

## 5. UI/UX

- 布局沿用查看器骨架：顶部 `ViewerToolbar` 操作栏 + 主体区。视频主体黑底居中 `object-fit: contain`；音频主体居中显示文件名 + 波形占位卡（v1 不做真实波形，用 icon + 大字文件名）。
- 控制条：原生 `controls` 属性起步（WebView2 原生控制条已含播放/进度/音量），倍速与循环进操作栏；不自绘控制条（B 端思维禁令反向适用——C 端体验优先，原生控制条减自研成本）。
- 边界状态视觉：
  - 加载中：video 元素 poster 区 spinner。
  - 解码失败（`error` 事件）：错误态横幅（承接错误态设计文档 E-01 语义）+「用系统程序打开」按钮（`plugin-opener`）。
  - 拖拽进度条时 `loading` 态不闪黑。
- reduced-motion 偏好下关闭过渡动画（全局降级已覆盖）。

## 6. API 契约（IPC / bridge）

**零新增 Rust 命令**。复用现有链路：

```
前端 openFilePath(path)
  → bridge.openSession(path)          // 复用会话：拿 sessionId / size / mime 判定
  → convertFileSrc(path)              // @tauri-apps/api/core，路径 → asset://localhost/...
  → <video src=assetUrl>              // WebView2 原生流式播放
```

- registry：`MEDIA_EXTS` 维持现状（已在静态层），`viewerKindForFile` 返回 `media` 不变；运行时修正不涉及（媒体不算 binary 兜底对象）。
- tabs store：复用 `createTab / fillSession`，无新字段。
- 错误上报：`MediaView` 的 `error` 事件写入 tab.error（现有契约：失败直接展示不静默吞）。

## 7. 数据模型

无新表、无新字段、无 settings 新 key（倍速/循环为 viewer 会话内状态，不持久化；若后续用户反馈需要记忆倍速，再加 `playback.rate` KV——按「不放假设置」原则现在不做）。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| WebView2 不支持的编码（HEVC 等） | video `error` 事件 → 错误态横幅 + 用系统程序打开按钮 |
| 损坏文件 / 0 字节 | 错误态横幅，不白屏不卡死 |
| GB 级大视频 | asset 协议流式播放，不整文件载内存 |
| 标签切走再切回 | 播放状态保持（组件 keep-alive 语义沿用 ViewerHost 现行为） |
| 关标签 | 组件卸载自动停播（`onBeforeUnmount` pause + 清 src），不出声残留 |
| 多标签同时播 | 允许（各 viewer 独立实例），切走不自动暂停（用户心智：像浏览器标签） |
| 文件路径含中文/空格 | asset 协议 URL 编码由 `convertFileSrc` 处理，实测定档 |
| 单实例转发连开多个媒体文件 | LRU keep-alive=32 已实证覆盖，媒体会话同样受池管理 |

## 9. 风险

| 风险 | 等级 | 缓解 |
|------|------|------|
| WebView2 解码能力白名单不透明（HEVC 依机器硬解） | 中 | 错误态明确归因 + 系统播放器兜底；矩阵自测收罗本机真实音视频样本实证 |
| asset 协议对大文件 range 请求行为未验证 | 中 | 开发首日先做 1GB 视频直读冒烟；不行则降级 `read_file_bytes` 分段方案（上限重估） |
| 原生 `<video controls>` 样式与自绘壳风格不一致 | 低 | v1 接受原生外观；v2 vidstack 评估统一 |
| 快捷键与全局键位冲突（空格/M） | 低 | 走 useShortcuts viewer 激活分发，与现有 Ctrl 系不冲突；IME 组合屏蔽已有 |

## 10. 验收标准

| # | 标准 | 结果（2026-10-26） |
|---|------|-------------------|
| 1 | media 扩展名渲染 media-view | ✅ 真机过验（WAV→audio 形态、坏 mp4→video 形态+错误态）；registry 分流有既有单测钉死 |
| 2 | 真实样本实证 | ⚠️ 部分完成：**公司电脑无任何视频文件**——WAV（自造 440Hz 正弦波）真实解码播放过验（currentTime 推进 1.41s、空格键驱动）；真实 H.264 mp4 出画面留待有视频样本的机器复跑 `.temp/cdp-media-probe/probe.mjs` |
| 3 | 关标签无声音残留 | ✅ 组件测试钉死（卸载 pause + 清 src + load） |
| 4 | vitest ≥4 用例 + cargo 不回归 | ✅ 实际新增 12 用例（mediaView 8 + mediaShortcuts 4），vitest 121 全绿；cargo 63/63（本任务 Rust 零改动） |
| 5 | 安装包 ≤5.5MiB | ✅ **NSIS 实装 3.92MiB**（2026-10-26 release 打包，与 v0.2.0 的 3.88MiB 基本持平——媒体查看器零 bundle 增量证实；裸 exe 12.05MiB）；release 版启动冒烟过验（argv 直开 WAV → media-view + audio 元素 + 零错误横幅） |

### 实施进度（2026-10-26）

- `viewers/media/MediaView.vue`：双形态分流（扩展名判定）、asset.localhost 直读（Tauri v2 实际 URL 形态是 `http://asset.localhost/`，非 `asset://`）、ViewerToolbar 挂倍速循环（0.5/1/1.5/2 循环切换）、错误态横幅 + `plugin-opener` 系统程序兜底按钮、卸载停播清 src、`openit/media-key` 事件消费。
- `useShortcuts.ts`：非修饰键段新增 media 键位分发（活动标签 kind==='media' 时，空格/←→/↑↓/M → `openit/media-key` 事件；焦点在 INPUT/TEXTAREA/BUTTON/contentEditable 不抢键）。
- `ViewerHost.vue`：media 分支挂载真实查看器，pendingKinds 占位机制清零（所有 kind 均有真实现）。

### 实测坑（入档）

- **dev 冷启动 argv 投递竞态 → 已修复（拉取模型，2026-10-26）**：原 Rust setup 延迟 1.5s 投 `openit/open-paths` 事件，dev 下 vite 冷启动前端 mount 慢于 1.5s 事件丢失（release 未复现）。修复：Rust setup 把 argv 文件存 `StartupFiles` state，前端 mount 后 invoke `startup_files_take`（一次性拉取）——探针 A0 断言 dev 冷启动直开成功；二次启动单实例转发仍走事件（彼时前端必已监听）。全门禁复验绿（vitest 122 含 App 集成新用例 + cargo 63 + fmt/clippy）。
- **NSIS 离线布置**（公司网络 GitHub 直连超时，gh-proxy.com 可拉 release 资产）：tauri CLI 的 NSIS 工具链缓存在 `%LOCALAPPDATA%\tauri\NSIS`，校验清单从 CLI 二进制 `cli.win32-x64-msvc.node` strings 提取——12 个文件（Bin/makensis.exe、Stubs/lzma*、Include/MUI2.nsh 等），**nsis_tauri_utils.dll 必须放 `Plugins/x86-unicode/additional/` 子目录**（放根目录会被判缺失触发「Recreating it」删目录重下载）；dll 从 `nsis_tauri_utils-v0.5.3` release 直拉（裸 dll 非 zip）。布置后 `pnpm tauri build` 直接过。
- CDP `Runtime.evaluate` 顶层 `const` 跨调用共享作用域，同变量名二次声明会 SyntaxError——探针表达式一律包 IIFE。
- Node 24 的 WebSocket 是全局类，没有 `node:ws` 内置模块（早于计划版本的文档说法不适用）。

## 11. 后续行动

1. ~~实施 MediaView~~ ✅ 2026-10-26 落地（真机 12/12 断言过验，探针 `.temp/cdp-media-probe/`）。
2. ~~dev argv 竞态修复~~ ✅ 拉取模型落地 + release 冒烟过验（同日）。
3. ~~安装包体积核验~~ ✅ NSIS 3.92MiB（同日 release 打包）。
4. 真实视频样本复跑（家里电脑有视频文件，跑 `.temp/cdp-media-probe/probe.mjs` 补 H.264 出画面实证）。
5. 回写 [文档索引](../10-23/OpenIt文档索引.md) 状态台账 ✅ 已随实施完成。
