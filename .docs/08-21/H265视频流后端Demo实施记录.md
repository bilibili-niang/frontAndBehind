# H265视频流后端Demo实施记录

> 日期：2026-08-21
> 作者：张嘉凯（AI 协助）
> 状态：已完成并验证

## 背景与目的

需要一个后端 Demo 服务，向前端返回 H.265 (HEVC) 视频流，用于视频播放相关功能的联调测试（如 file-manager 媒体播放器、Electron 播放器验证）。

约束条件（调查结论）：

- 本机未安装 ffmpeg，且外网不通（github / registry.npmjs.org 均无法访问）
- 内网 npm 代理（`http://172.19.102.82:8081/repository/npm_proxy/`）有 `@ffmpeg-installer/ffmpeg@1.1.0`，其二进制随 npm 包分发、无需联网下载，且内置 `libx265` 编码器 → 测试视频可本地生成
- 仓库内无现成 H.265 素材与流媒体代码

## 方案结论

在仓库根新建**独立目录** `demo/h265-stream-server/`（Koa 2 + @koa/router，端口 32665）：

- 不进入 `backend/`、`frontApps/`、`mini-app/` 任何 workspace，`pnpm-lock.yaml` 等零改动
- 以 HTTP 为载体输出两种 H.265 流形态：
  1. **MP4 容器流**（`hvc1` tag + faststart）：浏览器 `<video>` 直接播放，实现 HTTP Range/206 支持拖动
  2. **裸流 ES**（Annex-B）：供前端 WASM 解码器（libde265.js / EasyPlayer 等）拉流
- 附带内置测试页（能力检测/播放/Range 探测/测速）与 16 项端到端自检脚本

## 新增文件清单

| 文件 | 作用 |
|------|------|
| `demo/h265-stream-server/package.json` | 独立包定义（koa、@koa/router、@ffmpeg-installer/ffmpeg、@ffprobe-installer/ffprobe） |
| `demo/h265-stream-server/server.mjs` | Koa 服务主体：路由、Range 解析（206/416/降级 200）、ffprobe 元信息缓存（按 mtime）、CORS、目录穿越防护 |
| `demo/h265-stream-server/public/index.html` | 内置测试页（原生 HTML/JS，无构建依赖） |
| `demo/h265-stream-server/scripts/generate.mjs` | ffmpeg 生成测试视频：720p MP4（带音轨）、1080p MP4、720p 裸流，幂等可 --force |
| `demo/h265-stream-server/scripts/verify.mjs` | 端到端自检 16 项断言 |
| `demo/h265-stream-server/README.md` | Demo 使用说明与接口文档 |
| `demo/h265-stream-server/videos/` | 测试视频产物（生成，未入库） |

## 关键实现点

1. **Range 语义**（server.mjs `parseRange`/`sendFileWithRange`）：`bytes=a-b`/`bytes=-N`（尾部）/无 Range 三态；越界返回 416；非法与多区间按 RFC 7233 降级 200 全量。
2. **HEAD 修复**：Koa 中 `ctx.body = null` 会把状态重置为 204 并丢弃 Content-Length；改为 HEAD 也赋 stream，由 Node 自动丢弃 body 字节、只发响应头。
3. **注释坑**：JS 块注释中写 `bytes */total` 会提前闭合注释导致 SyntaxError，已改用中文描述。
4. **响应契约**：`/api/videos` 遵循项目统一 `{ code, success, msg, data: { records, total, current, size } }`。
5. **视频编码参数**：`libx265 -crf 28 -pix_fmt yuv420p -tag:v hvc1 -movflags +faststart`（hvc1 + moov 前置为流式播放必需）。

## 验证结果

- ffprobe 确认三个产物编码均为 `hevc`（MP4 为 `hvc1` tag）
- `node scripts/verify.mjs`：**16 项断言全部通过**（列表契约/HEAD/200 全量/206 单区间/尾部 Range/416/非法降级/多区间降级/裸流类型/重定向/404/目录穿越拦截/测试页）
- 未验证项：浏览器内实际播放画面（本机 ZCode 内嵌浏览器 webview 无法就绪）；能力依赖客户端 HEVC 硬解，测试页第 1 卡片可在目标浏览器中自行检测

## 风险与影响面

- 纯新增目录，不触碰任何现有 workspace 与业务代码；删除 `demo/h265-stream-server/` 即可完全回退
- `videos/` 下产物为本地生成文件，建议 `.gitignore` 忽略或按需提交（体积约 21MB）
- ffmpeg 为 2018 年构建（N-92722），生成 demo 片足够，不建议用于生产转码

## 后续行动

- 如需 **HLS/DASH** 形态：ffmpeg 切片产物放入 `videos/`，本服务静态流即可承载（README 已给出方向）
- 如需 **RTSP/GB28181** 摄像头源：需常驻 ffmpeg 进程转码转推，属独立需求
- 如需并入正式服务：`parseRange`/`sendFileWithRange` 与框架无关，可迁入 `fileManagerServer` Controller 层
