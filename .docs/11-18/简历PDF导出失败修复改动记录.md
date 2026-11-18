# 简历 PDF 导出失败修复改动记录

> 日期：2026-11-18（v2 修订：边缘方案改版 + 生产验证回填）
> 作者：icestone
> 关联：简历模块（编写/导出）；无独立需求文档——systematic-debugging 四阶段驱动的生产 bug 修复
> 流程：根因调查（稳定复现+对照实验）→ 模式分析 → 假设验证 → 修复 → 自测（dev）→ 部署 → **生产三域+双前端域浏览器验证（已回填）**

## 1. 背景与症状

用户报告「简历的 PDF 导出全是 bug，尤其是正式环境」。生产实测复现：

- **带头像简历导出** → toast「导出失败」，无下载
- **无头像简历导出** → ✅「PDF 已导出」（对照实验，锁定头像为唯一变量）
- 生产画布头像 `naturalWidth=0`（裂图），fetch 监控显示 `zandian 域 /upload/xx.jpg → 200 text/html`（SPA 兜底页面而非图片）

## 2. 根因（四层断裂）

头像存**相对路径** `/upload/xx.jpg`，生产三域架构（zandian=CF Pages / www=Vercel / api=tunnel→后端）下四层同时断裂：

1. **后端层**：生产跑 dist 模式，`path.join(__dirname, '../upload')` 解析到 `dist/src/upload`——tsc 不复制图片，该目录**恒空**，历史上传（在 `src/upload`）全部 404；新上传写进 dist 随重建丢失
2. **边缘层**：zandian 与 www 的 SPA 兜底规则把 `/upload/*` 兜成 HTML——画布裂图；html-to-image 抓到 HTML 转不出图片 →「导出失败」
3. **方案层（首版修复踩坑后确认）**：
   - Cloudflare Pages **不支持外域 200 代理**（官方文档原文：Proxying will only support relative URLs on your site. You cannot proxy external domains）→ 首版 `_redirects` 的 `200` 规则结构性无效
   - 仓库存在**两份 `vercel.json`**（根目录 + `frontApps/`），线上实证生效的是 `frontApps/vercel.json`（其 `crons`/proxy 参数与线上行为吻合，且首版只改根目录时 www `/upload` 仍兜底、补进 frontApps 后立即生效）→ 根目录那份对 Vercel 是死配置
4. **响应头层**：后端 helmet 默认 `cross-origin-resource-policy: same-origin`——**跨源 `<img>` 被浏览器拦截**（zandian 页实测直连 api 图片 `onerror`，而 `fetch` cors 正常 200 image/jpeg）。即便边缘修好，302/绝对地址落到 api 源照样裂图

**证据链**：生产带头像❌/无头像✅ 对照实验；fetchLog `200 text/html`；服务器 `dist/src/upload` 空目录、`dist` 下无 `package.json`（walk-up 前提实测成立）；CF Pages 官方文档外域代理禁令；双 vercel.json 行为对照；zandian 页 `<img>` onerror vs fetch 200 的 CORP 对照；origin 直连（127.0.0.1:30033）与过 CF 边缘的响应头对照。

dev 正常的原因：dev 跑 tsx（`src/app` → `src/upload` 正确）+ vite `/upload` 代理到后端（同源，不触发 CORP）。

