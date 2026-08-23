# H.265 (HEVC) 视频流后端 Demo

独立的 Koa 流媒体演示服务，提供 **H.265 视频流**的 HTTP 输出，用于前端播放器联调与能力验证。
零侵入：不在 `backend/`、`frontApps/`、`mini-app/` 三个 workspace 内，依赖独立安装。

## 快速开始

```bash
cd demo/h265-stream-server

# 1. 安装依赖（内网代理，二进制随 npm 包分发，无需联网）
pnpm install --registry=http://172.19.102.82:8081/repository/npm_proxy/

# 2. 生成 H.265 测试视频（首次必须；已有则跳过，--force 强制重生成）
pnpm gen

# 3. 启动服务（默认端口 32665，PORT 环境变量可覆盖）
pnpm start

# 4. 浏览器打开测试页
#    http://localhost:32665

# 5. （可选）端到端自检
node scripts/verify.mjs
```

## 接口清单

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/` | 内置测试页：能力检测 / 播放 / Range 探测 / 裸流测速 |
| GET | `/api/videos` | 视频列表 + ffprobe 元信息（codec/宽高/时长/大小），响应符合项目 `{ code, success, msg, data: { records, total } }` 契约 |
| GET | `/video/:file` | 容器视频（MP4/MKV）流式输出，支持 HTTP Range（206 分段） |
| GET | `/raw/:file` | H.265 裸流（Annex-B ES，`.h265`/`.hevc`），供 WASM 软解播放器拉流 |
| HEAD | 任意视频路径 | 返回 Content-Length / Content-Type / Accept-Ranges |

### Range 语义（`/video` 与 `/raw` 一致）

| 请求头 | 响应 |
|--------|------|
| 无 `Range` | `200` 全量 |
| `Range: bytes=0-1023` | `206` + `Content-Range: bytes 0-1023/<total>` |
| `Range: bytes=-500` | `206` 最后 500 字节 |
| 越界 | `416` + `Content-Range: bytes */<total>`（星号形式） |
| 非法 / 多区间 | 忽略 Range，`200` 全量（RFC 7233 允许的降级） |

CORS 已开放（`*`），前端 `http://localhost:5174`（file-manager）可直接拉流测试。

## 测试源

`pnpm gen` 用 `@ffmpeg-installer/ffmpeg`（内置 libx265）生成：

| 文件 | 规格 | 用途 |
|------|------|------|
| `videos/test-720p-h265.mp4` | 720p/25fps/30s，hevc(hvc1) + AAC | `<video>` 原生播放 / Range 拖动 |
| `videos/test-1080p-h265.mp4` | 1080p/30fps/30s，hevc(hvc1) | 高码率压测 |
| `videos/test-720p-h265.h265` | 720p 裸流 ES，10s | WASM 解码器（libde265.js / EasyPlayer）拉流 |

自有 H.265 素材直接丢进 `videos/` 即可（扩展名白名单：mp4/mkv/h265/hevc/bin）。

## 浏览器播放 H.265 的前置知识

- Chrome/Edge 107+ 且系统具备 HEVC 硬解（Windows 一般满足）→ `<video>` 可直接播 `hvc1` MP4
- 不满足时 → 前端需集成 WASM 解码器，从 `/raw` 拉裸流自行解码渲染
- 测试页第 1 卡片会实时检测当前浏览器的能力组合

## 目录结构

```
h265-stream-server/
├── server.mjs              # Koa 服务：路由 + Range 解析 + ffprobe 缓存 + CORS
├── public/index.html       # 内置测试页（无构建依赖的原生页面）
├── scripts/generate.mjs    # ffmpeg 生成测试视频（幂等，--force 重生成）
├── scripts/verify.mjs      # 端到端自检（16 项断言，覆盖 Range 边界/安全/契约）
├── videos/                 # 视频存放目录（生成或自行放入）
└── package.json
```

## 扩展方向（未实现，按需加）

- **HLS/DASH 切片**：用 ffmpeg `-f hls` / `-f dash` 生成清单与分片后放入 `videos/`，本服务的静态流式输出即可直接承载
- **RTSP/GB28181 转推**：需引入 ffmpeg 进程常驻转码（`-f rtsp`），超出 HTTP demo 范围
- **迁入正式后端**：`sendFileWithRange` / `parseRange` 与框架无关，可直接并入 `fileManagerServer` 的 Controller 层