## 3. 改动文件（最终版，含修订）

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/apps/crossPlatformBackend/src/app/index.ts` | 修改 | ① `findPkgRoot` 向上定位 package.json → `uploadDir` 锚定包根 `src/upload`（commit `94f1ae4c`）；② helmet 增 `crossOriginResourcePolicy: { policy: 'cross-origin' }`——放行前端域跨源 `<img>`（commit `04d987b7`） |
| `frontApps/apps/admin/public/_redirects` | 修改 | `/upload/* → https://api.fight4beauty.com/upload/:splat` **302**（首版写 200 代理违反 CF 限制，已修订；commit `7b3ca1de` 引入 → `70abb3bd` 改 302） |
| `frontApps/vercel.json` | 修改 | 补 `/upload/:path* → https://api.fight4beauty.com/upload/:path*` rewrite 至 catch-all 之前（**线上生效态文件**；commit `70abb3bd`） |
| `vercel.json`（根目录） | 修改 | 同步补同款 rewrite（`7b3ca1de`；对当前 Vercel 无效但是死配置对齐，防项目设置变更后口径漂移） |
| `.temp/deploy-status-check/` | 新增 | 生产部署状态只读探针（服务器 HEAD / webhook 日志 / 容器 dist 编译产物核对 / 进程形态），本修复排障沉淀 |

**生产数据操作**：无（文件已在 `src/upload`；`src/upload` 已 gitignore，部署 pull 不清空）。

## 4. 关键决策

- **CF 用 302、Vercel 用 rewrite（各自取所长）**：CF Pages 官方禁止外域代理、但外域 301/302 合法（`/robots.txt` 线上先例）；Vercel 外域 rewrite 实测可用（robots 同款 + 补规则后立即生效）。两域都保留相对路径语义，**不迁存量数据**
- **CORP 放宽为 cross-origin 而非改数据**：ACAO 本就全局 `*`、`/upload` 为公开图片，放宽 CORP 无新增暴露面；直接读 origin（127.0.0.1:30033）与过 CF 的响应双验证。此改动同时救活**全站所有**相对 `/upload` 图片的跨源渲染，不只简历
- **双 vercel.json 都改**：实证 frontApps 生效、根目录死配置；两份对齐防漂移（根目录另存的 `/api/:path*` proxy 参数差异为存量问题，未动）
- **walk-up 定位包根**：src 与 dist 的 `__dirname` 深度不同，向上找 `package.json` 双模式稳定
- **生产验证必须带 cache-buster**：CF 边缘对 `EXPIRED` 条目实测仍可能回旧响应（api CORP、zandian 规则两次因此误判"未生效"），`?cb=$RANDOM` 穿透后的 `MISS`/`BYPASS` 才是真相

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| uploadDir 路径变更 | P2 | 上传写入/静态服务目录切换 | dev 回环 200；生产 api 域 200 image/jpeg 34460B 实证 |
| helmet CORP 放宽 | P2 | 全站响应可被跨源 `<img>/<script>` 引用 | ACAO 已全局 `*`，图片公开可嵌；API JSON 本就可跨源读，暴露面无增量 |
| zandian 302 多一跳 | P3 | 图片请求多一次跨域跳转 | 最终 ACAO `*` + CORP cross-origin 双验证；html-to-image fetch 跟随重定向正常 |
| 后端存量 lint 35 错 | P3 | 与本次无关 | 均不在改动文件（改动文件 eslint 0） |
| 双 vercel.json 存量差异（api proxy 参数） | P3 | 根目录若未来生效，`/api/proxy` 少 `?path=` 参数 | 仅记录，本次不扩散改动 |

## 6. 验证方式（全部回填）

- [x] 后端 `adminBackend:typecheck` 0；改动文件 eslint 0；两份 vercel.json JSON 合法
- [x] dev CORP 头：`Cross-Origin-Resource-Policy: cross-origin`（localhost:3279 直出）
- [x] dev 跨源 `<img>`（3300 页 → 3279 直连）：`naturalWidth 500×500`（修复前 onerror）
- [x] dev 头像 PDF 导出：「PDF 已导出」（早前轮次已验）
- [x] **生产 api 域**（过 CF 边缘、`?cb` 穿透 MISS）：`200 image/jpeg` + `cross-origin-resource-policy: cross-origin`
- [x] **生产 www 域**：`/upload` → `200 image/jpeg`（Vercel rewrite 同源代理）；浏览器头像 `naturalWidth 500`、`/upload` 请求 200
- [x] **生产 www 带头像 PDF 导出 ×3**：run1 产物 314160B（`createObjectURL application/pdf`）；run2 同；run3 **85 秒**完成且实况捕获「PDF 已导出」toast
- [x] **生产 zandian 域**：`/upload` → `302 Location api`（query 保留）→ 跟随 `200 image/jpeg` + `CORP: cross-origin`（`cf-cache-status: BYPASS`）
- [x] **生产 zandian 浏览器**：编辑器头像 `naturalWidth 500`（同 URL 今晨 onerror、修复后渲染成功——原故障本体）；**带头像 PDF 导出成功**（产物 314477B、实况「PDF 已导出」toast）
- [x] 部署链路核验：webhook 日志 `06495413 → 70abb3bd` 部署完成 health[200]；容器 dist 编译产物含 `crossOriginResourcePolicy`；CF Pages / Vercel 随 push 自动构建落地

## 7. 备注（关联发现，未修/观察项）

- **导出光栅性能观察（非阻塞）**：foreignObject SVG 的 raster 段随机器负载波动明显（同代码同简历三次 www 导出 85s ~ 6.4min、zandian 一次 ~8min，**全部完成**；页 2 光栅+组包仅 ~5s）。慢段在第 1 页 `toDataURL` 前、主线程空闲——与当时多会话高负载相符。可选后续：降默认 pixelRatio / 分块光栅 / 关闭时预热
- 后端其余静态挂载（`../static/views`、`../static/icons`、`../logs`、`../../static/admin`）在 dist 模式下同样指向不存在的 `dist/src/...`——影响 mini-app H5/图标/日志下载/旧 admin 回退等非简历链路，建议另立任务（同 walk-up 方案可复用）
- 后端 lint 存量 35 错（unused vars/不规则空白，散布 Blog/Workflow/Quiz 等）——基线问题，建议单独清理批次
- dev 对照途中出现 resume/create 跳 landing + vite 依赖重优化风暴——判定为本机 dev 环境残留（生产同代码同路由通过；今晨 dev 同操作亦通过），未深追
